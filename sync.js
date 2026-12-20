const ld=u=>new Promise((r,j)=>{const s=document.createElement('script');s.src='https://www.gstatic.com/firebasejs/10.12.2/firebase-'+u+'-compat.js';s.onload=r;s.onerror=j;document.head.appendChild(s)});
let U=null,T=[],M=[],db,au,tm;
let PHONE_CONFIRMATION=null,PHONE_RECAPTCHA=null,AUTH_METHOD='phone',AUTH_FLOW='login',PROFILE_EDIT=false,PROFILE_INITIAL={};
let REMEMBER_LOGIN=localStorage.getItem('rememberLogin')!=='false';

ld('app').then(()=>ld('auth')).then(()=>ld('firestore')).then(()=>{
  firebase.initializeApp(firebaseConfig);
  au=firebase.auth();db=firebase.firestore();
  db.collection('ads').orderBy('ts','desc').onSnapshot(s=>{
    const a=s.docs.map(d=>d.data().img).filter(Boolean);
    window.ADS=a;localStorage.ads=JSON.stringify(a);V==='home'&&render();
  },err=>console.error('تعذر تحميل الإعلانات:',err));
  au.onAuthStateChanged(handleAuthState);
}).catch(err=>console.error('تعذر تهيئة Firebase:',err));

async function handleAuthState(user){
  U=user;
  if(!user){T=[];M=[];if(V==='help'||V==='account')render();return}
  try{
    const snap=await db.collection('shops').doc(user.uid).get(),p=snap.exists?snap.data():{};
    PROFILE_INITIAL={name:p.name||(S.shop.name==='دفتر الديون'?'':S.shop.name)||'',address:p.address||S.shop.address||'',phone:p.phone||user.phoneNumber||S.shop.phone||''};
    if(!p.name||!p.address||!p.phone){PROFILE_EDIT=true;V='account';render();return}
    PROFILE_EDIT=false;
    if((!S.shop.name||S.shop.name==='دفتر الديون')&&p.name)S.shop.name=p.name;
    if(!S.shop.address&&p.address)S.shop.address=p.address;
    if(!S.shop.phone&&p.phone)S.shop.phone=p.phone;
    listen();
    if(V==='account')V='home';
    render();
  }catch(err){console.error('تعذر تحميل ملف المحل:',err);if(V==='account')render()}
}
function listen(){
  if(!U||!db)return;
  db.collection('tutorials').orderBy('ts','desc').onSnapshot(s=>{T=s.docs.map(d=>d.data());V==='help'&&render()},err=>console.error(err));
  db.collection('messages').where('uid','==',U.uid).onSnapshot(s=>{M=s.docs.map(d=>d.data()).sort((a,b)=>a.ts-b.ts);V==='help'&&render()},err=>console.error(err));
}
function syncPush(){
  if(!U||!db||!navigator.onLine)return;
  clearTimeout(tm);
  tm=setTimeout(()=>db.collection('shops').doc(U.uid).set({name:S.shop.name,address:S.shop.address||'',phone:S.shop.phone||'',data:JSON.stringify(S),ts:Date.now()},{merge:true}).catch(err=>console.error('تعذر حفظ النسخة السحابية:',err)),1200);
}
window.syncPush=syncPush;
addEventListener('online',()=>syncPush());

function setAuthMethod(m){AUTH_METHOD=m;PHONE_CONFIRMATION=null;render()}
function setAuthFlow(m){AUTH_FLOW=m;render()}
function setRemember(x){REMEMBER_LOGIN=!!x;localStorage.setItem('rememberLogin',String(REMEMBER_LOGIN));if(!REMEMBER_LOGIN){localStorage.removeItem('loginPhone');localStorage.removeItem('loginEmail');localStorage.removeItem('loginIdentifier')}}
function rememberValue(){const c=$('#remember');setRemember(!c||c.checked);const id=AUTH_METHOD==='phone'?$('#phone-number')?.value?.trim():$('#login-id')?.value?.trim();if(REMEMBER_LOGIN&&id)localStorage.setItem(AUTH_METHOD==='phone'?'loginPhone':'loginEmail',id)}
function showPassword(id,c){const x=document.getElementById(id);if(x)x.type=c.checked?'text':'password'}
function authError(err){const box=$('#auth-error');if(!box)return;const m={
  'auth/invalid-phone-number':'أدخل رقم الهاتف بصيغة دولية صحيحة، مثل ‎+963…‎.',
  'auth/too-many-requests':'تم تجاوز عدد المحاولات مؤقتاً. حاول لاحقاً.',
  'auth/invalid-verification-code':'رمز التحقق غير صحيح.',
  'auth/code-expired':'انتهت صلاحية الرمز. أعد طلب رمز جديد.',
  'auth/weak-password':'كلمة المرور قصيرة؛ استخدم 6 أحرف على الأقل.',
  'auth/email-already-in-use':'هذا البريد مسجل مسبقاً؛ جرّب تسجيل الدخول.',
  'auth/invalid-credential':'بيانات الدخول غير صحيحة.',
  'auth/popup-closed-by-user':'أُغلق تسجيل الدخول قبل اكتماله.'
  };box.textContent=m[err?.code]||'تعذر إتمام العملية. تحقق من البيانات والاتصال وإعدادات Firebase.';}
async function setPersistence(){await au.setPersistence(REMEMBER_LOGIN?firebase.auth.Auth.Persistence.LOCAL:firebase.auth.Auth.Persistence.SESSION)}
async function startPhoneOtp(){
  const phone=$('#phone-number')?.value.trim();if(!phone)return authError({code:'auth/invalid-phone-number'});
  rememberValue();
  try{
    await setPersistence();
    if(PHONE_RECAPTCHA){PHONE_RECAPTCHA.clear();PHONE_RECAPTCHA=null}
    $('#recaptcha-container').innerHTML='';
    PHONE_RECAPTCHA=new firebase.auth.RecaptchaVerifier('recaptcha-container',{size:'normal'});
    await PHONE_RECAPTCHA.render();
    PHONE_CONFIRMATION=await au.signInWithPhoneNumber(phone,PHONE_RECAPTCHA);
    render();
  }catch(err){authError(err);if(PHONE_RECAPTCHA){try{PHONE_RECAPTCHA.clear()}catch{}PHONE_RECAPTCHA=null}}
}
async function verifyPhoneOtp(){
  const code=$('#otp-code')?.value.trim();if(!code)return authError({code:'auth/invalid-verification-code'});
  try{await PHONE_CONFIRMATION.confirm(code)}catch(err){authError(err)}
}
async function emailAuth(){
  const email=$('#login-id')?.value.trim(),password=$('#password')?.value;
  if(!email||!password)return authError({code:'auth/invalid-credential'});
  rememberValue();
  try{await setPersistence();if(AUTH_FLOW==='signup')await au.createUserWithEmailAndPassword(email,password);else await au.signInWithEmailAndPassword(email,password)}catch(err){authError(err)}
}
async function googleAuth(){
  try{await setPersistence();const provider=new firebase.auth.GoogleAuthProvider();
    if(/iPhone|iPad|iPod|Android/i.test(navigator.userAgent))await au.signInWithRedirect(provider);
    else await au.signInWithPopup(provider);
  }catch(err){authError(err)}
}
function authHTML(){
  if(!au)return '<div class=card>جارٍ الاتصال بخدمة الحسابات. تحقق من اتصال الإنترنت.</div>';
  if(U&&!PROFILE_EDIT)return `<h2>الحساب</h2><div class=card><p>تم تسجيل الدخول: <b>${e(U.email||U.phoneNumber||'حساب Google')}</b></p><button class="b g" onclick="PROFILE_EDIT=true;PROFILE_INITIAL={name:S.shop.name,address:S.shop.address||'',phone:S.shop.phone||U.phoneNumber||''};render()">تعديل بيانات المحل</button><button class="b g" onclick="cloudBackup()">حفظ نسخة احتياطية في السحابة</button><button class="b g" onclick="pull()">استرجاع من السحابة</button><button class=b onclick="au.signOut()">تسجيل الخروج</button></div>`;
  if(U&&PROFILE_EDIT)return `<h2>${PROFILE_INITIAL.name?'بيانات المحل':'إكمال إنشاء الحساب'}</h2><p>أدخل بيانات المحل لحفظها مع حسابك.</p><div class=card><label>اسم البقالة</label><input id=shop-name required value="${e(PROFILE_INITIAL.name)}" placeholder="اسم البقالة"><label>العنوان</label><input id=shop-address required value="${e(PROFILE_INITIAL.address)}" placeholder="المدينة والحي أو العنوان"><label>رقم الهاتف</label><input id=shop-phone type=tel required value="${e(PROFILE_INITIAL.phone)}" placeholder="+963…"><button class=b onclick="saveProfile()">حفظ ومتابعة</button><button class="b g" onclick="au.signOut()">إلغاء وتسجيل الخروج</button></div>`;
  const remembered=e(localStorage.getItem(AUTH_METHOD==='phone'?'loginPhone':'loginEmail')||localStorage.getItem('loginIdentifier')||'');
  return `<h2>تسجيل الدخول / إنشاء حساب</h2><div class="row wr"><button class="b ${AUTH_METHOD==='phone'?'':'g'} sm" onclick="setAuthMethod('phone')">رقم الهاتف</button><button class="b ${AUTH_METHOD==='email'?'':'g'} sm" onclick="setAuthMethod('email')">البريد الإلكتروني</button><button class="b g sm" onclick="googleAuth()">Google</button></div><div class=card id=auth-form>${AUTH_METHOD==='phone'?`
    <label>رقم الهاتف بصيغة دولية</label><input id=phone-number type=tel inputmode=tel autocomplete=tel placeholder="+963…" value="${remembered}">
    ${PHONE_CONFIRMATION?'<label>رمز التحقق الذي وصلك برسالة SMS</label><input id=otp-code inputmode=numeric autocomplete=one-time-code>':''}
    <label><input id=remember type=checkbox ${REMEMBER_LOGIN?'checked':''} onchange="setRemember(this.checked)"> تذكرني على هذا الجهاز</label><div id=recaptcha-container></div><button class=b onclick="${PHONE_CONFIRMATION?'verifyPhoneOtp()':'startPhoneOtp()'}">${PHONE_CONFIRMATION?'تحقق وتسجيل الدخول':'إرسال رمز التحقق'}</button>
    `:`
    <div class="row wr"><button class="b ${AUTH_FLOW==='login'?'':'g'} sm" onclick="setAuthFlow('login')">دخول</button><button class="b ${AUTH_FLOW==='signup'?'':'g'} sm" onclick="setAuthFlow('signup')">إنشاء حساب</button></div>
    <label>البريد الإلكتروني</label><input id=login-id type=email autocomplete=email value="${remembered}"><label>كلمة المرور</label><input id=password type=password autocomplete="${AUTH_FLOW==='signup'?'new-password':'current-password'}"><label><input type=checkbox onchange="showPassword('password',this)"> إظهار كلمة المرور</label><label><input id=remember type=checkbox ${REMEMBER_LOGIN?'checked':''} onchange="setRemember(this.checked)"> تذكرني على هذا الجهاز</label><button class=b onclick="emailAuth()">${AUTH_FLOW==='signup'?'إنشاء حساب بالبريد':'تسجيل الدخول بالبريد'}</button>
    `}<p id=auth-error class=red role=alert></p></div><p class=card>بتسجيل الدخول على جهازك تختار حفظ الجلسة محلياً أو إنهاءها عند إغلاق المتصفح.</p>`;
}
async function saveProfile(){
  if(!U)return;
  const name=$('#shop-name').value.trim(),address=$('#shop-address').value.trim(),phone=$('#shop-phone').value.trim();
  if(!name||!address||!phone){alert('أكمل اسم البقالة والعنوان ورقم الهاتف.');return}
  S.shop={...S.shop,name,address,phone};localStorage.setItem(K,JSON.stringify(S));PROFILE_EDIT=false;PROFILE_INITIAL={name,address,phone};
  try{await db.collection('shops').doc(U.uid).set({name,address,phone,ts:Date.now()},{merge:true});listen();V='home';render()}
  catch(err){PROFILE_EDIT=true;render();alert('تعذر حفظ بيانات المحل في Firebase. تحقق من قواعد Firestore والاتصال.');console.error(err)}
}
function downloadBackupFile(){return new File([JSON.stringify(S,null,2)],'daftar-'+new Date().toISOString().slice(0,10)+'.json',{type:'application/json'})}
async function shareBackup(target){
  const file=downloadBackupFile();
  if(navigator.share&&(!navigator.canShare||navigator.canShare({files:[file]}))){try{await navigator.share({title:'نسخة دفتر الديون',text:`نسخة احتياطية من دفتر الديون. اختر ${target} لإرسال الملف.`,files:[file]});return}catch(err){if(err.name==='AbortError')return}}
  const a=document.createElement('a');a.href=URL.createObjectURL(file);a.download=file.name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);
  alert(`تم تنزيل ملف النسخة. افتح تطبيق ${target} وأرفق ملف JSON يدوياً. لاستعادته لاحقاً اختر «استرجاع من ملف».`);
}
async function cloudBackup(){
  if(!U||!db)return alert('سجّل الدخول أولاً لحفظ النسخة في السحابة.');
  try{await db.collection('shops').doc(U.uid).set({name:S.shop.name,address:S.shop.address||'',phone:S.shop.phone||'',data:JSON.stringify(S),ts:Date.now()},{merge:true});alert('تم حفظ النسخة الاحتياطية في Firebase.')}
  catch(err){alert('تعذر حفظ النسخة السحابية. تحقق من الاتصال وقواعد Firestore.');console.error(err)}
}
async function pull(){
  if(!U||!db)return alert('سجّل الدخول أولاً.');
  try{const snap=await db.collection('shops').doc(U.uid).get();if(!snap.exists||!snap.data().data)return alert('لا توجد نسخة سحابية لهذا الحساب.');
    if(!confirm('سيتم استبدال بيانات هذا الجهاز بنسخة Firebase. هل تريد المتابعة؟'))return;
    const d=JSON.parse(snap.data().data);if(!d.cust||!d.tx)throw new Error('نسخة غير صالحة');S=d;
    S.shop={...S.shop,name:snap.data().name||S.shop.name,address:snap.data().address||S.shop.address||'',phone:snap.data().phone||S.shop.phone||''};
    S.tx.forEach((t,i)=>{if(!t.i)t.i='o'+i});localStorage.setItem(K,JSON.stringify(S));render();
  }catch(err){alert('تعذر استرجاع النسخة السحابية.');console.error(err)}
}
function snd(){const t=$('#tx')?.value.trim();if(!t||!U)return;db.collection('messages').add({uid:U.uid,shop:S.shop.name,from:'shop',text:t,ts:Date.now()}).then(()=>{$('#tx').value='';alert('تم إرسال رسالتك إلى الإدارة.')}).catch(err=>{alert('تعذر إرسال الرسالة.');console.error(err)})}
async function requestPaidActivation(){
  const t=$('#paid-request')?.value.trim();if(!t)return alert('اكتب اسم الخدمة التي تريد تفعيلها.');
  try{await db.collection('messages').add({uid:U.uid,shop:S.shop.name,from:'shop',text:'طلب تفعيل خدمة مدفوعة: '+t,ts:Date.now()});$('#paid-request').value='';alert('أُرسل طلب التفعيل إلى الإدارة.')}
  catch(err){alert('تعذر إرسال طلب التفعيل.');console.error(err)}
}
function helpHTML(){
  if(!au)return '<div class=card>جارٍ الاتصال... يلزم الإنترنت.</div>';
  if(!U)return '<div class=card><p>سجّل الدخول للوصول إلى الشروحات ومراسلة الإدارة والخدمات.</p><button class=b onclick="go(\'account\')">الانتقال إلى تسجيل الدخول</button></div>';
  return `<div class=card><small>الحساب: ${e(U.email||U.phoneNumber||'Google')}</small></div><h3>شروحات الاستخدام</h3>${T.map(t=>`<div class=card><b>${e(t.title)}</b><img src="${e(t.img)}" style="width:100%"></div>`).join('')||'<p>لا شروحات بعد</p>'}<h3>مراسلة الإدارة</h3>${M.map(m=>`<p class="${m.from}">${e(m.text)}</p>`).join('')}<textarea id=tx rows=3 placeholder="اكتب رسالتك"></textarea><button class=b onclick="snd()">إرسال</button><h3>الخدمات المدفوعة</h3><div class=card><p>اكتب الخدمة التي ترغب بتفعيلها، وسيصل طلبك إلى الإدارة.</p><input id=paid-request placeholder="اسم الخدمة المطلوبة"><button class=b onclick="requestPaidActivation()">إرسال طلب التفعيل</button></div>`;
}
function restore(i){const f=i?.files?.[0];if(!f)return;const r=new FileReader();r.onload=()=>{try{const d=JSON.parse(r.result);if(!d.cust||!d.tx||!d.shop)throw new Error('bad backup');if(!confirm('سيتم استبدال البيانات الحالية ببيانات الملف. هل تريد المتابعة؟'))return;S=d;S.tx.forEach((t,n)=>{if(!t.i)t.i='o'+n});localStorage.setItem(K,JSON.stringify(S));if(U)syncPush();go('home')}catch{alert('ملف النسخة غير صالح أو لا يمكن قراءته.')}};r.readAsText(f)}

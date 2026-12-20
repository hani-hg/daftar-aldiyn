const ld=u=>new Promise((resolve,reject)=>{const s=document.createElement('script');s.src='https://www.gstatic.com/firebasejs/10.12.2/firebase-'+u+'-compat.js';s.onload=resolve;s.onerror=()=>reject(new Error('تعذر تحميل مكتبة Firebase: '+u));document.head.appendChild(s)});
let U=null,T=[],M=[],db,au,tm;
let PHONE_CONFIRMATION=null,PHONE_RECAPTCHA=null,PHONE_NUMBER_INPUT='',AUTH_METHOD='phone',AUTH_FLOW='login',PROFILE_EDIT=false,PROFILE_INITIAL={};
let REMEMBER_LOGIN=localStorage.getItem('rememberLogin')!=='false';
let AUTH_INIT_ERROR='',AUTH_MESSAGE='',PROFILE_ERROR='',TUTORIAL_ERROR='',MESSAGE_ERROR='',HELP_LOADING=false;
let ACTIVE_LISTENER_UID=null,USER_LISTENERS=[];

async function initFirebase(){
  try{
    await ld('app');await ld('auth');await ld('firestore');
    if(!window.firebase)throw new Error('Firebase SDK did not load');
    if(!firebase.apps.length)firebase.initializeApp(firebaseConfig);
    au=firebase.auth();db=firebase.firestore();AUTH_INIT_ERROR='';
    db.collection('ads').onSnapshot(s=>{
      const a=s.docs.map(d=>d.data().img).filter(Boolean);
      window.ADS=a;localStorage.ads=JSON.stringify(a);V==='home'&&render();
    },err=>console.error('تعذر تحميل الإعلانات:',err));
    au.onAuthStateChanged(handleAuthState,err=>{AUTH_MESSAGE=authMessageFor(err);console.error('Auth state error:',err);if(V==='account'||V==='help')render()});
    au.getRedirectResult().catch(err=>{authError(err)});
  }catch(err){AUTH_INIT_ERROR='تعذر تهيئة Firebase. تحقق من اتصال الإنترنت وإعدادات المشروع.';console.error('Firebase init error:',err);if(V==='account'||V==='help')render()}
}
initFirebase();

function firestoreMessage(err){
  const code=err?.code||'';
  if(code==='permission-denied')return 'رفض Firestore الوصول. تحقق من قواعد قراءة shops وtutorials/messages لحساب المستخدم.';
  if(code==='unavailable'||code==='deadline-exceeded')return 'تعذر الاتصال بـFirestore مؤقتاً. تحقق من الإنترنت ثم أعد المحاولة.';
  return 'تعذر تحميل بيانات Firestore ('+(code||'خطأ غير معروف')+').';
}
function stopUserListeners(){USER_LISTENERS.forEach(fn=>{try{fn()}catch{}});USER_LISTENERS=[];ACTIVE_LISTENER_UID=null;}
async function handleAuthState(user){
  U=user;PROFILE_ERROR='';TUTORIAL_ERROR='';MESSAGE_ERROR='';
  if(!user){stopUserListeners();T=[];M=[];HELP_LOADING=false;if(V==='help'||V==='account')render();return}
  listen(user.uid);
  if(V==='help'||V==='account')render();
  try{
    const snap=await db.collection('shops').doc(user.uid).get(),p=snap.exists?snap.data():{};
    PROFILE_INITIAL={name:p.name||(S.shop.name==='دفتر الديون'?'':S.shop.name)||'',address:p.address||S.shop.address||'',phone:p.phone||user.phoneNumber||S.shop.phone||''};
    if(!p.name||!p.address||!p.phone){PROFILE_EDIT=true;V='account';render();return}
    PROFILE_EDIT=false;
    if((!S.shop.name||S.shop.name==='دفتر الديون')&&p.name)S.shop.name=p.name;
    if(!S.shop.address&&p.address)S.shop.address=p.address;
    if(!S.shop.phone&&p.phone)S.shop.phone=p.phone;
    if(V==='account')V='home';
    if(V==='help'||V==='account')render();
  }catch(err){PROFILE_ERROR=firestoreMessage(err);console.error('Shop profile read failed (help listeners remain active):',err);if(V==='help'||V==='account')render()}
}
function listen(uid=U?.uid){
  if(!uid||!db||ACTIVE_LISTENER_UID===uid)return;
  stopUserListeners();ACTIVE_LISTENER_UID=uid;HELP_LOADING=true;
  USER_LISTENERS.push(db.collection('tutorials').onSnapshot(s=>{
    T=s.docs.map(d=>d.data()).sort((a,b)=>(Number(b.ts)||0)-(Number(a.ts)||0));
    TUTORIAL_ERROR='';HELP_LOADING=false;if(V==='help')render();
  },err=>{TUTORIAL_ERROR=firestoreMessage(err);HELP_LOADING=false;console.error('Tutorial read failed:',err);if(V==='help')render()}));
  USER_LISTENERS.push(db.collection('messages').where('uid','==',uid).onSnapshot(s=>{
    M=s.docs.map(d=>d.data()).sort((a,b)=>(Number(a.ts)||0)-(Number(b.ts)||0));
    MESSAGE_ERROR='';if(V==='help')render();
  },err=>{MESSAGE_ERROR=firestoreMessage(err);console.error('Message read failed:',err);if(V==='help')render()}));
}
function syncPush(){
  if(!U||!db||!navigator.onLine)return;
  clearTimeout(tm);
  tm=setTimeout(()=>db.collection('shops').doc(U.uid).set({name:S.shop.name,address:S.shop.address||'',phone:S.shop.phone||'',data:JSON.stringify(S),ts:Date.now()},{merge:true}).catch(err=>console.error('تعذر حفظ النسخة السحابية:',err)),1200);
}
window.syncPush=syncPush;
addEventListener('online',()=>syncPush());

function setAuthMethod(m){AUTH_METHOD=m;PHONE_CONFIRMATION=null;AUTH_MESSAGE='';render()}
function setAuthFlow(m){AUTH_FLOW=m;render()}
function setRemember(x){REMEMBER_LOGIN=!!x;localStorage.setItem('rememberLogin',String(REMEMBER_LOGIN));if(!REMEMBER_LOGIN){localStorage.removeItem('loginPhone');localStorage.removeItem('loginEmail');localStorage.removeItem('loginIdentifier')}}
function rememberValue(){const c=$('#remember');setRemember(!c||c.checked);const id=AUTH_METHOD==='phone'?$('#phone-number')?.value?.trim():$('#login-id')?.value?.trim();if(REMEMBER_LOGIN&&id)localStorage.setItem(AUTH_METHOD==='phone'?'loginPhone':'loginEmail',id)}
function showPassword(id,c){const x=document.getElementById(id);if(x)x.type=c.checked?'text':'password'}
function authMessageFor(err){const m={
  'auth/invalid-phone-number':'أدخل رقم الهاتف بصيغة دولية صحيحة، مثل ‎+963…‎.',
  'auth/too-many-requests':'تم تجاوز عدد المحاولات مؤقتاً. حاول لاحقاً.',
  'auth/quota-exceeded':'تم تجاوز حصة SMS في Firebase. تحقق من حصة المشروع والفوترة.',
  'auth/invalid-verification-code':'رمز التحقق غير صحيح.',
  'auth/code-expired':'انتهت صلاحية الرمز. أعد طلب رمز جديد.',
  'auth/captcha-check-failed':'فشل التحقق reCAPTCHA. أعد المحاولة وتحقق من النطاق وإعداد Phone.',
  'auth/invalid-app-credential':'تعذر التحقق من تطبيق الهاتف. راجع إعداد Phone وreCAPTCHA والنطاق المصرح.',
  'auth/operation-not-allowed':'طريقة تسجيل الدخول هذه غير مفعلة في Firebase Authentication.',
  'auth/unauthorized-domain':'نطاق الموقع غير مصرح به في Firebase Authentication > Authorized domains.',
  'auth/invalid-api-key':'مفتاح Firebase غير صالح؛ راجع firebase-config.js.',
  'auth/network-request-failed':'فشل الاتصال بخدمة Firebase. تحقق من الإنترنت وحاول مجدداً.',
  'auth/weak-password':'كلمة المرور قصيرة؛ استخدم 6 أحرف على الأقل.',
  'auth/email-already-in-use':'هذا البريد مسجل مسبقاً؛ اختر تسجيل الدخول أو الطريقة الأصلية.',
  'auth/invalid-email':'صيغة البريد الإلكتروني غير صحيحة.',
  'auth/invalid-credential':'بيانات الدخول غير صحيحة أو أن الحساب أُنشئ بطريقة تسجيل مختلفة.',
  'auth/user-not-found':'لا يوجد حساب بهذا البريد. اختر «إنشاء حساب» أو استخدم طريقة الدخول الأصلية.',
  'auth/wrong-password':'كلمة المرور غير صحيحة.',
  'auth/account-exists-with-different-credential':'هذا البريد مرتبط بطريقة دخول أخرى. سجّل بالطريقة الأصلية.',
  'auth/popup-blocked':'حظر المتصفح نافذة Google. اسمح بالنوافذ المنبثقة ثم أعد المحاولة.',
  'auth/popup-closed-by-user':'أُغلقت نافذة Google قبل اكتمال تسجيل الدخول.'
  };return m[err?.code]||'تعذر إتمام العملية ('+(err?.code||'خطأ غير معروف')+'). تحقق من Firebase والاتصال.';}
function authError(err){AUTH_MESSAGE=authMessageFor(err);console.error('Firebase Auth error:',err);const box=$('#auth-error');if(box)box.textContent=AUTH_MESSAGE;else if(V==='account')render();}
async function setPersistence(){await au.setPersistence(REMEMBER_LOGIN?firebase.auth.Auth.Persistence.LOCAL:firebase.auth.Auth.Persistence.SESSION)}
async function startPhoneOtp(){
  const phone=$('#phone-number')?.value.trim();if(!phone)return authError({code:'auth/invalid-phone-number'});
  PHONE_NUMBER_INPUT=phone;AUTH_MESSAGE='';rememberValue();
  try{
    await setPersistence();
    if(PHONE_RECAPTCHA){try{PHONE_RECAPTCHA.clear()}catch{}PHONE_RECAPTCHA=null}
    $('#recaptcha-container').innerHTML='';
    PHONE_RECAPTCHA=new firebase.auth.RecaptchaVerifier('recaptcha-container',{size:'normal'});
    await PHONE_RECAPTCHA.render();
    PHONE_CONFIRMATION=await au.signInWithPhoneNumber(phone,PHONE_RECAPTCHA);
    AUTH_MESSAGE='';render();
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
  try{await setPersistence();if(AUTH_FLOW==='signup')await au.createUserWithEmailAndPassword(email,password);else await au.signInWithEmailAndPassword(email,password);AUTH_MESSAGE=''}catch(err){authError(err)}
}
async function googleAuth(){
  AUTH_MESSAGE='';
  try{await setPersistence();const provider=new firebase.auth.GoogleAuthProvider();
    if(/iPhone|iPad|iPod|Android/i.test(navigator.userAgent))return await au.signInWithRedirect(provider);
    try{await au.signInWithPopup(provider)}catch(err){if(err?.code==='auth/popup-blocked'||err?.code==='auth/operation-not-supported-in-this-environment')await au.signInWithRedirect(provider);else throw err}
  }catch(err){authError(err)}
}
function authHTML(){
  if(!au)return `<div class=card>${e(AUTH_INIT_ERROR||'جارٍ الاتصال بخدمة الحسابات. تحقق من اتصال الإنترنت.')}</div>`;
  if(U&&!PROFILE_EDIT)return `<h2>الحساب</h2><div class=card><p>تم تسجيل الدخول: <b>${e(U.email||U.phoneNumber||'حساب Google')}</b></p>${PROFILE_ERROR?`<p class=red role=alert>${e(PROFILE_ERROR)}</p>`:''}<button class="b g" onclick="PROFILE_EDIT=true;PROFILE_INITIAL={name:S.shop.name,address:S.shop.address||'',phone:S.shop.phone||U.phoneNumber||''};render()">تعديل بيانات المحل</button><button class="b g" onclick="cloudBackup()">حفظ نسخة احتياطية في السحابة</button><button class="b g" onclick="pull()">استرجاع من السحابة</button><button class=b onclick="au.signOut()">تسجيل الخروج</button></div>`;
  if(U&&PROFILE_EDIT)return `<h2>${PROFILE_INITIAL.name?'بيانات المحل':'إكمال إنشاء الحساب'}</h2><p>أدخل بيانات المحل لحفظها مع حسابك.</p><div class=card><label>اسم البقالة</label><input id=shop-name required value="${e(PROFILE_INITIAL.name)}" placeholder="اسم البقالة"><label>العنوان</label><input id=shop-address required value="${e(PROFILE_INITIAL.address)}" placeholder="المدينة والحي أو العنوان"><label>رقم الهاتف</label><input id=shop-phone type=tel required value="${e(PROFILE_INITIAL.phone)}" placeholder="+963…"><button class=b onclick="saveProfile()">حفظ ومتابعة</button><button class="b g" onclick="au.signOut()">إلغاء وتسجيل الخروج</button></div>`;
  const remembered=e(localStorage.getItem(AUTH_METHOD==='phone'?'loginPhone':'loginEmail')||localStorage.getItem('loginIdentifier')||'');
  return `<h2>تسجيل الدخول / إنشاء حساب</h2><div class="row wr"><button class="b ${AUTH_METHOD==='phone'?'':'g'} sm" onclick="setAuthMethod('phone')">رقم الهاتف</button><button class="b ${AUTH_METHOD==='email'?'':'g'} sm" onclick="setAuthMethod('email')">البريد الإلكتروني</button><button class="b g sm" onclick="googleAuth()">Google</button></div><div class=card id=auth-form>${AUTH_METHOD==='phone'?`
    <label>رقم الهاتف بصيغة دولية</label><input id=phone-number type=tel inputmode=tel autocomplete=tel placeholder="+963…" value="${e(PHONE_NUMBER_INPUT||remembered)}">
    ${PHONE_CONFIRMATION?'<label>رمز التحقق الذي وصلك برسالة SMS</label><input id=otp-code inputmode=numeric autocomplete=one-time-code>':''}
    <label><input id=remember type=checkbox ${REMEMBER_LOGIN?'checked':''} onchange="setRemember(this.checked)"> تذكرني على هذا الجهاز</label><div id=recaptcha-container></div><button class=b onclick="${PHONE_CONFIRMATION?'verifyPhoneOtp()':'startPhoneOtp()'}">${PHONE_CONFIRMATION?'تحقق وتسجيل الدخول':'إرسال رمز التحقق'}</button>
    `:`
    <div class="row wr"><button class="b ${AUTH_FLOW==='login'?'':'g'} sm" onclick="setAuthFlow('login')">دخول</button><button class="b ${AUTH_FLOW==='signup'?'':'g'} sm" onclick="setAuthFlow('signup')">إنشاء حساب</button></div>
    <label>البريد الإلكتروني</label><input id=login-id type=email autocomplete=email value="${remembered}"><label>كلمة المرور</label><input id=password type=password autocomplete="${AUTH_FLOW==='signup'?'new-password':'current-password'}"><label><input type=checkbox onchange="showPassword('password',this)"> إظهار كلمة المرور</label><label><input id=remember type=checkbox ${REMEMBER_LOGIN?'checked':''} onchange="setRemember(this.checked)"> تذكرني على هذا الجهاز</label><button class=b onclick="emailAuth()">${AUTH_FLOW==='signup'?'إنشاء حساب بالبريد':'تسجيل الدخول بالبريد'}</button>
    `}<p id=auth-error class=red role=alert>${e(AUTH_MESSAGE)}</p></div><p class=card>بتسجيل الدخول على جهازك تختار حفظ الجلسة محلياً أو إنهاءها عند إغلاق المتصفح.</p>`;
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
  if(!au)return `<div class=card>${e(AUTH_INIT_ERROR||'جارٍ الاتصال... يلزم الإنترنت.')}</div>`;
  if(!U)return '<div class=card><p>سجّل الدخول للوصول إلى الشروحات ومراسلة الإدارة والخدمات.</p><button class=b onclick="go(\'account\')">الانتقال إلى تسجيل الدخول</button></div>';
  const errors=[PROFILE_ERROR,TUTORIAL_ERROR,MESSAGE_ERROR].filter(Boolean).map(x=>`<div class=card role=alert>${e(x)}</div>`).join('');
  const tutorials=T.length?T.map(t=>`<div class=card><b>${e(t.title||'شرح')}</b>${t.img?`<img src="${e(t.img)}" style="width:100%">`:''}</div>`).join(''):TUTORIAL_ERROR?'':HELP_LOADING?'<p>جارٍ تحميل الشروحات…</p>':'<p>لا شروحات بعد</p>';
  return `${errors}<div class=card><small>الحساب: ${e(U.email||U.phoneNumber||'Google')}</small></div><h3>شروحات الاستخدام</h3>${tutorials}<h3>مراسلة الإدارة</h3>${MESSAGE_ERROR?'':M.map(m=>`<p class="${m.from}">${e(m.text)}</p>`).join('')}<textarea id=tx rows=3 placeholder="اكتب رسالتك"></textarea><button class=b onclick="snd()">إرسال</button><h3>الخدمات المدفوعة</h3><div class=card><p>اكتب الخدمة التي ترغب بتفعيلها، وسيصل طلبك إلى الإدارة.</p><input id=paid-request placeholder="اسم الخدمة المطلوبة"><button class=b onclick="requestPaidActivation()">إرسال طلب التفعيل</button></div>`;
}
function restore(i){const f=i?.files?.[0];if(!f)return;const r=new FileReader();r.onload=()=>{try{const d=JSON.parse(r.result);if(!d.cust||!d.tx||!d.shop)throw new Error('bad backup');if(!confirm('سيتم استبدال البيانات الحالية ببيانات الملف. هل تريد المتابعة؟'))return;S=d;S.tx.forEach((t,n)=>{if(!t.i)t.i='o'+n});localStorage.setItem(K,JSON.stringify(S));if(U)syncPush();go('home')}catch{alert('ملف النسخة غير صالح أو لا يمكن قراءته.')}};r.readAsText(f)}

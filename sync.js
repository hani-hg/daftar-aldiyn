const ld=u=>new Promise((resolve,reject)=>{const s=document.createElement('script');s.src='https://www.gstatic.com/firebasejs/10.12.2/firebase-'+u+'-compat.js';s.onload=resolve;s.onerror=()=>reject(new Error('تعذر تحميل مكتبة Firebase: '+u));document.head.appendChild(s)});
let U=null,T=[],M=[],db,au,tm,SUPPORT={whatsapp:'',telegram:''};
let PHONE_CONFIRMATION=null,PHONE_RECAPTCHA=null,PHONE_NUMBER_INPUT='',AUTH_METHOD='email',AUTH_FLOW='login',AUTH_EMAIL_INPUT='',PROFILE_EDIT=false,PROFILE_INITIAL={};
let REMEMBER_LOGIN=localStorage.getItem('rememberLogin')!=='false';
let AUTH_INIT_ERROR='',AUTH_MESSAGE='',PROFILE_ERROR='',TUTORIAL_ERROR='',MESSAGE_ERROR='',MESSAGE_STATUS='',MESSAGE_SENDING=false,MESSAGE_DRAFT='',SUPPORT_ERROR='',HELP_LOADING=false;
const YEAR_MS=365*24*60*60*1000;let TRIAL_STARTED_AT=0,SUBSCRIPTION_UNTIL=0,SYNC_STATUS='local',SYNC_REFRESH_TIMER=null;
let ACTIVE_LISTENER_UID=null,USER_LISTENERS=[],PUBLIC_LISTENERS=[];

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
    listenPublicData();
    au.onAuthStateChanged(handleAuthState,err=>{AUTH_MESSAGE=authMessageFor(err);console.error('Auth state error:',err);if(V==='account'||V==='help')render()});
    au.getRedirectResult().catch(err=>{authError(err)});
  }catch(err){AUTH_INIT_ERROR='تعذر تهيئة Firebase. تحقق من اتصال الإنترنت وإعدادات المشروع.';console.error('Firebase init error:',err);if(V==='account'||V==='help')render()}
}
function listenPublicData(){
  HELP_LOADING=true;
  PUBLIC_LISTENERS.push(db.collection('tutorials').onSnapshot(s=>{
    T=s.docs.map(d=>d.data()).sort((a,b)=>(Number(b.ts)||0)-(Number(a.ts)||0));
    TUTORIAL_ERROR='';HELP_LOADING=false;if(V==='help')render();
  },err=>{TUTORIAL_ERROR=firestoreMessage(err);HELP_LOADING=false;console.error('Public tutorial read failed:',err);if(V==='help')render()}));
  PUBLIC_LISTENERS.push(db.collection('settings').doc('public').onSnapshot(s=>{
    SUPPORT=s.exists?(s.data().support||{}):{whatsapp:'',telegram:''};SUPPORT_ERROR='';if(V==='help'||V==='account')render();
  },err=>{SUPPORT_ERROR=firestoreMessage(err);console.error('Public support settings read failed:',err);if(V==='help')render()}));
}
initFirebase();

function firestoreMessage(err){
  const code=err?.code||'';
  if(code==='permission-denied')return 'رفض Firestore الوصول. تحقق من قواعد قراءة shops وtutorials/messages لحساب المستخدم.';
  if(code==='unavailable'||code==='deadline-exceeded')return 'تعذر الاتصال بـFirestore مؤقتاً. تحقق من الإنترنت ثم أعد المحاولة.';
  return 'تعذر تحميل بيانات Firestore ('+(code||'خطأ غير معروف')+').';
}
function stopUserListeners(){USER_LISTENERS.forEach(fn=>{try{fn()}catch{}});USER_LISTENERS=[];ACTIVE_LISTENER_UID=null;}
function timestampMillis(value){if(!value)return 0;if(typeof value.toMillis==='function')return value.toMillis();if(value instanceof Date)return value.getTime();const n=Number(value);return Number.isFinite(n)?n:0}
function refreshSyncStatus(){const now=Date.now();SYNC_STATUS=SUBSCRIPTION_UNTIL>now?'paid':TRIAL_STARTED_AT&&now<TRIAL_STARTED_AT+YEAR_MS?'trial':TRIAL_STARTED_AT?'expired':'unavailable'}
function scheduleSyncRefresh(){clearTimeout(SYNC_REFRESH_TIMER);refreshSyncStatus();const end=SYNC_STATUS==='paid'?SUBSCRIPTION_UNTIL:SYNC_STATUS==='trial'?TRIAL_STARTED_AT+YEAR_MS:0,delay=end-Date.now();if(delay>0)SYNC_REFRESH_TIMER=setTimeout(()=>{refreshSyncStatus();if(V==='account'||V==='shop')render();scheduleSyncRefresh()},Math.min(delay+50,2147483000))}
function hasCloudAccess(){refreshSyncStatus();return SYNC_STATUS==='paid'||SYNC_STATUS==='trial'}
window.hasCloudAccess=hasCloudAccess;
function syncAccessLabel(){refreshSyncStatus();if(SYNC_STATUS==='trial')return `مزامنة سحابية مجانية حتى ${new Date(TRIAL_STARTED_AT+YEAR_MS).toLocaleDateString('ar')}`;if(SYNC_STATUS==='paid')return `الاشتراك المدفوع فعال حتى ${new Date(SUBSCRIPTION_UNTIL).toLocaleDateString('ar')}`;if(SYNC_STATUS==='expired')return 'انتهت السنة المجانية؛ بياناتك وميزات التطبيق المحلية تبقى متاحة.';return 'المزامنة السحابية غير متاحة حالياً؛ يمكنك متابعة الاستخدام محلياً.'}
async function handleAuthState(user){
  U=user;PROFILE_ERROR='';MESSAGE_ERROR='';
  if(!user){stopUserListeners();M=[];TRIAL_STARTED_AT=0;SUBSCRIPTION_UNTIL=0;SYNC_STATUS='local';clearTimeout(SYNC_REFRESH_TIMER);PROFILE_EDIT=false;if(V==='help'||V==='account')render();return}
  listen(user.uid);
  if(V==='help'||V==='account')render();
  try{
    const ref=db.collection('shops').doc(user.uid);let snap=await ref.get();let p=snap.exists?snap.data():{};
    if(!p.trialStartedAt){
      await ref.set({trialStartedAt:firebase.firestore.FieldValue.serverTimestamp()},{merge:true});
      snap=await ref.get();p=snap.exists?snap.data():{};
    }
    TRIAL_STARTED_AT=timestampMillis(p.trialStartedAt);SUBSCRIPTION_UNTIL=timestampMillis(p.subscriptionUntil);scheduleSyncRefresh();
    PROFILE_INITIAL={name:p.name||(S.shop.name==='دفتر الديون'?'':S.shop.name)||'',address:p.address||S.shop.address||'',phone:p.phone||user.phoneNumber||S.shop.phone||''};
    if(!p.name||!p.address||!p.phone){PROFILE_EDIT=true;V='account';render();return}
    PROFILE_EDIT=false;
    if((!S.shop.name||S.shop.name==='دفتر الديون')&&p.name)S.shop.name=p.name;
    if(!S.shop.address&&p.address)S.shop.address=p.address;
    if(!S.shop.phone&&p.phone)S.shop.phone=p.phone;
    if(V==='account')V='home';
    if(V==='help'||V==='account'||V==='home')render();
    if(hasCloudAccess())syncPush();
  }catch(err){PROFILE_ERROR=firestoreMessage(err);SYNC_STATUS='unavailable';console.error('Shop profile/trial read failed; local features remain enabled:',err);if(V==='help'||V==='account')render()}
}
function listen(uid=U?.uid){
  if(!uid||!db||ACTIVE_LISTENER_UID===uid)return;
  stopUserListeners();ACTIVE_LISTENER_UID=uid;
  USER_LISTENERS.push(db.collection('shops').doc(uid).onSnapshot(s=>{if(!s.exists)return;const p=s.data(),before=SYNC_STATUS;TRIAL_STARTED_AT=timestampMillis(p.trialStartedAt);SUBSCRIPTION_UNTIL=timestampMillis(p.subscriptionUntil);scheduleSyncRefresh();if((V==='account'||V==='shop')&&before!==SYNC_STATUS)render()},err=>{PROFILE_ERROR=firestoreMessage(err);console.error('Shop profile listener failed:',err);if(V==='account'||V==='shop')render()}));
  USER_LISTENERS.push(db.collection('messages').where('uid','==',uid).onSnapshot(s=>{
    M=s.docs.map(d=>d.data()).sort((a,b)=>(Number(a.ts)||0)-(Number(b.ts)||0));
    MESSAGE_ERROR='';if(V==='help')render();
  },err=>{MESSAGE_ERROR=firestoreMessage(err);console.error('Message read failed:',err);if(V==='help')render()}));
}
function syncPush(){
  if(!U||!db||!navigator.onLine||!hasCloudAccess())return;
  clearTimeout(tm);
  tm=setTimeout(()=>{if(!hasCloudAccess())return;db.collection('shops').doc(U.uid).set({name:S.shop.name,address:S.shop.address||'',phone:S.shop.phone||'',data:JSON.stringify(S),ts:Date.now()},{merge:true}).catch(err=>console.error('تعذر حفظ النسخة السحابية:',err))},1200);
}
window.syncPush=syncPush;
addEventListener('online',()=>syncPush());

function setAuthMethod(m){AUTH_METHOD=m;PHONE_CONFIRMATION=null;AUTH_MESSAGE='';render()}
function setAuthFlow(m){AUTH_EMAIL_INPUT=$('#login-id')?.value?.trim()||AUTH_EMAIL_INPUT;AUTH_FLOW=m;AUTH_MESSAGE='';render()}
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
async function resetPassword(){
  const email=$('#login-id')?.value.trim();if(!email)return authError({code:'auth/invalid-email'});
  try{await au.sendPasswordResetEmail(email);AUTH_MESSAGE='أرسلنا رابط إعادة تعيين كلمة المرور إلى بريدك الإلكتروني.';render()}
  catch(err){authError(err)}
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
  if(U&&PROFILE_EDIT)return `<div class="card account-status"><span class="status-dot"></span><b>حالة الحساب: مسجل</b><p>${e(syncAccessLabel())}</p></div><h2>${PROFILE_INITIAL.name?'بيانات المحل':'إكمال بيانات المحل'}</h2><p>أدخل بيانات المحل لإعداد المزامنة. تبقى ميزات التطبيق المحلية متاحة.</p><div class=card><label>اسم البقالة</label><input id=shop-name required value="${e(PROFILE_INITIAL.name)}" placeholder="اسم البقالة"><label>العنوان</label><input id=shop-address required value="${e(PROFILE_INITIAL.address)}" placeholder="المدينة والحي أو العنوان"><label>رقم الهاتف</label><input id=shop-phone type=tel required value="${e(PROFILE_INITIAL.phone)}" placeholder="+963…"><button class=b onclick="saveProfile()">حفظ ومتابعة المزامنة</button><button class="b g" onclick="au.signOut()">إلغاء وتسجيل الخروج</button></div>`;
  if(U)return `<h2>حسابي</h2><div class="card account-status"><span class="status-dot"></span><b>حالة الحساب: مسجل</b><p>${e(U.email||'حساب Google')}</p><small>${e(syncAccessLabel())}</small>${PROFILE_ERROR?`<p class=red role=alert>${e(PROFILE_ERROR)}</p>`:''}</div><button class="b g" onclick="au.signOut()">تسجيل الخروج</button>`;
  const remembered=e(AUTH_EMAIL_INPUT||localStorage.getItem('loginEmail')||localStorage.getItem('loginIdentifier')||'');
  const tabs=[['login','تسجيل الدخول'],['signup','إنشاء حساب جديد'],['forgot','نسيت كلمة المرور']];
  const passwordField=AUTH_FLOW==='forgot'?'':`<label for=password>كلمة المرور</label><input id=password type=password autocomplete="${AUTH_FLOW==='signup'?'new-password':'current-password'}" placeholder="${AUTH_FLOW==='signup'?'أنشئ كلمة مرور':'أدخل كلمة المرور'}"><label class="check-row"><input type=checkbox onchange="showPassword('password',this)"> إظهار كلمة المرور</label>${AUTH_FLOW==='login'?`<label class="check-row"><input id=remember type=checkbox ${REMEMBER_LOGIN?'checked':''} onchange="setRemember(this.checked)"> تذكرني على هذا الجهاز</label>`:''}`;
  const action=AUTH_FLOW==='forgot'?'resetPassword()':'emailAuth()',actionLabel=AUTH_FLOW==='signup'?'إنشاء الحساب':AUTH_FLOW==='forgot'?'إرسال رابط إعادة التعيين':'تسجيل الدخول';
  return `<section class="auth-wrap"><div class="auth-intro"><span class="eyebrow">دفتر الديون</span><h2>${AUTH_FLOW==='signup'?'ابدأ حسابك الجديد':AUTH_FLOW==='forgot'?'استعادة الحساب':'مرحباً بعودتك'}</h2><p>${AUTH_FLOW==='forgot'?'أدخل بريدك الإلكتروني وسنرسل لك رابطاً آمناً لإعادة تعيين كلمة المرور.':'بياناتك المحلية متاحة دائماً. سجّل للدخول ومزامنة بيانات محلك بأمان.'}</p></div><div class="auth-card"><div class="auth-tabs" role=tablist>${tabs.map(([id,label])=>`<button role=tab aria-selected="${AUTH_FLOW===id}" class="auth-tab ${AUTH_FLOW===id?'active':''}" onclick="setAuthFlow('${id}')">${label}</button>`).join('')}</div><label for=login-id>البريد الإلكتروني</label><input id=login-id type=email autocomplete=email placeholder="name@example.com" value="${remembered}" oninput="AUTH_EMAIL_INPUT=this.value"><label class="phone-note">تسجيل الدخول برقم الهاتف غير متاح حالياً بسبب قيود إرسال رسائل التحقق إلى سوريا. استخدم البريد الإلكتروني أو Google.</label>${passwordField}<button class="b auth-submit" onclick="${action}">${actionLabel}</button><p id=auth-error class="auth-message" role=alert>${e(AUTH_MESSAGE)}</p>${AUTH_FLOW!=='forgot'?`<div class="auth-divider"><span>أو</span></div><button class="google-button" onclick="googleAuth()"><span class="google-mark">G</span><span>المتابعة باستخدام Google</span></button>`:''}</div><p class="local-note">حالة الحساب: محلي · يمكنك استخدام الزبائن والديون والتقارير والنسخ الاحتياطية محلياً دون تسجيل.</p></section>`;
}
function cloudActionsHTML(){
  if(!U)return '<div class=card>هذه النسخة محلية. سجّل الدخول بالبريد أو Google للحصول على سنة مجانية من المزامنة؛ النسخ الاحتياطية المحلية تعمل دائماً.</div>';
  if(!hasCloudAccess())return `<div class=card>${e(syncAccessLabel())}<button class=b onclick="requestPaidActivation()">تفعيل الاشتراك المدفوع</button></div>`;
  return `<div class=card><p>${e(syncAccessLabel())}</p><button class="b g" onclick="cloudBackup()">حفظ نسخة في Firebase</button><button class="b g" onclick="pull()">استرجاع من Firebase</button></div>`;
}
async function saveProfile(){
  if(!U)return;
  const name=$('#shop-name').value.trim(),address=$('#shop-address').value.trim(),phone=$('#shop-phone').value.trim();
  if(!name||!address||!phone){alert('أكمل اسم البقالة والعنوان ورقم الهاتف.');return}
  S.shop={...S.shop,name,address,phone};localStorage.setItem(K,JSON.stringify(S));PROFILE_EDIT=false;PROFILE_INITIAL={name,address,phone};
  try{await db.collection('shops').doc(U.uid).set({name,address,phone,ts:Date.now()},{merge:true});listen();V='home';render();if(hasCloudAccess())syncPush()}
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
  if(!U||!db)return alert('سجّل الدخول بالبريد أو Google لتفعيل المزامنة السحابية.');
  if(!hasCloudAccess())return alert('انتهت السنة المجانية. يمكنك متابعة كل الميزات محلياً أو طلب تفعيل الاشتراك.');
  try{await db.collection('shops').doc(U.uid).set({name:S.shop.name,address:S.shop.address||'',phone:S.shop.phone||'',data:JSON.stringify(S),ts:Date.now()},{merge:true});alert('تم حفظ النسخة الاحتياطية في Firebase.')}
  catch(err){alert('تعذر حفظ النسخة السحابية. تحقق من الاتصال وقواعد Firestore.');console.error(err)}
}
async function pull(){
  if(!U||!db)return alert('سجّل الدخول أولاً.');if(!hasCloudAccess())return alert('المزامنة السحابية منتهية؛ يمكنك متابعة الاستخدام المحلي أو طلب تفعيل الاشتراك.');
  try{const snap=await db.collection('shops').doc(U.uid).get();if(!snap.exists||!snap.data().data)return alert('لا توجد نسخة سحابية لهذا الحساب.');
    if(!confirm('سيتم استبدال البيانات الحالية على هذا الجهاز بنسخة Firebase. هل تريد المتابعة؟'))return;
    const d=JSON.parse(snap.data().data);if(!d.cust||!d.tx)throw new Error('نسخة غير صالحة');S=d;
    S.shop={...S.shop,name:snap.data().name||S.shop.name,address:snap.data().address||S.shop.address||'',phone:snap.data().phone||S.shop.phone||''};
    S.tx.forEach((t,i)=>{if(!t.i)t.i='o'+i});localStorage.setItem(K,JSON.stringify(S));render();
  }catch(err){alert('تعذر استرجاع النسخة السحابية.');console.error(err)}
}
async function snd(){const input=$('#tx'),t=(input?.value??MESSAGE_DRAFT).trim();if(!U)return alert('سجّل الدخول أولاً لإرسال رسالة إلى الإدارة.');if(!db)return alert('تعذر الاتصال بخدمة الرسائل حالياً.');if(!t)return alert('اكتب رسالتك أولاً.');if(t.length>2000)return alert('الحد الأقصى للرسالة 2000 حرف.');if(MESSAGE_SENDING)return;MESSAGE_DRAFT=t;MESSAGE_ERROR='';MESSAGE_STATUS='';MESSAGE_SENDING=true;if(V==='help')render();try{await db.collection('messages').add({uid:U.uid,shop:S.shop.name||'محل',from:'shop',text:t,ts:Date.now()});MESSAGE_DRAFT='';MESSAGE_STATUS='تم إرسال رسالتك إلى الإدارة بنجاح.';MESSAGE_SENDING=false;if(V==='help')render()}catch(err){MESSAGE_ERROR=firestoreMessage(err);MESSAGE_SENDING=false;console.error('Shop message send failed:',err);if(V==='help')render()}}
async function requestPaidActivation(){
  if(!U)return alert('سجّل الدخول بالبريد أو Google أولاً، أو تواصل مع الإدارة عبر صفحة المساعدة.');
  if(!db)return alert('تعذر الاتصال بخدمة الطلبات.');
  try{await db.collection('messages').add({uid:U.uid,shop:S.shop.name,from:'shop',text:'طلب تفعيل اشتراك المزامنة السحابية المدفوع.',ts:Date.now()});alert('أُرسل طلب الاشتراك إلى الإدارة. ستتم متابعة التفعيل بعد التحقق من الدفع.');}
  catch(err){alert('تعذر إرسال الطلب. استخدم أرقام التواصل في صفحة المساعدة.');console.error(err)}
}
function supportLinksHTML(){
  let wa=String(SUPPORT.whatsapp||'').replace(/\D/g,'');if(wa.startsWith('00'))wa=wa.slice(2);
  const raw=String(SUPPORT.telegram||'').trim();
  const tgUrl=/^https:\/\/(t\.me|telegram\.me)\//i.test(raw)?raw:/^@[A-Za-z0-9_]{5,32}$/.test(raw)?'https://t.me/'+raw.slice(1):'';
  return `<section class="card help-card" aria-labelledby="help-contact-title"><h2 class=help-card-title id=help-contact-title><svg viewBox="0 0 24 24" aria-hidden=true><path d="M22 16.9v3a2 2 0 0 1-2.2 2A19.8 19.8 0 0 1 11.2 19a19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7l.5 2.7a2 2 0 0 1-.6 1.8L7.7 9.5a16 16 0 0 0 6.8 6.8l1.3-1.3a2 2 0 0 1 1.8-.6l2.7.5a2 2 0 0 1 1.7 2z"/></svg>أرقام التواصل</h2><div class=help-contact-links>${wa?`<a class="help-contact-link help-whatsapp" href="https://wa.me/${e(wa)}" target="_blank" rel="noopener noreferrer"><svg viewBox="0 0 24 24" aria-hidden=true><path d="M20.5 11.5a8.5 8.5 0 0 1-12.6 7.4L3 20l1.2-4.7A8.5 8.5 0 1 1 20.5 11.5z"/><path d="M8.5 8.2c.3-.7.6-.7 1-.7h.4c.2 0 .4.1.5.4l.8 1.8c.1.2.1.4-.1.6l-.6.7c-.2.2-.2.4-.1.6a7 7 0 0 0 2.9 2.9c.2.1.4.1.6-.1l.8-1c.2-.2.4-.3.6-.2l1.7.8c.3.1.4.3.4.5 0 .3-.1 1.1-.7 1.6-.6.5-1.3.7-2.1.5-1.1-.3-2.4-.9-3.8-2.1-1.5-1.3-2.5-2.8-2.8-3.9-.3-.9-.1-1.7.5-2.4z"/></svg><span>واتساب الإدارة</span></a>`:''}${tgUrl?`<a class="help-contact-link" href="${e(tgUrl)}" target="_blank" rel="noopener noreferrer"><svg viewBox="0 0 24 24" aria-hidden=true><path d="m22 3-7 18-4-8-8-4z"/><path d="M22 3 11 13"/></svg><span>تيليجرام الإدارة</span></a>`:''}${!wa&&!tgUrl?'<p class=help-muted>لم تُضف الإدارة أرقام التواصل بعد؛ يمكن ضبطها من لوحة الإدارة.</p>':''}${SUPPORT_ERROR?`<p class=help-error role=alert>${e(SUPPORT_ERROR)}</p>`:''}</div></section>`;
}
function helpHTML(){
  if(!au)return `<div class=card>${e(AUTH_INIT_ERROR||'جارٍ الاتصال بخدمات المساعدة.')}</div>`;
  const tutorials=T.length?T.map(t=>{
    const title=t.title||'شرح الاستخدام';
    const thumb=t.img?`<img src="${e(t.img)}" alt="" loading="lazy">`:'<svg viewBox="0 0 24 24" aria-hidden=true><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v17H6.5A2.5 2.5 0 0 0 4 22zM4 5.5v14A2.5 2.5 0 0 1 6.5 17H20"/></svg>';
    const expanded=t.img?`<img class=help-tutorial-full src="${e(t.img)}" alt="${e(title)}" loading="lazy"><p class=help-tutorial-caption>${e(title)}</p>`:'<p class=help-muted>لا تتوفر صورة لهذا الشرح حالياً.</p>';
    return `<details class=help-tutorial><summary><span class=help-tutorial-thumb>${thumb}</span><span class=help-tutorial-name>${e(title)}</span><span class=help-toggle-label>عرض/إخفاء الشرح</span><svg class=help-chevron viewBox="0 0 24 24" aria-hidden=true><path d="m6 9 6 6 6-6"/></svg></summary><div class=help-tutorial-content>${expanded}</div></details>`;
  }).join(''):TUTORIAL_ERROR?`<div class=help-empty role=alert>${e(TUTORIAL_ERROR)}</div>`:HELP_LOADING?'<p class=help-muted>جارٍ تحميل الشروحات…</p>':'<div class=help-empty>لا توجد شروحات مضافة حالياً.</div>';
  const messageArea=U?`<section class="card help-card" aria-labelledby=help-message-title><h2 class=help-card-title id=help-message-title><svg viewBox="0 0 24 24" aria-hidden=true><path d="M4 5h16v12H9l-5 4zM8 9h8M8 13h5"/></svg>مراسلة الإدارة</h2><p class=help-muted>اكتب استفسارك أو رسالتك، وستصل إلى فريق الإدارة.</p>${MESSAGE_ERROR?`<p class=help-error role=alert>${e(MESSAGE_ERROR)}</p>`:''}${M.map(m=>`<p class="help-message ${m.from==='admin'?'help-message-admin':'help-message-shop'}">${e(m.text)}</p>`).join('')}<label class=sr-only for=tx>نص الرسالة</label><textarea id=tx rows=3 maxlength=2000 placeholder="اكتب رسالتك هنا…" oninput="MESSAGE_DRAFT=this.value" ${MESSAGE_SENDING?'disabled':''}>${e(MESSAGE_DRAFT)}</textarea><button class="b help-send" onclick="snd()" ${MESSAGE_SENDING?'disabled':''}>${MESSAGE_SENDING?'جارٍ الإرسال…':'إرسال الرسالة'}</button><p class="help-status ${MESSAGE_STATUS?'':'is-empty'}" role=status aria-live=polite>${e(MESSAGE_STATUS)}</p></section>`:`<section class="card help-card"><h2 class=help-card-title><svg viewBox="0 0 24 24" aria-hidden=true><path d="M4 5h16v12H9l-5 4zM8 9h8M8 13h5"/></svg>مراسلة الإدارة</h2><p class=help-muted>لإرسال رسالة من داخل التطبيق، سجّل الدخول أولاً. يمكنك استخدام أرقام التواصل أدناه.</p><button class="b g" onclick="go(\'account\')">الانتقال إلى تسجيل الدخول</button></section>`;
  const termsSections=[
    ['1. طبيعة الخدمة','يهدف التطبيق إلى تنظيم سجلات الزبائن والديون والتسديدات ومتابعتها. وهو أداة تسجيل وإدارة، ولا يضمن تحصيل أي مبلغ أو خلو البيانات المدخلة من الأخطاء.'],
    ['2. الحساب والبيانات','يتحمل مستخدم التطبيق مسؤولية حماية بيانات الدخول ومراجعة صحة المعلومات التي يدخلها. احفظ بيانات الدخول ولا تشاركها مع أشخاص غير مخولين.'],
    ['3. الاستخدام المقبول','يُستخدم التطبيق لإدارة سجلات المحل والبيانات التي يحق للمستخدم التعامل معها. لا تستخدمه لإدخال بيانات مضللة أو للوصول إلى بيانات الغير دون إذن.'],
    ['4. الحفظ والنسخ الاحتياطي والمزامنة','قد تُحفظ البيانات على الجهاز أو تُزامن سحابياً عند تسجيل الدخول وتوفر الخدمة. يُنصح بإنشاء نسخ احتياطية دورية؛ تعتمد المزامنة على اتصال الإنترنت وخدمات الطرف الثالث.'],
    ['5. الخدمات المدفوعة','قد تتوفر مزايا سحابية مدفوعة وفق ما تعلنه الإدارة داخل التطبيق. راجع تفاصيل المدة والسعر وآلية التفعيل التي تقدمها الإدارة قبل إتمام أي دفع.'],
    ['6. الخصوصية والأمان','أدخل البيانات اللازمة لاستخدامك فقط، واتخذ الاحتياطات المناسبة لحماية الجهاز والحساب. لا تُدخل معلومات شديدة الحساسية إذا لم تكن ضرورية لإدارة سجلاتك.'],
    ['7. الدعم والتحديثات','يمكن التواصل مع الإدارة من قسم المساعدة. قد تتغير خصائص التطبيق أو هذه المسودة عند تحديث التطبيق، وينبغي الرجوع إلى النسخة المعروضة في التطبيق.']
  ].map(([title,text],i)=>`<details class=terms-topic ${i===0?'open':''}><summary><span>${e(title)}</span><svg class=help-chevron viewBox="0 0 24 24" aria-hidden=true><path d="m6 9 6 6 6-6"/></svg></summary><div class=terms-topic-body><p>${e(text)}</p></div></details>`).join('');
  const terms=`<section class="card help-card help-terms-card" aria-labelledby=help-terms-title><details class=help-accordion><summary class=help-card-title id=help-terms-title><svg viewBox="0 0 24 24" aria-hidden=true><path d="M5 3h14a2 2 0 0 1 2 2v16H7a4 4 0 0 1 0-8h14M7 13V5a2 2 0 0 0-2-2"/><path d="M9 7h7M9 10h6"/></svg><span>شروط الاستخدام</span><span class=help-toggle-label>عرض/إخفاء الشروط</span><svg class=help-chevron viewBox="0 0 24 24" aria-hidden=true><path d="m6 9 6 6 6-6"/></svg></summary><div class=help-accordion-body><p class=terms-draft-note>تنبيه: هذه صياغة أولية لتنظيم المحتوى، وليست شروطاً رسمية معتمدة. ينبغي على مالك التطبيق مراجعتها واعتمادها قبل نشرها كوثيقة قانونية.</p><div class=terms-topic-list>${termsSections}</div></div></details></section>`;
  return `<div class=help-page><p class="help-intro">الشروحات وطرق التواصل مع الإدارة في مكان واحد.</p>${terms}${messageArea}${supportLinksHTML()}<section class="card help-card help-tutorials-card" aria-labelledby=help-tutorials-title><h2 class=help-card-title id=help-tutorials-title><svg viewBox="0 0 24 24" aria-hidden=true><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v17H6.5A2.5 2.5 0 0 0 4 22zM4 5.5v14A2.5 2.5 0 0 1 6.5 17H20"/><path d="M8 7h8M8 11h6"/></svg>شروحات الاستخدام</h2><p class=help-muted>اضغط على عنوان الشرح لعرض الصورة أو إخفائها.</p><div class=help-tutorial-list>${tutorials}</div></section></div>`;
}
function restore(i){const f=i?.files?.[0];if(!f)return;const r=new FileReader();r.onload=()=>{try{const d=JSON.parse(r.result);if(!d.cust||!d.tx||!d.shop)throw new Error('bad backup');if(!confirm('سيتم استبدال البيانات الحالية ببيانات الملف. هل تريد المتابعة؟'))return;S=d;S.tx.forEach((t,n)=>{if(!t.i)t.i='o'+n});localStorage.setItem(K,JSON.stringify(S));if(U)syncPush();go('home')}catch{alert('ملف النسخة غير صالح أو لا يمكن قراءته.')}};r.readAsText(f)}

window.authHTML=authHTML;window.helpHTML=helpHTML;window.cloudActionsHTML=cloudActionsHTML;window.supportLinksHTML=supportLinksHTML;

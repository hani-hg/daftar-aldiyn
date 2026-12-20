const ld=u=>new Promise((resolve,reject)=>{const s=document.createElement('script');s.src='https://www.gstatic.com/firebasejs/10.12.2/firebase-'+u+'-compat.js';s.onload=resolve;s.onerror=()=>reject(new Error('تعذر تحميل مكتبة Firebase: '+u));document.head.appendChild(s)});
let U=null,T=[],M=[],db,au,tm,SUPPORT={whatsapp:'',telegram:''};
let PHONE_CONFIRMATION=null,PHONE_RECAPTCHA=null,PHONE_NUMBER_INPUT='',AUTH_METHOD='email',AUTH_FLOW='login',AUTH_EMAIL_INPUT='',PROFILE_EDIT=false,PROFILE_INITIAL={};
let REMEMBER_LOGIN=localStorage.getItem('rememberLogin')!=='false';
let AUTH_INIT_ERROR='',AUTH_MESSAGE='',PROFILE_ERROR='',TUTORIAL_ERROR='',MESSAGE_ERROR='',SUPPORT_ERROR='',HELP_LOADING=false;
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
function snd(){const t=$('#tx')?.value.trim();if(!t||!U)return;db.collection('messages').add({uid:U.uid,shop:S.shop.name,from:'shop',text:t,ts:Date.now()}).then(()=>{$('#tx').value='';alert('تم إرسال رسالتك إلى الإدارة.')}).catch(err=>{alert('تعذر إرسال الرسالة.');console.error(err)})}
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
  return `<h3>التواصل مع الإدارة</h3><div class=card>${wa?`<a class=b href="https://wa.me/${e(wa)}" target=_blank rel=noopener>واتساب الإدارة: +${e(wa)}</a>`:''}${tgUrl?`<a class="b g" href="${e(tgUrl)}" target=_blank rel=noopener>تيليجرام الإدارة: ${e(raw)}</a>`:''}${!wa&&!tgUrl?'<p>لم تُضف الإدارة أرقام التواصل بعد؛ يمكن ضبطها من لوحة الإدارة.</p>':''}${SUPPORT_ERROR?`<p class=red>${e(SUPPORT_ERROR)}</p>`:''}</div>`;
}
function helpHTML(){
  if(!au)return `<div class=card>${e(AUTH_INIT_ERROR||'جارٍ الاتصال بخدمات المساعدة.')}</div>`;
  const tutorials=T.length?T.map(t=>`<div class=card><b>${e(t.title||'شرح')}</b>${t.img?`<img src="${e(t.img)}" style="width:100%" alt="${e(t.title||'شرح')}">`:''}</div>`).join(''):TUTORIAL_ERROR?`<div class=card role=alert>${e(TUTORIAL_ERROR)}</div>`:HELP_LOADING?'<p>جارٍ تحميل الشروحات…</p>':'<div class=card>لا شروحات بعد.</div>';
  const messageArea=U?`${MESSAGE_ERROR?`<div class=card role=alert>${e(MESSAGE_ERROR)}</div>`:''}${M.map(m=>`<p class="${m.from}">${e(m.text)}</p>`).join('')}<textarea id=tx rows=3 placeholder="اكتب رسالتك للإدارة"></textarea><button class=b onclick="snd()">إرسال رسالة</button>`:'<div class=card>لإرسال رسالة من داخل التطبيق، سجّل الدخول. يمكنك أيضاً التواصل مباشرة عبر واتساب أو تيليجرام.</div>';
  return `<p class=card>المساعدة والشروحات متاحة للجميع دون الحاجة إلى تسجيل الدخول.</p><h3>شروحات الاستخدام</h3>${tutorials}${supportLinksHTML()}<h3>مراسلة الإدارة</h3>${messageArea}`;
}
function restore(i){const f=i?.files?.[0];if(!f)return;const r=new FileReader();r.onload=()=>{try{const d=JSON.parse(r.result);if(!d.cust||!d.tx||!d.shop)throw new Error('bad backup');if(!confirm('سيتم استبدال البيانات الحالية ببيانات الملف. هل تريد المتابعة؟'))return;S=d;S.tx.forEach((t,n)=>{if(!t.i)t.i='o'+n});localStorage.setItem(K,JSON.stringify(S));if(U)syncPush();go('home')}catch{alert('ملف النسخة غير صالح أو لا يمكن قراءته.')}};r.readAsText(f)}

window.authHTML=authHTML;window.helpHTML=helpHTML;window.cloudActionsHTML=cloudActionsHTML;window.supportLinksHTML=supportLinksHTML;

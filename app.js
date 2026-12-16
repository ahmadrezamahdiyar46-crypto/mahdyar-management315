(()=>{"use strict";
const SUPABASE_URL="https://xmcgqvjrvfqwbycaizfq.supabase.co",KEY="sb_publishable_LK5pyhUstewxqsubABxj4A_Y3NzDHIt";
const VAPID_PUBLIC_KEY="BDk3JUWtpi5QKcuhsNBqSmV6WFW40z1hqI0V52_PWq3nK6GHPZgR4Gxs8n3sXQf4BtPbCDXF-tj7WQeWxX-DhlU";
const db=window.supabase.createClient(SUPABASE_URL,KEY,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true}});
const $=id=>document.getElementById(id),S={user:null,profile:null,depts:[],dept:null,view:"dashboard",adminView:"overview",adminInMemberPanel:false,sessionId:null,heartbeat:null,notificationChannel:null,siteSettingsChannel:null,siteSettingsPoll:null,siteSettingsRefreshAt:0,heartbeatBusy:false,chatRefreshTimer:null,chatChannelMode:null,signedUrlCache:new Map()};
const titles={dashboard:"پنل اصلی",notices:"اعلان‌ها",inventory:"انبار تجهیزات",lending:"امانت‌دهی",received:"امانت‌گیری",chat:"گفت‌وگو",reports:"گزارش‌ها",letters:"نامه‌ها",management:"مدیریت سامانه"};
const memberNavLabels={dashboard:"پنل اصلی",notices:"اعلان‌ها",inventory:"انبار تجهیزات",lending:"امانت‌دهی",received:"امانت‌گیری",chat:"گفت‌وگو",reports:"گزارش‌ها",letters:"نامه‌ها"};
const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const toast=m=>{$("toast").textContent=m;$("toast").classList.add("show");setTimeout(()=>$("toast").classList.remove("show"),2500)};
const rememberedEmail=localStorage.getItem("mahdyar.email")||"";
$("email").value=rememberedEmail;
$("email").addEventListener("input",()=>localStorage.setItem("mahdyar.email",$("email").value.trim().toLowerCase()));
$("enterPanel").onclick=()=>{$("welcome").classList.add("leaving");setTimeout(()=>{$("welcome").classList.add("hidden");$("login").classList.remove("hidden");$("loginError").textContent="";$("password").value="";if($("email").value.trim())$("password").focus();else $("email").focus()},420)};
$("backWelcome").onclick=()=>{$("login").classList.add("hidden");$("welcome").classList.remove("hidden","leaving")};
$("togglePassword").onclick=()=>{const p=$("password");p.type=p.type==="password"?"text":"password"};
$("loginForm").onsubmit=async e=>{e.preventDefault();$("loginError").textContent="";const email=$("email").value.trim().toLowerCase();localStorage.setItem("mahdyar.email",email);try{const {data,error}=await db.auth.signInWithPassword({email,password:$("password").value});if(error)throw error;$("password").value="";await start(data.user)}catch(err){console.error(err);$("loginError").textContent="ورود انجام نشد؛ ایمیل و رمز عبور را بررسی کنید."}};
async function start(user){
if(S.heartbeat)clearInterval(S.heartbeat);if(S.notificationChannel){db.removeChannel(S.notificationChannel);S.notificationChannel=null}S.sessionId=null;S.user=user;
const [p,m,d]=await Promise.all([
db.from("profiles").select("id,display_name,role,is_active,session_revoked_at").eq("id",user.id).maybeSingle(),
db.from("user_departments").select("department_id,is_primary").eq("user_id",user.id),
db.from("departments").select("id,code,name_fa,sort_order,is_active").order("sort_order")
]);
if(p.error||m.error||d.error)throw(p.error||m.error||d.error);
S.profile=p.data;if(!S.profile||!S.profile.is_active)throw Error("حساب غیرفعال است");S.sessionRevocationBaseline=S.profile.session_revoked_at||null;
if(window.MahdyarNative&&window.MahdyarNative.hasNotificationPermission()){const nativeToken=window.MahdyarNative.getFcmToken();if(nativeToken)registerNativeFcmToken(nativeToken).catch(error=>console.warn("FCM token registration:",error));}
const admin=S.profile.role==="super_admin",ids=(m.data||[]).map(x=>x.department_id);
S.depts=admin?d.data:d.data.filter(x=>x.is_active&&ids.includes(x.id));
if(!S.depts.length)throw Error("برای حساب شما واحد فعالی تعریف نشده است");
S.dept=S.depts.find(x=>(m.data||[]).some(y=>y.department_id===x.id&&y.is_primary))||S.depts[0];
applyCachedSiteSettings();loadSiteSettings().catch(error=>console.warn("Settings refresh:",error));subscribeToSiteSettings();subscribeToNotifications(user.id);$("userName").textContent=S.profile.display_name||user.email;
$("userRole").textContent=admin?"مدیر کل":S.profile.role==="department_manager"?"مسئول واحد":"عضو مجموعه";
$("department").innerHTML=S.depts.map(x=>'<option value="'+x.id+'">'+esc(x.name_fa)+'</option>').join("");
$("department").value=S.dept.id;
$("adminNav").classList.add("hidden");

$("welcome").classList.add("hidden");$("login").classList.add("hidden");
if(admin){S.adminInMemberPanel=false;$("adminReturn").classList.add("hidden");$("adminPanelAccess").innerHTML=S.depts.filter(x=>x.code!=="management").map(x=>'<button type="button" data-admin-dept="'+x.id+'"><span>▣</span><b>'+esc(x.name_fa)+'</b><small>ورود به پنل</small></button>').join("");$("app").classList.add("hidden");$("adminApp").classList.remove("hidden");$("adminUserName").textContent=S.profile.display_name||user.email;await renderAdmin("overview")}
else{S.adminInMemberPanel=false;$("adminReturn").classList.add("hidden");$("adminApp").classList.add("hidden");$("app").classList.remove("hidden");await render("dashboard")}
startSessionTracking(user.id);
setTimeout(showNotificationPrompt,700);
}
async function startSessionTracking(userId){
 try{
  const sr=await db.from("app_sessions").insert({user_id:userId,user_agent:navigator.userAgent}).select("id").single();
  if(sr.error){console.warn("Session tracking:",sr.error);return}
  if(!S.user||S.user.id!==userId)return;
  S.sessionId=sr.data.id;
  S.heartbeat=setInterval(async()=>{
   if(!S.user||S.user.id!==userId||S.heartbeatBusy)return;
   S.heartbeatBusy=true;
   try{
    await db.from("app_sessions").update({last_seen_at:new Date().toISOString()}).eq("id",S.sessionId).eq("user_id",userId);
    const check=await db.from("profiles").select("is_active,session_revoked_at").eq("id",userId).maybeSingle();
    if(check.data&&(!check.data.is_active||(check.data.session_revoked_at||null)!==S.sessionRevocationBaseline))await signOutApp(true);
   }catch(error){console.warn("Session heartbeat:",error)}
   finally{S.heartbeatBusy=false}
  },20000);
 }catch(error){console.warn("Session tracking:",error)}
}
$("department").onchange=()=>{S.dept=S.depts.find(x=>x.id===$("department").value);render(S.view)};
$("adminPanelAccess").onclick=e=>{const b=e.target.closest("[data-admin-dept]");if(b)switchAdminDepartmentPanel(b.dataset.adminDept)};
$("adminReturn").onclick=returnToAdmin;
async function switchAdminDepartmentPanel(id){if(S.profile?.role!=="super_admin")return;const dept=S.depts.find(x=>x.id===id);if(!dept||dept.code==="management")return;S.dept=dept;$("department").value=dept.id;S.adminInMemberPanel=true;$("adminApp").classList.add("hidden");$("app").classList.remove("hidden");$("adminReturn").classList.remove("hidden");await render("dashboard")}
async function returnToAdmin(){if(!S.adminInMemberPanel)return;S.adminInMemberPanel=false;$("adminReturn").classList.add("hidden");$("app").classList.add("hidden");$("adminApp").classList.remove("hidden");await renderAdmin(S.adminView||"overview")}
$("nav").onclick=e=>{const b=e.target.closest("[data-view]");if(b)render(b.dataset.view)};
$("menu").onclick=()=>$("sidebar").classList.toggle("open");$("refresh").onclick=()=>render(S.view);
async function signOutApp(forced=false){if(S.user&&window.MahdyarNative){const nativeToken=window.MahdyarNative.getFcmToken();if(nativeToken)await db.from("native_push_tokens").delete().eq("user_id",S.user.id).eq("fcm_token",nativeToken)}if(S.chatChannel){db.removeChannel(S.chatChannel);S.chatChannel=null;S.chatChannelMode=null}if(S.chatRefreshTimer){clearTimeout(S.chatRefreshTimer);S.chatRefreshTimer=null}if(S.notificationChannel){db.removeChannel(S.notificationChannel);S.notificationChannel=null}if(S.siteSettingsChannel){db.removeChannel(S.siteSettingsChannel);S.siteSettingsChannel=null}if(S.siteSettingsPoll){clearInterval(S.siteSettingsPoll);S.siteSettingsPoll=null}if(S.heartbeat)clearInterval(S.heartbeat);if(S.sessionId&&S.user)await db.from("app_sessions").update({signed_out_at:new Date().toISOString()}).eq("id",S.sessionId).eq("user_id",S.user.id);await db.auth.signOut({scope:"local"});S.user=null;S.sessionId=null;S.sessionRevocationBaseline=null;$("app").classList.add("hidden");$("adminApp").classList.add("hidden");$("login").classList.add("hidden");$("welcome").classList.remove("hidden");$("password").value="";if(forced)alert("نشست شما توسط مدیر سامانه پایان داده شد. برای ورود دوباره، مجدداً وارد شوید.")}
$("logout").onclick=signOutApp;$("adminLogout").onclick=signOutApp;$("logoutTop").onclick=()=>signOutApp();$("adminLogoutTop").onclick=()=>signOutApp();
function buildPhoneNav(targetId,kind,active){
 const target=$(targetId);if(!target)return;target.classList.remove("hidden");target.setAttribute("aria-hidden","false");
 const memberShort={dashboard:memberNavLabels.dashboard,notices:memberNavLabels.notices,inventory:memberNavLabels.inventory,lending:memberNavLabels.lending,received:memberNavLabels.received,chat:memberNavLabels.chat,reports:memberNavLabels.reports,letters:memberNavLabels.letters};
 const adminShort={overview:"نمای کلی",sessions:"نشست‌ها",notices:"اعلان‌ها",content:"متن‌ها",departments:"بخش‌ها",appearance:"ظاهر",letters:"نامه‌ها",chat:"گفت‌وگو"};
 const items=kind==="member"
  ?Object.keys(memberNavLabels).filter(key=>!["content","texts","text","editor"].includes(key)&&!String(memberNavLabels[key]||"").includes("متن")).map(key=>({key,label:memberShort[key]||memberNavLabels[key]}))
  :Object.keys(adminLabels).map(key=>({key,label:adminShort[key]||adminLabels[key]}));
 const attr=kind==="member"?"data-view":"data-admin-view";
 if(kind==="admin"){
  const current=items.find(x=>x.key===active)||items[0];
  target.innerHTML='<details class="phone-nav-dropdown"><summary><span class="phone-nav-current">'+esc(current.label)+'</span><span class="phone-nav-chevron">⌃</span><span class="phone-nav-hint">فهرست بخش‌ها</span></summary><div class="phone-nav-menu">'+items.map(x=>'<button type="button" '+attr+'="'+x.key+'" class="'+(x.key===active?"active":"")+'"><span class="phone-nav-label">'+esc(x.label)+'</span></button>').join("")+'</div></details>';
 }else{
  target.innerHTML=items.map(x=>'<button type="button" '+attr+'="'+x.key+'" class="'+(x.key===active?"active":"")+'" aria-label="'+esc(x.label)+'"><span class="phone-nav-label">'+esc(x.label)+'</span></button>').join("");
 }
}
function updatePhoneNav(kind,active){buildPhoneNav(kind==="member"?"memberBottomNav":"adminBottomNav",kind,active);const n=$(kind==="member"?"memberBottomNav":"adminBottomNav");if(n){n.classList.remove("hidden");n.style.visibility="visible";n.style.pointerEvents="auto"}}
$("memberBottomNav").onclick=e=>{const b=e.target.closest("[data-view]");if(b)render(b.dataset.view)};
$("adminBottomNav").onclick=e=>{const b=e.target.closest("[data-admin-view]");if(b){const menu=$("adminBottomNav").querySelector("details");if(menu)menu.open=false;renderAdmin(b.dataset.adminView)}};
function urlBase64ToUint8Array(value){
 const padding="=".repeat((4-value.length%4)%4);
 const base64=(value+padding).replace(/-/g,"+").replace(/_/g,"/");
 const raw=atob(base64);
 return Uint8Array.from(raw,c=>c.charCodeAt(0));
}
function notificationPromptKey(){return S.user?"mahdyar_push_prompt_dismissed_v1_"+S.user.id:""}
function closeNotificationPrompt(remember=true){const modal=$("notificationPrompt");if(modal)modal.hidden=true;if(remember&&S.user){try{localStorage.setItem(notificationPromptKey(),"1")}catch(_){}}}
function showNotificationPrompt(){
 if(!S.user||pushActivationDismissed())return;
 try{if(localStorage.getItem(notificationPromptKey())==="1")return}catch(_){}
 const modal=$("notificationPrompt");if(!modal)return;
 const denied=("Notification" in window)&&Notification.permission==="denied";
 const detail=$("notificationPromptDetail");const action=$("notificationPromptEnable");
 if(denied){detail.textContent="مجوز اعلان این مرورگر قبلاً رد شده است. برای فعال‌سازی، از تنظیمات سایت در مرورگر اجازه اعلان را روشن کن.";action.textContent="متوجه شدم";action.dataset.denied="1"}
 else{detail.textContent="با فعال‌سازی، اطلاعیه‌های مهم و پیام‌های جدید گروه جهادی مهدیار را حتی وقتی سامانه باز نیست دریافت می‌کنی.";action.textContent="فعال‌سازی اعلان‌ها";delete action.dataset.denied}
 modal.hidden=false;
}
$("notificationPromptLater").onclick=()=>closeNotificationPrompt(true);
$("notificationPromptClose").onclick=()=>closeNotificationPrompt(true);
$("notificationPromptEnable").onclick=async()=>{
 const button=$("notificationPromptEnable");
 if(button.dataset.denied==="1"){closeNotificationPrompt(true);return}
 button.disabled=true;button.textContent="در حال فعال‌سازی…";
 try{await enableWebPush();closeNotificationPrompt(true)}catch(error){console.error("Notification permission:",error);toast("فعال‌سازی اعلان انجام نشد: "+(error.message||"دوباره تلاش کن"));button.disabled=false;button.textContent="تلاش دوباره"}
};
function pushActivationDismissed(){
 try{const saved=!!S.user&&localStorage.getItem("mahdyar_push_enabled_"+S.user.id)==="1";const nativeGranted=!!window.MahdyarNative&&window.MahdyarNative.hasNotificationPermission();const webGranted=("Notification" in window)&&Notification.permission==="granted";return saved&&(nativeGranted||webGranted)}catch(_){return false}
}
function deviceNoticeReadIds(){
 try{const raw=localStorage.getItem("mahdyar_notice_reads_"+S.user.id);const ids=JSON.parse(raw||"[]");return new Set(Array.isArray(ids)?ids.map(String):[])}catch(_){return new Set()}
}
function setDeviceNoticeRead(id){
 if(!S.user||!id)return;
 try{const ids=deviceNoticeReadIds();ids.add(String(id));localStorage.setItem("mahdyar_notice_reads_"+S.user.id,JSON.stringify([...ids]))}catch(_){toast("ذخیره وضعیت اعلان در این دستگاه انجام نشد")}
}
function setAllDeviceNoticesRead(ids){
 if(!S.user)return;
 try{const read=deviceNoticeReadIds();(ids||[]).forEach(id=>read.add(String(id)));localStorage.setItem("mahdyar_notice_reads_"+S.user.id,JSON.stringify([...read]))}catch(_){toast("ذخیره وضعیت اعلان‌ها در این دستگاه انجام نشد")}
}
function updatePushActivationUI(){
 const active=pushActivationDismissed();
 const memberButton=$("enableDeviceNotices");
 if(memberButton)memberButton.hidden=active;
 const adminPanel=$("adminPushPanel");
 if(adminPanel)adminPanel.hidden=active;
}
async function registerNativeFcmToken(token){
 if(!S.user||!token||!window.MahdyarNative||!window.MahdyarNative.hasNotificationPermission())return;
 const saved=await db.from("native_push_tokens").upsert({user_id:S.user.id,fcm_token:token,platform:"android",updated_at:new Date().toISOString()},{onConflict:"fcm_token"});
 if(saved.error){console.warn("FCM token registration:",saved.error);toast("ثبت دستگاه برای اعلان انجام نشد: "+saved.error.message);return}
 try{localStorage.setItem("mahdyar_push_enabled_"+S.user.id,"1")}catch(_){}
 updatePushActivationUI();
}
window.MahdyarNativeFcmToken=token=>{registerNativeFcmToken(token).catch(error=>console.warn("FCM token:",error))};
window.MahdyarNativePermissionResult=granted=>{
 if(!granted){toast("اجازه اعلان فعال نشد؛ می‌توانی بعداً از تنظیمات گوشی آن را روشن کنی");return}
 try{if(S.user)localStorage.setItem(notificationPromptKey(),"1")}catch(_){}
 closeNotificationPrompt(false);
 const token=window.MahdyarNative&&window.MahdyarNative.getFcmToken();
 if(token)registerNativeFcmToken(token).then(()=>toast("اعلان‌های پس‌زمینه این دستگاه فعال شد"));
 else toast("مجوز فعال شد؛ سرویس اعلان در حال آماده‌سازی است");
};
async function enableWebPush(){
 if(window.MahdyarNative){
  if(!window.MahdyarNative.hasNotificationPermission()){
   window.MahdyarNative.requestNotificationPermission();
   toast("اجازه نمایش اعلان را در پنجره اندروید تأیید کن");
   return;
  }
  const token=window.MahdyarNative.getFcmToken();
  if(token){await registerNativeFcmToken(token);toast("اعلان‌های پس‌زمینه این دستگاه فعال شد");}
  else toast("توکن اعلان در حال آماده‌سازی است؛ کمی بعد دوباره امتحان کن");
  return;
 }
 const isAndroidWebView=/\bwv\b|Version\/4\.0.*Chrome\//i.test(navigator.userAgent);
 if(isAndroidWebView){
  toast("اعلان پس‌زمینه در نسخه APK هنوز به سرویس بومی اندروید متصل نشده است؛ اعلان‌های داخل برنامه هنگام باز بودن آن دریافت می‌شوند.");
  return;
 }
 if(!("Notification" in window)||!("PushManager" in window)||!("serviceWorker" in navigator)){
  toast("این مرورگر امکان اعلان پس‌زمینه را ندارد؛ اعلان‌های داخل برنامه هنگام باز بودن آن فعال‌اند.");
  return;
 }
 const permission=await Notification.requestPermission();
 if(permission!=="granted"){toast("اجازه اعلان فعال نشد؛ اگر ردش کردی، از تنظیمات سایت در مرورگر روشنش کن");return;}
 const registration=await navigator.serviceWorker.ready;
 let subscription=await registration.pushManager.getSubscription();
 // Rotate any legacy endpoint that may be linked to an earlier account.
 if(subscription){
  try{await subscription.unsubscribe()}catch(e){console.warn("Could not rotate old push subscription",e)}
  subscription=null;
 }
 if(!subscription){
  subscription=await registration.pushManager.subscribe({
   userVisibleOnly:true,
   applicationServerKey:urlBase64ToUint8Array(VAPID_PUBLIC_KEY)
  });
 }
 const json=subscription.toJSON();
 if(!json.keys?.p256dh||!json.keys?.auth)throw Error("اطلاعات اشتراک اعلان کامل نیست");
 const saved=await db.functions.invoke("register-push-subscription",{body:{
  endpoint:subscription.endpoint,
  p256dh:json.keys.p256dh,
  auth:json.keys.auth,
  expiration_time:subscription.expirationTime
 }});
 if(saved.error)throw saved.error;
 if(saved.data?.error)throw new Error(saved.data.error);
 try{localStorage.setItem("mahdyar_push_enabled_"+S.user.id,"1")}catch(_){}
 updatePushActivationUI();
 toast("اعلان‌های پس‌زمینه این دستگاه فعال شد");
}
function subscribeToNotifications(userId){
 if(S.notificationChannel)db.removeChannel(S.notificationChannel);
 S.notificationChannel=db.channel("mahdyar-notifications-"+userId)
  .on("postgres_changes",{event:"INSERT",schema:"public",table:"notifications",filter:"recipient_id=eq."+userId},payload=>{
   const notice=payload.new||{};
   if(!notice.id)return;
   toast("یادآوری جدید: "+(notice.title||"اعلان سامانه"));
   if("Notification" in window&&Notification.permission==="granted"){
    try{new Notification(notice.title||"اعلان مهدیار",{body:notice.body||"",icon:"./pwa-icons/icon-192.png",tag:"mahdyar-"+notice.id})}catch(e){console.warn("Device notification:",e)}
   }
   if(S.view==="dashboard"&&(!S.profile||S.profile.role!=="super_admin"||S.adminInMemberPanel))render("dashboard");
  })
  .subscribe(status=>{if(status==="CHANNEL_ERROR"||status==="TIMED_OUT")console.warn("Notification realtime status:",status)});
}
function head(title,button){return '<div class="section-head"><h3>'+title+'</h3>'+(button||"")+'</div>'}
async function render(view){if(view!=="chat"&&S.chatChannel){db.removeChannel(S.chatChannel);S.chatChannel=null;S.chatChannelMode=null;if(S.chatRefreshTimer){clearTimeout(S.chatRefreshTimer);S.chatRefreshTimer=null}}S.view=view;$("title").textContent=titles[view]||"پیشخوان";document.querySelectorAll("#nav button").forEach(b=>b.classList.toggle("active",b.dataset.view===view));updatePhoneNav("member",view);$("view").classList.remove("phone-page-enter");void $("view").offsetWidth;$("view").classList.add("phone-page-enter");$("sidebar").classList.remove("open");$("view").innerHTML='<div class="empty">در حال دریافت اطلاعات…</div>';try{if(view==="dashboard")await dashboard();else if(view==="notices")await memberNotices();else if(view==="inventory")await inventory();else if(view==="lending"||view==="received")await loans(view);else if(view==="chat")await chat();else if(view==="reports"||view==="letters")await docs(view);else if(view==="management")await management();applyPanelTextOverrides($("view"),S.dept?.code)}catch(e){console.error(e);$("view").innerHTML='<div class="empty">خطا در دریافت اطلاعات: '+esc(e.message)+'</div>'}applySelectorTexts()}
async function count(t){let q=db.from(t).select("id",{count:"exact",head:true});if(["inventory_items","lending_records","received_loans","reports"].includes(t))q=q.eq("department_id",S.dept.id);const r=await q;if(r.error)throw r.error;return r.count||0}
async function memberNotices(){
 const [taskResult,legacyResult]=await Promise.all([
  db.from("management_announcement_targets").select("id,department_id,response_text,is_completed,completed_at,management_announcements!inner(id,subject,description,created_at,is_active)").eq("department_id",S.dept.id).eq("management_announcements.is_active",true),
  db.from("notifications").select("id,title,body,notification_type,created_at").eq("recipient_id",S.user.id).not("notification_type","like","lending_%").not("notification_type","like","received_%").order("created_at",{ascending:false}).limit(100)
 ]);
 if(taskResult.error||legacyResult.error)throw(taskResult.error||legacyResult.error);
 const tasks=(taskResult.data||[]).filter(x=>x.management_announcements).sort((a,b)=>new Date(b.management_announcements.created_at)-new Date(a.management_announcements.created_at));
 const readIds=deviceNoticeReadIds(),notices=(legacyResult.data||[]).map(n=>({...n,device_read:readIds.has(String(n.id))})),unread=notices.filter(n=>!n.device_read);
 $("view").innerHTML=
  '<div class="hero"><h3>اعلان‌ها و پیگیری کارها</h3><p>اطلاعیه‌های مدیریت و وضعیت انجام کارهای واحد '+esc(S.dept.name_fa)+' در این بخش نمایش داده می‌شود.</p></div>'+
  '<section class="panel" style="margin-top:16px"><div class="section-head"><h3>اعلان‌های مدیریت</h3><span class="muted">'+tasks.length+' مورد</span></div>'+
  (tasks.length?tasks.map(t=>{const a=t.management_announcements;return '<article class="item" style="margin:12px 0;border:1px solid '+(t.is_completed?'#b8dfc7':'#e6ede8')+'">'+
   '<div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap"><b>'+esc(a.subject)+'</b><span style="font-size:11px;font-weight:800;color:'+(t.is_completed?'#16834a':'#9a7025')+'">'+(t.is_completed?'✓ تکمیل و تأیید شده':'در انتظار انجام')+'</span></div>'+
   (a.description?'<p style="white-space:pre-wrap">'+esc(a.description)+'</p>':'')+'<small>'+new Date(a.created_at).toLocaleString("fa-IR-u-ca-persian")+'</small>'+
   '<form data-task-response="'+t.id+'" style="display:grid;gap:10px;margin-top:14px"><label style="font-weight:700">پیام یا گزارش واحد (اختیاری)</label>'+
   '<textarea name="response_text" rows="3" maxlength="1200" placeholder="گزارش انجام کار یا توضیح واحد را بنویسید…">'+esc(t.response_text||"")+'</textarea>'+
   '<label style="display:flex;align-items:center;gap:8px;font-weight:800"><input type="checkbox" name="is_completed" '+(t.is_completed?'checked':'')+' style="width:18px;height:18px"> کار انجام شد و مورد تأیید است</label>'+
   '<button class="btn gold" type="submit">ثبت پاسخ و تأیید</button></form></article>'}).join(""):'<div class="empty">فعلاً اعلانی از طرف مدیریت برای این واحد ثبت نشده است.</div>')+
  '</section><section class="panel" style="margin-top:16px"><div class="section-head"><h3>پیام‌های قبلی سامانه</h3><span class="muted">'+unread.length+' خوانده‌نشده</span>'+(unread.length?'<button type="button" class="btn" id="markAllNoticesRead">خواندن همه</button>':'')+'</div>'+
  (notices.length?notices.map(n=>'<article class="item" style="margin:8px 0"><b>'+esc(n.title)+'</b><p>'+esc(n.body)+'</p><small>'+new Date(n.created_at).toLocaleString("fa-IR-u-ca-persian")+'</small>'+(n.device_read?' <span class="muted">خوانده‌شده</span>':' <button type="button" class="btn gold" data-read-notice="'+n.id+'">خواندم</button>')+'</article>').join(""):'<div class="empty">پیام قبلی دیگری وجود ندارد.</div>')+'</section>';
 $("view").querySelectorAll("[data-task-response]").forEach(form=>form.onsubmit=async e=>{
  e.preventDefault();const fd=new FormData(form),done=fd.get("is_completed")==="on",button=form.querySelector("button[type=submit]");
  button.disabled=true;button.textContent="در حال ثبت…";
  try{const update=await db.from("management_announcement_targets").update({response_text:String(fd.get("response_text")||"").trim(),is_completed:done,completed_by:done?S.user.id:null,completed_at:done?new Date().toISOString():null,updated_at:new Date().toISOString()}).eq("id",form.dataset.taskResponse).select("id").single();
   if(update.error)throw update.error;toast(done?"پاسخ ثبت شد و انجام کار تأیید شد":"پاسخ واحد ثبت شد");await memberNotices();
  }catch(error){console.error(error);toast("ثبت پاسخ انجام نشد: "+error.message);button.disabled=false;button.textContent="ثبت پاسخ و تأیید"}
 });
 const mark=$("markAllNoticesRead");if(mark)mark.onclick=()=>{setAllDeviceNoticesRead(notices.map(n=>n.id));memberNotices()};
 $("view").querySelectorAll("[data-read-notice]").forEach(b=>b.onclick=()=>{setDeviceNoticeRead(b.dataset.readNotice);memberNotices()});
}
async function dashboard(){
 const homeTexts=window.MAHDYAR_HOME_TEXTS||{},ht=(key,fallback)=>homeTexts[key]||fallback;
 const [n,nr]=await Promise.all([
  Promise.all(["inventory_items","lending_records","received_loans","reports"].map(count)),
  db.from("notifications").select("id,title,body,notification_type,created_at").eq("recipient_id",S.user.id).not("notification_type","like","lending_%").not("notification_type","like","received_%").order("created_at",{ascending:false}).limit(30)
 ]);
 if(nr.error)throw nr.error;
 const deviceReadIds=deviceNoticeReadIds();
 const notices=(nr.data||[]).map(x=>({...x,device_read:deviceReadIds.has(String(x.id))})).slice(0,8);
 $("view").innerHTML='<div class="hero"><h3>'+esc(window.MAHDYAR_DASHBOARD_WELCOME||("خوش آمدید، "+(S.profile.display_name||"عضو مهدیار")+" 🌿"))+'</h3><p>'+esc(window.MAHDYAR_DASHBOARD_SUBTITLE||"سامانه یکپارچه مدیریت و هماهنگی گروه جهادی مهدیار")+'</p><small>'+esc(ht("dashboardUnitPrefix","واحد فعال:"))+' '+esc(S.dept.name_fa)+'</small></div><div class="stats">'+[ht("dashboardStatInventory","اقلام انبار"),ht("dashboardStatLending","سوابق امانت‌دهی"),ht("dashboardStatReceived","سوابق امانت‌گیری"),ht("dashboardStatReports","گزارش‌ها")].map((x,i)=>'<div class="stat"><small>'+x+'</small><b>'+n[i]+'</b></div>').join("")+'</div>'+
  '<section class="panel" style="margin-top:18px"><div class="section-head"><h3>'+esc(ht("dashboardNoticeTitle","یادآوری‌ها و اعلان‌های واحد"))+' '+esc(S.dept.name_fa)+'</h3>'+(notices.some(x=>!x.device_read)?'<button type="button" class="btn" id="markAllNoticesRead">'+esc(ht("dashboardMarkAll","خواندن همه"))+'</button>':'')+'<span class="muted">'+notices.filter(x=>!x.device_read).length+' '+esc(ht("dashboardUnreadSuffix","خوانده‌نشده"))+'</span></div>'+
  (notices.length?notices.map(x=>'<article class="item" style="margin:8px 0"><b>'+esc(x.title)+'</b><p>'+esc(x.body)+'</p><small>'+new Date(x.created_at).toLocaleString("fa-IR-u-ca-persian")+'</small>'+(x.device_read?'':' <button type="button" class="btn gold" data-read-notice="'+x.id+'">'+esc(ht("dashboardReadButton","خواندم"))+'</button>')+'</article>').join(""):'<div class="empty">'+esc(ht("dashboardNoNotices","در حال حاضر یادآوری جدیدی وجود ندارد."))+'</div>')+'</section>';
 updatePushActivationUI();
 $("view").querySelectorAll("[data-read-notice]").forEach(b=>b.onclick=()=>{setDeviceNoticeRead(b.dataset.readNotice);dashboard()});
 const markAll=$("markAllNoticesRead");if(markAll)markAll.onclick=()=>{setAllDeviceNoticesRead(notices.map(x=>x.id));toast("اعلان‌ها فقط در این دستگاه خوانده‌شده علامت خوردند");dashboard()};
}
async function getSignedUrlMap(paths,expiresIn=3600){
 const now=Date.now(),unique=[...new Set((paths||[]).filter(Boolean))],result=new Map(),missing=[];
 for(const path of unique){const cached=S.signedUrlCache.get(path);if(cached&&cached.expiresAt>now)result.set(path,cached.url);else{S.signedUrlCache.delete(path);missing.push(path)}}
 if(missing.length){const {data,error}=await db.storage.from("chat-attachments").createSignedUrls(missing,expiresIn);if(error)throw error;
  for(const item of data||[]){if(item.path&&item.signedUrl){S.signedUrlCache.set(item.path,{url:item.signedUrl,expiresAt:now+(expiresIn-90)*1000});result.set(item.path,item.signedUrl)}}
 }
 return result;
}
async function inventory(){
const [r,c]=await Promise.all([
 db.from("inventory_items").select("id,name,item_code,quantity_total,quantity_available,condition,storage_location,category_id,image_path,inventory_categories(name)").eq("department_id",S.dept.id).order("created_at",{ascending:false}),
 db.from("inventory_categories").select("id,name").eq("department_id",S.dept.id).order("name")
]);
if(r.error||c.error)throw(r.error||c.error);
const options=c.data.map(x=>'<option value="'+x.id+'">'+esc(x.name)+'</option>').join("");
const imageUrls=await getSignedUrlMap((r.data||[]).map(x=>x.image_path));
const items=(r.data||[]).map(x=>({...x,imageUrl:imageUrls.get(x.image_path)||""}));
$("view").innerHTML=head("تجهیزات "+esc(S.dept.name_fa),'<button id="add" class="btn">+ ثبت وسیله</button>')+
'<div id="formWrap" class="panel hidden"><form id="itemForm" class="form-grid">'+
'<div class="field"><label>نام وسیله</label><input name="name" required></div>'+
'<div class="field"><label>دسته‌بندی</label><select name="category_id" required><option value="">انتخاب دسته‌بندی</option>'+options+'</select></div>'+
'<div class="field"><label>کد وسیله</label><input name="item_code"></div>'+
'<div class="field"><label>تعداد</label><input name="quantity_total" type="number" inputmode="numeric" pattern="[0-9]*" min="0" step="1" value="1" required></div>'+
'<div class="field"><label>محل نگهداری</label><input name="storage_location" type="text" inputmode="text" dir="rtl" lang="fa" autocomplete="off" autocapitalize="off" spellcheck="false"></div>'+
'<div class="field"><label>وضعیت وسیله</label><select name="condition"><option value="good">سالم</option><option value="new">نو</option><option value="needs_repair">نیازمند تعمیر</option><option value="out_of_service">خارج از سرویس</option></select></div>'+
'<div class="field full"><label>عکس وسیله</label><button type="button" id="chooseItemPhoto" class="btn gold">＋ ثبت عکس</button><div id="itemPhotoOptions" class="item-photo-options hidden"><button type="button" id="itemPhotoFromGallery" class="btn">انتخاب از گالری</button><button type="button" id="itemPhotoFromCamera" class="btn">گرفتن عکس با دوربین</button></div><input id="itemPhotoGallery" type="file" accept="image/*" hidden><input id="itemPhotoCamera" type="file" accept="image/*" capture="environment" hidden><img id="itemPhotoPreview" class="item-photo-preview hidden" alt="پیش‌نمایش عکس وسیله"><small id="itemPhotoName" class="muted">هنوز عکسی انتخاب نشده است.</small></div>'+
''+
'<div class="actions"><button class="btn">ذخیره</button><button type="button" id="cancel" class="btn gold">انصراف</button></div></form></div>'+
(items.length?'<div class="grid">'+items.map(x=>'<article class="item">'+(x.imageUrl?'<img class="inventory-photo" loading="lazy" decoding="async" src="'+esc(x.imageUrl)+'" alt="عکس '+esc(x.name)+'">':'')+'<h4>'+esc(x.name)+'</h4><p>دسته: '+esc(x.inventory_categories?.name||"بدون دسته")+'</p><p>کد: '+esc(x.item_code||"—")+'</p><p>موجود: '+x.quantity_available+' از '+x.quantity_total+'</p><p>محل: '+esc(x.storage_location||"—")+'</p></article>').join("")+'</div>':'<div class="empty">'+esc(window.MAHDYAR_EMPTY_INVENTORY||"هنوز وسیله‌ای ثبت نشده است.")+'</div>');
let selectedItemPhoto=null,photoPreviewUrl="";
$("add").onclick=()=>$("formWrap").classList.toggle("hidden");
$("cancel").onclick=()=>$("formWrap").classList.add("hidden");
$("chooseItemPhoto").onclick=()=>$("itemPhotoOptions").classList.toggle("hidden");
$("itemPhotoFromGallery").onclick=()=>$("itemPhotoGallery").click();
$("itemPhotoFromCamera").onclick=()=>$("itemPhotoCamera").click();
const setItemPhoto=file=>{
 if(!file)return;
 if(!file.type.startsWith("image/")){toast("فقط فایل تصویری انتخاب کن");return}
 if(file.size>8*1024*1024){toast("حجم عکس باید کمتر از ۸ مگابایت باشد");return}
 selectedItemPhoto=file;
 if(photoPreviewUrl)URL.revokeObjectURL(photoPreviewUrl);
 photoPreviewUrl=URL.createObjectURL(file);
 $("itemPhotoPreview").src=photoPreviewUrl;$("itemPhotoPreview").classList.remove("hidden");
 $("itemPhotoName").textContent="عکس انتخاب شد: "+file.name;
 $("itemPhotoOptions").classList.add("hidden");
};
$("itemPhotoGallery").onchange=()=>setItemPhoto($("itemPhotoGallery").files[0]);
$("itemPhotoCamera").onchange=()=>setItemPhoto($("itemPhotoCamera").files[0]);
$("itemForm").onsubmit=async e=>{
 e.preventDefault();const form=e.currentTarget,submit=form.querySelector('button[type="submit"],button:not([type])');if(submit){submit.disabled=true;submit.textContent="در حال ذخیره…"}
 const f=new FormData(form),q=Number(f.get("quantity_total")),code=String(f.get("item_code")||"").trim(),location=String(f.get("storage_location")||"").trim();let image_path=null;
 try{
  if(code){
   const dup=await db.from("inventory_items").select("id").eq("department_id",S.dept.id).eq("item_code",code).limit(1);
   if(dup.error)throw dup.error;
   if(dup.data?.length){alert("این کد وسیله قبلاً در همین بخش ثبت شده است. کد دیگری وارد کن یا کادر کد وسیله را خالی بگذار.");form.elements.item_code.focus();return}
  }
  if(selectedItemPhoto){
   const ext=(selectedItemPhoto.name.split(".").pop()||"jpg").replace(/[^a-zA-Z0-9]/g,"").toLowerCase()||"jpg";
   image_path=S.user.id+"/inventory/"+S.dept.id+"/"+crypto.randomUUID()+"."+ext;
   const uploaded=await db.storage.from("chat-attachments").upload(image_path,selectedItemPhoto,{contentType:selectedItemPhoto.type||"image/jpeg",upsert:false});
   if(uploaded.error)throw uploaded.error;
  }
  const x=await db.from("inventory_items").insert({department_id:S.dept.id,category_id:f.get("category_id"),name:String(f.get("name")||"").trim(),item_code:code||null,description:String(f.get("description")||"").trim()||null,quantity_total:q,quantity_available:q,condition:f.get("condition")||"good",storage_location:location||null,image_path,created_by:S.user.id});
  if(x.error){if(image_path)await db.storage.from("chat-attachments").remove([image_path]);if(x.error.code==="23505"||/inventory_items_department_id_item_code_key/.test(x.error.message||""))throw new Error("این کد وسیله تکراری است؛ کد دیگری وارد کن یا آن را خالی بگذار.");throw x.error}
  toast("وسیله ثبت شد");render("inventory");
 }catch(err){console.error(err);alert("ثبت وسیله انجام نشد: "+err.message)}
 finally{if(submit){submit.disabled=false;submit.textContent="ذخیره"}}
};
}
async function loans(view){
 const lending=view==="lending", table=lending?"lending_records":"received_loans";
 const [rows,items]=await Promise.all([
  db.from(table).select(lending?"*,inventory_items(name,item_code)":"*").eq("department_id",S.dept.id).order("created_at",{ascending:false}),
  lending?db.from("inventory_items").select("id,name,item_code,quantity_available").eq("department_id",S.dept.id).gt("quantity_available",0).order("name"):Promise.resolve({data:[],error:null})
 ]);
 if(rows.error||items.error)throw(rows.error||items.error);
 const today=new Date(),defaultDue=jalaliDateFor(new Date(today.getTime()+7*86400000));
 const statusLabel=x=>x.returned_at||x.status==="returned"?"بازگشت‌شده":new Date(x.due_at)<new Date()?"دیرکرد":"در جریان";
 const cards=rows.data.map(x=>{
  const status=statusLabel(x),active=status!=="بازگشت‌شده";
  const name=lending?(x.inventory_items?.name||"وسیله ثبت‌شده"):x.item_name;
  const person=lending?x.borrower_name:x.lender_name,phone=lending?x.borrower_phone:x.lender_phone;
  return '<article class="item"><div class="section-head"><h4>'+esc(name)+'</h4><span class="pill">'+status+'</span></div>'+
   '<p>'+(lending?"امانت‌گیرنده: ":"امانت‌دهنده: ")+esc(person||"—")+'</p>'+
   '<p>تعداد: '+Number(x.quantity||0)+' · موعد بازگشت: '+jalaliDateFor(new Date(x.due_at))+'</p><small>تاریخ ثبت: '+jalaliDateFor(new Date(x.created_at))+'</small>'+
   (phone?'<p>تلفن: '+esc(phone)+'</p>':"")+
   (x.notes||x.borrower_note?'<p>'+esc(x.notes||x.borrower_note)+'</p>':"")+
   (active?'<button type="button" class="btn gold" data-return-loan="'+x.id+'">ثبت بازگشت</button>':'<small>تاریخ بازگشت: '+jalaliDateFor(new Date(x.returned_at||x.updated_at))+'</small>')+
   '</article>';
 }).join("");
 const itemOptions=items.data.map(x=>'<option value="'+x.id+'">'+esc(x.name)+(x.item_code?" · "+esc(x.item_code):"")+' (موجود: '+x.quantity_available+')</option>').join("");
 const form=lending
  ?'<form id="loanForm" class="form-grid"><div class="field full"><label>وسیله</label><select name="item_id" required><option value="">انتخاب وسیله</option>'+itemOptions+'</select></div><div class="field"><label>تعداد</label><input name="quantity" type="number" min="1" value="1" required></div><div class="field"><label>نام امانت‌گیرنده</label><input name="person" required maxlength="120"></div><div class="field"><label>شماره تماس</label><input name="phone" inputmode="tel" maxlength="30"></div><div class="field"><label>موعد بازگشت</label><input name="due_at" type="text" class="jalali-date-input" inputmode="numeric" dir="ltr" placeholder="۱۴۰۵/۰۹/۱۵" value="'+defaultDue+'" required></div><div class="field full"><label>توضیحات</label><textarea name="note" rows="2" maxlength="1000"></textarea></div><div class="actions"><button class="btn">ثبت امانت و کسر از موجودی</button></div></form>'
  :'<form id="loanForm" class="form-grid"><div class="field"><label>نام وسیله دریافتی</label><input name="item_name" required maxlength="160"></div><div class="field"><label>تعداد</label><input name="quantity" type="number" min="1" value="1" required></div><div class="field"><label>نام امانت‌دهنده</label><input name="person" required maxlength="120"></div><div class="field"><label>شماره تماس</label><input name="phone" inputmode="tel" maxlength="30"></div><div class="field"><label>موعد بازگرداندن</label><input name="due_at" type="text" class="jalali-date-input" inputmode="numeric" dir="ltr" placeholder="۱۴۰۵/۰۹/۱۵" value="'+defaultDue+'" required></div><div class="field full"><label>توضیحات</label><textarea name="note" rows="2" maxlength="1000"></textarea></div><div class="actions"><button class="btn">ثبت امانت دریافتی</button></div></form>';
 $("view").innerHTML=head(titles[view],'<span class="muted">'+esc(S.dept.name_fa)+'</span>')+
  '<div class="panel"><h3>'+(lending?"ثبت امانت به دیگران":"ثبت امانت دریافتی از دیگران")+'</h3><p class="muted">'+(lending?"با ثبت امانت، موجودی قابل استفاده به‌صورت یکپارچه کاهش می‌یابد.":"امانت دریافتی ثبت می‌شود و موعد بازگرداندن آن یادآوری خواهد شد.")+'</p>'+form+'</div>'+
  '<div class="section-head" style="margin-top:22px"><h3>سوابق '+(lending?"امانت‌دهی":"امانت‌گیری")+'</h3><span class="muted">'+rows.data.length+' مورد</span></div>'+
  (cards?'<div class="grid">'+cards+'</div>':'<div class="empty">هنوز سابقه‌ای ثبت نشده است.</div>');
 $("loanForm").onsubmit=async e=>{
  e.preventDefault();const fd=new FormData(e.target),jalaliDue=String(fd.get("due_at")||"").trim(),due=validJalaliDate(jalaliDue)?jalaliToGregorian(jalaliDue):null;
  if(!due||new Date(due+"T23:59:59")<=new Date()){toast("موعد بازگشت را به تاریخ شمسی معتبر و در آینده وارد کن؛ نمونه: ۱۴۰۵/۰۹/۱۵");return}
  const dueAt=new Date(due+"T23:59:00").toISOString(),quantity=Number(fd.get("quantity"));
  if(!Number.isInteger(quantity)||quantity<1){toast("تعداد واردشده معتبر نیست");return}
  const submit=e.submitter;submit.disabled=true;submit.textContent="در حال ثبت…";
  try{
   let result;
   if(lending) result=await db.rpc("create_lending_record",{p_department_id:S.dept.id,p_item_id:fd.get("item_id"),p_quantity:quantity,p_borrower_name:String(fd.get("person")).trim(),p_borrower_phone:String(fd.get("phone")||"").trim()||null,p_borrower_note:String(fd.get("note")||"").trim()||null,p_due_at:dueAt});
   else result=await db.from("received_loans").insert({department_id:S.dept.id,item_name:String(fd.get("item_name")).trim(),description:String(fd.get("note")||"").trim()||null,quantity,lender_name:String(fd.get("person")).trim(),lender_phone:String(fd.get("phone")||"").trim()||null,due_at:dueAt,created_by:S.user.id});
   if(result.error)throw result.error;
   toast(lending?"امانت ثبت شد و موجودی به‌روزرسانی شد":"امانت دریافتی ثبت شد");render(view);
  }catch(err){console.error(err);alert("ثبت انجام نشد: "+err.message);submit.disabled=false;submit.textContent=lending?"ثبت امانت و کسر از موجودی":"ثبت امانت دریافتی"}
 };
 $("view").querySelectorAll("[data-return-loan]").forEach(b=>b.onclick=async()=>{
  if(!confirm("بازگشت این امانت ثبت شود؟"))return;
  b.disabled=true;b.textContent="در حال ثبت…";
  const result=await db.rpc(lending?"return_lending_record":"return_received_loan",lending?{p_lending_id:b.dataset.returnLoan}:{p_received_loan_id:b.dataset.returnLoan});
  if(result.error){alert("ثبت بازگشت انجام نشد: "+result.error.message);b.disabled=false;b.textContent="ثبت بازگشت";return}
  toast(lending?"امانت بازگشت شد و موجودی افزایش یافت":"بازگشت امانت دریافتی ثبت شد");render(view);
 });
}
async function chat(){
if(S.chatChannel&&S.chatChannelMode!=="member"){db.removeChannel(S.chatChannel);S.chatChannel=null}
if(!S.chatChannel){S.chatChannelMode="member";S.chatChannel=db.channel("mahdyar-chat-members").on("postgres_changes",{event:"INSERT",schema:"public",table:"chat_messages"},payload=>{if(S.view==="chat"&&payload.new?.sender_id!==S.user?.id){if(S.chatRefreshTimer)clearTimeout(S.chatRefreshTimer);S.chatRefreshTimer=setTimeout(()=>{if(S.view==="chat")chat().catch(console.warn)},350)}}).subscribe();}
const r=await db.from("chat_messages").select("id,sender_display_name,sender_department_name,body,message_type,attachment_path,attachment_name,attachment_mime,created_at").is("deleted_at",null).order("created_at",{ascending:false}).limit(100);
if(r.error)throw r.error;
const chatUrls=await getSignedUrlMap(r.data.map(x=>x.attachment_path));
const messages=r.data.reverse().map(x=>({...x,attachment_url:chatUrls.get(x.attachment_path)||""}));
$("view").innerHTML=head("گفت‌وگوی عمومی اعضا")+'<div class="panel"><div class="chat-list">'+
(messages.map(x=>'<div class="bubble"><b>'+esc(x.sender_display_name)+' · '+esc(x.sender_department_name||"مجموعه")+'</b>'+
(x.body?'<p>'+esc(x.body)+'</p>':"")+
(x.attachment_url?(String(x.attachment_mime||"").startsWith("video/")?'<video class="chat-media" controls playsinline src="'+esc(x.attachment_url)+'"></video>':String(x.attachment_mime||"").startsWith("image/")?'<a href="'+esc(x.attachment_url)+'" target="_blank" rel="noopener"><img class="chat-media" loading="lazy" decoding="async" src="'+esc(x.attachment_url)+'" alt="'+esc(x.attachment_name||"تصویر پیوست")+'"></a>':'<a class="chat-file-link" href="'+esc(x.attachment_url)+'" target="_blank" rel="noopener" download="'+esc(x.attachment_name||"پیوست")+'">📎 '+esc(x.attachment_name||"دریافت فایل")+'</a>'):'')+
(x.attachment_name?'<small class="chat-attachment-name">'+esc(x.attachment_name)+'</small>':"")+
'<small>'+new Date(x.created_at).toLocaleString("fa-IR-u-ca-persian")+'</small></div>').join("")||'<div class="empty">'+esc(window.MAHDYAR_EMPTY_CHAT||"هنوز پیامی نیست.")+'</div>')+
'</div><form id="chatForm" class="chat-form"><div class="chat-compose"><input name="body" maxlength="3000" placeholder="پیام خود را بنویسید…"><label class="chat-attach" for="chatAttachment">＋ عکس یا فیلم</label><input id="chatAttachment" type="file" accept="image/*,video/*,application/pdf,.doc,.docx,.txt" hidden><span id="chatFileName" class="muted"></span></div><button class="btn">ارسال</button></form></div>';
$("chatAttachment").onchange=()=>{$("chatFileName").textContent=$("chatAttachment").files[0]?.name||""};
$("chatForm").onsubmit=async e=>{
 e.preventDefault();const f=new FormData(e.target),body=String(f.get("body")||"").trim(),file=$("chatAttachment").files[0];if(!body&&!file){toast("متن یا عکس/فیلمی انتخاب کن");return}
 if(file&&file.size>50*1024*1024){toast("حجم فایل باید کمتر از ۵۰ مگابایت باشد");return}
 let attachment_path=null,attachment_name=null,attachment_mime=null,attachment_size=null,message_type="text";
 if(file){
  const ext=(file.name.split(".").pop()||"bin").replace(/[^a-zA-Z0-9]/g,"").toLowerCase()||"bin";
  attachment_path=S.user.id+"/"+(S.dept?.code||"group")+"/"+crypto.randomUUID()+"."+ext;
  const up=await db.storage.from("chat-attachments").upload(attachment_path,file,{contentType:file.type||"application/octet-stream",upsert:false});
  if(up.error)throw up.error;
  attachment_name=file.name;attachment_mime=file.type;attachment_size=file.size;message_type=file.type.startsWith("video/")?"video":file.type.startsWith("image/")?"image":"file";
 }
 const x=await db.from("chat_messages").insert({department_id:null,sender_id:S.user.id,sender_display_name:S.profile.display_name||S.user.email,sender_department_name:S.dept.name_fa,message_type,body:body||null,attachment_path,attachment_name,attachment_mime,attachment_size});
 if(x.error){if(attachment_path)await db.storage.from("chat-attachments").remove([attachment_path]);throw x.error}
 render("chat")
}
}
async function sendDocumentToChat(record,kind){
 const isLetter=kind==="letter";
 const sourceDept=S.depts.find(x=>x.id===record.department_id)||S.dept;
 const subject=isLetter?record.subject:record.title;
 const body=(isLetter?"نامه":"گزارش")+" از واحد "+(sourceDept?.name_fa||"مدیریت")+
 "\nموضوع: "+(subject||"بدون عنوان")+
 (isLetter?"\nگیرنده: "+(record.recipient||"—"):"")+
 "\n\n"+(record.content||"");
 const z=await db.from("chat_messages").insert({department_id:null,sender_id:S.user.id,sender_display_name:S.profile.display_name||S.user.email,sender_department_name:sourceDept?.name_fa||"مدیریت",message_type:isLetter?"letter":"report",body});
 if(z.error)throw z.error;toast("به چت منتقل شد");
}
function officialDocumentHtml(kind,title,subtitle,body,createdAt){
 const isReport=kind==="report",label=isReport?"گزارش موجودی و عملکرد انبار":"مکاتبه اداری";
 const logo="https://ahmadrezamahdiyar46-crypto.github.io/mahdyar-management315/mahdyar-logo.svg?v=20";
 let formatted=body;
 if(isReport){
  const lines=String(body).replace(/<\/p>\s*|<br\s*\/?\s*>/gi,"\n").split("\n"),rows=[];let current="";
  for(const line of lines){const t=line.replace(/<[^>]*>/g,"").trim();if(!t)continue;
   if(t.startsWith("دسته‌بندی:")){current=t.replace("دسته‌بندی:","").trim();rows.push('<tr class="group-row"><td colspan="6">'+esc(current)+'</td></tr>');}
   else if(t.startsWith("• ")){const parts=t.slice(2).split("|").map(x=>x.trim());const val=x=>esc((x||"").replace(/^[^:]+:\s*/,""));rows.push('<tr><td>'+val(parts[0])+'</td><td>'+esc(current||"—")+'</td><td>'+val(parts[1])+'</td><td>'+val(parts[2])+'</td><td>'+val(parts[3])+'</td><td>'+val(parts[4])+'</td></tr>');}
  }
  const metrics=[["تعداد انواع وسیله",lines.find(x=>x.includes("تعداد انواع وسیله:"))?.split(":").slice(1).join(":").trim()||"—"],["مجموع تعداد ثبت‌شده",lines.find(x=>x.includes("مجموع تعداد ثبت‌شده:"))?.split(":").slice(1).join(":").trim()||"—"],["موجودی فعلی",lines.find(x=>x.includes("موجودی فعلی:"))?.split(":").slice(1).join(":").trim()||"—"]];
  formatted='<div class="metrics">'+metrics.map(x=>'<div class="metric"><small>'+esc(x[0])+'</small><b>'+esc(x[1])+'</b></div>').join("")+'</div><h2 class="section-title">جزئیات اقلام و موجودی</h2><table class="inventory"><thead><tr><th>نام وسیله</th><th>دسته‌بندی</th><th>کد</th><th>تعداد کل</th><th>موجود</th><th>وضعیت</th></tr></thead><tbody>'+(rows.join("")||'<tr><td colspan="6">موردی برای نمایش ثبت نشده است.</td></tr>')+'</tbody></table>';
 }else{
  formatted='<div class="letter-body">'+String(body).replace(/<br\s*\/?\s*>/gi,"<br>")+'</div><div class="signature-grid"><div><span>تنظیم‌کننده</span><b>'+esc(S.profile?.display_name||"واحد مربوطه")+'</b></div><div><span>امضا و تأیید مسئول</span><b>............................</b></div></div>';
 }
 return '<!doctype html><html lang="fa" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+esc(title)+'</title><style>*{box-sizing:border-box}body{font-family:Vazirmatn,Tahoma,Arial,sans-serif;color:#23372f;margin:0;padding:24px;background:#edf2ed;direction:rtl;line-height:2}.sheet{position:relative;max-width:920px;min-height:1100px;margin:0 auto;background:#fff;border:1px solid #dfe7df;border-radius:20px;padding:38px 44px;box-shadow:0 18px 55px #183d2b12;overflow:hidden}.sheet:before{content:"";position:absolute;inset:0 auto 0 0;width:7px;background:linear-gradient(#c9a65d,#0c6554,#c9a65d)}.masthead{display:flex;align-items:center;gap:18px;padding:0 0 20px;border-bottom:3px double #c5a45f}.masthead img{width:78px;height:92px;object-fit:contain}.identity h1{font-size:21px;color:#075448;margin:0;font-weight:900}.identity p{font-size:11px;color:#92733b;margin:3px 0 0}.doc-kind{display:inline-block;margin-top:8px;padding:3px 12px;border-radius:30px;background:#edf5ef;color:#17624f;font-size:10px;font-weight:800}.doc-title{margin:25px 0 16px;font-size:20px;color:#163e32;font-weight:900}.meta{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px;margin:15px 0 24px}.meta div{background:#f5f8f4;border:1px solid #e4ebe2;border-radius:12px;padding:9px 13px}.meta small,.metric small{display:block;color:#718177;font-size:10px}.meta b{display:block;color:#294a3d;font-size:12px}.letter-body{font-size:14px;line-height:2.5;white-space:normal;min-height:360px;padding:14px 5px}.signature-grid{display:grid;grid-template-columns:1fr 1fr;gap:50px;margin-top:55px}.signature-grid div{border-top:1px solid #d9e2d9;padding-top:10px;text-align:center}.signature-grid span,.signature-grid b{display:block;font-size:11px}.signature-grid span{color:#7b887e}.metrics{display:grid;grid-template-columns:repeat(3,1fr);gap:12px;margin:20px 0 28px}.metric{padding:14px;border:1px solid #e2e9df;border-radius:13px;background:linear-gradient(145deg,#f8faf6,#edf5ef)}.metric b{font-size:20px;color:#075849}.section-title{font-size:15px;color:#155848;margin:20px 0 10px}.inventory{width:100%;border-collapse:separate;border-spacing:0;border:1px solid #dfe7df;border-radius:12px;overflow:hidden;font-size:10px}.inventory th{background:#104f43;color:#fff;padding:10px 7px;text-align:right}.inventory td{padding:8px 7px;border-bottom:1px solid #e8eee8}.inventory tr:nth-child(even):not(.group-row){background:#f7faf6}.inventory .group-row td{background:#eaf2eb;color:#125747;font-weight:900}.foot{position:absolute;bottom:22px;right:44px;left:44px;border-top:1px solid #e4e9e2;padding-top:9px;display:flex;justify-content:space-between;color:#89958b;font-size:9px}.foot strong{color:#8b703b}@page{size:A4;margin:12mm}@media print{body{padding:0;background:#fff}.sheet{max-width:none;min-height:0;border:0;border-radius:0;box-shadow:none;padding:8mm 7mm 18mm}.sheet:before{width:4px}.foot{bottom:4mm;right:7mm;left:7mm}.inventory{font-size:9px}.inventory tr{break-inside:avoid}.letter-body{min-height:120mm}}@media(max-width:600px){body{padding:8px}.sheet{padding:22px 18px;border-radius:12px}.meta{grid-template-columns:1fr}.masthead img{width:58px;height:72px}.identity h1{font-size:16px}.metrics{gap:6px}.metric{padding:9px}.metric b{font-size:16px}.inventory{font-size:8px}.inventory th,.inventory td{padding:6px 3px}}</style></head><body><main class="sheet"><header class="masthead"><img src="'+logo+'" alt="لوگوی گروه جهادی مهدیار"><div class="identity"><h1>گروه جهادی مهدیار</h1><p>سامانه یکپارچه مدیریت و هماهنگی واحدها</p><span class="doc-kind">'+label+'</span></div></header><h2 class="doc-title">'+esc(title||label)+'</h2><section class="meta"><div><small>واحد صادرکننده</small><b>'+esc(S.dept?.name_fa||"گروه جهادی مهدیار")+'</b></div><div><small>'+(isReport?"بازه گزارش":"گیرنده")+'</small><b>'+esc(subtitle||"—")+'</b></div><div><small>تاریخ صدور</small><b>'+esc(createdAt||new Date().toLocaleDateString("fa-IR-u-ca-persian"))+'</b></div></section>'+formatted+'<footer class="foot"><span>گروه جهادی مهدیار · سند رسمی سامانه</span><strong>همراهی، خدمت و همدلی</strong></footer></main></body></html>';
}
function exportOfficialDocument(record,kind,mode){
 const title=kind==="letter"?record.subject:record.title,subtitle=kind==="letter"?"گیرنده: "+(record.recipient||"—"):"واحد: "+(S.dept?.name_fa||"—");
 const body=esc(record.content||"").replace(/\n/g,"<br>"),html=officialDocumentHtml(kind,title,subtitle,body,new Date(record.created_at||Date.now()).toLocaleDateString("fa-IR-u-ca-persian"));
 if(mode==="print"){const w=window.open("","_blank");if(!w){alert("مرورگر اجازه باز کردن صفحه چاپ را نداد. اجازه پنجره جدید را فعال کن.");return}w.document.open();w.document.write(html);w.document.close();w.onload=()=>{w.focus();w.print()};return}
 const blob=new Blob([html],{type:"text/html;charset=utf-8"}),url=URL.createObjectURL(blob),a=document.createElement("a");a.href=url;a.download=(kind==="letter"?"نامه-":"گزارش-")+String(title||"مهدیار").replace(/[^\u0600-\u06FF\w-]+/g,"-")+".html";document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1500);
}
function currentJalaliDate(){return new Intl.DateTimeFormat("fa-IR-u-ca-persian",{year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date()).replace(/\u200e/g,"").replace(/-/g,"/")}
function jalaliDateFor(date){return new Intl.DateTimeFormat("fa-IR-u-ca-persian",{year:"numeric",month:"2-digit",day:"2-digit"}).format(date).replace(/\u200e/g,"").replace(/-/g,"/")}
function jalaliToGregorian(value){
 const normalized=normalizePersianDigits(value).trim().replace(/-/g,"/"),m=normalized.match(/^(\d{4})\/(\d{1,2})\/(\d{1,2})$/);
 if(!m)return null;
 const jy=Number(m[1]),jm=Number(m[2]),jd=Number(m[3]);
 if(jy<1300||jy>1600||jm<1||jm>12||jd<1||jd>31)return null;
 const fmt=new Intl.DateTimeFormat("en-US-u-ca-persian-nu-latn",{year:"numeric",month:"numeric",day:"numeric",timeZone:"UTC"});
 const start=Date.UTC(jy+621,0,1,12);
 for(let offset=0;offset<450;offset++){
  const d=new Date(start+offset*86400000),parts=fmt.formatToParts(d),v={};
  for(const p of parts)if(p.type==="year"||p.type==="month"||p.type==="day")v[p.type]=Number(p.value);
  if(v.year===jy&&v.month===jm&&v.day===jd)return d.getUTCFullYear()+"-"+String(d.getUTCMonth()+1).padStart(2,"0")+"-"+String(d.getUTCDate()).padStart(2,"0");
 }
 return null;
}
function normalizePersianDigits(value){return String(value||"").replace(/[۰-۹]/g,d=>"۰۱۲۳۴۵۶۷۸۹".indexOf(d)).replace(/[٠-٩]/g,d=>"٠١٢٣٤٥٦٧٨٩".indexOf(d))}
function validJalaliDate(value){
 const normalized=normalizePersianDigits(value).trim().replace(/-/g,"/"),m=normalized.match(/^(\d{4})\/(\d{1,2})\/(\d{1,2})$/);
 if(!m)return false;
 const jy=Number(m[1]),jm=Number(m[2]),jd=Number(m[3]);
 if(jy<1300||jm<1||jm>12||jd<1||jd>31)return false;
 const iso=jalaliToGregorian(normalized);if(!iso)return false;
 const back=new Intl.DateTimeFormat("en-US-u-ca-persian-nu-latn",{year:"numeric",month:"numeric",day:"numeric",timeZone:"UTC"}).formatToParts(new Date(iso+"T12:00:00Z")),parts={};
 for(const p of back)if(p.type==="year"||p.type==="month"||p.type==="day")parts[p.type]=Number(p.value);
 return parts.year===jy&&parts.month===jm&&parts.day===jd;
}
async function docs(view){
 const letter=view==="letters";
 if(letter){
  const r=await db.from("letters").select("*").eq("department_id",S.dept.id).order("created_at",{ascending:false});if(r.error)throw r.error;
  const letterPaths=r.data.map(x=>x.file_path).filter(Boolean),letterFileMap=new Map();
  if(letterPaths.length){const files=await db.storage.from("letter-files").createSignedUrls(letterPaths,3600);if(files.error)throw files.error;(files.data||[]).forEach(x=>{if(x.path&&x.signedUrl)letterFileMap.set(x.path,x.signedUrl)})}
  const cards=r.data.map(x=>'<article class="item"><h4>'+esc(x.subject)+'</h4><p>گیرنده: '+esc(x.recipient||"—")+'</p><p>'+esc((x.content||"").slice(0,180))+'</p><small>'+new Date(x.created_at).toLocaleDateString("fa-IR-u-ca-persian")+'</small>'+(letterFileMap.has(x.file_path)?'<p><a href="'+esc(letterFileMap.get(x.file_path))+'" target="_blank" rel="noopener" download>📎 دریافت پیوست نامه</a></p>':"")+'<div class="doc-actions"><button type="button" class="btn gold" data-print-doc="'+x.id+'">چاپ نامه</button><button type="button" class="btn gold" data-save-doc="'+x.id+'">ذخیره در گوشی</button><button type="button" class="btn" data-share-doc="'+x.id+'">انتقال به چت</button></div></article>').join("");
  $("view").innerHTML=head("نامه‌نگاری "+esc(S.dept.name_fa),'<button id="addDoc" class="btn">+ ثبت نامه</button>')+'<div class="panel"><p>نامه را با تاریخ شمسی تکمیل کن؛ امکان ذخیره پیش‌نویس، چاپ و ذخیره PDF هم وجود دارد.</p></div><div id="docWrap" class="panel letter-compose hidden"><form id="docForm" class="form-grid letter-fields"><div class="field full letter-field-number"><input id="letterNumber" name="number" type="text" autocomplete="off" placeholder="شماره نامه را وارد کن (در صورت وجود)"></div><div class="field full letter-field-date"><input id="letterDate" name="letterDate" class="jalali-date-input" type="text" inputmode="numeric" dir="ltr" value="'+esc(currentJalaliDate())+'" placeholder="۱۴۰۵/۰۹/۰۸" required></div><div class="field full letter-field-sender"><input id="letterSender" name="sender" type="text" value="'+esc(S.profile?.display_name||S.dept.name_fa)+'" placeholder="نام فرستنده" required></div><div class="field full letter-field-recipient"><input id="letterRecipient" name="recipient" type="text" value="مسئول محترم هیئت" placeholder="نام شخص یا واحد دریافت‌کننده" required></div><div class="field full letter-field-subject"><input id="letterSubject" name="title" type="text" placeholder="موضوع اصلی نامه را کوتاه بنویس" required></div><div class="field full letter-field-content"><textarea id="letterContent" name="content" class="letter-body-input" placeholder="درخواست یا متن کامل نامه را اینجا بنویس..." required></textarea><small class="muted">این قسمت برای توضیح کامل درخواست است؛ با کادر موضوع فرق دارد.</small></div><div class="field full letter-field-signer"><input id="letterSigner" name="signer" type="text" value="'+esc(S.profile?.display_name||"مسئول واحد")+'" placeholder="مثلاً احمد رضایی — مسئول واحد" required></div><div class="field full letter-field-attachment"><input id="letterAttachment" type="file" accept="image/*,application/pdf,.doc,.docx,.txt"><small id="letterAttachmentName" class="muted">عکس، PDF یا فایل Word؛ حداکثر ۲۵ مگابایت.</small></div><div class="actions letter-actions"><button class="btn gold" type="submit" name="letterAction" value="save">ذخیره پیش‌نویس</button><button class="btn" type="submit" name="letterAction" value="print">چاپ نامه / ذخیره PDF</button></div></form></div>'+(cards||'<div class="empty">هنوز نامه‌ای ثبت نشده است.</div>');
  $("addDoc").onclick=()=>$("docWrap").classList.toggle("hidden");
   $("letterAttachment").onchange=()=>{$("letterAttachmentName").textContent=$("letterAttachment").files[0]?"فایل انتخاب‌شده: "+$("letterAttachment").files[0].name:"می‌توانی عکس، PDF یا فایل Word پیوست کنی؛ حداکثر حجم ۲۵ مگابایت."};
  $("docForm").onsubmit=async e=>{e.preventDefault();const f=new FormData(e.target),letterDate=String(f.get("letterDate")||"").trim();if(!validJalaliDate(letterDate)){alert("تاریخ را به شکل شمسی مانند ۱۴۰۵/۰۹/۰۸ وارد کن.");return}const file=$("letterAttachment").files[0];if(file&&file.size>25*1024*1024){alert("حجم فایل باید کمتر از ۲۵ مگابایت باشد.");return}const number=String(f.get("number")||"").trim(),sender=String(f.get("sender")||"").trim(),recipient=String(f.get("recipient")||"").trim(),signer=String(f.get("signer")||"").trim(),content="شماره نامه: "+(number||"—")+"\nتاریخ صدور: "+letterDate+"\nفرستنده: "+sender+"\nگیرنده: "+recipient+"\nموضوع: "+String(f.get("title")||"")+"\n\nشرح درخواست:\n"+String(f.get("content")||"")+"\n\nامضاکننده: "+signer;;let file_path=null;try{if(file){const ext=(file.name.split(".").pop()||"bin").replace(/[^a-zA-Z0-9]/g,"").toLowerCase()||"bin";file_path=S.user.id+"/"+S.dept.id+"/"+crypto.randomUUID()+"."+ext;const up=await db.storage.from("letter-files").upload(file_path,file,{contentType:file.type||"application/octet-stream",upsert:false});if(up.error)throw up.error}const z=await db.from("letters").insert({department_id:S.dept.id,subject:f.get("title"),recipient:f.get("recipient")||null,content,file_path,created_by:S.user.id}).select().single();if(z.error)throw z.error;toast("نامه و پیوست آن ذخیره شد");if(e.submitter?.value==="print")exportOfficialDocument(z.data,"letter","print");render("letters")}catch(err){if(file_path)await db.storage.from("letter-files").remove([file_path]);alert("ذخیره نامه انجام نشد: "+err.message)}};
  $("view").querySelectorAll("[data-print-doc]").forEach(b=>b.onclick=()=>{const x=r.data.find(x=>x.id===b.dataset.printDoc);if(x)exportOfficialDocument(x,"letter","print")});
  $("view").querySelectorAll("[data-save-doc]").forEach(b=>b.onclick=()=>{const x=r.data.find(x=>x.id===b.dataset.saveDoc);if(x)exportOfficialDocument(x,"letter","save")});
  $("view").querySelectorAll("[data-share-doc]").forEach(b=>b.onclick=async()=>{const x=r.data.find(x=>x.id===b.dataset.shareDoc);if(x){await sendDocumentToChat(x,"letter");render("chat")}});
  return;
 }
 const [items,cats,reports]=await Promise.all([
  db.from("inventory_items").select("id,name,item_code,quantity_total,quantity_available,condition,storage_location,category_id,inventory_categories(name)").eq("department_id",S.dept.id).order("created_at",{ascending:true}),
  db.from("inventory_categories").select("id,name").eq("department_id",S.dept.id).order("name"),
  db.from("reports").select("*").eq("department_id",S.dept.id).order("created_at",{ascending:false}).limit(100)
 ]);
 if(items.error||cats.error||reports.error)throw(items.error||cats.error||reports.error);
 const defaultMonth=currentJalaliDate().slice(0,7);
 const reportPaths=reports.data.map(x=>x.file_path).filter(Boolean);
 const reportFileMap=new Map();
 if(reportPaths.length){const files=await db.storage.from("report-files").createSignedUrls(reportPaths,3600);if(files.error)throw files.error;(files.data||[]).forEach(x=>{if(x.path&&x.signedUrl)reportFileMap.set(x.path,x.signedUrl)})}
 const cards=reports.data.map(x=>'<article class="item"><h4>'+esc(x.title)+'</h4><p>'+esc((x.content||"").split("\n").slice(0,3).join(" · "))+'</p><small>ثبت در '+new Date(x.created_at).toLocaleDateString("fa-IR-u-ca-persian")+'</small>'+(reportFileMap.has(x.file_path)?'<p><a href="'+esc(reportFileMap.get(x.file_path))+'" target="_blank" rel="noopener" download>📎 دریافت فایل پیوست</a></p>':"")+'<div class="doc-actions"><button type="button" class="btn gold" data-print-report="'+x.id+'">چاپ گزارش</button><button type="button" class="btn gold" data-save-report="'+x.id+'">ذخیره در گوشی</button><button type="button" class="btn" data-share-report="'+x.id+'">انتقال به چت</button></div></article>').join("");
 $("view").innerHTML=head("گزارش انبار "+esc(S.dept.name_fa))+'<section class="panel report-generator"><h3>تهیه گزارش ماهانه انبار</h3><p class="muted">فهرست وسایل ثبت‌شده در انبار همین واحد به‌صورت خودکار خوانده می‌شود و گزارش موجودی آماده می‌گردد.</p><div class="report-controls"><label>ماه گزارش (هجری شمسی) <input id="reportMonth" type="text" class="jalali-date-input" inputmode="numeric" dir="ltr" placeholder="۱۴۰۵/۰۹" value="'+defaultMonth+'"></label><button id="generateReport" class="btn">تهیه گزارش از موجودی انبار</button></div><div class="field" style="margin-top:12px"><label for="reportAttachment">پیوست اختیاری گزارش (عکس، PDF یا سند)</label><input id="reportAttachment" type="file" accept="image/*,application/pdf,.doc,.docx,.txt"><small class="muted">حداکثر حجم فایل: ۲۵ مگابایت</small></div><small class="muted">گزارش از وضعیت موجودی در زمان تهیه ساخته می‌شود؛ برای ماه‌های گذشته فقط گزارش‌هایی که قبلاً ذخیره شده‌اند در دسترس‌اند.</small></section><section class="panel"><h3>پیش‌نمایش گزارش</h3><div id="reportPreview" class="empty">برای ساخت گزارش، دکمه تهیه گزارش را بزن.</div><div id="reportActions" class="doc-actions hidden"><button id="printNewReport" class="btn gold">چاپ گزارش</button><button id="saveNewReport" class="btn gold">ذخیره در گوشی</button><button id="storeNewReport" class="btn">ثبت در سوابق</button></div></section><h3 class="admin-section-title" style="margin-top:22px">سوابق گزارش‌های ماهانه</h3>'+(cards||'<div class="empty">هنوز گزارشی ذخیره نشده است.</div>');
 let generated=null;
 const makeReport=()=>{
  const month=normalizePersianDigits($("reportMonth").value).trim().replace(/-/g,"/");
  if(!/^\d{4}\/(0?[1-9]|1[0-2])$/.test(month)){toast("ماه گزارش را به شکل شمسی مانند ۱۴۰۵/۰۹ وارد کن");return null}
  const [year,mon]=month.split("/").map(Number),monthStart=jalaliToGregorian(year+"/"+String(mon).padStart(2,"0")+"/01");
  if(!monthStart){toast("ماه شمسی واردشده معتبر نیست");return null}
  const monthLabel=new Date(monthStart+"T12:00:00Z").toLocaleDateString("fa-IR-u-ca-persian",{year:"numeric",month:"long"});
  const grouped=cats.data.map(cat=>({cat,rows:items.data.filter(x=>x.category_id===cat.id)})),unc=items.data.filter(x=>!x.category_id||!cats.data.some(c=>c.id===x.category_id));
  if(unc.length)grouped.push({cat:{name:"بدون دسته‌بندی"},rows:unc});
  const total=items.data.reduce((n,x)=>n+Number(x.quantity_total||0),0),available=items.data.reduce((n,x)=>n+Number(x.quantity_available||0),0);
  const lines=["گروه جهادی مهدیار","گزارش ماهانه موجودی انبار","واحد: "+S.dept.name_fa,"ماه گزارش: "+monthLabel,"تاریخ تهیه: "+new Date().toLocaleDateString("fa-IR-u-ca-persian"),"تعداد انواع وسیله: "+items.data.length,"مجموع تعداد ثبت‌شده: "+total,"موجودی فعلی: "+available,"","ریز اقلام:"];
  grouped.forEach(g=>{lines.push("دسته‌بندی: "+g.cat.name);g.rows.forEach(x=>lines.push("• "+x.name+" | کد: "+(x.item_code||"—")+" | تعداد کل: "+x.quantity_total+" | موجود: "+x.quantity_available+" | وضعیت: "+(x.condition||"—")+" | محل: "+(x.storage_location||"—")))});
  if(!items.data.length)lines.push("در این انبار هنوز وسیله‌ای ثبت نشده است.");
  return {department_id:S.dept.id,title:"گزارش ماهانه انبار - "+monthLabel,content:lines.join("\n"),created_by:S.user.id,created_at:new Date().toISOString()};
 };
 $("generateReport").onclick=()=>{
  const r=makeReport();if(!r)return;generated=r;$("reportPreview").classList.remove("empty");
  $("reportPreview").innerHTML='<div class="report-paper"><h3>گروه جهادی مهدیار</h3><h4>'+esc(r.title)+'</h4><p>واحد: '+esc(S.dept.name_fa)+' · تاریخ تهیه: '+new Date(r.created_at).toLocaleDateString("fa-IR-u-ca-persian")+'</p><div class="table-wrap"><table><thead><tr><th>وسیله</th><th>دسته‌بندی</th><th>کد</th><th>تعداد کل</th><th>موجود</th><th>وضعیت</th></tr></thead><tbody>'+items.data.map(x=>'<tr><td>'+esc(x.name)+'</td><td>'+esc(x.inventory_categories?.name||"بدون دسته")+'</td><td>'+esc(x.item_code||"—")+'</td><td>'+x.quantity_total+'</td><td>'+x.quantity_available+'</td><td>'+esc(x.condition||"—")+'</td></tr>').join("")+'</tbody></table></div><p><b>مجموع تعداد:</b> '+items.data.reduce((n,x)=>n+Number(x.quantity_total||0),0)+' · <b>موجود فعلی:</b> '+items.data.reduce((n,x)=>n+Number(x.quantity_available||0),0)+'</p></div>';
  $("reportActions").classList.remove("hidden");
 };
 const reportHtml=()=>{const body=generated.content.split("\n").map(x=>'<p>'+esc(x)+'</p>').join("");return officialDocumentHtml("report",generated.title,"واحد: "+S.dept.name_fa,body,new Date().toLocaleDateString("fa-IR-u-ca-persian"))};
 $("printNewReport").onclick=()=>{if(!generated)return;const w=window.open("","_blank");if(!w){alert("اجازه باز کردن صفحه چاپ را بده.");return}w.document.write(reportHtml());w.document.close();w.onload=()=>{w.focus();w.print()}};
 $("saveNewReport").onclick=()=>{if(!generated)return;const blob=new Blob([reportHtml()],{type:"text/html;charset=utf-8"}),url=URL.createObjectURL(blob),a=document.createElement("a");a.href=url;a.download="گزارش-انبار-"+normalizePersianDigits($("reportMonth").value).replace(/\//g,"-")+".html";document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1500)};
 $("storeNewReport").onclick=async()=>{if(!generated){toast("اول گزارش را تهیه کن");return}const file=$("reportAttachment").files[0];let uploadedPath=null;try{if(file){if(file.size>25*1024*1024)throw new Error("حجم فایل باید کمتر از ۲۵ مگابایت باشد");const ext=(file.name.split(".").pop()||"bin").replace(/[^a-zA-Z0-9]/g,"").toLowerCase()||"bin";uploadedPath=S.user.id+"/"+S.dept.id+"/"+crypto.randomUUID()+"."+ext;const up=await db.storage.from("report-files").upload(uploadedPath,file,{contentType:file.type||"application/octet-stream",upsert:false});if(up.error)throw up.error;generated.file_path=uploadedPath}const z=await db.from("reports").insert(generated);if(z.error)throw z.error;toast("گزارش و پیوست آن ذخیره شد");render("reports")}catch(err){if(uploadedPath)await db.storage.from("report-files").remove([uploadedPath]);alert("ذخیره گزارش انجام نشد: "+err.message)}};
 $("view").querySelectorAll("[data-print-report]").forEach(b=>b.onclick=()=>{const x=reports.data.find(x=>x.id===b.dataset.printReport);if(x)exportOfficialDocument(x,"report","print")});
 $("view").querySelectorAll("[data-save-report]").forEach(b=>b.onclick=()=>{const x=reports.data.find(x=>x.id===b.dataset.saveReport);if(x)exportOfficialDocument(x,"report","save")});
 $("view").querySelectorAll("[data-share-report]").forEach(b=>b.onclick=async()=>{const x=reports.data.find(x=>x.id===b.dataset.shareReport);if(x){await sendDocumentToChat(x,"report");render("chat")}});
}
async function management(){const r=await db.from("departments").select("id,name_fa,code,is_active").order("sort_order");if(r.error)throw r.error;$("view").innerHTML=head("مدیریت واحدها")+'<div class="panel"><p>مدیر کل به همه واحدها دسترسی دارد. مدیریت کاربران، نقش‌ها و تنظیمات ظاهری در مرحله بعد اضافه می‌شود.</p><div class="grid">'+r.data.map(x=>'<article class="item"><h4>'+esc(x.name_fa)+'</h4><p>'+esc(x.code)+'</p><span class="pill">'+(x.is_active?"فعال":"غیرفعال")+'</span></article>').join("")+'</div></div>'}

function applyCachedSiteSettings(){
 try{
  const cached=JSON.parse(localStorage.getItem("mahdyar.siteSettings.v1")||"null");
  if(cached&&typeof cached==="object")applySiteSettings(cached.content||{},cached.appearance||{});
 }catch(error){console.warn("Cached settings:",error)}
}
async function loadSiteSettings(){
 const r=await db.from("site_settings").select("key,value").in("key",["content","appearance"]);
 if(r.error)throw r.error;
 const rows=r.data||[];
 const c=rows.find(x=>x.key==="content")?.value||{};
 const t=rows.find(x=>x.key==="appearance")?.value||{};
 S.siteSettingsRefreshAt=Date.now();
 try{localStorage.setItem("mahdyar.siteSettings.v1",JSON.stringify({content:c,appearance:t}))}catch(_){}
 applySiteSettings(c,t);
 return {content:c,appearance:t};
}
function subscribeToSiteSettings(){
 if(S.siteSettingsPoll)clearInterval(S.siteSettingsPoll);
 S.siteSettingsPoll=setInterval(()=>{
  if(S.user&&document.visibilityState==="visible")loadSiteSettings().catch(error=>console.warn("Settings sync fallback:",error));
 },45000);
 if(S.siteSettingsChannel)db.removeChannel(S.siteSettingsChannel);
 S.siteSettingsChannel=db.channel("mahdyar-global-site-settings")
  .on("postgres_changes",{event:"*",schema:"public",table:"site_settings"},async payload=>{
   if(!S.user)return;
   try{
    await loadSiteSettings();
    if(S.adminView==="appearance"&&S.profile?.role==="super_admin")renderAdmin("appearance");
    toast("تنظیمات سراسری سامانه به‌روزرسانی شد");
   }catch(error){console.error("Global settings sync:",error)}
  }).subscribe(status=>{
   if(status==="CHANNEL_ERROR"||status==="TIMED_OUT")console.warn("Global settings realtime:",status);
  });
}
document.addEventListener("visibilitychange",()=>{
 if(document.visibilityState==="visible"&&S.user&&Date.now()-S.siteSettingsRefreshAt>20000){
  loadSiteSettings().catch(error=>console.warn("Settings refresh:",error));
 }
});
window.addEventListener("focus",()=>{
 if(S.user&&Date.now()-S.siteSettingsRefreshAt>20000)loadSiteSettings().catch(error=>console.warn("Settings refresh:",error));
});

function applyPanelTextOverrides(root,code){
 const catalog=window.MAHDYAR_PANEL_TEXT_CATALOG||{},values=window.MAHDYAR_PANEL_TEXTS||{},saved=values[code]||{};
 const setText=(selector,value)=>{if(!value)return;const el=root.querySelector(selector);if(el)el.textContent=value};
 if(saved.pageTitle){$("title").textContent=saved.pageTitle;setText(".hero h3",saved.pageTitle)}
 setText(".hero p",saved.pageIntro);setText(".panel-intro",saved.pageIntro);setText("#formWrap h3",saved.addTitle);
 const matchers={nameLabel:/^(نام وسیله|نام کالا|عنوان فعالیت|عنوان محتوا)$/,categoryLabel:/^دسته‌بندی$/,codeLabel:/^کد وسیله$/,quantityLabel:/^تعداد$/,locationLabel:/^محل نگهداری$/,conditionLabel:/^وضعیت(?: وسیله)?$/,photoLabel:/^عکس وسیله$/,descriptionLabel:/^توضیحات$/};
 Object.entries(matchers).forEach(([key,re])=>{const value=saved[key];if(!value)return;root.querySelectorAll("label").forEach(el=>{if(!re.test(el.textContent.trim()))return;const node=[...el.childNodes].find(n=>n.nodeType===3&&n.nodeValue.trim());if(node)node.nodeValue=value+" ";else el.insertBefore(document.createTextNode(value+" "),el.firstChild)})});
 if(saved.addButton&&root.querySelector("#add"))root.querySelector("#add").textContent=saved.addButton;
 if(saved.cancelButton&&root.querySelector("#cancel"))root.querySelector("#cancel").textContent=saved.cancelButton;
 if(saved.saveButton)root.querySelectorAll("form button[type=submit],form button:not([type])").forEach(el=>{if(/^(ذخیره|ثبت|ذخیره و ثبت)$/.test(el.textContent.trim()))el.textContent=saved.saveButton});
 if(saved.emptyText)setText(".empty",saved.emptyText);
}
window.MAHDYAR_PANEL_TEXT_CATALOG={
 advertising:[["pageTitle","عنوان بالای پنل","پنل تبلیغات"],["pageIntro","توضیح معرفی پنل","مدیریت فعالیت‌ها و محتوای تبلیغاتی"],["addTitle","عنوان فرم ثبت","ثبت فعالیت تبلیغاتی"],["addButton","متن دکمه بازکردن فرم","+ ثبت فعالیت"],["nameLabel","عنوان فیلد نام یا عنوان","عنوان فعالیت"],["categoryLabel","عنوان فیلد دسته‌بندی","دسته‌بندی"],["codeLabel","عنوان فیلد کد وسیله","کد وسیله"],["quantityLabel","عنوان فیلد تعداد","تعداد"],["locationLabel","عنوان محل نگهداری","محل نگهداری"],["conditionLabel","عنوان وضعیت","وضعیت وسیله"],["photoLabel","عنوان عکس","عکس وسیله"],["descriptionLabel","عنوان توضیحات","توضیحات"],["saveButton","متن دکمه ذخیره یا ثبت","ذخیره"],["cancelButton","متن دکمه انصراف","انصراف"],["emptyText","پیام بخش خالی","هنوز موردی ثبت نشده است."]],
 logistics:[["pageTitle","عنوان بالای پنل","پنل تدارکات"],["pageIntro","توضیح معرفی پنل","مدیریت اقلام و امور تدارکاتی هیئت"],["addTitle","عنوان فرم ثبت","ثبت مورد تدارکاتی"],["addButton","متن دکمه بازکردن فرم","+ ثبت مورد"],["nameLabel","عنوان فیلد نام یا عنوان","نام کالا یا خدمت"],["categoryLabel","عنوان فیلد دسته‌بندی","دسته‌بندی"],["codeLabel","عنوان فیلد کد وسیله","کد وسیله"],["quantityLabel","عنوان فیلد تعداد","تعداد"],["locationLabel","عنوان محل نگهداری","محل نگهداری"],["conditionLabel","عنوان وضعیت","وضعیت وسیله"],["photoLabel","عنوان عکس","عکس وسیله"],["descriptionLabel","عنوان توضیحات","توضیحات"],["saveButton","متن دکمه ذخیره یا ثبت","ذخیره"],["cancelButton","متن دکمه انصراف","انصراف"],["emptyText","پیام بخش خالی","هنوز موردی ثبت نشده است."]],
 media:[["pageTitle","عنوان بالای پنل","پنل رسانه"],["pageIntro","توضیح معرفی پنل","مدیریت امور رسانه‌ای و محتوای تصویری"],["addTitle","عنوان فرم ثبت","ثبت فعالیت رسانه‌ای"],["addButton","متن دکمه بازکردن فرم","+ ثبت محتوا"],["nameLabel","عنوان فیلد نام یا عنوان","عنوان محتوا"],["categoryLabel","عنوان فیلد دسته‌بندی","دسته‌بندی"],["codeLabel","عنوان فیلد کد وسیله","کد وسیله"],["quantityLabel","عنوان فیلد تعداد","تعداد"],["locationLabel","عنوان محل نگهداری","محل نگهداری"],["conditionLabel","عنوان وضعیت","وضعیت وسیله"],["photoLabel","عنوان عکس","عکس محتوا"],["descriptionLabel","عنوان توضیحات","توضیحات"],["saveButton","متن دکمه ذخیره یا ثبت","ذخیره"],["cancelButton","متن دکمه انصراف","انصراف"],["emptyText","پیام بخش خالی","هنوز محتوایی ثبت نشده است."]],
 audio:[["pageTitle","عنوان بالای پنل","پنل صوت"],["pageIntro","توضیح معرفی پنل","مدیریت تجهیزات و فعالیت‌های صوتی هیئت"],["addTitle","عنوان فرم ثبت","ثبت مورد صوتی"],["addButton","متن دکمه بازکردن فرم","+ ثبت وسیله"],["nameLabel","عنوان فیلد نام یا عنوان","نام وسیله"],["categoryLabel","عنوان فیلد دسته‌بندی","دسته‌بندی"],["codeLabel","عنوان فیلد کد وسیله","کد وسیله"],["quantityLabel","عنوان فیلد تعداد","تعداد"],["locationLabel","عنوان محل نگهداری","محل نگهداری"],["conditionLabel","عنوان وضعیت","وضعیت وسیله"],["photoLabel","عنوان عکس","عکس وسیله"],["descriptionLabel","عنوان توضیحات","توضیحات"],["saveButton","متن دکمه ذخیره یا ثبت","ذخیره"],["cancelButton","متن دکمه انصراف","انصراف"],["emptyText","پیام بخش خالی","هنوز وسیله‌ای ثبت نشده است."]],
 electrical:[["pageTitle","عنوان بالای پنل","پنل برق"],["pageIntro","توضیح معرفی پنل","مدیریت تجهیزات و امور برق هیئت"],["addTitle","عنوان فرم ثبت","ثبت مورد برقی"],["addButton","متن دکمه بازکردن فرم","+ ثبت وسیله"],["nameLabel","عنوان فیلد نام یا عنوان","نام وسیله"],["categoryLabel","عنوان فیلد دسته‌بندی","دسته‌بندی"],["codeLabel","عنوان فیلد کد وسیله","کد وسیله"],["quantityLabel","عنوان فیلد تعداد","تعداد"],["locationLabel","عنوان محل نگهداری","محل نگهداری"],["conditionLabel","عنوان وضعیت","وضعیت وسیله"],["photoLabel","عنوان عکس","عکس وسیله"],["descriptionLabel","عنوان توضیحات","توضیحات"],["saveButton","متن دکمه ذخیره یا ثبت","ذخیره"],["cancelButton","متن دکمه انصراف","انصراف"],["emptyText","پیام بخش خالی","هنوز وسیله‌ای ثبت نشده است."]]
};
function applySiteSettings(c={},t={}){window.MAHDYAR_HOME_TEXTS=c.homeTexts||window.MAHDYAR_HOME_TEXTS||{};window.MAHDYAR_PANEL_TEXTS=c.panelTexts||window.MAHDYAR_PANEL_TEXTS||{};window.MAHDYAR_SELECTOR_TEXTS=c.selectorTexts||window.MAHDYAR_SELECTOR_TEXTS||{};applySelectorTexts();const navKeys={dashboard:"navDashboard",inventory:"navInventory",lending:"navLending",received:"navReceived",chat:"navChat",reports:"navReports",letters:"navLetters"};Object.entries(navKeys).forEach(([v,k])=>{if(v==="dashboard")memberNavLabels[v]="پنل اصلی";else if(c[k])memberNavLabels[v]=c[k];const b=document.querySelector('#nav [data-view="'+v+'"]');if(b&&c[k])b.textContent=v==="dashboard"?"پنل اصلی":c[k]});const adminKeys={overview:"adminOverview",sessions:"adminSessions",content:"adminContent",departments:"adminDepartments",appearance:"adminAppearance",letters:"adminLetters",chat:"adminChat"};Object.entries(adminKeys).forEach(([v,k])=>{const b=document.querySelector('#adminMenuNav [data-admin-view="'+v+'"]');if(b&&c[k])b.textContent=c[k];if(c[k])adminLabels[v]=c[k]});Object.entries({dashboard:"پنل اصلی",inventory:"انبار تجهیزات",lending:"امانت‌دهی",received:"امانت‌گیری",chat:"گفت‌وگو",reports:"گزارش‌ها",letters:"نامه‌ها",management:"مدیریت سامانه"}).forEach(([k,d])=>{const v=c["page_"+k];if(v)titles[k]=k==="dashboard"?"پنل اصلی":v;else if(k==="dashboard")titles[k]="پنل اصلی"});if(Object.prototype.hasOwnProperty.call(c,"dashboardWelcome"))window.MAHDYAR_DASHBOARD_WELCOME=c.dashboardWelcome;if(Object.prototype.hasOwnProperty.call(c,"dashboardSubtitle"))window.MAHDYAR_DASHBOARD_SUBTITLE=c.dashboardSubtitle;if(c.emptyInventory)window.MAHDYAR_EMPTY_INVENTORY=c.emptyInventory;if(c.emptyLetters)window.MAHDYAR_EMPTY_LETTERS=c.emptyLetters;if(c.emptyChat)window.MAHDYAR_EMPTY_CHAT=c.emptyChat;if(c.welcomeTitle)$("welcome").querySelector("h1").textContent=c.welcomeTitle;if(c.welcomeSubtitle)$("welcome").querySelector(".welcome-subtitle").textContent=c.welcomeSubtitle;if(c.brandName)document.querySelectorAll(".welcome-kicker").forEach(x=>x.textContent=c.brandName);if(c.enterButton)$("enterPanel").querySelector("span").textContent=c.enterButton;if(c.loginTitle)$("login").querySelector("h1").textContent=c.loginTitle;if(c.loginSubtitle)$("login").querySelector(".login-card>.muted").textContent=c.loginSubtitle;if(c.emailLabel)$("loginForm").querySelector('label[for="email"]').textContent=c.emailLabel;if(c.passwordLabel)$("loginForm").querySelector('label[for="password"]').textContent=c.passwordLabel;if(c.loginButton)$("loginForm").querySelector(".login-submit span").textContent=c.loginButton;if(c.footerText)document.querySelectorAll("footer").forEach(x=>x.textContent=c.footerText);if(c.navDashboard||c.navInventory||c.navLending||c.navReceived||c.navChat||c.navReports||c.navLetters)document.querySelectorAll("#nav button").forEach(x=>x.setAttribute("aria-label",x.textContent.trim()));const root=document.documentElement;
const primary=t.primary||"#0a5547",gold=t.gold||"#c9a45b",pageBg=t.pageBg||"#e5efe9",surface=t.surface||"#f4faf6";
root.style.setProperty("--green",primary);root.style.setProperty("--green2",primary);root.style.setProperty("--green3",primary);
root.style.setProperty("--gold",gold);root.style.setProperty("--gold2",gold);
root.style.setProperty("--ink",t.textMain||"#173d32");root.style.setProperty("--muted",t.textMuted||"#75877f");
root.style.setProperty("--line","color-mix(in srgb,"+primary+" 14%,#e6ede8)");
root.style.setProperty("--paper",pageBg);root.style.setProperty("--app-bg",pageBg);root.style.setProperty("--surface",surface);root.style.setProperty("--surface-2","color-mix(in srgb,"+surface+" 82%,"+primary+")");root.style.setProperty("--field-bg","color-mix(in srgb,"+surface+" 92%,"+pageBg+")");root.style.setProperty("--theme-text",t.textMain||"#173d32");root.style.setProperty("--theme-muted",t.textMuted||"#75877f");
root.style.setProperty("--theme-primary",primary);root.style.setProperty("--theme-gold",gold);
root.style.setProperty("--welcome-base",primary);document.documentElement.style.setProperty("--welcome-cover-image",t.coverUrl?"url("+JSON.stringify(t.coverUrl)+")":"none");root.style.setProperty("--page-glow", "color-mix(in srgb,"+primary+" 18%,transparent)");root.style.setProperty("--page-gold-glow", "color-mix(in srgb,"+gold+" 12%,transparent)");root.style.colorScheme=(["#17171a","#101f35","#241d31","#222a30","#092c27","#111a2b"].includes(pageBg.toLowerCase())?"dark":"light");if(t.gold)document.documentElement.style.setProperty("--gold",t.gold);if(t.textMain)document.documentElement.style.setProperty("--text-main",t.textMain);if(t.textMuted)document.documentElement.style.setProperty("--text-muted",t.textMuted);if(t.textAccent)document.documentElement.style.setProperty("--text-accent",t.textAccent);document.documentElement.classList.toggle("motion-off",t.motion===false);document.documentElement.classList.toggle("depth-off",t.depth===false);document.documentElement.style.setProperty("--motion-duration",t.speed==="slow"?"420ms":t.speed==="fast"?"160ms":"260ms")}
const adminLabels={overview:"نمای کلی",sessions:"نشست‌وبرخاست‌ها",notices:"اعلان‌ها",content:"متن‌ها",departments:"مدیریت بخش‌های هیئت",appearance:"قالب و رنگ‌بندی",letters:"نامه‌ها",chat:"مدیریت چت"};
$("adminMenuNav").onclick=e=>{const b=e.target.closest("[data-admin-view]");if(b)renderAdmin(b.dataset.adminView)};
$("adminMenu").onclick=()=>$("adminSidebar").classList.toggle("open");

async function renderAdminContent(panel){
 const root=$("adminView");
 const deptNames={advertising:"تبلیغات",logistics:"تدارکات",supplies:"تدارکات",media:"رسانه",audio:"صوت",electrical:"برق",electricity:"برق",miyandari:"میانداری",physical_education:"تربیت بدنی"};
 if(panel==="home"){
  const r=await db.from("site_settings").select("value").eq("key","content").maybeSingle();if(r.error)throw r.error;
  const value=r.data?.value||{},texts=value.homeTexts||{};
  const fields=[["dashboardWelcome","عنوان خوش‌آمدگویی پیشخوان","خوش آمدید، نام عضو 🌿"],["dashboardSubtitle","توضیح زیر عنوان پیشخوان","سامانه یکپارچه مدیریت و هماهنگی گروه جهادی مهدیار"],["dashboardUnitPrefix","متن قبل از نام واحد فعال","واحد فعال:"],["dashboardStatInventory","عنوان آمار تجهیزات انبار","اقلام انبار"],["dashboardStatLending","عنوان آمار امانت‌دهی","سوابق امانت‌دهی"],["dashboardStatReceived","عنوان آمار امانت‌گیری","سوابق امانت‌گیری"],["dashboardStatReports","عنوان آمار گزارش‌ها","گزارش‌ها"],["dashboardNoticeTitle","عنوان بخش اعلان‌ها","یادآوری‌ها و اعلان‌های واحد"],["dashboardEnableNotices","متن دکمه فعال‌سازی اعلان","فعال‌سازی اعلان‌های این پنل"],["dashboardMarkAll","متن دکمه خواندن همه","خواندن همه"],["dashboardUnreadSuffix","متن کنار تعداد خوانده‌نشده","خوانده‌نشده"],["dashboardNoNotices","پیام زمان خالی بودن اعلان‌ها","در حال حاضر یادآوری جدیدی وجود ندارد."],["dashboardReadButton","متن دکمه خواندن هر اعلان","خواندم"]];
  root.innerHTML='<section class="panel"><button type="button" class="btn gold" id="editorBack">← بازگشت به متن‌ها</button><h3 class="admin-section-title">ویرایش ریزبه‌ریز پنل اصلی</h3><p class="muted">عنوان‌ها، توضیحات، آمارها و نوشته‌های بخش اعلان‌های پیشخوان اعضا را جداگانه ویرایش کن. تغییرات برای همه کاربران و دستگاه‌ها اعمال می‌شود.</p><form id="homeTextEditor" class="form-grid">'+fields.map(([key,label,placeholder])=>'<div class="field full"><label>'+esc(label)+'</label><textarea name="'+key+'" rows="2" placeholder="'+esc(placeholder)+'">'+esc(texts[key]??value[key]??"")+'</textarea></div>').join("")+'<div class="actions"><button class="btn">ذخیره همه متن‌های پنل اصلی</button></div></form></section>';
  $("editorBack").onclick=()=>renderAdmin("content");
  $("homeTextEditor").onsubmit=async e=>{e.preventDefault();const fd=new FormData(e.target),nextTexts={...texts};fields.forEach(([key])=>nextTexts[key]=String(fd.get(key)||"").trim());const next={...value,homeTexts:nextTexts,dashboardWelcome:nextTexts.dashboardWelcome,dashboardSubtitle:nextTexts.dashboardSubtitle};const z=await db.from("site_settings").upsert({key:"content",value:next,updated_by:S.user.id,updated_at:new Date().toISOString()},{onConflict:"key"});if(z.error)throw z.error;applySiteSettings(next,{});toast("متن‌های پنل اصلی ذخیره شد");renderAdminContent("home")};
  return;
 }
 if(panel==="welcome"){
  const r=await db.from("site_settings").select("value").eq("key","content").maybeSingle();if(r.error)throw r.error;
  const value=r.data?.value||{},texts=value.selectorTexts||{};
  const fields=[
   ["#welcome .welcome-kicker","نام مجموعه"],["#welcome h1","عنوان خوش‌آمدگویی"],["#welcome .welcome-subtitle","متن همراه خوش‌آمدگویی"],["#enterPanel span","متن دکمه ورود"],["#welcome .welcome-footnote","متن پایین صفحه خوش‌آمدگویی"],["#login .eyebrow","عنوان کوچک صفحه ورود"],["#login h1","عنوان صفحه ورود"],["#login .login-card>.muted","توضیح صفحه ورود"],['#loginForm label[for="email"]',"عنوان ایمیل"],['#loginForm label[for="password"]',"عنوان رمز عبور"],["#loginForm .login-submit span","متن دکمه ورود"],["#login .login-privacy","متن حریم خصوصی"]
  ];
  const current=sel=>{const el=document.querySelector(sel);if(!el)return "";return el.matches("input,textarea")?el.placeholder:el.textContent.trim()};
  root.innerHTML='<section class="panel"><button type="button" class="btn gold" id="editorBack">← بازگشت به متن‌ها</button><h3 class="admin-section-title">ویرایش پنل خوش‌آمدگویی</h3><p class="muted">متن‌ها را تغییر بده و ذخیره کن؛ تغییرات برای همه کاربران و دستگاه‌ها اعمال می‌شود.</p><form id="welcomeTextEditor" class="form-grid">'+fields.map(([sel,label],i)=>'<div class="field full"><label>'+esc(label)+'</label><textarea name="f'+i+'" rows="2">'+esc(texts[sel]??current(sel))+'</textarea><input type="hidden" name="s'+i+'" value="'+esc(sel)+'"></div>').join("")+'<div class="actions"><button class="btn">ذخیره متن‌های خوش‌آمدگویی</button></div></form></section>';
  $("editorBack").onclick=()=>renderAdmin("content");
  $("welcomeTextEditor").onsubmit=async e=>{e.preventDefault();const fd=new FormData(e.target),next={...value,selectorTexts:{...texts}};fields.forEach((x,i)=>{next.selectorTexts[x[0]]=String(fd.get("f"+i)||"").trim()});const z=await db.from("site_settings").upsert({key:"content",value:next,updated_by:S.user.id,updated_at:new Date().toISOString()},{onConflict:"key"});if(z.error)throw z.error;applySiteSettings(next,{});toast("متن‌های خوش‌آمدگویی ذخیره شد");renderAdminContent("welcome")};
  return;
 }
 const d=await db.from("departments").select("id,code,name_fa").eq("code",panel).maybeSingle();if(d.error)throw d.error;if(!d.data)throw Error("پنل موردنظر پیدا نشد");
 const dept=d.data,deptTitle=deptNames[panel]||dept.name_fa||panel;
 const [cats,items,contentResult]=await Promise.all([
  db.from("inventory_categories").select("id,name,description").eq("department_id",dept.id).order("name"),
  db.from("inventory_items").select("id,name,item_code,category_id,quantity_total,quantity_available,condition,storage_location,description").eq("department_id",dept.id).order("created_at",{ascending:false}),
  db.from("site_settings").select("value").eq("key","content").maybeSingle()
 ]);
 if(cats.error||items.error||contentResult.error)throw(cats.error||items.error||contentResult.error);
 const contentValue=contentResult.data?.value||{},savedPanelTexts=contentValue.panelTexts||{},panelTextValues=savedPanelTexts[panel]||{},panelTextDefs=(window.MAHDYAR_PANEL_TEXT_CATALOG[panel]||[["pageTitle","عنوان بالای پنل",`پنل ${deptTitle}`],["pageIntro","توضیح معرفی پنل","مدیریت امور و تجهیزات این واحد"],["addTitle","عنوان فرم ثبت","ثبت مورد جدید"],["addButton","متن دکمه ثبت","+ ثبت مورد"],["nameLabel","عنوان فیلد نام","نام مورد"],["categoryLabel","عنوان فیلد دسته‌بندی","دسته‌بندی"],["descriptionLabel","عنوان توضیحات","توضیحات"],["saveButton","متن دکمه ذخیره","ذخیره"],["cancelButton","متن دکمه انصراف","انصراف"],["emptyText","پیام بخش خالی","هنوز موردی ثبت نشده است."]]);
 const itemRows=items.data||[],catRows=cats.data||[];
 root.innerHTML='<section class="panel"><button type="button" class="btn gold" id="editorBack">← بازگشت به متن‌ها</button><h3 class="admin-section-title">مدیریت پنل '+esc(deptTitle)+'</h3><p class="muted">دسته‌بندی‌ها و تجهیزات این واحد را از همین‌جا مدیریت کن.</p></section>'+
 '<section class="panel" style="margin-top:16px"><h3 class="admin-section-title">ویرایش متن‌های پنل '+esc(deptTitle)+'</h3><p class="muted">عنوان‌ها، توضیحات، نام فیلدها و دکمه‌های این پنل را مستقل از واحدهای دیگر تغییر بده.</p><form id="deptTextEditor" class="form-grid">'+panelTextDefs.map(([key,label,placeholder])=>'<div class="field full"><label>'+esc(label)+'</label><textarea name="'+key+'" rows="2" placeholder="'+esc(placeholder)+'">'+esc(panelTextValues[key]??"")+'</textarea></div>').join("")+'<div class="actions"><button class="btn gold">ذخیره متن‌های پنل '+esc(deptTitle)+'</button></div></form></section>'+
 '<section class="panel" style="margin-top:16px"><h3 class="admin-section-title">دسته‌بندی‌های '+esc(deptTitle)+'</h3><form id="addCategoryForm" class="form-grid"><div class="field"><label>نام دسته‌بندی جدید</label><input name="name" required maxlength="100"></div><div class="field"><label>توضیحات دسته‌بندی</label><input name="description" maxlength="300"></div><div class="actions"><button class="btn">＋ افزودن دسته‌بندی</button></div></form></section>'+
 '<div class="grid">'+(catRows.map(c=>'<form class="item category-edit" data-category-id="'+c.id+'"><h4>دسته‌بندی</h4><div class="field"><label>نام</label><input name="name" required value="'+esc(c.name)+'"></div><div class="field"><label>توضیحات</label><input name="description" value="'+esc(c.description||"")+'"></div><small class="muted">'+itemRows.filter(x=>x.category_id===c.id).length+' وسیله</small><div class="actions"><button class="btn">ذخیره تغییرات</button><button type="button" class="btn danger" data-delete-category="'+c.id+'">حذف دسته</button></div></form>').join("")||'<div class="empty">هنوز دسته‌بندی‌ای ثبت نشده است.</div>')+'</div>'+
 '<section class="panel" style="margin-top:20px"><h3 class="admin-section-title">افزودن وسیله به پنل '+esc(deptTitle)+'</h3><form id="addAdminItem" class="form-grid"><div class="field"><label>نام وسیله</label><input name="name" required></div><div class="field"><label>دسته‌بندی</label><select name="category_id" required><option value="">انتخاب دسته‌بندی</option>'+catRows.map(c=>'<option value="'+c.id+'">'+esc(c.name)+'</option>').join("")+'</select></div><div class="field"><label>کد وسیله</label><input name="item_code"></div><div class="field"><label>تعداد</label><input name="quantity_total" type="number" inputmode="numeric" pattern="[0-9]*" min="0" step="1" value="1" required></div><div class="field"><label>محل نگهداری</label><input name="storage_location" type="text" inputmode="text" dir="rtl" lang="fa" autocomplete="off" autocapitalize="off" spellcheck="false"></div><div class="field"><label>وضعیت</label><select name="condition"><option value="good">سالم</option><option value="new">نو</option><option value="needs_repair">نیازمند تعمیر</option><option value="out_of_service">خارج از سرویس</option></select></div><div class="field full"><label>توضیحات</label><textarea name="description"></textarea></div><div class="actions"><button class="btn">ثبت وسیله</button></div></form></section>'+
 '<h3 class="admin-section-title" style="margin-top:20px">وسایل ثبت‌شده</h3><div class="grid">'+(itemRows.map(x=>'<form class="item admin-item-edit" data-item-id="'+x.id+'" data-old-total="'+x.quantity_total+'" data-old-available="'+x.quantity_available+'"><h4>ویرایش وسیله</h4><div class="field"><label>نام وسیله</label><input name="name" required value="'+esc(x.name)+'"></div><div class="field"><label>دسته‌بندی</label><select name="category_id"><option value="">بدون دسته‌بندی</option>'+catRows.map(c=>'<option value="'+c.id+'" '+(x.category_id===c.id?"selected":"")+'>'+esc(c.name)+'</option>').join("")+'</select></div><div class="field"><label>کد وسیله</label><input name="item_code" value="'+esc(x.item_code||"")+'"></div><div class="field"><label>تعداد کل</label><input name="quantity_total" type="number" min="0" value="'+x.quantity_total+'" required></div><div class="field"><label>موجودی فعلی</label><input value="'+x.quantity_available+'" disabled></div><div class="field"><label>محل نگهداری</label><input name="storage_location" type="text" inputmode="text" dir="rtl" lang="fa" autocomplete="off" autocapitalize="off" spellcheck="false" value="'+esc(x.storage_location||"")+'"></div><div class="field"><label>وضعیت</label><select name="condition"><option value="good" '+(x.condition==="good"?"selected":"")+'>سالم</option><option value="new" '+(x.condition==="new"?"selected":"")+'>نو</option><option value="needs_repair" '+(x.condition==="needs_repair"?"selected":"")+'>نیازمند تعمیر</option><option value="out_of_service" '+(x.condition==="out_of_service"?"selected":"")+'>خارج از سرویس</option></select></div><div class="field full"><label>توضیحات</label><textarea name="description">'+esc(x.description||"")+'</textarea></div><div class="actions"><button class="btn">ذخیره وسیله</button><button type="button" class="btn danger" data-delete-item="'+x.id+'">حذف وسیله</button></div></form>').join("")||'<div class="empty">هنوز وسیله‌ای در این پنل ثبت نشده است.</div>')+'</div>';
 $("editorBack").onclick=()=>renderAdmin("content");
 $("deptTextEditor").onsubmit=async e=>{e.preventDefault();const fd=new FormData(e.target),nextPanelTexts={...panelTextValues};panelTextDefs.forEach(([key])=>nextPanelTexts[key]=String(fd.get(key)||"").trim());const next={...contentValue,panelTexts:{...savedPanelTexts,[panel]:nextPanelTexts}};const z=await db.from("site_settings").upsert({key:"content",value:next,updated_by:S.user.id,updated_at:new Date().toISOString()},{onConflict:"key"});if(z.error)throw z.error;applySiteSettings(next,{});toast("متن‌های پنل "+deptTitle+" ذخیره شد");renderAdminContent(panel)};
 $("addCategoryForm").onsubmit=async e=>{e.preventDefault();const fd=new FormData(e.target);const z=await db.from("inventory_categories").insert({department_id:dept.id,name:String(fd.get("name")).trim(),description:String(fd.get("description")||"").trim()||null,created_by:S.user.id});if(z.error)throw z.error;toast("دسته‌بندی اضافه شد");renderAdminContent(panel)};
 root.querySelectorAll(".category-edit").forEach(f=>f.onsubmit=async e=>{e.preventDefault();const fd=new FormData(f);const z=await db.from("inventory_categories").update({name:String(fd.get("name")).trim(),description:String(fd.get("description")||"").trim()||null}).eq("id",f.dataset.categoryId).eq("department_id",dept.id);if(z.error)throw z.error;toast("دسته‌بندی ویرایش شد");renderAdminContent(panel)});
 root.querySelectorAll("[data-delete-category]").forEach(b=>b.onclick=async()=>{const used=itemRows.some(x=>x.category_id===b.dataset.deleteCategory);if(used){alert("این دسته‌بندی وسیله دارد؛ ابتدا وسایل آن را به دسته دیگری منتقل یا حذف کن.");return}if(!confirm("این دسته‌بندی حذف شود؟"))return;const z=await db.from("inventory_categories").delete().eq("id",b.dataset.deleteCategory).eq("department_id",dept.id);if(z.error)throw z.error;toast("دسته‌بندی حذف شد");renderAdminContent(panel)});
 $("addAdminItem").onsubmit=async e=>{e.preventDefault();const fd=new FormData(e.target),qty=Math.max(0,Number(fd.get("quantity_total")||0));const z=await db.from("inventory_items").insert({department_id:dept.id,category_id:String(fd.get("category_id")||"")||null,name:String(fd.get("name")).trim(),item_code:String(fd.get("item_code")||"").trim()||null,quantity_total:qty,quantity_available:qty,condition:String(fd.get("condition")||"good"),storage_location:String(fd.get("storage_location")||"").trim()||null,description:String(fd.get("description")||"").trim()||null,created_by:S.user.id});if(z.error)throw z.error;toast("وسیله ثبت شد");renderAdminContent(panel)};
 root.querySelectorAll(".admin-item-edit").forEach(f=>f.onsubmit=async e=>{e.preventDefault();const fd=new FormData(f),oldTotal=Number(f.dataset.oldTotal),oldAvailable=Number(f.dataset.oldAvailable),newTotal=Math.max(0,Number(fd.get("quantity_total")||0)),newAvailable=oldAvailable+(newTotal-oldTotal);if(newAvailable<0){alert("تعداد کل نمی‌تواند از تعداد امانت‌داده‌شده کمتر شود.");return}const z=await db.from("inventory_items").update({name:String(fd.get("name")).trim(),category_id:String(fd.get("category_id")||"")||null,item_code:String(fd.get("item_code")||"").trim()||null,quantity_total:newTotal,quantity_available:newAvailable,condition:String(fd.get("condition")||"good"),storage_location:String(fd.get("storage_location")||"").trim()||null,description:String(fd.get("description")||"").trim()||null,updated_at:new Date().toISOString()}).eq("id",f.dataset.itemId).eq("department_id",dept.id);if(z.error)throw z.error;toast("اطلاعات وسیله ذخیره شد");renderAdminContent(panel)});
 root.querySelectorAll("[data-delete-item]").forEach(b=>b.onclick=async()=>{const loan=await db.from("lending_records").select("id",{count:"exact",head:true}).eq("item_id",b.dataset.deleteItem);if(loan.error)throw loan.error;if(loan.count){alert("برای این وسیله سابقه امانت ثبت شده و حذف مستقیم آن مجاز نیست.");return}if(!confirm("این وسیله حذف شود؟"))return;const z=await db.from("inventory_items").delete().eq("id",b.dataset.deleteItem).eq("department_id",dept.id);if(z.error)throw z.error;toast("وسیله حذف شد");renderAdminContent(panel)});
}
async function renderAdmin(v){
const adminPushPanel=$("adminPushPanel");if(adminPushPanel)adminPushPanel.hidden=v!=="overview";
if(v!=="chat"&&S.chatChannel){db.removeChannel(S.chatChannel);S.chatChannel=null;S.chatChannelMode=null;if(S.chatRefreshTimer){clearTimeout(S.chatRefreshTimer);S.chatRefreshTimer=null}}S.adminView=v;$("adminTitle").textContent=adminLabels[v]||adminLabels.overview;updatePhoneNav("admin",v);$("adminView").classList.remove("phone-page-enter");void $("adminView").offsetWidth;$("adminView").classList.add("phone-page-enter");
document.querySelectorAll("#adminMenuNav button").forEach(b=>b.classList.toggle("active",b.dataset.adminView===v));
$("adminSidebar").classList.remove("open");$("adminView").innerHTML='<div class="empty">در حال بارگذاری…</div>';
try{
if(v==="overview"){
const [sessions,departments,messages,letters,items,categories]=await Promise.all([
 db.from("app_sessions").select("id",{count:"exact",head:true}),
 db.from("departments").select("id,name_fa,code,is_active").order("sort_order"),
 db.from("chat_messages").select("id",{count:"exact",head:true}).is("deleted_at",null),
 db.from("letters").select("id",{count:"exact",head:true}),
 db.from("inventory_items").select("id,department_id,category_id,quantity_total,quantity_available"),
 db.from("inventory_categories").select("id,name,department_id").order("name")
]);
if(sessions.error||departments.error||messages.error||letters.error||items.error||categories.error)throw(sessions.error||departments.error||messages.error||letters.error||items.error||categories.error);
const totalItems=items.data.reduce((n,x)=>n+Number(x.quantity_total||0),0),totalAvailable=items.data.reduce((n,x)=>n+Number(x.quantity_available||0),0);
const categoryCards=categories.data.map(c=>{const rows=items.data.filter(x=>x.category_id===c.id),qty=rows.reduce((n,x)=>n+Number(x.quantity_total||0),0),available=rows.reduce((n,x)=>n+Number(x.quantity_available||0),0),dept=departments.data.find(d=>d.id===c.department_id);return '<article class="item"><h4>'+esc(c.name)+'</h4><small class="muted">'+esc(dept?.name_fa||"واحد نامشخص")+'</small><p>تعداد وسیله: <b>'+rows.length+'</b></p><p>مجموع تعداد: <b>'+qty+'</b> · موجود: <b>'+available+'</b></p></article>'}).join("");
$("adminView").innerHTML='<div class="hero"><h3>مرکز مدیریت مهدیار</h3><p>نمای کلی و آمار تجهیزات همه واحدها؛ این بخش فقط برای مشاهده و نظارت است.</p></div><div class="admin-kpis">'+[["نشست‌ها",sessions.count||0],["واحدها",departments.data.length],["پیام‌ها",messages.count||0],["نامه‌ها",letters.count||0],["مجموع تعداد تجهیزات",totalItems],["تعداد موجود",totalAvailable]].map(x=>'<div class="admin-kpi"><small>'+x[0]+'</small><b>'+x[1]+'</b></div>').join("")+'</div><section class="panel" style="margin-top:18px"><h3 class="admin-section-title">دسته‌بندی تجهیزات و تعداد وسایل</h3><div class="grid">'+(categoryCards||'<div class="empty">هنوز دسته‌بندی‌ای ثبت نشده است.</div>')+'</div></section>';
const adminPushPanel=$("adminPushPanel");if(adminPushPanel)adminPushPanel.hidden=pushActivationDismissed();const adminPushButton=$("adminEnableDeviceNotices");if(adminPushButton)adminPushButton.onclick=async()=>{adminPushButton.disabled=true;adminPushButton.textContent="در حال فعال‌سازی…";try{await enableWebPush();adminPushButton.textContent="اعلان این دستگاه فعال است"}catch(e){console.error(e);toast("فعال‌سازی اعلان انجام نشد: "+(e.message||"خطای نامشخص"));adminPushButton.disabled=false;adminPushButton.textContent="تلاش دوباره برای فعال‌سازی"}};
}
if(v==="notices"){
const [departmentsResult,announcementsResult,targetsResult]=await Promise.all([
 db.from("departments").select("id,code,name_fa,is_active").eq("is_active",true).order("sort_order"),
 db.from("management_announcements").select("id,subject,description,created_at,is_active").eq("is_active",true).order("created_at",{ascending:false}).limit(50),
 db.from("management_announcement_targets").select("id,announcement_id,department_id,response_text,is_completed,completed_at").order("created_at",{ascending:true})
]);
if(departmentsResult.error||announcementsResult.error||targetsResult.error)throw(departmentsResult.error||announcementsResult.error||targetsResult.error);
const noticeDepartments=(departmentsResult.data||[]).filter(d=>d.code!=="management"),announcements=announcementsResult.data||[],targets=targetsResult.data||[];
$("adminView").innerHTML=
 '<section class="panel"><h3 class="admin-section-title">ثبت اعلان و پیگیری کار واحدها</h3><p class="muted">موضوع اجباری است؛ توضیحات اختیاری است. می‌توانی اعلان را برای همه واحدها یا فقط واحدهای انتخابی ثبت کنی. هر واحد پاسخ خودش را ثبت می‌کند و انجام کار را تأیید می‌کند.</p>'+
 '<form id="managementAnnouncementForm" class="form-grid"><div class="field full"><label for="managementAnnouncementSubject">موضوع اعلان <span style="color:#b43f38">*</span></label><input id="managementAnnouncementSubject" name="subject" required maxlength="160" placeholder="مثلاً کارهای هیئت چهارشنبه"></div>'+
 '<div class="field full"><label for="managementAnnouncementDescription">توضیحات (اختیاری)</label><textarea id="managementAnnouncementDescription" name="description" rows="3" maxlength="1200" placeholder="مثلاً کارهای هیئت باید تا ساعت ۶ تکمیل شود."></textarea></div>'+
 '<div class="field"><label for="managementAnnouncementTargetMode">ارسال برای</label><select id="managementAnnouncementTargetMode" name="target_mode"><option value="all">تمامی واحدها و گروه‌ها</option><option value="selected">واحدهای انتخابی</option></select></div>'+
 '<div class="field full" id="managementAnnouncementDepartments" hidden style="display:none"><label>انتخاب واحدها</label><div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:8px">'+
 noticeDepartments.map(d=>'<label class="item" style="display:flex;align-items:center;gap:8px;padding:10px"><input type="checkbox" name="target_department" value="'+d.id+'" style="width:18px;height:18px"><span>'+esc(d.name_fa)+'</span></label>').join("")+
 '</div></div><div class="actions"><button id="createManagementAnnouncement" class="btn gold" type="submit">ثبت اعلان</button></div></form></section>'+
 '<section class="panel" style="margin-top:16px"><h3 class="admin-section-title">اعلان‌ها و وضعیت تأیید واحدها</h3>'+
 (announcements.length?announcements.map(a=>{const rows=targets.filter(t=>t.announcement_id===a.id),done=rows.filter(t=>t.is_completed).length,complete=rows.length>0&&done===rows.length;
 return '<article class="item" style="margin:12px 0;border:1px solid '+(complete?'#b8dfc7':'#e6ede8')+'"><div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap"><b>'+esc(a.subject)+'</b><span style="font-size:12px;font-weight:800;color:'+(complete?'#16834a':'#9a7025')+'">'+done+' از '+rows.length+' واحد تأیید کرده‌اند</span></div>'+
 (a.description?'<p style="white-space:pre-wrap">'+esc(a.description)+'</p>':'')+'<small>'+new Date(a.created_at).toLocaleString("fa-IR-u-ca-persian")+'</small><div style="display:grid;gap:9px;margin-top:12px">'+rows.map(t=>{
  const d=noticeDepartments.find(x=>x.id===t.department_id);return '<div style="padding:10px;border-radius:12px;background:'+(t.is_completed?'#effaf2':'#f7f9f7')+';border:1px solid '+(t.is_completed?'#c5e8cf':'#e6ede8')+'"><div style="display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap"><b>'+esc(d?.name_fa||"واحد حذف‌شده")+'</b><span style="font-size:11px;font-weight:800;color:'+(t.is_completed?'#16834a':'#9a7025')+'">'+(t.is_completed?'✓ تأیید کرده':'در انتظار تأیید')+'</span></div>'+
  (t.response_text?'<p style="margin:7px 0;white-space:pre-wrap">'+esc(t.response_text)+'</p>':'<small>هنوز پاسخی ثبت نشده است.</small>')+(t.completed_at?'<small>زمان تأیید: '+new Date(t.completed_at).toLocaleString("fa-IR-u-ca-persian")+'</small>':'')+'</div>';
 }).join("")+'</div>'+(complete?'<div style="margin-top:13px;padding:12px;border-radius:12px;background:#e8f7ed;color:#147a3e;font-weight:900;text-align:center">'+esc(a.subject)+' تکمیل شده است ✓</div>':'')+'</article>';
}).join(""):'<div class="empty">هنوز اعلانی ثبت نشده است.</div>')+'</section>';
const mode=$("managementAnnouncementTargetMode"),wrap=$("managementAnnouncementDepartments");mode.onchange=()=>{const show=mode.value==="selected";wrap.hidden=!show;wrap.style.display=show?"grid":"none"};mode.onchange();
$("managementAnnouncementForm").onsubmit=async e=>{
 e.preventDefault();const form=e.currentTarget,fd=new FormData(form),subject=String(fd.get("subject")||"").trim(),description=String(fd.get("description")||"").trim(),targetMode=String(fd.get("target_mode")||"all");
 if(!subject){toast("نوشتن موضوع اعلان اجباری است");$("managementAnnouncementSubject").focus();return}
 const selected=targetMode==="all"?noticeDepartments.map(d=>d.id):fd.getAll("target_department").map(String),departmentIds=[...new Set(selected)].filter(id=>noticeDepartments.some(d=>d.id===id));
 if(!departmentIds.length){toast("حداقل یک واحد را انتخاب کن");return}
 if(!confirm("اعلان «"+subject+"» برای "+departmentIds.length+" واحد ثبت شود؟"))return;
 const button=$("createManagementAnnouncement");button.disabled=true;button.textContent="در حال ثبت…";let createdId=null;
 try{
  const created=await db.from("management_announcements").insert({subject,description:description||null,created_by:S.user.id,is_active:true}).select("id").single();
  if(created.error)throw created.error;createdId=created.data.id;
  const assigned=await db.from("management_announcement_targets").insert(departmentIds.map(department_id=>({announcement_id:createdId,department_id})));
  if(assigned.error)throw assigned.error;toast("اعلان برای واحدهای انتخاب‌شده ثبت شد");await renderAdmin("notices");
 }catch(error){if(createdId)await db.from("management_announcements").delete().eq("id",createdId);console.error(error);toast("ثبت اعلان انجام نشد: "+(error.message||"خطای نامشخص"));button.disabled=false;button.textContent="ثبت اعلان"}
};
}
if(v==="sessions"){
const [r,u]=await Promise.all([
 db.from("app_sessions").select("user_id,signed_in_at,signed_out_at,last_seen_at,user_agent,profiles(display_name)").order("signed_in_at",{ascending:false}).limit(150),
 db.from("profiles").select("id,display_name,role,is_active,session_revoked_at").order("display_name")
]);
if(r.error||u.error)throw(r.error||u.error);
const members=u.data.filter(x=>x.id!==S.user.id);
$("adminView").innerHTML=
'<div class="panel" style="margin-bottom:18px;border:2px solid #d8b96f">'+
'<h3 class="admin-section-title">خروج اجباری اعضا از حساب کاربری</h3>'+
'<p class="muted">برای پایان دادن به نشست یک عضو، دکمه مقابل نام او را بزنید. حساب کاربر حذف یا غیرفعال نمی‌شود.</p>'+
(members.length?
'<div class="table-wrap"><table><thead><tr><th>نام عضو</th><th>نقش</th><th>وضعیت حساب</th><th>عملیات</th></tr></thead><tbody>'+
members.map(x=>'<tr><td>'+esc(x.display_name||"عضو بدون نام")+'</td><td>'+esc(x.role||"عضو")+'</td><td>'+(x.is_active?"فعال":"غیرفعال")+'</td><td><button type="button" class="danger" data-force-logout="'+x.id+'" '+(!x.is_active?"disabled":"")+'>خروج اجباری</button></td></tr>').join("")+
'</tbody></table></div>':
'<div class="empty">عضو دیگری برای مدیریت نشست پیدا نشد.</div>')+
'</div>'+
'<div class="panel"><h3 class="admin-section-title">گزارش ورود و خروج</h3><p class="muted">نشست بدون زمان خروج ممکن است همچنان فعال باشد یا مرورگر غیرعادی بسته شده باشد.</p><div class="table-wrap"><table><thead><tr><th>کاربر</th><th>ورود</th><th>خروج</th><th>دستگاه</th></tr></thead><tbody>'+
r.data.map(x=>'<tr><td>'+esc(x.profiles?.display_name||"کاربر")+'</td><td>'+new Date(x.signed_in_at).toLocaleString("fa-IR-u-ca-persian")+'</td><td>'+(x.signed_out_at?new Date(x.signed_out_at).toLocaleString("fa-IR-u-ca-persian"):(x.last_seen_at&&Date.now()-new Date(x.last_seen_at).getTime()<180000?"فعال · آخرین فعالیت "+new Date(x.last_seen_at).toLocaleString("fa-IR-u-ca-persian"):"بدون ثبت خروج · آخرین فعالیت "+new Date(x.last_seen_at||x.signed_in_at).toLocaleString("fa-IR-u-ca-persian")) )+'</td><td>'+esc((x.user_agent||"").slice(0,70))+'</td></tr>').join("")+
'</tbody></table></div></div>';
$("adminView").querySelectorAll("[data-force-logout]").forEach(b=>b.onclick=async()=>{
 const member=members.find(x=>x.id===b.dataset.forceLogout);
 if(!member||!confirm("تمام نشست‌های فعال "+(member.display_name||"این عضو")+" پایان داده شود؟"))return;
 b.disabled=true;b.textContent="در حال انجام…";
 const z=await db.from("profiles").update({session_revoked_at:new Date().toISOString()}).eq("id",member.id);
 if(z.error){alert("خروج اجباری انجام نشد: "+z.error.message);b.disabled=false;b.textContent="خروج اجباری";return}
 const q=await db.from("app_sessions").update({signed_out_at:new Date().toISOString()}).eq("user_id",member.id).is("signed_out_at",null);
 if(q.error){alert("درخواست ثبت شد، اما بستن نشست‌ها کامل نشد: "+q.error.message);return}
 toast("درخواست خروج اجباری ثبت شد");renderAdmin("sessions");
});
}


if(v==="content"){
const [contentResult,deptResult]=await Promise.all([
 db.from("site_settings").select("value").eq("key","content").maybeSingle(),
 db.from("departments").select("id,code,name_fa,is_active").order("sort_order")
]);
if(contentResult.error||deptResult.error)throw(contentResult.error||deptResult.error);
const savedContent=contentResult.data?.value||{};
const selectors=[
 ["#welcome .welcome-kicker","نام مجموعه"],["#welcome h1","عنوان خوش‌آمدگویی"],["#welcome .welcome-subtitle","متن همراه خوش‌آمدگویی"],["#enterPanel span","متن دکمه ورود"],["#welcome .welcome-footnote","متن پایین صفحه خوش‌آمدگویی"],["#login .eyebrow","عنوان کوچک صفحه ورود"],["#login h1","عنوان صفحه ورود"],["#login .login-card>.muted","توضیح صفحه ورود"],['#loginForm label[for="email"]',"عنوان ایمیل"],['#loginForm label[for="password"]',"عنوان رمز عبور"],["#loginForm .login-submit span","متن دکمه ورود"],["#login .login-privacy","متن حریم خصوصی"]
];
const deptMeta={advertising:"تبلیغات",logistics:"تدارکات",supplies:"تدارکات",media:"رسانه",audio:"صوت",electrical:"برق",electricity:"برق",miyandari:"میانداری",physical_education:"تربیت بدنی"};
$("adminView").innerHTML='<section class="panel"><h3 class="admin-section-title">مرکز ویرایش متن‌ها و پنل‌ها</h3><p class="muted">یکی از بخش‌ها را انتخاب کن تا فقط تنظیمات همان بخش نمایش داده شود.</p><div class="grid">'+
'<button type="button" class="item" data-editor-panel="home"><h3>پنل اصلی</h3><p>ویرایش ریزبه‌ریز عنوان‌ها، آمارها، اعلان‌ها و نوشته‌های پیشخوان اعضا</p></button><button type="button" class="item" data-editor-panel="welcome"><h3>پنل خوش‌آمدگویی</h3><p>ویرایش متن‌های صفحه خوش‌آمدگویی و ورود</p></button>'+
(deptResult.data||[]).filter(d=>!["management","admin","super_admin"].includes(String(d.code||"").toLowerCase())).map(d=>'<button type="button" class="item" data-editor-panel="'+esc(d.code)+'"><h3>پنل '+esc(deptMeta[d.code]||d.name_fa)+'</h3><p>ویرایش تمام متن‌ها، مدیریت دسته‌بندی‌ها، افزودن و ویرایش یا حذف موارد این واحد</p></button>').join("")+
'</div></section>';
$("adminView").querySelectorAll("[data-editor-panel]").forEach(b=>b.onclick=()=>renderAdminContent(b.dataset.editorPanel));
}
if(v==="departments"){
const [r,p,m]=await Promise.all([
db.from("departments").select("id,name_fa,code,is_active").order("sort_order"),
db.from("profiles").select("id,display_name,role,is_active").order("display_name"),
db.from("user_departments").select("user_id,department_id,is_primary")
]);if(r.error||p.error||m.error)throw(r.error||p.error||m.error);
const users=p.data||[],members=m.data||[];
$("adminView").innerHTML='<div class="panel"><h3 class="admin-section-title">مدیریت هشت بخش هیئت و اعضای آن‌ها</h3><p class="muted">نام و وضعیت هر بخش و دسترسی اعضای آن را مدیریت کن. تغییر عضویت پس از ذخیره برای ورودهای بعدی اعمال می‌شود.</p><div class="grid">'+r.data.map(x=>'<form class="item dept-edit" data-dept="'+x.id+'"><h4>'+esc(x.name_fa)+'</h4><small>'+esc(x.code)+'</small><div class="field"><label>نام نمایشی بخش</label><input name="name_fa" value="'+esc(x.name_fa)+'" required></div><label class="inline-check"><input type="checkbox" name="active" '+(x.is_active?"checked":"")+'> بخش فعال باشد</label><div class="member-picks"><b>اعضای این بخش</b>'+users.map(u=>'<label class="member-pick"><input type="checkbox" name="members" value="'+u.id+'" '+(members.some(z=>z.user_id===u.id&&z.department_id===x.id)?"checked":"")+' '+(!u.is_active?"disabled":"")+'><span>'+esc(u.display_name||"عضو بدون نام")+'</span><small>'+esc(u.role)+'</small></label>').join("")+'</div><button class="btn" style="margin-top:12px">ذخیره بخش و اعضا</button></form>').join("")+'</div></div>'+
 '<div class="panel" style="margin-top:20px"><h3 class="admin-section-title">مدیریت حساب‌های کاربران</h3><p class="muted">از این بخش می‌توانی کاربر تازه دعوت کنی، نقش و واحدش را تعیین کنی و حساب‌های موجود را مدیریت کنی.</p>'+'<form id="inviteUserForm" class="form-grid" style="margin:14px 0 22px"><div class="field"><label>نام و نام خانوادگی</label><input name="display_name" required maxlength="100"></div><div class="field"><label>ایمیل کاربر</label><input name="email" type="email" required></div><div class="field"><label>شماره تماس</label><input name="phone" inputmode="tel" maxlength="30"></div><div class="field"><label>نقش</label><select name="role"><option value="member">عضو</option><option value="department_manager">مسئول واحد</option></select></div><div class="field"><label>واحد اولیه</label><select name="department_id" required><option value="">انتخاب واحد</option>'+r.data.filter(x=>x.is_active).map(x=>'<option value="'+x.id+'">'+esc(x.name_fa)+'</option>').join("")+'</select></div><div class="actions"><button class="btn gold">ارسال دعوت‌نامه و ساخت حساب</button></div></form><div class="grid">'+users.map(u=>'<form class="item user-edit" data-user-id="'+u.id+'"><h4>'+esc(u.display_name||"عضو بدون نام")+'</h4><small>'+esc(u.id.slice(0,8))+'…</small><div class="field"><label>نقش کاربر</label><select name="role" '+(u.role==="super_admin"||u.id===S.user.id?"disabled":"")+'><option value="member" '+(u.role==="member"?"selected":"")+'>عضو</option><option value="department_manager" '+(u.role==="department_manager"?"selected":"")+'>مسئول واحد</option></select></div><label class="inline-check"><input type="checkbox" name="active" '+(u.is_active?"checked":"")+' '+(u.id===S.user.id||u.role==="super_admin"?"disabled":"")+'> حساب فعال باشد</label>'+(u.id===S.user.id?'<small class="muted">حساب مدیر جاری از این بخش قابل تغییر نیست.</small>':u.role==="super_admin"?'<small class="muted">حساب مدیر کل از این بخش قابل تغییر نیست.</small>':'<button class="btn" style="margin-top:12px">ذخیره تغییرات کاربر</button>')+'</form>').join("")+'</div></div>';
$("inviteUserForm").onsubmit=async e=>{e.preventDefault();const fd=new FormData(e.target),button=e.submitter;button.disabled=true;button.textContent="در حال ارسال دعوت‌نامه…";try{const result=await db.functions.invoke("admin-invite-user",{body:{display_name:String(fd.get("display_name")).trim(),email:String(fd.get("email")).trim(),phone:String(fd.get("phone")||"").trim(),role:String(fd.get("role")),department_id:String(fd.get("department_id"))}});if(result.error)throw result.error;if(result.data?.error)throw new Error(result.data.error);toast("دعوت‌نامه ارسال شد");renderAdmin("departments")}catch(err){alert("ساخت حساب انجام نشد: "+(err.message||err));button.disabled=false;button.textContent="ارسال دعوت‌نامه و ساخت حساب"}};
$("adminView").querySelectorAll(".user-edit").forEach(form=>form.onsubmit=async e=>{e.preventDefault();const uid=form.dataset.userId;if(uid===S.user.id)return;const fd=new FormData(form),active=fd.get("active")==="on",role=String(fd.get("role")||"member");if(!["member","department_manager"].includes(role)){toast("نقش انتخاب‌شده مجاز نیست");return}const button=form.querySelector("button");button.disabled=true;button.textContent="در حال ذخیره…";const z=await db.from("profiles").update({role,is_active:active,session_revoked_at:active?null:new Date().toISOString(),updated_at:new Date().toISOString()}).eq("id",uid);if(z.error){alert("ذخیره کاربر انجام نشد: "+z.error.message);button.disabled=false;button.textContent="ذخیره تغییرات کاربر";return}toast("اطلاعات کاربر ذخیره شد");renderAdmin("departments")});
$("adminView").querySelectorAll(".dept-edit").forEach(form=>form.onsubmit=async e=>{e.preventDefault();const fd=new FormData(form),id=form.dataset.dept;const active=fd.get("active")==="on";const chosen=[...fd.getAll("members"),...users.filter(u=>!u.is_active&&members.some(z=>z.user_id===u.id&&z.department_id===id)).map(u=>u.id)];const z=await db.from("departments").update({name_fa:String(fd.get("name_fa")).trim(),is_active:active}).eq("id",id);if(z.error)throw z.error;const current=members.filter(x=>x.department_id===id);const remove=current.filter(x=>!chosen.includes(x.user_id)).map(x=>x.user_id);const add=chosen.filter(uid=>!current.some(x=>x.user_id===uid));if(remove.length){const q=await db.from("user_departments").delete().eq("department_id",id).in("user_id",remove);if(q.error)throw q.error}if(add.length){const q=await db.from("user_departments").insert(add.map(user_id=>({user_id,department_id:id,is_primary:false})));if(q.error)throw q.error}toast("اطلاعات بخش و اعضا ذخیره شد");renderAdmin("departments")});
}
if(v==="appearance"){
const r=await db.from("site_settings").select("value").eq("key","appearance").maybeSingle();if(r.error)throw r.error;const t=r.data?.value||{};
const palettes={
 emerald:{name:"زمردی و طلایی",desc:"هویت اصیل مهدیار؛ سبز عمیق و طلای گرم",primary:"#0a5547",gold:"#d7b66b",pageBg:"#e5efe9",surface:"#f4faf6",textMain:"#173d32",textMuted:"#71877b",textAccent:"#9a742f"},
 obsidian:{name:"محرم؛ مشکی و طلایی",desc:"مشکی عمیق، طلای مات و پنل‌های زغالی",primary:"#211d20",gold:"#d6b66c",pageBg:"#17171a",surface:"#28272c",textMain:"#f3eee4",textMuted:"#b7adb0",textAccent:"#e1c47d"},
 turquoise:{name:"فیروزه‌ای و کهربایی",desc:"فیروزه‌ای اصیل با درخشش طلایی",primary:"#087d83",gold:"#e0bd72",pageBg:"#dcefed",surface:"#f2fbf9",textMain:"#16494b",textMuted:"#668b89",textAccent:"#a17b39"},
 night:{name:"آسمان نیمه‌شب",desc:"سرمه‌ای عمیق، آبی لاجوردی و طلایی",primary:"#183b63",gold:"#d8b96f",pageBg:"#101f35",surface:"#1b2c45",textMain:"#edf2fa",textMuted:"#b0bfd1",textAccent:"#e2c77f"},
 amethyst:{name:"یاقوت ارغوانی",desc:"بنفش فاخر با جزئیات شامپاینی",primary:"#51366f",gold:"#d9bd8b",pageBg:"#241d31",surface:"#352a43",textMain:"#f4eef8",textMuted:"#c2b5cb",textAccent:"#e5cda0"},
 jade:{name:"یشمی و برنز",desc:"سبز یشمی، برنز و کرم گرم",primary:"#285b4a",gold:"#c99a61",pageBg:"#e9e4d8",surface:"#f7f3e9",textMain:"#263c32",textMuted:"#7d8174",textAccent:"#956b3c"},
 silver:{name:"نقره‌ای و گرافیتی",desc:"نقره‌ای سرد با پس‌زمینه گرافیتی",primary:"#667783",gold:"#c4d0d5",pageBg:"#222a30",surface:"#303a42",textMain:"#eff3f5",textMuted:"#b7c1c6",textAccent:"#d4e0e5"},
 minimal:{name:"سپیده‌دم مینیمال",desc:"صدفی روشن، سبز ملایم و طلایی مات",primary:"#54766a",gold:"#c5ad78",pageBg:"#edf2ec",surface:"#fbfcf8",textMain:"#344b42",textMuted:"#84918b",textAccent:"#667e72"},
 ramadan:{name:"رمضان؛ سبز زمردی",desc:"سبز شبانه، طلایی گرم و نوشته‌های روشن",primary:"#075344",gold:"#e2c47d",pageBg:"#092c27",surface:"#124139",textMain:"#f3f6ed",textMuted:"#c0d0c7",textAccent:"#f0d99d"},
 fatemiyeh:{name:"فاطمیه؛ سرمه‌ای و نقره‌ای",desc:"سرمه‌ای وقارآمیز با نقره‌ای روشن",primary:"#1b2b49",gold:"#c7cbd4",pageBg:"#111a2b",surface:"#202d42",textMain:"#f1f3f7",textMuted:"#b7c1d0",textAccent:"#e1e6ef"},
 eid:{name:"عید و اعیاد؛ سفید و سبز",desc:"زمینه روشن، سبز زنده و طلایی لطیف",primary:"#16745d",gold:"#c6a45e",pageBg:"#f2f7f1",surface:"#ffffff",textMain:"#183e32",textMuted:"#71877b",textAccent:"#9b762e"}
};
const chosen=palettes[t.preset]||palettes.emerald;
$("adminView").innerHTML='<div class="panel appearance-intro"><h3 class="admin-section-title">شخصی‌سازی ظاهر سامانه</h3><p class="muted">اول یک قالب آماده انتخاب کن؛ بعد می‌توانی رنگ‌ها را به سلیقه خودت تغییر بدهی. پیش‌نمایش پایین صفحه، نتیجه انتخاب‌ها را نشان می‌دهد.</p></div><form id="themeForm" class="appearance-form"><section class="panel"><div class="appearance-section-title"><h3>۱. انتخاب قالب آماده</h3><small>برای شروع یکی از طرح‌ها را انتخاب کن</small></div><div class="theme-options">'+Object.entries(palettes).map(([key,p])=>'<label class="theme-choice '+((t.preset||"emerald")===key?"selected":"")+'"><input type="radio" name="preset" value="'+key+'" '+((t.preset||"emerald")===key?"checked":"")+'><span class="theme-swatch"><i style="background:'+p.primary+'"></i><i style="background:'+p.gold+'"></i><i style="background:'+p.pageBg+'"></i></span><b>'+p.name+'</b><small>'+p.desc+'</small></label>').join("")+'</div></section><section class="panel"><div class="appearance-section-title"><h3>۲. تنظیم رنگ‌ها</h3><small>در صورت نیاز رنگ‌های قالب را تغییر بده</small></div><div class="appearance-colors"><label class="color-choice"><span>رنگ اصلی پنل</span><input type="color" name="primary" value="'+esc(t.primary||chosen.primary)+'"></label><label class="color-choice"><span>رنگ طلایی یا مکمل</span><input type="color" name="gold" value="'+esc(t.gold||chosen.gold)+'"></label><label class="color-choice"><span>پس‌زمینه کل برنامه</span><input type="color" name="pageBg" value='+esc(t.pageBg||chosen.pageBg)+'></label><label class="color-choice"><span>سطح پنل‌ها و کارت‌ها</span><input type="color" name="surface" value='+esc(t.surface||chosen.surface)+'></label><label class="color-choice"><span>رنگ متن اصلی</span><input type="color" name="textMain" value="'+esc(t.textMain||chosen.textMain)+'"></label><label class="color-choice"><span>رنگ متن توضیحات</span><input type="color" name="textMuted" value="'+esc(t.textMuted||chosen.textMuted)+'"></label><label class="color-choice"><span>رنگ متن تأکیدی</span><input type="color" name="textAccent" value="'+esc(t.textAccent||chosen.textAccent)+'"></label></div></section><section class="panel"><div class="appearance-section-title"><h3>۳. تصویر کاور خوشامدگویی</h3><small>تصویر پس‌زمینه صفحه اول سامانه</small></div><div class="cover-editor"><div id="coverPreview" class="cover-preview"><div><b>گروه جهادی مهدیار</b><span>همراهی، خدمت و همدلی</span></div></div><div class="cover-controls"><label class="btn gold cover-upload-label" for="coverUpload">انتخاب تصویر کاور</label><input id="coverUpload" type="file" accept="image/*" hidden><small class="muted">تصویر کاور فقط صفحه خوشامدگویی را تغییر می‌دهد؛ قالب رنگی پس‌زمینه و پنل‌های کل برنامه را تغییر می‌دهد.</small><label class="inline-check"><input type="checkbox" name="removeCover"> حذف کاور و بازگشت به پس‌زمینه پیش‌فرض</label><small id="coverFileName" class="muted">کاور فعلی: '+(t.coverUrl?"تصویر ذخیره‌شده":"بدون تصویر سفارشی")+'</small></div></div></section><section class="panel"><div class="appearance-section-title"><h3>۴. جلوه‌های نمایشی</h3><small>حرکت و عمق کارت‌ها</small></div><div class="appearance-effects"><label>سرعت انیمیشن<select name="speed"><option value="normal">متعادل</option><option value="slow">آرام</option><option value="fast">سریع</option></select></label><label class="inline-check"><input type="checkbox" name="motion" '+(t.motion===false?"":"checked")+'> انیمیشن‌ها فعال باشند</label><label class="inline-check"><input type="checkbox" name="depth" '+(t.depth===false?"":"checked")+'> افکت عمق و برجستگی کارت‌ها فعال باشد</label></div></section><section class="panel"><div class="appearance-section-title"><h3>پیش‌نمایش نهایی</h3><small>نمونه‌ای از ظاهر انتخاب‌شده</small></div><div id="themePreview" class="admin-color-preview"><strong>گروه جهادی مهدیار</strong><p>نمونه نمایش متن اصلی در قالب انتخاب‌شده</p><small>نمونه متن توضیحات سامانه</small><button type="button">نمونه دکمه</button></div></section><div class="text-editor-save"><button class="btn">ذخیره و اعمال ظاهر در همه دستگاه‌ها</button></div></form>';
const form=$("themeForm"),preview=$("themePreview"),coverPreview=$("coverPreview");
form.elements.speed.value=t.speed||"normal";
const refreshPreview=()=>{
 const primary=form.elements.primary.value,gold=form.elements.gold.value,pageBg=form.elements.pageBg.value,surface=form.elements.surface.value;
 preview.style.background="linear-gradient(135deg,"+primary+",#082d28)";preview.style.setProperty("--preview-bg",pageBg);preview.style.setProperty("--preview-surface",surface);
 preview.style.setProperty("--preview-gold",gold);preview.style.setProperty("--preview-text",form.elements.textMain.value);
 preview.style.setProperty("--preview-muted",form.elements.textMuted.value);preview.querySelector("strong").style.color=form.elements.textAccent.value;
};
const setCoverPreview=url=>{const bg=url?'linear-gradient(90deg,rgba(3,28,24,.76),rgba(3,28,24,.28)),url("'+url+'")':'linear-gradient(135deg,'+(form.elements.primary.value||"#0a5547")+',#082d28)';coverPreview.style.backgroundImage=bg;preview.style.backgroundImage=url?bg:"none";};
setCoverPreview(t.coverUrl||"");refreshPreview();
form.querySelectorAll('input[type="color"]').forEach(x=>x.addEventListener("input",refreshPreview));
form.querySelectorAll('input[name="preset"]').forEach(x=>x.addEventListener("change",()=>{
 const p=palettes[x.value];form.elements.primary.value=p.primary;form.elements.gold.value=p.gold;form.elements.pageBg.value=p.pageBg;form.elements.surface.value=p.surface;form.elements.textMain.value=p.textMain;form.elements.textMuted.value=p.textMuted;form.elements.textAccent.value=p.textAccent;
 form.querySelectorAll(".theme-choice").forEach(card=>card.classList.toggle("selected",card.querySelector("input").checked));refreshPreview();
}));
$("coverUpload").onchange=()=>{const file=$("coverUpload").files[0];if(!file)return;if(!file.type.startsWith("image/")){toast("فقط فایل تصویری انتخاب کن");$("coverUpload").value="";return}const url=URL.createObjectURL(file);setCoverPreview(url);$("coverFileName").textContent="تصویر جدید: "+file.name+" · برای ثبت نهایی دکمه ذخیره را بزن";};
form.onsubmit=async e=>{
 e.preventDefault();const f=new FormData(form),preset=f.get("preset")||"emerald";let coverUrl=t.coverUrl||null;
 try{
  const file=$("coverUpload").files[0];
  if(f.get("removeCover")==="on")coverUrl=null;
  else if(file){
   const ext=(file.name.split(".").pop()||"jpg").replace(/[^a-zA-Z0-9]/g,"").toLowerCase()||"jpg";
   const path="global/"+crypto.randomUUID()+"."+ext;
   const uploaded=await db.storage.from("site-covers").upload(path,file,{contentType:file.type,upsert:false});
   if(uploaded.error)throw uploaded.error;
   coverUrl=db.storage.from("site-covers").getPublicUrl(path).data.publicUrl;
  }
  const value={preset,primary:f.get("primary"),gold:f.get("gold"),pageBg:f.get("pageBg"),surface:f.get("surface"),textMain:f.get("textMain"),textMuted:f.get("textMuted"),textAccent:f.get("textAccent"),motion:f.get("motion")==="on",depth:f.get("depth")==="on",speed:f.get("speed"),coverUrl};
  const z=await db.from("site_settings").upsert({key:"appearance",value,updated_by:S.user.id},{onConflict:"key"}).select("key,value").single();
  if(z.error)throw z.error;
  if(z.data?.key!=="appearance"||!z.data?.value)throw Error("ذخیره تنظیمات در سرور تأیید نشد");
  const saved=z.data.value;
  const keys=Object.keys(value);const mismatch=keys.find(key=>saved[key]!==value[key]);if(mismatch)throw Error("تأیید ذخیره برای گزینه «"+mismatch+"» ناموفق بود");
  await loadSiteSettings();
  toast("تنظیمات ظاهر در سرور ذخیره و تأیید شد؛ دستگاه‌های دیگر نیز همگام می‌شوند");
  renderAdmin("appearance");
 }catch(err){console.error(err);alert("ذخیره ظاهر انجام نشد: "+err.message)}
};
}
if(v==="letters"){
const r=await db.from("letters").select("id,department_id,subject,recipient,content,created_at").order("created_at",{ascending:false}).limit(100);if(r.error)throw r.error;
const d=await db.from("departments").select("id,name_fa").eq("is_active",true).order("sort_order");if(d.error)throw d.error;
$("adminView").innerHTML='<div class="panel"><h3 class="admin-section-title">ارسال نامه به واحدها</h3><form id="adminLetterForm" class="form-grid"><div class="field full"><label>فرستنده نامه (مدیریت سامانه)</label><input value="'+esc(S.profile?.display_name||"مدیریت سامانه")+'" readonly></div><div class="field"><label>موضوع نامه (عنوان پیام)</label><input name="subject" placeholder="موضوع نامه را بنویسید" required></div><div class="field"><label>گیرنده نامه (واحد مقصد)</label><select name="target"><option value="all">تمام واحدها</option>'+d.data.map(x=>'<option value="'+x.id+'">'+esc(x.name_fa)+'</option>').join("")+'</select></div><div class="field full"><label>متن اصلی نامه (محتوای ارسالی به واحد انتخاب‌شده)</label><textarea name="content" placeholder="متن کامل نامه را اینجا بنویسید..." required></textarea></div><div class="actions"><button class="btn">ارسال نامه</button></div></form></div><h3 class="admin-section-title" style="margin-top:22px">سوابق نامه‌ها</h3><div class="grid">'+r.data.map(x=>'<article class="item"><h4>'+esc(x.subject)+'</h4><p>گیرنده: '+esc(x.recipient||"")+'</p><p>'+esc((x.content||"").slice(0,160))+'</p><small>تاریخ ثبت: '+new Date(x.created_at).toLocaleDateString("fa-IR-u-ca-persian")+'</small><button type="button" class="btn gold" data-admin-print-letter="'+x.id+'">چاپ نامه</button><button type="button" class="btn gold" data-admin-save-letter="'+x.id+'">ذخیره در گوشی</button><button type="button" class="btn gold" data-admin-share-letter="'+x.id+'">انتقال به چت</button></article>').join("")+'</div>';
$("adminLetterForm").onsubmit=async e=>{e.preventDefault();const fd=new FormData(e.target),targets=fd.get("target")==="all"?d.data:d.data.filter(x=>x.id===fd.get("target"));const payload=targets.map(x=>({department_id:x.id,subject:fd.get("subject"),recipient:x.name_fa,content:fd.get("content"),created_by:S.user.id}));const z=await db.from("letters").insert(payload);if(z.error)throw z.error;toast("نامه ارسال شد");renderAdmin("letters")};
$("adminView").querySelectorAll("[data-admin-print-letter]").forEach(b=>b.onclick=()=>{const x=r.data.find(x=>x.id===b.dataset.adminPrintLetter);if(x)exportOfficialDocument(x,"letter","print")});
$("adminView").querySelectorAll("[data-admin-save-letter]").forEach(b=>b.onclick=()=>{const x=r.data.find(x=>x.id===b.dataset.adminSaveLetter);if(x)exportOfficialDocument(x,"letter","save")});
$("adminView").querySelectorAll("[data-admin-share-letter]").forEach(b=>b.onclick=async()=>{const record=r.data.find(x=>x.id===b.dataset.adminShareLetter);if(!record)return;await sendDocumentToChat(record,"letter");renderAdmin("letters")});
}
if(v==="chat"){
if(S.chatChannel&&S.chatChannelMode!=="admin"){db.removeChannel(S.chatChannel);S.chatChannel=null}
if(!S.chatChannel){S.chatChannelMode="admin";S.chatChannel=db.channel("mahdyar-chat-admin").on("postgres_changes",{event:"INSERT",schema:"public",table:"chat_messages"},payload=>{if(S.adminView==="chat"&&payload.new?.sender_id!==S.user?.id){if(S.chatRefreshTimer)clearTimeout(S.chatRefreshTimer);S.chatRefreshTimer=setTimeout(()=>{if(S.adminView==="chat")renderAdmin("chat")},350)}}).subscribe();}
const r=await db.from("chat_messages").select("id,sender_display_name,sender_department_name,body,message_type,attachment_path,attachment_name,attachment_mime,created_at,deleted_at").order("created_at",{ascending:false}).limit(150);if(r.error)throw r.error;
const adminUrls=await getSignedUrlMap(r.data.map(x=>x.attachment_path));
const adminRows=r.data.reverse().map(x=>({...x,attachment_url:adminUrls.get(x.attachment_path)||""}));
$("adminView").innerHTML='<div class="panel"><h3 class="admin-section-title">گفت‌وگوی مدیریت</h3><p class="muted">مدیر هم مانند اعضا می‌تواند پیام متنی، عکس و فیلم ارسال کند. امکان نظارت و حذف پیام‌های نامناسب نیز حفظ شده است.</p><div class="chat-list">'+(adminRows.map(x=>'<div class="bubble"><b>'+esc(x.sender_display_name)+' · '+esc(x.sender_department_name||"عمومی")+'</b>'+(x.body?'<p>'+esc(x.body)+'</p>':"")+(x.attachment_url?(String(x.attachment_mime||"").startsWith("video/")?'<video class="chat-media" controls playsinline src="'+esc(x.attachment_url)+'"></video>':String(x.attachment_mime||"").startsWith("image/")?'<a href="'+esc(x.attachment_url)+'" target="_blank" rel="noopener"><img class="chat-media" loading="lazy" decoding="async" src="'+esc(x.attachment_url)+'" alt="'+esc(x.attachment_name||"پیوست")+'"></a>':'<a class="chat-file-link" href="'+esc(x.attachment_url)+'" target="_blank" rel="noopener" download="'+esc(x.attachment_name||"پیوست")+'">📎 '+esc(x.attachment_name||"دریافت فایل")+'</a>'):"")+(x.attachment_name?'<small class="chat-attachment-name">'+esc(x.attachment_name)+'</small>':"")+'<small>'+new Date(x.created_at).toLocaleString("fa-IR-u-ca-persian")+'</small>'+(x.deleted_at?'<small>حذف‌شده</small>':'<button class="danger" data-del="'+x.id+'">حذف برای همه</button>')+'</div>').join("")||'<div class="empty">هنوز پیامی ثبت نشده است.</div>')+'</div><form id="adminChatForm" class="chat-form"><div class="chat-compose"><input name="body" maxlength="3000" placeholder="پیام خود را به اعضا بنویسید…"><label class="chat-attach" for="adminChatAttachment">＋ عکس یا فیلم</label><input id="adminChatAttachment" type="file" accept="image/*,video/*,application/pdf,.doc,.docx,.txt" hidden><span id="adminChatFileName" class="muted"></span></div><button class="btn">ارسال پیام مدیریت</button></form></div>';
$("adminChatAttachment").onchange=()=>{$("adminChatFileName").textContent=$("adminChatAttachment").files[0]?.name||""};
$("adminChatForm").onsubmit=async e=>{
 e.preventDefault();const f=new FormData(e.target),body=String(f.get("body")||"").trim(),file=$("adminChatAttachment").files[0];
 if(!body&&!file){toast("متن یا عکس/فیلمی انتخاب کن");return}
 if(file&&file.size>50*1024*1024){toast("حجم فایل باید کمتر از ۵۰ مگابایت باشد");return}
 let attachment_path=null,attachment_name=null,attachment_mime=null,attachment_size=null,message_type="text";
 if(file){
  const ext=(file.name.split(".").pop()||"bin").replace(/[^a-zA-Z0-9]/g,"").toLowerCase()||"bin";
  attachment_path=S.user.id+"/management/"+crypto.randomUUID()+"."+ext;
  const up=await db.storage.from("chat-attachments").upload(attachment_path,file,{contentType:file.type||"application/octet-stream",upsert:false});
  if(up.error)throw up.error;
  attachment_name=file.name;attachment_mime=file.type;attachment_size=file.size;message_type=file.type.startsWith("video/")?"video":file.type.startsWith("image/")?"image":"file";
 }
 const sent=await db.from("chat_messages").insert({department_id:null,sender_id:S.user.id,sender_display_name:S.profile.display_name||S.user.email,sender_department_name:"مدیریت کل",message_type,body:body||null,attachment_path,attachment_name,attachment_mime,attachment_size});
 if(sent.error){if(attachment_path)await db.storage.from("chat-attachments").remove([attachment_path]);throw sent.error}
 toast("پیام مدیریت ارسال شد");renderAdmin("chat");
};
$("adminView").querySelectorAll("[data-del]").forEach(b=>b.onclick=async()=>{if(!confirm("پیام برای همه حذف شود؟"))return;const z=await db.from("chat_messages").update({deleted_at:new Date().toISOString()}).eq("id",b.dataset.del);if(z.error)throw z.error;toast("پیام حذف شد");renderAdmin("chat")});
}

}catch(e){console.error(e);$("adminView").innerHTML='<div class="empty">خطا: '+esc(e.message)+'</div>'}
applySelectorTexts();
}
/* Android/browser Back: keep the app shell alive and navigate softly to its home view. */
const mahdyarHistoryUrl=location.pathname+location.search+"#mahdyar";
history.replaceState({mahdyar:true,home:true},"",mahdyarHistoryUrl);
history.pushState({mahdyar:true,home:true},"",mahdyarHistoryUrl);
let backBusy=false;
const softBack=(target,callback)=>{
  if(backBusy)return;backBusy=true;
  target.classList.remove("soft-back-in");void target.offsetWidth;target.classList.add("soft-back-in");
  setTimeout(()=>{callback();target.classList.remove("soft-back-in");backBusy=false},210);
};
window.addEventListener("popstate",()=>{
  const memberSidebar=$("sidebar"),adminSidebar=$("adminSidebar");
  if(memberSidebar?.classList.contains("open"))memberSidebar.classList.remove("open");
  else if(adminSidebar?.classList.contains("open"))adminSidebar.classList.remove("open");
  else if(!$("login").classList.contains("hidden")){
    softBack($("login"),()=>{$("login").classList.add("hidden");$("welcome").classList.remove("hidden","leaving")});
  }else if(!$("adminApp").classList.contains("hidden")){
    if(S.adminView!=="overview")softBack($("adminView"),()=>renderAdmin("overview"));
  }else if(!$("app").classList.contains("hidden")){
    if(S.view!=="dashboard")softBack($("view"),()=>render("dashboard"));
  }
  /* Always restore a forward history entry so Android Back stays inside the app. */
  history.pushState({mahdyar:true,home:true},"",mahdyarHistoryUrl);
});
window.addEventListener("pageshow",()=>{history.pushState({mahdyar:true,home:true},"",mahdyarHistoryUrl)});
/* Soft water-ripple feedback on every tappable control. */
const applySelectorTexts=()=>{const map=window.MAHDYAR_SELECTOR_TEXTS||{};Object.entries(map).forEach(([selector,value])=>{try{document.querySelectorAll(selector).forEach(el=>{if(el.matches("input,textarea")){if(el.placeholder!==String(value))el.placeholder=String(value)}else if(el.textContent!==String(value))el.textContent=String(value)})}catch(e){console.warn("Invalid text selector:",selector)}})};
/* Selector overrides are applied after each rendered view instead of scanning the whole document on every DOM mutation. */
document.addEventListener("pointerdown",e=>{const b=e.target.closest("button");if(!b||b.disabled)return;const r=b.getBoundingClientRect(),s=document.createElement("span");s.className="tap-ripple";s.style.left=(e.clientX-r.left)+"px";s.style.top=(e.clientY-r.top)+"px";b.appendChild(s);s.addEventListener("animationend",()=>s.remove(),{once:true})});
applyCachedSiteSettings();
loadSiteSettings().catch(console.warn);
if("serviceWorker"in navigator&&location.protocol.startsWith("http"))navigator.serviceWorker.register("./sw.js").catch(console.warn);
})();
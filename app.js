(()=>{"use strict";
const URL="https://xmcgqvjrvfqwbycaizfq.supabase.co",KEY="sb_publishable_LK5pyhUstewxqsubABxj4A_Y3NzDHIt";
const db=window.supabase.createClient(URL,KEY,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true}});
const $=id=>document.getElementById(id),S={user:null,profile:null,depts:[],dept:null,view:"dashboard",sessionId:null};
const titles={dashboard:"پیشخوان",inventory:"انبار تجهیزات",lending:"امانت‌دهی",received:"امانت‌گیری",chat:"گفت‌وگو",reports:"گزارش‌ها",letters:"نامه‌ها",management:"مدیریت سامانه"};
const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const toast=m=>{$("toast").textContent=m;$("toast").classList.add("show");setTimeout(()=>$("toast").classList.remove("show"),2500)};
$("email").value=localStorage.getItem("mahdyar.email")||"";
$("enterPanel").onclick=()=>{$("welcome").classList.add("leaving");setTimeout(()=>{$("welcome").classList.add("hidden");$("login").classList.remove("hidden");$("email").focus()},420)};
$("backWelcome").onclick=()=>{$("login").classList.add("hidden");$("welcome").classList.remove("hidden","leaving")};
$("togglePassword").onclick=()=>{const p=$("password");p.type=p.type==="password"?"text":"password"};
$("loginForm").onsubmit=async e=>{e.preventDefault();$("loginError").textContent="";const email=$("email").value.trim().toLowerCase();localStorage.setItem("mahdyar.email",email);try{const {data,error}=await db.auth.signInWithPassword({email,password:$("password").value});if(error)throw error;$("password").value="";await start(data.user)}catch(err){console.error(err);$("loginError").textContent="ورود انجام نشد؛ ایمیل و رمز عبور را بررسی کنید."}};
async function start(user){
S.user=user;
const [p,m,d]=await Promise.all([
db.from("profiles").select("id,display_name,role,is_active").eq("id",user.id).maybeSingle(),
db.from("user_departments").select("department_id,is_primary").eq("user_id",user.id),
db.from("departments").select("id,code,name_fa,sort_order").eq("is_active",true).order("sort_order")
]);
if(p.error||m.error||d.error)throw(p.error||m.error||d.error);
S.profile=p.data;if(!S.profile||!S.profile.is_active)throw Error("حساب غیرفعال است");
const admin=S.profile.role==="super_admin",ids=(m.data||[]).map(x=>x.department_id);
S.depts=admin?d.data:d.data.filter(x=>ids.includes(x.id));
if(!S.depts.length)throw Error("برای حساب شما واحدی تعریف نشده است");
S.dept=S.depts.find(x=>(m.data||[]).some(y=>y.department_id===x.id&&y.is_primary))||S.depts[0];
$("userName").textContent=S.profile.display_name||user.email;
$("userRole").textContent=admin?"مدیر کل":S.profile.role==="department_manager"?"مسئول واحد":"عضو مجموعه";
$("department").innerHTML=S.depts.map(x=>'<option value="'+x.id+'">'+esc(x.name_fa)+'</option>').join("");
$("department").value=S.dept.id;
$("adminNav").classList.add("hidden");
const sr=await db.from("app_sessions").insert({user_id:user.id,user_agent:navigator.userAgent}).select("id").single();
if(!sr.error)S.sessionId=sr.data.id;
$("welcome").classList.add("hidden");$("login").classList.add("hidden");
if(admin){$("app").classList.add("hidden");$("adminApp").classList.remove("hidden");$("adminUserName").textContent=S.profile.display_name||user.email;await renderAdmin("overview")}
else{$("adminApp").classList.add("hidden");$("app").classList.remove("hidden");await render("dashboard")}
}
$("department").onchange=()=>{S.dept=S.depts.find(x=>x.id===$("department").value);render(S.view)};
$("nav").onclick=e=>{const b=e.target.closest("[data-view]");if(b)render(b.dataset.view)};
$("menu").onclick=()=>$("sidebar").classList.toggle("open");$("refresh").onclick=()=>render(S.view);
async function signOutApp(){if(S.sessionId&&S.user)await db.from("app_sessions").update({signed_out_at:new Date().toISOString()}).eq("id",S.sessionId).eq("user_id",S.user.id);await db.auth.signOut();S.user=null;S.sessionId=null;$("app").classList.add("hidden");$("adminApp").classList.add("hidden");$("login").classList.add("hidden");$("welcome").classList.remove("hidden");$("password").value=""}
$("logout").onclick=signOutApp;$("adminLogout").onclick=signOutApp;
function head(title,button){return '<div class="section-head"><h3>'+title+'</h3>'+(button||"")+'</div>'}
async function render(view){S.view=view;$("title").textContent=titles[view]||"پیشخوان";document.querySelectorAll("#nav button").forEach(b=>b.classList.toggle("active",b.dataset.view===view));$("sidebar").classList.remove("open");$("view").innerHTML='<div class="empty">در حال دریافت اطلاعات…</div>';try{if(view==="dashboard")await dashboard();else if(view==="inventory")await inventory();else if(view==="lending"||view==="received")await loans(view);else if(view==="chat")await chat();else if(view==="reports"||view==="letters")await docs(view);else if(view==="management")await management()}catch(e){console.error(e);$("view").innerHTML='<div class="empty">خطا در دریافت اطلاعات: '+esc(e.message)+'</div>'}}
async function count(t){let q=db.from(t).select("id",{count:"exact",head:true});if(["inventory_items","lending_records","received_loans","reports"].includes(t))q=q.eq("department_id",S.dept.id);const r=await q;if(r.error)throw r.error;return r.count||0}
async function dashboard(){const n=await Promise.all(["inventory_items","lending_records","received_loans","reports"].map(count));$("view").innerHTML='<div class="hero"><h3>خوش آمدید، '+esc(S.profile.display_name||"عضو مهدیار")+' 🌿</h3><p>سامانه یکپارچه مدیریت و هماهنگی گروه جهادی مهدیار</p><small>واحد فعال: '+esc(S.dept.name_fa)+'</small></div><div class="stats">'+["اقلام انبار","سوابق امانت‌دهی","سوابق امانت‌گیری","گزارش‌ها"].map((x,i)=>'<div class="stat"><small>'+x+'</small><b>'+n[i]+'</b></div>').join("")+'</div>'+head("دسترسی سریع")+'<div class="grid">'+["inventory","lending","received","chat","reports","letters"].map(v=>'<button class="item" data-go="'+v+'">'+titles[v]+'</button>').join("")+'</div>';$("view").querySelectorAll("[data-go]").forEach(b=>b.onclick=()=>render(b.dataset.go))}
async function inventory(){const r=await db.from("inventory_items").select("id,name,item_code,quantity_total,quantity_available,condition,storage_location").eq("department_id",S.dept.id).order("created_at",{ascending:false});if(r.error)throw r.error;$("view").innerHTML=head("تجهیزات "+esc(S.dept.name_fa),'<button id="add" class="btn">+ ثبت وسیله</button>')+'<div id="formWrap" class="panel hidden"><form id="itemForm" class="form-grid"><div class="field"><label>نام وسیله</label><input name="name" required></div><div class="field"><label>کد وسیله</label><input name="item_code"></div><div class="field"><label>تعداد</label><input name="quantity_total" type="number" min="0" value="1" required></div><div class="field"><label>محل نگهداری</label><input name="storage_location"></div><div class="field full"><label>توضیحات</label><textarea name="description"></textarea></div><div class="actions"><button class="btn">ذخیره</button><button type="button" id="cancel" class="btn gold">انصراف</button></div></form></div>'+(r.data.length?'<div class="grid">'+r.data.map(x=>'<article class="item"><h4>'+esc(x.name)+'</h4><p>کد: '+esc(x.item_code||"—")+'</p><p>موجود: '+x.quantity_available+' از '+x.quantity_total+'</p><p>محل: '+esc(x.storage_location||"—")+'</p></article>').join("")+'</div>':'<div class="empty">هنوز وسیله‌ای ثبت نشده است.</div>');$("add").onclick=()=>$("formWrap").classList.toggle("hidden");$("cancel").onclick=()=>$("formWrap").classList.add("hidden");$("itemForm").onsubmit=async e=>{e.preventDefault();const f=new FormData(e.target),q=Number(f.get("quantity_total"));const x=await db.from("inventory_items").insert({department_id:S.dept.id,name:f.get("name").trim(),item_code:f.get("item_code")||null,description:f.get("description")||null,quantity_total:q,quantity_available:q,storage_location:f.get("storage_location")||null,created_by:S.user.id});if(x.error)throw x.error;toast("وسیله ثبت شد");render("inventory")}}
async function loans(view){const t=view==="lending"?"lending_records":"received_loans",r=await db.from(t).select("*").eq("department_id",S.dept.id).order("created_at",{ascending:false});if(r.error)throw r.error;const html=r.data.map(x=>view==="lending"?'<article class="item"><h4>امانت به '+esc(x.borrower_name)+'</h4><p>تعداد: '+x.quantity+' • موعد: '+new Date(x.due_at).toLocaleDateString("fa-IR")+'</p><p>شناسه وسیله: '+esc(x.item_id)+'</p></article>':'<article class="item"><h4>'+esc(x.item_name)+'</h4><p>امانت‌دهنده: '+esc(x.lender_name)+'</p><p>تعداد: '+x.quantity+' • موعد: '+new Date(x.due_at).toLocaleDateString("fa-IR")+'</p></article>').join("");$("view").innerHTML=head(titles[view])+'<div class="panel"><p>نمایش سوابق ثبت‌شده. گردش خودکار موجودی و اعلان موعد در مرحله تکمیلی پیاده‌سازی می‌شود.</p></div>'+(html?'<div class="grid">'+html+'</div>':'<div class="empty">هنوز سابقه‌ای ثبت نشده است.</div>')}
async function chat(){const r=await db.from("chat_messages").select("sender_display_name,sender_department_name,body,created_at").is("deleted_at",null).order("created_at",{ascending:true}).limit(100);if(r.error)throw r.error;$("view").innerHTML=head("گفت‌وگوی عمومی اعضا")+'<div class="panel"><div class="chat-list">'+(r.data.map(x=>'<div class="bubble"><b>'+esc(x.sender_display_name)+' · '+esc(x.sender_department_name||"مجموعه")+'</b><p>'+esc(x.body||"")+'</p><small>'+new Date(x.created_at).toLocaleString("fa-IR")+'</small></div>').join("")||'<div class="empty">هنوز پیامی نیست.</div>')+'</div><form id="chatForm" class="chat-form"><input name="body" maxlength="3000" placeholder="پیام خود را بنویسید…" required><button class="btn">ارسال</button></form></div>';$("chatForm").onsubmit=async e=>{e.preventDefault();const body=new FormData(e.target).get("body").trim();const x=await db.from("chat_messages").insert({department_id:null,sender_id:S.user.id,sender_display_name:S.profile.display_name||S.user.email,sender_department_name:S.dept.name_fa,message_type:"text",body});if(x.error)throw x.error;render("chat")}}
async function docs(view){const t=view==="letters"?"letters":"reports",r=await db.from(t).select("*").eq("department_id",S.dept.id).order("created_at",{ascending:false});if(r.error)throw r.error;const letter=view==="letters";$("view").innerHTML=head(titles[view],'<button id="addDoc" class="btn">+ ثبت مورد</button>')+'<div id="docWrap" class="panel hidden"><form id="docForm" class="form-grid"><div class="field"><label>عنوان / موضوع</label><input name="title" required></div>'+(letter?'<div class="field"><label>گیرنده</label><input name="recipient"></div>':'')+'<div class="field full"><label>متن</label><textarea name="content" required></textarea></div><div class="actions"><button class="btn">ذخیره</button></div></form></div>'+(r.data.length?'<div class="grid">'+r.data.map(x=>'<article class="item"><h4>'+esc(letter?x.subject:x.title)+'</h4><p>'+esc(letter?x.recipient||"":(x.content||"").slice(0,140))+'</p></article>').join("")+'</div>':'<div class="empty">هنوز موردی ثبت نشده است.</div>');$("addDoc").onclick=()=>$("docWrap").classList.toggle("hidden");$("docForm").onsubmit=async e=>{e.preventDefault();const f=new FormData(e.target),data=letter?{department_id:S.dept.id,subject:f.get("title"),recipient:f.get("recipient")||null,content:f.get("content"),created_by:S.user.id}:{department_id:S.dept.id,title:f.get("title"),content:f.get("content"),created_by:S.user.id};const x=await db.from(t).insert(data);if(x.error)throw x.error;toast("ثبت شد");render(view)}}
async function management(){const r=await db.from("departments").select("name_fa,code,is_active").order("sort_order");if(r.error)throw r.error;$("view").innerHTML=head("مدیریت واحدها")+'<div class="panel"><p>مدیر کل به همه واحدها دسترسی دارد. مدیریت کاربران، نقش‌ها و تنظیمات ظاهری در مرحله بعد اضافه می‌شود.</p><div class="grid">'+r.data.map(x=>'<article class="item"><h4>'+esc(x.name_fa)+'</h4><p>'+esc(x.code)+'</p><span class="pill">'+(x.is_active?"فعال":"غیرفعال")+'</span></article>').join("")+'</div></div>'}

const adminLabels={overview:"نمای کلی",sessions:"نشست‌وبرخاست‌ها",content:"مدیریت متن‌ها",departments:"مدیریت واحدها",appearance:"قالب و رنگ‌بندی",letters:"نامه‌ها",chat:"مدیریت چت"};
$("adminMenuNav").onclick=e=>{const b=e.target.closest("[data-admin-view]");if(b)renderAdmin(b.dataset.adminView)};
$("adminMenu").onclick=()=>$("adminSidebar").classList.toggle("open");
async function renderAdmin(v){
$("adminTitle").textContent=adminLabels[v]||adminLabels.overview;
document.querySelectorAll("#adminMenuNav button").forEach(b=>b.classList.toggle("active",b.dataset.adminView===v));
$("adminSidebar").classList.remove("open");$("adminView").innerHTML='<div class="empty">در حال بارگذاری…</div>';
try{
if(v==="overview"){
const [s,d,c,l]=await Promise.all([db.from("app_sessions").select("id",{count:"exact",head:true}),db.from("departments").select("id",{count:"exact",head:true}),db.from("chat_messages").select("id",{count:"exact",head:true}).is("deleted_at",null),db.from("letters").select("id",{count:"exact",head:true})]);
const n=[s.count||0,d.count||0,c.count||0,l.count||0];
$("adminView").innerHTML='<div class="hero"><h3>مرکز مدیریت مهدیار</h3><p>مدیریت یکپارچه شش واحد مجموعه</p></div><div class="admin-kpis">'+["نشست‌ها","واحدها","پیام‌ها","نامه‌ها"].map((x,i)=>'<div class="admin-kpi"><small>'+x+'</small><b>'+n[i]+'</b></div>').join("")+'</div><div class="grid">'+Object.entries(adminLabels).filter(x=>x[0]!=="overview").map(x=>'<button class="item" data-admin-go="'+x[0]+'"><h4>'+x[1]+'</h4></button>').join("")+'</div>';
$("adminView").querySelectorAll("[data-admin-go]").forEach(b=>b.onclick=()=>renderAdmin(b.dataset.adminGo));
}
if(v==="sessions"){
const r=await db.from("app_sessions").select("user_id,signed_in_at,signed_out_at,user_agent,profiles(display_name)").order("signed_in_at",{ascending:false}).limit(150);if(r.error)throw r.error;
$("adminView").innerHTML='<div class="panel"><h3 class="admin-section-title">گزارش ورود و خروج</h3><p class="muted">نشست بدون زمان خروج ممکن است همچنان فعال باشد یا مرورگر غیرعادی بسته شده باشد.</p><div class="table-wrap"><table><thead><tr><th>کاربر</th><th>ورود</th><th>خروج</th><th>دستگاه</th></tr></thead><tbody>'+r.data.map(x=>'<tr><td>'+esc(x.profiles?.display_name||"کاربر")+'</td><td>'+new Date(x.signed_in_at).toLocaleString("fa-IR")+'</td><td>'+(x.signed_out_at?new Date(x.signed_out_at).toLocaleString("fa-IR"):"ثبت نشده")+'</td><td>'+esc((x.user_agent||"").slice(0,70))+'</td></tr>').join("")+'</tbody></table></div></div>';
}
if(v==="content"){
const r=await db.from("site_settings").select("value").eq("key","content").maybeSingle();if(r.error)throw r.error;const c=r.data?.value||{};
$("adminView").innerHTML='<div class="panel"><h3 class="admin-section-title">متن‌های اصلی سامانه</h3><form id="copyForm" class="form-grid">'+[["brandName","نام مجموعه"],["welcomeTitle","عنوان خوشامدگویی"],["welcomeSubtitle","متن خوشامدگویی"],["loginTitle","عنوان ورود"],["loginSubtitle","توضیح ورود"],["footerText","متن پایین صفحات"]].map(x=>'<div class="field"><label>'+x[1]+'</label><input name="'+x[0]+'" value="'+esc(c[x[0]]||"")+'"></div>').join("")+'<div class="actions"><button class="btn">ذخیره سراسری</button></div></form></div>';
$("copyForm").onsubmit=async e=>{e.preventDefault();const f=new FormData(e.target),value=Object.fromEntries(f.entries());const z=await db.from("site_settings").upsert({key:"content",value,updated_by:S.user.id});if(z.error)throw z.error;toast("متن‌ها ذخیره شدند")};
}
if(v==="departments"){
const r=await db.from("departments").select("name_fa,code,is_active").order("sort_order");if(r.error)throw r.error;
$("adminView").innerHTML='<div class="panel"><h3 class="admin-section-title">واحدهای گروه جهادی</h3><div class="grid">'+r.data.map(x=>'<article class="item"><h4>'+esc(x.name_fa)+'</h4><p>'+esc(x.code)+'</p><span class="pill">'+(x.is_active?"فعال":"غیرفعال")+'</span></article>').join("")+'</div><p class="muted">ویرایش واحدها پس از اعمال سیاست دسترسی مدیر کل فعال می‌شود.</p></div>';
}
if(v==="appearance"){
const r=await db.from("site_settings").select("value").eq("key","appearance").maybeSingle();if(r.error)throw r.error;const t=r.data?.value||{};
$("adminView").innerHTML='<div class="panel"><h3 class="admin-section-title">تنظیمات ظاهری سراسری</h3><form id="themeForm" class="form-grid"><div class="field"><label>رنگ اصلی</label><input type="color" name="primary" value="'+esc(t.primary||"#0a5547")+'"></div><div class="field"><label>رنگ طلایی</label><input type="color" name="gold" value="'+esc(t.gold||"#c9a45b")+'"></div><div class="field full"><label><input style="width:auto" type="checkbox" name="motion" '+(t.motion===false?"":"checked")+'> انیمیشن‌ها فعال باشند</label></div><div class="actions"><button class="btn">ذخیره قالب</button></div></form></div>';
$("themeForm").onsubmit=async e=>{e.preventDefault();const f=new FormData(e.target),value={primary:f.get("primary"),gold:f.get("gold"),motion:f.get("motion")==="on"};const z=await db.from("site_settings").upsert({key:"appearance",value,updated_by:S.user.id});if(z.error)throw z.error;document.documentElement.style.setProperty("--green",value.primary);document.documentElement.style.setProperty("--gold",value.gold);toast("قالب ذخیره شد")};
}
if(v==="letters"){
const r=await db.from("letters").select("subject,recipient,content,created_at").order("created_at",{ascending:false}).limit(100);if(r.error)throw r.error;
$("adminView").innerHTML='<div class="panel"><h3 class="admin-section-title">نامه‌های ثبت‌شده</h3><div class="grid">'+r.data.map(x=>'<article class="item"><h4>'+esc(x.subject)+'</h4><p>'+esc(x.recipient||"")+'</p><p>'+esc((x.content||"").slice(0,160))+'</p></article>').join("")+'</div></div>';
}
if(v==="chat"){
const r=await db.from("chat_messages").select("id,sender_display_name,sender_department_name,body,created_at,deleted_at").order("created_at",{ascending:false}).limit(150);if(r.error)throw r.error;
$("adminView").innerHTML='<div class="panel"><h3 class="admin-section-title">مدیریت گفت‌وگوها</h3><div class="table-wrap"><table><thead><tr><th>فرستنده</th><th>واحد</th><th>متن پیام</th><th>عملیات</th></tr></thead><tbody>'+r.data.map(x=>'<tr><td>'+esc(x.sender_display_name)+'</td><td>'+esc(x.sender_department_name||"عمومی")+'</td><td>'+esc(x.body||"")+'</td><td>'+(x.deleted_at?"حذف‌شده":'<button class="danger" data-del="'+x.id+'">حذف برای همه</button>')+'</td></tr>').join("")+'</tbody></table></div></div>';
$("adminView").querySelectorAll("[data-del]").forEach(b=>b.onclick=async()=>{if(!confirm("پیام برای همه حذف شود؟"))return;const z=await db.from("chat_messages").update({deleted_at:new Date().toISOString()}).eq("id",b.dataset.del);if(z.error)throw z.error;toast("پیام حذف شد");renderAdmin("chat")});
}
}catch(e){console.error(e);$("adminView").innerHTML='<div class="empty">خطا: '+esc(e.message)+'</div>'}
}
db.auth.getSession().then(async({data,error})=>{if(error)throw error;if(data.session)await start(data.session.user)}).catch(e=>{console.error(e);toast("نشست قبلی قابل بازیابی نبود؛ دوباره وارد شوید")});
if("serviceWorker"in navigator&&location.protocol.startsWith("http"))navigator.serviceWorker.register("./sw.js").catch(console.warn);
})();
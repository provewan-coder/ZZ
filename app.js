let exhibitions = [];
let selectedCategory = "all";
let currentMonth = new Date(); currentMonth.setDate(1);
const $ = id => document.getElementById(id);
const FONT_DEFAULT=16,FONT_MIN=13,FONT_MAX=22;

async function loadData(){
 try{
  const response=await fetch("data/exhibitions.json",{cache:"no-store"});
  if(!response.ok) throw new Error("資料載入失敗");
  const data=await response.json(); exhibitions=Array.isArray(data.exhibitions)?data.exhibitions:[];
  $("updated").textContent="最後更新："+(data.updated_at?new Date(data.updated_at).toLocaleString("zh-TW"):"尚無更新紀錄");
  $("totalCount").textContent=exhibitions.length;
  $("domesticCount").textContent=exhibitions.filter(x=>x.region==="國內").length;
  $("foreignCount").textContent=exhibitions.filter(x=>x.region==="國外").length;
  populateFilters();bindEvents();initFontControls();render();
 }catch(error){$("cards").textContent="暫時無法載入展覽資料，請稍後再試。";console.error(error);}
}
function populateFilters(){
 [...new Set(exhibitions.map(x=>x.country).filter(x=>x&&x!=="待確認"))].sort().forEach(x=>$("country").add(new Option(x,x)));
 [...new Set(exhibitions.map(x=>String(x.year||"")).filter(Boolean))].sort().reverse().forEach(x=>$("year").add(new Option(x,x)));
}
function bindEvents(){
 document.querySelectorAll("[data-category]").forEach(button=>button.addEventListener("click",()=>{
  selectedCategory=button.dataset.category;
  document.querySelectorAll("[data-category]").forEach(b=>b.classList.toggle("active",b===button));render();
 }));
 ["region","country","year","keyword"].forEach(id=>$(id).addEventListener("input",render));
 $("reset").addEventListener("click",()=>{
  ["region","country","year","keyword"].forEach(id=>$(id).value="");selectedCategory="all";
  document.querySelectorAll("[data-category]").forEach(b=>b.classList.toggle("active",b.dataset.category==="all"));render();
 });
 $("prevMonth").onclick=()=>{currentMonth.setMonth(currentMonth.getMonth()-1);renderCalendar();};
 $("nextMonth").onclick=()=>{currentMonth.setMonth(currentMonth.getMonth()+1);renderCalendar();};
}
function initFontControls(){
 let size=Number(localStorage.getItem("exhibitionFontSize"));
 if(!Number.isFinite(size)||size<FONT_MIN||size>FONT_MAX)size=FONT_DEFAULT;
 function apply(){document.documentElement.style.setProperty("--font-size",size+"px");$("fontDown").disabled=size<=FONT_MIN;$("fontUp").disabled=size>=FONT_MAX;$("fontReset").disabled=size===FONT_DEFAULT;localStorage.setItem("exhibitionFontSize",size);}
 $("fontDown").onclick=()=>{size=Math.max(FONT_MIN,size-1);apply();};
 $("fontUp").onclick=()=>{size=Math.min(FONT_MAX,size+1);apply();};
 $("fontReset").onclick=()=>{size=FONT_DEFAULT;apply();};apply();
}
function getFiltered(){
 const region=$("region").value,country=$("country").value,year=$("year").value,keyword=$("keyword").value.toLowerCase().trim();
 return exhibitions.filter(x=>{
  const hay=[x.title,x.title_zh,x.country,x.city,x.venue,x.category_label,x.source_name].join(" ").toLowerCase();
  return(!region||x.region===region)&&(!country||x.country===country)&&(!year||String(x.year)===year)&&
   (selectedCategory==="all"||x.category===selectedCategory)&&(!keyword||hay.includes(keyword));
 });
}
function escapeHTML(v){return String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
function safeLink(v){try{const u=new URL(v);return["http:","https:"].includes(u.protocol)?u.href:"";}catch(_){return"";}}
function createCard(x){
 const official=safeLink(x.official_url),source=safeLink(x.source_url),title=x.title_zh||x.title||"未命名展覽";
 const officialLink=official?'<a href="'+escapeHTML(official)+'" target="_blank" rel="noopener noreferrer">官方網站 ↗</a>':'<span class="muted">官方網址待確認</span>';
 const sourceLink=source?'<a class="source-link" href="'+escapeHTML(source)+'" target="_blank" rel="noopener noreferrer">資料來源 ↗</a>':"";
 return '<article class="card"><div class="card-top"><span class="tag">'+escapeHTML(x.category_label||"未分類")+'</span><span class="status '+(x.verified?"verified":"")+'">'+(x.verified?"已找到官方連結":"待核實")+'</span></div>'+
 '<h3>'+escapeHTML(title)+'</h3>'+(x.title_zh&&x.title_zh!==x.title?'<p class="original-title">'+escapeHTML(x.title)+'</p>':"")+
 '<p>國家／地區：'+escapeHTML(x.country||"待確認")+'　·　'+escapeHTML(x.region||"待確認")+'</p>'+
 '<p>城市：'+escapeHTML(x.city||"待確認")+'</p><p>日期：'+escapeHTML(x.start_date||"待確認")+(x.end_date?" 至 "+escapeHTML(x.end_date):"")+'</p>'+
 '<p>場館：'+escapeHTML(x.venue||"待確認")+'</p><div class="card-links">'+officialLink+sourceLink+'</div></article>';
}
function render(){
 const items=getFiltered();$("resultCount").textContent="找到 "+items.length+" 筆展覽";
 $("cards").innerHTML=items.length?items.map(createCard).join(""):"<p>目前沒有符合條件的展覽。可以調整篩選條件，或等待每日資料更新。</p>";
 renderCalendar();
}
function renderCalendar(){
 const year=currentMonth.getFullYear(),month=currentMonth.getMonth();$("monthLabel").textContent=year+" 年 "+(month+1)+" 月";
 const first=new Date(year,month,1),start=new Date(year,month,1-first.getDay()),names=["日","一","二","三","四","五","六"],items=getFiltered();
 let html=names.map(x=>'<div class="day-name">'+x+"</div>").join("");
 for(let i=0;i<42;i++){
  const date=new Date(start);date.setDate(start.getDate()+i);
  const iso=[date.getFullYear(),String(date.getMonth()+1).padStart(2,"0"),String(date.getDate()).padStart(2,"0")].join("-");
  const events=items.filter(x=>x.start_date&&x.end_date&&x.start_date<=iso&&x.end_date>=iso);
  html+='<div class="day '+(date.getMonth()!==month?"outside-month":"")+'"><strong>'+date.getDate()+"</strong>"+
   events.slice(0,2).map(x=>'<span class="event" title="'+escapeHTML(x.title_zh||x.title)+'">'+escapeHTML(x.title_zh||x.title)+"</span>").join("")+
   (events.length>2?"<small>+"+(events.length-2)+" 個展覽</small>":"")+"</div>";
 }
 $("calendar").innerHTML=html;
 const monthKey=year+"-"+String(month+1).padStart(2,"0");
 const monthEvents=items.filter(x=>x.start_date&&x.end_date&&x.start_date.slice(0,7)<=monthKey&&x.end_date.slice(0,7)>=monthKey);
 $("calendarEvents").innerHTML=monthEvents.length?"<h3>本月展覽</h3><ul>"+monthEvents.map(x=>"<li><strong>"+escapeHTML(x.start_date)+"－"+escapeHTML(x.end_date)+"</strong>　"+escapeHTML(x.title_zh||x.title)+"（"+escapeHTML(x.city||"地點待確認")+"）</li>").join("")+"</ul>":'<p class="muted">本月尚無符合篩選條件的展覽資料。</p>';
}
loadData();

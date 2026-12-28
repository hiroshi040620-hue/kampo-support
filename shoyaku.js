/**
 * 生薬表タブ — 処方（行）× 生薬（列）の1日量一覧。検索した処方・生薬・効能が光る。
 * データ：shoyaku-data.js（添付文書の組成）。index.html の FORMULAS / shoProfile / renderCard を利用。
 */
"use strict";
const SY = window.KAMPO_SHOYAKU || {herbs:[],f:{}};
const SY_HERBS = SY.herbs.map(([k,kana],i)=>({i,k,kana,eff:SY.eff[i],key:normKana(k+" "+kana),ekey:normKana(SY.eff[i])}));
const SY_COUNT = SY_HERBS.map(h=>Object.values(SY.f).filter(r=>r.h.some(x=>x[0]===h.i)).length);
const SY_KJ = {"実証":"kj1","中間〜実":"kj2","中間":"kj3","虚〜中間":"kj4","虚証":"kj5"};
let sySort="no", syOnly=false, syTimer=null, syScroll=null;
const sySel=new Set();   /* タップで光らせた処方（番号） */

/* 普段の言葉 ⇄ 添付文書の言葉（効能・効果の検索だけに使う） */
const SY_SYN=[["むくみ","浮腫","余分な水"],["吐き気","はきけ","嘔気","悪心","嘔吐"],["咳","咳嗽"],["かゆみ","そう痒","瘙痒"],["生理","月経"],["風邪","かぜ","感冒"]];
function syAlias(t){ const g=SY_SYN.find(a=>a.includes(t)); return g||[t]; }
function syHas(text,t){ return syAlias(t).some(x=>text.includes(x)); }

function syRows(){
  const rows=Object.keys(SY.f).map(Number).map(no=>{
    const f=guideByNo(no), r=SY.f[no], p=shoProfile(no);
    return {no,f,r,kj:p?p.kj:"",amt:new Map(r.h),
      nameKey:normKana(f.name+" "+f.kana), ind:normKana(r.i)};
  });
  return rows.sort((a,b)=>sySort==="sho"
    ? (JITSU_ORDER.indexOf(a.kj)-JITSU_ORDER.indexOf(b.kj))||a.no-b.no : a.no-b.no);
}
/* 空白区切りは AND。各語は 番号・処方名・生薬・効能 のどれかに当たればよい。
   生薬の効果（めやす）に当たった生薬は列を光らせ、他に当たりが無い語のときだけ処方の絞り込みにも使う */
function sySearch(q,rows){
  const terms=normKana(q.normalize("NFKC").toLowerCase()).split(/\s+/).filter(Boolean);
  const cols=new Set(), hit=new Set(), why={name:0,herb:0,ind:0,eff:0};
  if(!terms.length) return {terms,cols,hit,why};
  const th=terms.map(t=>{
    if(/^\d+$/.test(t)) return [];
    const exact=SY_HERBS.filter(h=>h.k===t||normKana(h.kana.replace(/^無水|末$/g,""))===t);
    if(exact.some(h=>h.k==="甘草")) exact.push(SY_HERBS.find(h=>h.k==="炙甘草"));  /* 甘草の重複を見落とさないため */
    return (exact.length?exact:SY_HERBS.filter(h=>h.key.includes(t))).map(h=>h.i);
  });
  const te=terms.map((t,n)=>/^\d+$/.test(t)||th[n].length?[]:SY_HERBS.filter(h=>syHas(h.ekey,t)).map(h=>h.i));
  const direct=terms.map(t=>rows.some(r=>r.nameKey.includes(t)||syHas(r.ind,t)));
  rows.forEach(r=>{
    const w=terms.map((t,n)=>{
      if(/^\d+$/.test(t)) return r.no===+t?"name":"";
      if(th[n].some(i=>r.amt.has(i))) return "herb";
      if(r.nameKey.includes(t)) return "name";
      if(syHas(r.ind,t)) return "ind";
      return !direct[n]&&te[n].some(i=>r.amt.has(i))?"eff":"";
    });
    if(w.every(Boolean)){ hit.add(r.no); new Set(w).forEach(x=>why[x]++); }
  });
  th.concat(te).forEach(a=>a.forEach(i=>cols.add(i)));
  return {terms,cols,hit,why};
}
function renderShoyaku(){
  document.getElementById("shoyakuDetail").innerHTML="";
  document.getElementById("shoyakuHome").style.display="block";
  syFitHeader(); drawShoyaku(false);
  if(syScroll){ const w=document.getElementById("syWrap"); w.scrollLeft=syScroll[0]; w.scrollTop=syScroll[1]; syScroll=null; }
}
/* 検索欄をヘッダーの直下に固定するため、実際のヘッダー高さを渡す */
function syFitHeader(){ document.documentElement.style.setProperty("--sy-top",document.querySelector("header").offsetHeight+"px"); }
window.addEventListener("resize",syFitHeader);
function onSyInput(){ clearTimeout(syTimer); syTimer=setTimeout(()=>drawShoyaku(true),180); }
function setSySort(v){ sySort=v; drawShoyaku(false); }
function setSyOnly(v){ syOnly=v; drawShoyaku(true); }
function setSyQuery(q){ document.getElementById("sySearch").value=q; drawShoyaku(true); }
function drawShoyaku(jump){
  const all=syRows(), s=sySearch(document.getElementById("sySearch").value,all);
  const on=s.terms.length>0, only=syOnly&&(s.hit.size>0||sySel.size>0);
  const rows=only?all.filter(r=>s.hit.has(r.no)||sySel.has(r.no)):all;
  const herbs=only?SY_HERBS.filter(h=>rows.some(r=>r.amt.has(h.i))):SY_HERBS;
  document.getElementById("syNoBtn").classList.toggle("active",sySort==="no");
  document.getElementById("syShoBtn").classList.toggle("active",sySort==="sho");
  document.getElementById("syOnly").checked=syOnly;
  const parts=[]; if(s.why.name)parts.push("処方名・番号 "+s.why.name); if(s.why.herb)parts.push("含有生薬 "+s.why.herb); if(s.why.ind)parts.push("効能 "+s.why.ind); if(s.why.eff)parts.push("生薬の効果 "+s.why.eff);
  document.getElementById("syInfo").textContent=!on?`${all.length}処方 × ${SY_HERBS.length}生薬（数字は1日量 g）。処方名を押すとその行が光ります`
    :s.hit.size?`${s.hit.size}処方が該当（${parts.join("／")}）`:"該当する処方がありません";
  const head=`<thead><tr><th class="sy-corner">処方＼生薬</th>`+herbs.map(h=>
    `<th class="sy-h${s.cols.has(h.i)?' hl':''}" data-i="${h.i}" onclick="setSyQuery('${h.k}')"><span>${h.k}<small>${h.kana}</small></span></th>`).join("")+`</tr></thead>`;
  const body=`<tbody>`+rows.map(r=>{
    const h=s.hit.has(r.no);
    return `<tr data-no="${r.no}" class="${h?'hit':on?'dim':''}${sySel.has(r.no)?' sel':''}"><th class="sy-n ${SY_KJ[r.kj]||''}" onclick="toggleSyRow(${r.no})"><b>${r.no}</b>${r.f.name}</th>`
      +herbs.map(x=>{ const v=r.amt.get(x.i), c=s.cols.has(x.i);
        return v===undefined?`<td${c?' class="hc"':''}></td>`
          :`<td class="v${c?' hc':''}${c&&h?' hv':''}" onclick="sySay(${r.no},${x.i})">${v}</td>`; }).join("")+`</tr>`;
  }).join("")+`</tbody>`;
  const foot=`<tfoot><tr><th class="sy-n">生薬の効果<small>（簡単なめやす）</small><br><small>数字は含有処方数</small></th>`+herbs.map(h=>`<td data-i="${h.i}"${s.cols.has(h.i)?' class="hc"':''}><span class="ef">${h.eff}</span><b>${SY_COUNT[h.i]}</b></td>`).join("")+`</tr></tfoot>`;
  const t=document.getElementById("syTable"); t.innerHTML=head+body+foot;
  syMark();
  if(!jump) return;
  window.scrollTo({top:0});
  const w=document.getElementById("syWrap");
  if(!on){ w.scrollTo({top:0,left:0}); return; }
  const tr=t.querySelector("tr.hit"), td=tr&&tr.querySelector("td.v"),
    th=t.querySelector("th.sy-h.hl")||(td&&t.querySelectorAll("th.sy-h")[td.cellIndex-1]), n=t.querySelector(".sy-corner");
  w.scrollTo({top:tr?tr.offsetTop-n.offsetHeight-4:0, left:th?th.offsetLeft-n.offsetWidth-40:0});
}
/* 処方名タップ：行を光らせる／もう一度で消す（複数可）。詳細は下のバーから開く */
function toggleSyRow(no){
  const add=!sySel.has(no); add?sySel.add(no):sySel.delete(no);
  if(syOnly){ drawShoyaku(false); return; }
  const tr=document.querySelector(`#syTable tr[data-no="${no}"]`); if(tr) tr.classList.toggle("sel",add);
  syMark();
}
function clearSySel(){ sySel.clear(); drawShoyaku(false); }
/* 光らせた処方の生薬について、見出しと効果欄も目立たせ、選択バーを更新 */
function syMark(){
  const use=new Set(); sySel.forEach(no=>SY.f[no].h.forEach(x=>use.add(x[0])));
  document.querySelectorAll("#syTable tfoot td").forEach(td=>td.classList.toggle("use",use.has(+td.dataset.i)));
  document.querySelectorAll("#syTable th.sy-h").forEach(th=>th.classList.toggle("use",use.has(+th.dataset.i)));
  document.getElementById("sySelBar").innerHTML=sySel.size
    ? [...sySel].map(no=>`<button class="sy-chip" onclick="showShoyakuDetail(${no})">${guideByNo(no).name} <b>詳しく ›</b></button>`).join("")
      +`<button class="sy-chip" onclick="clearSySel()">✕ 光を消す</button>` : "";
}
function sySay(no,i){
  const f=guideByNo(no), v=SY.f[no].h.find(x=>x[0]===i)[1];
  document.getElementById("syInfo").textContent=`${no} ${f.name}：${SY_HERBS[i].k} ${v} g/日（${SY_HERBS[i].eff}）`;
}
function showShoyakuDetail(no){
  const f=guideByNo(no), r=SY.f[no], w=document.getElementById("syWrap");
  syScroll=[w.scrollLeft,w.scrollTop];
  document.getElementById("shoyakuHome").style.display="none";
  const list=r.h.map(([i,g])=>`<button class="sy-chip" onclick="syFromDetail('${SY_HERBS[i].k}')">${SY_HERBS[i].k} <b>${g}g</b><small>${SY_HERBS[i].eff}</small></button>`).join("");
  document.getElementById("shoyakuDetail").innerHTML=
    `<button class="backlink" onclick="renderShoyaku()">← 生薬表に戻る</button>
     <div class="gnote"><b>添付文書の組成（製剤 ${r.d}g／日 中）</b><div class="sy-chips">${list}</div><b>効能又は効果：</b>${r.i}</div>`
    +renderCard(f,[],null,0,getState(),true);
  window.scrollTo({top:0});
}
function syFromDetail(k){ syScroll=null; document.getElementById("sySearch").value=k; renderShoyaku(); drawShoyaku(true); }

(function(){
"use strict";
const CFG=window.VOLLEY_CONFIG||{};
let VACANCES=Array.isArray(CFG.vacances)?CFG.vacances.slice():[];
const CREN={};Object.entries(CFG.creneaux||{1:[17.5,19.5],4:[17.5,19.5]}).forEach(([k,v])=>{if(Array.isArray(v)&&v[1]>v[0])CREN[+k]=[+v[0],+v[1]]});
const LIEU=Object.assign({nom:"Collège du Taillan-Médoc",adresse:"129 Av. de Soulac, 33320 Le Taillan-Médoc",lat:null,lon:null},CFG.lieu||{});
const PONTS=CFG.ponts!==false;
const CLUB=CFG.club||"Volley AJT";
const JOURS=["dimanche","lundi","mardi","mercredi","jeudi","vendredi","samedi"];
const J3=["dim.","lun.","mar.","mer.","jeu.","ven.","sam."];
const MOIS=["janv.","févr.","mars","avr.","mai","juin","juil.","août","sept.","oct.","nov.","déc."];
const MOISL=["janvier","février","mars","avril","mai","juin","juillet","août","septembre","octobre","novembre","décembre"];
const RESEAU="Problème de connexion. Réessaie.";
const $=i=>document.getElementById(i);
const esc=s=>String(s==null?"":s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const pad=n=>String(n).padStart(2,"0");
const iso=d=>d.getFullYear()+"-"+pad(d.getMonth()+1)+"-"+pad(d.getDate());
const parse=s=>{const p=String(s).split("-").map(Number);return new Date(p[0],p[1]-1,p[2])};
const addD=(s,n)=>{const d=parse(s);d.setDate(d.getDate()+n);return iso(d)};
const hh=h=>{const H=Math.floor(h),M=Math.round((h-H)*60);return H+"h"+(M?pad(M):"")};
const hhs=h=>{const H=Math.floor(h),M=Math.round((h-H)*60);return H+"h"+pad(M)};
const at=(d,h)=>new Date(d.getFullYear(),d.getMonth(),d.getDate(),Math.floor(h),Math.round(h%1*60));
const normNom=n=>String(n||"").trim().replace(/\s+/g," ");
const cleOf=n=>normNom(n).toLowerCase();
const store={get(k){try{return localStorage.getItem(k)}catch(e){return null}},set(k,v){try{localStorage.setItem(k,v)}catch(e){}},del(k){try{localStorage.removeItem(k)}catch(e){}}};
const fmtLong=s=>{const d=parse(s);return JOURS[d.getDay()]+" "+d.getDate()+" "+MOISL[d.getMonth()]+" "+d.getFullYear()};
const fmtCourt=s=>{const d=parse(s);return J3[d.getDay()]+" "+d.getDate()+" "+MOIS[d.getMonth()]};

// ---------- jours fériés et ponts ----------
function paques(y){const a=y%19,b=Math.floor(y/100),c=y%100,d=Math.floor(b/4),e=b%4,f=Math.floor((b+8)/25),g=Math.floor((b-f+1)/3),
 h=(19*a+b-d-g+15)%30,i=Math.floor(c/4),k=c%4,l=(32+2*e+2*i-h-k)%7,m=Math.floor((a+11*h+22*l)/451),n=h+l-7*m+114;
 return new Date(y,Math.floor(n/31)-1,n%31+1)}
const FER={};
function feries(y){
 if(FER[y])return FER[y];
 const p=iso(paques(y)),F={};
 F[y+"-01-01"]="Jour de l'an";F[addD(p,1)]="Lundi de Pâques";F[y+"-05-01"]="Fête du Travail";F[y+"-05-08"]="Victoire 1945";
 F[addD(p,39)]="Ascension";F[addD(p,50)]="Lundi de Pentecôte";F[y+"-07-14"]="Fête nationale";F[y+"-08-15"]="Assomption";
 F[y+"-11-01"]="Toussaint";F[y+"-11-11"]="Armistice";F[y+"-12-25"]="Noël";
 return FER[y]=F}
const ferie=s=>feries(+s.slice(0,4))[s]||null;
function pont(s){if(!PONTS)return null;const dow=parse(s).getDay();
 if(dow===1&&ferie(addD(s,1)))return "Pont ("+ferie(addD(s,1))+" le mardi)";
 if(dow===5&&ferie(addD(s,-1)))return "Pont ("+ferie(addD(s,-1))+" le jeudi)";
 return null}
const vacOf=s=>VACANCES.find(p=>p.debut<=s&&s<p.fin)||null;
const vacNom=v=>String(v.nom).replace(/\s*\d{4}$/,"");

// état prévu par le calendrier (sans modification de l'administrateur)
function calendrier(s){
 const dow=parse(s).getDay(),r=CREN[dow]||null;
 if(!r)return {on:false,r:null,kind:"none",why:"Pas de séance habituelle le "+JOURS[dow]};
 const f=ferie(s);if(f)return {on:false,r,kind:"fer",why:"Férié · "+f};
 const p=pont(s);if(p)return {on:false,r,kind:"pont",why:p};
 const v=vacOf(s);if(v)return {on:false,r,kind:"vac",why:"Vacances · "+v.nom,v};
 return {on:true,r,kind:"ok",why:""}}

// ---------- anniversaires ----------
// Un anniversaire est souhaité à la séance la plus proche (3 jours avant/après max ; égalité → la plus tôt).
function seanceOn(s){const o=mods[s];if(o)return !o.annulee&&(o.debut!=null||!!CREN[parse(s).getDay()]);return calendrier(s).on}
function annivDe(s){
 if(!annivs.length)return [];
 const y=+s.slice(0,4),out=[];
 annivs.forEach(a=>{[y-1,y,y+1].forEach(yy=>{const b=iso(parse(yy+"-"+a.anniv)),dist=Math.round((parse(s)-parse(b))/864e5);
  if(Math.abs(dist)>3)return;
  for(let k=-3;k<=3;k++){const t=addD(b,k);if(t===s||!seanceOn(t))continue;const dk=Math.abs(k);
   if(dk<Math.abs(dist)||(dk===Math.abs(dist)&&t<s))return}
  out.push(String(a.nom))})});
 return out}

// ---------- état ----------
const now0=new Date();
let jAll=null,annivs=[],absR=[],view={y:now0.getFullYear(),m:now0.getMonth()},rows=[],mods={},ready=false,sb=null,open=new Set();
let admin=store.get("vb_admin")||"";
let comptes=[];try{comptes=JSON.parse(store.get("vb_comptes")||"[]").filter(c=>c&&c.cle&&c.nom).map(c=>({cle:String(c.cle),nom:String(c.nom),j:c.j?String(c.j):""}))}catch(e){}
let actif=store.get("vb_actif")||"";
const cur=()=>comptes.find(c=>c.cle===actif)||null;
const saveComptes=()=>{store.set("vb_comptes",JSON.stringify(comptes));store.set("vb_actif",actif)};

// ---------- serveur : Supabase, ou démonstration locale ----------
const configured=!!(CFG.supabaseUrl&&CFG.supabaseKey);
const demo=!configured;
const D={get(k,d){try{const v=JSON.parse(store.get(k)||"null");return v==null?d:v}catch(e){return d}},put(k,v){store.set(k,JSON.stringify(v))},del(k){store.del(k)}};
const A=code=>code==="0000";
const uuid=()=>crypto.randomUUID?crypto.randomUUID():"10000000-1000-4000-8000-100000000000".replace(/[018]/g,c=>(c^crypto.getRandomValues(new Uint8Array(1))[0]&15>>c/4).toString(16));
const secCle=j=>{const S=D.get("vb_demo_sec",{});return Object.keys(S).find(k=>S[k]===j)||null};
const api=demo?{
 async existe(cle){return !!D.get("vb_demo_noms",{})[cle]},
 async inscrire(nom){nom=normNom(nom);const cle=cleOf(nom),N=D.get("vb_demo_noms",{}),S=D.get("vb_demo_sec",{});if(!nom||nom.length>40)return {erreur:"INVALIDE"};if(N[cle])return {erreur:"PRIS"};
  N[cle]=nom;S[cle]=uuid();D.put("vb_demo_noms",N);D.put("vb_demo_sec",S);return {ok:true,cle,nom,jeton:S[cle]}},
 async lien(j){const c=secCle(j),N=D.get("vb_demo_noms",{});return c&&N[c]?{ok:true,cle:c,nom:N[c]}:{erreur:"JETON"}},
 async migre(cle){const S=D.get("vb_demo_sec",{});if(!D.get("vb_demo_noms",{})[cle])return {erreur:"INCONNU"};if(S[cle])return {erreur:"DEJA"};S[cle]=uuid();D.put("vb_demo_sec",S);return {ok:true,jeton:S[cle]}},
 async adminLien(code,cle,nouveau){if(!A(code))return {erreur:"CODE"};const S=D.get("vb_demo_sec",{});if(!D.get("vb_demo_noms",{})[cle])return {erreur:"INCONNU"};if(nouveau||!S[cle])S[cle]=uuid();D.put("vb_demo_sec",S);return {ok:true,jeton:S[cle]}},
 async nomDe(cle){return D.get("vb_demo_noms",{})[cle]||null},
 async load(a,b){return D.get("vb_demo_rep",[]).filter(r=>r.jour>=a&&r.jour<b)},
 async seances(a,b){return D.get("vb_demo_seances",[]).filter(r=>r.jour>=a&&r.jour<b)},
 _put(list){let R=D.get("vb_demo_rep",[]);list.forEach(x=>{R=R.filter(r=>!(r.cle===x.cle&&r.jour===x.jour));if(x.statut)R.push(x)});D.put("vb_demo_rep",R)},
 async put(j,list){const c=secCle(j),n=c&&D.get("vb_demo_noms",{})[c];if(!n)return {erreur:"JETON"};this._put(list.map(x=>({cle:c,nom:n,jour:x.jour,statut:x.statut})));return {ok:true}},
 async adminLogin(code){return A(code)?{ok:true}:{erreur:"CODE"}},
 async adminSet(code,jour,annulee,debut,fin,note){if(!A(code))return {erreur:"CODE"};const L=D.get("vb_demo_seances",[]).filter(r=>r.jour!==jour);L.push({jour,annulee,debut,fin,note});D.put("vb_demo_seances",L);return {ok:true}},
 async adminReset(code,jour){if(!A(code))return {erreur:"CODE"};D.put("vb_demo_seances",D.get("vb_demo_seances",[]).filter(r=>r.jour!==jour));return {ok:true}},
 async vacances(){return D.get("vb_demo_vac",[])},
 async adminVacances(code,liste){if(!A(code))return {erreur:"CODE"};D.put("vb_demo_vac",liste);return {ok:true}},
 async joueurs(){return Object.entries(D.get("vb_demo_noms",{})).map(([cle,nom])=>({cle,nom}))},
 async profil(j,email,anniv,absent,rappel){const cle=secCle(j);if(!cle)return {erreur:"JETON"};const P=D.get("vb_demo_prof",{});if(!email&&!anniv&&absent==null)delete P[cle];else P[cle]={email,anniv,absent,rappel:!!email&&(rappel==null?!!(P[cle]||{}).rappel:rappel)};D.put("vb_demo_prof",P);return {ok:true}},
 async rappelStop(){return {erreur:"INCONNU"}},
 async pushCle(){return null},async pushAbo(){return {ok:true}},async pushRetire(){return {ok:true}},
 async repMail(j,jour,statut){const N=D.get("vb_demo_noms",{}),c=Object.keys(N)[0];if(!c)return {erreur:"INCONNU"};if(statut)this._put([{cle:c,nom:N[c],jour,statut}]);
  const r=D.get("vb_demo_rep",[]).find(x=>x.cle===c&&x.jour===jour);return {ok:true,cle:c,nom:N[c],statut:r?r.statut:null}},
 async absences(){const N=D.get("vb_demo_noms",{});return Object.entries(D.get("vb_demo_prof",{})).filter(([c,p])=>p.absent!=null&&N[c]).map(([c,p])=>({cle:c,nom:N[c],jour:p.absent}))},
 async anniversaires(){const N=D.get("vb_demo_noms",{});return Object.entries(D.get("vb_demo_prof",{})).filter(([c,p])=>p.anniv&&N[c]).map(([c,p])=>({nom:N[c],anniv:p.anniv}))},
 async adminProfils(code){if(!A(code))return {erreur:"CODE"};const N=D.get("vb_demo_noms",{});return {ok:true,liste:Object.entries(D.get("vb_demo_prof",{})).filter(([c])=>N[c]).map(([c,p])=>({nom:N[c],email:p.email,anniv:p.anniv}))}},
 async adminSupprJoueur(code,cle,rep){if(!A(code))return {erreur:"CODE"};const N=D.get("vb_demo_noms",{}),S=D.get("vb_demo_sec",{});delete N[cle];delete S[cle];D.put("vb_demo_noms",N);D.put("vb_demo_sec",S);const P=D.get("vb_demo_prof",{});delete P[cle];D.put("vb_demo_prof",P);if(rep)D.put("vb_demo_rep",D.get("vb_demo_rep",[]).filter(r=>r.cle!==cle));return {ok:true}},
 async renommer(j,nom){const c=secCle(j);return c?this._ren(c,nom):{erreur:"JETON"}},
 async _ren(cle,nom){nom=normNom(nom);const c=cleOf(nom),N=D.get("vb_demo_noms",{});if(!nom||nom.length>40)return {erreur:"INVALIDE"};if(!N[cle])return {erreur:"INCONNU"};if(c!==cle&&N[c])return {erreur:"PRIS"};
  delete N[cle];N[c]=nom;D.put("vb_demo_noms",N);const S=D.get("vb_demo_sec",{});if(c!==cle){S[c]=S[cle];delete S[cle];D.put("vb_demo_sec",S)}
  const js=new Set(D.get("vb_demo_rep",[]).filter(r=>r.cle===cle).map(r=>r.jour));
  D.put("vb_demo_rep",D.get("vb_demo_rep",[]).filter(r=>!(c!==cle&&r.cle===c&&js.has(r.jour))).map(r=>r.cle===cle?Object.assign(r,{cle:c,nom}):r));
  if(c!==cle){const P=D.get("vb_demo_prof",{});if(P[cle])P[c]=P[cle];else delete P[c];delete P[cle];D.put("vb_demo_prof",P);
   const M=D.get("vb_demo_renoms",{});delete M[c];for(const k in M)if(M[k]===cle)M[k]=c;M[cle]=c;D.put("vb_demo_renoms",M)}
  return {ok:true,cle:c,nom}},
 async adminRenommer(code,cle,nom){return A(code)?this._ren(cle,nom):{erreur:"CODE"}},
 async renomme(cle){const c=D.get("vb_demo_renoms",{})[cle],n=c&&D.get("vb_demo_noms",{})[c];return n?{cle:c,nom:n}:null},
 async adminReponse(code,cle,jour,statut){if(!A(code))return {erreur:"CODE"};let R=D.get("vb_demo_rep",[]);const old=R.find(r=>r.cle===cle&&r.jour===jour);
  const nom=D.get("vb_demo_noms",{})[cle]||(old&&old.nom)||(R.find(r=>r.cle===cle)||{}).nom;if(statut&&!nom)return {erreur:"INCONNU"};
  R=R.filter(r=>!(r.cle===cle&&r.jour===jour));if(statut)R.push({cle,nom,jour,statut});D.put("vb_demo_rep",R);return {ok:true}}
}:{
 async existe(cle){const {data,error}=await sb.from("joueurs").select("cle").eq("cle",cle).limit(1);if(error)throw error;return data.length>0},
 async inscrire(nom){return rpc("inscrire",{p_nom:nom})},
 async lien(j){return rpc("lien_perso",{p_jeton:j})},
 async migre(cle){return rpc("cle_existante",{p_cle:cle})},
 async adminLien(code,cle,nouveau){return rpc("admin_lien",{p_code:code,p_cle:cle,p_nouveau:!!nouveau})},
 async nomDe(cle){const {data,error}=await sb.from("joueurs").select("nom").eq("cle",cle).limit(1);if(error)throw error;return data[0]?data[0].nom:null},
 async load(a,b){const {data,error}=await sb.from("reponses").select("cle,nom,jour,statut").gte("jour",a).lt("jour",b);if(error)throw error;return data},
 async seances(a,b){const {data,error}=await sb.from("seances").select("jour,annulee,debut,fin,note").gte("jour",a).lt("jour",b);if(error)throw error;return data},
 async put(j,list){return rpc("repondre",{p_jeton:j,p_liste:list.map(x=>({jour:x.jour,statut:x.statut||null}))})},
 async adminLogin(code){return rpc("admin_connexion",{p_code:code})},
 async adminSet(code,jour,annulee,debut,fin,note){return rpc("admin_seance",{p_code:code,p_jour:jour,p_annulee:annulee,p_debut:debut,p_fin:fin,p_note:note})},
 async adminReset(code,jour){return rpc("admin_retablir",{p_code:code,p_jour:jour})},
 async vacances(){const {data,error}=await sb.from("vacances").select("nom,debut,fin").order("debut");if(error)throw error;return data},
 async adminVacances(code,liste){return rpc("admin_vacances",{p_code:code,p_liste:liste})},
 async joueurs(){const {data,error}=await sb.from("joueurs").select("cle,nom,cree").order("nom").limit(1000);if(error)throw error;return data},
 async adminSupprJoueur(code,cle,rep){return rpc("admin_supprimer_joueur",{p_code:code,p_cle:cle,p_reponses:rep})},
 async renommer(j,nom){return rpc("renommer_joueur",{p_jeton:j,p_nom:nom})},
 async adminRenommer(code,cle,nom){return rpc("admin_renommer_joueur",{p_code:code,p_cle:cle,p_nom:nom})},
 async renomme(cle){return rpc("nouveau_nom",{p_cle:cle})},
 async adminReponse(code,cle,jour,statut){return rpc("admin_reponse",{p_code:code,p_cle:cle,p_jour:jour,p_statut:statut||null})},
 async profil(j,email,anniv,absent,rappel){return rpc("joueur_profil",{p_jeton:j,p_email:email||null,p_anniv:anniv||null,p_absent:absent==null?null:absent,p_rappel:rappel==null?null:rappel})},
 async rappelStop(jeton){return rpc("rappel_stop",{p_jeton:jeton})},
 async pushCle(){return rpc("push_cle",{})},
 async pushAbo(j,s){return rpc("push_abonner",{p_jeton:j,p_endpoint:s.endpoint,p_p256dh:s.keys.p256dh,p_auth:s.keys.auth})},
 async pushRetire(j,ep){return rpc("push_retirer",{p_jeton:j,p_endpoint:ep})},
 async repMail(jeton,jour,statut){return rpc("reponse_mail",{p_jeton:jeton,p_jour:jour,p_statut:statut||null})},
 async absences(){return rpc("absences",{})},
 async anniversaires(){return rpc("anniversaires",{})},
 async adminProfils(code){return rpc("admin_profils",{p_code:code})}
};
async function rpc(f,args){const {data,error}=await sb.rpc(f,args);if(error)throw error;return data}

// ---------- séances du mois ----------
function mois(){
 const {y,m}=view,n=new Date(y,m+1,0).getDate(),out=[];
 for(let j=1;j<=n;j++){
  const d=new Date(y,m,j),s=iso(d),o=mods[s],c=calendrier(s);
  if(!o&&c.kind==="none")continue;
  let on=c.on,r=c.r,why=c.why,kind=c.kind,tag="";
  if(o){
   if(o.annulee){on=false;kind="ann";why="Annulée"+(o.note?" · "+o.note:"")}
   else{on=true;kind="ok";if(o.debut!=null&&o.fin!=null)r=[o.debut,o.fin];
    if(!c.on)tag=c.kind==="none"?"en plus":"maintenue";
    else if(c.r&&r&&(r[0]!==c.r[0]||r[1]!==c.r[1]))tag=hh(r[0])+"–"+hh(r[1]);
    if(o.note)tag=tag?tag+" · "+o.note:o.note}
  }
  if(on&&!r){on=false;kind="ann";why="Horaires manquants"}
  out.push({d,s,on,r,kind,why,tag,v:c.v||null,mod:!!o,end:at(d,r?r[1]:24),start:at(d,r?r[0]:0)});
 }
 return out}

// mois de la prochaine séance prévue par le calendrier (avant chargement des modifications)
function moisProchain(){
 const d=new Date();d.setHours(0,0,0,0);
 for(let i=0;i<200;i++){const s=iso(d),c=calendrier(s);if(c.on&&at(d,c.r[1])>new Date())return {y:d.getFullYear(),m:d.getMonth(),s};d.setDate(d.getDate()+1)}
 return {y:now0.getFullYear(),m:now0.getMonth()}}

// ---------- affichage ----------
function renderMe(){
 const c=cur(),b=$("me");
 b.textContent=c?c.nom+" ▾":"Mon prénom";
 b.className="pill"+(c?"":" none");
 b.setAttribute("aria-label",c?"Joueur : "+c.nom+". Changer de joueur":"Indiquer mon prénom");
 document.body.classList.toggle("adm",!!admin);
 $("addbtn").hidden=!admin;
 $("admbtn").textContent=admin?"Administration":"Accès administrateur";
}
// absents récurrents (profil « jamais le lundi/jeudi ») sans réponse explicite ce jour-là
const absJ=(cle,s)=>absR.some(a=>a.cle===cle&&a.jour===parse(s).getDay());
const absDe=(s,list)=>absR.filter(a=>a.jour===parse(s).getDay()&&!list.some(r=>r.cle===a.cle)).sort((p,q)=>p.nom.localeCompare(q.nom,"fr"));
const byDay=()=>{const by={};rows.forEach(r=>(by[r.jour]=by[r.jour]||[]).push(r));Object.values(by).forEach(L=>L.sort((p,q)=>p.nom.localeCompare(q.nom,"fr")));return by};

let showPast=false;
function render(){
 renderMe();
 $("mt").textContent=MOISL[view.m].replace(/^./,c=>c.toUpperCase())+" "+view.y;
 const L=mois(),now=new Date(),me=cur(),myCle=me?me.cle:"",by=byDay();
 const mp=moisProchain(),apres=view.y*12+view.m>mp.y*12+mp.m,nextS=apres?null:L.find(x=>x.on&&x.end>now);
 const items=[];let i=0;
 while(i<L.length){
  const x=L[i];
  if(!x.on&&x.kind==="vac"&&!x.mod){
   let j=i;while(j+1<L.length&&!L[j+1].on&&L[j+1].kind==="vac"&&!L[j+1].mod&&L[j+1].v===x.v)j++;
   items.push({vac:x.v,first:x,last:L[j],n:j-i+1});i=j+1;continue}
  items.push(x);i++}
 // séances passées regroupées en une ligne repliable (moins de défilement en fin de mois)
 let nPast=0;while(nPast<items.length&&(items[nPast].vac?items[nPast].last:items[nPast]).end<now)nPast++;
 const fold=nPast>=2&&!showPast&&nPast<items.length;
 const html=(fold?`<li class="row pastsum"><button type="button" id="pastbtn" aria-expanded="false">▸ ${nPast} séances passées</button></li>`:"")+items.slice(fold?nPast:0).map(x=>{
  if(x.vac){
   const v=x.vac,rep=parse(v.fin),last=addD(v.fin,-1);
   return `<li class="row off vac"><div class="offt">🏖️ <b>Vacances de ${esc(vacNom(v))}</b> · reprise ${esc(J3[rep.getDay()]+" "+rep.getDate()+" "+MOIS[rep.getMonth()])}</div><button class="ed admin-only" data-edit="${x.first.s}" aria-label="Modifier une séance de ces vacances">✎</button></li>`}
  const dt=`<div class="dt"><span>${J3[x.d.getDay()]}</span><b>${x.d.getDate()}</b></div>`;
  const ed=`<button class="ed admin-only" data-edit="${x.s}" aria-label="Modifier la séance du ${esc(fmtLong(x.s))}">✎</button>`;
  if(!x.on)return `<li class="row off">${dt}<div class="offt">${x.kind==="ann"?"❌ ":""}${esc(x.why)}</div><span></span>${ed}</li>`;
  const list=by[x.s]||[],yes=list.filter(r=>r.statut==="y"),no=list.filter(r=>r.statut==="n").concat(absDe(x.s,list).map(a=>({cle:a.cle,nom:a.nom,rec:true})));
  const v=myCle?((list.find(r=>r.cle===myCle)||{}).statut||(absJ(myCle,x.s)?"n":"")):"";
  const past=x.end<now,lock=!ready||past,isOpen=open.has(x.s);
  const names=yes.map(r=>r.nom).join(", "),bd=annivDe(x.s);
  return `<li class="row${v?" s-"+v:""}${past?" past":""}${x===nextS?" next":""}" data-s="${x.s}">${dt}
   <button class="mid" data-open="${x.s}" aria-expanded="${isOpen}" aria-label="${yes.length} présent${yes.length>1?"s":""}, ${no.length} absent${no.length>1?"s":""} le ${esc(fmtLong(x.s))}. Voir les noms">
    <span class="l1"><b${yes.length?"":' class="z"'}>${ready?yes.length:"…"}</b> présent${yes.length>1?"s":""}${no.length?` <span class="ab">· ${no.length} absent${no.length>1?"s":""}</span>`:""}${x.tag?`<span class="tag">${esc(x.tag)}</span>`:""}</span>
    <span class="l2">${bd.length?`<span class="bd">🎂 ${esc(bd.join(", "))}</span>${names?" · ":""}`:""}${esc(names)}</span>
   </button>
   <div class="seg" role="group" aria-label="Ma présence le ${esc(fmtLong(x.s))}">
    <button class="y" data-k="${x.s}" data-v="y" aria-pressed="${v==="y"}"${lock?" disabled":""}>Oui</button>
    <button class="n" data-k="${x.s}" data-v="n" aria-pressed="${v==="n"}"${lock?" disabled":""}>Non</button>
   </div>${ed}
   ${isOpen?`<div class="who">${yes.map(r=>`<span class="chip${r.cle===myCle?" me":""}">${esc(r.nom)}</span>`).join("")}${no.map(r=>`<span class="chip no"${r.rec?` title="Jamais le ${JOURS[x.d.getDay()]}"`:""}>${esc(r.nom)}</span>`).join("")}${list.length?"":'<span class="info">Aucune réponse pour l\'instant.</span>'}${x.r?`<span class="info">${esc(hhs(x.r[0])+" – "+hhs(x.r[1])+" · "+LIEU.nom)}</span>`:""}<button class="radm admin-only" data-resp="${x.s}">✎ Modifier les réponses</button></div>`:""}
  </li>`}).join("");
 const foc=document.activeElement&&document.activeElement.closest&&document.activeElement.closest("#list")?[document.activeElement.dataset.k||document.activeElement.dataset.open,document.activeElement.dataset.v||""]:null;
 $("list").innerHTML=html||`<li class="empty">Aucune séance prévue ce mois-ci.</li>`;
 if(foc){const el=$("list").querySelector(foc[1]?`[data-k="${foc[0]}"][data-v="${foc[1]}"]`:`[data-open="${foc[0]}"]`);if(el)el.focus()}
 renderSum(L,by,nextS,myCle,now,apres&&mp.s);renderInst();
}

function renderSum(L,by,nextS,myCle,now,avant){
 const s=$("sum"),parts=[];
 if(nextS){const n=(by[nextS.s]||[]).filter(r=>r.statut==="y").length;
  parts.push(`<span>Prochaine : <b>${esc(fmtCourt(nextS.s))}</b> · <b>${ready?n:"…"}</b> ✓</span><span class="sp"></span><button class="mini wa" id="share" data-s="${nextS.s}">Partager</button>`)}
 else if(avant)parts.push(`<span>Prochaine séance : <b>${esc(fmtCourt(avant))}</b></span><span class="sp"></span>`);
 else parts.push(`<span>Plus de séance à venir ce mois-ci.</span><span class="sp"></span>`);
 s.innerHTML=parts.join("");
 const todo=ready&&myCle?L.filter(x=>x.on&&x.end>now&&!absJ(myCle,x.s)&&!(by[x.s]||[]).some(r=>r.cle===myCle)):[];
 const t2=$("todo");if(t2)t2.remove();
 pastille(ready&&myCle&&nextS?((by[nextS.s]||[]).some(r=>r.cle===myCle)||absJ(myCle,nextS.s)?0:1):null);
 if(todo.length>1)s.insertAdjacentHTML("afterend",`<div class="sum" id="todo"><span><b>${todo.length}</b> sans réponse de ta part</span><span class="sp"></span><button class="mini y" data-allv="y">Tout oui</button><button class="mini n" data-allv="n">Tout non</button></div>`);
}

function renderCal(){$("cal").innerHTML=VACANCES.map(p=>`<tr><td>${esc(p.nom)}</td><td>${esc(fmtCourt(p.debut))} ${esc(p.debut.slice(0,4))}</td><td>${esc(fmtCourt(p.fin))}</td></tr>`).join("")}

let msgT;
function msg(t,cls){const m=$("msg");m.textContent=t;m.className=cls||""}
function baseMsg(){
 if(demo)msg("Mode démonstration : les réponses restent sur cet appareil (code admin : 0000).","demo");
 else if(!cur())msg("Touche « Mon prénom » en haut pour répondre.");
 else msg("");
}
function toast(t,cls,ms){const el=document.createElement("div");el.className="toast"+(cls?" "+cls:"");el.setAttribute("role","status");el.textContent=t;document.body.appendChild(el);setTimeout(()=>el.remove(),ms||2600)}

// ---------- chargement ----------
let seq=0;
function bornes(){return [iso(new Date(view.y,view.m,1)),iso(new Date(view.y,view.m+1,1))]}
async function load(){
 const my=++seq,[a,b]=bornes();
 try{
  const res=await Promise.all([api.load(a,b),api.seances(a,b).catch(()=>null)]);if(my!==seq)return;
  if(res[1]){mods={};res[1].forEach(x=>{if(!x||!x.jour)return;const n=v=>v==null||v===""||isNaN(+v)?null:+v;
   mods[String(x.jour)]={annulee:!!x.annulee,debut:n(x.debut),fin:n(x.fin),note:x.note?String(x.note):""}})}
  const seen=new Set();rows=res[0].map(x=>({cle:String(x.cle),nom:String(x.nom),jour:String(x.jour),statut:x.statut==="n"?"n":"y"})).filter(r=>{const k=r.cle+"|"+r.jour;if(seen.has(k))return false;seen.add(k);return true});
  ready=true;baseMsg();render();if(rDay)renderResp();toNext();if(actQ)raccourci();
  api.joueurs().then(J=>{jAll=J},()=>{});
  api.anniversaires().then(A=>{annivs=Array.isArray(A)?A:[];render()},()=>{});
  api.absences().then(A=>{absR=Array.isArray(A)?A.map(a=>({cle:String(a.cle),nom:String(a.nom),jour:+a.jour})):[];render();if(rDay)renderResp()},()=>{})}
 catch(e){if(my===seq){msg("Impossible de charger les réponses. Vérifie ta connexion.","err");}}
}

$("list").addEventListener("click",e=>{if(e.target.closest("#pastbtn")){showPast=true;render()}});
// au premier affichage, amène la prochaine séance à l'écran si elle est sous la ligne de flottaison
let scrolled=false;
function toNext(){if(scrolled)return;scrolled=true;const r=$("list").querySelector(".row.next");if(!r)return;
 const top=r.getBoundingClientRect().top,h=document.querySelector("header").offsetHeight;
 if(top>innerHeight*.6)scrollTo({top:scrollY+top-h-90,behavior:matchMedia("(prefers-reduced-motion:reduce)").matches?"auto":"smooth"})}

// ---------- réponses ----------
let after=null;
async function apply(jours,v,toggle){
 const c=cur();if(!c){after=[jours,v,toggle];openDlg();return}
 const liste=[];
 jours.forEach(j=>{
  const old=rows.find(r=>r.cle===c.cle&&r.jour===j);
  const st=toggle&&old&&old.statut===v?null:v;
  rows=rows.filter(r=>!(r.cle===c.cle&&r.jour===j));
  if(st)rows.push({cle:c.cle,nom:c.nom,jour:j,statut:st});
  liste.push({cle:c.cle,nom:c.nom,jour:j,statut:st});
 });
 render();
 try{const j=await cleDe(c);if(!j){load();return}
  const r=await api.put(j,liste);
  if(r&&r.ok){baseMsg();if(jours.length>1)toast(jours.length+" réponses enregistrées")}
  else{if(r&&r.erreur==="JETON")perdu(c,"JETON");else toast("Réponse non enregistrée.","err");load()}}
 catch(e){msg("Ta réponse n'a pas pu être enregistrée. Réessaie.","err");toast("Réponse non enregistrée : vérifie ta connexion.","err");load()}
}

// ---------- fenêtres ----------
const openD=d=>{if(d.showModal)d.showModal();else d.setAttribute("open","")};
const closeD=d=>{if(d.close)d.close();else d.removeAttribute("open")};
document.querySelectorAll("dialog").forEach(d=>{d.addEventListener("click",e=>{if(e.target===d||e.target.closest("[data-close]"))closeD(d)})});

// ---------- joueurs sur cet appareil ----------
const dlg=$("dlg");
function addCompte(cle,nom,j){comptes=comptes.filter(c=>c.cle!==cle);comptes.push({cle,nom,j});actif=cle;const J=jetLoc();J[cle]=j;D.put("vb_jet",J);saveComptes()}
// clé secrète de chaque joueur de l'appareil, gardée même après × : retaper son prénom ici suffit pour revenir
const jetLoc=()=>D.get("vb_jet",{});
// appareils connectés avant les clés secrètes : récupèrent une fois celle de leur joueur (le 1er appareil seulement)
const migr={};
function cleDe(c){if(c.j)return Promise.resolve(c.j);
 return migr[c.cle]||(migr[c.cle]=api.migre(c.cle).then(r=>{const k=comptes.find(x=>x.cle===c.cle);
  if(r&&r.ok){const j=String(r.jeton);if(k){k.j=j;const J=jetLoc();J[k.cle]=j;D.put("vb_jet",J);saveComptes()}return j}
  delete migr[c.cle];if(k&&!k.j&&r&&r.erreur==="DEJA")perdu(k,"DEJA");return ""},e=>{delete migr[c.cle];throw e}))}
// clé refusée (changée par l'admin, joueur retiré) ou déjà remise à un autre appareil : on retire ce joueur de l'appareil
function perdu(c,why){const J=jetLoc();delete J[c.cle];D.put("vb_jet",J);if(why==="JETON")D.del("vb_prof_"+c.cle);logout(c.cle);
 toast(why==="DEJA"?c.nom+" répond déjà depuis un autre appareil. Pour répondre aussi ici, ouvre ton lien perso (touche ton prénom, puis 🔗, sur l'autre appareil) ou demande-le à l'admin."
  :"Cet appareil n'est plus reconnu pour "+c.nom+". Demande ton lien perso à l'admin.","err",10000)}
function logout(cle){comptes=comptes.filter(c=>c.cle!==cle);if(actif===cle)actif=comptes[0]?comptes[0].cle:"";saveComptes();render();baseMsg()}
// renommage (par le joueur, l'admin ou détecté au démarrage) : met à jour les joueurs de cet appareil
function renLocal(old,cle,nom){
 if(!comptes.some(c=>c.cle===old))return;
 comptes=comptes.filter(c=>c.cle!==cle||c.cle===old).map(c=>c.cle===old?{cle,nom,j:c.j}:c);
 if(old!==cle){const J=jetLoc();if(J[old]){J[cle]=J[old];delete J[old];D.put("vb_jet",J)}}
 if(actif===old)actif=cle;if(profCle===old)profCle=cle;
 if(old!==cle){const P=D.get("vb_prof_"+old,null);if(P)D.put("vb_prof_"+cle,P)}
 saveComptes();render();baseMsg();load()}
function renderAcc(){if($("prof"))renderProf();renderNotif();renderInst();$("addrow").hidden=!comptes.length||adding;renderAccList()}
function renderAccList(){
 $("accbox").hidden=!comptes.length;
 $("acclist").innerHTML=comptes.map(c=>`<div class="ac"><button class="pick" data-pick="${esc(c.cle)}" aria-current="${c.cle===actif}"><span class="ck" aria-hidden="true">${c.cle===actif?"✓":""}</span>${esc(c.nom)}${c.cle===actif?' <small>· en cours</small>':""}</button><button class="out" data-out="${esc(c.cle)}" aria-label="Retirer ${esc(c.nom)} de cet appareil" title="Retirer de cet appareil (ses réponses sont gardées)">×</button></div>`).join("");
 $("dlgt").textContent=comptes.length?"Changer de personne":"Qui joue ?";
 $("flbl").textContent=comptes.length?"Prénom de l'autre personne":"Ton prénom";
}
let adding=false;
let prisNom="";
function showPris(on,nom){$("pris").hidden=!on;$("fnom").hidden=on||(!!comptes.length&&!adding);prisNom=nom||"";
 if(on)$("prist").innerHTML="<b>« "+esc(nom)+" » est déjà pris.</b><br>Ce n'est pas toi ? Ajoute l'initiale de ton nom, par exemple « "+esc(nom)+" M. ».<br>C'est toi ? Ouvre ton <b>lien perso</b> (touche ton prénom, puis 🔗, sur ton autre appareil) ou demande-le à l'admin."}
function openDlg(){adding=false;renderAcc();renderProf();showPris(false);$("nnom").value="";$("nhint").className="hint";$("nhint").textContent="";$("dlgerr").textContent="";openD(dlg);
 if(!comptes.length)setTimeout(()=>$("nnom").focus(),60)}
function done(cle,nom,j){const autre=comptes.some(c=>c.cle!==cle);addCompte(cle,nom,j);pushSync(true);closeD(dlg);render();baseMsg();toast(autre?"C'est au tour de "+nom+" ! Pour changer de personne, touche le prénom en haut.":"Bonjour "+nom+" !");if(after){const a=after;after=null;apply(a[0],a[1],a[2])}}
dlg.addEventListener("close",()=>{if(!cur())after=null});
$("acclist").addEventListener("click",e=>{
 const p=e.target.closest("[data-pick]"),o=e.target.closest("[data-out]");
 if(p){actif=p.dataset.pick;saveComptes();closeD(dlg);render();baseMsg()}
 if(o){pushQuitte(o.dataset.out);logout(o.dataset.out);renderAcc();showPris(false)}
});
$("me").onclick=openDlg;

// ---------- profil facultatif (anniversaire, e-mail) ----------
$("pjour").innerHTML='<option value="">Jour</option>'+Array.from({length:31},(_,i)=>`<option value="${pad(i+1)}">${i+1}</option>`).join("");
$("pmois").innerHTML='<option value="">Mois</option>'+MOISL.map((m,i)=>`<option value="${pad(i+1)}">${m}</option>`).join("");
$("pabs").innerHTML=(()=>{const d=Object.keys(CREN).map(Number);return `<option value="">${d.length>1?"Je viens le "+d.map(k=>JOURS[k]).join(" et le "):"Pas d'absence régulière"}</option>`+d.map(k=>`<option value="${k}">Jamais le ${JOURS[k]}</option>`).join("")})();
// « Mes jours de volley » : boutons bien visibles qui pilotent le select caché #pabs (absence récurrente), enregistrés tout de suite
const pjsRender=()=>{const v=$("pabs").value;$("pjs").querySelectorAll("button").forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.v===v)))};
$("pjs").innerHTML=(()=>{const d=Object.keys(CREN).map(Number),M=k=>JOURS[k][0].toUpperCase()+JOURS[k].slice(1);
 if(d.length<2)return "";
 return `<button type="button" data-v="">${M(d[0])+d.slice(1).map(k=>(d.length>2?", ":" et ")+JOURS[k]).join("")}</button>`+(d.length===2?d.map((k,i)=>`<button type="button" data-v="${d[1-i]}">${M(k)} seulement</button>`):d.map(k=>`<button type="button" data-v="${k}">Jamais le ${JOURS[k]}</button>`)).join("")})();
$("pjs").closest(".pjrs").hidden=!$("pjs").children.length;
$("pjs").onclick=e=>{const b=e.target.closest("button");if(!b||$("pabs").value===b.dataset.v)return;$("pabs").value=b.dataset.v;pjsRender();saveProf(false)};
let profCle="",rapInit=false;
// case « rappel par e-mail » : visible seulement quand un e-mail est saisi ; cochée d'office pour un nouvel e-mail
// (rappel de service pour un membre, arrêt en 1 clic) ; un refus déjà enregistré (e-mail connu, case décochée) est respecté.
let rapSaved=false;
const rapShow=()=>{const v=!!$("pmail").value.trim(),h=$("praplbl").hidden;$("praplbl").hidden=!v;if(v&&h&&!rapSaved)$("prap").checked=true};
$("pmail").addEventListener("input",rapShow);
function renderProf(){
 const c=cur();$("prof").hidden=!c;if(!c)return;profCle=c.cle;
 const P=D.get("vb_prof_"+c.cle,{});$("profnom").textContent=c.nom;
 $("pjour").value=P.anniv?P.anniv.slice(3):"";$("pmois").value=P.anniv?P.anniv.slice(0,2):"";$("pmail").value=P.email||"";$("pabs").value=P.absent==null?"":String(P.absent);pjsRender();
 rapInit=!!(P.email&&P.rappel);rapSaved=!!P.email;$("prap").checked=rapInit||!P.email;rapShow();
 $("perr2").textContent="";$("perr2").className="hint";$("psave").disabled=true;renShow(false);lienShow(false)}
// lien perso : ouvrir son compte sur un autre appareil (ordinateur, tablette…)
const lienDe=j=>siteUrl()+"?moi="+j;
async function copier(t,ok){try{await navigator.clipboard.writeText(t);toast(ok)}catch(e){toast("Copie impossible : appuie longuement sur le lien pour le copier.","err",5000)}}
function lienShow(on){$("lienbox").hidden=!on;$("plien").setAttribute("aria-expanded",String(on));if(on){const c=cur();$("lienurl").value=c&&c.j?lienDe(c.j):"Chargement…";
 if(c&&!c.j)cleDe(c).then(j=>{if(j&&!$("lienbox").hidden)$("lienurl").value=lienDe(j)},()=>{$("lienurl").value=RESEAU})}}
$("plien").onclick=()=>lienShow($("lienbox").hidden);
$("lshare").onclick=async()=>{const c=cur();if(!c||!c.j)return;const u=lienDe(c.j),t="Mon lien perso "+CLUB+" (à ne donner à personne) :";
 if(navigator.share){try{await navigator.share({title:CLUB,text:t,url:u})}catch(e){}return}
 window.open("https://wa.me/?text="+encodeURIComponent(t+" "+u),"_blank","noopener")};
$("lcopy").onclick=()=>{const c=cur();if(c&&c.j)copier(lienDe(c.j),"Lien copié : ouvre-le sur ton autre appareil.")};
const profDirty=()=>{$("psave").disabled=false;$("perr2").textContent=""};
$("pform").addEventListener("input",profDirty);$("pform").addEventListener("change",profDirty);
$("pinfo").onclick=()=>{const h=$("phint"),o=h.hidden;h.hidden=!o;$("pinfo").setAttribute("aria-expanded",String(o))};
async function saveProf(silent){
 const cle=profCle,c=comptes.find(x=>x.cle===cle);if(!c)return;
 const j=$("pjour").value,m=$("pmois").value,mail=$("pmail").value.trim(),absent=$("pabs").value===""?null:+$("pabs").value,
  ok=t=>{if(silent)toast(t);else{$("perr2").className="hint ok";$("perr2").textContent=t}},
  ko=t=>{if(silent)toast("Infos non enregistrées : "+t);else{$("perr2").className="hint ko";$("perr2").textContent=t}};
 if(!!j!==!!m)return ko("choisis le jour et le mois.");
 if(j&&+j>new Date(2024,+m,0).getDate())return ko("cette date n'existe pas.");
 if(mail&&!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(mail))return ko("e-mail invalide.");
 const anniv=j?m+"-"+j:"",rappel=!!mail&&$("prap").checked;$("psave").disabled=true;
 try{const j=await cleDe(c);if(!j){$("psave").disabled=false;return}
  const r=await api.profil(j,mail,anniv,absent,!mail?false:rappel!==rapInit?rappel:null);
  if(r&&r.ok){D.put("vb_prof_"+cle,{email:mail,anniv,absent,rappel});if(cle===profCle){rapInit=rappel;rapSaved=!!mail}ok(anniv||mail||absent!=null?"Enregistré, merci !":"Infos effacées.");annivs=annivs.filter(a=>a.nom!==c.nom);if(anniv)annivs.push({nom:c.nom,anniv});absR=absR.filter(a=>a.cle!==cle);if(absent!=null)absR.push({cle,nom:c.nom,jour:absent});render()}
  else{$("psave").disabled=false;if(r&&r.erreur==="JETON")perdu(c,"JETON");else ko("données invalides.")}}
 catch(err){$("psave").disabled=false;ko(err&&(err.code==="PGRST202"||err.code==="42883")?AERR.MAJ:RESEAU)}}
$("pform").addEventListener("submit",e=>{e.preventDefault();saveProf(false)});
// fermeture avec une modification non enregistrée : on enregistre quand même
dlg.addEventListener("close",()=>{if(!$("psave").disabled&&!$("prof").hidden)saveProf(true)});
// changer son propre prénom (ex. doublon « Carlos » → « Carlos L. ») : réponses et infos gardées
function renShow(on){$("rnform").hidden=!on;$("pren").setAttribute("aria-expanded",String(on));
 if(on){const c=cur();$("rnnom").value=c?c.nom:"";$("rnerr").className="hint";$("rnerr").textContent="Tes réponses, ton anniversaire et ton e-mail sont gardés.";$("rnnom").focus();$("rnnom").select()}}
$("pren").onclick=()=>renShow($("rnform").hidden);
$("rnno").onclick=()=>renShow(false);
$("rnform").addEventListener("submit",async e=>{
 e.preventDefault();const c=cur();if(!c)return;
 const nom=normNom($("rnnom").value),h=$("rnerr"),b=$("rnok"),ko=t=>{h.className="hint ko";h.textContent=t};
 if(!nom||nom.length>40)return ko("Indique un prénom (40 caractères au plus).");
 if(nom===c.nom)return renShow(false);
 b.disabled=true;
 try{const j=await cleDe(c);if(!j)return;const r=await api.renommer(j,nom);
  if(r&&r.ok){renLocal(c.cle,String(r.cle),String(r.nom));renShow(false);$("profnom").textContent=r.nom;renderAccList();toast("C'est fait : ton nom est maintenant « "+r.nom+" ».")}
  else if(r&&r.erreur==="JETON")perdu(c,"JETON");else ko(AERR[r&&r.erreur]||"Erreur.")}
 catch(err){ko(err&&(err.code==="PGRST202"||err.code==="42883")?AERR.MAJ:RESEAU)}
 finally{b.disabled=false}});
$("addrow").onclick=()=>{adding=true;$("addrow").hidden=true;showPris(false);$("nnom").focus()};
let busy=false;
$("fnom").addEventListener("submit",async e=>{
 e.preventDefault();const nom=normNom($("nnom").value),cle=cleOf(nom);$("dlgerr").textContent="";
 if(!nom||nom.length>40){$("dlgerr").textContent="Indique un prénom (40 caractères au plus).";return}
 if(busy)return;busy=true;
 try{const k=jetLoc()[cle],m=k&&await api.lien(k);
  if(m&&m.ok){done(String(m.cle),String(m.nom),k);return}
  const r=await api.inscrire(nom);
  // nouvelle inscription (ex. après « Retirer » par l'admin) : on oublie le profil gardé sur l'appareil
  if(r&&r.ok){D.del("vb_prof_"+String(r.cle));if(k){const J=jetLoc();delete J[cle];D.put("vb_jet",J)}done(String(r.cle),String(r.nom),String(r.jeton))}
  else if(r&&r.erreur==="PRIS"){showPris(true,(await api.nomDe(cle))||nom);$("autre").focus()}
  else $("dlgerr").textContent=AERR[r&&r.erreur]||"Erreur."}
 catch(err){$("dlgerr").textContent=err&&(err.code==="PGRST202"||err.code==="42883")?AERR.MAJ:RESEAU}
 finally{busy=false}
});
$("autre").onclick=()=>{const n=prisNom;showPris(false);$("nnom").value=n+" ";$("nhint").className="hint";$("nhint").textContent="Ajoute l'initiale de ton nom, puis Continuer.";$("nnom").focus()};
let chk=0,chkT;
$("nnom").addEventListener("input",()=>{
 clearTimeout(chkT);const nom=normNom($("nnom").value),h=$("nhint"),my=++chk;
 if(!nom){h.className="hint";h.textContent="";return}
 chkT=setTimeout(async()=>{try{const pris=await api.existe(cleOf(nom));if(my!==chk)return;const moi=pris&&jetLoc()[cleOf(nom)];h.className="hint "+(pris&&!moi?"ko":"ok");h.textContent=moi?"C'est toi : touche Continuer.":pris?"Déjà pris : ajoute l'initiale de ton nom (ex. « "+nom+" M. »).":"Ce nom est disponible."}catch(e){}},350);
});

// ---------- itinéraire (Android, iPhone, ordinateur) ----------
const ua=navigator.userAgent||"",isIOS=/iPad|iPhone|iPod/.test(ua)||(navigator.platform==="MacIntel"&&navigator.maxTouchPoints>1),isAndroid=/Android/i.test(ua);
const nav=isIOS?(/CriOS|FxiOS|EdgiOS|OPiOS/.test(ua)?"iosautre":"safari"):navigator.brave?"brave":/SamsungBrowser/.test(ua)?"samsung":/Firefox|FxiOS/.test(ua)?"firefox":/EdgA?\//.test(ua)?"edge":/OPR\//.test(ua)?"opera":"chrome";
const NAVN={safari:"Safari",iosautre:"ce navigateur",brave:"Brave",samsung:"Samsung Internet",firefox:"Firefox",edge:"Edge",opera:"Opera",chrome:"Chrome"};
let bip=null; // invite d'installation native (beforeinstallprompt), voir « aide guidée »
const dest=LIEU.lat!=null&&LIEU.lon!=null?LIEU.lat+","+LIEU.lon:LIEU.adresse; // adresse seule (avec numéro) : le nom du collège égarait les GPS
const ICO='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M3 11l18-8-8 18-2-8z"/></svg>';
function mapsLinks(){
 const q=encodeURIComponent(dest);
 const g={t:"Google Maps",u:"https://www.google.com/maps/dir/?api=1&destination="+q};
 const w={t:"Waze",u:LIEU.lat!=null&&LIEU.lon!=null?"https://waze.com/ul?ll="+q+"&navigate=yes":"https://waze.com/ul?q="+q+"&navigate=yes"};
 const ap={t:"Plans (Apple)",u:"https://maps.apple.com/?daddr="+q+"&dirflg=d"};
 const an={t:"Choisir une appli GPS",u:"geo:0,0?q="+q};
 return isIOS?[ap,g,w]:isAndroid?[g,w,an]:[g,w,ap]}
$("lieunom").textContent=LIEU.nom;
$("club").textContent=CLUB;
const hab=Object.keys(CREN).map(Number).sort((a,b)=>((a+6)%7)-((b+6)%7));
const memes=hab.every(d=>CREN[d][0]===CREN[hab[0]][0]&&CREN[d][1]===CREN[hab[0]][1]);
$("horaires").textContent=hab.length?(memes?hab.map(d=>J3[d]).join(" & ")+" "+hh(CREN[hab[0]][0])+"–"+hh(CREN[hab[0]][1]):hab.map(d=>J3[d]+" "+hh(CREN[d][0])+"–"+hh(CREN[d][1])).join(" · ")):"";
$("go").onclick=()=>{
 $("madr").textContent=LIEU.nom+" — "+LIEU.adresse;
 $("maps").innerHTML=mapsLinks().map((l,i)=>`<a class="btn${i?" ghost":""}" href="${esc(l.u)}" target="_blank" rel="noopener">${ICO}${esc(l.t)}</a>`).join("");
 openD($("mdlg"))};

// ---------- partage WhatsApp ----------
const siteUrl=()=>location.href.split("#")[0].split("?")[0];
const jourH=x=>fmtLong(x.s).replace(/^./,c=>c.toUpperCase())+(x.r?" · "+hhs(x.r[0])+"–"+hhs(x.r[1]):"");
// présents, nombre d'absents, sans-réponse (inscrits ayant répondu ce mois-ci ou inscrits depuis moins de 60 jours)
function bilan(s){
 const R=byDay()[s]||[],ab=absDe(s,R),yes=R.filter(r=>r.statut==="y").map(r=>r.nom),no=R.filter(r=>r.statut==="n").length+ab.length;
 let sans=[];
 if(jAll)try{const vu=new Set(rows.map(r=>r.cle)),lim=iso(new Date(Date.now()-60*864e5)),dit=new Set(R.map(r=>r.cle).concat(ab.map(a=>a.cle)));
  sans=jAll.filter(j=>!dit.has(j.cle)&&(vu.has(j.cle)||String(j.cree||"").slice(0,10)>=lim)).map(j=>String(j.nom)).sort((a,b)=>a.localeCompare(b,"fr"))}catch(e){}
 return {yes,no,sans}}
function shareTxt(x){
 const s=x.s,{yes,no,sans}=bilan(s),an=annivDe(s);
 return "🏐 "+CLUB+" · "+jourH(x)+"\n✅ "+yes.length+" présent"+(yes.length>1?"s":"")+(yes.length?" : "+yes.join(", "):"")+(no?" · ❌ "+no+" absent"+(no>1?"s":""):"")+(sans.length?"\n⏳ "+sans.length+" sans réponse : "+sans.join(", "):"")+(an.length?"\n🎂 On fête l'anniversaire de "+an.join(", ")+" !":"")+"\nRéponds ici 👉 "+siteUrl()}
async function share(s){
 const x=mois().find(y=>y.s===s);if(!x)return;
 const txt=shareTxt(x);
 if(navigator.share){try{await navigator.share({text:txt});return}catch(e){if(e&&e.name==="AbortError")return}}
 window.open("https://wa.me/?text="+encodeURIComponent(txt),"_blank","noopener");
}

// ---------- clics dans la liste ----------
$("list").addEventListener("click",e=>{
 const b=e.target.closest("button");if(!b||b.disabled)return;
 if(b.dataset.edit){openEdit(b.dataset.edit);return}
 if(b.dataset.resp){openEdit(b.dataset.resp);return}
 if(b.dataset.open){const s=b.dataset.open;open.has(s)?open.delete(s):open.add(s);render();return}
 if(b.dataset.k)apply([b.dataset.k],b.dataset.v,true);
});
document.addEventListener("click",e=>{
 const b=e.target.closest("button");if(!b)return;
 if(b.id==="share")share(b.dataset.s);
 if(b.dataset.allv){const now=new Date(),c=cur(),by=byDay();if(!c){openDlg();return}
  const L=mois().filter(x=>x.on&&x.end>now&&!absJ(c.cle,x.s)&&!(by[x.s]||[]).some(r=>r.cle===c.cle)).map(x=>x.s);if(L.length)apply(L,b.dataset.allv,false)}
});
let moved=false;
const go=(y,m)=>{moved=true;const d=new Date(y,m,1);view={y:d.getFullYear(),m:d.getMonth()};rows=[];mods={};ready=false;open.clear();showPast=false;render();return load()};
$("prev").onclick=()=>go(view.y,view.m-1);
$("next").onclick=()=>go(view.y,view.m+1);
$("today").onclick=()=>{const p=moisProchain();go(p.y,p.m)};
document.addEventListener("keydown",e=>{if(e.target.matches("input,select,textarea")||document.querySelector("dialog[open]"))return;if(e.key==="ArrowLeft")$("prev").click();if(e.key==="ArrowRight")$("next").click()});
// balayage gauche/droite pour changer de mois
let tx=null,ty=0;
$("list").addEventListener("touchstart",e=>{const t=e.touches[0];tx=t.clientX;ty=t.clientY},{passive:true});
$("list").addEventListener("touchend",e=>{if(tx==null)return;const t=e.changedTouches[0],dx=t.clientX-tx,dy=t.clientY-ty;tx=null;if(Math.abs(dx)>70&&Math.abs(dx)>2*Math.abs(dy))(dx<0?$("next"):$("prev")).click()},{passive:true});

// ---------- administrateur ----------
const AERR={CODE:"Code administrateur incorrect.",BLOQUE:"Trop d'essais incorrects. Réessaie dans 15 minutes.",PAS_DE_CODE:"Aucun code administrateur n'est encore défini dans Supabase.",INVALIDE:"Données invalides.",INCONNU:"Ce joueur n'est plus inscrit.",JETON:"Cet appareil n'est plus reconnu : demande ton lien perso à l'admin.",PRIS:"Ce nom est déjà pris : ajoute par exemple l'initiale du nom de famille (ex. Carlos L.).",MAJ:"Fonction absente de la base : exécute la mise à jour SQL (voir README)."};
const adlg=$("adlg"),edlg=$("edlg"),pdlg=$("pdlg"),vdlg=$("vdlg"),xdlg=$("xdlg");
function quitAdmin(){admin="";store.set("vb_admin","");closeD(xdlg);render();baseMsg()}
$("admbtn").onclick=()=>{if(admin){openD(xdlg);return}$("acode").value="";$("aerr").textContent="";openD(adlg);setTimeout(()=>$("acode").focus(),60)};
$("admquit").onclick=quitAdmin;
// « ‹ » des sous-fenêtres : retour au menu Administration (ou à la séance pour un message ouvert depuis ✎)
document.addEventListener("click",e=>{const b=e.target.closest("[data-back]");if(!b)return;const d=b.closest("dialog");closeD(d);if(!(d===wdlg&&wFrom))openD(xdlg)});
$("aform").addEventListener("submit",async e=>{
 e.preventDefault();const code=$("acode").value.trim();if(!code)return;
 try{const r=await api.adminLogin(code);if(r&&r.ok){admin=code;store.set("vb_admin",code);closeD(adlg);render();baseMsg();toast("Mode admin activé")}else $("aerr").textContent=AERR[r&&r.erreur]||"Erreur."}
 catch(err){$("aerr").textContent=RESEAU}
});
const HOURS=[];for(let h=8;h<=23.5;h+=0.5)HOURS.push(h);
$("edeb").innerHTML=HOURS.slice(0,-1).map(h=>`<option value="${h}">${hhs(h)}</option>`).join("");
$("efin").innerHTML=HOURS.slice(1).map(h=>`<option value="${h}">${hhs(h)}</option>`).join("");
let eDay=null,eAdd=false,eInit="",eBusy=false;
// séances accessibles avec ‹ › (les jours de vacances non modifiés sont sautés)
const eNav=()=>mois().filter(x=>x.s===eDay||!(x.kind==="vac"&&!x.mod));
function eState(){const n=$("enote").value.trim();return JSON.stringify($("eon").checked?[1,+$("edeb").value,+$("efin").value,n]:[0,n])}
function eSync(){
 const s=$("ejour").value||eDay;if(!s)return;
 const c=calendrier(s);
 $("ecal").textContent="Calendrier normal : "+(c.on?"séance "+hhs(c.r[0])+" – "+hhs(c.r[1]):c.why.replace(/^./,m=>m.toLowerCase()))+".";
 $("ehrs").hidden=!$("eon").checked;
 $("esave").disabled=!eAdd&&eState()===eInit;
}
function eForm(show){$("eform").hidden=!show;$("etog").setAttribute("aria-expanded",String(show));$("etog").textContent=show?"Fermer":"Modifier"}
function eShow(s){
 eDay=eAdd?null:s;
 const o=mods[s],c=calendrier(s),x=eAdd?null:mois().find(y=>y.s===s);
 const on=o?!o.annulee:(eAdd||c.on),r=o&&!o.annulee&&o.debut!=null?[o.debut,o.fin]:(c.r||[17.5,19.5]);
 $("eon").checked=on;$("eoff").checked=!on;$("edeb").value=r[0];$("efin").value=r[1];$("enote").value=o&&o.note||"";
 $("ejourbox").hidden=!eAdd;$("ereset").hidden=eAdd||!o;
 $("edt").textContent=eAdd?"Ajouter une séance":fmtCourt(s).replace(/^./,m=>m.toUpperCase());
 $("eprev").hidden=$("enext").hidden=$("ebar").hidden=eAdd;
 $("eerr").textContent="";$("rerr").textContent="";
 const resp=!!(x&&x.on);
 if(x){const p=[];
  if(x.on){p.push(hhs(x.r[0])+" – "+hhs(x.r[1]));if(o&&o.note)p.push(o.note);if(o&&!c.on)p.push("ajoutée");else if(o&&o.debut!=null)p.push("horaire modifié")}
  $("estate").textContent=(x.on?"✅ Séance ":"❌ ")+(x.on?p.join(" · "):x.why)}
 $("etog").hidden=!resp;$("ewa").hidden=!x||x.end<new Date();eForm(eAdd||!resp);
 $("rbox").hidden=!resp;rDay=resp?s:null;rFilt="all";rKeep.clear();$("rsearch").value="";
 eInit=eState();eSync();
 if(resp)renderResp();
}
function openEdit(s){
 eAdd=!s;
 if(eAdd){const d=new Date();d.setDate(d.getDate()+1);s=iso(new Date(Math.max(d,new Date(view.y,view.m,1))))}
 $("ejour").value=s;rPlayers=null;eShow(s);openD(edlg);loadPlayers();
}
async function loadPlayers(){
 try{const J=await api.joueurs();rPlayers=J.map(p=>({cle:String(p.cle),nom:String(p.nom)}));renderResp()}
 catch(e){rPlayers=[];$("rerr").textContent=RESEAU}
}
// ‹ › : séance précédente / suivante, en changeant de mois si besoin
async function eStep(d){
 if(eBusy||eAdd)return;
 const L=eNav(),t=L[L.findIndex(x=>x.s===eDay)+d];
 if(t){eShow(t.s);return}
 eBusy=true;$("eprev").disabled=$("enext").disabled=true;
 try{for(let k=0;k<4;k++){await go(view.y,view.m+d);if(!edlg.open)return;
   const M=mois().filter(x=>!(x.kind==="vac"&&!x.mod));if(M.length){eShow(M[d>0?0:M.length-1].s);return}}}
 finally{eBusy=false;$("eprev").disabled=$("enext").disabled=false}
}
$("eprev").onclick=()=>eStep(-1);$("enext").onclick=()=>eStep(1);
$("etog").onclick=()=>{eForm($("eform").hidden);if(!$("eform").hidden)$("eon").focus()};
edlg.addEventListener("keydown",e=>{if(e.target.matches("input,select,textarea"))return;if(e.key==="ArrowLeft"){e.preventDefault();eStep(-1)}if(e.key==="ArrowRight"){e.preventDefault();eStep(1)}});
["eon","eoff","edeb","efin"].forEach(i=>$(i).addEventListener("change",eSync));
$("enote").addEventListener("input",eSync);
$("ejour").addEventListener("change",()=>{const s=$("ejour").value;if(/^\d{4}-\d{2}-\d{2}$/.test(s)){const c=calendrier(s);if(c.r){$("edeb").value=c.r[0];$("efin").value=c.r[1]}}eSync()});
async function eSave(fn,s,ok){
 try{const r=await fn();
  if(r&&r.ok){const d=parse(s);
   if(d.getFullYear()!==view.y||d.getMonth()!==view.m)await go(d.getFullYear(),d.getMonth());else await load();
   toast(ok);if(edlg.open){eAdd=false;eShow(s)}return}
  $("eerr").textContent=AERR[r&&r.erreur]||"Erreur.";if(r&&r.erreur==="CODE"){closeD(edlg);quitAdmin()}}
 catch(err){$("eerr").textContent=RESEAU}
}
$("addbtn").onclick=()=>openEdit(null);
$("ewa").onclick=()=>{if(eDay)openWa(eDay,null,true)};
$("eform").addEventListener("submit",e=>{
 e.preventDefault();
 const s=$("ejour").value||eDay;if(!/^\d{4}-\d{2}-\d{2}$/.test(s||"")){$("eerr").textContent="Choisis une date.";return}
 const c=calendrier(s),on=$("eon").checked,note=$("enote").value.trim().slice(0,60);
 let deb=null,fin=null;
 if(on){deb=+$("edeb").value;fin=+$("efin").value;if(!(fin>deb)){$("eerr").textContent="L'heure de fin doit être après l'heure de début.";return}
  if(c.r&&deb===c.r[0]&&fin===c.r[1]){deb=null;fin=null}}
 const okt=on?"Séance enregistrée":"Séance annulée";
 if(on===c.on&&deb==null&&!note){eSave(()=>api.adminReset(admin,s),s,okt);return}
 if(!on&&!c.on&&!note){eSave(()=>api.adminReset(admin,s),s,okt);return}
 eSave(()=>api.adminSet(admin,s,!on,deb,fin,note||null),s,okt);
});
$("ereset").onclick=()=>{const s=eDay;if(s)eSave(()=>api.adminReset(admin,s),s,"Calendrier normal rétabli")};

// message au groupe WhatsApp : texte prérempli envoyé depuis le WhatsApp de l'admin (lien officiel wa.me, aucun robot)
const wdlg=$("wdlg"),GROUPE=CFG.groupeWhatsApp||"";
let wKind="relance",wS=null,wFrom=false;
function wSeances(){const now=new Date();return mois().filter(x=>(x.on||x.kind==="ann")&&x.end>now)}
function wTexte(){
 const x=mois().find(y=>y.s===wS),url=siteUrl();
 if(wKind==="libre"||!x)return store.get("vb_walibre")||"";
 const d="*"+jourH(x)+"*",o=mods[x.s]||{},note=o.note||"";
 if(wKind==="point")return shareTxt(x);
 if(wKind==="relance"){const {yes,no,sans}=bilan(x.s);
  return "🏐 "+d+"\n✅ "+yes.length+" oui · ❌ "+no+" non"+(sans.length?"\n⏳ Pas encore répondu : "+sans.join(", "):"")+"\nUn petit clic pour qu'on sache qui vient, même un Non nous aide 🙏\n👉 "+url}
 if(wKind==="annul"){const nx=mois().find(y=>y.on&&y.s>x.s);
  return "❌ *Séance annulée : "+fmtLong(x.s)+"*"+(note?" ("+note+")":"")+"\nDésolé pour le contretemps !"+(nx?"\nProchaine séance : "+jourH(nx).replace(/^./,c=>c.toLowerCase())+".":"")+"\n👉 "+url}
 return "⚠️ *Changement : "+fmtLong(x.s)+"*"+(x.r?", séance de "+hhs(x.r[0])+" à "+hhs(x.r[1]):"")+(note?" · "+note:"")+".\nDites-nous si vous venez 👉 "+url}
function wRender(regen){
 const L=wSeances();
 if(!L.some(x=>x.s===wS))wS=L.length?L[0].s:null;
 $("wsbox").hidden=!L.length;
 $("wsel").innerHTML=L.map(x=>`<option value="${x.s}"${x.s===wS?" selected":""}>${esc((x.on?"":"❌ ")+jourH(x))}</option>`).join("");
 if(!wS)wKind="libre";
 $("wkind").querySelectorAll("button").forEach(b=>{b.setAttribute("aria-pressed",String(b.dataset.w===wKind));b.disabled=!wS&&b.dataset.w!=="libre"});
 if(regen)$("wtxt").value=wTexte();
 $("wtxt").placeholder=wKind==="libre"?"Ton message au groupe…":"";
 $("whint").textContent="WhatsApp s'ouvre avec ce message : choisis le groupe"+(GROUPE?" « "+GROUPE+" »":"")+" puis Envoyer. Il part de ton compte, sans robot."+(wS?"":" (Aucune séance à venir ce mois-ci : change de mois pour un message de séance.)")}
function openWa(s,kind,fromEdit){
 wS=s||null;wFrom=!!fromEdit;
 wdlg.querySelector("[data-back]").setAttribute("aria-label",wFrom?"Retour à la séance":"Retour au menu Administration");
 if(kind)wKind=kind;
 else if(s){const x=mois().find(y=>y.s===s);wKind=x&&!x.on?"annul":(mods[s]&&mods[s].debut!=null)?"horaire":"relance"}
 if(!s&&!wSeances().length)wKind="libre";
 wRender(true);closeD(xdlg);openD(wdlg);
 if(!jAll)api.joueurs().then(J=>{jAll=J;if(wdlg.open&&wKind!=="libre")wRender(true)},()=>{})}
$("admwa").onclick=()=>openWa(null,"relance");
$("wsel").onchange=e=>{wS=e.target.value;wRender(true)};
$("wkind").addEventListener("click",e=>{const b=e.target.closest("button[data-w]");if(!b||b.disabled)return;wKind=b.dataset.w;wRender(true);if(wKind==="libre")$("wtxt").focus()});
$("wtxt").addEventListener("input",()=>{if(wKind==="libre")store.set("vb_walibre",$("wtxt").value)});
$("wsend").onclick=()=>{const t=$("wtxt").value.trim();if(!t){toast("Écris d'abord un message.","err");return}
 window.open("https://wa.me/?text="+encodeURIComponent(t),"_blank","noopener")};
$("wcopy").onclick=async()=>{const t=$("wtxt").value.trim();if(!t)return;
 try{await navigator.clipboard.writeText(t);toast("Message copié : colle-le dans le groupe")}catch(e){$("wtxt").select();toast("Sélectionné : copie-le avec ton téléphone","err")}};

// joueurs
let pList=[],pAct=null,pLink="",pNew=false;   // pAct = {cle, m:"ren"|"del"|"lien"} : panneau ouvert sous un joueur
function adminErr(el,r){el.textContent=AERR[r&&r.erreur]||"Erreur.";if(r&&r.erreur==="CODE")quitAdmin()}
function renderPlayers(){
 const q=cleOf($("psearch").value),L=pList.filter(p=>!q||p.cle.indexOf(q)>=0);
 $("pdt").textContent="Joueurs ("+pList.length+")";
 $("plist").innerHTML=L.length?L.map(p=>{const a=pAct&&pAct.cle===p.cle?pAct.m:"",n=esc(p.nom),c=esc(p.cle);
  return `<div class="prow${a?" on":""}"><div class="ph"><span>${n}</span><button type="button" class="pren" data-lien="${c}" aria-expanded="${a==="lien"}" aria-label="Lien perso de ${n}" title="Lien perso (à lui renvoyer)">🔗</button><button type="button" class="pren" data-ren="${c}" aria-expanded="${a==="ren"}" aria-label="Renommer ${n}" title="Renommer">✎</button><button type="button" class="pdel" data-del="${c}" aria-expanded="${a==="del"}">Retirer</button></div>`+
  (a==="ren"?`<form class="pact" data-f="ren" novalidate><label>Nouveau nom<input class="pnn" maxlength="40" autocomplete="off" autocapitalize="words" enterkeyhint="done" value="${n}"></label><p class="hint" data-err>Réponses, anniversaire, e-mail et rappels sont gardés ; son téléphone affichera le nouveau nom.</p><div class="pab"><button class="btn" type="submit">Renommer</button><button class="btn ghost" type="button" data-cancel>Annuler</button></div></form>`
  :a==="del"?`<form class="pact" data-f="del" novalidate><p>Retirer <b>${n}</b> de la liste des joueurs ?</p><ul class="hint"><li>son prénom redevient libre pour quelqu'un d'autre ;</li><li>ses infos sont effacées (anniversaire, e-mail, absence régulière, rappels) ;</li><li>ses réponses restent affichées, sauf si tu coches la case.</li></ul><label class="chk"><input type="checkbox" class="prep"> Supprimer aussi ses réponses</label><p class="hint ko" data-err></p><div class="pab"><button class="btn red" type="submit">Retirer ${n}</button><button class="btn ghost" type="button" data-cancel>Annuler</button></div></form>`
  :a==="lien"?`<div class="pact" data-f="lien"><p>Lien perso de <b>${n}</b> : envoie-le-lui <b>en privé</b> (jamais dans le groupe). En l'ouvrant, son appareil répond en son nom.</p><input class="plink" readonly value="${esc(pLink||"Chargement…")}" aria-label="Lien perso de ${n}"><div class="pab"><button class="btn" type="button" data-lcopy${pLink?"":" disabled"}>Copier</button><button class="btn ghost" type="button" data-lwa${pLink?"":" disabled"}>WhatsApp</button></div><button class="lnk" type="button" data-lnew>${pNew?"Confirmer : nouveau lien (l'ancien et ses appareils déjà connectés ne marcheront plus)":"Lien perdu ou donné par erreur ? Changer le lien"}</button><p class="hint ko" data-err></p></div>`:"")+`</div>`}).join(""):'<p class="hint">Aucun nom.</p>';
 const f=$("plist").querySelector(".pact");if(f){const i=f.querySelector(".pnn"),x=f.querySelector("[data-cancel]");if(i){i.focus();i.select()}else if(x)x.focus()}
}
$("admjou").onclick=async()=>{
 closeD(xdlg);$("pprofbox").hidden=true;pAct=null;$("psearch").value="";$("perr").textContent="";$("plist").innerHTML='<p class="hint">Chargement…</p>';openD(pdlg);
 try{pList=(await api.joueurs()).map(p=>({cle:String(p.cle),nom:String(p.nom)})).sort((a,b)=>a.nom.localeCompare(b.nom,"fr"));renderPlayers()}
 catch(e){$("perr").textContent=RESEAU}
};
$("psearch").addEventListener("input",()=>{pAct=null;renderPlayers()});
$("pprof").onclick=async()=>{
 const box=$("pprofbox");if(!box.hidden){box.hidden=true;return}
 box.hidden=false;box.innerHTML='<p class="hint">Chargement…</p>';
 try{const r=await api.adminProfils(admin);if(!(r&&r.ok)){box.hidden=true;adminErr($("perr"),r);return}
  const L=r.liste||[],mails=L.map(p=>p.email).filter(Boolean),fa=a=>a?(+a.slice(3))+" "+MOISL[+a.slice(0,2)-1]:"";
  box.innerHTML=L.length?`<table>${L.map(p=>`<tr><td>${esc(p.nom)}</td><td>${esc(fa(p.anniv))}</td><td>${esc(p.email||"")}</td></tr>`).join("")}</table>${mails.length?`<button class="mini" type="button" id="pcopy">Copier les e-mails (${mails.length})</button>`:""}`:'<p class="hint">Aucun joueur n\'a encore renseigné ces infos.</p>';
  const cp=$("pcopy");if(cp)cp.onclick=async()=>{try{await navigator.clipboard.writeText(mails.join(", "));toast("E-mails copiés")}catch(e){toast("Copie impossible")}}}
 catch(e){box.hidden=true;$("perr").textContent=e&&(e.code==="PGRST202"||e.code==="42883")?AERR.MAJ:RESEAU}
};
$("plist").addEventListener("click",e=>{
 const r=e.target.closest("[data-ren]"),d=e.target.closest("[data-del]"),l=e.target.closest("[data-lien]"),nw=e.target.closest("[data-lnew]");
 if(e.target.closest("[data-cancel]")){pAct=null;renderPlayers();return}
 if(e.target.closest("[data-lcopy]")&&pLink){copier(pLink,"Lien copié : envoie-le en privé.");return}
 if(e.target.closest("[data-lwa]")&&pLink){const p=pList.find(x=>x.cle===pAct.cle);window.open("https://wa.me/?text="+encodeURIComponent("Bonjour "+(p?p.nom:"")+" ! Ton lien perso pour répondre aux séances de volley (ne le partage pas) : "+pLink),"_blank","noopener");return}
 if(l||nw){const cle=l?l.dataset.lien:pAct.cle;
  if(l&&pAct&&pAct.cle===cle&&pAct.m==="lien"){pAct=null;renderPlayers();return}
  if(nw&&!pNew){pNew=true;renderPlayers();return}
  const neuf=!!nw;pAct={cle,m:"lien"};if(!neuf)pLink="";pNew=false;$("perr").textContent="";renderPlayers();
  api.adminLien(admin,cle,neuf).then(x=>{if(!pAct||pAct.cle!==cle)return;if(x&&x.ok){pLink=lienDe(String(x.jeton));renderPlayers();if(neuf)toast("Nouveau lien créé : envoie-le-lui.")}else{renderPlayers();adminErr($("plist").querySelector("[data-f=lien] [data-err]")||$("perr"),x)}},
   err=>{const el=$("plist").querySelector("[data-f=lien] [data-err]");if(el)el.textContent=err&&(err.code==="PGRST202"||err.code==="42883")?AERR.MAJ:RESEAU});
  return}
 if(!r&&!d)return;const cle=(r||d).dataset[r?"ren":"del"],m=r?"ren":"del";
 pAct=pAct&&pAct.cle===cle&&pAct.m===m?null:{cle,m};$("perr").textContent="";renderPlayers()
});
$("plist").addEventListener("input",e=>{const er=e.target.closest(".pact")&&e.target.closest(".pact").querySelector("[data-f=ren] [data-err]");if(er&&er.classList.contains("ko")){er.className="hint";er.textContent=""}});
$("plist").addEventListener("submit",async e=>{
 e.preventDefault();const f=e.target,p=pAct&&pList.find(x=>x.cle===pAct.cle);if(!p)return;
 const er=f.querySelector("[data-err]"),b=f.querySelector("[type=submit]"),ko=t=>{er.className="hint ko";er.textContent=t},ok=t=>{$("perr").innerHTML='<span class="ok">'+esc(t)+'</span>'};
 if(f.dataset.f==="ren"){const nom=normNom(f.querySelector(".pnn").value);
  if(!nom||nom.length>40)return ko("Indique un nom (40 caractères au plus).");
  if(nom===p.nom){pAct=null;renderPlayers();return}
  b.disabled=true;
  try{const r=await api.adminRenommer(admin,p.cle,nom);
   if(r&&r.ok){const old=p.cle;p.cle=String(r.cle);p.nom=String(r.nom);pList.sort((a,b)=>a.nom.localeCompare(b.nom,"fr"));pAct=null;renderPlayers();ok("Renommé en « "+p.nom+" ».");rPlayers=null;
    if(comptes.some(c=>c.cle===old))renLocal(old,p.cle,p.nom);else load()}
   else{b.disabled=false;adminErr(er,r);er.className="hint ko"}}
  catch(err){b.disabled=false;ko(err&&(err.code==="PGRST202"||err.code==="42883")?AERR.MAJ:RESEAU)}
  return}
 const rep=f.querySelector(".prep").checked;b.disabled=true;
 try{const r=await api.adminSupprJoueur(admin,p.cle,rep);
  if(r&&r.ok){pList=pList.filter(x=>x.cle!==p.cle);pAct=null;renderPlayers();ok("« "+p.nom+" » retiré"+(rep?", réponses supprimées.":", réponses gardées."));rPlayers=null;load()}
  else{b.disabled=false;adminErr(er,r)}}
 catch(err){b.disabled=false;ko(RESEAU)}
});

// réponses des joueurs (dans la fenêtre de la séance)
let rDay=null,rPlayers=null,rBusy=new Set(),rFilt="all",rKeep=new Set();
function rStatut(cle){const r=rows.find(x=>x.cle===cle&&x.jour===rDay);return r?r.statut:absJ(cle,rDay)?"n":""}
function rAll(){
 const L=(rPlayers||[]).slice(),known=new Set(L.map(p=>p.cle));
 rows.filter(r=>r.jour===rDay&&!known.has(r.cle)).forEach(r=>{known.add(r.cle);L.push({cle:r.cle,nom:r.nom,ancien:true})});
 return L.sort((a,b)=>a.nom.localeCompare(b.nom,"fr"))}
function renderResp(){
 if(!rDay)return;
 if(!rPlayers){$("rsum").innerHTML="";$("rlist").innerHTML='<p class="hint">Chargement…</p>';return}
 const P=rAll(),q=cleOf($("rsearch").value),st=p=>rStatut(p.cle)||"z",cnt={all:P.length,y:0,n:0,z:0};
 P.forEach(p=>cnt[st(p)]++);
 $("rsum").innerHTML=[["all","Tous"],["y","Oui"],["n","Non"],["z","Sans réponse"]].map(([k,t])=>`<button type="button" class="f-${k}" data-f="${k}" aria-pressed="${rFilt===k}">${t} <b>${cnt[k]}</b></button>`).join("");
 const L=P.filter(p=>(!q||p.cle.indexOf(q)>=0)&&(rFilt==="all"||st(p)===rFilt||rKeep.has(p.cle)));
 $("rlist").innerHTML=L.length?L.map(p=>{const v=rStatut(p.cle),b=rBusy.has(p.cle)?" disabled":"";
  return `<div class="rrow${v?" s-"+v:""}${b?" busy":""}"><span>${esc(p.nom)}${p.ancien?' <small class="hint">(retiré)</small>':""}</span><div class="seg" role="group" aria-label="Réponse de ${esc(p.nom)}"><button class="y" data-rcle="${esc(p.cle)}" data-v="y" aria-pressed="${v==="y"}"${b}>Oui</button><button class="n" data-rcle="${esc(p.cle)}" data-v="n" aria-pressed="${v==="n"}"${b}>Non</button></div></div>`}).join(""):'<p class="hint">Aucun joueur.</p>';
}
$("rsearch").addEventListener("input",renderResp);
$("rsum").addEventListener("click",e=>{const b=e.target.closest("[data-f]");if(!b)return;rFilt=b.dataset.f;rKeep.clear();renderResp()});
$("rlist").addEventListener("click",async e=>{
 const b=e.target.closest("[data-rcle]");if(!b||b.disabled||!rDay)return;
 const cle=b.dataset.rcle,jour=rDay,p=rAll().find(x=>x.cle===cle);if(!p)return;
 const old=rows.find(r=>r.cle===cle&&r.jour===jour),st=old&&old.statut===b.dataset.v?null:b.dataset.v;
 rows=rows.filter(r=>!(r.cle===cle&&r.jour===jour));if(st)rows.push({cle,nom:old?old.nom:p.nom,jour,statut:st});
 rKeep.add(cle);rBusy.add(cle);$("rerr").textContent="";renderResp();render();
 const fail=t=>{rows=rows.filter(r=>!(r.cle===cle&&r.jour===jour));if(old)rows.push(old);$("rerr").textContent=t;render()};
 try{const r=await api.adminReponse(admin,cle,jour,st);
  if(!(r&&r.ok)){fail(AERR[r&&r.erreur]||"Erreur.");if(r&&r.erreur==="CODE"){closeD(edlg);quitAdmin()}}}
 catch(err){fail(err&&(err.code==="PGRST202"||err.code==="42883")?AERR.MAJ:RESEAU)}
 rBusy.delete(cle);if(edlg.open&&rDay===jour){renderResp();const nb=$("rlist").querySelector(`[data-rcle="${CSS.escape(cle)}"][data-v="${b.dataset.v}"]`);if(nb)nb.focus()}
});
edlg.addEventListener("close",()=>{rDay=null;eDay=null;load()});

// vacances
let vRows=[];
const vValid=r=>/^\d{4}-\d{2}-\d{2}$/.test(r.debut)&&/^\d{4}-\d{2}-\d{2}$/.test(r.fin)&&r.debut<r.fin&&r.nom;
function vRead(){vRows=[].slice.call(document.querySelectorAll("#vlist .vrow")).map(el=>({nom:el.querySelector(".vn").value.trim(),debut:el.querySelector(".vb").value,fin:el.querySelector(".vf").value}))}
function renderVac(){
 $("vlist").innerHTML=vRows.map((r,i)=>`<div class="vrow"><input class="vn" id="vn${i}" value="${esc(r.nom)}" placeholder="Nom (ex. Noël 2027)" maxlength="60" aria-label="Nom de la période"><button class="del" data-vdel="${i}" aria-label="Supprimer la période">×</button><div class="vd"><label><small>Du</small><input type="date" class="vb" value="${esc(r.debut)}"></label><label><small>Reprise</small><input type="date" class="vf" value="${esc(r.fin)}"></label></div></div>`).join("")||'<p class="hint">Aucune période.</p>';
}
$("admvac").onclick=()=>{closeD(xdlg);vRows=VACANCES.map(p=>({nom:p.nom,debut:p.debut,fin:p.fin}));$("verr").textContent="";renderVac();openD(vdlg)};
$("vlist").addEventListener("click",e=>{const b=e.target.closest("[data-vdel]");if(!b)return;vRead();vRows.splice(+b.dataset.vdel,1);renderVac()});
$("vadd").onclick=()=>{vRead();vRows.push({nom:"",debut:"",fin:""});renderVac();$("vn"+(vRows.length-1)).focus()};
const parisDay=ts=>{const f=new Intl.DateTimeFormat("fr-CA",{timeZone:"Europe/Paris",year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(new Date(ts)),g=t=>f.find(x=>x.type===t).value;return g("year")+"-"+g("month")+"-"+g("day")};
$("vofficiel").onclick=async()=>{
 const b=$("vofficiel");b.disabled=true;$("verr").textContent="Récupération…";
 try{
  const since=addD(iso(new Date()),-200);
  const url="https://data.education.gouv.fr/api/explore/v2.1/catalog/datasets/fr-en-calendrier-scolaire/records?where="+encodeURIComponent('zones="Zone A" and end_date>="'+since+'"')+"&select=description,start_date,end_date&limit=100";
  const res=await fetch(url);if(!res.ok)throw new Error(res.status);
  const data=await res.json(),per={};
  (data.results||[]).forEach(r=>{
   const desc=String(r.description||"");if(!r.start_date)return;
   const nom=/toussaint/i.test(desc)?"Toussaint":/no[eë]l/i.test(desc)?"Noël":/hiver/i.test(desc)?"Hiver":/printemps/i.test(desc)?"Printemps":/ascension/i.test(desc)?"Pont de l'Ascension":/[ée]t[ée]/i.test(desc)?"Été":null;
   if(!nom)return;
   const debut=parisDay(r.start_date);let fin=r.end_date?parisDay(r.end_date):debut,note="";
   if(fin<=debut){if(nom==="Été"){fin=debut.slice(0,4)+"-09-01";note=" (reprise à vérifier)"}else{fin=debut;do{fin=addD(fin,1)}while(parse(fin).getDay()!==1)}}
   const k=nom+debut.slice(0,4),c=per[k];
   if(!c||fin>c.fin)per[k]={nom:nom+" "+debut.slice(0,4)+note,debut,fin};
  });
  const off=Object.values(per).sort((a,b)=>a.debut.localeCompare(b.debut));
  if(!off.length)throw new Error("vide");
  vRows=off;renderVac();$("verr").innerHTML='<span class="ok">'+off.length+" périodes récupérées. Vérifie-les puis touche « Enregistrer le calendrier ».</span>";
 }catch(e){$("verr").textContent="Impossible de récupérer les dates officielles. Saisis-les à la main (education.gouv.fr)."}
 b.disabled=false;
};
$("vsave").onclick=async()=>{
 vRead();const L=vRows.filter(r=>r.nom||r.debut||r.fin);
 const bad=L.find(r=>!vValid(r));if(bad){$("verr").textContent="Chaque période doit avoir un nom, un premier jour et une reprise après le premier jour"+(bad.nom?" (« "+bad.nom+" »).":".");return}
 const deb=L.map(r=>r.debut);if(new Set(deb).size!==deb.length){$("verr").textContent="Deux périodes commencent le même jour.";return}
 L.sort((a,b)=>a.debut.localeCompare(b.debut));
 try{const r=await api.adminVacances(admin,L);
  if(r&&r.ok){VACANCES=L;renderCal();render();closeD(vdlg);toast("Calendrier enregistré")}else adminErr($("verr"),r)}
 catch(err){$("verr").textContent=RESEAU}
};
async function loadVac(){try{const L=await api.vacances();if(Array.isArray(L)&&L.length){VACANCES=L.map(p=>({nom:String(p.nom),debut:String(p.debut),fin:String(p.fin)}));renderCal();render()}}catch(e){}}


// ---------- notifications, pastille et raccourcis de l'icône ----------
// Service worker (sw.js) : affiche les rappels envoyés par scripts/relance.mjs, boutons Oui / Non (Android)
// qui répondent sans ouvrir la page (RPC reponse_push). Réglage par téléphone (vb_push), pour tous ses joueurs.
const SW="serviceWorker" in navigator,PUSH=SW&&"PushManager" in window&&"Notification" in window;
const installee=matchMedia("(display-mode: standalone)").matches||navigator.standalone===true;
if(SW){navigator.serviceWorker.register("sw.js").then(()=>pushSync()).catch(()=>{});
 navigator.serviceWorker.addEventListener("message",e=>{if(e.data&&e.data.type==="maj")load()})}
const b64u=t=>{const r=atob((t+"=".repeat((4-t.length%4)%4)).replace(/-/g,"+").replace(/_/g,"/"));return Uint8Array.from(r,c=>c.charCodeAt(0))};
const pushVeut=()=>store.get("vb_push")==="1"&&PUSH&&Notification.permission==="granted";
function pastille(n){if(n==null||!navigator.setAppBadge)return;try{(n?navigator.setAppBadge(n):navigator.clearAppBadge()).catch(()=>{})}catch(e){}}
async function pushSub(creer){const reg=await navigator.serviceWorker.ready;let s=await reg.pushManager.getSubscription();
 if(!s&&creer){const k=await api.pushCle();if(!k)throw new Error("CLE");s=await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:b64u(String(k))})}
 return s}
async function pushInscrire(s,liste){let n=0;const js=s.toJSON();
 for(const c of liste){try{const j=await cleDe(c);if(j){const r=await api.pushAbo(j,js);if(r&&r.ok)n++}}catch(e){}}
 return n}
// réinscrit ce téléphone une fois par jour (ou tout de suite si force) : suit les nouveaux joueurs et un endpoint renouvelé
async function pushSync(force){if(!pushVeut()||!comptes.length)return;
 try{const s=await pushSub(true),jr=iso(new Date());
  if(force||s.endpoint!==store.get("vb_push_ep")||store.get("vb_push_le")!==jr){if(await pushInscrire(s,comptes)){store.set("vb_push_ep",s.endpoint);store.set("vb_push_le",jr)}}}catch(e){}}
function pushQuitte(cle){if(!pushVeut())return;const c=comptes.find(x=>x.cle===cle),j=c&&(c.j||jetLoc()[cle]);
 if(j)pushSub(false).then(s=>s&&api.pushRetire(j,s.endpoint)).catch(()=>{})}
async function pushOn(){
 if(Notification.permission!=="granted"){const p=await Notification.requestPermission();
  if(p!=="granted"){if(p==="denied")aideNotif();else toast("Touche « Autoriser » quand le téléphone le demande.","err",6000);return}}
 try{const s=await pushSub(true);if(!await pushInscrire(s,comptes))throw new Error("ABO");
  store.set("vb_push","1");store.set("vb_push_ep",s.endpoint);store.set("vb_push_le",iso(new Date()));
  (await navigator.serviceWorker.ready).showNotification("🔔 C'est activé !",{body:"Si tu n'as pas répondu à une séance, un rappel arrivera ici avec les boutons Oui / Non.",icon:"icon-192.png",badge:"badge.png",tag:"volley",lang:"fr"}).catch(()=>{});
  toast("Rappels activés sur ce téléphone 🔔")}
 catch(e){if(nav==="brave"&&!isAndroid&&!isIOS&&!(e&&e.message==="CLE")){aideNotif(true);return}
  toast(e&&e.message==="CLE"?"Les notifications ne sont pas encore prêtes. Réessaie dans quelques minutes.":"Activation impossible : vérifie ta connexion et réessaie.","err",7000)}}
async function pushOff(){store.set("vb_push","0");
 try{const s=await pushSub(false);if(s){for(const c of comptes){try{const j=await cleDe(c);if(j)await api.pushRetire(j,s.endpoint)}catch(e){}}await s.unsubscribe()}}catch(e){}
 toast("Plus de rappels sur ce téléphone.")}
// pourquoi l'interrupteur ne peut pas s'activer (null = il peut) : il reste touchable et l'explique
function notifBloque(){
 if(demo)return "Indisponible en mode démonstration.";
 if(isIOS&&!installee)return "Sur iPhone, installe d'abord l'appli : Safari → Partager → Sur l'écran d'accueil, puis ouvre-la depuis son icône.";
 if(!PUSH)return "Ce navigateur ne gère pas les notifications : ouvre le site avec Chrome (Android) ou installe-le sur l'écran d'accueil (iPhone).";
 if(Notification.permission==="denied")return "Notifications bloquées : suis les étapes affichées, puis reviens ici.";
 return null}
function renderNotif(){const row=$("notifrow"),cb=$("notif"),t=$("notifs");if(!row)return;
 row.hidden=!comptes.length||!SW;if(row.hidden)return;
 const bl=notifBloque();cb.disabled=false;cb.checked=!bl&&pushVeut();row.classList.toggle("off",!!bl);
 t.textContent=demo?"Indisponible en mode démonstration"
  :isIOS&&!installee?"iPhone : installe d'abord l'appli sur l'écran d'accueil"
  :!PUSH?"Ce navigateur ne gère pas les notifications"
  :Notification.permission==="denied"?"Bloquées par "+NAVN[nav]+" : touche l'interrupteur, on te montre où les autoriser"
  :cb.checked?"Activé : notification avec Oui / Non si tu n'as pas répondu"+(comptes.length>1?" (pour chaque personne)":"")
  :"Une notification avec Oui / Non si tu n'as pas répondu"}
if($("notif"))$("notif").onchange=async e=>{const cb=e.target,row=$("notifrow"),bl=notifBloque();
 if(bl){cb.checked=false;
  if(!demo&&isIOS&&!installee){aideInstall(true);return}
  if(!demo&&PUSH&&Notification.permission==="denied"){aideNotif();return}
  row.classList.remove("flash");void row.offsetWidth;row.classList.add("flash");$("notifs").textContent=bl;toast(bl,"err",9000);return}
 cb.disabled=true;$("notifs").textContent="Un instant…";
 try{if(cb.checked)await pushOn();else await pushOff()}finally{renderNotif()}};
// ---------- aide guidée : autoriser les notifications, installer l'appli ----------
// navigateur détecté → chemin exact ; fenêtre #hdlg unique (titre, étapes numérotées, bouton)
const SITE="<b>"+esc(location.host||"ce site")+"</b>";
let hOk=null;
function aide(t,intro,steps,note,ok,fn){$("hdt").textContent=t;$("hintro").innerHTML=intro;$("hsteps").innerHTML=steps.map(x=>"<li><span>"+x+"</span></li>").join("");
 $("hnote").innerHTML=note||"";$("hnote").hidden=!note;$("hok").textContent=ok;hOk=fn||null;openD($("hdlg"))}
$("hok").onclick=()=>{closeD($("hdlg"));const f=hOk;hOk=null;if(f)f()};
let hNotif=false;
function aideNotif(gpush){hNotif=true;const N=NAVN[nav],mob=isAndroid||isIOS;let st;
 if(gpush)st=["Dans Brave, ouvre <b>⋮ → Paramètres → Confidentialité et sécurité</b>","Active <b>Utiliser les services Google pour la messagerie push</b>","Redémarre Brave, reviens ici et réactive le rappel"];
 else if(installee&&nav==="chrome"&&isAndroid)st=["Appui long sur l'icône <b>Volley AJT</b> de l'écran d'accueil","Touche <b>ⓘ</b> (Infos sur l'appli) → <b>Notifications</b>","Active <b>Autoriser les notifications</b>, puis reviens ici"];
 else if(!mob)st=["Clique sur l'icône à gauche de l'adresse (cadenas ou réglages)","<b>Notifications</b> → <b>Autoriser</b>","Recharge la page si besoin"];
 else{const debut=installee?["Ouvre l'appli <b>"+N+"</b> (le navigateur, pas Volley AJT)"]:[];
  st=debut.concat(nav==="samsung"?["Touche <b>≡</b> (en bas à droite) → <b>Paramètres</b> → <b>Sites et téléchargements</b> → <b>Notifications</b>","Trouve "+SITE+" et choisis <b>Autoriser</b>"]
   :nav==="firefox"?["Touche le <b>cadenas</b> à gauche de l'adresse","<b>Notifications</b> → <b>Autoriser</b>"]
   :[`Touche <b>⋮</b> (en ${nav==="brave"?"haut ou en bas":"haut"} à droite) → <b>Paramètres</b> → <b>Paramètres des sites</b> → <b>Notifications</b>`,"Trouve "+SITE+" (souvent dans « Bloqué ») et choisis <b>Autoriser</b>"]);
  st.push("Reviens ici : le rappel s'active tout seul")}
 aide("Autoriser les notifications","Ton téléphone ou <b>"+N+"</b> bloque les notifications de ce site. Voici comment les autoriser :",st,
  isAndroid?"Toujours bloqué ? <b>Paramètres du téléphone → Applications → "+N+" → Notifications</b> → Autoriser."+(nav!=="chrome"?" Avec <b>Chrome</b>, c'est en général plus simple.":""):"",
  "J'ai autorisé, réessayer",()=>{hNotif=false;essaiNotif()})}
// retour sur le site après être allé dans les réglages : si c'est autorisé, on active sans autre geste
async function essaiNotif(){if(!PUSH||demo)return;if(Notification.permission==="denied"){aideNotif();return}
 const cb=$("notif");if(cb)cb.disabled=true;try{await pushOn()}finally{renderNotif()}}
document.addEventListener("visibilitychange",()=>{if(document.visibilityState==="visible"&&hNotif&&PUSH&&Notification.permission==="granted"){hNotif=false;closeD($("hdlg"));essaiNotif()}});
// installation : invite native (Chrome, Edge, Samsung…) sinon gestes à faire selon le navigateur
addEventListener("beforeinstallprompt",e=>{e.preventDefault();bip=e;renderInst()});
addEventListener("appinstalled",()=>{bip=null;store.set("vb_inst","fait");renderInst();toast("Appli installée 📲 : ouvre Volley AJT depuis ton écran d'accueil.","",6000)});
const peutInst=()=>!installee&&store.get("vb_inst")!=="fait"&&(!!bip||isIOS||isAndroid);
function renderInst(){const ok=peutInst(),r=$("instrow"),c=$("inst"),plus=store.get("vb_inst")||"";
 if(r)r.hidden=!ok;
 if(c)c.hidden=!ok||!comptes.length||(/^\d{4}-/.test(plus)&&plus>iso(new Date()))}
async function installer(){
 if(bip){const e=bip;bip=null;try{await e.prompt();const r=await e.userChoice;if(r&&r.outcome==="accepted"){store.set("vb_inst","fait");renderInst()}}catch(x){}return}
 aideInstall(false)}
function aideInstall(pourNotif){const N=NAVN[nav];
 const st=nav==="safari"?["Touche <b>Partager</b> (carré avec une flèche ↑, en bas de l'écran)","Fais défiler et touche <b>Sur l'écran d'accueil</b>","Touche <b>Ajouter</b>, puis ouvre <b>Volley AJT</b> depuis son icône"]
  :nav==="iosautre"?["Touche <b>Partager</b> (carré avec une flèche ↑)","Touche <b>Sur l'écran d'accueil</b> → <b>Ajouter</b>","Ouvre <b>Volley AJT</b> depuis son icône"]
  :nav==="samsung"?["Touche <b>≡</b> (en bas à droite)","<b>Ajouter la page à</b> → <b>Écran d'accueil</b>","Ouvre <b>Volley AJT</b> depuis son icône"]
  :[`Touche <b>⋮</b> (en ${nav==="brave"?"haut ou en bas":"haut"} à droite)`,"<b>Installer l'appli</b> ou <b>Ajouter à l'écran d'accueil</b> → <b>Installer</b>","Ouvre <b>Volley AJT</b> depuis son icône"];
 aide("Installer l'appli",pourNotif?"Sur iPhone, les rappels ne marchent qu'avec l'appli installée. C'est rapide :":"Une icône sur ton écran d'accueil, comme une vraie appli. Dans "+N+" :",st,
  nav==="iosautre"?"Pas de « Sur l'écran d'accueil » ? Ouvre ce site dans <b>Safari</b>.":isAndroid&&nav!=="chrome"?"💡 Avec <b>Chrome</b>, les rappels et leurs boutons Oui / Non marchent le mieux.":"",
  "J'ai compris")}
$("instgo").onclick=installer;$("instrow").onclick=()=>{closeD(dlg);installer()};
$("instno").onclick=()=>{const d=new Date();d.setDate(d.getDate()+30);store.set("vb_inst",iso(d));renderInst()};
// appui long sur l'icône (Android) : « Oui, je viens » / « Non » → ?act=y|n, réponse à la prochaine séance
let actQ=null;
{const q=new URLSearchParams(location.search),a=q.get("act");if(a==="y"||a==="n"){actQ=a;history.replaceState(null,"",location.pathname+location.hash)}}
function raccourci(){const a=actQ;actQ=null;const now=new Date(),x=mois().find(z=>z.on&&z.end>now);
 if(!x){toast("Pas de séance à venir ce mois-ci.","err",5000);return}
 const c=cur(),ok=()=>toast((a==="y"?"✅ Oui":"❌ Non")+" pour "+fmtLong(x.s).replace(/ \d{4}$/,""),"",5000);
 if(!c){after=[[x.s],a,false];openDlg();return}
 if(!rows.some(r=>r.cle===c.cle&&r.jour===x.s&&r.statut===a))apply([x.s],a,false);ok()}

// ---------- démarrage ----------
renderCal();
if(actif&&!cur())actif=comptes[0]?comptes[0].cle:"";
view=moisProchain();
if(configured&&!window.supabase){render();msg("Le service de réponses n'a pas pu se charger. Vérifie ta connexion puis recharge la page.","err");return}
if(configured)sb=window.supabase.createClient(CFG.supabaseUrl,CFG.supabaseKey);
render();
// lien « Ne plus recevoir ces rappels » d'un e-mail : ?stop=<jeton>
{const q=new URLSearchParams(location.search),j=q.get("stop");
 if(j){history.replaceState(null,"",location.pathname+location.hash);
  if(/^[0-9a-f-]{36}$/i.test(j))api.rappelStop(j).then(r=>{
   if(r&&r.ok){const P=D.get("vb_prof_"+r.cle,null);if(P){P.rappel=false;D.put("vb_prof_"+r.cle,P)}toast("C'est fait : plus aucun rappel par e-mail"+(r.nom?" pour "+r.nom:"")+".","",6000)}
   else toast("Lien de désinscription inconnu ou déjà utilisé.","err",6000)}).catch(()=>toast(RESEAU,"err",6000))}}
// boutons Oui/Non d'un e-mail de rappel : ?rep=<jeton>&j=<jour>&r=y|n
// Rien n'est écrit par le simple chargement du lien : l'enregistrement part du navigateur (pas des robots
// de messagerie qui pré-ouvrent les liens sans JavaScript), seulement page visible et hors navigateur automatisé.
{const q=new URLSearchParams(location.search),jt=q.get("rep"),jr=q.get("j"),rv=q.get("r");
 if(jt){history.replaceState(null,"",location.pathname+location.hash);
  const rd=$("rdlg"),err=t=>{$("rerr").textContent=t;$("rst").textContent=""};
  const ERR={INCONNU:"Ce lien de réponse n'est plus valable. Réponds directement sur la page.",DATE:"Cette séance est passée ou trop lointaine.",INVALIDE:"Lien de réponse incomplet."};
  const show=r=>{if(!r||!r.ok){err(ERR[r&&r.erreur]||"Erreur.");return}
   $("rerr").textContent="";$("rtxt").textContent=r.nom+", pour la séance du "+fmtLong(jr)+" :";
   $("ry").setAttribute("aria-pressed",r.statut==="y");$("rn").setAttribute("aria-pressed",r.statut==="n");
   $("rst").textContent=r.statut?"C'est enregistré : "+(r.statut==="y"?"Oui ✅":"Non ❌")+". Tu peux changer d'avis en touchant l'autre bouton.":"Touche Oui ou Non pour répondre."};
  const send=st=>{$("rst").textContent="Enregistrement…";$("ry").disabled=$("rn").disabled=true;
   return api.repMail(jt,jr,st).then(r=>{show(r);if(r&&r.ok&&st){const d=parse(jr);go(d.getFullYear(),d.getMonth())}}).catch(()=>err(RESEAU)).finally(()=>{$("ry").disabled=$("rn").disabled=false})};
  $("ry").onclick=()=>send("y");$("rn").onclick=()=>send("n");
  $("rtxt").textContent="";openD(rd);
  if(!/^[0-9a-f-]{36}$/i.test(jt)||!/^\d{4}-\d{2}-\d{2}$/.test(jr||""))err(ERR.INVALIDE);
  else{const auto=(rv==="y"||rv==="n")&&!navigator.webdriver,go1=()=>send(auto?rv:null);
   if(document.visibilityState==="visible")go1();
   else document.addEventListener("visibilitychange",function v(){if(document.visibilityState==="visible"){document.removeEventListener("visibilitychange",v);go1()}})}}}
// lien perso ouvert sur un autre appareil : ?moi=<clé secrète>
{const q=new URLSearchParams(location.search),j=q.get("moi");
 if(j){history.replaceState(null,"",location.pathname+location.hash);
  if(!/^[0-9a-f-]{36}$/i.test(j))toast("Lien perso incomplet : recopie-le en entier.","err",6000);
  else api.lien(j).then(r=>{if(r&&r.ok){addCompte(String(r.cle),String(r.nom),j);render();baseMsg();toast("C'est bon : sur cet appareil, tu réponds pour "+r.nom+".","",6000)}
   else toast("Ce lien perso n'est plus valable : demande le nouveau à l'admin.","err",8000)}).catch(()=>toast(RESEAU,"err",6000))}}
loadVac().then(()=>{if(!moved)view=moisProchain();return load()});
// joueurs de cet appareil : nom mis à jour s'il a été renommé (même casse ou nouveau nom), retiré s'il n'existe plus
// puis récupère sa clé secrète s'il a été connecté avant les clés (migration, invisible pour le joueur)
const migre1=cle=>{const k=comptes.find(x=>x.cle===cle);if(k&&!k.j)cleDe(k).catch(()=>{})};
comptes.slice().forEach(async c=>{try{const n=await api.nomDe(c.cle);
 if(n){if(n!==c.nom)renLocal(c.cle,c.cle,n);migre1(c.cle);return}
 const r=await api.renomme(c.cle).catch(()=>null);if(r&&r.cle){renLocal(c.cle,String(r.cle),String(r.nom));migre1(String(r.cle))}else logout(c.cle)}catch(e){}});
let liveT;
if(sb){try{const f=()=>{clearTimeout(liveT);liveT=setTimeout(load,400)};
 sb.channel("maj").on("postgres_changes",{event:"*",schema:"public",table:"reponses"},f).on("postgres_changes",{event:"*",schema:"public",table:"seances"},f).on("postgres_changes",{event:"*",schema:"public",table:"vacances"},()=>loadVac()).subscribe()}catch(e){}}
setInterval(()=>{if(!document.hidden)load()},60000);
document.addEventListener("visibilitychange",()=>{if(!document.hidden)load()});
})();

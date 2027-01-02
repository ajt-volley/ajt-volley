// Interface de la page. Règles du calendrier : js/calendrier.js ; accès aux données : js/api.js.
// ?v= : même numéro partout (index.html et imports), vérifié par tests/page.test.mjs.
import {JOURS,MOISL,addD,hhs,creerCalendrier,annivDe as anniversairesDe,lireOfficiel,comparerVacances,comparerFeries,conforme,A_VERIFIER} from "./js/calendrier.js?v=40";
import {api,demo,store,D,normNom,cleOf,absente,connecter,ecouter,lireAvec} from "./js/api.js?v=40";
(function(){
// page cachée dans un autre site (cadre) : rien ne s'affiche, pour qu'on ne puisse pas faire toucher Oui / Non à l'insu du joueur
if(self!==top){document.body.textContent="";const l=document.createElement("a");l.href=location.pathname;l.target="_blank";l.rel="noopener";l.textContent="Ouvrir le site du volley";document.body.append(l);return}
const CFG=window.VOLLEY_CONFIG||{};
const LIEU=Object.assign({nom:"Collège du Taillan-Médoc",adresse:"129 Av. de Soulac, 33320 Le Taillan-Médoc",lat:null,lon:null},CFG.lieu||{});
const CLUB=CFG.club||"Volley AJT";
const J3=["dim.","lun.","mar.","mer.","jeu.","ven.","sam."];
const MOIS=["janv.","févr.","mars","avr.","mai","juin","juil.","août","sept.","oct.","nov.","déc."];
const RESEAU="Problème de connexion. Réessaie.";
const $=i=>document.getElementById(i);
const esc=s=>String(s==null?"":s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const pad=n=>String(n).padStart(2,"0");
const iso=d=>d.getFullYear()+"-"+pad(d.getMonth()+1)+"-"+pad(d.getDate());
const parse=s=>{const p=String(s).split("-").map(Number);return new Date(p[0],p[1]-1,p[2])};
const hh=h=>{const H=Math.floor(h),M=Math.round((h-H)*60);return H+"h"+(M?pad(M):"")};
const at=(d,h)=>new Date(d.getFullYear(),d.getMonth(),d.getDate(),Math.floor(h),Math.round(h%1*60));
const fmtLong=s=>{const d=parse(s);return JOURS[d.getDay()]+" "+d.getDate()+" "+MOISL[d.getMonth()]+" "+d.getFullYear()};
const fmtCourt=s=>{const d=parse(s);return J3[d.getDay()]+" "+d.getDate()+" "+MOIS[d.getMonth()]};

// ---------- calendrier (règles : js/calendrier.js) ----------
const cal=creerCalendrier(CFG),CREN=cal.creneaux,calendrier=cal.prevu;
const vacNom=v=>String(v.nom).replace(/\s*\d{4}$/,"");
const annivDe=s=>annivs.length?anniversairesDe(s,annivs,t=>!!cal.seance(t,mods[t])):[];

// ---------- état ----------
const now0=new Date();
let jAll=null,annivs=[],absR=[],view={y:now0.getFullYear(),m:now0.getMonth()},rows=[],mods={},ready=false,perime=false,open=new Set();
let admin=store.get("vb_admin")||"";
let comptes=[];try{comptes=JSON.parse(store.get("vb_comptes")||"[]").filter(c=>c&&c.cle&&c.nom).map(c=>({cle:String(c.cle),nom:String(c.nom),j:c.j?String(c.j):""}))}catch(e){}
let actif=store.get("vb_actif")||"";
const cur=()=>comptes.find(c=>c.cle===actif)||null;
const saveComptes=()=>{store.set("vb_comptes",JSON.stringify(comptes));store.set("vb_actif",actif)};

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

// mois de la prochaine séance prévue par le calendrier, sauf séances qu'on sait annulées (mois déjà consultés)
const annulees=new Set();
function moisProchain(){
 const d=new Date();d.setHours(0,0,0,0);
 for(let i=0;i<200;i++){const s=iso(d),c=calendrier(s);if(c.on&&!annulees.has(s)&&at(d,c.r[1])>new Date())return {y:d.getFullYear(),m:d.getMonth(),s};d.setDate(d.getDate()+1)}
 return {y:now0.getFullYear(),m:now0.getMonth()}}

// ---------- affichage ----------
function renderMe(){
 const c=cur(),b=$("me");
 b.textContent=c?c.nom+" ▾":"Mon prénom";
 b.className="pill"+(c?"":" none");
 b.setAttribute("aria-label",c?"Joueur : "+c.nom+". Changer de joueur":"Indiquer mon prénom");
 document.body.classList.toggle("adm",!!admin);
 $("admbar").hidden=!admin;
 $("admbtn").hidden=!!admin;   // connecté : « ⚙️ Administration » sous la liste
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
    <span class="l1"><b${yes.length?"":' class="z"'}>${ready||perime?yes.length:"…"}</b> présent${yes.length>1?"s":""}${no.length?` <span class="ab">· ${no.length} absent${no.length>1?"s":""}</span>`:""}${x.tag?`<span class="tag">${esc(x.tag)}</span>`:""}</span>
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
 renderTout(L,by,nextS,myCle,now);renderInst();
}

// « Tout oui / Tout non » sous la liste (et non au-dessus : son apparition ou sa disparition décalait les séances sous le doigt) + pastille de l'icône
function renderTout(L,by,nextS,myCle,now){
 const sans=x=>!absJ(myCle,x.s)&&!(by[x.s]||[]).some(r=>r.cle===myCle),su=ready&&myCle;
 const n=su?L.filter(x=>x.on&&x.end>now&&sans(x)).length:0;
 $("todo").hidden=n<2;
 $("todo").querySelectorAll("button").forEach(b=>b.setAttribute("aria-label",b.textContent+" : répondre aux "+n+" séances sans réponse"));
 pastille(su&&nextS?(sans(nextS)?1:0):null);
}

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
// Écritures en cours : une lecture partie avant (ou pendant) une écriture est jetée et refaite après,
// sinon elle effacerait à l'écran la réponse que le joueur vient de donner.
let ecritures=Promise.resolve(),nEcr=0;
function ecrire(fn){nEcr++;const p=fn(),fini=p.then(()=>{},()=>{});ecritures=Promise.all([ecritures,fini]).then(()=>{});return p}
async function load(fiches){
 const my=++seq,[a,b]=bornes();depuisCopie();
 try{
  if(!demo&&navigator.onLine===false)throw new Error("hors ligne");
  let res;
  for(;;){await ecritures;const n=nEcr;res=await api.mois(a,b);if(my!==seq)return;if(n===nEcr)break}
  poser(res.reponses,res.seances);suivre(res.canal);porte(false);ready=true;perime=false;charge=Date.now();
  D.put("vb_mois",{a,le:charge,rows,seances:res.seances});
  baseMsg();render();if(rDay)renderResp();toNext();if(actQ&&demarre)raccourci();
  chargerFiches(fiches)}
 catch(e){if(my!==seq)return;if(e&&e.code==="ACCES")porte(true);else horsLigne()}
}
// appareil sans clé : rien à voir ni à garder, on demande le lien du club (à coller aussi : l'appli installée sur iPhone n'a pas la mémoire de Safari)
let ferme=false,demarre=false;
function porte(on){
 if(on){const vieux=store.get("vb_club");store.del("vb_club");D.del("vb_mois");rows=[];mods={};jAll=null;annivs=[];absR=[];ready=perime=false;$("list").textContent="";msg("");
  if(vieux)$("pterr").textContent="Ce lien du club n'est plus valable : ouvre le dernier lien posté dans le groupe.";
  if(admin&&!ferme)lireLien().then(()=>load(true),()=>{})}
 else if(ferme){$("ptcle").value="";$("pterr").textContent=""}
 ferme=on;$("porte").hidden=!on;document.body.classList.toggle("ferme",on)}
$("ptform").addEventListener("submit",e=>{e.preventDefault();
 const m=/(?:#|\?|^\s*)(?:(club|moi)=)?([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})/i.exec($("ptcle").value);
 $("pterr").textContent=m?"":"Lien incomplet : recopie-le en entier depuis le groupe WhatsApp.";
 if(m)location.hash=(m[1]||"club").toLowerCase()+"="+m[2]});
function poser(R,S){
 const n=v=>v==null||v===""||isNaN(+v)?null:+v,vus=new Set();
 const m=view.y+"-"+pad(view.m+1);annulees.forEach(s=>{if(s.startsWith(m))annulees.delete(s)});
 mods={};S.forEach(x=>{if(x&&x.annulee)annulees.add(String(x.jour))});S.forEach(x=>{if(x&&x.jour)mods[String(x.jour)]={annulee:!!x.annulee,debut:n(x.debut),fin:n(x.fin),note:x.note?String(x.note):""}});
 rows=R.map(x=>({cle:String(x.cle),nom:String(x.nom),jour:String(x.jour),statut:x.statut==="n"?"n":"y"})).filter(r=>{const k=r.cle+"|"+r.jour;return !vus.has(k)&&vus.add(k)})}
// dernières réponses connues de ce mois : affichées tout de suite (en lecture seule) pendant le chargement ou sans réseau
function depuisCopie(){
 const M=D.get("vb_mois",null);if(ready||perime||!M||M.a!==bornes()[0]||!Array.isArray(M.rows)||!Array.isArray(M.seances))return;
 poser(M.rows,M.seances);perime=true;render()}
function horsLigne(){
 depuisCopie();toNext();
 if(perime){const d=new Date(D.get("vb_mois",{}).le);msg("Hors connexion : réponses du "+fmtCourt(iso(d))+" à "+hhs(d.getHours()+d.getMinutes()/60)+". Tu pourras répondre dès le retour du réseau.","err")}
 else msg("Impossible de charger les réponses. Vérifie ta connexion.","err")}
// joueurs, anniversaires, absences régulières : changent rarement, relus toutes les 5 min (ou tout de suite si force)
const FICHES=3e5;let fichesLe=0,charge=0;
// clés de lecture de cet appareil : joueur en cours, autres joueurs, lien du club, joueurs retirés de l'appareil
lireAvec(()=>[(cur()||{}).j,...comptes.map(c=>c.j),store.get("vb_club"),...Object.values(jetLoc())]);
async function chargerFiches(force){
 if(!force&&Date.now()-fichesLe<FICHES)return;fichesLe=Date.now();
 try{const F=await api.fiches();jAll=F.joueurs;annivs=F.anniversaires;absR=F.absences.map(a=>({cle:String(a.cle),nom:String(a.nom),jour:+a.jour}))}catch(e){fichesLe=0;return}
 render();if(rDay)renderResp()}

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
  const r=await ecrire(()=>api.put(j,liste));
  if(r&&r.ok){baseMsg();if(jours.length>1)toast(jours.length+" réponses enregistrées")}
  else{if(r&&r.erreur==="JETON")perdu(c,"JETON");else toast("Réponse non enregistrée.","err");load()}}
 catch(e){msg("Ta réponse n'a pas pu être enregistrée. Réessaie.","err");toast("Réponse non enregistrée : vérifie ta connexion.","err");load()}
}

// ---------- fenêtres ----------
// le titre reçoit le focus : sinon le navigateur entoure d'office le premier bouton (cadre jaune sur iPhone)
const openD=d=>{if(d.showModal)d.showModal();else d.setAttribute("open","");const h=d.querySelector("h3");if(h){h.tabIndex=-1;h.focus({preventScroll:true})}};
const closeD=d=>{if(d.close)d.close();else d.removeAttribute("open")};
document.querySelectorAll("dialog").forEach(d=>{d.addEventListener("click",e=>{if(e.target===d||e.target.closest("[data-close]"))closeD(d)})});

// ---------- joueurs sur cet appareil ----------
const dlg=$("dlg");
function addCompte(cle,nom,j){comptes=comptes.filter(c=>c.cle!==cle);comptes.push({cle,nom,j});actif=cle;const J=jetLoc();J[cle]=j;D.put("vb_jet",J);saveComptes()}
// clé secrète de chaque joueur de l'appareil, gardée même après × : retaper son prénom ici suffit pour revenir
const jetLoc=()=>D.get("vb_jet",{});
// joueur resté sur un appareil d'avant les clés secrètes : il lui faut son lien perso
function cleDe(c){if(!c.j)perdu(c,"DEJA");return Promise.resolve(c.j)}
// clé refusée (changée par l'admin, joueur retiré) ou déjà remise à un autre appareil : on retire ce joueur de l'appareil
function perdu(c,why){const J=jetLoc();delete J[c.cle];D.put("vb_jet",J);if(why==="JETON")D.del("vb_prof_"+c.cle);logout(c.cle);if(dlg.open)renderAcc();
 toast(why==="DEJA"?"Pour répondre ici en tant que "+c.nom+", ouvre ton lien perso : touche ton prénom puis 🔗 sur l'appareil où tu réponds, ou demande-le à l'admin."
  :"Cet appareil n'est plus reconnu pour "+c.nom+". Demande ton lien perso à l'admin.","err",10000)}
function logout(cle){comptes=comptes.filter(c=>c.cle!==cle);if(actif===cle)actif=comptes[0]?comptes[0].cle:"";saveComptes();render();baseMsg()}
// renommage (par le joueur, l'admin ou détecté au démarrage) : met à jour les joueurs de cet appareil
function renLocal(old,cle,nom){
 if(!comptes.some(c=>c.cle===old))return;
 comptes=comptes.filter(c=>c.cle!==cle||c.cle===old).map(c=>c.cle===old?{cle,nom,j:c.j}:c);
 if(old!==cle){const J=jetLoc();if(J[old]){J[cle]=J[old];delete J[old];D.put("vb_jet",J)}}
 if(actif===old)actif=cle;if(profCle===old)profCle=cle;if(profSur===old)profSur=cle;
 if(old!==cle){const P=D.get("vb_prof_"+old,null);if(P)D.put("vb_prof_"+cle,P)}
 saveComptes();render();baseMsg();load(true)}
function renderAcc(){renderProf();renderNotif();renderInst();$("plien").hidden=!comptes.length;addShow(false);renderAccList()}
// en-tête = joueur en cours ; les autres personnes de l'appareil : un toucher pour répondre à leur place
function renderAccList(){const c=cur(),autres=comptes.filter(x=>x!==c);
 $("accbox").hidden=!autres.length;
 $("acclist").innerHTML=autres.map(x=>`<button type="button" class="pick" data-pick="${esc(x.cle)}">${esc(x.nom)}</button>`).join("");
 $("dlgt").textContent=c?c.nom:"Qui joue ?";$("pren").hidden=$("pinfo").hidden=!c;
 $("flbl").textContent=c?"Prénom de l'autre personne":"Ton prénom";
}
let adding=false;
let prisNom="";
// même explication pendant la saisie (#nhint) et après « Continuer » (#pris)
const prisTxt=nom=>("<b>« "+esc(nom)+" » est déjà pris.</b><span><b>C'est toi ?</b> Sur l'appareil où tu réponds déjà, touche ton prénom, puis « 🔗 Autre appareil » : envoie-toi le lien et ouvre-le ici. Appareil perdu ? Demande ton lien à l'admin.</span><span><b>Ce n'est pas toi ?</b> Ajoute l'initiale de ton nom (ex. « "+esc(nom)+" M. »).</span>").replace(/« /g,"«\u00a0").replace(/ ([»?:])/g,"\u00a0$1");
function showPris(on,nom){$("pris").hidden=!on;$("fnom").hidden=on||(!!comptes.length&&!adding);prisNom=nom||"";
 if(on)$("prist").innerHTML=prisTxt(nom)}
function openDlg(){if(ferme){$("porte").scrollIntoView({block:"center"});$("ptcle").focus();return}
 renderAcc();$("nnom").value="";$("nhint").className="hint";$("nhint").textContent="";$("dlgerr").textContent="";openD(dlg);
 if(!comptes.length)setTimeout(()=>$("nnom").focus(),60)}
function done(cle,nom,j){const autre=comptes.some(c=>c.cle!==cle);addCompte(cle,nom,j);pushSync(true);closeD(dlg);render();baseMsg();toast(autre?"C'est au tour de "+nom+" ! Pour changer de personne, touche le prénom en haut.":"Bonjour "+nom+" !");if(after){const a=after;after=null;apply(a[0],a[1],a[2])}}
dlg.addEventListener("close",()=>{if(!cur())after=null});
$("acclist").addEventListener("click",e=>{
 const p=e.target.closest("[data-pick]");
 if(p){actif=p.dataset.pick;saveComptes();closeD(dlg);render();baseMsg()}
});
$("me").onclick=openDlg;

// ---------- profil facultatif (anniversaire, e-mail) ----------
$("pjour").innerHTML='<option value="">Jour</option>'+Array.from({length:31},(_,i)=>`<option value="${pad(i+1)}">${i+1}</option>`).join("");
$("pmois").innerHTML='<option value="">Mois</option>'+MOISL.map((m,i)=>`<option value="${pad(i+1)}">${m}</option>`).join("");
$("pabs").innerHTML=(()=>{const d=Object.keys(CREN).map(Number);return `<option value="">${d.length>1?"Je viens le "+d.map(k=>JOURS[k]).join(" et le "):"Pas d'absence régulière"}</option>`+d.map(k=>`<option value="${k}">Jamais le ${JOURS[k]}</option>`).join("")})();
// « Mes jours » : boutons bien visibles qui pilotent le select caché #pabs (absence récurrente), enregistrés tout de suite
const pjsRender=()=>{const v=$("pabs").value;$("pjs").querySelectorAll("button").forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.v===v)))};
$("pjs").innerHTML=(()=>{const d=Object.keys(CREN).map(Number),M=k=>JOURS[k][0].toUpperCase()+JOURS[k].slice(1);
 if(d.length<2)return "";
 if(d.length===2)return `<button type="button" data-v="">Les deux</button>`+d.map((k,i)=>`<button type="button" data-v="${d[1-i]}" aria-label="${M(k)} seulement">${M(k)}</button>`).join("");
 return `<button type="button" data-v="">Tous</button>`+d.map(k=>`<button type="button" data-v="${k}">Jamais le ${JOURS[k]}</button>`).join("")})();
$("pjs").closest(".pjrs").hidden=!$("pjs").children.length;
$("pjs").onclick=e=>{const b=e.target.closest("button");if(!b||$("pabs").value===b.dataset.v)return;$("pabs").value=b.dataset.v;pjsRender();profTouche.add("absent");saveProf()};
let profCle="",profMod=false;   // profMod : saisie pas encore enregistrée
// La base fait foi : les infos ont pu être saisies sur un autre appareil. vb_prof_<cle> n'en est qu'une copie, affichée en attendant.
// profSur : joueur dont la copie vient d'être relue ; profTouche : champs modifiés ici, les seuls à remplacer ceux de la base.
let profSur="",profTouche=new Set(),profEnvoi=new Set();   // profEnvoi : champs en cours d'enregistrement
const PCH={pjour:"anniv",pmois:"anniv",pmail:"email",prap:"rappel"},profCopie=cle=>D.get("vb_prof_"+cle,null);
// case « rappel par e-mail » : visible seulement quand un e-mail est saisi ; cochée d'office pour un nouvel e-mail
// (rappel de service pour un membre, arrêt en 1 clic) ; un refus déjà enregistré (e-mail connu, case décochée) est respecté.
let rapSaved=false;
const rapShow=()=>{const v=!!$("pmail").value.trim(),h=$("praplbl").hidden;$("praplbl").hidden=!v;if(v&&h&&!rapSaved)$("prap").checked=true};
$("pmail").addEventListener("input",rapShow);
function renderProf(){
 const c=cur();$("prof").hidden=!c;profMod=false;profDit("","");renShow(false);lienShow(false);$("phint").hidden=true;$("pinfo").setAttribute("aria-expanded","false");if(!c)return;profCle=c.cle;
 const P=profCopie(c.cle);profTouche=new Set();profEnvoi=new Set();profSur="";profPoser(P||{});if(!P)profDit("Chargement…","");
 profFile=profFile.then(async()=>{let t="";
  try{await profRelire(c)}catch(e){if(!P)t="Infos non chargées : vérifie ta connexion."}
  if(profCle===c.cle&&(t||$("perr2").textContent==="Chargement…"))profDit(t,t?"ko":"")})}
// remplit la fenêtre, sauf les champs que le joueur est en train de changer
function profPoser(P){const T=new Set([...profTouche,...profEnvoi]);
 if(!T.has("anniv")){$("pjour").value=P.anniv?P.anniv.slice(3):"";$("pmois").value=P.anniv?P.anniv.slice(0,2):""}
 if(!T.has("email"))$("pmail").value=P.email||"";
 if(!T.has("absent")){$("pabs").value=P.absent==null?"":String(P.absent);pjsRender()}
 rapSaved=!!P.email;if(!T.has("rappel"))$("prap").checked=!P.email||!!P.rappel;rapShow()}
/** Relit les infos de c dans la base ; false si sa clé n'est plus valable. Erreur réseau : exception. */
async function profRelire(c){const j=await cleDe(c);if(!j)return false;
 const r=await api.monProfil(j);
 if(r&&r.erreur==="JETON"){perdu(c,"JETON");return false}
 if(!r||!r.ok)throw new Error("profil");
 const P={email:r.email||"",anniv:r.anniv||"",absent:r.absent==null?null:+r.absent,rappel:!!r.rappel};D.put("vb_prof_"+c.cle,P);
 if(profCle===c.cle){profSur=c.cle;profPoser(P)}
 return true}
// ligne d'état sous le prénom : toujours au même endroit, rien ne bouge sous le doigt
function profDit(t,cls){const p=$("perr2");p.className="hint"+(cls?" "+cls:"");p.textContent=t||(cur()?"Enregistrement automatique":"");$("pmail").setAttribute("aria-invalid",String(t==="E-mail invalide."))}
// lien perso : ouvrir son compte sur un autre appareil. Clé après « # » : elle n'est jamais envoyée à l'hébergeur (journaux)
const lienDe=j=>siteUrl()+"#moi="+j;
async function copier(t,ok){try{await navigator.clipboard.writeText(t);toast(ok)}catch(e){toast("Copie impossible : appuie longuement sur le lien pour le copier.","err",5000)}}
function lienShow(on){$("lienbox").hidden=!on;$("plien").setAttribute("aria-expanded",String(on));if(on){const c=cur();$("lienurl").value=c&&c.j?lienDe(c.j):"Chargement…";
 if(c&&!c.j)cleDe(c).then(j=>{if(j&&!$("lienbox").hidden)$("lienurl").value=lienDe(j)},()=>{$("lienurl").value=RESEAU})}}
$("plien").onclick=()=>{const on=$("lienbox").hidden;addShow(false);lienShow(on)};
$("lshare").onclick=async()=>{const c=cur();if(!c||!c.j)return;const u=lienDe(c.j),t="Mon lien perso "+CLUB+" (à ne donner à personne) :";
 if(navigator.share){try{await navigator.share({title:CLUB,text:t,url:u})}catch(e){}return}
 window.open("https://wa.me/?text="+encodeURIComponent(t+" "+u),"_blank","noopener")};
$("lcopy").onclick=()=>{const c=cur();if(c&&c.j)copier(lienDe(c.j),"Lien copié : ouvre-le sur ton autre appareil.")};
// enregistrement automatique : dès qu'un champ est quitté ou choisi, sinon à la fermeture de la fenêtre
$("pform").addEventListener("input",e=>{profTouche.add(PCH[e.target.id]);profMod=true;profDit("","")});
$("pform").addEventListener("change",()=>{if(!profMod)return;
 if(!$("pjour").value!==!$("pmois").value){profDit($("pjour").value?"Choisis aussi le mois.":"Choisis aussi le jour.","");return}
 saveProf()});
$("pinfo").onclick=()=>{const h=$("phint"),o=h.hidden;h.hidden=!o;$("pinfo").setAttribute("aria-expanded",String(o))};
let profFile=Promise.resolve();   // un envoi à la fois, dans l'ordre des gestes
function saveProf(){
 const cle=profCle,c=comptes.find(x=>x.cle===cle);if(!c)return;
 const ici=()=>dlg.open&&profCle===cle,
  j=$("pjour").value,m=$("pmois").value,mail=$("pmail").value.trim(),absent=$("pabs").value===""?null:+$("pabs").value,
  ok=t=>{if(!ici())toast(t);else if(!profMod)profDit(t,"ok")},
  ko=t=>{if(ici()){profMod=true;profDit(t[0].toUpperCase()+t.slice(1),"ko")}else toast("Infos non enregistrées : "+t,"err",5000)};
 if(!!j!==!!m)return ko("choisis le jour et le mois d'anniversaire.");
 if(j&&+j>new Date(2024,+m,0).getDate())return ko("cette date n'existe pas.");
 if(mail&&!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(mail))return ko("e-mail invalide.");
 const saisi={email:mail,anniv:j?m+"-"+j:"",absent},coche=$("prap").checked,T=profEnvoi=profTouche;profTouche=new Set();profMod=false;profDit("Enregistrement…","");
 profFile=profFile.then(async()=>{
 const rate=t=>{if(cle===profCle)T.forEach(x=>profTouche.add(x));ko(t)};
 try{const j=await cleDe(c);if(!j)return;
  if(profSur!==cle&&!await profRelire(c))return;   // jamais d'envoi sans connaître la base : les champs vides l'effaceraient
  const B=profCopie(cle)||{},de=k=>T.has(k)?saisi[k]:B[k],mail=de("email")||"",anniv=de("anniv")||"",absent=de("absent"),
   choix=!mail?false:T.has("rappel")||!B.email?coche:null,rappel=choix==null?!!B.rappel:choix,r=await api.profil(j,mail,anniv,absent,choix);
  if(r&&r.ok){const P={email:mail,anniv,absent:absent==null?null:absent,rappel};D.put("vb_prof_"+cle,P);if(profEnvoi===T)profEnvoi=new Set();if(ici())profPoser(P);ok(anniv||mail||absent!=null?"✓ Enregistré":"✓ Infos effacées");annivs=annivs.filter(a=>a.nom!==c.nom);if(anniv)annivs.push({nom:c.nom,anniv});absR=absR.filter(a=>a.cle!==cle);if(absent!=null)absR.push({cle,nom:c.nom,jour:absent});render()}
  else if(r&&r.erreur==="JETON")perdu(c,"JETON");else rate("données invalides.")}
 catch(err){rate(panne(err))}})}
$("pform").addEventListener("submit",e=>{e.preventDefault();$("pmail").blur();if(profMod)saveProf()});
// fermeture avec une saisie non enregistrée : on enregistre quand même
dlg.addEventListener("close",()=>{if(profMod&&!$("prof").hidden){saveProf();profMod=false}});
// changer son propre prénom (ex. doublon « Carlos » → « Carlos L. ») : réponses et infos gardées
function renShow(on){$("rnform").hidden=!on;$("pren").setAttribute("aria-expanded",String(on));
 if(on){const c=cur();$("rnnom").value=c?c.nom:"";$("rnerr").className="hint";$("rnerr").textContent="Tes réponses, ton anniversaire et ton e-mail sont gardés.";$("rnnom").focus();$("rnnom").select()}}
$("pren").onclick=()=>renShow($("rnform").hidden);
$("rnno").onclick=()=>renShow(false);
$("rnout").onclick=()=>{const c=cur();if(!c)return;pushQuitte(c.cle);logout(c.cle);renderAcc();toast(c.nom+" est retiré de cet appareil.")};
$("rnform").addEventListener("submit",async e=>{
 e.preventDefault();const c=cur();if(!c)return;
 const nom=normNom($("rnnom").value),h=$("rnerr"),b=$("rnok"),ko=t=>{h.className="hint ko";h.textContent=t};
 if(!nom||nom.length>40)return ko("Indique un prénom (40 caractères au plus).");
 if(nom===c.nom)return renShow(false);
 b.disabled=true;
 try{const j=await cleDe(c);if(!j)return;const r=await api.renommer(j,nom);
  if(r&&r.ok){renLocal(c.cle,String(r.cle),String(r.nom));renShow(false);renderAccList();toast("C'est fait : ton nom est maintenant « "+r.nom+" ».")}
  else if(r&&r.erreur==="JETON")perdu(c,"JETON");else ko(AERR[r&&r.erreur]||"Erreur.")}
 catch(err){ko(panne(err))}
 finally{b.disabled=false}});
function addShow(on){adding=on;$("addrow").hidden=!comptes.length;$("addrow").setAttribute("aria-expanded",String(on));$("dlgerr").textContent="";showPris(false)}
$("addrow").onclick=()=>{const on=!adding;lienShow(false);addShow(on);if(on){$("nnom").focus();$("fnom").scrollIntoView({block:"nearest"})}};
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
  else if(r&&r.erreur==="PRIS"){showPris(true,((jAll||[]).find(x=>x.cle===cle)||{}).nom||nom);$("autre").focus()}
  else $("dlgerr").textContent=AERR[r&&r.erreur]||"Erreur."}
 catch(err){$("dlgerr").textContent=panne(err)}
 finally{busy=false}
});
$("autre").onclick=()=>{const n=prisNom;showPris(false);$("nnom").value=n+" ";$("nhint").className="hint";$("nhint").textContent="Ajoute l'initiale de ton nom, puis Continuer.";$("nnom").focus()};
let chk=0,chkT;
$("nnom").addEventListener("input",()=>{
 clearTimeout(chkT);const nom=normNom($("nnom").value),h=$("nhint"),my=++chk;
 if(!nom){h.className="hint";h.textContent="";return}
 chkT=setTimeout(async()=>{try{if(!jAll)jAll=await api.joueurs();const pris=jAll.some(x=>x.cle===cleOf(nom));if(my!==chk)return;const moi=pris&&jetLoc()[cleOf(nom)];if(pris&&!moi){h.className="hint pristxt";h.innerHTML=prisTxt(nom);return}h.className="hint ok";h.textContent=moi?"C'est toi : touche Continuer.":"Ce nom est disponible."}catch(e){}},350);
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
// adresse à poster dans le groupe : avec le lien du club, elle ouvre aussi le site aux nouveaux
const clubUrl=()=>{const k=store.get("vb_club");return siteUrl()+(k?"#club="+k:"")};
const jourH=x=>fmtLong(x.s).replace(/^./,c=>c.toUpperCase())+(x.r?" · "+hhs(x.r[0])+"–"+hhs(x.r[1]):"");
// présents, nombre d'absents, sans-réponse (inscrits ayant répondu ce mois-ci ou inscrits depuis moins de 60 jours)
function bilan(s){
 const R=byDay()[s]||[],ab=absDe(s,R),yes=R.filter(r=>r.statut==="y").map(r=>r.nom),no=R.filter(r=>r.statut==="n").length+ab.length;
 let sans=[];
 if(jAll)try{const vu=new Set(rows.map(r=>r.cle)),lim=iso(new Date(Date.now()-60*864e5)),dit=new Set(R.map(r=>r.cle).concat(ab.map(a=>a.cle)));
  sans=jAll.filter(j=>!dit.has(j.cle)&&(vu.has(j.cle)||String(j.cree||"").slice(0,10)>=lim)).map(j=>String(j.nom)).sort((a,b)=>a.localeCompare(b,"fr"))}catch(e){}
 return {yes,no,sans}}
// point d'une séance ; noms=false (bouton « Partager ») : présents et sans-réponse en nombres, le message peut être transféré hors du club ; seul le prénom fêté reste
function shareTxt(x,url,noms){
 const s=x.s,{yes,no,sans}=bilan(s),an=annivDe(s),qui=l=>noms&&l.length?" : "+l.join(", "):"";
 const fete=an.length?"\n🎂 On fête l'anniversaire de "+an.join(", ")+" !":"";
 return "🏐 "+CLUB+" · "+jourH(x)+"\n✅ "+yes.length+" présent"+(yes.length>1?"s":"")+qui(yes)+(no?" · ❌ "+no+" absent"+(no>1?"s":""):"")+(sans.length?"\n⏳ "+sans.length+" sans réponse"+qui(sans):"")+fete+"\nRéponds ici 👉 "+url}
async function share(s){
 const x=mois().find(y=>y.s===s);if(!x)return;
 const txt=shareTxt(x,siteUrl(),false);
 if(navigator.share){try{await navigator.share({text:txt});return}catch(e){if(e&&e.name==="AbortError")return}}
 window.open("https://wa.me/?text="+encodeURIComponent(txt),"_blank","noopener");
}

// bouton du bandeau : toujours la prochaine séance, même si un autre mois est affiché (on y revient d'abord)
async function shareNext(){
 const lu=()=>ready||perime;
 for(let i=0;i<2;i++){
  const p=moisProchain(),ici=view.y===p.y&&view.m===p.m;
  if(!ici||!lu())await go(p.y,p.m);
  if(!lu())return;   // lecture impossible : le message est déjà affiché
  const now=new Date(),x=mois().find(z=>z.on&&z.end>now);
  if(x)return share(x.s)}   // sinon : dernière séance du mois annulée, on essaie le mois suivant
 toast("Aucune séance à venir.")}
let partage=false;
$("share").onclick=async()=>{if(partage)return;partage=true;try{await shareNext()}finally{partage=false}};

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
 if(b.dataset.allv){const now=new Date(),c=cur(),by=byDay();if(!c){openDlg();return}
  const L=mois().filter(x=>x.on&&x.end>now&&!absJ(c.cle,x.s)&&!(by[x.s]||[]).some(r=>r.cle===c.cle)).map(x=>x.s);if(L.length)apply(L,b.dataset.allv,false)}
});
let moved=false;
const go=(y,m)=>{moved=true;const d=new Date(y,m,1);view={y:d.getFullYear(),m:d.getMonth()};rows=[];mods={};ready=perime=false;open.clear();showPast=false;render();return load()};
$("prev").onclick=()=>go(view.y,view.m-1);
$("next").onclick=()=>go(view.y,view.m+1);
$("today").onclick=()=>{const p=moisProchain();go(p.y,p.m)};
document.addEventListener("keydown",e=>{if(e.target.matches("input,select,textarea")||document.querySelector("dialog[open]"))return;if(e.key==="ArrowLeft")$("prev").click();if(e.key==="ArrowRight")$("next").click()});
// balayage gauche/droite pour changer de mois
let tx=null,ty=0;
$("list").addEventListener("touchstart",e=>{const t=e.touches[0];tx=t.clientX;ty=t.clientY},{passive:true});
$("list").addEventListener("touchend",e=>{if(tx==null)return;const t=e.changedTouches[0],dx=t.clientX-tx,dy=t.clientY-ty;tx=null;if(Math.abs(dx)>70&&Math.abs(dx)>2*Math.abs(dy))(dx<0?$("next"):$("prev")).click()},{passive:true});

// ---------- administrateur ----------
const AERR={CODE:"Code administrateur incorrect.",BLOQUE:"Trop d'essais incorrects. Réessaie dans 15 minutes.",PAS_DE_CODE:"Aucun code administrateur n'est encore défini dans Supabase.",INVALIDE:"Données invalides.",ACCES:"Ouvre d'abord le lien du club, posté dans le groupe WhatsApp.",INCONNU:"Ce joueur n'est plus inscrit.",JETON:"Cet appareil n'est plus reconnu : demande ton lien perso à l'admin.",TROP:"Trop d'inscriptions en peu de temps. Réessaie dans une heure.",DATE:"Date hors limites.",PRIS:"Ce nom est déjà pris : ajoute par exemple l'initiale du nom de famille (ex. Carlos L.).",MAJ:"Fonction absente de la base : exécute la mise à jour SQL (voir README)."};
const panne=e=>absente(e)?AERR.MAJ:RESEAU;
const adlg=$("adlg"),edlg=$("edlg"),pdlg=$("pdlg"),vdlg=$("vdlg"),xdlg=$("xdlg");
function quitAdmin(){admin="";store.set("vb_admin","");closeD(xdlg);render();baseMsg()}
$("admgo").onclick=()=>openD(xdlg);
$("admbtn").onclick=()=>{$("acode").value="";$("aerr").textContent="";openD(adlg);setTimeout(()=>$("acode").focus(),60)};
$("admquit").onclick=quitAdmin;
// « ‹ » des sous-fenêtres : retour au menu Administration (ou à la séance pour un message ouvert depuis ✎)
document.addEventListener("click",e=>{const b=e.target.closest("[data-back]");if(!b)return;const d=b.closest("dialog");closeD(d);if(!(d===wdlg&&wFrom))openD(xdlg)});
$("aform").addEventListener("submit",async e=>{
 e.preventDefault();const code=$("acode").value.trim();if(!code)return;
 try{const r=await api.adminLogin(code);if(r&&r.ok){admin=code;store.set("vb_admin",code);closeD(adlg);document.querySelector("details.aide").open=false;scrollTo(0,0);render();baseMsg();toast("Mode admin activé");lireLien().then(()=>{if(ferme)load(true)},()=>{})}else $("aerr").textContent=AERR[r&&r.erreur]||"Erreur."}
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
 $("eerr").textContent="";$("eresp").textContent="";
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
 catch(e){rPlayers=[];$("eresp").textContent=RESEAU}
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
let wKind="relance",wS=null,wFrom=false,wMod=false;   // wMod : texte retouché à la main
function wSeances(){const now=new Date();return mois().filter(x=>(x.on||x.kind==="ann")&&x.end>now)}
function wTexte(){
 const x=mois().find(y=>y.s===wS),url=clubUrl();
 if(wKind==="libre"||!x)return store.get("vb_walibre")||"";
 const d="*"+jourH(x)+"*",o=mods[x.s]||{},note=o.note||"";
 if(wKind==="point")return shareTxt(x,url,true);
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
 if(regen){$("wtxt").value=wTexte();wMod=false}
 $("wtxt").placeholder=wKind==="libre"?"Ton message au groupe…":"";
 $("whint").textContent="WhatsApp s'ouvre avec ce message : choisis le groupe"+(GROUPE?" « "+GROUPE+" »":"")+" puis Envoyer. Il part de ton compte, sans robot."+(wS?"":" (Aucune séance à venir ce mois-ci : change de mois pour un message de séance.)")}
function openWa(s,kind,fromEdit){
 wS=s||null;wFrom=!!fromEdit;
 wdlg.querySelector("[data-back]").setAttribute("aria-label",wFrom?"Retour à la séance":"Retour au menu Administration");
 if(kind)wKind=kind;
 else if(s){const x=mois().find(y=>y.s===s);wKind=x&&!x.on?"annul":(mods[s]&&mods[s].debut!=null)?"horaire":"relance"}
 if(!s&&!wSeances().length)wKind="libre";
 wRender(true);closeD(xdlg);openD(wdlg);
 lireLien().then(neuf=>{if(neuf&&wdlg.open&&wKind!=="libre"&&!wMod)wRender(true)},()=>{});
 if(!jAll)api.joueurs().then(J=>{jAll=J;if(wdlg.open&&wKind!=="libre")wRender(true)},()=>{})}
$("admwa").onclick=()=>openWa(null,"relance");
$("wsel").onchange=e=>{wS=e.target.value;wRender(true)};
$("wkind").addEventListener("click",e=>{const b=e.target.closest("button[data-w]");if(!b||b.disabled)return;wKind=b.dataset.w;wRender(true);if(wKind==="libre")$("wtxt").focus()});
$("wtxt").addEventListener("input",()=>{wMod=true;if(wKind==="libre")store.set("vb_walibre",$("wtxt").value)});
$("wsend").onclick=()=>{const t=$("wtxt").value.trim();if(!t){toast("Écris d'abord un message.","err");return}
 window.open("https://wa.me/?text="+encodeURIComponent(t),"_blank","noopener")};
$("wcopy").onclick=async()=>{const t=$("wtxt").value.trim();if(!t)return;
 try{await navigator.clipboard.writeText(t);toast("Message copié : colle-le dans le groupe")}catch(e){$("wtxt").select();toast("Sélectionné : copie-le avec ton téléphone","err")}};

// lien du club : à poster dans le groupe, donne la lecture du site (jamais le droit de répondre pour quelqu'un)
const cdlg=$("cdlg");let cSur=false;
/** Relit le lien (l'autre admin a pu le changer) ; true s'il a changé. */
async function lireLien(nouveau){const r=await api.adminClub(admin,nouveau);if(!(r&&r.ok))throw Object.assign(new Error("lien"),{r});
 const k=String(r.code),neuf=store.get("vb_club")!==k;store.set("vb_club",k);return neuf}
async function cShow(nouveau){cSur=false;$("cnew").textContent="Changer le lien (ancien membre, lien donné par erreur)";$("cerr").textContent="";$("curl").value="Chargement…";$("cwa").disabled=$("ccopy").disabled=true;
 try{await lireLien(nouveau);$("curl").value=clubUrl();$("cwa").disabled=$("ccopy").disabled=false;if(nouveau)toast("Nouveau lien créé : poste-le dans le groupe.")}
 catch(e){$("curl").value="";if(e.r)adminErr($("cerr"),e.r);else $("cerr").textContent=panne(e)}}
$("admclub").onclick=()=>{closeD(xdlg);openD(cdlg);cShow(false)};
$("ccopy").onclick=()=>copier($("curl").value,"Lien copié : colle-le dans le groupe.");
$("cwa").onclick=()=>window.open("https://wa.me/?text="+encodeURIComponent("🏐 "+CLUB+" : le site des présences.\nOuvre ce lien une fois sur chaque appareil (réservé au groupe, ne le transfère pas) 👉 "+$("curl").value),"_blank","noopener");
$("cnew").onclick=()=>{if(cSur){cShow(true);return}cSur=true;$("cnew").textContent="Confirmer : nouveau lien (l'ancien ne marchera plus ; les joueurs déjà inscrits n'ont rien à faire)"};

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
 catch(e){box.hidden=true;$("perr").textContent=panne(e)}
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
   err=>{const el=$("plist").querySelector("[data-f=lien] [data-err]");if(el)el.textContent=panne(err)});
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
    if(comptes.some(c=>c.cle===old))renLocal(old,p.cle,p.nom);else load(true)}
   else{b.disabled=false;adminErr(er,r);er.className="hint ko"}}
  catch(err){b.disabled=false;ko(panne(err))}
  return}
 const rep=f.querySelector(".prep").checked;b.disabled=true;
 try{const r=await api.adminSupprJoueur(admin,p.cle,rep);
  if(r&&r.ok){pList=pList.filter(x=>x.cle!==p.cle);pAct=null;renderPlayers();ok("« "+p.nom+" » retiré"+(rep?", réponses supprimées.":", réponses gardées."));rPlayers=null;load(true)}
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
 rKeep.add(cle);rBusy.add(cle);$("eresp").textContent="";renderResp();render();
 const fail=t=>{rows=rows.filter(r=>!(r.cle===cle&&r.jour===jour));if(old)rows.push(old);$("eresp").textContent=t;render()};
 try{const r=await ecrire(()=>api.adminReponse(admin,cle,jour,st));
  if(!(r&&r.ok)){fail(AERR[r&&r.erreur]||"Erreur.");if(r&&r.erreur==="CODE"){closeD(edlg);quitAdmin()}}}
 catch(err){fail(panne(err))}
 rBusy.delete(cle);if(edlg.open&&rDay===jour){renderResp();const nb=$("rlist").querySelector(`[data-rcle="${CSS.escape(cle)}"][data-v="${b.dataset.v}"]`);if(nb)nb.focus()}
});
edlg.addEventListener("close",()=>{rDay=null;eDay=null;load()});

// calendrier (admin) : vacances modifiables, jours fériés et ponts en lecture seule
let vRows=[];
const vConnu=()=>cal.vacances.reduce((m,p)=>p.fin>m?p.fin:m,"");
const vBientot=()=>vConnu()<addD(iso(new Date()),120);   // moins de 4 mois de dates : il faut récupérer la suite
const majCal=()=>{$("admvacs").textContent=vBientot()?"⚠️ Vacances à compléter":"Vacances, jours fériés et ponts"};majCal();
function renderFer(){
 const L=[],a=iso(new Date());
 for(let s=a,f=addD(a,365);s<f;s=addD(s,1)){const c=cal.prevu(s);if(c.kind==="fer"||c.kind==="pont")L.push([s,c.why+(c.kind==="fer"?"":cal.vacances.some(v=>v.debut<=s&&s<v.fin)?" · calendrier scolaire":" · règle du club")])}
 $("vfern").textContent="("+L.length+")";
 $("vferl").innerHTML=L.map(([s,w])=>`<tr><td>${esc(fmtCourt(s))} ${s.slice(0,4)}</td><td>${esc(w.replace("Férié · ",""))}</td></tr>`).join("");
 const c=vConnu();$("vfin").textContent=!c?"⚠️ Aucune date de vacances : touche « Vérifier avec les dates officielles\u00a0».":(vBientot()?"⚠️ ":"")+"Vacances connues jusqu'au "+fmtCourt(c)+" "+c.slice(0,4)+(vBientot()?" : touche « Vérifier avec les dates officielles\u00a0».":".");
}
const vValid=r=>/^\d{4}-\d{2}-\d{2}$/.test(r.debut)&&/^\d{4}-\d{2}-\d{2}$/.test(r.fin)&&r.debut<r.fin&&r.nom;
const vJour=s=>fmtCourt(s)+" "+s.slice(0,4),vDates=o=>`officiel : du ${vJour(o.debut)}`+(o.sur?`, reprise ${vJour(o.fin)}`:", reprise pas encore publiée");
// origine de la période et résultat de la vérification (comparerVacances)
function vMarque(r,i){
 if(r.etat==="diff")return `<span class="ko">⚠️ Dates différentes, ${esc(vDates(r.o))}</span><span class="vc"><button type="button" class="btn ghost" data-vkeep="${i}">Garder</button><button type="button" class="btn ghost" data-vfix="${i}">Corriger</button></span>`;
 if(r.etat==="ok")return '<span class="ok">✅ Officielle, dates conformes</span>';
 if(r.etat==="nouv")return "➕ Officielle, ajoutée à l'enregistrement";
 if(r.etat==="absent")return "⚠️ Absente des dates officielles : gardée";
 if(r.officiel===false)return "✋ Ajoutée à la main"+(r.o?", "+esc(vDates(r.o)):"");
 return r.officiel?"📅 Officielle":"";
}
// relit les champs ; une période officielle dont on change une date devient « à la main » : la vérification n'y touchera plus
function vRead(){document.querySelectorAll("#vlist .vrow").forEach((el,i)=>{
 const r=vRows[i],debut=el.querySelector(".vb").value,fin=el.querySelector(".vf").value;r.nom=el.querySelector(".vn").value.trim();
 if(debut===r.debut&&fin===r.fin)return;
 r.debut=debut;r.fin=fin;
 if(r.o&&conforme(r,r.o)){r.officiel=true;r.etat="ok";r.o=null}else{r.officiel=false;r.etat="manu"}
})}
function renderVac(){
 $("vlist").innerHTML=vRows.map((r,i)=>`<div class="vrow"><input class="vn" id="vn${i}" value="${esc(r.nom)}" placeholder="Nom (ex. Noël 2027)" maxlength="60" aria-label="Nom de la période"><button class="del" data-vdel="${i}" aria-label="Supprimer la période">×</button><div class="vd"><label><small>Du</small><input type="date" class="vb" value="${esc(r.debut)}"></label><label><small>Reprise</small><input type="date" class="vf" value="${esc(r.fin)}"></label></div><div class="vm">${vMarque(r,i)}</div></div>`).join("")||'<p class="hint">Aucune période.</p>';
}
$("admvac").onclick=()=>{closeD(xdlg);vRows=cal.vacances.map(p=>({nom:p.nom,debut:p.debut,fin:p.fin,officiel:p.officiel??null}));$("verr").textContent=$("vres").textContent=$("vfres").textContent="";$("vfer").open=false;renderFer();renderVac();openD(vdlg)};
$("vlist").addEventListener("change",()=>{vRead();document.querySelectorAll("#vlist .vm").forEach((el,i)=>{el.innerHTML=vMarque(vRows[i],i)})});
$("vlist").addEventListener("click",e=>{
 const b=e.target.closest("[data-vdel],[data-vkeep],[data-vfix]");if(!b)return;vRead();
 const {vdel,vkeep,vfix}=b.dataset,i=+(vdel??vkeep??vfix),r=vRows[i];
 if(vdel)vRows.splice(i,1);
 else if(r.etat==="diff"){
  if(vkeep){r.officiel=false;r.etat="manu"}
  else{const o=r.o;r.debut=o.debut;if(o.sur||r.fin<=o.debut)r.fin=o.fin;if(r.nom.endsWith(A_VERIFIER))r.nom=o.nom;r.officiel=true;r.etat="ok";r.o=null}
 }
 renderVac();if(!vdel)$("vn"+i).focus({preventScroll:true});
});
$("vadd").onclick=()=>{vRead();vRows.push({nom:"",debut:"",fin:"",officiel:false});renderVac();$("vn"+(vRows.length-1)).focus()};
async function lireJson(url){const r=await fetch(url,{signal:AbortSignal.timeout(15000)});if(!r.ok)throw new Error(r.status);return r.json()}
async function verifFeries(){
 const a=iso(new Date());
 try{const {n,ecarts}=comparerFeries(await lireJson("https://calendrier.api.gouv.fr/jours-feries/metropole.json"),a,addD(a,365));
  $("vfres").textContent=ecarts.length?"⚠️ Jours fériés différents du service public : "+ecarts.map(vJour).join(", ")+".":"✅ Jours fériés : les "+n+" des 12 mois à venir sont conformes."}
 catch(e){$("vfres").textContent="Jours fériés non vérifiés : service public injoignable."}
}
// compare sans rien effacer ; rien n'est enregistré avant « Enregistrer le calendrier »
$("vofficiel").onclick=async()=>{
 const b=$("vofficiel"),z=$("vres");b.disabled=true;$("verr").textContent=$("vfres").textContent="";z.textContent="Vérification…";
 const f=verifFeries();
 try{
  const a=iso(new Date()),since=addD(a,-200);
  const off=lireOfficiel((await lireJson("https://data.education.gouv.fr/api/explore/v2.1/catalog/datasets/fr-en-calendrier-scolaire/records?where="+encodeURIComponent('zones="Zone A" and end_date>="'+since+'"')+"&select=description,start_date,end_date&group_by=description,start_date,end_date&limit=100")).results);
  if(!off.length)throw new Error("vide");
  vRead();vRows=comparerVacances(vRows,off,a,since);renderVac();
  const n=e=>vRows.filter(r=>r.etat===e).length,L=[["ok","✅","conforme"],["diff","⚠️","à vérifier"],["nouv","➕","nouvelle"],["absent","⚠️","absente de l'officiel"],["manu","✋","à la main"]].filter(x=>n(x[0])).map(([e,i,t])=>`${i} ${n(e)} ${t}${n(e)>1&&/^(conforme|nouvelle)$/.test(t)?"s":""}`);
  z.textContent="Vacances : "+L.join(" · ")+". Rien n'est effacé ; touche « Enregistrer le calendrier » pour garder le résultat.";
 }catch(e){z.textContent="Impossible de lire les dates officielles : tes périodes n'ont pas changé. Réessaie plus tard."}
 await f;b.disabled=false;
};
$("vsave").onclick=async()=>{
 vRead();const L=vRows.filter(r=>r.nom||r.debut||r.fin).map(r=>({nom:r.nom,debut:r.debut,fin:r.fin,officiel:r.officiel??(r.etat?false:null)}));
 const bad=L.find(r=>!vValid(r));if(bad){$("verr").textContent="Chaque période doit avoir un nom, un premier jour et une reprise après le premier jour"+(bad.nom?" (« "+bad.nom+" »).":".");return}
 const deb=L.map(r=>r.debut+r.nom);if(new Set(deb).size!==deb.length){$("verr").textContent="Deux périodes ont le même nom et le même premier jour.";return}
 L.sort((a,b)=>a.debut.localeCompare(b.debut));
 try{const r=await api.adminVacances(admin,L);
  if(r&&r.ok){cal.vacances=L;majCal();render();closeD(vdlg);toast("Calendrier enregistré")}else adminErr($("verr"),r)}
 catch(err){$("verr").textContent=RESEAU}
};
async function loadVac(){try{const L=await api.vacances();if(Array.isArray(L)&&L.length){cal.vacances=L.map(p=>({nom:String(p.nom),debut:String(p.debut),fin:String(p.fin),officiel:p.officiel??null}));majCal();render()}}catch(e){}}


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
  :cb.checked?(comptes.length>1?"Pour chaque personne":""):"Notification si tu n'as pas répondu"}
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
 $("hnote").innerHTML=note||"";$("hnote").hidden=!note;$("halt").hidden=true;$("hok").textContent=ok;hOk=fn||null;openD($("hdlg"))}
$("hok").onclick=()=>{if(hOk&&hOk.garde){hOk();return}closeD($("hdlg"));const f=hOk;hOk=null;if(f)f()};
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
// site ouvert par l'appli Android (?appli=1) : retenu pour cette visite seulement, car le site ne peut pas savoir si l'appli est désinstallée ensuite
let dansAppli=false;try{dansAppli=sessionStorage.getItem("vb_appli")==="1"}catch(e){}
if(new URLSearchParams(location.search).has("appli")){dansAppli=true;try{sessionStorage.setItem("vb_appli","1")}catch(e){}store.set("vb_appv",(parseInt(new URLSearchParams(location.search).get("v"),10)||0)+" "+Date.now());history.replaceState(null,"",location.pathname+location.hash)}
if(store.get("vb_apk")){store.del("vb_apk");store.del("vb_inst")}   // ancienne version : masquait l'installation pour toujours
// un seul lien selon le téléphone : Android 8+ = l'appli avec widget (l'icône simple reste possible dans sa fenêtre), sinon le site sur l'écran d'accueil
const appliAndroid=isAndroid&&+(/Android (\d+)/.exec(ua)||[0,8])[1]>=8;
let appliLa=false;   // appli Android détectée sur ce téléphone (navigateurs qui le permettent, voir related_applications du manifest)
async function chercheAppli(){if(!appliAndroid||!navigator.getInstalledRelatedApps)return;
 try{const x=(await navigator.getInstalledRelatedApps()).find(x=>x.platform==="play");appliLa=!!x;
  if(x&&/^1\.\d+$/.test(x.version||""))store.set("vb_appv",x.version.slice(2)+" "+Date.now());
  else if(!x&&nav==="chrome"&&!dansAppli)store.del("vb_appv");   // Chrome est fiable : appli désinstallée
  renderInst()}catch(e){}}
document.addEventListener("visibilitychange",()=>{if(document.visibilityState==="visible")chercheAppli().then(chercheMaj)});
// mise à jour de l'appli : version installée (donnée par l'appli à chaque ouverture, ?v=, ou par Chrome) comparée à la dernière publiée sur GitHub
const MAJ_DIRECTE=22;   // à partir de cette version, l'appli se met à jour elle-même (MajActivity)
let majN=0;             // numéro de la nouvelle version, 0 = rien à signaler
function versionAppli(){const [v,t]=(store.get("vb_appv")||"").split(" ").map(Number);return Date.now()-t<60*864e5?v:null}
// force : bouton « Vérifier les mises à jour » ; renvoie false si GitHub ne répond pas
async function chercheMaj(force){if(!appliAndroid)return;const v=versionAppli();let n=0,lu=false;
 if(v!==null||force){const [m,t]=(store.get("vb_apkv")||"").split(" ").map(Number);n=m||0;
  if(force||!(Date.now()-t<6*36e5))try{const r=await fetch("https://api.github.com/repos/ajt-volley/ajt-volley/releases/latest",{signal:AbortSignal.timeout(8000)});
   const k=r.ok&&/^apk-(\d+)$/.exec((await r.json()).tag_name);if(k){n=+k[1];lu=true;store.set("vb_apkv",n+" "+Date.now())}}catch(e){}}
 majN=(v!==null||lu)&&n>(v||0)?n:0;renderInst();return lu}   // version installée inconnue : on propose la dernière
$("majv").onclick=async()=>{const b=$("majv");b.disabled=true;b.textContent="Vérification…";const lu=await chercheMaj(true);b.disabled=false;
 if(lu&&majN)majGo();else b.textContent=lu?"✅ Appli à jour (version 1."+versionAppli()+")":"Vérification impossible. Réessaie dans un instant."};
function majGo(){closeD(dlg);if(!dansAppli){store.set("vb_majno",String(majN));renderInst()}   // dans le navigateur, on ne sait pas si la mise à jour a été faite : on ne redemande pas
 if(versionAppli()>=MAJ_DIRECTE)location.href="intent://maj#Intent;scheme=volleyajt;package=fr.ajtvolley.app;S.browser_fallback_url="+encodeURIComponent(APK)+";end";
 else aideAppli(true)}
$("majgo").onclick=majGo;$("majno").onclick=()=>{store.set("vb_majno",String(majN));renderInst()};
const INST=appliAndroid?"📲 Installer l'appli avec widget Oui / Non":"📲 Installer l'appli";
const peutInst=()=>!installee&&!dansAppli&&!appliLa&&store.get("vb_inst")!=="fait"&&(!!bip||isIOS||isAndroid);
function renderInst(){const ok=peutInst(),r=$("instrow"),c=$("inst"),plus=store.get("vb_inst")||"";
 $("maj").hidden=!majN||store.get("vb_majno")===String(majN);
 if(r){r.hidden=!majN&&!ok&&!(appliAndroid&&!dansAppli&&!appliLa);r.textContent=majN?"🔄 Mettre à jour l'appli (version 1."+majN+")":INST}
 const m=$("majv"),v=versionAppli();m.hidden=!!majN||!appliAndroid||!(dansAppli||appliLa);if(!m.disabled)m.textContent="🔄 Vérifier les mises à jour"+(v?" (appli 1."+v+")":"");
 if(c)c.hidden=!!majN||!ok||!comptes.length||(/^\d{4}-/.test(plus)&&plus>iso(new Date()))}
function installer(){if(appliAndroid)aideAppli();else installSimple()}
async function installSimple(){
 if(bip){const e=bip;bip=null;try{await e.prompt();const r=await e.userChoice;if(r&&r.outcome==="accepted"){store.set("vb_inst","fait");renderInst()}}catch(x){}return}
 aideInstall(false)}
function aideInstall(pourNotif){const N=NAVN[nav];
 const st=nav==="safari"?["Touche <b>Partager</b> (carré avec une flèche ↑, en bas de l'écran). Pas visible ? Touche d'abord <b>•••</b> en bas à droite","Fais défiler et touche <b>Sur l'écran d'accueil</b>","Touche <b>Ajouter</b>, puis ouvre <b>Volley AJT</b> depuis son icône"]
  :nav==="iosautre"?["Touche <b>Partager</b> (carré avec une flèche ↑)","Touche <b>Sur l'écran d'accueil</b> → <b>Ajouter</b>","Ouvre <b>Volley AJT</b> depuis son icône"]
  :nav==="samsung"?["Touche <b>≡</b> (en bas à droite)","<b>Ajouter la page à</b> → <b>Écran d'accueil</b>","Ouvre <b>Volley AJT</b> depuis son icône"]
  :[`Touche <b>⋮</b> (en ${nav==="brave"?"haut ou en bas":"haut"} à droite)`,"<b>Installer l'appli</b> ou <b>Ajouter à l'écran d'accueil</b> → <b>Installer</b>","Ouvre <b>Volley AJT</b> depuis son icône"];
 aide("Installer l'appli",pourNotif?"Sur iPhone, les rappels ne marchent qu'avec l'appli installée. C'est rapide :":"Une icône sur ton écran d'accueil, comme une vraie appli. Dans "+N+" :",st,
  nav==="iosautre"?"Pas de « Sur l'écran d'accueil » ? Ouvre ce site dans <b>Safari</b>.":isAndroid&&nav!=="chrome"?"💡 Avec <b>Chrome</b>, les rappels et leurs boutons Oui / Non marchent le mieux.":"",
  "J'ai compris")}
$("instgo").onclick=installer;$("instrow").onclick=()=>{if(majN)majGo();else{closeD(dlg);installer()}};
// appli Android (dossier android/, publiée par apk.yml) ; la fenêtre reste ouverte après « Télécharger » pour suivre les étapes
const APK="https://github.com/ajt-volley/ajt-volley/releases/latest/download/volley-ajt.apk";
function aideAppli(maj){
 const dl=()=>{location.href=APK;$("hok").textContent="Télécharger à nouveau";$("hnote").innerHTML="⬇️ Téléchargement lancé : passe à l'étape 2.<br>Bloqué à 100 % ? Ouvre "+SITE+" directement dans <b>"+NAVN[nav]+"</b> (menu <b>⋮</b> → <b>Ouvrir dans "+NAVN[nav]+"</b>) et recommence.";$("hnote").hidden=false};dl.garde=true;
 if(maj){aide("Mettre à jour l'appli","Version 1."+majN+" disponible. Ton widget et tes réponses sont gardés :",["Touche <b>Télécharger</b> (si ton navigateur demande : <b>Télécharger quand même</b>)","Ouvre <b>volley-ajt.apk</b> : dans les notifications ou le dossier <b>Téléchargements</b>","Touche <b>Mettre à jour</b>. Les fois suivantes, l'appli le fera elle-même en un geste."],"","Télécharger",dl);return}
 aide("Installer l'appli","Avec un widget pour répondre <b>Oui / Non</b> depuis l'écran d'accueil, sans ouvrir le site :",["Touche <b>Télécharger</b> (si ton navigateur demande : <b>Télécharger quand même</b>)","Ouvre <b>volley-ajt.apk</b> : dans les notifications ou le dossier <b>Téléchargements</b>","Android demande une autorisation, c'est normal hors Play Store : <b>Paramètres</b> → <b>Autoriser cette source</b> → <b>Installer</b>","Appui long sur l'icône <b>Volley AJT</b> → <b>Oui / Non</b>, puis suis les étapes"],"","Télécharger",dl);
 $("halt").hidden=installee||store.get("vb_inst")==="fait"}
$("halt").onclick=()=>{closeD($("hdlg"));installSimple()};
$("instgo").textContent=INST;
chercheAppli().then(chercheMaj);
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
if(actif&&!cur())actif=comptes[0]?comptes[0].cle:"";
view=moisProchain();
if(!connecter()){render();msg("Le service de réponses n'a pas pu se charger. Vérifie ta connexion puis recharge la page.","err");return}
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
// lien perso ouvert sur un autre appareil : #moi=<clé secrète> (anciens liens : ?moi=)
function lienPerso(){
 const j=new URLSearchParams(location.hash.slice(1)).get("moi")||new URLSearchParams(location.search).get("moi");if(!j)return;
 history.replaceState(null,"",location.pathname);
 if(!/^[0-9a-f-]{36}$/i.test(j)){toast("Lien perso incomplet : recopie-le en entier.","err",6000);return}
 api.lien(j).then(r=>{if(r&&r.ok){addCompte(String(r.cle),String(r.nom),j);render();baseMsg();if(ferme)load(true);toast("C'est bon : sur cet appareil, tu réponds pour "+r.nom+".","",6000)}
  else toast("Ce lien perso n'est plus valable : demande le nouveau à l'admin.","err",8000)}).catch(()=>toast(RESEAU,"err",6000))}
lienPerso();addEventListener("hashchange",lienPerso);
// lien du club posté dans le groupe : #club=<code>, gardé sur l'appareil pour la lecture
function lienClub(){
 const k=new URLSearchParams(location.hash.slice(1)).get("club");if(k===null)return;
 history.replaceState(null,"",location.pathname+location.search);
 if(!/^[0-9a-f-]{36}$/i.test(k)){toast("Lien du club incomplet : ouvre-le depuis le groupe WhatsApp.","err",6000);return}
 store.set("vb_club",k);if(demarre||ferme)load(true)}
lienClub();addEventListener("hashchange",lienClub);
// widget Android : #widget=<code> → le joueur l'autorise à répondre pour lui (le widget ne reçoit jamais sa clé)
function lienWidget(){
 const k=new URLSearchParams(location.hash.slice(1)).get("widget");if(!k)return;
 history.replaceState(null,"",location.pathname);
 const box=$("wgb"),err=t=>{$("wgerr").textContent=t};box.textContent="";$("wgst").textContent="";err("");
 openD($("wgdlg"));
 if(!/^[0-9a-f-]{36}$/i.test(k)){$("wgtxt").textContent="";err("Lien incomplet : retouche « Autoriser » dans le widget.");return}
 if(!comptes.length){$("wgtxt").textContent="Ce navigateur ne connaît pas encore ton prénom.";
  $("wgst").textContent="Tu réponds d'habitude dans un autre navigateur ? Reviens dans l'appli et touche « Autre navigateur ». Sinon, ouvre ici ton lien perso (Mon prénom → Mon lien perso, là où tu réponds d'habitude), puis recommence.";return}
 $("wgtxt").textContent="Il pourra seulement répondre Oui ou Non à ta place. Continue uniquement si tu viens de toucher « Autoriser » dans ton widget.";
 comptes.forEach(c=>{const b=document.createElement("button");b.type="button";b.className="btn";b.textContent="Autoriser pour "+c.nom;
  b.onclick=async()=>{const T=[...box.children],libre=()=>T.forEach(x=>{x.disabled=false});T.forEach(x=>{x.disabled=true});err("");
   try{const j=await cleDe(c);if(!j){closeD($("wgdlg"));return}
    const r=await api.widgetLier(j,k);
    if(r&&r.ok){box.textContent="";$("wgtxt").textContent="C'est fait : le widget répond pour "+r.nom+".";$("wgst").textContent="Reviens au widget (touche « C'est fait » s'il le propose).";return}
    libre();if(r&&r.erreur==="JETON"){closeD($("wgdlg"));perdu(c,"JETON")}
    else err(r&&r.erreur==="PERIME"?"Demande trop ancienne : dans le widget, touche « C'est fait » s'il le propose, puis « Autoriser ».":"Erreur.")}
   catch(e){libre();err(RESEAU)}};
  box.append(b)})}
lienWidget();addEventListener("hashchange",lienWidget);
depuisCopie();
(navigator.onLine===false?Promise.resolve():loadVac()).then(async()=>{if(!moved)view=moisProchain();await load();
 // plus rien à venir ce mois-ci (dernière séance annulée) : on affiche le mois de la suivante
 const p=moisProchain();
 if(!moved&&ready&&p.s&&(p.y!==view.y||p.m!==view.m)&&!mois().some(x=>x.on&&x.end>new Date())){await go(p.y,p.m);moved=false}
 demarre=true;if(actQ&&ready)raccourci()});
// joueurs de cet appareil : nom mis à jour s'il a été renommé, retiré si sa clé n'est plus valable (joueur retiré, lien changé)
comptes.slice().forEach(async c=>{try{
 if(!c.j){perdu(c,"DEJA");return}
 const r=await api.lien(c.j);
 if(r&&r.ok){if(String(r.cle)!==c.cle||String(r.nom)!==c.nom)renLocal(c.cle,String(r.cle),String(r.nom))}
 else if(r&&r.erreur==="JETON")perdu(c,"JETON")}catch(e){}});
// direct (Supabase Realtime, canal donné par api.mois) ; s'il est coupé, relecture chaque minute, sinon toutes les 5 min par sécurité
let liveT,direct=false;
function suivre(canal){ecouter(canal,t=>{if(t==="vacances"){loadVac();return}clearTimeout(liveT);liveT=setTimeout(load,400)},ok=>{direct=ok})}
setInterval(()=>{if(!document.hidden&&(!direct||!ready||Date.now()-charge>3e5))load()},60000);
document.addEventListener("visibilitychange",()=>{if(!document.hidden)load()});
addEventListener("online",()=>{loadVac();load()});
})();

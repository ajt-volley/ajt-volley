// Accès aux données — SEUL fichier qui parle à Supabase (ou à la démonstration locale si config.js est vide).
// L'interface (app.js) n'utilise que `api`, `store`/`D` (mémoire de l'appareil), `connecter` et `ecouter`.
// Toute fonction ajoutée ici existe dans les deux versions : `local` (démo, code admin 0000) et `distant` (Supabase).
const CFG=window.VOLLEY_CONFIG||{};
export const configured=!!(CFG.supabaseUrl&&CFG.supabaseKey);
export const demo=!configured;
export const normNom=n=>String(n||"").trim().replace(/\s+/g," ");
export const cleOf=n=>normNom(n).toLowerCase();

// ---------- mémoire de l'appareil ----------
export const store={get(k){try{return localStorage.getItem(k)}catch(e){return null}},set(k,v){try{localStorage.setItem(k,v)}catch(e){}},del(k){try{localStorage.removeItem(k)}catch(e){}}};
export const D={get(k,d){try{const v=JSON.parse(store.get(k)||"null");return v==null?d:v}catch(e){return d}},put(k,v){store.set(k,JSON.stringify(v))},del(k){store.del(k)}};

// ---------- démonstration locale ----------
const A=code=>code==="0000";
const uuid=()=>crypto.randomUUID?crypto.randomUUID():"10000000-1000-4000-8000-100000000000".replace(/[018]/g,c=>(c^crypto.getRandomValues(new Uint8Array(1))[0]&15>>c/4).toString(16));
const secCle=j=>{const S=D.get("vb_demo_sec",{});return Object.keys(S).find(k=>S[k]===j)||null};
const local={
 async existe(cle){return !!D.get("vb_demo_noms",{})[cle]},
 async inscrire(nom){nom=normNom(nom);const cle=cleOf(nom),N=D.get("vb_demo_noms",{}),S=D.get("vb_demo_sec",{});if(!nom||nom.length>40)return {erreur:"INVALIDE"};if(N[cle])return {erreur:"PRIS"};
  N[cle]=nom;S[cle]=uuid();D.put("vb_demo_noms",N);D.put("vb_demo_sec",S);return {ok:true,cle,nom,jeton:S[cle]}},
 async lien(j){const c=secCle(j),N=D.get("vb_demo_noms",{});return c&&N[c]?{ok:true,cle:c,nom:N[c]}:{erreur:"JETON"}},
 async migre(cle){const S=D.get("vb_demo_sec",{});if(!D.get("vb_demo_noms",{})[cle])return {erreur:"INCONNU"};if(S[cle])return {erreur:"DEJA"};S[cle]=uuid();D.put("vb_demo_sec",S);return {ok:true,jeton:S[cle]}},
 async adminLien(code,cle,nouveau){if(!A(code))return {erreur:"CODE"};const S=D.get("vb_demo_sec",{});if(!D.get("vb_demo_noms",{})[cle])return {erreur:"INCONNU"};if(nouveau||!S[cle])S[cle]=uuid();D.put("vb_demo_sec",S);return {ok:true,jeton:S[cle]}},
 async nomDe(cle){return D.get("vb_demo_noms",{})[cle]||null},
 async mois(a,b){const de=k=>D.get(k,[]).filter(r=>r.jour>=a&&r.jour<b);return {reponses:de("vb_demo_rep"),seances:de("vb_demo_seances")}},
 async fiches(){const N=D.get("vb_demo_noms",{}),P=Object.entries(D.get("vb_demo_prof",{})).filter(([c])=>N[c]);
  return {joueurs:Object.entries(N).map(([cle,nom])=>({cle,nom})),anniversaires:P.filter(([,p])=>p.anniv).map(([c,p])=>({nom:N[c],anniv:p.anniv})),absences:P.filter(([,p])=>p.absent!=null).map(([c,p])=>({cle:c,nom:N[c],jour:p.absent}))}},
 async adminClub(code,nouveau){if(!A(code))return {erreur:"CODE"};let k=D.get("vb_demo_club","");if(!k||nouveau){k=uuid();D.put("vb_demo_club",k)}return {ok:true,code:k}},
 _put(list){let R=D.get("vb_demo_rep",[]);list.forEach(x=>{R=R.filter(r=>!(r.cle===x.cle&&r.jour===x.jour));if(x.statut)R.push(x)});D.put("vb_demo_rep",R)},
 async put(j,list){const c=secCle(j),n=c&&D.get("vb_demo_noms",{})[c];if(!n)return {erreur:"JETON"};this._put(list.map(x=>({cle:c,nom:n,jour:x.jour,statut:x.statut})));return {ok:true}},
 async adminLogin(code){return A(code)?{ok:true}:{erreur:"CODE"}},
 async adminSet(code,jour,annulee,debut,fin,note){if(!A(code))return {erreur:"CODE"};const L=D.get("vb_demo_seances",[]).filter(r=>r.jour!==jour);L.push({jour,annulee,debut,fin,note});D.put("vb_demo_seances",L);return {ok:true}},
 async adminReset(code,jour){if(!A(code))return {erreur:"CODE"};D.put("vb_demo_seances",D.get("vb_demo_seances",[]).filter(r=>r.jour!==jour));return {ok:true}},
 async vacances(){return D.get("vb_demo_vac",[])},
 async adminVacances(code,liste){if(!A(code))return {erreur:"CODE"};D.put("vb_demo_vac",liste);return {ok:true}},
 async joueurs(){return (await this.fiches()).joueurs},
 async profil(j,email,anniv,absent,rappel){const cle=secCle(j);if(!cle)return {erreur:"JETON"};const P=D.get("vb_demo_prof",{});if(!email&&!anniv&&absent==null)delete P[cle];else P[cle]={email,anniv,absent,rappel:!!email&&(rappel==null?!!(P[cle]||{}).rappel:rappel)};D.put("vb_demo_prof",P);return {ok:true}},
 async rappelStop(){return {erreur:"INCONNU"}},
 async pushCle(){return null},async pushAbo(){return {ok:true}},async pushRetire(){return {ok:true}},
 async widgetLier(j){const c=secCle(j);return c?{ok:true,nom:D.get("vb_demo_noms",{})[c]}:{erreur:"JETON"}},
 async repMail(j,jour,statut){const N=D.get("vb_demo_noms",{}),c=Object.keys(N)[0];if(!c)return {erreur:"INCONNU"};if(statut)this._put([{cle:c,nom:N[c],jour,statut}]);
  const r=D.get("vb_demo_rep",[]).find(x=>x.cle===c&&x.jour===jour);return {ok:true,cle:c,nom:N[c],statut:r?r.statut:null}},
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
};

// ---------- Supabase ----------
let sb=null;
const DELAI=15000,PAGE=1000;   // réseau muet au bout de 15 s = erreur ; Supabase rend 1000 lignes au plus par requête
async function rpc(f,args){const {data,error}=await sb.rpc(f,args);if(error)throw error;return data}
async function lire(req){const {data,error}=await req(sb);if(error)throw error;return data}
async function lireTout(req){const out=[];for(let i=0;;i+=PAGE){const L=await lire(t=>req(t).range(i,i+PAGE-1));out.push(...L);if(L.length<PAGE)return out}}
function fetchDelai(url,o){const c=new AbortController(),t=setTimeout(()=>c.abort(),DELAI);
 return fetch(url,Object.assign({},o,{signal:c.signal})).finally(()=>clearTimeout(t))}
// Lecture réservée au club : clés de cet appareil (joueurs, puis lien du club), données par l'interface, essayées dans l'ordre.
let cles=()=>[];const refusees=new Set(),UUID=/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
export const lireAvec=f=>{cles=f};
/** avant : lecture publique, encore ouverte pour un appareil sans clé ou une base pas à jour (à retirer avec elle, voir CLAUDE.md). */
async function lireClub(f,args,avant){
 for(const k of cles()){if(!UUID.test(k)||refusees.has(k))continue;
  let r;try{r=await rpc(f,Object.assign({p_acces:k},args))}catch(e){if(absente(e))break;throw e}
  if(r&&r.ok)return r;
  if(!r||r.erreur!=="ACCES")throw new Error("lecture");
  refusees.add(k)}
 return avant()}
const distant={
 async existe(cle){return (await lire(t=>t.from("joueurs").select("cle").eq("cle",cle).limit(1))).length>0},
 async inscrire(nom){return rpc("inscrire",{p_nom:nom})},
 async lien(j){return rpc("lien_perso",{p_jeton:j})},
 async migre(cle){return rpc("cle_existante",{p_cle:cle})},
 async adminLien(code,cle,nouveau){return rpc("admin_lien",{p_code:code,p_cle:cle,p_nouveau:!!nouveau})},
 async nomDe(cle){const L=await lire(t=>t.from("joueurs").select("nom").eq("cle",cle).limit(1));return L[0]?L[0].nom:null},
 async mois(a,b){return lireClub("club_mois",{p_debut:a,p_fin:b},async()=>{const [reponses,seances]=await Promise.all([
  lireTout(t=>t.from("reponses").select("cle,nom,jour,statut").gte("jour",a).lt("jour",b).order("jour").order("cle")),
  lire(t=>t.from("seances").select("jour,annulee,debut,fin,note").gte("jour",a).lt("jour",b))]);return {reponses,seances}})},
 async fiches(){return lireClub("club_fiches",{},async()=>{const [joueurs,anniversaires,absences]=await Promise.all([
  lireTout(t=>t.from("joueurs").select("cle,nom,cree").order("nom").order("cle")),rpc("anniversaires",{}),rpc("absences",{})]);return {joueurs,anniversaires,absences}})},
 async adminClub(code,nouveau){return rpc("admin_club",{p_code:code,p_nouveau:!!nouveau})},
 async put(j,list){return rpc("repondre",{p_jeton:j,p_liste:list.map(x=>({jour:x.jour,statut:x.statut||null}))})},
 async adminLogin(code){return rpc("admin_connexion",{p_code:code})},
 async adminSet(code,jour,annulee,debut,fin,note){return rpc("admin_seance",{p_code:code,p_jour:jour,p_annulee:annulee,p_debut:debut,p_fin:fin,p_note:note})},
 async adminReset(code,jour){return rpc("admin_retablir",{p_code:code,p_jour:jour})},
 async vacances(){return lire(t=>t.from("vacances").select("nom,debut,fin").order("debut"))},
 async adminVacances(code,liste){return rpc("admin_vacances",{p_code:code,p_liste:liste})},
 async joueurs(){return (await distant.fiches()).joueurs},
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
 async widgetLier(j,code){return rpc("widget_lier",{p_jeton:j,p_code:code})},
 async repMail(jeton,jour,statut){return rpc("reponse_mail",{p_jeton:jeton,p_jour:jour,p_statut:statut||null})},
 async adminProfils(code){return rpc("admin_profils",{p_code:code})}
};
export const api=demo?local:distant;

/** Fonction absente de la base (supabase.sql pas encore appliqué) */
export const absente=e=>!!e&&(e.code==="PGRST202"||e.code==="42883");

/** Ouvre la connexion ; false si la bibliothèque Supabase n'a pas pu se charger. */
export function connecter(){
 if(demo)return true;if(!window.supabase)return false;
 sb=window.supabase.createClient(CFG.supabaseUrl,CFG.supabaseKey,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false},global:{fetch:fetchDelai}});
 return true}

/** Mises à jour en direct : simple signal « ça a changé », sans contenu, sur le canal secret donné par api.mois.
 *  surTable(nom de la table modifiée), surEtat(true = direct actif). Rappelable : ne fait rien si le canal est le même. */
let suivi="",canal=null;
export function ecouter(nom,surTable,surEtat){
 if(!sb||!nom||nom===suivi)return;
 try{if(canal)sb.removeChannel(canal);suivi=nom;
  canal=sb.channel(nom).on("broadcast",{event:"maj"},m=>surTable(m&&m.payload&&m.payload.t));
  canal.subscribe(st=>{if(nom===suivi)surEtat(st==="SUBSCRIBED")})}catch(e){surEtat(false)}}

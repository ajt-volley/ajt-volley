// Relance l'essai iPhone quand GitHub n'a trouvé aucune machine Apple libre (suivre-iphone.yml).
// Un vrai échec (la machine a démarré) n'est JAMAIS relancé : il doit rester visible.
import { pathToFileURL } from "node:url";

export const ESSAIS = 5, PAUSE = 15, SUIVI = 5;   // 5 passages en tout ; minutes avant de relancer, puis entre deux lectures

/** Que faire de ce passage ? run et jobs : réponses de l'API GitHub ; plusRecent : un autre essai existe pour la même branche. */
export function decider(run, jobs, plusRecent) {
  if (plusRecent) return "remplace";   // relancer l'ancien annulerait le nouveau (même groupe concurrency)
  if (run.status !== "completed") return "attendre";
  if (run.conclusion === "success") return "reussi";
  if (run.conclusion !== "failure") return "annule";   // arrêté à la main ou par un nouvel envoi
  if (!jobs.length || jobs.some(j => j.runner_id || j.steps?.length)) return "echec";
  return run.run_attempt >= ESSAIS ? "abandon" : "relancer";
}
export const TEXTES = {
  remplace: "Un essai plus récent existe pour cette branche : rien à relancer.",
  reussi: "Essai iPhone réussi.",
  annule: "Essai arrêté volontairement : rien à relancer.",
  echec: "Vrai échec : la machine Apple a démarré. Lire le journal de l'essai, pas de relance.",
  abandon: `Aucune machine Apple libre après ${ESSAIS} passages. Relancer plus tard : Actions → Essai iPhone → Re-run failed jobs.`,
};

async function api(chemin, method = "GET") {
  for (let i = 1; ; i++) try {
    const r = await fetch(`https://api.github.com/repos/${process.env.GITHUB_REPOSITORY}/actions/${chemin}`, { method, signal: AbortSignal.timeout(30000), headers: { Authorization: `Bearer ${process.env.GH_TOKEN}`, Accept: "application/vnd.github+json" } });
    if (!r.ok) throw new Error(`${method} ${chemin} : ${r.status}`);
    return method === "GET" ? await r.json() : null;
  } catch (e) { if (i === 3 || method !== "GET") throw e; await pause(1); }
}
const pause = min => new Promise(ok => setTimeout(ok, min * 60000));

async function etat(id) {
  const run = await api(`runs/${id}`), { jobs } = await api(`runs/${id}/jobs`);
  const { workflow_runs } = await api(`workflows/iphone.yml/runs?per_page=50&branch=${encodeURIComponent(run.head_branch)}`);
  return { run, quoi: decider(run, jobs, workflow_runs.some(r => r.event === run.event && r.run_number > run.run_number)) };
}
async function suivre(id) {
  for (;;) {
    let { run, quoi } = await etat(id);
    if (quoi === "relancer") {
      console.log(`Passage ${run.run_attempt} : aucune machine Apple libre. Relance dans ${PAUSE} min.`); await pause(PAUSE);
      ({ run, quoi } = await etat(id));   // la situation a pu changer pendant la pause
      if (quoi === "relancer") { await api(`runs/${id}/rerun-failed-jobs`, "POST"); console.log(`Passage ${run.run_attempt + 1} demandé.`); quoi = "attendre"; }
    }
    if (quoi !== "attendre") return console.log(quoi === "abandon" ? "::warning::" + TEXTES[quoi] : TEXTES[quoi]);
    await pause(SUIVI);
  }
}
if (import.meta.url === pathToFileURL(process.argv[1] || "").href) {
  if (!/^\d+$/.test(process.env.ESSAI || "")) throw new Error("ESSAI : numéro de l'essai attendu");
  await suivre(process.env.ESSAI);
}

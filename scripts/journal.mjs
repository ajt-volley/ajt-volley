// Résumé du run (Actions → run → Summary) et journal. Public : jamais de donnée personnelle ici.
import fs from "node:fs";
export function resume(lignes) {
  if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, lignes.join("\n") + "\n");
  console.log(lignes.join("\n"));
}

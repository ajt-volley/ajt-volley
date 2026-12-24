// Serveur d'essai de l'appli (apk.yml, propositions) : vraie base PostgreSQL + vrai PostgREST derrière les mêmes adresses que Supabase.
// /coupure?1 puis /coupure?0 simulent une panne de réseau. Aucune donnée réelle.
import http from "node:http";
import fs from "node:fs";
let coupe = false; const vus = [];   // adresses réellement ouvertes par le navigateur, partie # comprise
http.createServer((q, r) => {
  if (q.url.startsWith("/coupure")) { coupe = q.url.endsWith("1"); r.end("ok"); return; }
  if (q.url.startsWith("/site/")) { r.setHeader("Content-Type", "text/html; charset=utf-8"); r.end("<h1>Site d'essai</h1><script>fetch('/vu?'+encodeURIComponent(location.hash))</script>"); return; }
  if (q.url.startsWith("/vu?")) { vus.push(decodeURIComponent(q.url.slice(4))); r.end("ok"); return; }
  if (q.url === "/vus") { r.end(JSON.stringify(vus)); return; }
  if (q.url === "/maj/latest") { r.writeHead(302, { Location: "/tag/apk-99" }).end(); return; }   // comme GitHub : redirection vers la dernière version
  if (q.url === "/maj/latest/download/volley-ajt.apk") { const b = fs.readFileSync("maj.apk"); r.writeHead(200, { "Content-Length": b.length }).end(b); return; }
  if (coupe) { q.socket.destroy(); return; }
  const p = http.request({ port: 3001, path: q.url.replace("/rest/v1", ""), method: q.method, headers: { ...q.headers, host: "localhost" } }, s => {
    console.log(q.method, q.url.split("?")[0], s.statusCode);
    r.writeHead(s.statusCode, s.headers); s.pipe(r);
  });
  p.on("error", () => { r.writeHead(503).end(); }); q.pipe(p);
}).listen(3000);

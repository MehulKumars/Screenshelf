// Runs the app in a browser with sample screenshots, for working on the interface without a phone.
// Usage: npm run preview            build and serve on http://localhost:4173
//        npm run preview -- --built  serve the last build
import { execSync } from "node:child_process";
import { cpSync, createReadStream, existsSync, statSync } from "node:fs";
import { createServer } from "node:http";
import path from "node:path";

const root = path.join(import.meta.dirname, "..");
const dist = path.join(root, "dist");
if (!process.argv.includes("--built")) execSync("npx expo export --platform web", { cwd: root, stdio: "inherit" });
cpSync(path.join(root, "e2e/fixtures/images"), path.join(dist, "samples"), { recursive: true });
cpSync(path.join(root, "node_modules/@sqlite.org/sqlite-wasm/dist"), path.join(dist, "sqlite"), { recursive: true });

const TYPES = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".wasm": "application/wasm", ".png": "image/png", ".ttf": "font/ttf", ".css": "text/css", ".json": "application/json" };
createServer((req, res) => {
  const wanted = path.join(dist, path.normalize(decodeURIComponent(new URL(req.url, "http://x").pathname)));
  const file = wanted.startsWith(dist) && existsSync(wanted) && statSync(wanted).isFile() ? wanted : path.join(dist, "index.html");
  res.writeHead(200, { "Content-Type": TYPES[path.extname(file)] ?? "application/octet-stream" });
  createReadStream(file).pipe(res);
}).listen(4173, () => console.log("http://localhost:4173"));

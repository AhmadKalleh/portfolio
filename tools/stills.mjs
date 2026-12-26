// Takes one picture of every step of every scene: assets/scenes/<scene>-<step>.webp
// Phones, and browsers without WebGL, show these pictures in place of the live scene.
// Usage: node stills.mjs [scene]   (serve the site first: python -m http.server 8000)
import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const CHROME = process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const PAGE = 'http://localhost:8000/tools/stills.html';
const PORT = 9333;
const STEPS = { system: 4, library: 5, rental: 4, tiers: 4 };
const OUT = new URL('../assets/scenes/', import.meta.url);
const wait = (ms) => new Promise((done) => { setTimeout(done, ms); });

const browser = spawn(CHROME, ['--headless=new', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', `--remote-debugging-port=${PORT}`,
  `--user-data-dir=${mkdtempSync(join(tmpdir(), 'stills-'))}`, PAGE], { stdio: 'ignore' });
let page;
for (let i = 0; i < 60 && !page; i += 1) {
  await wait(250);
  try { page = (await (await fetch(`http://127.0.0.1:${PORT}/json`)).json()).find((tab) => tab.type === 'page'); } catch { /* Chrome is still starting */ }
}
const socket = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((done) => { socket.onopen = done; });
let id = 0;
const answers = new Map();
socket.onmessage = ({ data }) => { const answer = JSON.parse(data); answers.get(answer.id)?.(answer.result); };
async function run(expression) {
  id += 1;
  const mine = new Promise((done) => { answers.set(id, done); });
  socket.send(JSON.stringify({ id, method: 'Runtime.evaluate', params: { expression, awaitPromise: true, returnByValue: true } }));
  const { result, exceptionDetails } = await mine;
  if (exceptionDetails) throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text);
  return result.value;
}

mkdirSync(OUT, { recursive: true });
for (let i = 0; i < 40 && !(await run('Boolean(window.renderStill)')); i += 1) await wait(150);
for (const [name, steps] of Object.entries(STEPS)) {
  if (process.argv[2] && process.argv[2] !== name) continue;
  for (let step = 0; step < steps; step += 1) {
    const { picture, height, marks } = await run(`renderStill('${name}', ${step}, 1000)`);
    const data = Buffer.from(picture.split(',')[1], 'base64');
    writeFileSync(new URL(`${name}-${step}.webp`, OUT), data);
    console.log(`${name}-${step}.webp 1000x${height}, ${(data.length / 1024).toFixed(0)} KB${step === 0 ? ` ${JSON.stringify(marks)}` : ''}`);
  }
}
socket.close();
browser.kill();

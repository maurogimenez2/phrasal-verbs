// Valida el glosario y las preguntas antes de publicar.
// Uso: node tools/validar.js
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const root = path.join(__dirname, '..');
const ctx = { window: {} };
vm.createContext(ctx);
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const scripts = [...html.matchAll(/<script src="(data\/[^"]+)"/g)].map(m => m[1]);
for (const f of scripts) vm.runInContext(fs.readFileSync(path.join(root, f), 'utf8'), ctx, { filename: f });

const G = ctx.window.GLOSSARY, Q = ctx.window.QUESTIONS;
const errors = [], warn = [];
const ids = new Set();
const used = new Set();

for (const [k, e] of Object.entries(G)) {
  if (!e.m) errors.push(`glosario ${k}: falta m`);
  if (!['u', 'r', 'c'].includes(e.g)) errors.push(`glosario ${k}: grupo inválido`);
  if (e.g === 'r' && !e.alt) errors.push(`glosario ${k}: reemplazable sin alt`);
}

for (const q of Q) {
  const where = q.id || '(sin id)';
  if (ids.has(q.id)) errors.push(`${where}: id repetido`);
  ids.add(q.id);
  if ((q.s.match(/___/g) || []).length !== 1) errors.push(`${where}: la oración tiene que tener un solo ___`);
  if (!Array.isArray(q.o) || q.o.length !== 4) errors.push(`${where}: tiene que tener 4 opciones`);
  if (!Array.isArray(q.k) || q.k.length !== 4) errors.push(`${where}: k tiene que tener 4 entradas`);
  if (new Set(q.o).size !== 4) errors.push(`${where}: opciones repetidas`);
  if (!(q.a >= 0 && q.a <= 3)) errors.push(`${where}: a fuera de rango`);
  if (!['B2', 'C1', 'C2'].includes(q.lvl)) errors.push(`${where}: nivel inválido`);
  if (!['trabajo', 'vida'].includes(q.t)) errors.push(`${where}: contexto inválido`);
  if (!q.w) errors.push(`${where}: falta w`);
  if (!G[q.k[q.a]]) errors.push(`${where}: la correcta (${q.k[q.a]}) no está en el glosario`);
  q.k.forEach((k, i) => {
    if (k) { used.add(k); if (!G[k]) errors.push(`${where}: opción ${i} (${k}) no está en el glosario`); }
    if (i !== q.a && !k && !(q.n && q.n[i])) errors.push(`${where}: opción ${i} sin glosario ni nota`);
    if (i !== q.a && !(q.n && q.n[i])) warn.push(`${where}: opción ${i} sin nota propia`);
  });
  for (const txt of [q.s, q.w, ...Object.values(q.n || {})]) {
    if (/~~|!!!/.test(txt)) errors.push(`${where}: markdown no soportado`);
    if ((txt.match(/\*/g) || []).length % 2) errors.push(`${where}: asteriscos desparejos en "${txt.slice(0, 40)}..."`);
  }
}

const answers = {};
Q.forEach(q => { const k = q.k[q.a]; answers[k] = (answers[k] || 0) + 1; });
const groups = { u: 0, r: 0, c: 0 };
Q.forEach(q => { const e = G[q.k[q.a]]; if (e) groups[e.g]++; });
const ctxCount = { trabajo: 0, vida: 0 }, lvl = {};
Q.forEach(q => { ctxCount[q.t]++; lvl[q.lvl] = (lvl[q.lvl] || 0) + 1; });

console.log(`Preguntas: ${Q.length} | glosario: ${Object.keys(G).length} entradas, ${used.size} usadas`);
console.log(`Respuesta por grupo: usar ${groups.u}, reemplazables ${groups.r}, reconocer ${groups.c}`);
console.log(`Contexto: trabajo ${ctxCount.trabajo}, vida ${ctxCount.vida} | niveles: ${JSON.stringify(lvl)}`);
const rep = Object.entries(answers).filter(([, n]) => n > 2);
if (rep.length) console.log('Respuestas que se repiten más de 2 veces:', rep.map(([k, n]) => `${k} (${n})`).join(', '));
if (warn.length) console.log(`Avisos: ${warn.length} opciones sin nota propia (usan solo el glosario)`);
if (errors.length) { console.log('\nERRORES:'); errors.forEach(e => console.log(' - ' + e)); process.exit(1); }
console.log('OK');

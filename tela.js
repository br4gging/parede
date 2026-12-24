import { sala, novaChave, chaveValida, qrSvg, arte, vencidas, resolver, CENAS } from './core.js';
const $ = s => document.querySelector(s), H = new URLSearchParams(location.hash.slice(1)), AUTO = new URLSearchParams(location.search).has('auto');
let k = H.get('k'); if (!chaveValida(k)) k = localStorage.getItem('parede-tela'); if (!chaveValida(k)) k = novaChave(); localStorage.setItem('parede-tela', k); history.replaceState(null, '', location.pathname + location.search);
const link = new URL('./', location.href); link.search = ''; link.hash = 'k=' + k;

// ---- fotos guardadas só neste aparelho ----
const bd = new Promise((ok, no) => { const r = indexedDB.open('parede', 1); r.onupgradeneeded = () => r.result.createObjectStore('fotos'); r.onsuccess = () => ok(r.result); r.onerror = no; });
const loja = async (modo, f) => { const t = (await bd).transaction('fotos', modo).objectStore('fotos'); return new Promise((ok, no) => { const r = f(t); r.onsuccess = () => ok(r.result); r.onerror = no; }); };
let R, imgAtual, urlFoto;
async function imagem(id, forcar) {
  if (id === imgAtual && !forcar) return; imgAtual = id; let blob = null; try { blob = await loja('readonly', t => t.get(id)); } catch { }
  if (!blob) { const c = document.createElement('canvas'); arte(c, id); blob = await new Promise(f => c.toBlob(f, 'image/jpeg', .92)); }
  if (id !== imgAtual) return; const u = URL.createObjectURL(blob); $('#foto').style.backgroundImage = `url(${u})`; if (urlFoto) setTimeout(URL.revokeObjectURL, 2000, urlFoto); urlFoto = u;
}
const partes = new Map();
async function receberFoto(m) {
  if (!/^\w{3,20}$/.test(m.id) || !(m.n > 0 && m.n < 60) || !(m.i >= 0 && m.i < m.n)) return;
  const p = partes.get(m.id) || []; p[m.i] = m.b; partes.set(m.id, p); if (Object.keys(p).length < m.n) return; partes.delete(m.id);
  const b = Uint8Array.from(atob(p.join('')), c => c.charCodeAt(0)); await loja('readwrite', t => t.put(new Blob([b], { type: 'image/jpeg' }), m.id)); R.msg({ tipo: 'fotook', id: m.id }); if (R.estado.img === m.id) imagem(m.id, true);
}
// ---- cenas ----
const z = n => String(n).padStart(2, '0'), dia = d => `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}`, el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x !== undefined) e.textContent = x; return e; };
const FER = ['01-01', '04-21', '05-01', '09-07', '10-12', '11-02', '11-15', '11-20', '12-25'];
let ultMin = '';
function relogios(forcar) {
  const n = new Date(), min = dia(n) + n.getHours() + ':' + n.getMinutes(); if (min === ultMin && !forcar) return; ultMin = min; const s = R.estado;
  document.querySelectorAll('.hora').forEach(e => e.textContent = z(n.getHours()) + ':' + z(n.getMinutes())); document.querySelectorAll('.data').forEach(e => e.textContent = n.toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' }));
  $('.mes').textContent = n.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' }); const am = new Date(n); am.setDate(am.getDate() + 1);
  const fut = s.eventos.filter(e => new Date(e.em) > n - 36e5).sort((a, b) => a.em < b.em ? -1 : 1).slice(0, 5), L = fut.map(e => { const d = new Date(e.em), r = el('div', 'ev'); r.append(el('span', '', (dia(d) === dia(n) ? 'hoje' : dia(d) === dia(am) ? 'amanhã' : d.toLocaleDateString('pt-BR', { weekday: 'short' }).replace('.', '') + ' ' + d.getDate()) + ' ' + d.getHours() + 'h' + (d.getMinutes() ? z(d.getMinutes()) : '')), el('b', '', e.t)); return r; });
  for (const t of s.tarefas.filter(t => !t.ok).slice(0, 5 - L.length)) { const r = el('div', 'ev'); r.append(el('span', '', 'tarefa'), el('b', '', t.t)); L.push(r); } $('.prox').replaceChildren(...L);
  const y = n.getFullYear(), m = n.getMonth(), o = new Date(y, m, 1).getDay(), N = new Date(y, m + 1, 0).getDate(), tem = new Set(s.eventos.map(e => e.em.slice(0, 10))), tr = [];
  for (let i = 0; i < Math.ceil((o + N) / 7) * 7; i++) { if (i % 7 === 0) tr.push(el('tr')); const d = i - o + 1, td = el('td'); if (d > 0 && d <= N) { const K = dia(new Date(y, m, d)); td.className = [d < n.getDate() && 'p', d === n.getDate() && 't', FER.includes(K.slice(5)) && 'f', tem.has(K) && 'k'].filter(Boolean).join(' '); td.append(el('i', '', d)); } tr.at(-1).append(td); }
  $('#calendario tbody').replaceChildren(...tr);
}
{ const t = el('tr'); t.append(...['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'].map(x => el('th', '', x))); $('#calendario thead').append(t); }
// Lareira: fogo por ruído fractal na GPU
let fogo = null;
function acender(on) {
  if (!on) { fogo?.parar(); return; } if (fogo) return fogo.ir(); const cv = $('#lareira canvas'), g = cv.getContext('webgl'); if (!g) return;
  const sh = (t, s) => { const o = g.createShader(t); g.shaderSource(o, s); g.compileShader(o); if (!g.getShaderParameter(o, g.COMPILE_STATUS)) console.error(g.getShaderInfoLog(o)); return o; }, p = g.createProgram(); g.attachShader(p, sh(g.VERTEX_SHADER, 'attribute vec2 a;void main(){gl_Position=vec4(a,0,1);}'));
  g.attachShader(p, sh(g.FRAGMENT_SHADER, `precision highp float;uniform vec2 r;uniform float t;float h(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+1.),f.x),f.y);}float b(vec2 p){float v=0.,a=.5;for(int i=0;i<5;i++){v+=a*n(p);p=p*2.03+vec2(1.7,9.2);a*=.5;}return v;}
float seg(vec2 p,vec2 a,vec2 c){vec2 q=p-a,d=c-a;return length(q-d*clamp(dot(q,d)/dot(d,d),0.,1.));}
void main(){vec2 u=gl_FragCoord.xy/r;float A=r.x/r.y;vec2 p=vec2((u.x-.5)*A,u.y);float w=b(vec2(p.x*2.6,p.y*1.7-t*.9));vec2 q=vec2(p.x+(w-.5)*.42*(.25+p.y),p.y);float y=(q.y-.13)/.78;float f=b(vec2(q.x*4.2+9.,q.y*2.4-t*1.75)+w*.9);float larg=.62*A*.62*(1.-.62*clamp(y,0.,1.));float c=1.-smoothstep(larg*.35,larg,abs(q.x));float e=f*1.75*c-max(y,0.)*1.18+.12*c;e*=smoothstep(-.12,.05,y);float i=clamp(e*1.35,0.,1.);
vec3 k=mix(vec3(.45,.03,0.),vec3(1.,.32,.03),smoothstep(.12,.42,i));k=mix(k,vec3(1.,.72,.2),smoothstep(.38,.72,i));k=mix(k,vec3(1.,.95,.72),smoothstep(.72,1.,i));vec3 o=k*smoothstep(.05,.3,i);
float fl=.8+.2*b(vec2(t*2.1,3.));o+=vec3(.5,.13,.02)*.42*fl*exp(-length(vec2(p.x*.75/A*1.7,p.y-.12))*2.6);
for(int j=0;j<2;j++){float s=j==0?1.:-1.;vec2 a=vec2(-.42*A*.62*s,.075),d=vec2(.42*A*.62*s,.15);float l=seg(p,a,d)-.043;if(l<0.){float v=b(vec2(p.x*22.,p.y*70.));float br=smoothstep(.55,.8,b(p*vec2(15.,24.)+t*.12));o=mix(vec3(.10,.045,.02)*(.7+v),vec3(1.,.3,.05),br*.85*fl)+vec3(.5,.17,.03)*smoothstep(-.02,0.,l)*fl;}}
for(int j=0;j<14;j++){float m=float(j),ph=fract(t*(.1+.07*h(vec2(m,1.)))+h(vec2(m,2.)));vec2 s=vec2((h(vec2(m,floor(t*.1+m)))-.5)*A*.55+sin(ph*9.+m)*.05,.15+ph*.85);o+=vec3(1.,.5,.12)*(1.-ph)*.0000135/pow(length(p-s),2.2);}
o*=smoothstep(0.,.16,u.x)*smoothstep(0.,.16,1.-u.x)*smoothstep(0.,.14,1.-u.y)*smoothstep(0.,.03,u.y);gl_FragColor=vec4(o,1);}`)); g.linkProgram(p); g.useProgram(p); g.bindBuffer(g.ARRAY_BUFFER, g.createBuffer()); g.bufferData(g.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), g.STATIC_DRAW); g.enableVertexAttribArray(0); g.bindAttribLocation(p, 0, 'a'); g.vertexAttribPointer(g.getAttribLocation(p, 'a'), 2, g.FLOAT, false, 0, 0);
  const ur = g.getUniformLocation(p, 'r'), ut = g.getUniformLocation(p, 't'); let q = 0; const quadro = n => { const e = .6, W = Math.round(cv.clientWidth * e), h = Math.round(cv.clientHeight * e); if (cv.width !== W || cv.height !== h) { cv.width = W; cv.height = h; g.viewport(0, 0, W, h); } g.uniform2f(ur, W, h); g.uniform1f(ut, n / 1000 % 3600); g.drawArrays(g.TRIANGLES, 0, 3); q = requestAnimationFrame(quadro); };
  fogo = { ir() { if (!q) q = requestAnimationFrame(quadro); }, parar() { cancelAnimationFrame(q); q = 0; } }; fogo.ir();
}
// ---- despertador: a parede amanhece e um sino cresce por 1 min; para sozinho em 10 ----
let ac, alarme = null;
const audio = () => { try { ac ||= new AudioContext(); ac.resume(); } catch { } };
function despertar() { if (alarme) return; audio(); alarme = { t: Date.now(), nota: 0 }; $('#sol').style.opacity = 0; status(); }
function parar() { if (!alarme) return; alarme = null; $('#sol').style.opacity = 0; status(); }
setInterval(() => { if (!alarme) return; const s = (Date.now() - alarme.t) / 1000; if (s > 600) return parar(); $('#sol').style.opacity = Math.min(.9, s / 60); if (ac?.state === 'running' && s >= alarme.nota) { alarme.nota = s + (s < 60 ? 2.4 : 1.2); const v = Math.min(.5, .05 + s / 130), t0 = ac.currentTime; [523.25, 659.25, 783.99].forEach((f, i) => { const o = ac.createOscillator(), g = ac.createGain(); o.frequency.value = f; g.gain.setValueAtTime(.0001, t0 + i * .22); g.gain.exponentialRampToValueAtTime(v / 2, t0 + i * .22 + .02); g.gain.exponentialRampToValueAtTime(.0001, t0 + i * .22 + 1.8); o.connect(g).connect(ac.destination); o.start(t0 + i * .22); o.stop(t0 + i * .22 + 2); }); } }, 200);
// ---- mostrar o estado ----
let dragUrl = '', tDr;
function mostrar() {
  const s = R.estado, [l, t, r, b] = s.area, pos = e => Object.assign(e.style, { left: l * 100 + '%', top: t * 100 + '%', width: (r - l) * 100 + '%', height: (b - t) * 100 + '%' }); pos($('#palco')); pos($('#guia'));
  document.querySelectorAll('section').forEach(e => e.classList.toggle('on', e.id === s.scene)); document.body.classList.toggle('refor', s.boost); $('#escuro').style.opacity = 1 - s.bright; imagem(s.img); acender(s.scene === 'lareira');
  const L = s.tarefas.slice(0, 8).map(x => el('li', x.ok ? 'ok' : '', x.t)); $('#tarefas ul').replaceChildren(...(L.length ? L : [el('li', 'v', 'Nada para hoje.')]));
  const d = $('#dragao'), on = s.scene === 'dragao', u = 'dragao.html?a=' + s.area.map(v => v.toFixed(4)); clearTimeout(tDr); if (on) { if (dragUrl !== u) { dragUrl = u; d.src = u; } } else if (dragUrl) tDr = setTimeout(() => { dragUrl = ''; d.src = 'about:blank'; }, 1600); d.classList.toggle('on', on); relogios(true); if (s.rev) parear(false);
}
const parear = on => { if (on) $('#qr').innerHTML = qrSvg(link.href); $('#par').classList.toggle('on', on); };
const status = () => R.msg({ tipo: 'status', cena: R.estado.scene, alarme: !!alarme, som: ac?.state === 'running', tam: [innerWidth, innerHeight] });
let tG, tP;
R = await sala(k, 'tela', { estado: mostrar, msg(m) {
  if (m.tipo === 'ola') status(); else if (m.tipo === 'foto') receberFoto(m); else if (m.tipo === 'parar') parar(); else if (m.tipo === 'testar') despertar();
  else if (m.tipo === 'guia') { $('#guia').classList.add('on'); clearTimeout(tG); tG = setTimeout(() => $('#guia').classList.remove('on'), 3000); } else if (m.tipo === 'qr') { parear(true); clearTimeout(tP); tP = setTimeout(parear, 60000, false); } } });
mostrar(); if (!R.estado.rev) parear(true); setInterval(status, 15000);
let ult = Date.now(); setInterval(() => { const n = Date.now(); for (const { r, em } of vencidas(R.estado.rotinas, ult, n)) { const p = resolver(R.estado, r.alvo); if (p) R.mudar(p); if (r.alarme && n - em < 9e5) despertar(); } ult = n; relogios(); }, 1000);
let trava; const acordada = async () => { try { trava = await navigator.wakeLock?.request('screen'); } catch { } }; document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && acordada()); acordada();
if (!AUTO) { $('#ini').style.display = 'block'; document.body.style.cursor = 'default'; } else audio();
$('#ini').onclick = () => { audio(); $('#ini').remove(); document.body.style.cursor = ''; document.documentElement.requestFullscreen?.().catch(() => { }); acordada(); status(); };
addEventListener('keydown', e => { if (e.key === 'q') parear(!$('#par').classList.contains('on')); else if (alarme) parar(); }); $('#palco').onclick = $('#sol').onclick = parar;
window.parede = { get cena() { return R.estado.scene; }, nomes: CENAS };

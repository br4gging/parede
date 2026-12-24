// Núcleo compartilhado por tela e controle: estado, criptografia, MQTT, rotinas e QR.
export const CENAS = { quadro: 'Quadro', calendario: 'Calendário', tarefas: 'Tarefas', relogio: 'Relógio', lareira: 'Lareira', dragao: 'Dragão', apagada: 'Apagada' };
export const ARTES = { serra: 'Serra', mar: 'Mar', noite: 'Noite', dunas: 'Dunas' };
export const id = () => Math.random().toString(36).slice(2, 9);
export const inicial = () => ({ rev: 0, by: '', scene: 'quadro', bright: 1, img: 'serra', boost: true, area: [.05, .05, .95, .95], fotos: [], tarefas: [], eventos: [],
  padroes: [{ id: 'bomdia', name: 'Bom dia', scene: 'calendario', bright: 1 }, { id: 'noite', name: 'Noite', scene: 'lareira', bright: .5 }], rotinas: [] });

const num = (v, a, b, d) => typeof v === 'number' && isFinite(v) ? Math.min(b, Math.max(a, v)) : d;
const txt = (v, n) => String(v ?? '').slice(0, n);
const lista = (v, n, f) => Array.isArray(v) ? v.slice(0, n).filter(x => x && typeof x === 'object').map(f) : [];
export function limpar(s) {
  const d = inicial(); if (!s || typeof s !== 'object') return d;
  const cena = (v, p) => Object.hasOwn(CENAS, v) ? v : p;
  const a = Array.isArray(s.area) && s.area.length === 4 ? s.area.map(v => num(v, 0, 1, 0)) : d.area;
  return { rev: num(s.rev, 0, 1e12, 0), by: txt(s.by, 20), scene: cena(s.scene, 'quadro'), bright: num(s.bright, .1, 1, 1), img: txt(s.img, 20) || 'serra', boost: s.boost !== false,
    area: a[2] - a[0] >= .1 && a[3] - a[1] >= .1 ? a : d.area,
    fotos: lista(s.fotos, 12, f => ({ id: txt(f.id, 20), name: txt(f.name, 40), thumb: /^data:image\/jpeg;base64,[\w+/=]+$/.test(f.thumb) ? f.thumb : '' })),
    tarefas: lista(s.tarefas, 60, t => ({ id: txt(t.id, 20), t: txt(t.t, 120), ok: !!t.ok })),
    eventos: lista(s.eventos, 200, e => ({ id: txt(e.id, 20), t: txt(e.t, 120), em: /^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(e.em) ? e.em : '' })).filter(e => e.em),
    padroes: lista(s.padroes, 30, p => ({ id: txt(p.id, 20), name: txt(p.name, 40), scene: cena(p.scene, 'quadro'), bright: num(p.bright, .1, 1, 1), ...(p.img ? { img: txt(p.img, 20) } : {}) })),
    rotinas: lista(s.rotinas, 40, r => ({ id: txt(r.id, 20), on: !!r.on, time: /^([01]\d|2[0-3]):[0-5]\d$/.test(r.time) ? r.time : '07:00', days: Array.isArray(r.days) ? r.days.filter(x => x >= 0 && x < 7) : [], alvo: txt(r.alvo, 30), alarme: !!r.alarme })) };
}
export const maisNovo = (a, b) => a.rev > b.rev || (a.rev === b.rev && a.by > b.by);
// alvo de uma rotina: "s:cena" ou "p:idDoPadrao"
export function resolver(estado, alvo) {
  const [t, v] = [alvo.slice(0, 2), alvo.slice(2)];
  if (t === 's:' && Object.hasOwn(CENAS, v)) return { scene: v };
  const p = t === 'p:' && estado.padroes.find(x => x.id === v); if (!p) return null;
  return { scene: p.scene, bright: p.bright, ...(p.img ? { img: p.img } : {}) };
}
// Rotinas que venceram no intervalo (de, ate], da mais antiga para a mais nova.
export function vencidas(rotinas, de, ate) {
  const o = []; de = Math.max(de, ate - 864e5);
  for (const r of rotinas) if (r.on) for (const base of [de, ate]) {
    const c = new Date(base), [h, m] = r.time.split(':'); c.setHours(+h, +m, 0, 0);
    if (c > de && c <= ate && r.days.includes(c.getDay()) && !o.some(x => x.r === r)) o.push({ r, em: +c });
  }
  return o.sort((a, b) => a.em - b.em);
}

// ---- criptografia: AES-GCM com a chave do link; o tópico é um hash dela ----
const enc = new TextEncoder(), dec = new TextDecoder();
export const novaChave = () => btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=/g, '');
export const chaveValida = k => /^[\w-]{43}$/.test(k || '');
export async function cofre(k) {
  const raw = Uint8Array.from(atob(k.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
  const h = new Uint8Array(await crypto.subtle.digest('SHA-256', new Uint8Array([...enc.encode('parede-topico-v1'), ...raw])));
  const key = await crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt']);
  return { topico: 'parede1/' + [...h.slice(0, 16)].map(b => b.toString(16).padStart(2, '0')).join(''),
    async fechar(o) { const iv = crypto.getRandomValues(new Uint8Array(12)), c = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, enc.encode(JSON.stringify(o)))), r = new Uint8Array(12 + c.length); r.set(iv); r.set(c, 12); return r; },
    async abrir(b) { return JSON.parse(dec.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b.slice(0, 12) }, key, b.slice(12)))); } };
}

// ---- MQTT 3.1.1 mínimo sobre WebSocket (QoS 0) ----
const str = s => { const b = enc.encode(s); return [b.length >> 8, b.length & 255, ...b]; };
export function pacote(tipo, corpo) { const t = []; let n = corpo.length; do { let b = n % 128; n = Math.floor(n / 128); if (n) b |= 128; t.push(b); } while (n); const r = new Uint8Array(1 + t.length + corpo.length); r[0] = tipo; r.set(t, 1); r.set(corpo, 1 + t.length); return r; }
export function publicar(topico, dados, reter) { const t = str(topico), c = new Uint8Array(t.length + dados.length); c.set(t); c.set(dados, t.length); return pacote(0x30 | (reter ? 1 : 0), c); }
export function leitor(cb) {
  let buf = new Uint8Array(0);
  return novo => { const j = new Uint8Array(buf.length + novo.length); j.set(buf); j.set(novo, buf.length); buf = j;
    for (;;) { if (buf.length < 2) return; let n = 0, m = 1, i = 1; for (;;) { if (i >= buf.length) return; const b = buf[i++]; n += (b & 127) * m; m *= 128; if (!(b & 128)) break; if (i > 4) throw Error('pacote inválido'); }
      if (buf.length < i + n) return; const tipo = buf[0], c = buf.slice(i, i + n); buf = buf.slice(i + n);
      if (tipo >> 4 === 3) { const l = c[0] << 8 | c[1], q = tipo >> 1 & 3; cb('msg', dec.decode(c.slice(2, 2 + l)), c.slice(2 + l + (q ? 2 : 0))); } else cb(tipo >> 4, c); } };
}
export const SERVIDORES = ['wss://broker.emqx.io:8084/mqtt', 'wss://broker.hivemq.com:8884/mqtt'];
function ligar(url, topicos, ev) {
  let ws, ping, espera = 1000, fim = false, ok = false;
  const abrir = () => { ws = new WebSocket(url, 'mqtt'); ws.binaryType = 'arraybuffer';
    const ler = leitor((t, a, b) => { if (t === 2) { if (a[1]) return ws.close(); ws.send(pacote(0x82, [0, 1, ...topicos.flatMap(x => [...str(x), 0])])); } else if (t === 9) { ok = true; espera = 1000; ev.aberto(); } else if (t === 'msg') ev.msg(a, b); });
    ws.onopen = () => { ws.send(pacote(0x10, [...str('MQTT'), 4, 2, 0, 45, ...str('p' + id() + id())])); ping = setInterval(() => ws.readyState === 1 && ws.send(new Uint8Array([0xc0, 0])), 25000); };
    ws.onmessage = e => { try { ler(new Uint8Array(e.data)); } catch { ws.close(); } };
    ws.onclose = () => { clearInterval(ping); ok = false; ev.mudou(); if (!fim) setTimeout(abrir, espera = Math.min(espera * 1.7, 30000)); }; };
  abrir();
  return { get ok() { return ok; }, enviar(t, d, r) { if (ok && ws.readyState === 1) { ws.send(publicar(t, d, r)); return true; } return false; }, fechar() { fim = true; ws.close(); }, acordar() { if (!ok && ws.readyState > 1) { espera = 500; } } };
}

// ---- Sala: estado sincronizado entre tela e controles ----
export async function sala(chave, papel, ev) {
  const c = await cofre(chave), eu = papel[0] + id(), G = 'parede-estado-' + c.topico.slice(-8), vistos = new Map();
  let est; try { est = limpar(JSON.parse(localStorage.getItem(G))); } catch { est = inicial(); }
  const S = c.topico + '/s', M = c.topico + '/m';
  const guardar = () => { try { localStorage.setItem(G, JSON.stringify(est)); } catch { } };
  const todos = async (t, o, r) => { const b = await c.fechar(o); return conex.map(x => x.enviar(t, b, r)).some(Boolean); };
  const difundir = () => est.rev && todos(S, est, true);
  async function chegou(t, b) {
    if (!b.length) return; let o; try { o = await c.abrir(b); } catch { return; }
    if (t === S) { const n = limpar(o); if (maisNovo(n, est)) { est = n; guardar(); ev.estado(est, false); } else if (maisNovo(est, n)) { clearTimeout(chegou.t); chegou.t = setTimeout(difundir, 300 + Math.random() * 500); } return; }
    if (o.de === eu || Math.abs(Date.now() - o.ts) > 3e5 || vistos.has(o.mid)) return;
    vistos.set(o.mid, 1); if (vistos.size > 500) vistos.delete(vistos.keys().next().value);
    if (o.tipo === 'ola') difundir(); ev.msg?.(o);
  }
  const msg = o => todos(M, { ...o, de: eu, ts: Date.now(), mid: id() + id() }, false);
  const conex = []; for (const u of SERVIDORES) conex.push(ligar(u, [S, M], { msg: chegou, mudou: () => ev.conexao?.(conex.some(x => x.ok)), aberto: () => { ev.conexao?.(true); msg({ tipo: 'ola', papel }); setTimeout(difundir, 1500); } }));
  return { get estado() { return est; }, msg, mudar(p) { est = limpar({ ...est, ...p, rev: est.rev + 1, by: eu }); guardar(); ev.estado(est, true); clearTimeout(this.t); this.t = setTimeout(difundir, 60); }, get ligada() { return conex.some(x => x.ok); }, fechar() { conex.forEach(x => x.fechar()); } };
}

// ---- QR code versão 5-L (até 106 bytes) ----
export function qr(texto) {
  const N = 37, d = [...enc.encode(texto)]; if (d.length > 106) throw Error('texto longo demais');
  const bits = []; const põe = (v, n) => { for (let i = n - 1; i >= 0; i--) bits.push(v >> i & 1); }; põe(4, 4); põe(d.length, 8); d.forEach(b => põe(b, 8)); for (let i = 0; i < 4 && bits.length < 864; i++) bits.push(0); while (bits.length % 8) bits.push(0);
  const w = []; for (let i = 0; i < bits.length; i += 8) w.push(parseInt(bits.slice(i, i + 8).join(''), 2)); for (let i = 0; w.length < 108; i++) w.push(i % 2 ? 17 : 236);
  const E = [], L = []; for (let i = 0, x = 1; i < 255; i++) { E[i] = x; L[x] = i; x <<= 1; if (x > 255) x ^= 285; } const mul = (a, b) => a && b ? E[(L[a] + L[b]) % 255] : 0;
  let g = [1]; for (let i = 0; i < 26; i++) { const n = Array(g.length + 1).fill(0); g.forEach((c, j) => { n[j] ^= c; n[j + 1] ^= mul(c, E[i]); }); g = n; }
  const r = [...w, ...Array(26).fill(0)]; for (let i = 0; i < 108; i++) { const f = r[i]; if (f) g.forEach((c, j) => r[i + j] ^= mul(c, f)); }
  const tudo = [...w, ...r.slice(108)].flatMap(b => [7, 6, 5, 4, 3, 2, 1, 0].map(i => b >> i & 1));
  const m = Array.from({ length: N }, () => Array(N).fill(null)), set = (y, x, v) => { if (y >= 0 && x >= 0 && y < N && x < N) m[y][x] = v; };
  for (const [a, b] of [[0, 0], [0, N - 7], [N - 7, 0]]) for (let y = -1; y < 8; y++) for (let x = -1; x < 8; x++) { const k = Math.max(Math.abs(x - 3), Math.abs(y - 3)); set(a + y, b + x, k === 4 || k === 2 ? 0 : 1); }
  for (let y = -2; y < 3; y++) for (let x = -2; x < 3; x++) set(30 + y, 30 + x, Math.max(Math.abs(x), Math.abs(y)) === 1 ? 0 : 1);
  for (let i = 8; i < N - 8; i++) m[6][i] = m[i][6] = i % 2 ? 0 : 1; m[N - 8][8] = 1;
  const F = [1, 1, 1, 0, 1, 1, 1, 1, 1, 0, 0, 0, 1, 0, 0]; // nível L, máscara 0
  const P = [[8, 0], [8, 1], [8, 2], [8, 3], [8, 4], [8, 5], [8, 7], [8, 8], [7, 8], [5, 8], [4, 8], [3, 8], [2, 8], [1, 8], [0, 8]]; P.forEach(([y, x], i) => { m[y][x] = F[i]; if (i < 7) m[N - 1 - i][8] = F[i]; else m[8][N - 15 + i] = F[i]; });
  let k = 0, sobe = true; for (let x = N - 1; x > 0; x -= 2) { if (x === 6) x--; for (let i = 0; i < N; i++) { const y = sobe ? N - 1 - i : i; for (const X of [x, x - 1]) if (m[y][X] === null) m[y][X] = (tudo[k++] || 0) ^ ((y + X) % 2 === 0 ? 1 : 0); } sobe = !sobe; }
  return m;
}
export function qrSvg(t) { const m = qr(t), n = m.length + 8; let p = ''; m.forEach((l, y) => l.forEach((v, x) => { if (v) p += `M${x + 4} ${y + 4}h1v1h-1z`; })); return `<svg viewBox="0 0 ${n} ${n}" shape-rendering="crispEdges" role="img" aria-label="QR code de pareamento"><path fill="#fff" d="M0 0h${n}v${n}H0z"/><path d="${p}"/></svg>`; }

// ---- Artes geradas (sem imagens de terceiros) ----
export function arte(cv, nome, W = 1600, H = 900) {
  cv.width = W; cv.height = H; const c = cv.getContext('2d'); let s = 7; for (const x of nome) s = s * 31 + x.charCodeAt(0) >>> 0; const R = () => (s = s * 1664525 + 1013904223 >>> 0) / 4294967296;
  const P = { serra: [['#f7c77e', '#f3a66f', '#d98a7c'], ['#c98579', '#9d6b78', '#6c5270', '#43395c', '#231f3a'], [.68, .3, .07, '#fff2cf']], mar: [['#8ec5d6', '#d9e4d2', '#f8d9a8'], ['#4d95a8', '#2f7690', '#1f5a78', '#163f5c', '#0e2a42'], [.34, .33, .055, '#fffbe6']], noite: [['#0d1238', '#28285f', '#6a4a7d'], ['#3a3266', '#2a2752', '#1c1d40', '#11132d', '#090a1b'], [.74, .22, .045, '#f6efd2']], dunas: [['#f4d9b0', '#efb77f', '#e08a5b'], ['#d97f4c', '#c0643a', '#9a4a30', '#6e3228', '#42201f'], [.28, .26, .08, '#fff0c9']] }[nome] || null;
  if (!P) return arte(cv, 'serra', W, H); const [ceu, cam, sol] = P; const g = c.createLinearGradient(0, 0, 0, H * .75); ceu.forEach((x, i) => g.addColorStop(i / 2, x)); c.fillStyle = g; c.fillRect(0, 0, W, H);
  if (nome === 'noite') for (let i = 0; i < 260; i++) { c.globalAlpha = .3 + R() * .7; c.fillStyle = '#fff'; c.beginPath(); c.arc(R() * W, R() * H * .6, R() * 1.9 + .3, 0, 7); c.fill(); } c.globalAlpha = 1;
  const h = c.createRadialGradient(sol[0] * W, sol[1] * H, 0, sol[0] * W, sol[1] * H, H * .5); h.addColorStop(0, sol[3] + 'aa'); h.addColorStop(1, sol[3] + '00'); c.fillStyle = h; c.fillRect(0, 0, W, H); c.fillStyle = sol[3]; c.beginPath(); c.arc(sol[0] * W, sol[1] * H, sol[2] * H, 0, 7); c.fill();
  const liso = nome === 'mar' ? .12 : nome === 'dunas' ? .4 : 1;
  cam.forEach((cor, i) => { const b = H * (.48 + i * .115), a = H * (.10 + i * .012) * liso, f = [0, 1, 2, 3, 4, 5].map(k => [R() * 7, (nome === 'dunas' ? .7 : 1.3) * 1.95 ** k * (.8 + R() * .5), a / 1.75 ** k]); const gr = c.createLinearGradient(0, b - a, 0, b + H * .2); gr.addColorStop(0, cor); gr.addColorStop(1, cam[Math.min(i + 1, 4)]); c.fillStyle = gr; c.beginPath(); c.moveTo(0, H); for (let x = 0; x <= W; x += 3) { let y = b; for (const [p, q, r] of f) y += (nome === 'dunas' ? Math.sin(x / W * q * 6.28 + p) : 1 - 2 * Math.abs(Math.sin(x / W * q * 3.14 + p))) * r * .75; c.lineTo(x, y); } c.lineTo(W, H); c.fill();
    if (nome === 'mar') { c.fillStyle = '#fff'; for (let k = 0; k < 50; k++) { c.globalAlpha = R() * .22; c.fillRect(sol[0] * W + (R() - .5) * W * (.15 + i * .13), b + R() * H * .12, 20 + R() * 90, 2); } c.globalAlpha = 1; } });
  c.globalAlpha = .05; for (let i = 0; i < 9000; i++) { c.fillStyle = R() < .5 ? '#fff' : '#000'; c.fillRect(R() * W, R() * H, 2, 2); } c.globalAlpha = 1;
}

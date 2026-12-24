import test from 'node:test'; import assert from 'node:assert/strict';
import * as c from '../core.js';
const r = (time, days, x = {}) => ({ id: time, on: true, time, days, alvo: 's:relogio', alarme: false, ...x }), T = (d, h, m, s = 0) => +new Date(2026, 11, d, h, m, s);
test('rotina vence uma vez, só no dia certo e ligada', () => {
  const q = r('07:00', [3]); // quarta, 23/12/2026
  assert.equal(c.vencidas([q], T(23, 6, 59, 59), T(23, 7, 0)).length, 1);
  assert.equal(c.vencidas([q], T(23, 7, 0), T(23, 7, 0, 1)).length, 0);
  assert.equal(c.vencidas([q], T(24, 6, 59), T(24, 7, 1)).length, 0);
  assert.equal(c.vencidas([{ ...q, on: false }], T(23, 6, 59), T(23, 7, 1)).length, 0);
});
test('rotina atravessa a meia-noite e sai em ordem depois de o aparelho dormir', () => {
  assert.equal(c.vencidas([r('23:59', [3])], T(23, 23, 58), T(24, 0, 1)).length, 1);
  assert.deepEqual(c.vencidas([r('08:00', [4]), r('23:00', [3])], T(23, 22, 0), T(24, 9, 0)).map(x => x.r.time), ['23:00', '08:00']);
});
test('alvo resolve cena e padrão; alvo apagado não quebra', () => {
  const s = c.inicial(); assert.deepEqual(c.resolver(s, 's:lareira'), { scene: 'lareira' }); assert.equal(c.resolver(s, 'p:noite').bright, .5); assert.equal(c.resolver(s, 'p:sumiu'), null); assert.equal(c.resolver(s, 's:constructor'), null);
});
test('o mais novo vence, com desempate estável', () => { assert.ok(c.maisNovo({ rev: 2, by: 'a' }, { rev: 1, by: 'z' })); assert.ok(c.maisNovo({ rev: 2, by: 'b' }, { rev: 2, by: 'a' })); assert.ok(!c.maisNovo({ rev: 2, by: 'a' }, { rev: 2, by: 'a' })); });
test('estado malformado é saneado', () => { const s = c.limpar({ rev: 'x', scene: '__proto__', bright: 9, area: [1, 1, 0, 0], fotos: [{ thumb: 'javascript:1' }], rotinas: [{ time: '99:99' }], tarefas: 'oi' }); assert.equal(s.scene, 'quadro'); assert.equal(s.bright, 1); assert.deepEqual(s.area, c.inicial().area); assert.equal(s.fotos[0].thumb, ''); assert.equal(s.rotinas[0].time, '07:00'); assert.deepEqual(s.tarefas, []); });
test('cifra: ida e volta, chave errada falha e nada vaza', async () => { const k = c.novaChave(); assert.ok(c.chaveValida(k)); const a = await c.cofre(k), b = await c.cofre(c.novaChave()), m = await a.fechar({ t: 'segredo' }); assert.deepEqual(await a.abrir(m), { t: 'segredo' }); await assert.rejects(b.abrir(m)); assert.ok(!Buffer.from(m).includes('segredo')); assert.notEqual(a.topico, b.topico); assert.ok(!a.topico.includes(k)); });
test('MQTT: pacote grande chega em pedaços', () => { const d = new Uint8Array(70000).fill(9), p = c.publicar('a/b', d, true), o = []; const l = c.leitor((t, a, b) => o.push([t, a, b?.length])); l(p.slice(0, 1)); l(p.slice(1, 5000)); l(p.slice(5000)); l(new Uint8Array([0xd0, 0])); assert.deepEqual(o[0], ['msg', 'a/b', 70000]); assert.equal(o[1][0], 13); });

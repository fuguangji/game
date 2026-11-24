import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "../js");
await import(path.join(root, "main.js"));
const X = {};
for (const f of fs.readdirSync(root, { recursive: true }).filter((f) => f.endsWith(".js") && !f.startsWith("account"))) Object.assign(X, await import(path.join(root, f)));
const { G, fsm, SV } = X;

const boot = () => {
  SV.sel = 1; G.LO = [3]; X.applyLO(); X.setup();
  if (fsm.state !== "play") fsm.transition("play");
  G.pl.hp = G.pl.mhp = 1e7; G.en.length = 0; G.pendEn.length = 0; G.bl.length = 0;
};
const mk = (x, y, t = 0) => { const e = X.mkEn(t, x, y); G.en.push(e); return e; };

test("敵人推開：重疊的兩隻被推開、遠處的不動", () => {
  boot();
  let open = null; // 找一塊四周沒有牆的空地，避免被牆擋住而變成隨機失敗
  for (let r = 150; r < 700 && !open; r += 25)
    for (let k = 0; k < 24 && !open; k++) {
      const x = G.pl.x + Math.cos(k / 24 * Math.PI * 2) * r, y = G.pl.y + Math.sin(k / 24 * Math.PI * 2) * r;
      if (![[0, 0], [3, 0], [400, 400]].some(([dx, dy]) => X.blocked(x + dx, y + dy, 40))) open = { x, y };
    }
  assert.ok(open, "找得到空地");
  const a = mk(open.x, open.y), b = mk(open.x + 3, open.y), far = mk(open.x + 400, open.y + 400);
  const before = [a, b, far].map((e) => [e.x, e.y]);
  X.separateEnemies();
  assert.ok(Math.hypot(a.x - b.x, a.y - b.y) > 3, "重疊的兩隻被推開");
  assert.deepEqual([far.x, far.y], before[2], "遠處的不受影響");
});

test("敵人推開：大量敵人下，被動到的集合與逐對暴力比較完全相同", () => {
  boot();
  let seed = 7;
  const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32);
  const spots = [];
  for (let i = 0; i < 120; i++) spots.push([G.pl.x + (rnd() - 0.5) * 900, G.pl.y + (rnd() - 0.5) * 900]);
  spots.forEach(([x, y], i) => mk(x, y, i % 2 ? 0 : 3));
  const brute = new Set();
  for (let i = 0; i < G.en.length; i++) for (let j = i + 1; j < G.en.length; j++) {
    const a = G.en[i], b = G.en[j], m = a.r + b.r, ms = X.isB(a) || X.isB(b) ? m : m * 1.35;
    if (Math.hypot(b.x - a.x, b.y - a.y) < ms) { brute.add(i); brute.add(j); }
  }
  const start = G.en.map((e) => [e.x, e.y]);
  X.separateEnemies();
  const moved = new Set(G.en.map((e, i) => (e.x !== start[i][0] || e.y !== start[i][1] ? i : -1)).filter((i) => i >= 0));
  assert.ok(brute.size > 0, "測資要有重疊");
  const movedOutsideBrute = [...moved].filter((i) => !brute.has(i));
  assert.deepEqual(movedOutsideBrute, [], "沒碰到任何人的敵人不應該被動到");
});

test("導航快取：有視線時回傳即時的 a；沒視線時回傳快取的路徑；過了時間才重算", () => {
  boot();
  const e = mk(G.pl.x + 40, G.pl.y);
  G.time = 10;
  const first = X.nav(e, 1.0, 40);
  assert.ok(e.nvT > 10 && e.nvT <= 10.2, "下次重算時間在 0.1~0.2 秒後");
  const stamp = e.nvT;
  G.time = 10.05;
  const again = X.nav(e, 2.5, 40);
  assert.equal(e.nvT, stamp, "快取期間不重算");
  if (e.nvDirect) assert.equal(again, 2.5, "有視線：仍回傳當下的追擊角度");
  else assert.equal(again, first, "沒視線：回傳快取的路徑角度");
  G.time = 10.5;
  X.nav(e, 2.5, 40);
  assert.ok(e.nvT > 10.5, "過了時間就重算");
  // 各敵人的重算時間彼此錯開
  const ts = new Set();
  for (let i = 0; i < 8; i++) { const x = mk(G.pl.x + 60 + i, G.pl.y); G.time = 20; X.nav(x, 0, 60); ts.add(x.nvT); }
  assert.ok(ts.size >= 4, `重算時間要錯開（${ts.size} 種）`);
});

test("發光預算：每幀超過 GLOW_BUDGET 次帶發光的繪製後，後面的改成不發光；下一幀重新計算；0 不計入", () => {
  class Ctx { constructor() { this._b = 0; } get shadowBlur() { return this._b; } set shadowBlur(v) { this._b = v; } }
  const ctx = new Ctx();
  assert.equal(X.installGlowControl(ctx), true);
  X.profile.glow = 1;
  X.beginGlowFrame();
  for (let i = 0; i < X.GLOW_BUDGET; i++) { ctx.shadowBlur = 10; assert.equal(ctx._b, 10, `第 ${i + 1} 次仍在預算內`); }
  ctx.shadowBlur = 10;
  assert.equal(ctx._b, 0, "第 GLOW_BUDGET+1 次起不發光");
  ctx.shadowBlur = 0; // 歸零不算
  assert.equal(X.beginGlowFrame(), X.GLOW_BUDGET + 1, "回傳上一幀用掉幾次（預算內 + 超過的那一次）");
  ctx.shadowBlur = 10;
  assert.equal(ctx._b, 10, "新的一幀重新計算");
});

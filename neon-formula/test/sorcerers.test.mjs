import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "../js");
await import(path.join(root, "main.js"));
const X = {};
for (const f of fs.readdirSync(root, { recursive: true }).filter((f) => f.endsWith(".js") && !f.startsWith("account"))) Object.assign(X, await import(path.join(root, f)));
const { G, fsm, STG, SV, CH, enemyCatalog } = X;

const boot = (stage) => {
  SV.sel = stage;
  G.LO = [3];
  X.applyLO();
  X.setup();
  if (fsm.state !== "play") fsm.transition("play");
  G.pl.hp = G.pl.mhp = 1e7;
  G.en.length = 0;
  G.pendEn.length = 0;
};

test("術士：所有一般敵人都是術士，有術式名稱，圖例以術式名稱開頭", () => {
  const all = enemyCatalog.all();
  assert.ok(all.length >= 23, "原有術士、第二批 3 種與生日限定守衛");
  for (const d of all) {
    assert.match(d.name, /術士$/, `${d.name} 要叫「○○術士」`);
    assert.ok(d.art, `${d.name} 沒有術式名稱`);
    assert.ok(d.legend.startsWith(d.art + "："), `${d.name} 的圖例要以「${d.art}：」開頭`);
    if (d.elite) assert.ok(d.elite.n.startsWith("極·"), `${d.name} 的精英版名稱`);
  }
  assert.equal(new Set(all.map((d) => d.art)).size, all.length, "術式名稱不重複");
  assert.equal(new Set(all.map((d) => d.name)).size, all.length, "術士名稱不重複");
});

test("術士：既有具名術士與星願守衛使用宣告式攻擊開火", () => {
  for (const [name, bullet] of [
    ["焚天術士", "FIRE_BOLT"], ["雷鳴術士", "STORM_PELLET"], ["封印術士", "SEAL_TALISMAN"],
    ["瘴癘術士", "POISON_ORB"], ["星願術士", "STAR_WISH_METEOR"],
  ]) {
    const d = enemyCatalog.byName(name);
    assert.equal(d.attack.bullet, bullet);
    assert.ok(X.bulletCatalog.has(bullet));
    boot(1);
    const e = X.mkEn(d.typeId, G.pl.x + 200, G.pl.y);
    e.aim = 0; G.en.push(e); G.bl.length = 0;
    X.fire(e);
    assert.equal(G.bl.length, d.attack.ring || d.attack.count || 1, `${name} 一次發射的彈數`);
  }
  assert.equal(X.bulletCatalog.get("SEAL_TALISMAN").status.name, "seal");
  assert.equal(X.bulletCatalog.get("FIRE_BOLT").status.name, "burn");
});

test("生日限定關卡：保留星願守衛，並穿插既有術士，不新增敵人種類", () => {
  const birthday = X.BIRTHDAY_STAGE;
  assert.equal(birthday.hiddenEnemyType, enemyCatalog.byName("星願術士").typeId);
  assert.ok(birthday.foes.length >= 5);
  for (const name of birthday.foes) assert.doesNotThrow(() => enemyCatalog.byName(name));
  assert.ok(birthday.foes.every((name) => name !== "星願術士"));
  assert.equal(enemyCatalog.all().length, 23);
});
test("關卡：每個有目標波數的關卡都有簡介與主力術士，名稱都對得上；地形名稱都是已註冊的方塊", () => {
  const tileNames = new Set();
  for (let i = 1; X.tileDef(i); i++) tileNames.add(X.tileDef(i).name);
  for (const s of STG) {
    assert.ok(s.d && s.d.length > 8, `${s.n} 缺少簡介`);
    for (const k of Object.keys(s.terrain ?? {})) assert.ok(tileNames.has(k), `${s.n} 的地形「${k}」沒有註冊`);
    if (!s.g) continue;
    assert.ok(s.foes.length >= 3, `${s.n} 至少 3 種主力術士`);
    for (const n of s.foes) assert.doesNotThrow(() => enemyCatalog.byName(n), `${s.n} 的主力術士「${n}」不存在`);
  }
  assert.equal(STG[0].n, "試煉場");
});

test("關卡：生成敵人時，主力術士的比例明顯高於不分關卡的隨機", () => {
  const s = 6; // 虛空術場：縮影、封印、引力
  const foes = new Set(STG[s].foes.map((n) => enemyCatalog.byName(n).typeId));
  boot(s);
  let total = 0, hit = 0;
  for (let rep = 0; rep < 40; rep++) {
    G.en.length = 0;
    G.wave = 11; // 下一波 = 12：三種主力都已解鎖
    X.startWave();
    for (const e of G.en) { if (X.isBossType(e.t)) continue; total++; if (foes.has(e.t)) hit++; }
  }
  const unlocked = enemyCatalog.typesUnlockedBy(12).length, baseline = foes.size / unlocked;
  assert.ok(total > 200, `樣本數 ${total}`);
  assert.ok(hit / total > baseline + 0.08, `主力占比 ${(hit / total).toFixed(2)} 應明顯高於隨機的 ${baseline.toFixed(2)}`);
});

test("琈：新增 5 種接在最後，稀有度與效果正確", () => {
  const names = ["穿雲", "凝神", "靈樞", "破軍", "璇璣"];
  const at = names.map((n) => CH.findIndex((c) => c.n === n));
  assert.ok(at.every((i) => i >= 0), "五種都存在");
  assert.deepEqual(at, [...at].sort((a, b) => a - b), "依序加在最後");
  assert.equal(at[4], CH.length - 1);
  assert.deepEqual(at.map((i) => CH[i].r), [1, 2, 2, 3, 4]);
  const w = X.ALLWEAPON.getWeapon()[0], base = X.chipApply(w, []);
  const one = (n) => X.chipApply(w, [CH.findIndex((c) => c.n === n)]);
  assert.equal(one("穿雲").pierce, 1);
  assert.ok(one("穿雲").dmg < base.dmg && one("穿雲").life > base.life);
  assert.ok(one("凝神").cr >= 0.18 && one("凝神").cm >= 2 && one("凝神").cd > base.cd);
  assert.equal(one("靈樞").lk, 1);
  assert.ok(one("靈樞").rs < base.rs, "回復間隔縮短 = 彈藥回復變快");
  assert.ok(one("破軍").dmg > base.dmg && one("破軍").wd === (base.wd || 0) + 2 && one("破軍").kb > base.kb && one("破軍").v < base.v);
  const k = one("璇璣");
  assert.ok(k.hm === 1 && k.ch === 1 && k.bn >= 1 && k.cr >= 0.15 && k.cd < base.cd);
  for (const i of at) assert.ok(!/芯片/.test(CH[i].d + CH[i].n), "名稱與說明不含舊名稱");
});

test("琈：全站不再出現「芯片」字樣（介面、說明、程式內的顯示文字）", () => {
  const hits = [];
  const walk = (dir) => { for (const f of fs.readdirSync(dir, { withFileTypes: true })) { const p = path.join(dir, f.name); if (f.isDirectory()) walk(p); else if (/\.(js|css|md)$/.test(f.name) && fs.readFileSync(p, "utf8").includes("芯片")) hits.push(p); } };
  walk(root);
  assert.deepEqual(hits, []);
  assert.ok(!fs.readFileSync(path.join(root, "../index.dev.html"), "utf8").includes("芯片"));
});

test("術式圖鑑：資料來源完整（每把術式武器都找得到武器、技能都有名稱與說明）；術士術式頁用得到的欄位都在", () => {
  const techs = X.allTechniques(), weapons = X.ALLWEAPON.getWeapon();
  assert.ok(techs.length >= 13);
  for (const t of techs) {
    assert.ok(weapons.some((w) => w.name === t.weapon), `${t.weapon} 有對應武器`);
    assert.ok(t.skills.length > 0 && t.color, `${t.weapon} 有技能與顏色`);
    t.skills.forEach((sk, i) => { const f = X.skillFacts(sk, i); assert.ok(f.name && f.key, `${t.weapon} 技能 ${i} 有名稱與按鍵`); });
    for (const d of t.domains) assert.ok(X.domainFacts(d).name);
  }
  assert.deepEqual(X.stagesOfFoe("爆符術士"), STG.filter((s) => s.foes?.includes("爆符術士")).map((s) => s.n));
  assert.ok(X.stagesOfFoe("爆符術士").length >= 1);
  assert.deepEqual(X.stagesOfFoe("不存在術士"), []);
});

test("術式圖鑑：技能費用與術式場代價的文字", () => {
  assert.equal(X.skillFacts({ name: "甲", cost: 30, cd: 6, backlash: 0.04, desc: "說明" }, 0).facts, "30 能量 · 冷卻 6 秒 · 反噬 4% 最大生命");
  assert.equal(X.skillFacts({ name: "乙", cost: () => 1, hpCost: 0.1 }, 1).facts, "依狀況 · 代價 10% 最大生命");
  assert.equal(X.skillFacts({ name: "丙" }, 2).key, "C");
  assert.equal(X.domainFacts({ name: "丁", energyFrac: 0.5, hpFrac: 0.2 }).facts, "需要並消耗 50% 能量 · 消耗 20% 最大生命");
  assert.equal(X.domainFacts({ name: "戊" }).facts, "無額外代價");
});

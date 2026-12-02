/**
 * 一般敵人設定。每種敵人的所有屬性集中在同一筆資料（以前散在 9 張以編號對照的表裡）。
 * 資料表是 #私有欄位：外部只能透過方法取得唯讀的 EnemyDefinition，無法讀取或修改原始表。
 */
import { CreatureDefinition, assertNumber } from "./creature-definition.js";

/** 沒有手動指定 typeId 的敵人，從這個編號開始自動往上編（舊敵人保留原編號，因為程式裡有以編號寫死的行為） */
export const AUTO_ENEMY_ID_BASE = 100;

const deepFreeze = (o) => {
  if (o && typeof o === "object" && !Object.isFrozen(o)) { Object.freeze(o); Object.values(o).forEach(deepFreeze); }
  return o;
};

export class EnemyDefinition extends CreatureDefinition {
  #unlockWave;
  #preferredDistance;
  #attackCooldown;
  #recoveryTime;
  #telegraphDuration;
  #legend;
  #art;
  #attack;
  #elite;

  /**
   * @param {ConstructorParameters<typeof CreatureDefinition>[0] & {
   *   unlockWave: number, preferredDistance?: number|null, attackCooldown?: number|null,
   *   recoveryTime?: number|null, telegraphDuration?: number|null,
   *   legend?: string, art?: string, attack?: {bullet: string, count?: number, spread?: number, ring?: number}, elite?: object }} d
   */
  constructor(d) {
    super(d);
    const label = `敵人 ${d.typeId}`;
    this.#unlockWave = assertNumber(`${label} unlockWave`, d.unlockWave, { min: 1, integer: true });
    const optional = (name, v, min) => (v == null ? null : assertNumber(`${label} ${name}`, v, { min }));
    this.#preferredDistance = optional("preferredDistance", d.preferredDistance, 1);
    this.#attackCooldown = optional("attackCooldown", d.attackCooldown, 0.1);
    this.#recoveryTime = optional("recoveryTime", d.recoveryTime, 0);
    this.#telegraphDuration = optional("telegraphDuration", d.telegraphDuration, 0.05);
    if (d.legend != null && typeof d.legend !== "string") throw new TypeError(`${label} legend 必須是字串`);
    this.#legend = d.legend ?? null;
    if (d.art != null && typeof d.art !== "string") throw new TypeError(`${label} art 必須是字串（這隻術士施放的術式名稱）`);
    this.#art = d.art ?? null;
    this.#attack = d.attack == null ? null : EnemyDefinition.#checkAttack(label, d.attack);
    if (d.elite != null && (typeof d.elite.n !== "string" || !Array.isArray(d.elite.fx))) throw new TypeError(`${label} elite 需要 n（名稱）與 fx（效果說明陣列）`);
    this.#elite = d.elite == null ? null : deepFreeze(structuredClone(d.elite));
    Object.freeze(this);
  }

  static #checkAttack(label, a) {
    if (typeof a.bullet !== "string" || !a.bullet) throw new TypeError(`${label} attack.bullet 必須是子彈名稱（見 bullet-catalog.js）`);
    const count = assertNumber(`${label} attack.count`, a.count ?? 1, { min: 1, integer: true });
    const spread = assertNumber(`${label} attack.spread`, a.spread ?? 0, { min: 0 });
    const ring = a.ring == null ? 0 : assertNumber(`${label} attack.ring`, a.ring, { min: 1, integer: true });
    return Object.freeze({ bullet: a.bullet, count, spread, ring });
  }

  /** 第幾波開始出現 */
  get unlockWave() { return this.#unlockWave; }
  /** 想與玩家保持的距離（遠程敵人會前進或後退來維持）；null = 不維持 */
  get preferredDistance() { return this.#preferredDistance; }
  /** 兩次攻擊之間的基礎冷卻（秒） */
  get attackCooldown() { return this.#attackCooldown; }
  /** 攻擊後的僵直時間（秒） */
  get recoveryTime() { return this.#recoveryTime; }
  /** 攻擊前的預警時間（秒）；null = 使用預設 0.45 秒 */
  get telegraphDuration() { return this.#telegraphDuration; }
  /** 這隻術士施放的術式名稱（顯示在圖鑑與訓練場） */
  get art() { return this.#art; }
  /** 圖鑑上的一句話說明；沒寫就不會出現在圖鑑圖例 */
  get legend() { return this.#legend; }
  /**
   * 宣告式攻擊（不必寫程式）：每次開火發射 bullet 這顆子彈。
   * count > 1 → 扇形，spread 是整個扇形的展開弧度；ring = n → 一圈 n 發。
   * 沒有宣告就走 enemy-ai.js 裡以編號寫的專屬行為。
   */
  get attack() { return this.#attack; }
  /** 精英版資料（名稱、血量/速度倍率、效果說明…）；沒有就不會有精英版 */
  get elite() { return this.#elite; }
}

export class EnemyCatalog {
  /** 全域敵人速度倍率 */
  static #SPEED_SCALE = 0.5;

  /** 圖示用的額外形狀（不是敵人，但 e22 這類圖示會用到） */
  static #EXTRA_ICON_SHAPES = { 22: { sides: 40, innerRatio: 1 } };

  static #ROWS = [
    { typeId: 0, name: "疾行術士", art: "縮地", radius: 13, maxHealth: 30, moveSpeed: 125, color: "#ff51a5", scoreValue: 100, mass: 1, unlockWave: 1,
      dodge: { skill: 0.15, mistakeChance: 0.4 },
      legend: "縮地：貼身衝撞",
      elite: {
        n: "極·神行縮地",
        hk: 55 / 30,
        sk: 150 / 125,
        fx: ["奔跑時在身後留下火焰痕跡", "撞到你後會短暫加速", "撞擊更凶、破牆更快"],
      } },
    { typeId: 1, name: "穿心術士", art: "貫星", radius: 14, maxHealth: 40, moveSpeed: 80, color: "#ff9a3d", scoreValue: 200, mass: 1, unlockWave: 2,
      usesLineTelegraph: true, preferredDistance: 300, attackCooldown: 2.3, recoveryTime: 0.8, dodge: { skill: 0.55, mistakeChance: 0.2 },
      legend: "貫星：預判單發",
      elite: {
        n: "極·追魂貫星",
        hk: 65 / 40,
        sk: 85 / 80,
        pref: 320,
        cd: 1.9,
        lead: [480, null, 1],
        fx: ["子彈更快更痛，預判更準", "每第 3 發是橘色穿透彈，能穿過一面牆（預警線也會變橘色）"],
      } },
    { typeId: 2, name: "扇影術士", art: "千羽散", radius: 15, maxHealth: 60, moveSpeed: 70, color: "#bd70ff", scoreValue: 250, mass: 1.5, unlockWave: 3,
      usesLineTelegraph: true, preferredDistance: 210, attackCooldown: 2.8, recoveryTime: 0.9, dodge: { skill: 0.3, mistakeChance: 0.3 },
      legend: "千羽散：5 發扇形",
      elite: {
        n: "極·萬羽散",
        hk: 90 / 60,
        sk: 75 / 70,
        pref: 220,
        cd: 2.4,
        fx: ["一次射出 7 發，比原版更寬更密", "每第 2 次攻擊變成雙重散射：先射窄扇形，0.3 秒後再補一波寬扇形（橘色）"],
      } },
    { typeId: 3, name: "爆符術士", art: "炎符", radius: 13, maxHealth: 35, moveSpeed: 75, color: "#9dff3d", scoreValue: 220, mass: 1, unlockWave: 4,
      shape: { sides: 5, innerRatio: 1 }, telegraphRadius: 64, telegraphDuration: 0.9, preferredDistance: 260, attackCooldown: 3, recoveryTime: 1.3,
      dodge: { skill: 0.35, mistakeChance: 0.3 },
      legend: "炎符：延遲炸彈",
      elite: {
        n: "極·連環炎符",
        hk: 55 / 35,
        sk: 80 / 75,
        cd: 2.6,
        tl: 0.75,
        rg: 70,
        lead: [1e5, 0.75, 1],
        fx: ["一次丟 2～3 顆炸彈，範圍更大、傷害更高", "炸彈落地後會彈跳一次，再爆炸"],
      } },
    { typeId: 4, name: "凝霜術士", art: "霜縛", radius: 13, maxHealth: 35, moveSpeed: 80, color: "#4de1ff", scoreValue: 200, mass: 1, unlockWave: 5,
      shape: { sides: 4, innerRatio: 1 }, usesLineTelegraph: true, preferredDistance: 240, attackCooldown: 2.6, recoveryTime: 0.8,
      dodge: { skill: 0.5, mistakeChance: 0.25 },
      legend: "霜縛：命中減速",
      elite: {
        n: "極·寒獄霜縛",
        hk: 55 / 35,
        sk: 85 / 80,
        fx: ["子彈更快，減速效果更強，可疊 2 層（疊滿時移速只剩 30%）", "每第 4 發是冰霜彈（淺藍色），命中後在原地留下 1.5 秒減速場"],
      } },
    { typeId: 5, name: "引力術士", art: "天樞引", radius: 14, maxHealth: 50, moveSpeed: 60, color: "#ff4dff", scoreValue: 260, mass: 1.2, unlockWave: 8,
      shape: { sides: 12, innerRatio: 0.55 }, telegraphRadius: 130, preferredDistance: 220, attackCooldown: 6, recoveryTime: 1.2,
      dodge: { skill: 0.25, mistakeChance: 0.35 },
      legend: "天樞引：吸力力場",
      elite: {
        n: "極·天樞崩引",
        hk: 80 / 50,
        sk: 65 / 60,
        cd: 5.0,
        rg: 160,
        fx: ["吸力區更大、持續更久、拉力更強", "吸力期間持續造成輕微傷害", "吸力結束時向外爆發，把你推開並造成傷害"],
      } },
    { typeId: 6, name: "役靈術士", art: "百鬼召", radius: 16, maxHealth: 70, moveSpeed: 55, color: "#3dffb0", scoreValue: 300, mass: 1.2, unlockWave: 6,
      shape: { sides: 8, innerRatio: 1 }, telegraphRadius: 26, preferredDistance: 300, attackCooldown: 4.5, recoveryTime: 1.1,
      dodge: { skill: 0.2, mistakeChance: 0.35 },
      legend: "百鬼召：召喚小怪",
      elite: {
        n: "極·百鬼夜行",
        hk: 110 / 70,
        sk: 60 / 55,
        cd: 3.8,
        fx: ["一次召喚 3 隻更快更硬的小怪", "召喚物出生後有 0.8 秒無敵（周圍有保護圈）"],
      } },
    { typeId: 7, name: "天光術士", art: "天穹裁", radius: 14, maxHealth: 45, moveSpeed: 65, color: "#ff5a73", scoreValue: 280, mass: 1.5, unlockWave: 10,
      shape: { sides: 6, innerRatio: 0.45 }, usesLineTelegraph: true, preferredDistance: 320, attackCooldown: 3.2, recoveryTime: 1.3,
      dodge: { skill: 0.6, mistakeChance: 0.15 },
      legend: "天穹裁：瞬發光束",
      elite: {
        n: "極·天穹連裁",
        hk: 70 / 45,
        sk: 70 / 65,
        pref: 340,
        lead: [1e5, null, 0.7],
        fx: ["射線更長更寬，傷害更高；射線末端會打破 1～2 格方塊", "光束持續 0.9 秒，會慢慢轉向追著你", "光束結束後沿路留下一排灼燒地面"],
      } },
    { typeId: 8, name: "破陣術士", art: "崩山勢", radius: 17, maxHealth: 90, moveSpeed: 90, color: "#c0c8ff", scoreValue: 320, mass: 2.5, unlockWave: 11,
      usesLineTelegraph: true, dodge: { skill: 0.1, mistakeChance: 0.4 },
      legend: "崩山勢：蓄力撞擊",
      elite: {
        n: "極·崩山蓄勢",
        hk: 140 / 90,
        sk: 95 / 90,
        fx: ["蓄力時會把附近的小怪吸過來", "撞到牆會反彈一次，繼續衝刺", "衝刺結束留下一小塊減速區"],
      } },
    { typeId: 9, name: "結界術士", art: "玄壁", radius: 15, maxHealth: 60, moveSpeed: 60, color: "#ffd23a", scoreValue: 270, mass: 2, unlockWave: 14,
      shape: { sides: 8, innerRatio: 0.5 }, telegraphRadius: 70, preferredDistance: 260, attackCooldown: 5, recoveryTime: 1.2,
      dodge: { skill: 0.3, mistakeChance: 0.3 },
      legend: "玄壁：圍困玩家",
      elite: {
        n: "極·玄壁收縮",
        hk: 95 / 60,
        sk: 65 / 60,
        cd: 4.2,
        fx: ["築出 10 面更耐打的牆，會慢慢向中心收縮", "牆會定期射出小子彈", "牆被打破時會產生小爆炸"],
      } },
    { typeId: 10, name: "輪轉術士", art: "環佩劫", radius: 14, maxHealth: 55, moveSpeed: 60, color: "#ff9ad5", scoreValue: 290, mass: 1.2, unlockWave: 9,
      shape: { sides: 14, innerRatio: 0.6 }, telegraphRadius: 34, preferredDistance: 200, attackCooldown: 3, recoveryTime: 1,
      dodge: { skill: 0.3, mistakeChance: 0.3 },
      legend: "環佩劫：旋轉彈環",
      elite: {
        n: "極·環佩輪轉",
        hk: 85 / 55,
        sk: 65 / 60,
        cd: 2.5,
        fx: ["12 發彈環，起始角度會隨時間旋轉", "同時射出外層彈環，外層較快但傷害較低"],
      } },
    { typeId: 11, name: "縮影術士", art: "影遁", radius: 13, maxHealth: 40, moveSpeed: 70, color: "#8787ff", scoreValue: 300, mass: 1, unlockWave: 12,
      shape: { sides: 10, innerRatio: 0.5 }, telegraphRadius: 24, preferredDistance: 240, attackCooldown: 2.8, recoveryTime: 0.8,
      dodge: { skill: 0.5, mistakeChance: 0.25 },
      legend: "影遁：閃現後連射",
      elite: {
        n: "極·雙影遁",
        hk: 60 / 40,
        sk: 75 / 70,
        fx: ["閃現後連射 4 發扇形彈", "閃現的原地會留下殘影，0.3 秒後殘影也開一槍"],
      } },
    { typeId: 12, name: "蠱術士", art: "孳生", radius: 20, maxHealth: 100, moveSpeed: 75, color: "#ff7a5a", scoreValue: 300, mass: 2, unlockWave: 7,
      shape: { sides: 7, innerRatio: 1 }, dodge: { skill: 0.15, mistakeChance: 0.4 },
      legend: "孳生：死後分裂成小怪",
      elite: {
        n: "極·孳生不息",
        hk: 170 / 100,
        sk: 80 / 75,
        fx: ["一次分裂成更多隻，子代也是精英", "分裂時產生擊退波，把你推開"],
      } },
    { typeId: 13, name: "落星術士", art: "隕星雨", radius: 15, maxHealth: 55, moveSpeed: 50, color: "#d4ff3d", scoreValue: 310, mass: 1.5, unlockWave: 13,
      shape: { sides: 16, innerRatio: 0.75 }, telegraphRadius: 90, preferredDistance: 340, attackCooldown: 4.5, recoveryTime: 1.4,
      dodge: { skill: 0.2, mistakeChance: 0.35 },
      legend: "隕星雨：多枚延遲炸彈",
      elite: {
        n: "極·隕星連降",
        hk: 85 / 55,
        sk: 55 / 50,
        cd: 3.8,
        fx: ["一次落下 5 顆炸彈，引爆時間一顆接一顆", "其中 1～2 顆落地時會往你的位置偏一點"],
      } },
    // 後期新增的敵人（沒有指定閃避能力 → 使用預設值）
    { typeId: 26, name: "殉爆術士", art: "焚身", radius: 12, maxHealth: 28, moveSpeed: 210, color: "#ff9f2a", scoreValue: 140, mass: 1, unlockWave: 6,
      shape: { sides: 3, innerRatio: 1 }, telegraphRadius: 30,
      legend: "焚身：衝向你自爆",
      elite: {
        n: "極·連環焚身",
        hk: 45 / 28,
        sk: 230 / 210,
        fx: ["爆炸範圍更大、傷害更高", "爆炸後留下 2 顆延遲小炸彈"],
      } },
    { typeId: 27, name: "尋蹤術士", art: "靈蹤", radius: 13, maxHealth: 45, moveSpeed: 70, color: "#e155ff", scoreValue: 230, mass: 1, unlockWave: 9,
      shape: { sides: 8, innerRatio: 0.6 }, telegraphRadius: 30, preferredDistance: 300, attackCooldown: 3.2, recoveryTime: 0.8,
      legend: "靈蹤：發射追蹤光球",
      elite: {
        n: "極·多重靈蹤",
        hk: 70 / 45,
        sk: 75 / 70,
        pref: 310,
        cd: 2.7,
        fx: ["一次發射 3 顆追蹤光球，轉向更靈敏", "光球接近你時會加速", "每第 3 次攻擊，中間那顆（橘色）飛行途中分裂成 2 顆較弱的光球"],
      } },
    { typeId: 28, name: "回春術士", art: "還魂", radius: 14, maxHealth: 60, moveSpeed: 60, color: "#6dffb0", scoreValue: 260, mass: 1, unlockWave: 11,
      shape: { sides: 4, innerRatio: 0.55 }, telegraphRadius: 90, preferredDistance: 280, attackCooldown: 4, recoveryTime: 1,
      legend: "還魂：治療附近敵人",
      elite: {
        n: "極·群體還魂",
        hk: 95 / 60,
        sk: 65 / 60,
        cd: 3.5,
        rg: 110,
        fx: ["治療範圍更大，每次回復 45% 最大血量", "附近沒人需要治療時冷卻縮短為 1 秒", "治療時你會進入「易傷」3 秒（受傷 +15%），並被小範圍擊退"],
      } },
    { typeId: 29, name: "設伏術士", art: "地網", radius: 14, maxHealth: 55, moveSpeed: 65, color: "#c0a060", scoreValue: 240, mass: 1, unlockWave: 13,
      shape: { sides: 6, innerRatio: 0.5 }, telegraphRadius: 60, preferredDistance: 260, attackCooldown: 4.5, recoveryTime: 0.9,
      legend: "地網：佈下減速陷阱",
      elite: {
        n: "極·重重地網",
        hk: 85 / 55,
        sk: 70 / 65,
        rg: 70,
        fx: ["一次佈下 3 個減速陷阱（波數 14 後 4 個），範圍更大、持續更久", "橘色陷阱：踩到會爆炸；藍色陷阱：踩到會強力減速"],
      } },
    { name: "瘴癘術士", art: "蝕骨瘴", radius: 15, maxHealth: 45, moveSpeed: 60, color: "#3dff67", scoreValue: 280, mass: 2.3, unlockWave: 1,
      shape: { sides: 15, innerRatio: 1 }, telegraphRadius: 90, preferredDistance: 340, attackCooldown: 5, recoveryTime: 1.4,
      dodge: { skill: 0.2, mistakeChance: 0.7 },
      legend: "蝕骨瘴：發射毒霧彈，命中會中毒",
      attack: { bullet: "POISON_ORB", count: 3, spread: 0.5 } },
    // ── 第二批新增的術士：全部用宣告式攻擊（不需要專屬 AI 程式）──
    { name: "焚天術士", art: "焚天箭", radius: 14, maxHealth: 50, moveSpeed: 72, color: "#ff8a4d", scoreValue: 260, mass: 1, unlockWave: 3,
      shape: { sides: 5, innerRatio: 0.55 }, usesLineTelegraph: true, preferredDistance: 270, attackCooldown: 3, recoveryTime: 0.9,
      dodge: { skill: 0.35, mistakeChance: 0.3 },
      legend: "焚天箭：雙發火箭，命中會灼燒",
      attack: { bullet: "FIRE_BOLT", count: 2, spread: 0.22 } },
    { name: "雷鳴術士", art: "落雷環", radius: 15, maxHealth: 58, moveSpeed: 62, color: "#ffe14a", scoreValue: 280, mass: 1.3, unlockWave: 8,
      shape: { sides: 12, innerRatio: 0.7 }, telegraphRadius: 40, preferredDistance: 230, attackCooldown: 3.4, recoveryTime: 1,
      dodge: { skill: 0.3, mistakeChance: 0.3 },
      legend: "落雷環：一圈 10 發雷彈",
      attack: { bullet: "STORM_PELLET", ring: 10 } },
    { name: "封印術士", art: "禁言符", radius: 14, maxHealth: 52, moveSpeed: 64, color: "#7fffe0", scoreValue: 300, mass: 1, unlockWave: 10,
      shape: { sides: 6, innerRatio: 0.8 }, usesLineTelegraph: true, preferredDistance: 310, attackCooldown: 4.2, recoveryTime: 1.1,
      dodge: { skill: 0.4, mistakeChance: 0.25 },
      legend: "禁言符：命中會封住你的術式 2 秒",
      attack: { bullet: "SEAL_TALISMAN" } },
    // 第三批普通術士：風刃擊退、水鏡減速、幻霧易傷。
    { name: "風刃術士", art: "裂空刃", radius: 14, maxHealth: 48, moveSpeed: 82, color: "#8ee6ff", scoreValue: 270, mass: 1, unlockWave: 5,
      shape: { sides: 7, innerRatio: 0.42 }, usesLineTelegraph: true, preferredDistance: 250, attackCooldown: 2.9, recoveryTime: 0.8,
      dodge: { skill: 0.45, mistakeChance: 0.25 },
      legend: "裂空刃：三道高速風刃，命中會將你擊退",
      attack: { bullet: "WIND_CUTTER", count: 3, spread: 0.34 } },
    { name: "水鏡術士", art: "潮汐鏡", radius: 15, maxHealth: 62, moveSpeed: 58, color: "#4dbdff", scoreValue: 290, mass: 1.4, unlockWave: 9,
      shape: { sides: 10, innerRatio: 0.72 }, telegraphRadius: 46, preferredDistance: 290, attackCooldown: 3.7, recoveryTime: 1.1,
      dodge: { skill: 0.35, mistakeChance: 0.3 },
      legend: "潮汐鏡：雙發水槍，命中會短暫減速",
      attack: { bullet: "WATER_LANCE", count: 2, spread: 0.18 } },
    { name: "幻霧術士", art: "迷心霧", radius: 16, maxHealth: 68, moveSpeed: 54, color: "#b6a5d9", scoreValue: 320, mass: 1.7, unlockWave: 12,
      shape: { sides: 9, innerRatio: 0.5 }, telegraphRadius: 58, preferredDistance: 330, attackCooldown: 4.6, recoveryTime: 1.2,
      dodge: { skill: 0.25, mistakeChance: 0.32 },
      legend: "迷心霧：緩慢擴散的霧球，命中會使你短暫易傷",
      attack: { bullet: "MIST_ORB" } },
    // 生日限定敵人：解鎖波數遠高於限定關卡波數，只由 BIRTHDAY_STAGE 指定生成。
    { typeId: 200, name: "星願術士", art: "星塵守望", radius: 22, maxHealth: 185, moveSpeed: 58, color: "#e8b8ff", scoreValue: 900, mass: 2.6, unlockWave: 9999,
      shape: { sides: 8, innerRatio: 0.38 }, preferredDistance: 190, attackCooldown: 2.8, recoveryTime: 0.9,
      dodge: { skill: 0.3, mistakeChance: 0.35 },
      legend: "星塵守望：只在隱藏關卡現身的星願守衛。",
      attack: { bullet: "STAR_WISH_METEOR", count: 3, spread: 0.32 } },
  ];

  /** @type {Map<number, EnemyDefinition>} */
  #definitions = new Map();

  constructor() {
    let nextAuto = AUTO_ENEMY_ID_BASE;
    for (const row of EnemyCatalog.#ROWS) {
      let typeId = row.typeId;
      if (typeId == null) { while (this.#definitions.has(nextAuto)) nextAuto++; typeId = nextAuto++; }
      if (this.#definitions.has(typeId)) throw new Error(`重複的敵人編號：${typeId}`);
      this.#definitions.set(typeId, new EnemyDefinition({ ...row, typeId }));
    }
  }

  /** 依編號對照的精英資料表（只含有 elite 的敵人；唯讀） */
  eliteTable() {
    return Object.freeze(Object.fromEntries(this.all().filter((d) => d.elite).map((d) => [d.typeId, d.elite])));
  }

  get speedScale() { return EnemyCatalog.#SPEED_SCALE; }
  has(typeId) { return this.#definitions.has(typeId); }
  /** 找不到回傳 null（呼叫端可能傳入 Boss 編號） */
  find(typeId) { return this.#definitions.get(typeId) ?? null; }
  /** 找不到會丟出錯誤 */
  get(typeId) {
    const def = this.#definitions.get(typeId);
    if (!def) throw new RangeError(`未知的敵人編號：${String(typeId)}`);
    return def;
  }
  /** 以名稱查詢；找不到會丟出錯誤（程式裡想指名某種敵人時用，不必記編號） */
  byName(name) {
    const def = [...this.#definitions.values()].find((d) => d.name === name);
    if (!def) throw new RangeError(`未知的敵人名稱：${String(name)}`);
    return def;
  }
  /** 所有敵人（副本陣列，依編號排序） */
  all() { return [...this.#definitions.values()].sort((a, b) => a.typeId - b.typeId); }
  /** 到第 wave 波為止已解鎖的敵人編號（依編號排序） */
  typesUnlockedBy(wave) { return this.all().filter((d) => wave >= d.unlockWave).map((d) => d.typeId); }
  /** 剛好在第 wave 波首次出現的敵人編號 */
  typesIntroducedAt(wave) { return this.all().filter((d) => d.unlockWave === wave).map((d) => d.typeId); }
  /** 圖示用形狀（敵人、Boss 以外的圖示也能查） */
  extraIconShape(typeId) { return EnemyCatalog.#EXTRA_ICON_SHAPES[typeId] ?? null; }
}

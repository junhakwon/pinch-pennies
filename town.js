// 티끌 타운 — Pinch Pennies 미니게임
// 주사위를 굴려 동네를 돌며 가게를 사고, 지름신을 파산시키면 이겨요.
//  · 내 자금   = 실제로 아낀 돈 (위시에서 놓아준 물건 + 카드 미션으로 모은 돈)
//  · 지름신 자금 = 내가 실제로 쓴 생활비의 10% (고정비 제외)
//  · 주사위    = 무지출한 날 🎲2, 1만 원 이하로 쓴 날 🎲1 (지난날 기준, 오늘은 내일 들어와요)
// 게임 상태는 이 기기(localStorage "pp-town")에만 저장돼요.
(function () {
  "use strict";
  var KEY = "pp-town", START_CASH = 100000, PAYDAY = 20000, STARTER_ROLLS = 5, FOE_SHARE = 0.1;
  var GROUPS = {
    snack: { name: "간식 골목", c: "#c98a5b" },
    drink: { name: "음료 거리", c: "#3aa7de" },
    life: { name: "생활 대로", c: "#d9609e" },
    fun: { name: "놀거리 광장", c: "#ef8f1f" },
    lux: { name: "사치 타워", c: "#4b57c9" }
  };
  // 칸 20개 · 0번(왼쪽 위)부터 시계 방향
  var TILES = [
    { t: "go", n: "월급날", e: "💵" },
    { t: "p", n: "편의점", e: "🏪", g: "snack", p: 20000 },
    { t: "chance", n: "행운 카드", e: "🍀" },
    { t: "p", n: "분식집", e: "🍢", g: "snack", p: 24000 },
    { t: "sale", n: "세일 함정", e: "🏷️" },
    { t: "rest", n: "공원", e: "🌳" },
    { t: "p", n: "카페", e: "☕", g: "drink", p: 30000 },
    { t: "p", n: "버블티", e: "🧋", g: "drink", p: 32000 },
    { t: "chance", n: "행운 카드", e: "🍀" },
    { t: "p", n: "배달앱", e: "🛵", g: "life", p: 40000 },
    { t: "jail", n: "장바구니 감옥", s: "장바구니", e: "🛒" },
    { t: "p", n: "택시", e: "🚕", g: "life", p: 44000 },
    { t: "p", n: "주유소", e: "⛽", g: "life", p: 48000 },
    { t: "night", n: "새벽 쇼핑", e: "🌙" },
    { t: "p", n: "영화관", e: "🎬", g: "fun", p: 56000 },
    { t: "bank", n: "적금 은행", e: "🏦" },
    { t: "p", n: "쇼핑몰", e: "🛍️", g: "fun", p: 60000 },
    { t: "chance", n: "행운 카드", e: "🍀" },
    { t: "p", n: "백화점", e: "🏬", g: "lux", p: 80000 },
    { t: "p", n: "명품관", e: "💎", g: "lux", p: 100000 }
  ];
  // 📰 오늘의 동네 소식: 날짜마다 규칙 하나가 바뀌어요
  var EVENTS = [
    { e: "☕", n: "카페 거리 축제", d: "음료 거리 임대료 2배", rentMul: { drink: 2 } },
    { e: "🍢", n: "야시장 열림", d: "간식 골목 임대료 2배", rentMul: { snack: 2 } },
    { e: "🚕", n: "출근길 대란", d: "생활 대로 임대료 1.5배", rentMul: { life: 1.5 } },
    { e: "🎬", n: "개봉 주간", d: "놀거리 광장 임대료 2배", rentMul: { fun: 2 } },
    { e: "💎", n: "명품 세일 주간", d: "사치 타워 가게 값 30% 할인", priceMul: { lux: 0.7 } },
    { e: "💵", n: "보너스 달", d: "월급날 +3만 원", payday: 30000 },
    { e: "🏦", n: "적금 특판", d: "적금 은행 이자 10%", bankRate: 0.1 },
    { e: "🏷️", n: "블랙프라이데이", d: "세일 함정 피해 2배", saleMul: 2 },
    { e: "😴", n: "지름신 늦잠", d: "지름신 주사위 -1 (최소 1)", foeDice: -1 },
    { e: "🏗️", n: "건축 지원금", d: "지점 키우는 비용 반값", upMul: 0.5 },
    { e: "🍀", n: "운 좋은 날", d: "행운 카드에서 받는 돈 +5천", cardBonus: 5000 }
  ];
  function todayEvent() {
    var k = String(TODAY), h = 0;
    for (var i = 0; i < k.length; i++) h = (h * 31 + k.charCodeAt(i)) % 100003;
    return EVENTS[h % EVENTS.length];
  }
  function price(i) { var t = TILES[i], ev = todayEvent(); return Math.round(t.p * ((ev.priceMul || {})[t.g] || 1) / 1000) * 1000; }
  function payday() { return todayEvent().payday || PAYDAY; }

  var LV_MUL = [1, 3, 6, 10], LV_NAME = ["가게", "지점 1", "지점 2", "본점"];
  var WHO = { me: { n: "나", e: "🐷" }, foe: { n: "지름신", e: "👹" } };
  var TAUNTS = ["이건 내 거야 😈", "세일이잖아? 사야지!", "통장은 쓰라고 있는 거야", "딱 하나만 더~", "장바구니가 날 불러", "오늘만 사는 거야",
    "무료배송까지 얼마 안 남았어", "한정판은 못 참지", "포인트 쌓이잖아?", "이 정도는 괜찮아", "어차피 살 거잖아", "월급날이 곧이야"];
  function taunt() { return " · \u201c" + TAUNTS[Math.floor(Math.random() * TAUNTS.length)] + "\u201d"; }

  var ME_CARDS = [
    ["☕", "텀블러 할인 받았어요", 3000], ["📺", "안 쓰는 구독 해지 성공", 9900], ["📦", "중고로 팔았어요", 25000],
    ["🚶", "택시 대신 걸었어요", 8000], ["🍱", "도시락 싸 왔어요", 6000], ["💳", "포인트가 쌓였어요", 5000],
    ["↩️", "충동구매 반품 성공", 30000], ["📱", "세일 문자에 넘어갔어요", -15000], ["🛵", "배달비가 더 나왔어요", -4000],
    ["🏦", "적금 은행으로 이동", "bank"], ["💵", "월급날로 바로 이동", "go"], ["🛒", "장바구니 감옥으로", "jail"],
    ["👹", "지름신이 넘어졌어요 · 지름신 -2만", "trip"], ["🌱", "오늘 무지출이면 보너스!", "today"]
  ];
  var FOE_CARDS = [
    ["💸", "지름신, 한정판에 홀림", -25000], ["📺", "지름신, 새벽 라이브 방송 정주행", -10000], ["🚫", "지름신, 카드 한도 초과 · 감옥행", "jail"],
    ["🎟️", "지름신, 쿠폰 대박", 15000], ["📦", "지름신, 무료배송 이벤트", 8000], ["💎", "지름신이 명품관으로 출동", "lux"]
  ];

  // ── 실제 데이터 연결 ──
  function realSaved() {
    var w = typeof WISH !== "undefined" && Array.isArray(WISH) ? WISH : [];
    var gave = w.filter(function (x) { return x.status === "gaveup"; }).reduce(function (a, x) { return a + (x.price || 0); }, 0);
    var card = 0;
    try { card = (cdLoad() || {}).saved || 0; } catch (e) {}
    return gave + card;
  }
  function varByDay() {
    try { return sumVarByDay(counted(ENTRIES, SET.exclude)); } catch (e) { return sumByDay(counted(ENTRIES, SET.exclude)); }
  }
  function spendSince(k0) {
    var by = varByDay(), t = 0;
    Object.keys(by).forEach(function (k) { if (k >= k0) t += by[k] || 0; });
    return t;
  }
  // 지난날(어제까지) 기록으로 번 주사위
  function rollStats() {
    var by = varByDay(), start = startKey(ENTRIES), zero = 0, small = 0;
    if (start) for (var k = start; k < TODAY; k = addDays(k, 1)) {
      var v = by[k] || 0;
      if (!v) zero++; else if (v <= 10000) small++;
    }
    return { zero: zero, small: small, earned: STARTER_ROLLS + zero * 2 + small };
  }

  // ── 상태 ──
  var G = null, busy = false, pendingResolve = null, open = false, dice = 0;
  function fresh(prev) {
    return {
      v: 1, start: TODAY, me: { pos: 0, cash: START_CASH, jail: 0 }, foe: { pos: 0, cash: START_CASH + foeBonus(prev), jail: 0 }, own: {},
      used: prev ? prev.used : 0, dep: prev ? realSaved() : 0, fed: spendSince(TODAY), log: [],
      wins: prev ? prev.wins || 0 : 0, losses: prev ? prev.losses || 0 : 0, games: (prev ? prev.games || 0 : 0) + 1, over: null, pending: null,
      base: { zero: rollStats().zero, small: rollStats().small, saved: realSaved(), spent: spendSince(TODAY), used: prev ? prev.used : 0 },
      seen: prev ? prev.seen : null
    };
  }
  // 이길수록 지름신이 강해져서 돌아와요 (1승마다 +2만, 최대 +20만)
  function foeBonus(prev) { return Math.min(10, prev ? prev.wins || 0 : 0) * 20000; }
  function foeLevel() { return 1 + Math.min(10, G.wins || 0); }

  function load() {
    if (G) return G;
    var o = null;
    if (!BOOT.demo) { try { o = JSON.parse(LS.get(KEY) || "null"); } catch (e) { o = null; } }
    G = o && o.v === 1 ? o : fresh(null);
    if (BOOT.demo && !o) { G.used = 0; }
    return G;
  }
  function save() { if (!BOOT.demo) LS.set(KEY, JSON.stringify(G)); }
  function log(e, msg) { G.log.unshift([e, msg]); if (G.log.length > 40) G.log.length = 40; }
  function rollsLeft() { return Math.max(0, rollStats().earned - load().used); }

  // 열 때마다 실제 돈 반영: 아낀 돈 → 내 자금, 쓴 돈 → 지름신 자금
  function syncReal() {
    load();
    if (G.over) return;
    var s = realSaved(), d = s - (G.dep || 0);
    if (d > 0) { G.me.cash += d; log("💰", "실제로 아낀 돈 " + won(d) + "이 내 자금으로 들어왔어요"); }
    G.dep = Math.max(G.dep || 0, s);
    var sp = spendSince(G.start), f = sp - (G.fed || 0);
    var fg = Math.round(f * FOE_SHARE / 100) * 100;
    if (fg > 0) { G.foe.cash += fg; log("👹", "내가 쓴 " + won(f) + "의 10%, " + won(fg) + "으로 지름신이 힘을 얻었어요"); }
    G.fed = Math.max(G.fed || 0, sp);
    save();
  }

  // ── 규칙 ──
  function groupFull(g, by) {
    return TILES.every(function (t, i) { return t.g !== g || (G.own[i] && G.own[i].by === by); });
  }
  function rent(i) {
    var o = G.own[i], t = TILES[i];
    if (!o) return 0;
    var r = Math.round(t.p * 0.1 / 100) * 100;
    if (groupFull(t.g, o.by)) r *= 2;
    var em = (todayEvent().rentMul || {})[t.g] || 1;
    return Math.round(r * LV_MUL[o.lv || 0] * em / 100) * 100;
  }
  function upCost(i) { return Math.round(TILES[i].p * 0.5 * (todayEvent().upMul || 1) / 1000) * 1000; }
  function worth(who) {
    var w = G[who].cash;
    Object.keys(G.own).forEach(function (i) { var o = G.own[i]; if (o.by === who) w += TILES[i].p + upCost(i) * (o.lv || 0); });
    return w;
  }
  function pay(from, to, amt, why) {
    G[from].cash -= amt;
    if (to) G[to].cash += amt;
    if (why) log(from === "me" ? "💸" : "🤑", why);
    settle(from);
  }
  // 돈이 모자라면 싼 가게부터 반값에 팔고, 그래도 모자라면 파산
  function settle(who) {
    while (G[who].cash < 0) {
      var mine = Object.keys(G.own).filter(function (i) { return G.own[i].by === who; })
        .sort(function (a, b) { return TILES[a].p - TILES[b].p; });
      if (!mine.length) break;
      var i = mine[0], o = G.own[i], back = Math.round((TILES[i].p + upCost(i) * (o.lv || 0)) / 2);
      delete G.own[i]; G[who].cash += back;
      log("🏚️", WHO[who].n + (who === "me" ? "가" : "이") + " " + TILES[i].n + "을 " + won(back) + "에 팔았어요");
    }
    if (G[who].cash < 0 && !G.over) {
      G.over = who === "foe" ? "win" : "lose";
      if (G.over === "win") { G.wins = (G.wins || 0) + 1; log("🏆", "지름신 파산! 티끌 타운을 지켜냈어요"); }
      else { G.losses = (G.losses || 0) + 1; log("😵", "내가 파산했어요. 지름신이 마을을 차지했어요"); }
    }
  }

  function sleep(ms) { return new Promise(function (r) { setTimeout(r, reduced() ? Math.min(ms, 60) : ms); }); }
  function reduced() { try { return matchMedia("(prefers-reduced-motion: reduce)").matches; } catch (e) { return false; } }
  function buzz(n) { try { navigator.vibrate && navigator.vibrate(n || 10); } catch (e) {} }

  async function move(who, steps) {
    for (var s = 0; s < steps; s++) {
      G[who].pos = (G[who].pos + 1) % TILES.length;
      var isPay = G[who].pos === 0;
      if (isPay) { G[who].cash += payday(); log(who === "me" ? "💵" : "👹", WHO[who].n + " 월급날 +" + short(payday()) + "원"); }
      draw(); buzz(6);
      if (isPay) fx(who, payday());
      await sleep(170);
    }
  }
  async function jumpTo(who, idx, viaGo) {
    if (viaGo && idx <= G[who].pos && idx !== G[who].pos) { G[who].cash += payday(); log("💵", WHO[who].n + " 월급날 +" + short(payday()) + "원"); }
    G[who].pos = idx; draw(); await sleep(250);
    await landInner(who);
  }
  function ask(kind, i) {
    G.pending = { kind: kind, i: i }; draw();
    return new Promise(function (r) { pendingResolve = r; });
  }

  // 돈이 오가면 말 위로 금액이 떠올라요
  function fx(who, delta) {
    if (!delta || !open) return;
    var tile = document.querySelector('[data-town-tile="' + G[who].pos + '"]');
    if (!tile) return;
    var r = tile.getBoundingClientRect(), el = document.createElement("div");
    el.className = "tw-fx " + (delta > 0 ? "up" : "down");
    el.textContent = (delta > 0 ? "+" : "−") + short(Math.abs(delta));
    el.style.left = (r.left + r.width / 2) + "px"; el.style.top = (r.top + 4) + "px";
    document.body.appendChild(el);
    setTimeout(function () { el.remove(); }, 1300);
  }
  function burst(list) { try { if (typeof wishBurst === "function" && !reduced()) wishBurst(list); } catch (e) {} }

  async function land(who) {
    var c0 = { me: G.me.cash, foe: G.foe.cash }, owned0 = Object.keys(G.own).length;
    await landInner(who);
    ["me", "foe"].forEach(function (w) { fx(w, G[w].cash - c0[w]); });
    if (who === "me" && Object.keys(G.own).length > owned0) burst(["🏠", "✨", "🔑"]);
    if (who === "foe" && G.me.cash > c0.me) burst(["🪙", "💰", "✨"]);
  }

  async function landInner(who) {
    var i = G[who].pos, t = TILES[i], other = who === "me" ? "foe" : "me", A = G[who];
    if (t.t === "p") {
      var o = G.own[i];
      if (!o) {
        if (who === "me") {
          var pr = price(i);
          if (A.cash >= pr && await ask("buy", i)) { A.cash -= pr; G.own[i] = { by: "me", lv: 0 }; log("🏠", t.n + "을 " + won(pr) + "에 샀어요" + (groupFull(t.g, "me") ? " · " + GROUPS[t.g].name + " 독점! 임대료 2배" : "")); buzz(20); }
          else if (A.cash < pr) log("😢", t.n + " 살 돈이 부족해요");
        } else if (A.cash >= price(i) + 10000) {
          A.cash -= price(i); G.own[i] = { by: "foe", lv: 0 }; log("👹", "지름신이 " + t.n + "을 샀어요" + taunt());
        }
      } else if (o.by === who) {
        var c = upCost(i);
        if ((o.lv || 0) < 3) {
          if (who === "me") {
            if (A.cash >= c && await ask("up", i)) { A.cash -= c; o.lv = (o.lv || 0) + 1; log("🏗️", t.n + " " + LV_NAME[o.lv] + "으로 키웠어요 · 임대료 " + won(rent(i))); buzz(20); }
          } else if (A.cash >= c + 30000) { A.cash -= c; o.lv = (o.lv || 0) + 1; log("👹", "지름신이 " + t.n + "을 " + LV_NAME[o.lv] + "으로 키웠어요" + taunt()); }
        }
      } else {
        var r = rent(i);
        pay(who, other, r, who === "me" ? "지름신의 " + t.n + "에서 임대료 " + won(r) + "을 냈어요" : "지름신이 내 " + t.n + "에서 임대료 " + won(r) + "을 냈어요 🎉");
        if (who === "foe") buzz(30);
      }
    } else if (t.t === "chance") {
      await chance(who);
    } else if (t.t === "sale") {
      var amt = Math.max(5000, Math.round(A.cash * 0.1 / 1000) * 1000) * (todayEvent().saleMul || 1);
      pay(who, null, amt, who === "me" ? "세일 함정에 걸려 " + won(amt) + "을 썼어요" : "지름신이 세일에서 " + won(amt) + "을 썼어요");
    } else if (t.t === "night") {
      pay(who, null, 15000, who === "me" ? "새벽 쇼핑으로 15,000원" : "지름신이 새벽 쇼핑으로 15,000원을 썼어요");
    } else if (t.t === "jail") {
      A.jail = 1; log("🛒", WHO[who].n + (who === "me" ? "는" : "은") + " 장바구니 감옥에서 한 턴 쉬어요");
    } else if (t.t === "bank") {
      if (who === "me") { var rate = todayEvent().bankRate || 0.05, it = Math.min(rate > 0.05 ? 40000 : 20000, Math.max(1000, Math.round(A.cash * rate / 100) * 100)); A.cash += it; log("🏦", "적금 이자 " + won(it) + "을 받았어요"); }
      else log("👹", "지름신은 은행이 무서워서 그냥 지나가요");
    } else if (t.t === "rest") {
      log("🌳", WHO[who].n + (who === "me" ? "는" : "은") + " 공원에서 공짜로 쉬어요");
    }
    draw();
  }

  async function chance(who) {
    var deck = who === "me" ? ME_CARDS : FOE_CARDS, c = deck[Math.floor(Math.random() * deck.length)], v = c[2];
    G.card = { who: who, e: c[0], n: c[1] }; draw(); await sleep(900);
    if (typeof v === "number") {
      if (v >= 0) { if (who === "me") v += todayEvent().cardBonus || 0; G[who].cash += v; log(c[0], c[1] + " +" + num(v)); }
      else pay(who, null, -v, c[1] + " " + num(v));
    } else if (v === "bank") { log(c[0], c[1]); await jumpTo(who, 15, true); }
    else if (v === "go") { log(c[0], c[1]); G[who].pos = 0; G[who].cash += payday(); log("💵", WHO[who].n + " 월급날 +" + short(payday()) + "원"); }
    else if (v === "jail") { log(c[0], c[1]); G[who].pos = 10; G[who].jail = 1; }
    else if (v === "trip") { log(c[0], c[1]); pay("foe", null, 20000, null); }
    else if (v === "lux") { log(c[0], c[1]); await jumpTo(who, 19, true); }
    else if (v === "today") {
      var z = false;
      try { z = challenge(ENTRIES, TODAY, SET.exclude).todayZero; } catch (e) {}
      var b = z ? 15000 : 3000; G[who].cash += b; log(c[0], (z ? "오늘 아직 무지출! " : "무지출은 아니지만 ") + "+" + num(b));
    }
    G.card = null;
  }

  async function turn() {
    if (busy || G.over) return;
    if (rollsLeft() <= 0) { toast("주사위가 없어요 · 무지출한 날이 지나면 🎲 2개가 생겨요"); return; }
    busy = true; G.used++; G.pending = null; draw();
    try {
      // 나
      if (G.me.jail) { G.me.jail = 0; log("🛒", "장바구니 감옥에서 한 턴 쉬었어요"); draw(); await sleep(500); }
      else {
        dice = await rollAnim();
        log("🎲", "주사위 " + dice + "!");
        await move("me", dice); await land("me");
      }
      // 지름신
      if (!G.over) {
        await sleep(400);
        if (G.foe.jail) { G.foe.jail = 0; log("👹", "지름신은 장바구니 감옥에서 쉬어요"); }
        else {
          var fd = Math.max(1, 1 + Math.floor(Math.random() * 6) + (todayEvent().foeDice || 0));
          log("👹", "지름신 주사위 " + fd);
          await move("foe", fd); await land("foe");
        }
      }
    } finally {
      busy = false; save(); draw();
      if (G.over === "win" && typeof wishBurst === "function") wishBurst(["🏆", "🎉", "🐷", "✨"]);
    }
  }
  async function rollAnim() {
    var v = 1 + Math.floor(Math.random() * 6), el;
    for (var k = 0; k < 8; k++) {
      el = document.getElementById("twdie");
      if (el) { el.textContent = "⚀⚁⚂⚃⚄⚅"[Math.floor(Math.random() * 6)]; el.classList.add("spin"); }
      await sleep(70);
    }
    el = document.getElementById("twdie");
    if (el) { el.textContent = "⚀⚁⚂⚃⚄⚅"[v - 1]; el.classList.remove("spin"); el.classList.add("pop"); }
    buzz(15);
    return v;
  }

  // ── 화면 ──
  function rc(i) {
    if (i <= 5) return [1, i + 1];
    if (i <= 10) return [i - 4, 6];
    if (i <= 15) return [6, 6 - (i - 10)];
    return [6 - (i - 15), 1];
  }
  function tileHTML(i) {
    var t = TILES[i], p = rc(i), o = G.own[i], corner = i % 5 === 0;
    var cls = "tw-t" + (t.t === "p" ? " prop" : " sp") + (corner ? " corner" : "") + (o ? " own-" + o.by : "");
    var full = o && groupFull(t.g, o.by);
    var band = t.g ? '<i class="band' + (full ? " full" : "") + '" style="background:' + GROUPS[t.g].c + '"></i>' : "";
    var sub = t.t === "p" ? (o ? (o.lv ? '<b class="lv">' + (o.lv === 3 ? "🏢" : new Array(o.lv + 1).join("🏠")) + "</b>" : "") + short(rent(i)) : short(price(i))) : "";
    var tok = (G.me.pos === i ? '<span class="tok me">🐷</span>' : "") + (G.foe.pos === i ? '<span class="tok foe">👹</span>' : "");
    var tip = t.n + (t.t === "p" ? " · " + GROUPS[t.g].name + " · 값 " + won(price(i)) + (o ? " · " + (o.by === "me" ? "내 가게" : "지름신 가게") + " · 임대료 " + won(rent(i)) : "") : "");
    var who = (G.me.pos === i ? " · 🐷 내 말" : "") + (G.foe.pos === i ? " · 👹 지름신 말" : "");
    return '<div class="' + cls + '" style="grid-row:' + p[0] + ";grid-column:" + p[1] + '" role="listitem" aria-label="' + esc(tip + who) + '" data-tip="' + esc(tip) + '" data-town-tile="' + i + '">' + band +
      '<span class="te">' + t.e + '</span><span class="tn">' + (t.s || t.n) + "</span>" + (sub ? '<span class="tp">' + sub + "</span>" : "") + tok + "</div>";
  }
  function panelHTML() {
    var rs = rollStats(), left = Math.max(0, rs.earned - G.used), h = "";
    h += '<div class="tw-money"><div class="m me"><span>🐷 나</span><b>' + short(G.me.cash) + '원</b></div><div class="m foe"><span>👹 지름신' + (foeLevel() > 1 ? " Lv." + foeLevel() : "") + '</span><b>' + short(G.foe.cash) + "원</b></div></div>";
    if (G.over) {
      h += '<div class="tw-over ' + G.over + '">' + (G.over === "win" ? "🏆<b>지름신 파산!</b><small>티끌 모아 태산 · " + G.wins + "승</small>" : "😵<b>지름신에게 졌어요</b><small>아낀 돈이 쌓이면 다시 도전!</small>") +
        recapHTML() + '<button class="primary" data-town="new">새 게임</button></div>';
      return h;
    }
    if (G.card) h += '<div class="tw-card"><span>' + G.card.e + '</span><b>' + esc(G.card.n) + "</b><small>" + (G.card.who === "me" ? "행운 카드" : "지름신 카드") + "</small></div>";
    else if (G.pending) {
      var i = G.pending.i, t = TILES[i];
      if (G.pending.kind === "buy") h += '<div class="tw-ask"><b>' + t.e + " " + t.n + " 살까요?</b><small>" + won(price(i)) + " · 지름신이 걸리면 임대료 " + won(Math.round(t.p * 0.1 * ((todayEvent().rentMul || {})[t.g] || 1))) + "</small>";
      else h += '<div class="tw-ask"><b>' + t.e + " " + t.n + " 키울까요?</b><small>" + won(upCost(i)) + " · 임대료 " + won(rent(i)) + " → " + won(rent(i) / LV_MUL[G.own[i].lv || 0] * LV_MUL[(G.own[i].lv || 0) + 1]) + "</small>";
      h += '<div class="tw-btns"><button class="primary" data-town="yes">' + (G.pending.kind === "buy" ? "살래요" : "키울래요") + '</button><button class="ghost" data-town="no">패스</button></div></div>';
    } else {
      h += '<div class="tw-roll"><span id="twdie" class="die">' + (dice ? "⚀⚁⚂⚃⚄⚅"[dice - 1] : "🎲") + "</span>" +
        '<button class="primary" data-town="roll"' + (left && !busy ? "" : " disabled") + ">" + (busy ? "굴리는 중…" : left ? "주사위 굴리기 · " + left + "개" : "주사위가 없어요") + "</button></div>" +
        (!left && !busy ? '<div class="tw-wait">오늘 무지출로 마치면 내일 🎲 2개 · 만 원 이하면 🎲 1개</div>' : "");
    }
    h += '<div class="tw-log" role="log" aria-live="polite">' + G.log.slice(0, 3).map(function (l) { return "<div><span>" + l[0] + "</span>" + esc(l[1]) + "</div>"; }).join("") + "</div>";
    return h;
  }
  function newsHTML() {
    var ev = todayEvent();
    return '<div class="tw-news"><span class="nb">📰 오늘의 동네 소식</span><b>' + ev.e + " " + ev.n + "</b><small>" + ev.d + "</small></div>";
  }

  // 가게 목록: 내 가게와 지름신 가게, 임대료
  function portfolioHTML() {
    var rows = { me: [], foe: [] };
    Object.keys(G.own).forEach(function (i) { rows[G.own[i].by].push(+i); });
    if (!rows.me.length && !rows.foe.length) return "";
    function list(who) {
      if (!rows[who].length) return '<div class="pf-empty">' + (who === "me" ? "아직 가게가 없어요" : "지름신 가게가 없어요") + "</div>";
      return rows[who].sort(function (a, b) { return a - b; }).map(function (i) {
        var t = TILES[i], o = G.own[i];
        return '<div class="pf-row"><i style="background:' + GROUPS[t.g].c + '"></i><span>' + t.e + " " + t.n + (groupFull(t.g, who) ? " ★" : "") +
          '<small>' + LV_NAME[o.lv || 0] + "</small></span><b>" + won(rent(i)) + "</b></div>";
      }).join("");
    }
    var sum = function (who) { return rows[who].reduce(function (a, i) { return a + rent(i); }, 0); };
    return '<div class="tw-pf"><div class="pf-col"><div class="pf-h">🐷 내 가게 <small>임대료 합 ' + short(sum("me")) + "원</small></div>" + list("me") + "</div>" +
      '<div class="pf-col"><div class="pf-h">👹 지름신 가게 <small>임대료 합 ' + short(sum("foe")) + "원</small></div>" + list("foe") + "</div></div>";
  }

  // 이번 판 동안 실제로 해낸 일
  function recapHTML() {
    var b = G.base;
    if (!b) return "";
    var rs = rollStats(), z = rs.zero - b.zero, sm = rs.small - b.small, sv = Math.max(0, realSaved() - b.saved), n = G.used - (b.used || 0);
    var bits = [];
    if (z > 0) bits.push("무지출 " + z + "일");
    if (sm > 0) bits.push("만 원 이하 " + sm + "일");
    if (sv > 0) bits.push("아낀 돈 " + short(sv) + "원");
    bits.push("주사위 " + n + "번");
    return '<small class="tw-recap">이번 판 동안 · ' + bits.join(" · ") + "</small>";
  }

  function draw() {
    var root = document.getElementById("town");
    if (!root || !open) return;
    var rs = rollStats(), left = Math.max(0, rs.earned - G.used);
    var board = '<div class="tw-board" role="list" aria-label="티끌 타운 게임판">' + TILES.map(function (t, i) { return tileHTML(i); }).join("") + '<div class="tw-center">' + panelHTML() + "</div></div>";
    var mine = Object.keys(G.own).filter(function (i) { return G.own[i].by === "me"; }).length, theirs = Object.keys(G.own).length - mine;
    root.innerHTML = '<div class="tw-top"><button class="iconbtn" data-town="close" aria-label="닫기">✕</button><div><b>티끌 타운</b><small>' + G.games + "번째 게임 · " + (G.wins || 0) + "승 " + (G.losses || 0) + "패</small></div>" +
      '<button class="iconbtn" data-town="help" aria-label="규칙">?</button></div>' + newsHTML() + board +
      '<div class="tw-stats"><div><span>🎲 주사위</span><b>' + left + '개</b></div><div><span>🏠 내 가게</span><b>' + mine + '곳</b></div><div><span>👹 지름신</span><b>' + theirs + '곳</b></div><div><span>📈 자산</span><b>' + short(worth("me")) + "원</b></div></div>" +
      '<div class="tw-earn">🎲 주사위 버는 법 · 무지출한 날 <b>2개</b> · 1만 원 이하로 쓴 날 <b>1개</b><br><span>지금까지 무지출 ' + rs.zero + "일 · 만 원 이하 " + rs.small + "일 · 시작 보너스 " + STARTER_ROLLS + "개</span></div>" +
      portfolioHTML() +
      (G.log.length > 3 ? '<details class="tw-more"><summary>지난 기록 보기</summary>' + G.log.slice(3).map(function (l) { return "<div><span>" + l[0] + "</span>" + esc(l[1]) + "</div>"; }).join("") + "</details>" : "");
  }
  function helpHTML() {
    return '<div class="grab"></div><div class="title" style="font-size:20px">티끌 타운 규칙</div><ol class="steps">' +
      "<li><b>🐷 내 자금</b>은 시작 10만 원 + <b>실제로 아낀 돈</b>(위시에서 놓아준 물건, 카드 미션으로 모은 돈)이에요.</li>" +
      "<li><b>👹 지름신 자금</b>은 시작 10만 원 + 게임을 시작한 뒤 <b>내가 실제로 쓴 생활비의 10%</b>예요. 많이 쓸수록 지름신이 강해져요.</li>" +
      "<li><b>🎲 주사위</b>는 무지출한 날 2개, 1만 원 이하로 쓴 날 1개씩 생겨요. 오늘 몫은 내일 들어와요.</li>" +
      "<li>주사위를 굴리면 나와 지름신이 차례로 움직여요. 빈 가게에 서면 살 수 있고, 내 가게에 다시 서면 <b>지점</b>으로 키울 수 있어요.</li>" +
      "<li>상대 가게에 서면 임대료를 내요. 같은 색 가게를 모두 가지면 임대료가 2배예요.</li>" +
      "<li>📰 <b>오늘의 동네 소식</b>: 날마다 규칙 하나가 바뀌어요 (임대료 2배, 가게 할인, 지름신 늦잠 등)</li>" +
      "<li>🍀 행운 카드 · 🏷️ 세일 함정 · 🌙 새벽 쇼핑 · 🛒 장바구니 감옥(한 턴 쉬기) · 🏦 적금 은행(이자 5%) · 💵 월급날(+2만)</li>" +
      "<li>돈이 모자라면 싼 가게부터 반값에 팔려요. <b>지름신을 파산시키면 승리!</b> 이길 때마다 지름신이 한 단계 강해져서 돌아와요.</li></ol>" +
      '<div class="hint">게임 돈은 진짜 돈이 아니에요. 게임 기록은 이 기기에만 저장돼요.</div>' +
      '<button class="primary" data-town="helpclose" style="margin-top:14px">알겠어요</button>';
  }

  function openTown() {
    load(); syncReal(); open = true; dice = 0;
    if (G.newsDay !== TODAY && !G.over) { var ev = todayEvent(); G.newsDay = TODAY; log("📰", "오늘의 동네 소식 · " + ev.n + " (" + ev.d + ")"); save(); }
    var root = document.getElementById("town");
    if (!root) { root = document.createElement("div"); root.id = "town"; root.setAttribute("role", "dialog"); root.setAttribute("aria-label", "티끌 타운"); document.body.appendChild(root); }
    document.body.classList.add("town-open");
    draw();
    if (!LS.get("pp-town-help")) { LS.set("pp-town-help", "1"); setTimeout(showHelp, 300); }
  }
  function closeTown() {
    open = false; document.body.classList.remove("town-open");
    var root = document.getElementById("town"); if (root) root.innerHTML = "";
    if (typeof renderApp === "function") renderApp();
  }
  function showHelp() {
    var sh = document.getElementById("sheet"); if (!sh) return;
    sh.onclick = null; sh.innerHTML = helpHTML(); document.body.classList.add("sheet-open");
  }

  document.addEventListener("click", function (ev) {
    var b = ev.target.closest && ev.target.closest("[data-town]");
    if (!b) return;
    var a = b.getAttribute("data-town");
    ev.stopPropagation();
    if (a === "open") { openTown(); return; }
    if (a === "close") { closeTown(); return; }
    if (a === "help") { showHelp(); return; }
    if (a === "helpclose") { document.body.classList.remove("sheet-open"); return; }
    if (a === "roll") { turn(); return; }
    if ((a === "yes" || a === "no") && pendingResolve) { var r = pendingResolve; pendingResolve = null; G.pending = null; r(a === "yes"); return; }
    if (a === "new") {
      var prev = G; G = fresh(prev);
      log("🎲", G.games + "번째 게임 시작! 지름신을 파산시켜 봐요");
      if (foeBonus(prev)) log("👹", "지름신 Lv." + foeLevel() + " · 더 강해져서 돌아왔어요 (시작 자금 +" + short(foeBonus(prev)) + "원)");
      save(); dice = 0; draw();
    }
  }, true);

  // 챌린지 탭 카드
  window.townCard = function () {
    load();
    var left = rollsLeft();
    return '<div class="card towncard"><div class="twc-top"><div class="twc-e">🎲</div><div><div class="label">미니게임 · 티끌 타운</div>' +
      '<div class="twc-t">아낀 돈으로 동네 가게를 사서<br>지름신을 파산시켜요</div></div></div>' +
      '<div class="twc-news">📰 오늘: ' + todayEvent().e + " " + todayEvent().n + " · " + todayEvent().d + "</div>" +
      '<div class="twc-row"><span>🐷 ' + short(G.me.cash) + '원</span><span>👹 ' + short(G.foe.cash) + "원</span><span>🏆 " + (G.wins || 0) + "승</span></div>" +
      '<button class="primary" data-town="open">' + (left ? "🎲 주사위 " + left + "개 굴리러 가기" : "티끌 타운 구경하기") + "</button></div>";
  };
  window.openTown = openTown;
  window.townRolls = function () { try { load(); return rollsLeft(); } catch (e) { return 0; } };

  // 새 주사위가 생기면 앱을 열 때 한 번 알려줘요
  var noticeTries = 0;
  setTimeout(function notice() {
    try {
      if (BOOT.demo || typeof PARSED === "undefined" || !PARSED) return;
      // 운명 카드 창이나 다른 시트가 떠 있으면 닫힐 때까지 기다렸다가 알려요
      if ((document.getElementById("cdov") || document.body.classList.contains("sheet-open")) && noticeTries++ < 30) { setTimeout(notice, 2000); return; }
      load();
      var e = rollStats().earned;
      if (G.seen == null) { G.seen = e; save(); return; }
      if (e > G.seen) {
        var n = e - G.seen; G.seen = e; save();
        var msg = "🎲 지난 기록으로 주사위 " + n + "개가 생겼어요 · 티끌 타운에서 굴려요";
        if (typeof toastAction === "function") toastAction(msg, "굴리기", openTown, 6000); else toast(msg);
      }
    } catch (err) {}
  }, 2500);

  // 스타일
  var css = document.createElement("style");
  css.textContent = [
    ".towncard{background:linear-gradient(135deg,#1f2a44,#2d3f6b);color:#fff}",
    ".towncard .label{color:rgba(255,255,255,.7)}",
    ".twc-news{margin-top:12px;font-size:13px;background:rgba(255,211,77,.16);color:#ffe08a;border-radius:10px;padding:8px 10px;font-weight:600}",
    ".tw-news{max-width:520px;margin:0 auto 8px;display:flex;align-items:center;gap:8px;background:#1f2a44;color:#fff;border-radius:12px;padding:8px 12px;font-size:13px;flex-wrap:wrap}",
    ".tw-news .nb{font-size:11px;background:#ffd34d;color:#1f2a44;border-radius:6px;padding:2px 6px;font-weight:700}",
    ".tw-news small{color:rgba(255,255,255,.75);font-size:12px}",
    ".twc-top{display:flex;gap:14px;align-items:center}.twc-e{font-size:40px}",
    ".twc-t{font-size:17px;font-weight:700;line-height:1.4;margin-top:4px}",
    ".twc-row{display:flex;gap:8px;margin:14px 0 4px;font-size:13px;font-weight:600}.twc-row span{background:rgba(255,255,255,.12);border-radius:10px;padding:6px 10px}",
    ".towncard .primary{background:#ffd34d;color:#1f2a44}",
    "body.town-open{overflow:hidden}",
    "body.town-open #sheet-bg{z-index:44}body.town-open #sheet{z-index:45}body.town-open #toast,body.town-open #tip{z-index:50}",
    "#town{position:fixed;inset:0;z-index:40;background:var(--bg);overflow:auto;-webkit-overflow-scrolling:touch;display:none;padding:calc(8px + env(safe-area-inset-top)) 12px calc(24px + env(safe-area-inset-bottom))}",
    "body.town-open #town{display:block}",
    ".tw-top{display:flex;align-items:center;justify-content:space-between;max-width:520px;margin:0 auto 8px}",
    ".tw-top>div{text-align:center}.tw-top b{display:block;font-size:18px}.tw-top small{font-size:12px;color:var(--text2)}",
    ".tw-board{display:grid;grid-template-columns:repeat(6,1fr);grid-template-rows:repeat(6,1fr);gap:3px;max-width:520px;margin:0 auto;aspect-ratio:1;background:#2e7d4f;padding:4px;border-radius:16px}",
    ".tw-t{position:relative;background:#fbf7ec;border-radius:7px;display:flex;flex-direction:column;align-items:center;justify-content:center;overflow:hidden;color:#1d2b22;min-width:0;padding-top:4px}",
    ".tw-t.corner{background:#fff3c4}",
    ".tw-t .band{position:absolute;top:0;left:0;right:0;height:6px}",
    ".tw-t .band.full{height:9px}.tw-t .band.full::after{content:'★';position:absolute;top:-3px;left:50%;transform:translateX(-50%);font-size:9px;color:#fff;font-style:normal}",
    ".tw-recap{display:block;margin-top:4px;color:#3d4b42!important;font-weight:600}",
    ".tw-t .te{font-size:clamp(14px,4.4vw,22px);line-height:1}",
    ".tw-t .tn{font-size:clamp(8px,2.3vw,11px);font-weight:700;white-space:nowrap;letter-spacing:-.4px;margin-top:2px;max-width:100%;overflow:hidden;text-overflow:ellipsis}",
    ".tw-t .tp{font-size:clamp(8px,2.2vw,10px);color:#5b6b60;font-weight:600}",
    ".tw-t .lv{font-size:8px;margin-right:1px;letter-spacing:-2px}",
    ".tw-fx{position:fixed;z-index:60;transform:translate(-50%,0);font-weight:800;font-size:15px;pointer-events:none;text-shadow:0 1px 0 #fff,0 0 6px rgba(255,255,255,.9);animation:fxup 1.2s ease-out forwards;font-variant-numeric:tabular-nums}",
    ".tw-fx.up{color:#11883f}.tw-fx.down{color:#d0362b}",
    "@keyframes fxup{0%{opacity:0;transform:translate(-50%,6px) scale(.8)}15%{opacity:1;transform:translate(-50%,0) scale(1.1)}100%{opacity:0;transform:translate(-50%,-38px) scale(1)}}",
    ".die{transition:transform .2s}.die.pop{animation:diepop .35s ease}@keyframes diepop{0%{transform:scale(1.5)}100%{transform:none}}",
    ".tw-t.own-me{box-shadow:inset 0 0 0 2.5px #18a058}.tw-t.own-me .tp{color:#18a058}",
    ".tw-t.own-foe{box-shadow:inset 0 0 0 2.5px #e0453a}.tw-t.own-foe .tp{color:#e0453a}",
    ".tok{position:absolute;font-size:clamp(12px,3.6vw,18px);filter:drop-shadow(0 2px 2px rgba(0,0,0,.35));animation:hop .25s ease}",
    ".tok.me{top:4px;left:1px}.tok.foe{top:4px;right:1px}",
    "@keyframes hop{0%{transform:translateY(-8px) scale(1.15)}100%{transform:none}}",
    ".tw-center{grid-row:2/6;grid-column:2/6;background:#fbf7ec;border-radius:12px;padding:10px;display:flex;flex-direction:column;gap:8px;color:#1d2b22;overflow:hidden}",
    ".tw-money{display:grid;grid-template-columns:1fr 1fr;gap:6px}",
    ".tw-money .m{border-radius:10px;padding:6px 8px;font-size:11px;font-weight:600}.tw-money .m b{display:block;font-size:15px;font-variant-numeric:tabular-nums}",
    ".tw-money .me{background:#e3f6ea;color:#11683b}.tw-money .foe{background:#fde7e5;color:#a3271e}",
    ".tw-roll{display:flex;align-items:center;gap:8px}.tw-roll .primary{flex:1;height:44px;margin:0;font-size:14px}",
    ".die{font-size:40px;line-height:1;width:44px;text-align:center}.die.spin{animation:spin .14s linear infinite}",
    "@keyframes spin{to{transform:rotate(360deg)}}",
    ".tw-wait{font-size:11px;color:#5b6b60;text-align:center;margin-top:-2px}",
    ".tw-ask b{display:block;font-size:14px}.tw-ask small{display:block;font-size:11px;color:#5b6b60;margin-top:2px}",
    ".tw-btns{display:flex;gap:6px;margin-top:6px}.tw-btns button{flex:1;height:40px;margin:0;font-size:14px}",
    ".tw-card{background:#1f2a44;color:#fff;border-radius:12px;padding:10px;text-align:center;animation:cardin .35s ease}",
    ".tw-card span{font-size:28px;display:block}.tw-card b{display:block;font-size:13px;margin-top:4px}.tw-card small{font-size:10px;opacity:.7}",
    "@keyframes cardin{from{transform:rotateY(90deg)}to{transform:none}}",
    ".tw-log{font-size:11px;line-height:1.35;color:#3d4b42;display:flex;flex-direction:column;gap:3px;min-height:0;overflow:hidden}",
    ".tw-log div{display:flex;gap:4px}.tw-log div:first-child{font-weight:700;color:#1d2b22}",
    ".tw-over{text-align:center;font-size:30px;display:flex;flex-direction:column;align-items:center;gap:2px}",
    ".tw-over b{font-size:16px}.tw-over small{font-size:11px;color:#5b6b60}.tw-over .primary{height:40px;margin-top:6px;font-size:14px}",
    ".tw-stats{display:grid;grid-template-columns:repeat(4,1fr);gap:6px;max-width:520px;margin:10px auto 0}",
    ".tw-stats div{background:var(--card);border-radius:12px;padding:8px;text-align:center;font-size:11px;color:var(--text2)}.tw-stats b{display:block;font-size:15px;color:var(--text);margin-top:2px}",
    ".tw-earn{max-width:520px;margin:10px auto 0;background:var(--card);border-radius:12px;padding:10px 12px;font-size:13px;line-height:1.5}.tw-earn span{color:var(--text2);font-size:12px}",
    ".tw-pf{max-width:520px;margin:10px auto 0;display:grid;grid-template-columns:1fr 1fr;gap:8px}",
    ".pf-col{background:var(--card);border-radius:12px;padding:10px;min-width:0}",
    ".pf-h{font-size:13px;font-weight:700;margin-bottom:6px}.pf-h small{display:block;font-weight:500;color:var(--text2);font-size:11px}",
    ".pf-row{display:flex;align-items:center;gap:6px;font-size:12px;padding:4px 0;border-top:1px solid var(--line)}",
    ".pf-row i{width:6px;height:22px;border-radius:3px;flex:none}.pf-row span{flex:1;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}",
    ".pf-row small{display:block;color:var(--text2);font-size:10px}.pf-row b{font-size:12px;font-variant-numeric:tabular-nums}",
    ".pf-empty{font-size:12px;color:var(--text3);padding:4px 0}",
    ".tw-more{max-width:520px;margin:10px auto 0;background:var(--card);border-radius:12px;padding:10px 12px;font-size:13px}.tw-more summary{font-weight:600;color:var(--text2)}",
    ".tw-more div{display:flex;gap:6px;padding:4px 0;border-top:1px solid var(--line)}",
    "@media (prefers-reduced-motion: reduce){.tok,.tw-card,.die.spin,.die.pop,.tw-fx{animation:none}.tw-fx{display:none}}"
  ].join("\n");
  document.head.appendChild(css);

  // 처음 그릴 때 이미 챌린지 탭이면 카드가 보이도록
  try { if (typeof st !== "undefined" && (st.tab === "challenge" || st.tab === "home") && typeof PARSED !== "undefined" && PARSED && typeof renderApp === "function") renderApp(); } catch (e) {}
})();

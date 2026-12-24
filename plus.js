// Pinch Pennies, 플러스 기능 (빠른 기록/예정 지출/영수증/카테고리 예산/월말 예상/쿨다운/잔디/위시 저축/주간 회고/월간 배지/환산기/요일 패턴/백업/알림/홈 편집)
// 모든 데이터는 이 기기(localStorage)에만 저장해요. 영수증 글자 읽기도 기기 안에서 해요(처음 한 번 글자 인식 엔진만 내려받아요).
(function () {
  "use strict";
  if (typeof ENTRIES === "undefined") return;

  // ───────── 공통 ─────────
  function ls(k, d) { try { var v = JSON.parse(LS.get(k) || "null"); return v == null ? d : v; } catch (e) { return d; } }
  function lsSet(k, v) { if (!BOOT.demo) LS.set(k, JSON.stringify(v)); }
  function vAmt(e) { return e.varAmt != null ? e.varAmt : e.amount; }
  function nowE() { return counted(ENTRIES, SET.exclude); }
  function mondayOf(k) { return addDays(k, -((dow(k) + 6) % 7)); }
  function ymOf(k) { return k.slice(0, 7); }
  function sheet(html) {
    var sh = document.getElementById("sheet"); if (!sh) return null;
    sh.onclick = null; sh.innerHTML = '<div class="grab"></div>' + html; document.body.classList.add("sheet-open"); return sh;
  }
  function closeBtn() { return '<button class="px-ghost" data-px="close">닫기</button>'; }
  function cur() { return stats(); }
  var SAV_CAT = /^(적금|저축|저금|청약|투자|비상금)/;
  function catSum(list) { var g = {}; list.forEach(function (e) { var v = vAmt(e); if (v > 0 && !SAV_CAT.test(e.cat)) g[e.cat] = (g[e.cat] || 0) + v; }); return g; }
  function topCats(n, months) {
    var from = addDays(TODAY, -(months || 3) * 30), list = nowE().filter(function (e) { return e.key >= from && vAmt(e) > 0 && !/고정|보험|적금|저축|월세|관리비/.test(e.cat); }), g = catSum(list), c = {};
    list.forEach(function (e) { c[e.cat] = (c[e.cat] || 0) + 1; });
    return Object.keys(g).sort(function (a, b) { return (c[b] || 0) - (c[a] || 0) || g[b] - g[a]; }).slice(0, n);
  }
  /* 금액 읽기: 12,500 / 1.5만 / 1만5천 / 만원 / 천원 / 1억2천만 / 4500+3000. "10,000.50"처럼 쉼표와 소수점이 같이 있으면 소수점 아래는 버려요 */
  function parseWon(v) {
    v = String(v || "");
    if (/\+/.test(v)) return v.split("+").reduce(function (a, x) { return a + parseWon(x); }, 0);
    var s = v.replace(/[^\d.,억만천]/g, "");
    if (/,/.test(s) && /\.\d{1,2}$/.test(s)) s = s.replace(/\.\d{1,2}$/, "");
    s = s.replace(/,/g, ""); if (!s) return 0;
    if (!/[억만천]/.test(s)) return Math.round(+s.replace(/[^\d]/g, "")) || 0;
    var tot = 0, grp = 0, re = /([\d.]*)([억만천])/g, m, end = 0, n;
    while ((m = re.exec(s))) {
      n = parseFloat(m[1]); end = re.lastIndex;
      if (m[2] === "천") grp += (isNaN(n) ? 1 : n) * 1000;
      else { tot += ((grp + (isNaN(n) ? 0 : n)) || 1) * (m[2] === "억" ? 1e8 : 1e4); grp = 0; }
    }
    n = parseFloat(s.slice(end)); if (!isNaN(n)) grp += n;
    return Math.round(tot + grp) || 0;
  }
  window.ppParseWon = parseWon;

  // ───────── 1. 빠른 기록 ─────────
  var PXQ = { cat: "", card: "", day: 0, more: 0, inst: 1, acc: 0, accL: [] };
  try { var pxis = document.createElement("style"); pxis.textContent = ".px-inst{display:flex;align-items:center;gap:8px;margin:8px 0 2px}.px-inst select{flex:none;padding:8px 10px;border-radius:12px;font-size:14px}.px-inst small{color:var(--text3,#999);font-size:12px}"; document.head.appendChild(pxis); } catch (e) {}
  document.addEventListener("change", function (ev) { if (ev.target && ev.target.id === "pxInst") PXQ.inst = +ev.target.value || 1; });
  function quickInstHTML() {
    var cc = PXQ.card ? cardOf(PXQ.card, CARDS) : null; if (!appMode() || !cc || cc.type !== "신용") return "";
    var o = '<option value="1">일시불</option>'; if (cc.inst) for (var n = 2; n <= 12; n++) o += '<option value="' + n + '"' + (PXQ.inst === n ? " selected" : "") + ">" + n + "개월 할부 (무이자)</option>";
    return '<div class="px-inst"><select id="pxInst" aria-label="결제 방식">' + o + "</select><small>" + (cc.dueDay ? (function () { try { var bk = billDate(PXQ.dk || (PXQ.day ? addDays(TODAY, -1) : TODAY), cc.dueDay, 0, billGap()), bp = keyParts(bk); return "💳 " + bp.m + "월 " + bp.d + "일" + " 결제일에 나가요, 지출은 산 날 반영"; } catch (e) { return "💳 매달 " + cc.dueDay + "일 결제, 지출은 오늘 반영돼요"; } })() : "지출은 오늘 반영돼요") + "</small></div>";
  }
  function recentCards() {
    var seen = {}, out = [];
    // v600: 설정의 결제 수단(켜진 것) 모두 보여요. 최근에 쓴 순서가 먼저, 아직 안 쓴 새 카드는 그 뒤에
    var PM = (typeof CARD_LIST !== "undefined" && CARD_LIST || []).filter(function (c) { return c && c.key && c.active !== false; }).map(function (c) { return c.key; });
    ENTRIES.slice().sort(function (a, b) { return a.key < b.key ? 1 : -1; }).forEach(function (e) { if (e.card && e.card !== "기타" && !seen[e.card] && (PM.length ? PM.indexOf(e.card) >= 0 : out.length < 4)) { seen[e.card] = 1; out.push(e.card); } });
    PM.forEach(function (k) { if (!seen[k]) { seen[k] = 1; out.push(k); } });
    return out;
  }
  function quickHTML() {
    if (!NOTE_RAW || BOOT.demo) return "";
    var cats = topCats(6, 3); if (cats.length < 3) cats = cats.concat(["식비", "카페", "편의점", "교통"].filter(function (c) { return cats.indexOf(c) < 0; })).slice(0, 6);
    if (!PXQ.cat) PXQ.cat = cats[0];
    var cards = recentCards(); if ((PXQ.card === "" || cards.indexOf(PXQ.card) < 0) && cards.length) PXQ.card = cards[0];
    var Q = quickLoad();
    return '<div class="card px-quick"><div class="px-h"><b>⚡ 빠른 기록</b><span class="px-seg"><button class="' + (!PXQ.day ? "on" : "") + '" data-px="qday" data-v="0">오늘</button><button class="' + (PXQ.day ? "on" : "") + '" data-px="qday" data-v="1">어제</button></span></div>' +
      '<div class="px-qrow"><input id="pxAmt" inputmode="numeric" autocomplete="off" placeholder="얼마 썼어요?" aria-label="금액"><span class="px-won">원</span><button class="px-plus" data-px="qplus" aria-label="지금 금액 더해 두고 다음 금액 적기">＋</button><button class="px-cam" data-px="qcam" aria-label="영수증 사진으로 읽기">📷</button></div>' +
      (PXQ.acc ? '<div class="px-acc">🧮 ' + PXQ.accL.map(num).join(" + ") + ' + … <button data-px="qaccx" aria-label="더하기 취소">✕</button></div>' : "") +
      '<div class="px-cgw">' + catGroupsHTML(topCats(40, 12), PXQ.cat, function (k) { return 'data-px="qcat" data-v="' + esc(k) + '"'; }, -1) + "</div>" +
      '<input id="pxItem" class="px-in" maxlength="40" autocomplete="off" placeholder="내용 (선택), 예: 아메리카노" aria-label="내용">' +
      (cards.length ? '<div class="px-chips sm" id="pxCards">' + cards.map(function (k) { var c = cardOf(k, CARDS); return '<button class="' + (k === PXQ.card ? "on" : "") + '" data-px="qcard" data-v="' + esc(k) + '">💳 ' + esc(c.label) + "</button>"; }).join("") + "</div>" : "") + quickInstHTML() +
      '<button class="px-primary" data-px="qadd">기록하기</button><button class="px-ghost px-paybtn" data-px="paynew">📩 결제 알림 붙여 넣어 기록</button>' +
      (appMode() ? ((ENTRIES || []).length < 30 ? '<div class="px-hint">📒 장부에 바로 저장돼요. 고치거나 지우려면 내역을 눌러요</div>' : "") : Q.length ? '<div class="px-hint">📱 <button class="px-link" data-px="qlist" style="padding:0;color:inherit;font-weight:500">아직 메모에 없는 기록 <b>' + Q.length + '건</b> ›</button>, ' + (scOn() ? '<button class="px-link" data-px="qsend">🔗 메모에 보내기</button>' : '<button class="px-link" data-px="qcopy">메모용 복사</button>') + (IS_AND ? "" : '<button class="px-link" data-px="scset">' + (scOn() ? "⚙️" : "🔗 메모 자동 저장 켜기") + "</button>") + '</div>' : '<div class="px-hint">' + (scOn() ? "🔗 기록하면 단축어가 메모에도 자동으로 적어요 " : "메모를 열지 않아도 바로 반영돼요. 메모에 같은 날/같은 금액이 생기면 자동 정리 ") + (IS_AND ? "" : '<button class="px-link" data-px="scset">' + (scOn() ? "⚙️ 설정" : "🔗 메모 자동 저장 켜기") + "</button>") + "</div>") +
      '<input type="file" id="pxCamIn" accept="image/*" hidden></div>';
  }
  // 빠른 기록 칸에 적던 내용을 지키면서 다시 그려요
  function keepQuick() {
    var a = (document.getElementById("pxAmt") || {}).value || "", it = (document.getElementById("pxItem") || {}).value || "", y = window.scrollY;
    renderApp(); window.scrollTo(0, y);
    var A = document.getElementById("pxAmt"), I2 = document.getElementById("pxItem"); if (A) A.value = a; if (I2) I2.value = it;
  }
  function quickAdd(force) {
    var el = document.getElementById("pxAmt"); if (!el) return;
    if (PXQ.acc) { el.value = num(parseWon(el.value) + PXQ.acc); PXQ.acc = 0; PXQ.accL = []; var ac0 = document.querySelector(".px-acc"); if (ac0) ac0.remove(); }
    var amt = parseWon(el.value); if (!(amt > 0)) { toast("금액을 적어 주세요"); el.focus(); return; }
    if (amt > 100000000) { toast("금액이 너무 커요. 0을 더 누르지 않았는지 봐 주세요"); el.focus(); return; }
    var item = (document.getElementById("pxItem") || {}).value || "";
    if (!force && window.pinchCareful && !pinchCareful(amt)) { el.focus(); return; }
    /* ✍️ v538: 이 앱은 쓴 뒤에 적는 장부예요. 기록 앞에서 붙잡지 않고 바로 적어요 (사기 전 고민은 위시 탭의 살까 말까에서) */
    try { if (typeof dayRoll === "function") dayRoll(); } catch (e) {}
    var k = PXQ.dk || (PXQ.day ? addDays(TODAY, -1) : TODAY);
    if (!force && window.ppxDupTap && ppxDupTap(amt, PXQ.cat || "기타", item)) return;
    if (appMode()) {
      var fq = window.ppFlipStart ? ppFlipStart() : null; /* 장부를 바꾸기 전 줄 위치 */
      var si0 = document.getElementById("pxInst"); if (si0) PXQ.inst = +si0.value || 1;
      var ni0 = PXQ.inst > 1 && PXQ.card && cardOf(PXQ.card, CARDS).type === "신용" ? PXQ.inst : 0, tg0 = ni0 ? newTag() : null;
      var cat0 = PXQ.cat || "기타", cd0 = PXQ.card ? cardOf(PXQ.card, CARDS).label : "", ln0 = bookAdd(k, cat0, item.trim(), amt, cd0, tg0);
      if (tg0) { txmSet(tg0, { inst: { n: ni0, kind: "free", apr: 0 } }); reparse(); } PXQ.inst = 1;
      var ydTxt = k !== TODAY ? (k === addDays(TODAY, -1) ? "어제" : "") + "(" + (+k.slice(5, 7)) + "/" + (+k.slice(8)) + ")에 " : ""; PXQ.day = 0; PXQ.dk = 0;
      renderApp(); if (fq) ppFlipEnd(fq); if (typeof cheer === "function") { try { cheer(CHEER_OK); } catch (e) {} }
      window.__QX = { cat: cat0, amt: amt, item: item };
      toastAction("✍️ " + ydTxt + cat0 + " " + won(amt) + " 장부에 적었어요" + (window.ppxLeftTxt ? ppxLeftTxt(k) : ""), "되돌리기", function () { var fu = window.ppFlipStart ? ppFlipStart() : null; bookSetLine(k, ln0, null, null); renderApp(); if (fu) ppFlipEnd(fu); toast("기록을 지웠어요"); }, 7000);
      catWarnCheck(cat0); if (window.pinchSay) pinchSay("spend", { amt: amt, cat: cat0 }); afterAngel(k, amt, cat0, item); return;
    }
    var Q = quickLoad(), q = { id: "q" + Date.now().toString(36), k: k, cat: PXQ.cat || "기타", item: item.trim(), amt: amt, card: PXQ.card ? cardOf(PXQ.card, CARDS).label : "", t: Date.now() };
    Q.push(q); quickSave(Q); PXQ.dk = 0; PXQ.day = 0; rebuildNote(); renderApp();
    if (typeof cheer === "function") { try { cheer(CHEER_OK); } catch (e) {} }
    if (scOn()) toast("✍️ " + q.cat + " " + won(amt) + " 기록, 메모에도 적는 중…"); else toastAction("✍️ " + q.cat + " " + won(amt) + " 기록했어요", "되돌리기", function () { var Q2 = quickLoad().filter(function (x) { return x.id !== q.id; }); quickSave(Q2); rebuildNote(); renderApp(); toast("기록을 지웠어요"); }, 5000);
    catWarnCheck(q.cat); if (window.pinchSay) pinchSay("spend", { amt: amt, cat: q.cat });
    if (scOn()) setTimeout(function () { scSend([q]); }, 900);
  }
  // ── 📩 결제 알림 → ⏸️ 10초 멈춤 → 기록: 카드 문자/결제 알림을 붙여 넣으면 금액/가게/날짜/카드를 채우고, 저장 전에 한 번 더 보게 해요
  var LAST_S = null, PAY = null, PAY_T = null;
  // 📷 스크린샷에 여러 건이면 한 건씩 차례로 (PQ: 남은 건, PQN: 전체, PQI: 지금 몇 번째, PQD: 기록한 건)
  var PQ = null, PQN = 0, PQI = 0, PQD = [];
  function pqStop() { PQ = null; PQN = 0; PQI = 0; PQD = []; }
  function pqStart(L) { PQ = L.slice(); PQN = L.length; PQI = 0; PQD = []; pqNext(); }
  function pqNext() {
    if (!PQ || !PQ.length) { pqDone(); return; }
    var r = PQ.shift(); PQI++;
    PAY = { amt: r.amt, k: r.k, shop: r.shop, card: r.card, inst: r.inst || 0, cat: payCat(r.shop), dup: shotDup(r) }; if (PAY.cat === "기타") PAY.cat = "";
    paySheet();
  }
  function pqDone() {
    var n = PQD.length, sum = PQD.reduce(function (a, x) { return a + x.amt; }, 0), tot = PQN; pqStop();
    closeSheet(); renderApp();
    toast(n ? "📷 " + tot + "건 중 " + n + "건, " + won(sum) + " 기록했어요" : "📷 기록한 건이 없어요");
    if (n && window.pinchSay) pinchSay("spend", { amt: sum, cat: PQD[0].cat, delay: 1400 });
  }
  var PAY_CARD = /(KB국민|국민|신한|삼성|현대|롯데|하나|우리|NH농협|농협|NH|BC|비씨|씨티|IBK|기업|카카오뱅크|카카오페이|토스뱅크|토스|네이버페이|케이뱅크|우체국|새마을|신협|수협|광주|전북|경남|부산|대구|제주)/;
  function payParse(t) {
    t = String(t || "").replace(/\[Web발신\]/g, "").replace(/\r/g, "");
    if (!/\d[\d,]*\s*원/.test(t)) return null;
    var cancel = /취소/.test(t) && !/승인\s*거절/.test(t);
    var lines = t.split(/\n|\s\|\s/).map(function (x) { return x.trim(); }).filter(Boolean), amts = [];
    t.replace(/(누적|잔액|한도|잔여|포인트|적립|캐시백)?[^\d\n]{0,6}?(\d{1,3}(?:,\d{3})+|\d+)\s*원/g, function (m, bad, n) { var v = +n.replace(/,/g, ""); if (!bad && v > 0) amts.push(v); return m; });
    if (!amts.length) return null;
    var amt = amts[0], card = (t.match(PAY_CARD) || [])[1] || "";
    var k = TODAY, dm = t.match(/(\d{1,2})[\/.월]\s?(\d{1,2})일?/);
    if (dm) { var y = +TODAY.slice(0, 4), mo = +dm[1], d = +dm[2]; if (mo >= 1 && mo <= 12 && d >= 1 && d <= 31) { var kk = y + "-" + ("0" + mo).slice(-2) + "-" + ("0" + d).slice(-2); if (kk > TODAY) kk = (y - 1) + kk.slice(4); k = kk; } }
    var shop = "", tm = t.match(/\d{1,2}:\d{2}\s*([^\n]+)/);
    if (tm) shop = tm[1];
    if (!shop) { var em = t.match(/([^\n|:\u00B7]{1,30}?)\s*에서\s*[\d,]+\s*원/); if (em) shop = em[1]; }
    if (!shop) { var am = t.match(/\d[\d,]*\s*원\s+(?:(?:일시불|승인|결제|사용)\s+)*([^\n\d][^\n]*?)(?=\s+\d{1,2}[\/.]\d|\s*$|\n)/); if (am && !/^(일시불|승인|결제|사용|할부)/.test(am[1])) shop = am[1]; }
    if (!shop) { var cand = lines.filter(function (x) { return !/원|승인|결제|누적|잔액|님|\d{1,2}[\/:]\d|\d{1,2}월\s*\d{1,2}일|카드|일시불|할부/.test(x) && x.length <= 24; }); shop = cand[cand.length - 1] || ""; }
    shop = shop.replace(/(누적|잔액|잔여)[\s\S]*$/, "").replace(/[\d,]+\s*원/g, "").replace(/^((승인|결제|사용|일시불|체크|신용)\s*)+/, "").replace(/(\s+(승인|결제|사용|일시불|완료|\d{1,2}개월|할부))+\s*$/, "").replace(/^\s*(\(주\)|㈜|주식회사)\s*/, "").replace(/\s{2,}/g, " ").replace(/^[\s|,:;\u00B7\-\/>]+|[\s|,:;\-\/]+$/g, "").trim().slice(0, 24);
    var im = t.match(/(\d{1,2})\s*개월/), inst = im && +im[1] >= 2 && +im[1] <= 36 ? +im[1] : 0;   // 💳 v512: 할부 개월 수도 읽어요
    if (card === "NH") card = "농협";
    return { amt: amt, k: k, shop: shop, card: card, cancel: cancel, inst: inst };
  }
  /* v582: 가게 이름으로 세부 카테고리까지 골라요 (택시는 내 카테고리에 있을 때만) */
  function payCat(shop) {
    var s = String(shop || "");
    if (/축의|조의|부의|부조|웨딩|예식|결혼식|장례|조문|근조|돌잔치/.test(s)) return "경조사";
    if (/배달의민족|배민|요기요|쿠팡이츠|땡겨요|위메프오/.test(s)) return "배달";
    if (/gs25|(?:^|[^a-z])cu(?:[^a-z]|$)|세븐일레븐|7-eleven|이마트24|emart24|미니스톱|편의점/i.test(s)) return "편의점";
    if (/택시|taxi|카카오t|kakao t|우티|uber|타다/i.test(s) && topCats(40, 12).indexOf("택시") >= 0) return "택시";
    return guessCat("", s);
  }
  function payIs(t) { t = String(t || ""); return t.length < 600 && /\d[\d,]*\s*원/.test(t) && /(승인|결제|사용|체크|신용|일시불|할부|페이)/.test(t); }
  function hourly() { var inc = SET.profile && SET.profile.income; return inc > 0 ? inc / 209 : 10320; }   // 실수령 ÷ 월 209시간 (없으면 2026 최저시급)
  function hm(min) { min = Math.max(1, Math.round(min)); var h = Math.floor(min / 60), m = min % 60; return (h ? h + "시간 " : "") + (m || !h ? m + "분" : ""); }
  function payOpen(t) {
    var r = payParse(t);
    if (!r && /(USD|JPY|EUR|CNY|GBP|\$\s?\d|€|￥|해외)/i.test(String(t || ""))) { toast("🌏 해외 결제 알림이에요. 원화로 청구된 금액을 카드 앱에서 보고 직접 적어 주세요"); return; }
    if (!r) { toast("결제 금액을 못 찾았어요. ‘12,500원’ 같은 금액이 있는 알림을 붙여 넣어 주세요"); return; }
    if (r.cancel) { toast("↩️ 취소 알림이에요. 이미 적은 기록이 있다면 내역에서 지워 주세요"); return; }
    pqStop(); PAY = { amt: r.amt, k: r.k, shop: r.shop, card: r.card, inst: r.inst || 0, cat: payCat(r.shop) };
    if (PAY.cat === "기타") PAY.cat = "";
    paySheet();
  }
  function payPause() { return ""; }
  function payPauseOld() {
    var a = PAY.amt, out = [];
    var hw = hourly(), mine = SET.profile && SET.profile.income > 0;
    out.push("⏱️ " + (mine ? "내 시급" : "최저시급") + "으로 <b>" + hm(a / hw * 60) + "</b> 일한 돈" + (mine ? "" : ' <small>(내 정보에 실수령을 넣으면 내 시급으로 봐요)</small>'));
    var s = LAST_S;
    if (s && s.isCurrent && s.remainDays > 0 && s.avail > 0 && PAY.k.slice(0, 7) === TODAY.slice(0, 7)) {
      var pd0 = s.avail / s.remainDays, pd1 = Math.max(0, s.avail - a) / s.remainDays;
      out.push("📉 남은 날 하루에 쓸 돈 <b>" + won(Math.floor(pd0 / 10) * 10) + " → " + won(Math.floor(pd1 / 10) * 10) + "</b>");
    }
    if (PAY.cat) {
      var ym = TODAY.slice(0, 7), same = (typeof ENTRIES !== "undefined" ? ENTRIES : []).filter(function (e) { return e.key.slice(0, 7) === ym && e.cat === PAY.cat; });
      if (same.length) out.push("🔁 이번 달 " + esc(PAY.cat) + " <b>" + (same.length + 1) + "번째</b>, 합치면 " + won(same.reduce(function (x, e) { return x + e.amount; }, 0) + a));
    }
    return out.map(function (x) { return "<div>" + x + "</div>"; }).join("");
  }
  function paySheet() {
    var inQ = !!PQ;
    var sh = sheet((inQ ? '<div class="px-pqbar"><span>📷 알림 ' + PQN + '건 중</span><b>' + PQI + "번째</b>" + '<i><s style="width:' + (PQI / PQN * 100).toFixed(1) + '%"></s></i></div>' : "") +
      '<div class="title" style="font-size:20px">📩 ' + (inQ ? PQI + "번째 알림을 읽었어요" : "알림을 읽었어요") + '</div><p class="px-sub">틀린 곳만 고치고 바로 기록해요</p>' +
      (PAY.dup ? '<div class="px-pqdup">⚠️ 같은 날 같은 금액이 이미 기록돼 있어요. 같은 결제라면 건너뛰어 주세요</div>' : "") +
      '<div class="px-qrow"><input id="payAmt" inputmode="numeric" autocomplete="off" value="' + num(PAY.amt) + '"><span class="px-won">원</span></div>' +
      '<input id="payShop" class="px-in" maxlength="40" autocomplete="off" placeholder="어디서 썼어요?" value="' + esc(PAY.shop) + '">' +
      '<div class="px-fl">날짜 <em>' + planDay(PAY.k) + "</em>" + (PAY.card ? ', 💳 ' + esc(PAY.card) : "") + (PAY.inst ? ", " + PAY.inst + "개월 할부" : "") + '</div>' + (PAY.inst && appMode() ? '<div class="px-hint" style="margin:-2px 2px 8px">무이자 할부로 잡아요. 이자가 붙으면 기록한 뒤 내역에서 바꿔 주세요</div>' : "") +
      (!PAY.shop || !PAY.cat ? '<div class="px-hint" style="margin:0 2px 8px">알림에서 ' + (!PAY.shop && !PAY.cat ? "가게 이름과 카테고리를" : !PAY.shop ? "가게 이름을" : "카테고리를") + ' 못 읽었어요. 비워 두면 ' + (PAY.cat ? "그대로" : "📦 기타로") + ' 적어요</div>' : "") + '<div class="px-fl">카테고리</div><div class="px-cgw">' + catGroupsHTML(topCats(40, 12), PAY.cat, function (k) { return 'data-px="paycat" data-v="' + esc(k) + '"'; }, PAY.cat ? catGroupOf(PAY.cat, topCats(40, 12)) : -1) + "</div>" +
      '<button class="px-primary" data-px="paysave" id="paySave">기록하기</button>' +
      (inQ ? '<button class="px-ghost" data-px="payskip">이 건 건너뛰기' + (PQ.length ? "" : ", 끝내기") + '</button><button class="px-ghost" data-px="paystop">그만하기</button>' : closeBtn()));
    if (!sh) return;
    var ai = document.getElementById("payAmt"); ai.addEventListener("input", function () { var v = parseWon(ai.value); ai.value = v ? num(v) : ""; if (v) PAY.amt = v; });
    clearInterval(PAY_T);
  }
  function paySave() {
    var amt = parseWon((document.getElementById("payAmt") || {}).value), shop = ((document.getElementById("payShop") || {}).value || "").trim();
    if (!(amt > 0)) { toast("금액을 적어 주세요"); return; }
    if (amt > 100000000) { toast("금액이 너무 커요. 0을 더 누르지 않았는지 봐 주세요"); return; }
    if (!PAY.cat) PAY.cat = "기타";
    var cd = PAY.card ? (cardOf(PAY.card, CARDS).label || PAY.card) : "";
    var match = (typeof CARDS !== "undefined" ? CARDS : []).filter(function (c) { return PAY.card && (c.label.indexOf(PAY.card) >= 0 || (c.aliases || []).some(function (x) { return x.indexOf(PAY.card) >= 0; })); })[0];
    if (match) cd = match.label;
    if (appMode()) { var tgp = PAY.inst > 1 ? newTag() : null; bookAdd(PAY.k, PAY.cat, shop, amt, cd, tgp); if (tgp) { txmSet(tgp, { inst: { n: PAY.inst, kind: "free", apr: 0 } }); reparse(); } }
    else { var Q = quickLoad(); Q.push({ id: "q" + Date.now().toString(36), k: PAY.k, cat: PAY.cat, item: shop, amt: amt, card: cd, t: Date.now() }); quickSave(Q); rebuildNote(); }
    ntPaid(); catWarnCheck(PAY.cat);
    if (PQ) { PQD.push({ amt: amt, cat: PAY.cat }); if (PQ.length) { renderApp(); toast("✍️ " + PQI + "번째, " + PAY.cat + " " + won(amt) + " 기록했어요. 다음 건이에요"); pqNext(); } else pqDone(); return; }
    closeSheet(); renderApp();
    toast("✍️ " + PAY.cat + " " + won(amt) + " 기록했어요"); if (typeof afterAngel === "function" && angelWill(PAY.k, amt, PAY.cat, shop)) afterAngel(PAY.k, amt, PAY.cat, shop); else if (window.pinchSay) pinchSay("spend", { amt: amt, cat: PAY.cat, delay: 1400 });
  }
  function payPrompt() {
    var go = function (t) { if (payIs(t) || payParse(t)) payOpen(t); else payPaste(t); };
    if (navigator.clipboard && navigator.clipboard.readText) navigator.clipboard.readText().then(function (t) { if (t && payParse(t)) go(t); else payPaste(""); }).catch(function () { payPaste(""); });
    else payPaste("");
  }
  function payPaste(t) {
    sheet('<div class="title" style="font-size:20px">📩 결제 알림으로 기록</div><p class="px-sub">카드 문자나 결제 알림을 길게 눌러 <b>복사</b>한 뒤 여기에 붙여 넣어요.' + (IS_ANDR ? "<br>문자 앱에서 <b>공유 → Pinch Pennies</b>로 보내도 돼요." : "") + '</p>' +
      '<textarea id="payTxt" class="px-in" rows="5" style="width:100%;resize:vertical;font-size:14px" placeholder="예: 신한카드(1234)승인 홍*동 12,500원 일시불 12/08 13:24 스타벅스">' + esc(t || "") + "</textarea>" +
      '<button class="px-primary" data-px="payread">읽어 오기</button>' + closeBtn());
  }
  window.ppxPayIs = payIs; window.ppxPayOpen = payOpen;
  // ── 🔍 고정비 재계약 심사: 하루에 하나씩, 90일마다 고정비를 다시 불러 "이번 달도 유지?"를 물어요
  var FXR_DAYS = 90;
  function fxrLoad() { var o = ls("pp-fxrev", {}); return o && typeof o === "object" ? o : {}; }
  function fxrPick(s) {
    if (!s || !s.isCurrent || !(s.fixed || []).length) return null;
    var R = fxrLoad(); if (R._day === TODAY && R._done) return null;
    var cand = s.fixed.filter(function (f) { return !f.transfer && f.amount > 0 && !/저축|적금|청약|보험료?납입|투자|이체|용돈/.test(f.name); }).filter(function (f) {
      var r = R[f.name]; return !r || (r.v === "keep" && r.at <= addDays(TODAY, -FXR_DAYS)) || (r.v !== "keep" && r.at <= addDays(TODAY, -30));
    });
    if (!cand.length) return null;
    if (R._day === TODAY && R._pick) { var same = cand.filter(function (f) { return f.name === R._pick; })[0]; if (same) return same; }
    cand.sort(function (a, b) { return b.amount - a.amount; });
    var f = cand[0]; R._day = TODAY; R._pick = f.name; R._done = 0; lsSet("pp-fxrev", R); return f;
  }
  function fxrIcon(n) {
    var M = [[/넷플릭스|유튜브|티빙|웨이브|왓챠|디즈니|쿠팡플레이|OTT|TV/i, "📺"], [/휴대폰|핸드폰|통신|요금제|SKT|KT|LG|알뜰/i, "📱"], [/인터넷|와이파이|IPTV/i, "🌐"], [/보험/, "🛡️"], [/월세|관리비|전세|대출|이자/, "🏠"],
      [/헬스|필라테스|요가|수영|운동|PT/i, "💪"], [/멜론|스포티파이|지니|벅스|음악/i, "🎵"], [/교통|버스|지하철|정기권/, "🚇"], [/클라우드|아이클라우드|iCloud|구글|드라이브|ChatGPT|GPT|Claude|노션|어도비/i, "☁️"], [/쿠팡|로켓|멤버십|네이버플러스/, "📦"], [/학원|강의|클래스|교육/, "📚"], [/가스|전기|수도/, "💡"]];
    for (var i = 0; i < M.length; i++) if (M[i][0].test(n)) return M[i][1];
    return "🧾";
  }
  function fxrHTML(s) {
    if (!NOTE_RAW || BOOT.demo) return "";
    var f = fxrPick(s), R = fxrLoad(), cut = +(R._cut || 0);
    if (!f) return cut ? '<div class="card px-fxr done"><div class="px-h"><b>🔍 고정비 심사</b><small>해지/절약으로 1년에 ' + wonS(cut) + "원 아껴요</small></div></div>" : "";
    var yr = f.amount * 12, hrs = hm(yr / hourly() * 60), prev = R[f.name];
    return '<div class="card px-fxr"><div class="px-h"><b>🔍 오늘의 고정비 심사</b>' + (cut ? "<small>지금까지 1년에 " + wonS(cut) + "원 절약</small>" : "") + "</div>" +
      '<div class="px-fxq"><span class="i">' + fxrIcon(f.name) + '</span><div><b>' + esc(f.name) + "</b> 매달 " + won(f.amount) + "<small>1년이면 <b>" + won(yr) + "</b>, " + (SET.profile && SET.profile.income > 0 ? "내 시급" : "최저시급") + "으로 " + hrs + " 일한 돈" + (prev ? ", 지난 심사: " + (prev.v === "keep" ? "유지" : prev.v === "down" ? "줄이기" : "해지") : "") + "</small></div></div>" +
      '<p class="px-fxp">지난 한 달, 이 돈만큼 잘 썼나요? 오늘 새로 가입한다면 또 할 건가요?</p>' +
      '<div class="px-fxb"><button data-px="fxr" data-v="keep" data-id="' + esc(f.name) + '">✅ 유지<small>꼭 필요해요</small></button><button data-px="fxr" data-v="down" data-id="' + esc(f.name) + '">🤏 줄이기<small>요금제를 낮출래요</small></button><button data-px="fxr" data-v="cut" data-id="' + esc(f.name) + '">✂️ 해지<small>이제 안 쓸래요</small></button></div></div>';
  }
  function fxrAnswer(name, v) {
    var R = fxrLoad(), f = ((LAST_S && LAST_S.fixed) || []).filter(function (x) { return x.name === name; })[0], amt = f ? f.amount : 0;
    R[name] = { at: TODAY, v: v, a: amt }; R._done = 1; R._day = TODAY;
    if (v === "cut") R._cut = (+R._cut || 0) + amt * 12;
    lsSet("pp-fxrev", R); renderApp();
    if (v === "keep") toast("✅ " + name + " 유지, 90일 뒤에 다시 물어볼게요");
    else if (v === "down") toastAction("🤏 좋아요! 요금제를 바꾸면 고정비 금액도 고쳐 주세요", "고정비 고치기", function () { if (typeof openSettings === "function") openSettings(); }, 7000);
    else toastAction("✂️ " + name + " 해지하면 1년에 " + won(amt * 12) + " 아껴요. 해지한 뒤 고정비에서 빼 주세요", "고정비에서 빼기", function () { if (typeof openSettings === "function") openSettings(); }, 8000);
  }
  // ── 🗓️ 계획 소비: 송년회/크리스마스처럼 미리 아는 지출을 날짜/성격/추정 금액으로 적어 두면, 그날이 지나면 그 금액대로 장부에 들어가요
  function planLoad() { var a = ls("pp-plan", []); return Array.isArray(a) ? a : []; }
  function planSave(a) { lsSet("pp-plan", a); }
  var PLD = null, PL_POSTING = false;
  // 달마다 돈이 많이 나가는 날 (최대 3개), 설/추석은 음력이라 해마다 1~2월, 9~10월을 오가요
  var PL_EV = [["신년회", "설 선물", "새해 운동 등록"], ["설 세뱃돈", "밸런타인데이", "졸업식"], ["새 학기", "화이트데이"], ["봄나들이", "결혼식 축의금"],
    ["어린이날", "어버이날", "스승의 날"], ["결혼식 축의금", "여름휴가 예약"], ["여름휴가", "복날 보양식"], ["여름휴가", "광복절 연휴 여행"],
    ["추석 선물", "추석 용돈", "귀성길"], ["가을 결혼식 축의금", "단풍 여행", "핼러윈"], ["수능 선물", "빼빼로데이", "블랙프라이데이"], ["송년회", "크리스마스"]];
  function planEv(k) { return PL_EV[(+keyParts(k || TODAY).m || 1) - 1] || PL_EV[11]; }
  function planDay(k) { var p = keyParts(k); return p.m + "/" + p.d + " (" + DOW[dow(k)] + ")"; }
  function spendAdd(k, cat, item, amt) {   // 빠른 기록과 같은 길로 장부(또는 메모)에 넣어요
    if (appMode()) { bookAdd(k, cat, item, amt, ""); return; }
    var Q = quickLoad(); Q.push({ id: "q" + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), k: k, cat: cat, item: item, amt: amt, card: "", t: Date.now() }); quickSave(Q);
  }
  function planPostDue() {
    if (PL_POSTING || BOOT.demo) return; var L = planLoad(), due = L.filter(function (x) { return x.k < TODAY; }); if (!due.length) return;
    PL_POSTING = true;
    due.forEach(function (x) { spendAdd(x.k, x.cat || "기타", (x.item ? x.item + " " : "") + "(계획)", x.amt); });
    planSave(L.filter(function (x) { return x.k >= TODAY; }));
    if (!appMode()) rebuildNote();
    PL_POSTING = false; renderApp();
    toast("🗓️ 계획 소비 " + due.length + "건(" + wonS(due.reduce(function (a, x) { return a + x.amt; }, 0)) + "원)을 장부에 넣었어요. 실제 금액이 다르면 내역에서 고쳐요");
  }
  function planHTML(s) {
    if (!NOTE_RAW || BOOT.demo) return "";
    var L = planLoad().filter(function (x) { return x.k >= TODAY; }).sort(function (a, b) { return a.k < b.k ? -1 : a.k > b.k ? 1 : 0; });
    var ym = ymOf(TODAY), inM = L.filter(function (x) { return ymOf(x.k) === ym; }), mSum = inM.reduce(function (a, x) { return a + x.amt; }, 0);
    var h = '<div class="card px-plan"><div class="px-h"><b>🗓️ 계획 소비</b>' + (mSum ? "<small>이번 달 " + wonS(mSum) + "원 예정</small>" : "") + "</div>";
    if (!L.length) h += '<div class="px-hint" style="margin:0 0 4px">' + planEv().join(", ") + ' 같은 날처럼 미리 아는 지출을 적어 두면, 그날이 지나면 그 금액대로 장부에 들어가요</div>';
    h += L.map(function (x) { return '<button class="px-pl" data-px="pledit" data-id="' + esc(x.id) + '"><span class="d">' + planDay(x.k) + '</span><span class="t">' + icon(x.cat) + " " + esc(x.item || x.cat) + '</span><b>' + won(x.amt) + "</b></button>"; }).join("");
    if (mSum && s && s.isCurrent && s.remainDays > 0 && s.left > 0) { var pd = Math.max(0, (s.left + (s.todayVar || 0) - mSum) / s.remainDays); h += '<div class="px-hint">계획까지 빼면 하루에 쓸 수 있는 돈 <b>' + won(Math.floor(pd / 100) * 100) + "</b></div>"; }
    return h + '<button class="px-ghost px-pladd" data-px="pladd">＋ 계획 추가</button></div>';
  }
  window.ppxPlanMonth = function () { if (!NOTE_RAW || BOOT.demo) return 0; var ym = ymOf(TODAY); return planLoad().filter(function (x) { return x.k >= TODAY && ymOf(x.k) === ym; }).reduce(function (a, x) { return a + (+x.amt || 0); }, 0); };
  function planSheet(id) {
    var x = id ? planLoad().filter(function (y) { return y.id === id; })[0] : null;
    PLD = x ? Object.assign({}, x) : { id: "", k: addDays(TODAY, 1), cat: "", item: "", amt: 0 };
    var sh = sheet('<div class="title" style="font-size:20px">🗓️ ' + (x ? "계획 소비 고치기" : "계획 소비 추가") + '</div><p class="px-sub">그날이 지나면 이 금액대로 장부에 들어가요. 나중에 내역에서 실제 금액으로 고치면 돼요</p>' +
      '<div class="px-fl">날짜 <em id="plDow">' + planDay(PLD.k) + '</em></div><input type="date" id="plDate" class="px-in" min="' + TODAY + '" value="' + PLD.k + '">' +
      '<div class="px-fl">카테고리</div><div class="px-cgw">' + catGroupsHTML(topCats(40, 12), PLD.cat, function (k) { return 'data-px="plcat" data-v="' + esc(k) + '"'; }, PLD.cat ? catGroupOf(PLD.cat, topCats(40, 12)) : -1) + "</div>" +
      '<div class="px-fl">내용 (선택)</div><input id="plItem" class="px-in" maxlength="40" autocomplete="off" placeholder="예: ' + esc(planEv(PLD.k).join(", ")) + '" value="' + esc(PLD.item || "") + '">' +
      '<div class="px-fl">추정 금액</div><div class="px-qrow"><input id="plAmt" inputmode="numeric" autocomplete="off" placeholder="얼마 쓸 것 같아요?" value="' + (PLD.amt ? num(PLD.amt) : "") + '"><span class="px-won">원</span></div>' +
      '<button class="px-primary" data-px="plsave">' + (x ? "저장" : "계획 추가") + "</button>" + (x ? '<button class="px-ghost" data-px="pldel" style="color:var(--bad, #f04452)">🗑 이 계획 지우기</button>' : "") + closeBtn());
    if (!sh) return;
    var di = document.getElementById("plDate"); di.addEventListener("change", function () { if (di.value) { PLD.k = di.value; document.getElementById("plDow").textContent = planDay(di.value); } });
    var ai = document.getElementById("plAmt"); ai.addEventListener("input", function () { var v = parseWon(ai.value); ai.value = v ? num(v) : ""; });
  }
  function planCommit() {
    var amt = parseWon((document.getElementById("plAmt") || {}).value), k = (document.getElementById("plDate") || {}).value || PLD.k;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(k)) { toast("날짜를 골라 주세요"); return; }
    if (k < TODAY) { toast("오늘이나 앞으로의 날짜만 계획할 수 있어요"); return; }
    if (!PLD.cat) { toast("카테고리를 골라 주세요"); return; }
    if (!(amt > 0)) { toast("추정 금액을 적어 주세요"); return; }
    var L = planLoad().filter(function (y) { return y.id !== PLD.id; });
    L.push({ id: PLD.id || "p" + Date.now().toString(36), k: k, cat: PLD.cat, item: ((document.getElementById("plItem") || {}).value || "").trim(), amt: amt });
    planSave(L); closeSheet(); renderApp(); toast("🗓️ " + planDay(k) + " " + won(amt) + " 계획했어요");
  }
  // ── 메모 자동 저장 (iOS 단축어: 메모 끝에 붙이고 앱으로 돌아오기)
  function scCfg() { return ls("pp-qsc", { on: 0, name: "Pinch Pennies 기록" }); }
  function scOn() { return !IS_AND && !BOOT.demo && !appMode() && scCfg().on; }
  function scText(list) {
    var by = {}; list.forEach(function (q) { (by[q.k] = by[q.k] || []).push(q); });
    return Object.keys(by).sort().map(function (k) { var p = keyParts(k); return p.y + "." + pad2(p.m) + "." + pad2(p.d) + "\n" + by[k].map(quickLine).join("\n"); }).join("\n");
  }
  function scSend(list) {
    if (!list || !list.length) return;
    location.href = "shortcuts://run-shortcut?name=" + encodeURIComponent(scCfg().name || "Pinch Pennies 기록") + "&input=text&text=" + encodeURIComponent(scText(list));
  }
  function scSheet() {
    var C = scCfg(), url = location.origin + location.pathname;
    sheet('<div class="title" style="font-size:20px">🔗 메모에 자동 저장</div><p class="px-sub">웹앱은 메모 앱을 직접 고칠 수 없어서, <b>단축어</b>가 대신 적어줘요. 기록하기를 누르면 단축어가 잠깐 열려 메모 끝에 한 줄을 붙이고, 최신 메모를 들고 이 앱으로 돌아와요.</p>' +
      (IS_AND ? '<p class="px-sub">⚠️ 안드로이드에는 단축어 앱이 없어서 이 기능을 쓸 수 없어요. <b>메모용 복사</b>로 옮겨 적어 주세요.</p>' :
      '<div class="px-steps"><b>단축어 한 번만 만들기</b><ol>' +
      '<li>단축어 앱 → <b>＋</b> → 이름 <code>' + esc(C.name) + '</code></li>' +
      '<li><b>메모에 추가</b>: 메모 = 지출 적는 메모, 텍스트 = <b>단축어 입력</b></li>' +
      '<li><b>메모 찾기</b>: 이름이 그 메모와 같음, 1개</li>' +
      '<li><b>Base64 인코딩</b>: 입력 = 메모, 줄 바꿈 = <b>없음</b></li>' +
      '<li><b>URL 열기</b>: <code>' + esc(url) + '#d=</code> 뒤에 <b>Base64 인코딩 결과</b></li></ol>' +
      '<small>단축어 이름이 다르면 아래에 그 이름을 적어요.</small></div>' +
      '<label class="px-tg"><span>단축어 이름</span><input id="pxScN" class="px-in" style="width:55%;margin:0" value="' + esc(C.name) + '"></label>' +
      '<label class="px-tg"><span>기록할 때 메모에 자동 저장</span><input type="checkbox" id="pxScOn"' + (C.on ? " checked" : "") + "></label>" +
      '<button class="px-primary" data-px="scsave">저장</button>') + closeBtn());
  }
  function quickListSheet() {
    var Q = quickLoad();
    if (!Q.length) { closeSheet(); renderApp(); return; }
    sheet('<div class="title" style="font-size:20px">📱 메모에 아직 없는 기록 ' + Q.length + '건</div><p class="px-sub">앱에서 적었지만 메모에서 아직 못 찾은 기록이에요. 메모에 같은 날/같은 금액 줄이 생기면 저절로 사라져요. 테스트였거나 메모에서 지운 기록이면 여기서 지워 주세요.</p>' +
      Q.slice().sort(function (a, b) { return a.k < b.k ? 1 : -1; }).map(function (q) { var p = keyParts(q.k); return '<div class="px-row"><span>' + icon(q.cat) + " " + esc(q.item || q.cat) + "<small>" + p.m + "/" + p.d + ", " + esc(q.cat) + (q.card ? ", " + esc(q.card) : "") + '</small></span><b>' + won(q.amt) + ' <button class="px-mini" data-px="qdel" data-id="' + esc(q.id || q.k + q.amt) + '" aria-label="지우기">🗑</button></b></div>'; }).join("") +
      (scOn() ? '<button class="px-primary" data-px="qsend">🔗 모두 메모에 보내기</button>' : "") +
      '<button class="px-ghost" data-px="qclear">🗑 모두 지우기</button>' + closeBtn());
  }
  function quickDel(id) {
    var Q = quickLoad().filter(function (q) { return (q.id || q.k + q.amt) !== id; });
    quickSave(Q); rebuildNote(); renderApp(); quickListSheet(); toast("🗑 지웠어요");
  }
  function quickCopy() {
    var Q = quickLoad(); if (!Q.length) return;
    var by = {}; Q.forEach(function (q) { (by[q.k] = by[q.k] || []).push(q); });
    var txt = Object.keys(by).sort().map(function (k) { var p = keyParts(k); return p.y + "." + pad2(p.m) + "." + pad2(p.d) + "\n" + by[k].map(quickLine).join("\n"); }).join("\n\n");
    try { navigator.clipboard.writeText(txt).then(function () { toast("📋 메모 형식으로 복사했어요. 메모 끝에 붙여 넣어요"); }, function () { prompt("복사해서 메모에 붙여 넣어요", txt); }); } catch (e) { prompt("복사해서 메모에 붙여 넣어요", txt); }
  }

  // ───────── 3. 영수증 사진 → 금액 ─────────
  var TESS = null;
  function loadTess() {
    if (TESS) return TESS;
    TESS = new Promise(function (res, rej) { var s = document.createElement("script"); s.src = "https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js"; s.onload = function () { res(window.Tesseract); }; s.onerror = function () { TESS = null; rej(new Error("load")); }; document.head.appendChild(s); });
    return TESS;
  }
  function parseReceipt(text) {
    var lines = String(text || "").split(/\n/).map(function (l) { return l.replace(/\s+/g, " ").trim(); }).filter(Boolean);
    function nums(l) { return (l.match(/\d{1,3}(?:[,.]\d{3})+|\d{3,7}/g) || []).map(function (x) { return +x.replace(/[,.]/g, ""); }).filter(function (n) { return n >= 100 && n <= 10000000; }); }
    var key = /합\s*계|총\s*액|결제\s*금액|받을\s*금액|청구\s*금액|승인\s*금액|판매\s*금액|total/i, amt = 0;
    lines.forEach(function (l) { if (key.test(l)) nums(l).forEach(function (n) { if (n > amt) amt = n; }); });
    if (!amt) lines.forEach(function (l) { if (/원|₩|,\d{3}/.test(l)) nums(l).forEach(function (n) { if (n > amt) amt = n; }); });
    var shop = ""; for (var i = 0; i < Math.min(6, lines.length); i++) { var l = lines[i]; if (/[가-힣]{2,}/.test(l) && !/영수증|전표|사업자|대표|주소|전화|tel|카드|승인/i.test(l) && (l.match(/\d/g) || []).length < 4) { shop = l.replace(/[^가-힣a-zA-Z0-9 &()]/g, "").trim().slice(0, 20); break; } }
    return { amt: amt, shop: shop };
  }
  // 📷 사진 읽기: 종이 영수증이면 영수증으로, 카드 결제 알림 스크린샷이면 알림으로 읽어요 (한 장에 여러 건도)
  function shotNorm(t) {
    return String(t || "").replace(/([가-힣])[ \t]+(?=[가-힣])/g, "$1")   // OCR이 글자마다 띄운 걸 붙여요 (토 스 페 이 → 토스페이)
      .replace(/(\d)[.](\d{3})(?!\d)/g, "$1,$2").replace(/(\d)\s*,\s*(\d{3})/g, "$1,$2").replace(/(\d)\s+원/g, "$1원").replace(/[|]/g, " ")
      .replace(/(\d{1,3}(?:,\d{3})+|\d{3,7})(?=\s*(토스|카카오|네이버|페이|승인|결제|사용|입출금|출금|일시불))/g, "$1원");   // ‘원’을 못 읽었어도 결제 말 앞의 숫자는 금액으로 봐요
  }
  var SHOT_HEAD = /(오전|오후|모후|오푸)\s*\d{1,2}\s*[:.]?\s*\d{2}|^\S{0,4}\s*(지금|now)\b|\d+\s*(분|시간)\s*전/i;
  function shotClean(tx) { return tx.replace(/\(?\s*[월화수목금토일급렘]?\s*\)?\s*(오전|오후|모후|오푸)\s*\d{1,2}\s*[:.]?\s*\d{2}/g, " ").replace(/\b(지금|now)\b|\d+\s*(분|시간)\s*전/gi, " ").replace(/[ \t]{2,}/g, " "); }
  function shotBlocks(t) {
    var lines = shotNorm(t).split(/\n/).map(function (l) { return l.replace(/\s+/g, " ").trim(); }).filter(function (l) { return l && !/^\d{1,2}:\d{2}\b(?!\s*\S*[가-힣])/.test(l) && !/^\d{1,2}월\s*\d{1,2}일\s*[월화수목금토일]요일$/.test(l); }), B = [], cur = [];   // 잠금화면 시계, 날짜 줄은 빼요
    var amtRe = /\d[\d,]*원/, curAmt = false;
    lines.forEach(function (l) {
      var head = SHOT_HEAD.test(l) || /^\S{0,6}\s*(\[?[가-힣A-Z]{1,6}(카드|은행|뱅크|페이)\]?)\s*$/.test(l);
      if (head || (amtRe.test(l) && curAmt)) { if (cur.length) B.push(cur); cur = []; curAmt = false; }   // 알림 머리줄(시간)마다 새 알림, 한 알림에 금액이 두 번이면 나눠요
      cur.push(l); if (amtRe.test(l)) curAmt = true;
    });
    if (cur.length) B.push(cur);
    var out = [];
    B.forEach(function (L) {
      var tx = shotClean(L.join("\n")); if (!amtRe.test(tx) || /광고|특가|이벤트|쿠폰|부터!?/.test(tx)) return;
      if (!/(승인|결제|사용|일시불|할부|체크|신용|페이|출금|이체|구매)/.test(tx) && !PAY_CARD.test(tx)) return;
      var r = payParse(tx); if (!r || r.amt < 10 || r.amt > 50000000) return;
      var al = L.filter(function (l) { return amtRe.test(l); })[0] || "", m = al.match(/\d[\d,]*원(.*)$/), aft = m ? m[1] : "";
      var guess = aft.replace(/\([^)]*\)|\[[^\]]*\]|[@©®]/g, " ").replace(/(입출금|출금|입금|승인|결제|사용|일시불|할부|체크|신용|누적|잔액)[\s\S]*$/, "").replace(/[^가-힣a-zA-Z0-9&+ ]/g, " ").replace(/\s+/g, " ").trim();
      var sh = String(r.shop || "").replace(/\s*(사용|결제|승인|일시불)$/, "").trim();
      sh = sh.replace(/[ㄱ-ㅣ"'“”‘’`^*~=_]/g, "").trim(); if (guess.length >= 2) sh = guess;
      if (/출금|이체/.test(tx) && !r.card) { var bk = tx.match(/(토스|카카오|신한|국민|우리|하나|농협|기업|케이)(뱅크|페이)?/); if (bk) r.card = bk[0]; }
      r.shop = sh.slice(0, 24); r.raw = tx; out.push(r);
    });
    return out;
  }
  function shotRead(text) {
    var t = String(text || ""), isRcpt = /(합\s*계|사업자|부가세|과세|면세|대표자|영수증|전표)/.test(t), P = shotBlocks(t);
    if (P.length && !(isRcpt && P.length < 2)) {
      var live = P.filter(function (r) { return !r.cancel; });
      if (!live.length) { toast("↩️ 취소 알림만 있어요. 이미 적은 기록이 있다면 내역에서 지워 주세요"); return true; }
      if (live.length === 1 && P.length === 1) { pqStop(); var r1 = live[0]; PAY = { amt: r1.amt, k: r1.k, shop: r1.shop, card: r1.card, cat: payCat(r1.shop) }; if (PAY.cat === "기타") PAY.cat = ""; paySheet(); return true; }
      if (live.length < P.length) toast("↩️ 취소 알림 " + (P.length - live.length) + "건은 빼고 " + live.length + "건을 차례로 볼게요");
      pqStart(live); return true;
    }
    return false;
  }
  var SHOT = [];
  function shotDup(r) { return (typeof ENTRIES !== "undefined" ? ENTRIES : []).some(function (e) { return e.key === r.k && e.amount === r.amt; }); }
  function shotSheet(P) {
    var cats = topCats(40, 12); if (!cats.length) cats = ["식비", "카페", "편의점", "교통", "쇼핑", "기타"];
    SHOT = P.map(function (r) { var c = guessCat("", r.shop); if (!c || c === "기타" || cats.indexOf(c) < 0) c = cats.indexOf(c) >= 0 ? c : ""; return { amt: r.amt, k: r.k, shop: r.shop, card: r.card, cat: c, on: !r.cancel && !shotDup(r), dup: shotDup(r), cancel: r.cancel }; });
    var html = SHOT.map(function (x, i) {
      var p = keyParts(x.k);
      return '<div class="px-shot' + (x.on ? "" : " off") + '"><label class="px-shotck"><input type="checkbox" data-shot="' + i + '"' + (x.on ? " checked" : "") + (x.cancel ? " disabled" : "") + '></label><div class="px-shotm"><b>' + won(x.amt) + "</b> <span>" + esc(x.shop || "가게 이름 없음") + "</span><small>" + p.m + "/" + p.d + (x.card ? ", " + esc(x.card) : "") + (x.cancel ? ", ↩️ 취소 알림이라 빼 뒀어요" : x.dup ? ", 🔁 이미 적은 것 같아서 빼 뒀어요" : "") + "</small>" +
        (x.cancel ? "" : '<select class="px-shotc" data-shotc="' + i + '"><option value="">카테고리 고르기</option>' + cats.map(function (c) { return '<option value="' + esc(c) + '"' + (c === x.cat ? " selected" : "") + ">" + esc(c) + "</option>"; }).join("") + "</select>") + "</div></div>";
    }).join("");
    sheet('<div class="title" style="font-size:20px">📷 알림에서 ' + SHOT.length + '건 찾았어요</div><p class="px-sub">맞는 것만 체크하고 카테고리를 골라요. 금액이 틀리면 체크를 빼고 직접 적어 주세요</p>' + html +
      '<button class="px-primary" data-px="shotsave" id="pxShotGo"></button>' + closeBtn());
    shotBtn();
  }
  function shotBtn() { var b = document.getElementById("pxShotGo"); if (!b) return; var n = SHOT.filter(function (x) { return x.on; }), sum = n.reduce(function (a, x) { return a + x.amt; }, 0); b.textContent = n.length ? n.length + "건 " + won(sum) + " 기록하기" : "기록할 것을 골라 주세요"; }
  document.addEventListener("change", function (ev) {
    var t = ev.target; if (!t || !t.getAttribute) return;
    var i = t.getAttribute("data-shot"); if (i != null && SHOT[+i]) { SHOT[+i].on = t.checked; t.closest(".px-shot").classList.toggle("off", !t.checked); shotBtn(); return; }
    var c = t.getAttribute("data-shotc"); if (c != null && SHOT[+c]) { SHOT[+c].cat = t.value; t.classList.toggle("need", !t.value); }
  });
  function shotSave() {
    var L = SHOT.filter(function (x) { return x.on; }); if (!L.length) { toast("기록할 것을 골라 주세요"); return; }
    var miss = L.filter(function (x) { return !x.cat; }); if (miss.length) { document.querySelectorAll(".px-shotc").forEach(function (sl) { if (!sl.value && SHOT[+sl.getAttribute("data-shotc")].on) sl.classList.add("need"); }); toast("🏷️ 카테고리를 골라 주세요 (" + miss.length + "건)"); return; }
    var Q = appMode() ? null : quickLoad(), sum = 0;
    L.forEach(function (x, n) {
      var cd = x.card || "", match = (typeof CARDS !== "undefined" ? CARDS : []).filter(function (c) { return x.card && (c.label.indexOf(x.card) >= 0 || (c.aliases || []).some(function (y) { return y.indexOf(x.card) >= 0; })); })[0]; if (match) cd = match.label;
      if (appMode()) bookAdd(x.k, x.cat, x.shop, x.amt, cd); else Q.push({ id: "q" + Date.now().toString(36) + n, k: x.k, cat: x.cat, item: x.shop, amt: x.amt, card: cd, t: Date.now() + n });
      sum += x.amt; catWarnCheck(x.cat);
    });
    if (Q) { quickSave(Q); rebuildNote(); }
    closeSheet(); renderApp(); toast("📷 " + L.length + "건, " + won(sum) + " 기록했어요"); if (window.pinchSay) pinchSay("spend", { amt: sum, cat: L[0].cat, delay: 1400 });
  }
  // 글자 읽기 전에 흑백, 2배 확대, 대비 올리기 (잠금화면 유리 배경 위 흰 글씨가 훨씬 잘 읽혀요)
  function shotPrep(file) {
    return new Promise(function (res) {
      try {
        var url = URL.createObjectURL(file), im = new Image();
        im.onload = function () {
          try {
            var sc = Math.min(2, 2400 / im.width), c = document.createElement("canvas"); c.width = Math.round(im.width * sc); c.height = Math.round(im.height * sc);
            var x = c.getContext("2d"); x.drawImage(im, 0, 0, c.width, c.height); var D = x.getImageData(0, 0, c.width, c.height), a = D.data, i, g;
            for (i = 0; i < a.length; i += 4) { g = 0.299 * a[i] + 0.587 * a[i + 1] + 0.114 * a[i + 2]; g = Math.max(0, Math.min(255, (g - 128) * 1.6 + 128)); a[i] = a[i + 1] = a[i + 2] = g; }
            x.putImageData(D, 0, 0); URL.revokeObjectURL(url); c.toBlob(function (bl) { res(bl || file); }, "image/png");
          } catch (e) { res(file); }
        };
        im.onerror = function () { res(file); }; im.src = url;
      } catch (e) { res(file); }
    });
  }
  function receiptRun(file) {
    if (!file) return;
    toast("📷 사진 읽는 중… (기기 안에서 처리, 처음엔 조금 걸려요)");
    var T0 = null, txt1 = "";
    loadTess().then(function (T) { T0 = T; return T.recognize(file, "kor"); }).then(function (r) {
      txt1 = (r && r.data && r.data.text) || ""; window.PP_OCR_LAST = txt1;
      if (shotRead(txt1)) return "done";
      return shotPrep(file).then(function (pf) { return T0.recognize(pf, "kor"); });   // 한 번 더: 흑백, 확대해서 다시 읽어요
    }).then(function (r2) {
      if (r2 === "done") return;
      var text = (r2 && r2.data && r2.data.text) || "";
      if (shotRead(text)) return;
      text = txt1 + "\n" + text;
      if (!/(합\s*계|총\s*액|결제\s*금액|받을\s*금액|사업자|부가세|영수증|전표|판매)/.test(String(text || ""))) { toast("📷 결제 알림이나 영수증을 못 찾았어요. 카드 알림이 잘 보이게 찍은 스크린샷으로 다시 해 봐요"); return; }
      var o = parseReceipt(text);
      if (st.tab !== "home") { go("home"); }
      setTimeout(function () {
        var a = document.getElementById("pxAmt"), it = document.getElementById("pxItem");
        if (o.amt && a) a.value = num(o.amt);
        if (o.shop && it) { it.value = o.shop; try { var g = guessCat("", o.shop); if (g && g !== "기타") { PXQ.cat = g; } } catch (e) {} }
        toast(o.amt ? "🧾 " + won(o.amt) + (o.shop ? ", " + o.shop : "") + ", 맞으면 기록하기를 눌러요" : "금액을 못 찾았어요. 직접 적어 주세요");
        if (a) a.focus();
      }, st.tab === "home" ? 0 : 400);
    }).catch(function () { toast("사진 읽기에 실패했어요. 인터넷 연결을 확인하고 다시 해 봐요"); });
  }
  window.ppxShotFile = receiptRun; window.ppxShotText = shotRead;
  try { var shcss = document.createElement("style"); shcss.textContent = ".px-pqbar{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin:2px 0 10px;font-size:13px;color:var(--text2)}.px-pqbar b{font-size:14px;color:var(--accent);font-variant-numeric:tabular-nums}.px-pqbar i{flex-basis:100%;height:4px;border-radius:2px;background:var(--fill,#f2f4f6);overflow:hidden}.px-pqbar s{display:block;height:100%;background:var(--accent);border-radius:2px;transition:width .3s}.px-pqdup{margin:0 0 10px;padding:10px 12px;border-radius:12px;background:rgba(255,166,0,.14);color:#b45309;font-size:13.5px;font-weight:600;line-height:1.5}.px-shot{display:flex;gap:10px;align-items:flex-start;padding:12px 0;border-top:1px solid var(--line,rgba(127,127,127,.15))}.px-shot.off{opacity:.5}.px-shotck input{width:22px;height:22px;margin-top:2px;accent-color:var(--accent)}.px-shotm{flex:1;min-width:0}.px-shotm b{font-size:17px;font-variant-numeric:tabular-nums}.px-shotm span{font-size:15px;color:var(--text);word-break:keep-all}.px-shotm small{display:block;font-size:12px;color:var(--text2);margin-top:2px}.px-shotc{margin-top:8px;width:100%;border:1.5px solid var(--line,#e5e8eb);border-radius:10px;padding:8px 10px;font-size:14px;background:var(--card);color:var(--text)}.px-shotc.need{border-color:var(--bad,#f04452)}"; document.head.appendChild(shcss); } catch (e) {}

  // ───────── 2. 반복 지출 예측 ─────────
  function upcoming(s0) {
    var s = s0 || cur(); if (!s.isCurrent) return [];
    var fixedN = (s.fixed || []).map(function (f) { return String(f.name || "").replace(/\s/g, ""); });
    var thisYM = ymOf(TODAY), months = [-1, -2, -3].map(function (n) { var p = keyParts(TODAY), d = new Date(p.y, p.m - 1 + n, 1); return d.getFullYear() + "-" + pad2(d.getMonth() + 1); });
    var g = {};
    ENTRIES.forEach(function (e) {
      var nm = (dispName(e) || "").replace(/\s/g, ""); if (!nm || nm.length < 2) return;
      (g[nm] = g[nm] || { n: dispName(e), cat: e.cat, list: [] }).list.push(e);
    });
    var out = [];
    Object.keys(g).forEach(function (nm) {
      var G = g[nm]; if (fixedN.some(function (f) { return f && (f.indexOf(nm) >= 0 || nm.indexOf(f) >= 0); })) return;
      if (G.list.some(function (e) { return ymOf(e.key) === thisYM; })) return;
      var hit = months.map(function (ym) { return G.list.filter(function (e) { return ymOf(e.key) === ym; }); }).filter(function (a) { return a.length === 1; });
      if (hit.length < 2) return;
      var amts = hit.map(function (a) { return a[0].amount; }).sort(function (a, b) { return a - b; }), med = amts[Math.floor(amts.length / 2)];
      if (amts.some(function (a) { return Math.abs(a - med) > med * 0.25; })) return;
      var days = hit.map(function (a) { return a[0].d; }).sort(function (a, b) { return a - b; }), dd = days[Math.floor(days.length / 2)];
      if (Math.max.apply(null, days) - Math.min.apply(null, days) > 6) return;
      var p = keyParts(TODAY), last = new Date(p.y, p.m, 0).getDate(), k = dkey(p.y, p.m, Math.min(dd, last));
      if (k < addDays(TODAY, -2)) return;
      out.push({ n: G.n, cat: G.cat, amt: med, k: k });
    });
    return out.sort(function (a, b) { return a.k < b.k ? -1 : 1; });
  }
  function upcomingHTML() {
    var U = upcoming(); if (!U.length) return "";
    var wk = U.filter(function (u) { return u.k <= addDays(TODAY, 7); }), sum = function (a) { return a.reduce(function (x, u) { return x + u.amt; }, 0); };
    return '<div class="card px-up"><div class="px-h"><b>🔁 ' + (wk.length ? "이번 주 예정 지출 " + wk.length + "건, " + wonS(sum(wk)) + "원" : "이번 달 남은 예정 지출 " + U.length + "건") + '</b><small>지난달마다 비슷하게 나간 돈</small></div>' +
      (wk.length ? wk : U).slice(0, 5).map(function (u) { var p = keyParts(u.k), dl = Math.round((Date.UTC(p.y, p.m - 1, p.d) - Date.UTC(+TODAY.slice(0, 4), +TODAY.slice(5, 7) - 1, +TODAY.slice(8, 10))) / 86400000);
        return '<div class="px-row"><span>' + icon(u.cat) + " " + esc(u.n) + '<small>' + p.m + "/" + p.d + (dl <= 0 ? ", 오늘쯤" : ", " + dl + "일 뒤") + "</small></span><b>약 " + wonS(u.amt) + "원</b></div>"; }).join("") +
      (U.length > wk.length && wk.length ? '<div class="px-hint">이번 달 남은 예정 ' + U.length + "건, 약 " + wonS(sum(U)) + "원</div>" : "") + "</div>";
  }

  // ───────── 4. 카테고리별 예산 ─────────
  function catBud() { return ls("pp-catbud", {}); }
  function monthCat() { var ym = ymOf(TODAY); return catSum(nowE().filter(function (e) { return ymOf(e.key) === ym; })); }
  function catBudHTML() {
    var B = catBud(), ks = Object.keys(B).filter(function (k) { return B[k] > 0; }); if (!ks.length || !cur().isCurrent) return "";
    var M = monthCat();
    return '<div class="card px-cb"><div class="px-h"><b>🚦 카테고리 예산</b><button class="px-link" data-px="cbedit">편집</button></div>' + ks.map(function (k) {
      var u = M[k] || 0, p = u / B[k], cls = p >= 1 ? "over" : p >= 0.8 ? "warn" : "";
      return '<div class="px-cbr ' + cls + '"><div><span>' + icon(k) + " " + esc(k) + "</span><b>" + short(u) + ", 예산 " + wonS(B[k]) + "원" + (p >= 1 ? ", 초과!" : p >= 0.8 ? ", " + Math.round(p * 100) + "%" : "") + '</b></div><i><s style="width:' + Math.min(100, p * 100) + '%"></s></i></div>';
    }).join("") + "</div>";
  }
  function catWarnCheck(cat) {
    var B = catBud(); if (!B[cat]) return; var u = monthCat()[cat] || 0, p = u / B[cat], W = ls("pp-catbud-warn", {}), ym = ymOf(TODAY), lv = p >= 1 ? 2 : p >= 0.8 ? 1 : 0;
    if (!lv || (W[cat] && W[cat].ym === ym && W[cat].lv >= lv)) return;
    W[cat] = { ym: ym, lv: lv }; lsSet("pp-catbud-warn", W);
    setTimeout(function () { toast(lv === 2 ? "🚨 " + cat + " 예산을 넘었어요 (예산 " + wonS(B[cat]) + "원에 " + short(u) + " 썼어요)" : "⚠️ " + cat + " 예산의 " + Math.round(p * 100) + "%를 썼어요"); }, 1200);
  }
  function catBudSheet() {
    var B = catBud(), cats = topCats(10, 3); Object.keys(B).forEach(function (k) { if (cats.indexOf(k) < 0) cats.push(k); });
    var M = monthCat(), from = addDays(TODAY, -90), g = catSum(nowE().filter(function (e) { return e.key >= from; }));
    sheet('<div class="title" style="font-size:20px">🚦 카테고리별 예산</div><p class="px-sub">한 달 한도를 정하면 80%에서 경고, 넘으면 빨간색으로 알려줘요. 비우면 한도 없음.</p>' +
      cats.map(function (c) { return '<label class="px-cbe"><span>' + icon(c) + " " + esc(c) + "<small>이번 달 " + wonS(M[c] || 0) + "원, 최근 3달 평균 " + wonS((g[c] || 0) / 3) + "원</small></span><input inputmode=\"numeric\" data-cb=\"" + esc(c) + '" value="' + (B[c] ? num(B[c]) : "") + '" placeholder="한도"></label>'; }).join("") +
      '<button class="px-primary" data-px="cbsave">저장</button>' + closeBtn());
  }
  function catBudSave() {
    var B = {}; document.querySelectorAll("[data-cb]").forEach(function (i) { var v = parseWon(i.value); if (v > 0) B[i.getAttribute("data-cb")] = v; });
    lsSet("pp-catbud", B); closeSheet(); renderApp(); toast("🚦 카테고리 예산을 저장했어요");
  }

  // ───────── 5. 월말 예상 ─────────
  function forecastHTML(s) {
    if (!s.isCurrent || s.elapsed < 3) return "";
    var v = Math.max(0, s.variable), pace = v / s.elapsed, proj = Math.round(typeof projVar === "function" ? projVar(v, s) : v + pace * (s.days - s.elapsed));
    if (s.budget) {
      var room = s.avail - proj;
      if (room >= 0) return '<div class="card px-fc good"><b>📈 이 속도면 월말에 <em>' + short(room) + '원</em> 남아요</b><small>지금까지 하루 평균 ' + wonS(pace) + "원, 월말 생활비 예상 " + wonS(proj) + "원</small></div>";
      var left = s.avail - v, per = s.remainDays > 0 ? Math.max(0, left / s.remainDays) : 0;
      return '<div class="card px-fc bad"><b>📉 이 속도면 월말에 <em>' + short(-room) + '원</em> 넘어요</b><small>' + (left > 0 ? "남은 " + s.remainDays + "일 동안 하루 <b>" + won(Math.round(per / 100) * 100) + "</b>으로 줄이면 예산 안에 들어와요" : "이미 예산을 다 썼어요. 남은 날은 0원 모드!") + ", 지금 하루 평균 " + wonS(pace) + "원</small></div>";
    }
    return ""; /* v543: 맨 위 카드 예상 줄과 겹쳐서 뺌 */ return '<div class="card px-fc"><b>📊 이 속도면 이번 달 생활비 약 <em>' + wonS(proj) + "원</em></b><small>지금까지 하루 평균 " + wonS(pace) + "원" + (s.prevVar ? ", 지난달 " + wonS(s.prevVar) + "원" : "") + "</small></div>";
  }

  // ───────── 6. 충동구매 쿨다운 ─────────
  var COOL_H = 24;
  function coolList() { return ls("pp-cool", []); }
  // 🌙 포클랜드의 법칙: 밤 11시~새벽 5시엔 1만 원부터 "내일 아침에 다시 볼까요?"
  function coolNight() { var h = new Date().getHours(); return h >= 23 || h < 5; }
  /* 👼 쓴 뒤의 천사: 판결 없이, 이미 일어난 일이 남은 날에 어떻게 닿는지만 비춰요. 밥, 병원, 경조사, 가족 같은 꼭 필요한 돈엔 아무 말도 안 해요 */
  var CARE_CAT = /^(식사|배달|카페|간식|편의점|장보기|마트|교통|이동|따릉이|자동차|의료|병원|약국|건강|고정비|구독|통신|이체|회사|부모님|가족|경조사|선물|축의금|조의금|육아|교육)$/;
  function angelWill(k, amt, cat, item) {
    if (amt < 30000 || CARE_CAT.test(cat || "") || /축의|조의|부조|결혼|장례|돌잔치|병원|약국|진료|치료|부모님|엄마|아빠|선물/.test(item || "") || k.slice(0, 7) !== TODAY.slice(0, 7) || privOn()) return null;
    var s = null; try { s = monthStats(ENTRIES, +TODAY.slice(0, 4), +TODAY.slice(5, 7), TODAY, SET, CARDS); } catch (e) {}
    return s && s.isCurrent && s.budget > 0 ? s : null;
  }
  window.ppAngelWill = angelWill;
  function afterAngel(k, amt, cat, item) {
    var s = angelWill(k, amt, cat, item); if (!s) return;
    window.__ANGT = Date.now();   /* 천사가 말할 땐 🫶 위로 토스트는 쉬어요 (토스트 3연속 방지) */
    setTimeout(function () {   /* 기록 토스트(되돌리기) 뒤에 줄 서요 */
      if (s.budget > 0 && amt >= s.budget) { toastAction("👼 한 달 예산보다 큰 한 번이에요. 이사, 보증금처럼 평소 생활비가 아니면 내역에서 눌러 🚫 통계에서 제외를 켜 두면 하루 몫이 그대로예요", "내역 보기", function () { go("history"); }, 8000); return; }
      if (s.left < 0) {
        toastAction("👼 적어 둔 것만으로도 잘했어요. 이번 달 생활비를 " + won(-s.left) + " 넘었어요. 홈에 둘 수 있는 수가 있어요", "보기", function () {
          go("home"); setTimeout(function () { var m = document.querySelector(".mvlist"); if (m) m.scrollIntoView({ block: "center", behavior: "smooth" }); }, 420);
        }, 7000);
        return;
      }
      var nd = s.remainDays > 1 ? s.remainDays - 1 : 0;
      if (nd > 0) toast("👼 큰 지출도 빠짐없이 적었어요. 내일부터 남은 " + nd + "일 하루 몫은 " + won(Math.floor((s.left + amt) / nd / 100) * 100) + " → " + won(Math.floor(s.left / nd / 100) * 100) + "이에요");
      else toast("👼 큰 지출도 빠짐없이 적었어요. 이번 달 남은 생활비는 " + won(s.left) + "이에요");
    }, 1700);
  }
  function coolMorning() { var d = new Date(); if (d.getHours() >= 5) d.setDate(d.getDate() + 1); d.setHours(9, 0, 0, 0); return d.getTime(); }
  /* 👼 천사: 판결하지 않고 사실만 비춰 줘요. 고르는 건 사용자 (의료, 부모님 같은 필수 지출은 이 화면이 아예 안 떠요) */
  function angelSay(amt) {
    var s = null, T = []; try { s = monthStats(ENTRIES, +TODAY.slice(0, 4), +TODAY.slice(5, 7), TODAY, SET, CARDS); } catch (e) {}
    if (s && s.isCurrent && s.budget > 0 && s.remainDays > 0) {
      var rest = s.left - amt, tdy = (s.todayVar || 0) > 0 && s.remainDays > 1, nd = tdy ? s.remainDays - 1 : s.remainDays;   /* 오늘 이미 썼으면 홈처럼 '내일부터' 기준 */
      if (s.left <= 0) T.push("이미 이번 달 생활비를 <b>" + won(-s.left) + "</b> 넘었어요. 사면 넘은 돈이 <b>" + won(-rest) + "</b>이 돼요");
      else if (rest < 0) T.push("사면 이번 달 생활비보다 <b>" + won(-rest) + "</b> 많아요. 다음 달 예산에서 메우는 길도 있어요");
      else T.push("사면 " + (tdy ? "내일부터 " : "") + "남은 " + nd + "일 하루 몫이 <b>" + won(Math.floor(s.left / nd / 100) * 100) + " → " + won(Math.floor(rest / nd / 100) * 100) + "</b>이 돼요");
    }
    T.push("아무도 모른다 해도 갖고 싶은지 한 번만 떠올려 봐요");
    return '<div class="px-angel"><i aria-hidden="true">👼</i><div><b>천사가 비춰 볼게요</b>' + T.map(function (t) { return "<small>" + t + "</small>"; }).join("") + '<small class="px-angel-f">어느 쪽이든 고르는 건 당신이에요</small></div></div>';
  }
  function coolAsk(amt, item) {
    if (coolNight()) {
      var nm = esc(item || PXQ.cat || "물건");
      sheet('<div class="title" style="font-size:20px">🌙 밤이 깊었어요, ' + won(amt) + '</div><p class="px-sub">밤엔 지갑이 쉽게 열려요. 지금 꼭 정할 필요가 없다면, 정하지 않는 것도 좋은 결정이에요. <b>내일 아침 9시</b>에 맑은 머리로 다시 물어볼게요</p>' +
        angelSay(amt) + '<button class="px-primary" data-px="coolnight" data-a="' + amt + '" data-n="' + nm + '">🌙 내일 아침에 다시 보기</button>' +
        '<button class="px-ghost" data-px="coolfridge" data-a="' + amt + '" data-n="' + nm + '">🧊 위시 냉장고에 넣기, 더 오래 숙성</button>' +
        '<button class="px-ghost" data-px="coolbought">이미 샀어요. 지금 기록</button>');
      return;
    }
    sheet('<div class="title" style="font-size:20px">⏳ ' + won(amt) + ', 잠깐만요</div><p class="px-sub">3만 원이 넘는 지출이에요 (위시의 ⏳ 큰 결심 금액). 아직 안 샀다면 <b>24시간만 참아 보고</b> 그래도 사고 싶으면 사요. 대부분은 하루 지나면 마음이 바뀌어요.</p>' +
      angelSay(amt) + '<button class="px-primary" data-px="coolstart" data-a="' + amt + '" data-n="' + esc(item || PXQ.cat || "물건") + '">⏳ 24시간 참아 보기</button>' +
      '<button class="px-ghost" data-px="coolfridge" data-a="' + amt + '" data-n="' + esc(item || PXQ.cat || "물건") + '">🧊 위시 냉장고에 넣기, 더 오래 숙성</button>' +
      '<button class="px-ghost" data-px="coolbought">이미 샀어요. 지금 기록</button>');
  }
  function coolStart(amt, name, night) {
    var L = coolList(), c = { id: "c" + Date.now().toString(36), n: name, a: amt, t: Date.now(), cat: PXQ.cat }; if (night) c.due = coolMorning(); L.push(c); lsSet("pp-cool", L);
    if (night) { var el0 = document.getElementById("pxAmt"); if (el0) el0.value = ""; ["pxBuyP", "pxBuyN", "pxBuyU"].forEach(function (i) { var x = document.getElementById(i); if (x) x.value = ""; }); if (typeof buyCalc === "function") try { buyCalc(); } catch (e) {} closeSheet(); renderApp(); toast("🌙 잘 자요! 내일 아침 9시에 다시 물어볼게요"); return; }
    var el = document.getElementById("pxAmt"); if (el) el.value = ""; var onW = st.tab !== "home";
    ["pxBuyP", "pxBuyN", "pxBuyU"].forEach(function (i) { var x = document.getElementById(i); if (x) x.value = ""; }); if (typeof buyCalc === "function") try { buyCalc(); } catch (e) {}
    closeSheet(); renderApp(); toast("⏳ 타이머 시작! 내일 이 시간에 다시 물어볼게요" + (onW && st.tab !== "wish" ? ". 홈의 '참는 중'에서 볼 수 있어요" : ""));
  }
  function coolHTML() {
    var L = coolList(); if (!L.length) return "";
    var saved = +(LS.get("pp-cool-saved") || 0);
    return '<div class="card px-cool"><div class="px-h"><b>⏳ 참는 중 ' + L.length + "개</b>" + (saved ? "<small>지금까지 참아서 안 쓴 돈 " + wonS(saved) + "원</small>" : "") + "</div>" + L.map(function (c) {
      var left = (c.due || c.t + COOL_H * 3600000) - Date.now(), h = Math.floor(left / 3600000), m = Math.floor(left % 3600000 / 60000);
      return '<div class="px-cr"><div><b>' + esc(c.n) + "</b> " + won(c.a) + "<small>" + (left > 0 ? (c.due ? "🌙 아침 9시까지 " : "⏱️ ") + h + "시간 " + m + "분 남음" : c.due ? "☀️ 아침이 밝았어요. 그래도 사고 싶어요?" : "✅ 24시간 지났어요. 아직도 사고 싶어요?") + "</small></div>" +
        (left > 0 ? '<div class="px-cbtn"><button class="px-mini" data-px="coolno" data-id="' + c.id + '">안 살래요</button><button class="px-mini" data-px="coolwish" data-id="' + c.id + '">🧊 냉장고로</button></div>' : '<div class="px-cbtn"><button class="px-mini good" data-px="coolno" data-id="' + c.id + '">안 살래요 🎉</button><button class="px-mini" data-px="coolwish" data-id="' + c.id + '">위시로</button><button class="px-mini" data-px="coolbuy" data-id="' + c.id + '">샀어요</button></div>') + "</div>";
    }).join("") + "</div>";
  }
  function coolDone(id, how) {
    var L = coolList(), c = L.filter(function (x) { return x.id === id; })[0]; if (!c) return;
    lsSet("pp-cool", L.filter(function (x) { return x.id !== id; }));
    if (how === "no") { LS.set("pp-cool-saved", String(+(LS.get("pp-cool-saved") || 0) + c.a)); toast("🎉 " + won(c.a) + " 지켰어요! 참은 돈은 워터탱크로 옮겨도 좋아요"); if (typeof wishBurst === "function") wishBurst(["💪", "🐷", "✨"]); }
    if (how === "wish") { WISH.push({ id: Date.now(), name: c.n, price: c.a, purpose: "", reasons: [], date: TODAY, status: "wait", img: "" }); saveWish(); toast("🧊 위시 냉장고에 넣었어요. 값에 맞는 기간만큼 숙성시켜요"); }
    if (how === "buy" && appMode()) { bookAdd(TODAY, c.cat || "기타", c.n, c.a, ""); toast("✍️ " + won(c.a) + " 장부에 적었어요"); }
    else if (how === "buy") { var Q = quickLoad(); Q.push({ id: "q" + Date.now().toString(36), k: TODAY, cat: c.cat || "기타", item: c.n, amt: c.a, card: "", t: Date.now() }); quickSave(Q); rebuildNote(); toast("✍️ " + won(c.a) + " 기록했어요"); }
    renderApp();
  }

  // ───────── 7. 무지출 잔디 (1년) ─────────
  function heatHTML() {
    var by = typeof counted === "function" ? sumVarByDay(counted(ENTRIES, SET.exclude)) : sumVarByDay(nowE()), start = startKey(ENTRIES); if (!start) return "";
    var end = TODAY, first = mondayOf(addDays(TODAY, -364)), cols = [], zero = 0, k = first, mons = [];
    while (k <= end) {
      var col = []; for (var d = 0; d < 7; d++) {
        var kk = addDays(k, d), stt = kk > end ? "future" : dayState(kk, start, TODAY, by), a = by[kk] || 0, lv = stt === "spend" ? (a < GOOD_DAY ? "g" : a < 10000 ? 1 : a < 30000 ? 2 : 3) : 0;
        if (stt === "zero") zero++;
        col.push('<i class="' + (stt === "zero" ? "z" : stt === "spend" ? "s" + lv : "n") + '" data-tip="' + keyParts(kk).m + "/" + keyParts(kk).d + ", " + (stt === "zero" ? "무지출 ✓" : stt === "spend" ? won(a) + (a < GOOD_DAY ? ", 잘한 날 👍" : "") : "기록 전") + '"></i>');
      }
      var pm = keyParts(k); mons.push(pm.d <= 7 ? pm.m + "월" : "");
      cols.push("<div>" + col.join("") + "</div>"); k = addDays(k, 7);
    }
    return '<div class="card px-heat"><div class="px-h"><b>🌱 1년 무지출 잔디</b><small>최근 1년 무지출 <b>' + zero + "일</b></small></div>" +
      '<div class="px-hw"><div class="px-hg">' + cols.join("") + '</div></div><div class="px-hl"><i class="z"></i>무지출 <i class="sg"></i>2천 원 이하 <span>적게</span><i class="s1"></i><i class="s2"></i><i class="s3"></i>많이 씀</div></div>';
  }

  // ───────── 8. 위시 저축 목표 ─────────
  function wishGoalHTML() {
    var act = WISH.filter(function (w) { return !wishState(w).done && w.price > 0; }).sort(function (a, b) { return a.price - b.price; }); if (!act.length) return "";
    var L = ledgerLoad().entries.filter(function (e) { return e.type === "deposit"; }), tot = ledgerTotal(), m30 = Date.now() - 30 * 86400000;
    var rate = L.filter(function (e) { return e.ts >= m30; }).reduce(function (a, e) { return a + e.amt; }, 0) / 30, pool = tot;
    return '<div class="card px-wg"><div class="px-h"><b>🎯 워터탱크로 위시 모으기</b><small>모은 돈 ' + wonS(tot) + "원" + (rate >= 100 ? ", 최근 30일 하루 " + wonS(rate) + "원씩" : "") + "</small></div>" + act.slice(0, 6).map(function (w) {
      var have = Math.min(w.price, pool); pool -= have; var p = have / w.price, need = w.price - have, days = rate > 0 ? Math.ceil(need / rate) : 0;
      return '<div class="px-cbr' + (p >= 1 ? " done" : "") + '"><div><span>' + esc(w.name) + "</span><b>" + (p >= 1 ? "✅ 모았어요!" : Math.round(p * 100) + "%, " + (days ? "약 " + days + "일 뒤" : "저축을 시작해요")) + '</b></div><i><s style="width:' + Math.round(p * 100) + '%"></s></i></div>';
    }).join("") + '<div class="px-hint">싼 물건부터 차례로 채워요. 🛟 워터탱크(홈)에 기록한 돈 기준</div></div>';
  }

  // ───────── 9. 주간 회고 ─────────
  function weekStats(mon) {
    var sun = addDays(mon, 6), end = sun > TODAY ? TODAY : sun, list = nowE().filter(function (e) { return e.key >= mon && e.key <= end; });
    var by = sumVarByDay(list), start = startKey(ENTRIES), zero = 0, tot = 0;
    for (var k = mon; k <= end; k = addDays(k, 1)) { if (dayState(k, start, TODAY, by) === "zero") zero++; tot += by[k] || 0; }
    var g = catSum(list), top = Object.keys(g).sort(function (a, b) { return g[b] - g[a]; }).slice(0, 3).map(function (c) { return [c, g[c]]; });
    return { mon: mon, end: end, tot: tot, zero: zero, top: top, n: list.length };
  }
  /* v589: 줄여 보자는 말은 자주 산 것에만. 식사, 장보기, 교통, 병원, 가족, 선물, 경조사, 한두 번 산 큰 물건은 빼요 */
  var CUT_SKIP = /^(선물|경조사|부모님|가족|축의금|조의금|의료|병원|약국|건강|고정비|구독|통신|이체|회사|식사|장보기|마트|교통|이동|따릉이|육아|교육)$/;
  function cutPick(names, from, to) {
    var L = (ENTRIES || []).filter(function (e) { return !e.synth && e.key >= from && e.key <= to && e.amount > 0; });
    for (var i = 0; i < names.length; i++) {
      var c = names[i]; if (CUT_SKIP.test(c)) continue;
      var E = L.filter(function (e) { return e.cat === c; }), t = E.reduce(function (a, e) { return a + e.amount; }, 0), mx = E.reduce(function (a, e) { return Math.max(a, e.amount); }, 0);
      if (E.length >= (addDays(from, 10) > to ? 2 : 3) && mx < t * 0.6) return c;
    }
    return "";
  }
  window.ppCutPick = cutPick;
  function retroWeek() { var d = dow(TODAY), h = new Date().getHours(); return d === 0 && h >= 18 ? mondayOf(TODAY) : addDays(mondayOf(TODAY), -7); }
  function retroBody(mon) {
    var W = weekStats(mon), P = weekStats(addDays(mon, -7)), diff = W.tot - P.tot, a = keyParts(W.mon), b = keyParts(W.end);
    return '<div class="px-retro"><small>' + a.m + "월 " + a.d + "일" + " ~ " + b.m + "월 " + b.d + "일" + '</small><div class="px-rbig">' + won(W.tot) + '</div><div class="px-rsub">' + (P.tot ? "지난주보다 <b class=\"" + (diff > 0 ? "up" : "down") + "\">" + wonS(Math.abs(diff)) + "원 " + (diff > 0 ? "더" : "덜") + "</b> 썼어요" : "생활비 합계") + ", 🌱 무지출 <b>" + W.zero + "일</b></div>" +
      (W.top.length ? '<div class="px-rtop">' + W.top.map(function (t, i) { return "<div><span>" + ["🥇", "🥈", "🥉"][i] + " " + icon(t[0]) + " " + esc(t[0]) + "</span><b>" + wonS(t[1]) + "원</b></div>"; }).join("") + "</div>" : "") +
      '<div class="px-rq">' + (W.zero >= 4 ? "🏆 무지출 " + W.zero + "일! 이번 주는 진짜 잘했어요" : diff < 0 ? "👏 지난주보다 아꼈어요. 이 흐름 그대로!" : W.n < 3 ? "📝 기록이 적어요. 다음 주엔 꼼꼼히!" : (function () { var c = cutPick(W.top.map(function (t) { return t[0]; }), W.mon, W.end); return c ? "💡 다음 주엔 " + c + " 한 번만 줄여 봐요" : "🙂 자주 반복된 지출은 안 보여요. 다음 주도 적어 두기만 이어 가요"; })()) + "</div></div>";
  }
  function retroText(mon) {
    var W = weekStats(mon), a = keyParts(W.mon), b = keyParts(W.end);
    return "🧠 Pinch Pennies 주간 회고 (" + a.m + "월 " + a.d + "일" + "~" + b.m + "월 " + b.d + "일" + ")\n생활비 " + won(W.tot) + ", 무지출 " + W.zero + "일" + (W.top.length ? "\nTOP " + W.top.map(function (t) { return t[0] + " " + wonS(t[1]) + "원"; }).join(", ") : "");
  }
  function retroHTML() {
    var d = dow(TODAY), h = new Date().getHours(); if (!((d === 0 && h >= 18) || d === 1)) return "";
    var mon = retroWeek(); if (LS.get("pp-retro-seen") === mon) return "";
    return '<div class="card px-rc"><div class="px-h"><b>🧠 지난 한 주 돈 회고</b><button class="px-link" data-px="retrox" data-v="' + mon + '">닫기</button></div>' + retroBody(mon) + svBtnHTML(mon) + '<button class="px-ghost sm" data-px="retroshare" data-v="' + mon + '">📤 회고 카드 공유</button></div>';
  }
  function retroSheet() { var mon = retroWeek(); sheet('<div class="title" style="font-size:20px">🧠 주간 돈 회고</div>' + retroBody(mon) + svBtnHTML(mon) + '<button class="px-primary" data-px="retroshare" data-v="' + mon + '">📤 공유하기</button>' + closeBtn()); }
  function share(txt) { try { if (navigator.share) { navigator.share({ text: txt }).catch(function () {}); return; } } catch (e) {} try { navigator.clipboard.writeText(txt).then(function () { toast("📋 복사했어요"); }); } catch (e) { prompt("복사해 가요", txt); } }

  // ───────── 10. 월간 배지, 11. 환산기, 12. 요일 패턴 (분석 탭) ─────────
  function monthList(y, m) { return nowE().filter(function (e) { return e.y === y && e.m === m; }); }
  function badgesHTML(s) {
    var pd = new Date(s.y, s.m - 2, 1), A = catSum(monthList(s.y, s.m)), B = catSum(monthList(pd.getFullYear(), pd.getMonth() + 1)), out = [];
    var frac = s.isCurrent ? Math.max(0.1, s.elapsed / s.days) : 1;
    if (!s.isCurrent || s.elapsed >= 15) Object.keys(B).forEach(function (c) { if (B[c] < 10000 || (s.isCurrent && !A[c])) return; var now = (A[c] || 0) / frac, r = (now - B[c]) / B[c]; if (r <= -0.3) out.push([icon(c), c + " " + Math.round(r * 100) + "%", "지난달보다 확 줄였어요"]); });
    var isPast = !s.isCurrent && !s.isFuture, nsBy = sumVarByDay(monthList(s.y, s.m)), nsSt = startKey(ENTRIES), noSpend = 0;
    for (var nd = 1; nd <= s.days; nd++) { var nk = dkey(s.y, s.m, nd); if (nk > TODAY) break; if (dayState(nk, nsSt, TODAY, nsBy) === "zero") noSpend++; }
    s = Object.assign({}, s, { noSpend: noSpend, isPast: isPast });
    if (s.noSpend >= 10) out.push(["🌱", "무지출 " + s.noSpend + "일", "열흘 넘게 지갑을 닫았어요"]);
    if (s.budget && (s.isPast ? s.left >= 0 : s.left >= 0 && s.elapsed >= 20)) out.push(["🎯", "예산 지킴", s.isPast ? "끝까지 예산 안에서!" : "아직 예산 안이에요"]);
    var deliv = /배달|요기요|쿠팡이츠|배민/;
    var weeksNoDel = 0; for (var d = 1; d + 6 <= s.days; d += 7) { var k0 = dkey(s.y, s.m, d), k1 = dkey(s.y, s.m, d + 6); if (k1 > TODAY) break; if (!nowE().some(function (e) { return e.key >= k0 && e.key <= k1 && (deliv.test(e.cat) || deliv.test(e.item || "")); })) weeksNoDel++; }
    if (weeksNoDel && Object.keys(B).some(function (c) { return deliv.test(c); })) out.push(["🛵", "배달 0회 주간 ×" + weeksNoDel, "배달 없이 버틴 주"]);
    if (s.prevVar && s.variable < s.prevVar * 0.9 && s.isPast) out.push(["📉", "생활비 −" + Math.round((1 - s.variable / s.prevVar) * 100) + "%", "지난달보다 덜 썼어요"]);
    if (!out.length) return '<div class="card"><div class="title">🏅 ' + s.m + '월 소비 배지</div><div class="px-sub">아직 받은 배지가 없어요. 보름이 지나면 카테고리별로 비교해요. 하나를 지난달보다 30% 줄이면 첫 배지!</div></div>';
    return '<div class="card"><div class="title">🏅 ' + s.m + '월 소비 배지 <small>' + out.length + '개</small></div><div class="px-bg">' + out.map(function (b) { return '<div><i>' + b[0] + "</i><b>" + esc(b[1]) + "</b><small>" + esc(b[2]) + "</small></div>"; }).join("") + "</div></div>";
  }
  function convHTML(s) {
    if (!projOk(s)) return "";
    var A = catSum(monthList(s.y, s.m).filter(function (e) { return !(xVar(e) >= 100000) && !CUT_NEED.test(e.cat || "") && !/^(선물|부모님|가족|건강)/.test(e.cat || "") && !/출근|퇴근|통근|선물|축의|조의|집들이/.test(e.item || ""); })), ks = Object.keys(A).sort(function (a, b) { return A[b] - A[a]; }).slice(0, 3); if (!ks.length) return "";
    var frac = s.isCurrent ? Math.max(0.1, s.elapsed / s.days) : 1, wl = WISH.filter(function (w) { return !wishState(w).done && w.price > 0; }).sort(function (a, b) { return a.price - b.price; });
    return '<div class="card"><div class="title">🔍 이거 아꼈으면 <small>' + (s.isCurrent ? "이번 달" : s.m + "월") + ' 속도 그대로 1년이면</small></div>' + ks.map(function (c) {
      var mo = A[c] / frac, yr = Math.round(mo * 12), half = Math.round(yr / 2), eq = favList()[Math.floor(yr / 1000) % favList().length];
      var tag = wl.length ? (function () { var w = wl.filter(function (x) { return x.price <= half; }).pop() || wl[0]; return "반만 줄여도 <b>" + esc(w.name) + "</b> " + (half / w.price >= 2 ? Math.floor(half / w.price) : (half / w.price).toFixed(1)) + "개"; })() : hasFavs() ? "반만 줄여도 " + eq[0] + " " + eq[1] + " " + num(Math.floor(half / eq[2])) + eq[3] : "반만 줄여도 1년 <b>" + wonS(half) + "원</b>";
      return '<div class="px-row"><span>' + icon(c) + " " + esc(c) + "<small>월 " + wonS(mo) + "원 → 1년 " + wonS(yr) + "원</small></span><em>" + tag + "</em></div>";
    }).join("") + "</div>";
  }
  function riskDow() {
    var from = addDays(TODAY, -90), w = [0, 0, 0, 0, 0, 0, 0], tot = 0;
    nowE().forEach(function (e) { if (e.key < from || SAV_CAT.test(e.cat)) return; var v = vAmt(e); if (v > 0) { w[dow(e.key)] += v; tot += v; } });
    if (tot < 50000) return null;
    var mx = 0; for (var i = 1; i < 7; i++) if (w[i] > w[mx]) mx = i;
    var sh = w[mx] / tot; return sh >= 0.25 ? { d: mx, sh: sh, w: w, tot: tot } : null;
  }
  function riskHTML() {
    var R = riskDow(); if (!R) return "";
    return '<div class="card px-risk"><div class="title">⚠️ 위험 요일 <small>최근 90일</small></div><div class="px-sub"><b>' + DOW[R.d] + '요일</b>에 생활비의 <b>' + Math.round(R.sh * 100) + '%</b>를 썼어요 (고르게 쓰면 14%).<br>' + DOW[R.d] + '요일엔 텅장 악마가 더 자주 나타나서 미리 경고해요 👹</div>' +
      '<div class="px-dw">' + [1, 2, 3, 4, 5, 6, 0].map(function (i) { var v = R.w[i]; return '<div class="' + (i === R.d ? "hot" : "") + '"><i style="height:' + Math.round(v / Math.max.apply(null, R.w) * 100) + '%"></i><span>' + DOW[i] + "</span></div>"; }).join("") + "</div></div>";
  }

  // ───────── 13. 백업, 복원 ─────────
  // 📝 백업은 폰의 메모 앱에: 아이폰은 ‘메모’, 갤럭시는 ‘Samsung Notes’로 공유해요 (파일 대신 글 한 덩어리)
  var BK_OPEN = "[PP-BACKUP-v2]", BK_CLOSE = "[/PP-BACKUP]", BK_TXT = null;
  var IS_IOS = /iPhone|iPad|iPod/i.test(navigator.userAgent || "") || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  var IS_ANDR = /Android/i.test(navigator.userAgent || "");
  function memoApp() { return IS_IOS ? "아이폰 ‘메모’" : IS_ANDR ? "갤럭시 ‘Samsung Notes’" : "메모 앱"; }
  function b64(u8) { var s2 = ""; for (var i = 0; i < u8.length; i += 32768) s2 += String.fromCharCode.apply(null, u8.subarray(i, i + 32768)); return btoa(s2); }
  function unb64(t) { var s2 = atob(t), u = new Uint8Array(s2.length); for (var i = 0; i < s2.length; i++) u[i] = s2.charCodeAt(i); return u; }
  function zip(str, mode) {
    var u = typeof str === "string" ? new TextEncoder().encode(str) : str;
    if (typeof CompressionStream === "undefined") return Promise.resolve(null);
    return new Response(new Blob([u]).stream().pipeThrough(new (mode ? DecompressionStream : CompressionStream)("gzip"))).arrayBuffer().then(function (b) { return new Uint8Array(b); });
  }
  function backupData() {
    var data = {}; for (var i = 0; i < localStorage.length; i++) { var k = localStorage.key(i); if (/^pp-/.test(k) && k !== "pp-backup-at" && k !== "pp-backup-nag") data[k] = localStorage.getItem(k); }
    return { app: "pinch-pennies", v: 2, at: new Date().toISOString(), keys: Object.keys(data).length, data: data };
  }
  function backupBuild() {   // 시트를 열 때 미리 만들어 둬요 (공유 버튼은 누르자마자 열려야 해서)
    var o = backupData(), js = JSON.stringify(o), p = keyParts(TODAY);
    var head = "📒 Pinch Pennies 백업, " + p.y + "년 " + p.m + "월 " + p.d + "일 (" + o.keys + "개 항목)\n" +
      "이 메모는 지우지 마세요. 앱에서 💾 → ‘메모에서 복원’을 누르고, 이 메모 전체를 복사해 붙여 넣으면 그대로 돌아와요.\n\n";
    return zip(js).then(function (z) { return z ? "z:" + b64(z) : "j:" + b64(new TextEncoder().encode(js)); }).catch(function () { return "j:" + b64(new TextEncoder().encode(js)); })
      .then(function (body) { return head + BK_OPEN + "\n" + body.replace(/(.{76})/g, "$1\n") + "\n" + BK_CLOSE + "\n"; });
  }
  function backupDone() { LS.set("pp-backup-at", String(Date.now())); LS.set("pp-backup-n", String(ENTRIES.filter(function (e) { return !e.synth; }).length)); LS.set("pp-backup-nag", TODAY); }
  function backupSave() {
    if (!BK_TXT) { toast("백업 글을 만드는 중이에요. 잠시 뒤 다시 눌러 주세요"); return; }
    var txt = BK_TXT;
    if (navigator.share) {
      navigator.share({ title: "Pinch Pennies 백업 " + TODAY, text: txt }).then(function () { backupDone(); closeSheet(); toast("📝 " + memoApp() + "에 저장했으면 백업 끝! 메모는 지우지 마세요"); })
        .catch(function (e) { if (e && e.name === "AbortError") toast("백업을 취소했어요"); else backupCopy(txt); });
      return;
    }
    backupCopy(txt);
  }
  function backupCopy(txt) {
    var ok = function () { backupDone(); toast("📋 백업 글을 복사했어요. " + memoApp() + " 앱에서 새 메모에 붙여 넣어 주세요"); };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(txt).then(ok).catch(function () { toast("복사하지 못했어요. 다시 시도해 주세요"); });
    else { var t = document.createElement("textarea"); t.value = txt; document.body.appendChild(t); t.select(); try { document.execCommand("copy"); ok(); } catch (e) { toast("복사하지 못했어요"); } t.remove(); }
  }
  function backupApply(o) {
    if (!o || o.app !== "pinch-pennies" || !o.data) { toast("Pinch Pennies 백업이 아니에요"); return; }
    var n = Object.keys(o.data).filter(function (k) { return /^pp-/.test(k); }).length;
    if (!n) { toast("이 백업에는 데이터가 없어요. 지금 데이터는 그대로예요"); return; }
    if (!confirm((o.at || "").slice(0, 10) + " 백업 (" + n + "개 항목)으로 지금 기기의 데이터를 바꿀까요?\n지금 데이터는 덮어써져요.")) return;
    var old = {}, i, k;
    for (i = localStorage.length - 1; i >= 0; i--) { k = localStorage.key(i); if (/^pp-/.test(k)) { old[k] = localStorage.getItem(k); localStorage.removeItem(k); } }
    try { Object.keys(o.data).forEach(function (k2) { if (/^pp-/.test(k2)) localStorage.setItem(k2, o.data[k2]); }); }
    catch (e) {   // 저장 공간이 모자라면 반쯤 바뀐 채로 두지 않고 원래대로
      for (i = localStorage.length - 1; i >= 0; i--) { k = localStorage.key(i); if (/^pp-/.test(k)) localStorage.removeItem(k); }
      Object.keys(old).forEach(function (k3) { try { localStorage.setItem(k3, old[k3]); } catch (e2) {} });
      toast("저장 공간이 모자라 복원하지 못했어요. 원래 데이터로 돌려놨어요"); return;
    }
    toast("📂 복원했어요. 다시 불러오는 중…"); setTimeout(function () { location.reload(); }, 900);
  }
  function backupFromText(t) {
    t = String(t || ""); var a = t.indexOf(BK_OPEN), b = t.indexOf(BK_CLOSE);
    if (a < 0 || b < a) { if (/^\s*\{/.test(t)) { try { backupApply(JSON.parse(t)); } catch (e) { toast("백업 글을 읽지 못했어요"); } return; } toast("백업 메모가 아니에요. ‘[PP-BACKUP-v2]’부터 끝까지 전부 붙여 넣어 주세요"); return; }
    var body = t.slice(a + BK_OPEN.length, b).replace(/\s+/g, ""), kind = body.slice(0, 2), raw;
    try { raw = unb64(body.slice(2)); } catch (e) { toast("백업 글이 잘렸어요. 메모 전체를 다시 복사해 주세요"); return; }
    var p = kind === "z:" ? zip(raw, 1) : Promise.resolve(raw);
    p.then(function (u) { backupApply(JSON.parse(new TextDecoder().decode(u))); }).catch(function () { toast("백업 글을 읽지 못했어요. 메모 전체를 다시 복사해 주세요"); });
  }
  function backupLoad(file) {   // 예전 .json 백업 파일도 계속 읽어요
    if (!file) return; var r = new FileReader();
    r.onload = function () { var o; try { o = JSON.parse(r.result); } catch (e) { backupFromText(r.result); return; } backupApply(o); };
    r.readAsText(file);
  }
  // 🛟 v511: 이 폰에만 있는 기록이 몇 건인지, 마지막 백업 뒤로 몇 건이 새로 쌓였는지
  function bkStatus(at) {
    var real = ENTRIES.filter(function (e) { return !e.synth; }), n = real.length; if (!n && !at) return "";
    var bd = at ? new Date(at) : null, bk = bd ? bd.getFullYear() + "-" + ("0" + (bd.getMonth() + 1)).slice(-2) + "-" + ("0" + bd.getDate()).slice(-2) : "", ago = bk ? pdDaysX(bk, TODAY) : 0;
    var n0 = +(LS.get("pp-backup-n") || 0), since = bk ? (n0 ? Math.max(0, n - n0) : real.filter(function (e) { return e.key > bk; }).length) : n, warn = !at ? n >= 5 : ago >= 14 && since >= 5;
    return '<div class="px-bkst' + (warn ? " warn" : "") + '">' + (!at ? "⚠️ 아직 백업한 적이 없어요<small>기록 " + num(n) + "건이 이 폰에만 있어요. 폰을 잃어버리면 같이 사라져요</small>" :
      (warn ? "⚠️ " : "✅ ") + "마지막 백업 " + (ago === 0 ? "오늘" : ago + "일 전") + " (" + (bd.getMonth() + 1) + "/" + bd.getDate() + ")<small>" + (since ? "그 뒤로 적은 기록 " + num(since) + "건은 아직 백업 전이에요" : "그 뒤로 새로 적은 기록은 없어요") + "</small>") + "</div>";
  }
  function bkAgo(at) { if (!at) return -1; var d = new Date(+at); return Math.max(0, pdDaysX(d.getFullYear() + "-" + ("0" + (d.getMonth() + 1)).slice(-2) + "-" + ("0" + d.getDate()).slice(-2), TODAY)); }   /* v594: 백업 며칠 전은 어디서나 날짜 기준 */
  window.ppBkAgo = function (at) { return bkAgo(at); };
  function pdDaysX(a, b) { var A = keyParts(a), B = keyParts(b); return Math.round((new Date(B.y, B.m - 1, B.d) - new Date(A.y, A.m - 1, A.d)) / 864e5); }
  try { var bks = document.createElement("style"); bks.textContent = ".px-bkst{background:var(--fill);border-radius:14px;padding:12px 14px;margin:0 0 14px;font-size:14.5px;font-weight:700;color:var(--text)}.px-bkst small{display:block;font-size:12.5px;font-weight:500;color:var(--text2);margin-top:3px;line-height:1.45}.px-bkst.warn{background:rgba(245,158,11,.14)}textarea.px-in{font-family:inherit}"; document.head.appendChild(bks); } catch (e) {}
  function backupSheet() {
    var at = +(LS.get("pp-backup-at") || 0); BK_TXT = null;
    var sh = sheet('<div class="title" style="font-size:20px">💾 백업, 복원</div><p class="px-sub">장부, 설정, 위시, 게임 기록까지 이 폰에만 있는 데이터를 <b>' + memoApp() + '</b>에 글로 저장해요. 폰을 바꿔도 그 메모를 붙여 넣으면 그대로 돌아와요.</p>' + bkStatus(at) +
      '<button class="px-primary" data-px="bksave" id="pxBkSave">📝 ' + memoApp() + '에 백업</button>' +
      '<p class="px-hint" style="margin:6px 2px 14px">공유 창이 뜨면 <b>' + (IS_IOS ? "메모" : IS_ANDR ? "Samsung Notes" : "메모 앱") + "</b>을 골라 저장해요" + (IS_ANDR ? " (안 보이면 ‘더보기’ 안에 있어요)" : "") + "</p>" +
      '<div class="px-fl">메모에서 복원</div><textarea id="pxBkTxt" class="px-in" rows="3" placeholder="백업 메모 전체를 복사해서 여기에 붙여 넣어요" style="width:100%;resize:vertical;font-family:inherit;font-size:14px"></textarea>' +
      '<button class="px-ghost" data-px="bkpaste">📋 붙여 넣은 메모로 복원</button>' +
      '<button class="px-link" data-px="bkload" style="margin-top:6px">예전 백업 파일(.json) 불러오기</button><input type="file" id="pxBkIn" accept="application/json,.json,.txt,text/plain" hidden>' + closeBtn());
    var btn = document.getElementById("pxBkSave"); if (btn) { btn.disabled = true; btn.style.opacity = ".6"; }
    backupBuild().then(function (t) { BK_TXT = t; var b2 = document.getElementById("pxBkSave"); if (b2) { b2.disabled = false; b2.style.opacity = ""; } });
    return sh;
  }

  // ───────── 14. 저녁 기록 알림 ─────────
  function remind() { return ls("pp-remind", { on: 0, h: 21, m: 0 }); }
  function noRecordToday() { return !ENTRIES.some(function (e) { return e.key === TODAY; }); }
  function remindDue() { var R = remind(), n = new Date(); return R.on && (n.getHours() * 60 + n.getMinutes() >= R.h * 60 + R.m) && noRecordToday() && LS.get("pp-remind-x") !== TODAY; }
  function remindHTML() {
    if (!remindDue()) return "";
    return '<div class="card px-rm"><b>🔔 오늘 쓴 돈 있어요?</b><small>아직 오늘 기록이 없어요. 정말 안 썼다면 오늘은 무지출 ✓</small><div class="px-cbtn"><button class="px-mini" data-px="rmquick">✍️ 기록하기</button><button class="px-mini good" data-px="rmzero">🌱 오늘 무지출이에요</button></div></div>';
  }
  function remindNotify() {
    if (!remindDue() || LS.get("pp-remind-n") === TODAY) return;
    if (!("Notification" in window) || Notification.permission !== "granted") return;
    LS.set("pp-remind-n", TODAY);
    var body = "아직 오늘 기록이 없어요. 쓴 돈이 있으면 적고, 없으면 무지출 ✓";
    try { navigator.serviceWorker.ready.then(function (r) { r.showNotification("🔔 오늘 쓴 돈 있어요?", { body: body, icon: "icon-192.png", tag: "pp-remind" }); }); } catch (e) { try { new Notification("🔔 오늘 쓴 돈 있어요?", { body: body }); } catch (e2) {} }
  }
  function remindSheet() {
    var R = remind(), opts = []; for (var h = 18; h <= 23; h++) [0, 30].forEach(function (m) { opts.push([h, m]); });
    sheet('<div class="title" style="font-size:20px">🔔 저녁 기록 알림</div><p class="px-sub">정한 시간이 지나도 오늘 기록이 없으면 앱을 열 때 알려줘요. 앱을 안 열어도 매일 울리게 하려면 <b>캘린더 알림</b>을 추가해요 (아이폰 캘린더가 대신 울려 줘요).</p>' +
      '<label class="px-tg"><span>알림 켜기</span><input type="checkbox" id="pxRmOn"' + (R.on ? " checked" : "") + "></label>" +
      '<label class="px-tg"><span>시간</span><select id="pxRmT">' + opts.map(function (o) { return '<option value="' + o[0] + ":" + o[1] + '"' + (o[0] === R.h && o[1] === R.m ? " selected" : "") + ">" + (o[0] > 12 ? "오후 " + (o[0] - 12) : "오후 12") + ":" + pad2(o[1]) + "</option>"; }).join("") + "</select></label>" +
      '<button class="px-primary" data-px="rmsave">저장</button><button class="px-ghost" data-px="rmics">📅 캘린더에 매일 알림 추가 (.ics)</button>' + ("Notification" in window ? '<button class="px-ghost" data-px="rmperm">🔔 앱 알림 허용하기</button>' : "") + closeBtn());
  }
  function remindSave() {
    var on = (document.getElementById("pxRmOn") || {}).checked, t = ((document.getElementById("pxRmT") || {}).value || "21:0").split(":");
    lsSet("pp-remind", { on: on ? 1 : 0, h: +t[0], m: +t[1] }); closeSheet(); renderApp(); toast(on ? "🔔 매일 " + t[0] + ":" + pad2(+t[1]) + " 이후 기록이 없으면 알려줘요" : "🔕 알림을 껐어요");
  }
  function remindIcs() {
    var R = remind(), p = keyParts(TODAY), dt = p.y + pad2(p.m) + pad2(p.d) + "T" + pad2(R.h) + pad2(R.m) + "00", url = location.origin + location.pathname + "?quick=1";
    var ics = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//PinchPennies//KO", "BEGIN:VEVENT", "UID:pp-remind-" + Date.now() + "@pinchpennies", "DTSTAMP:" + dt, "DTSTART:" + dt, "DURATION:PT5M", "RRULE:FREQ=DAILY", "SUMMARY:🐷 오늘 쓴 돈 기록하기", "DESCRIPTION:Pinch Pennies에 오늘 지출을 적어요. 안 썼으면 무지출 ✓\\n" + url, "URL:" + url,
      "BEGIN:VALARM", "TRIGGER:PT0M", "ACTION:DISPLAY", "DESCRIPTION:오늘 쓴 돈 기록하기", "END:VALARM", "END:VEVENT", "END:VCALENDAR"].join("\r\n");
    var blob = new Blob([ics], { type: "text/calendar" }), a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = "pinch-pennies-reminder.ics"; document.body.appendChild(a); a.click(); setTimeout(function () { a.remove(); }, 1500);
    toast("📅 열린 파일에서 '캘린더에 추가'를 눌러요");
  }

  // ───────── 15. 홈 편집 ─────────
  var SEC = { dup: "🧹 중복 기록 확인", week: "🗓️ 이번 주", recur: "🔁 매달 나가는 지출", work: "⏱️ 일한 시간으로 보기", quote: "🏅 기록 명언", ntfybox: "📩 카드 문자 (ntfy)", remind: "🔔 기록 알림", payday: "💸 월급날 의식", budget: "💰 예산과 쓴 돈", quick: "⚡ 빠른 기록", plan: "🗓️ 계획 소비", efund: "🛟 비상금 워터탱크", ystax: "🚦 연말정산 신호등", fxr: "🔍 고정비 심사", forecast: "📉 월말 예상", retro: "🧠 주간 회고", catbud: "🚦 카테고리 예산", cool: "⏳ 참는 중", wrap: "🏆 월말 결산", upcoming: "🔁 예정 지출", fixed: "📌 고정비", unk: "🏷️ 분류 확인", today: "📅 오늘과 최근 7일", cards: "💳 결제수단", cdchip: "🃏 카드 미션", recent: "🧾 최근 내역", habit: "🌱 좋은 습관" };
  var DEF = ["dup", "ntfybox", "remind", "payday", "budget", "week", "quick", "plan", "quote", "recur", "efund", "ystax", "forecast", "retro", "catbud", "cool", "wrap", "ledger", "upcoming", "fixed", "unk", "today", "cards", "cdchip", "recent", "habit"];
  function homePref() { var P = ls("pp-home", null) || {}; var o = (P.order || []).filter(function (k) { return SEC[k] && DEF.indexOf(k) >= 0; }); DEF.forEach(function (k, i) { if (o.indexOf(k) < 0) { var prev = DEF.slice(0, i).reverse().filter(function (x) { return o.indexOf(x) >= 0; })[0]; o.splice(prev ? o.indexOf(prev) + 1 : 0, 0, k); } }); var W = {}; o.forEach(function (k) { W[k] = (P.where || {})[k] || ((P.hide || {})[k] ? "hide" : HOME_CORE.indexOf(k) >= 0 ? "main" : "more"); }); if (!P.m317) { var qi = o.indexOf("plan"); if (qi >= 0) { o.splice(qi, 1); o.splice(o.indexOf(P.order ? "quick" : "recent") + 1, 0, "plan"); } if (P.where) { delete P.where.plan; delete P.where.efund; } }
    if (!P.m363) { var bi = o.indexOf("budget"); if (bi > 0) { o.splice(bi, 1); o.unshift("budget"); } }   // 🧹 v363: 남은 돈 카드를 맨 위로 (한 번만)
    var W2 = {}; o.forEach(function (k) { W2[k] = (P.where || {})[k] || ((P.hide || {})[k] ? "hide" : HOME_CORE.indexOf(k) >= 0 ? "main" : "more"); }); return { order: o, where: W2, hide: P.hide || {}, m317: 1, m363: 1 }; }
  var HOME_CORE = ["dup", "week", "recur", "quote", "budget", "quick", "plan", "efund", "today", "recent", "remind", "ntfybox"], HOME_MORE = false;
  // ───────── 🧹 v353 기능 대청소: 쉬는 카드 제안 + 설정 5묶음 ─────────
  // 홈 카드마다 마지막으로 누른 날을 기억해요. 30일 동안 안 누른 카드는 "더 보기로 옮길까요?"만 물어요 (지우지 않아요)
  // pp-hk {since: 기록 시작일, use: {카드: 마지막으로 누른 날}, keep: {카드: 1 = 그대로 두기로 함}}
  var HK_ESS = ["budget", "today", "recent", "quick", "dup", "efund", "payday", "ntfybox", "remind"], HK_IDLE = [];
  function hkLoad() { var o = ls("pp-hk", null); if (!o || typeof o !== "object") o = {}; o.use = o.use || {}; o.keep = o.keep || {}; return o; }
  function hkDays(a, b) { var A = String(a).split("-"), B = String(b).split("-"); return Math.round((new Date(+B[0], +B[1] - 1, +B[2]) - new Date(+A[0], +A[1] - 1, +A[2])) / 864e5) || 0; }
  function hkTag(html, k) { return String(html).replace(/^(\s*<[a-zA-Z][\w-]*)/, "$1 data-hk=\"" + k + "\""); }
  function hkIdle(keys) {
    if (BOOT.demo) return [];
    var o = hkLoad();
    if (!o.since) { o.since = TODAY; lsSet("pp-hk", o); return []; }
    if (hkDays(o.since, TODAY) < 30) return [];
    return keys.filter(function (k) { return HK_ESS.indexOf(k) < 0 && !o.keep[k] && hkDays(o.use[k] || o.since, TODAY) >= 30; });
  }
  function hkRestHTML(keys) {
    HK_IDLE = hkIdle(keys); if (!HK_IDLE.length) return "";
    return '<div class="card px-rest"><b>🧹 한 달 동안 안 누른 카드 ' + HK_IDLE.length + "개</b><p>" + HK_IDLE.map(function (k) { return esc(SEC[k] || k); }).join(", ") + "</p>" +
      "<small>더 보기로 옮겨 두면 홈이 가벼워져요. 지우지 않아요. 🧩 홈 화면 편집에서 언제든 되돌려요</small>" +
      '<div class="px-xbtns"><button class="pri" data-px="hkmove">📂 더 보기로 옮기기</button><button data-px="hkkeep">그대로 둘게요</button></div></div>';
  }
  function hkMove() { var P = homePref(), n = 0; HK_IDLE.forEach(function (k) { if (P.where[k] === "main") { P.where[k] = "more"; n++; } }); lsSet("pp-home", P); HK_IDLE = []; renderApp(); toast("🧹 카드 " + n + "개를 더 보기로 옮겼어요. 🧩 홈 화면 편집에서 되돌릴 수 있어요"); }
  function hkKeep() { var o = hkLoad(); HK_IDLE.forEach(function (k) { o.keep[k] = 1; }); lsSet("pp-hk", o); HK_IDLE = []; renderApp(); toast("👌 그대로 둘게요. 이 카드들은 다시 묻지 않아요"); }
  document.addEventListener("click", function (e) {
    var c = e.target && e.target.closest && e.target.closest("[data-hk]"); if (!c || BOOT.demo) return;
    var k = c.getAttribute("data-hk"), o = hkLoad(); if (o.use[k] === TODAY) return;
    o.use[k] = TODAY; if (!o.since) o.since = TODAY; lsSet("pp-hk", o);
  }, true);

  // ⚙︎ 설정 아래쪽 줄들을 5묶음으로 접어요. 연 묶음은 기억해요 (pp-sg-open)
  var SG = [
    ["rec", "📝 기록", ["sh:help", "sh:clip", "px:scset", "px:trip", "px:favs", "sh:unhide"]],
    ["money", "💰 예산과 분석", ["px:cbedit", "px:annual", "px:iou", "sh:profile"]],
    ["ntf", "🔔 알림과 꼬집이", ["px:remind", "px:ntfy", "px:naglv", "px:quiet", "px:off"]],
    ["look", "🎨 화면 꾸미기", ["px:theme", "skin", "px:bigtxt", "px:simple", "px:priv", "px:home"]],
    ["data", "💾 데이터와 도움말", ["px:backup", "px:export", "px:csv", "px:guide", "px:newf"]]
  ];
  function sgKey(el) { if (el.classList && el.classList.contains("px-skn")) return "skin"; var x = el.getAttribute("data-px"); if (x) return "px:" + x; x = el.getAttribute("data-sh"); return x ? "sh:" + x : ""; }
  window.ppxSetGroups = function () {
    var sh = document.getElementById("sheet"), clr = sh && sh.querySelector('.list > [data-sh="clear"]'); if (!clr) return;
    var list = clr.parentNode; if (list.classList.contains("px-sgl")) return;
    var open = ls("pp-sg-open", {}) || {}, B = {};
    SG.forEach(function (g) { B[g[0]] = []; });
    [].slice.call(list.children).forEach(function (el) {
      if (el === clr) return;
      var k = sgKey(el), gi = -1; SG.forEach(function (g, i) { if (g[2].indexOf(k) >= 0) gi = i; });
      B[gi >= 0 ? SG[gi][0] : "rec"].push(el);   // 모르는 줄은 기록 묶음으로 (빠뜨리지 않게)
    });
    var frag = document.createDocumentFragment();
    SG.forEach(function (g) {
      var els = B[g[0]]; if (!els.length) return;
      var d = document.createElement("details"); d.className = "px-sg"; d.setAttribute("data-sgk", g[0]); if (open[g[0]]) d.open = true;
      var s = document.createElement("summary"); s.innerHTML = "<span>" + g[1] + "</span><small>" + els.length + "개</small>"; d.appendChild(s);
      var box = document.createElement("div"); box.className = "list"; els.forEach(function (el) { box.appendChild(el); }); d.appendChild(box);
      d.addEventListener("toggle", function () { var o = ls("pp-sg-open", {}) || {}; if (d.open) o[g[0]] = 1; else delete o[g[0]]; lsSet("pp-sg-open", o); });
      frag.appendChild(d);
    });
    list.insertBefore(frag, clr); list.classList.add("px-sgl");
    var lab = list.parentNode && list.parentNode.querySelector(":scope > label"); if (lab && lab.textContent === "데이터") lab.textContent = "더 많은 설정";
  };
  try {
    var c363 = document.createElement("style"); c363.id = "px-v363";
    c363.textContent = ".px-link,.trbtn,.px-ghx,.foldhd,.pill,.px-mini,[data-px=qday],#app details>summary,.px-won[data-px],.linkbtn,.px-fr>button{position:relative}" +
      ".px-won[data-px]::before,.linkbtn::before,.px-fr>button::before{content:\"\";position:absolute;inset:-10px -6px}" +
      ".px-link::before,.trbtn::before,.px-ghx::before,.foldhd::before,.pill::before,.px-mini::before,.px-svedit::before,[data-px=qday]::before,#app details>summary::before{content:\"\";position:absolute;inset:-10px -2px}" +
      "select.fxday{min-height:36px}.bmmore{display:block;width:100%;margin:8px 0 2px;padding:12px;border:0;border-radius:12px;background:var(--fill);color:var(--text2);font:inherit;font-size:14px;font-weight:700}" +
      ".px-refold{display:block;margin:12px auto 0;padding:10px 18px;border:0;border-radius:999px;background:var(--fill);color:var(--text2);font:inherit;font-size:13px;font-weight:700}";
    document.head.appendChild(c363);
    var sgcss = document.createElement("style"); sgcss.id = "px-v353";
    sgcss.textContent = ".px-sg{border-radius:16px;background:var(--fill);margin:0 0 10px;padding:0 16px}" +
      ".px-sg>summary{list-style:none;display:flex;align-items:center;gap:8px;padding:15px 0;font-size:16px;font-weight:700;color:var(--text-strong,var(--text));cursor:pointer;-webkit-tap-highlight-color:transparent}" +
      ".px-sg>summary::-webkit-details-marker{display:none}" +
      ".px-sg>summary small{margin-left:auto;font-size:13px;font-weight:600;color:var(--text3)}" +
      ".px-sg>summary::after{content:\"\";width:7px;height:7px;border-right:2px solid var(--text3);border-bottom:2px solid var(--text3);transform:rotate(45deg);margin:-4px 2px 0 6px;transition:transform .2s}" +
      ".px-sg[open]>summary::after{transform:rotate(-135deg);margin-top:4px}" +
      ".px-sg>.list{padding-bottom:6px}.px-sg .rowbtn{font-size:15px;padding:13px 0}.px-sg .px-skn{padding:6px 0 10px}" +
      ".list.px-sgl>.rowbtn.danger{margin-top:8px}" +
      ".px-rest p{margin:6px 0 4px;font-size:14px;font-weight:600;color:var(--text)}.px-rest small{display:block;font-size:13px;color:var(--text3);line-height:1.5}";
    document.head.appendChild(sgcss);
  } catch (e) {}
  var WHERE_TXT = { main: "🏠 홈", more: "📂 더 보기", hide: "🙈 숨김" };
  function homeSheet() {
    var P = homePref();
    sheet('<div class="title" style="font-size:20px">🧩 홈 화면 편집</div><p class="px-sub">순서를 바꾸고, 오른쪽 버튼으로 <b>홈</b>, <b>더 보기</b>, <b>숨김</b> 중에 골라요</p><div class="px-hs">' + P.order.map(function (k, i) {
      return '<div class="' + (P.where[k] === "hide" ? "off" : P.where[k] === "more" ? "more" : "") + '"><span>' + SEC[k] + '</span><button data-px="hup" data-v="' + k + '"' + (i ? "" : " disabled") + ' aria-label="위로">▲</button><button data-px="hdn" data-v="' + k + '"' + (i < P.order.length - 1 ? "" : " disabled") + ' aria-label="아래로">▼</button><button data-px="hhide" data-v="' + k + '">' + WHERE_TXT[P.where[k]] + "</button></div>";
    }).join("") + '</div><button class="px-ghost" data-px="hreset">기본 순서로</button>' + closeBtn());
  }
  function homeEdit(op, k) {
    var P = homePref(), i = P.order.indexOf(k);
    if (op === "up" && i > 0) { P.order.splice(i, 1); P.order.splice(i - 1, 0, k); }
    if (op === "dn" && i >= 0 && i < P.order.length - 1) { P.order.splice(i, 1); P.order.splice(i + 1, 0, k); }
    if (op === "hide") { P.where[k] = P.where[k] === "main" ? "more" : P.where[k] === "more" ? "hide" : "main"; P.hide = {}; }
    if (op === "reset") P = { order: DEF.slice(), hide: {} };
    lsSet("pp-home", P); homeSheet(); renderApp();
  }

  // ───────── 💸 월급날 의식, 🛟 비상금 워터탱크, 🚦 연말정산 신호등, 👍 일요일 TOP3 심사 ─────────
  function dIn(y, m) { return new Date(y, m, 0).getDate(); }
  function ymOf(k) { return k.slice(0, 7); }
  var PD_TMP = null;   // v510: 월급날 시트에서 저장 전 미리보기용
  function pdLoad() { if (PD_TMP) return PD_TMP; var o = ls("pp-payday", {}); return o && typeof o === "object" ? o : {}; }
  function pdSave(o) { lsSet("pp-payday", o); }
  function pdInc() { var P = pdLoad(); return (SET.profile && +SET.profile.income) || P.inc || 0; }   // v510: 내 정보의 실수령이 기준 (나중에 고친 값이 이겨요)
  // 🇰🇷 은행 쉬는 날(공휴일/대체공휴일/근로자의 날). 월급날이 주말/휴일이면 그 전 영업일에 들어와요
  var KR_HOL = {
    2025: "0101 0128 0129 0130 0301 0303 0501 0505 0506 0603 0606 0815 1003 1005 1006 1007 1008 1009 1225",
    2026: "0101 0216 0217 0218 0301 0302 0501 0505 0524 0525 0603 0606 0815 0817 0924 0925 0926 1003 1005 1009 1225",
    2027: "0101 0206 0207 0208 0209 0301 0501 0505 0513 0606 0815 0816 0914 0915 0916 1003 1004 1009 1011 1225 1227",
    2028: "0101 0126 0127 0128 0301 0501 0502 0505 0606 0815 1002 1003 1004 1005 1009 1225"
  };
  var KR_FIX = "0101 0301 0501 0505 0606 0815 1003 1009 1225"; /* 표에 없는 해는 날짜가 정해진 휴일만이라도 */
  function pdKey(y, m, d) { return y + "-" + ("0" + m).slice(-2) + "-" + ("0" + d).slice(-2); }
  function pdOff(k) { var p = keyParts(k), w = new Date(p.y, p.m - 1, p.d).getDay(), H = KR_HOL[p.y] || KR_FIX; return w === 0 || w === 6 || !!(H && H.indexOf(k.slice(5, 7) + k.slice(8, 10)) >= 0); }
  function pdRaw(y, m) { var P = pdLoad(); return pdKey(y, m, Math.min(P.day || 25, dIn(y, m))); }
  function pdDateIn(y, m) { var P = pdLoad(), k = pdRaw(y, m), n = 0; if (P.shift === false) return k; while (pdOff(k) && n++ < 10) k = addDays(k, -1); return k; }
  function pdCands() { var p = keyParts(TODAY), out = []; [-1, 0, 1].forEach(function (o) { var d = new Date(p.y, p.m - 1 + o, 1), y = d.getFullYear(), m = d.getMonth() + 1; out.push({ ym: pdKey(y, m, 1).slice(0, 7), key: pdDateIn(y, m), raw: pdRaw(y, m) }); }); return out; }
  function pdCycle() { var c = pdCands().filter(function (x) { return x.key <= TODAY; }); return c[c.length - 1] || null; }
  function pdNextC() { return pdCands().filter(function (x) { return x.key > TODAY; })[0] || null; }
  function pdNext() { var n = pdNextC(); return n ? n.key : TODAY; }
  function pdDays(a, b) { var A = keyParts(a), B = keyParts(b); return Math.round((new Date(B.y, B.m - 1, B.d) - new Date(A.y, A.m - 1, A.d)) / 864e5); }
  function pdDue() { var P = pdLoad(); if (!P.day) return false; var c = pdCycle(); return !!c && c.ym >= ymOf(TODAY) && !(P.done || {})[c.ym]; }
  function pdShiftTxt(c) { if (!c || c.key === c.raw) return ""; var p = keyParts(c.key); return " (원래 " + (+c.raw.slice(8)) + "일이 휴일이라 " + p.m + "월 " + p.d + "일" + " " + DOW[new Date(p.y, p.m - 1, p.d).getDay()] + "요일에 미리 들어와요)"; }
  var PDE = [["sav", "🛟", "저축", "먼저 떼어 두는 돈"], ["fix", "📌", "고정비", "월세, 통신, 구독"], ["live", "🍚", "생활비", "한 달 동안 쓰는 돈"], ["free", "🎈", "자유", "죄책감 없이 써도 되는 돈"]];
  // ✉️ 진짜 봉투: 뒷판, 편지(금액), 앞주머니, 뚜껑, 밀랍 봉인
  function pdvHTML(e, amt, cls, tag, lbl) {
    return "<" + tag + ' class="pdv ' + e[0] + (cls || "") + '"' + (tag === "button" ? ' type="button" data-px="pdpeek" aria-label="' + e[2] + ' 봉투 열기"' : "") + '><span class="pdv-env"><i class="pdv-back"></i><span class="pdv-letter"><b>' + amt + '</b></span><i class="pdv-front"></i><i class="pdv-flap"></i><em class="pdv-seal">' + e[1] + '</em></span><span class="pdv-lbl">' + e[2] + (lbl || "") + "</span></" + tag + ">";
  }
  function paydayHTML(s) {
    if (BOOT.demo) return "";
    var P = pdLoad();
    if (!P.day) return '<div class="card px-pd"><div class="px-h"><b>💸 월급날 의식</b></div><p class="px-pdp">월급날을 알려 주면, 그날 월급을 <b>봉투 4개</b>로 나눠요. 저축 봉투부터 채우는 <b>선저축 후지출</b> 연습이에요.</p><button class="px-ghost sm" data-px="pdset">📅 월급날 정하기</button></div>';
    if (pdDue()) {
      var nag = P.snooze && P.snooze < TODAY;
      return '<div class="card px-pd due"><div class="px-pdcoin" aria-hidden="true">💵</div><div class="px-h"><b>💸 월급 들어왔죠?</b></div><p class="px-pdp">' + (pdShiftTxt(pdCycle()) ? "📅" + pdShiftTxt(pdCycle()).replace(/^ \(|\)$/g, "") + "<br>" : "") + (nag ? "어제 미뤘죠? 🐶 월급은 미룰수록 녹아요. 지금 봉투부터 나눠요." : "통장에 머무는 동안 월급은 조금씩 녹아요. <b>저축 봉투부터</b> 채우고, 남은 돈으로 한 달을 살아요.") + '</p><button class="px-primary" data-px="pdgo">✉️ 봉투 나누기 의식 시작</button>' + (P.snooze === TODAY ? "" : '<button class="px-link" data-px="pdsnooze" style="margin-top:6px">내일 할게요</button>') + "</div>";
    }
    var cy = pdCycle(), D = cy && (P.done || {})[cy.ym], NX = pdNextC(), nx = pdNext(), dd = pdDays(TODAY, nx);
    return '<div class="card px-pd"><div class="px-h"><b>💸 월급날 봉투</b><small>월급 ' + (dd ? "D-" + dd : "오늘") + (NX && NX.key !== NX.raw ? ", " + (+nx.slice(5, 7)) + "/" + (+nx.slice(8)) + " 당겨 입금" : "") + '</small><button class="px-link" data-px="pdset">설정</button></div>' +
      (D ? '<div class="px-pdv-row">' + PDE.map(function (e) { return pdvHTML(e, wonS(D[e[0]] || 0) + "원", "", "button"); }).join("") + '</div><p class="px-pdvhint">봉투를 누르면 열어서 금액을 보여 줘요</p>' : '<p class="px-pdp">이번 달은 아직 봉투를 안 나눴어요.</p><button class="px-ghost sm" data-px="pdgo">✉️ 지금 나누기</button>') + "</div>";
  }
  function pdSetSheet() {
    var P = pdLoad(), d = P.day || 25, inc = pdInc();
    sheet('<div class="title" style="font-size:20px">💸 월급날 설정</div><p class="px-sub">월급날이 되면 홈에 봉투 나누기 의식이 떠요</p>' +
      '<div class="field"><label>월급날</label><select class="tin" id="pdDay">' + Array.apply(null, Array(31)).map(function (_, i) { return '<option value="' + (i + 1) + '"' + (i + 1 === d ? " selected" : "") + ">매달 " + (i + 1) + "일" + (i === 30 ? " (없으면 말일)" : "") + "</option>"; }).join("") + "</select></div>" +
      '<div class="px-pdprev" id="pdPrev" aria-live="polite"></div>' +
      '<label class="px-pdchk"><input type="checkbox" id="pdShift"' + (P.shift === false ? "" : " checked") + '><span>월급날이 주말이나 공휴일이면 <b>그 전 영업일</b>에 들어와요 (대부분의 한국 회사)</span></label>' +
      '<div class="field"><label>월 실수령액 <small>세금 떼고 통장에 들어오는 돈</small></label><input class="tin" id="pdInc" inputmode="numeric" placeholder="예: 2,800,000" value="' + (inc ? num(inc) : "") + '"></div>' +
      '<button class="px-primary" data-px="pdsave">저장</button>' + closeBtn());
    // 📅 v510: 고르는 즉시 다음 월급날이 실제로 언제인지 (휴일이면 당겨진 날짜까지)
    var sd = document.getElementById("pdDay"), sc = document.getElementById("pdShift"), si = document.getElementById("pdInc");
    function prev() { var box = document.getElementById("pdPrev"); if (!box || !sd) return; PD_TMP = Object.assign({}, pdLoad(), { day: +sd.value || 25, shift: sc && sc.checked ? undefined : false }); var n; try { n = pdNextC(); } finally { PD_TMP = null; } if (!n) { box.innerHTML = ""; return; }
      var p = keyParts(n.key), dd = pdDays(TODAY, n.key); box.innerHTML = "📅 다음 월급날 <b>" + p.m + "월 " + p.d + "일" + " " + DOW[new Date(p.y, p.m - 1, p.d).getDay()] + "요일</b>, " + (dd === 0 ? "오늘" : dd + "일 뒤") + (n.key !== n.raw ? "<small>" + +n.raw.slice(8) + "일이 쉬는 날이라 앞당겨져요</small>" : ""); }
    if (sd) sd.onchange = prev; if (sc) sc.onchange = prev; prev();
    if (si) si.oninput = function () { var v = Number(String(si.value).replace(/[^0-9]/g, "")) || 0; si.value = v ? num(Math.min(v, 999999999)) : ""; };
    var el = document.getElementById("pdInc"); el.addEventListener("input", function () { var n = String(el.value).replace(/[^0-9]/g, "").slice(0, 10); el.value = n ? Number(n).toLocaleString("ko-KR") : ""; });
  }
  var PDR = null;
  function pdRitual() {
    var inc = pdInc(); if (!inc) { pdSetSheet(); toast("실수령액부터 알려 주세요"); return; }
    var s = LAST_S || {}, fix = Math.round((s.fixedPlan || 0) / 1000) * 1000, b = s.budget || 0;
    PDR = { inc: inc, step: 0, sav: 0, fix: fix, live: 0, free: 0, setBud: true, sug: { sav: Math.round(inc * 0.2 / 10000) * 10000, live: b > fix ? b - fix : 0 } };
    pdDraw();
  }
  function pdLeft() { var R = PDR; return R.inc - R.sav - R.fix - R.live; }
  function pdDraw() {
    var R = PDR; if (!R) return; var left = pdLeft(), st = R.step, e = PDE[Math.min(st, 3)];
    var msg = [
      "1단계, <b>저축 봉투부터.</b> 쓰고 남은 돈을 모으는 게 아니라, 모으고 남은 돈으로 살아요. 실수령의 <b>20%</b>가 기본 목표예요.",
      "2단계, <b>고정비 봉투.</b> 월세/통신비/구독처럼 꼭 나가는 돈이에요. 장부의 이번 달 고정비로 채워 뒀어요.",
      "3단계, <b>생활비 봉투.</b> 한 달 동안 밥/교통/카페에 쓸 돈이에요. 이 금액이 이번 달 예산이 돼요.",
      "마지막, 남은 돈은 <b>자유 봉투</b>예요. 여기 있는 돈은 써도 꼬집이가 안 짖어요 🐶"
    ][Math.min(st, 3)];
    var chips = st === 0 ? [["10%", Math.round(R.inc * 0.1 / 10000) * 10000], ["20%", Math.round(R.inc * 0.2 / 10000) * 10000], ["30%", Math.round(R.inc * 0.3 / 10000) * 10000]] :
      st === 2 && R.sug.live ? [["예산대로", R.sug.live], ["남은 돈의 80%", Math.round((R.inc - R.sav - R.fix) * 0.8 / 10000) * 10000]] : st === 2 ? [["남은 돈의 70%", Math.round((R.inc - R.sav - R.fix) * 0.7 / 10000) * 10000], ["80%", Math.round((R.inc - R.sav - R.fix) * 0.8 / 10000) * 10000]] : [];
    var cur = st < 3 ? R[e[0]] : Math.max(0, left), warn = "";
    if (st === 0 && R.sav > 0 && R.sav < R.inc * 0.1) warn = "🐶 10%는 넘겨 봐요… 그래도 0원보단 훨씬 나아요";
    if (left < 0) warn = "⚠️ 봉투 합이 월급보다 " + won(-left) + " 많아요. 어딘가 줄여야 해요";
    sheet('<div class="title" style="font-size:20px">✉️ 월급날 봉투 나누기</div>' +
      '<div class="px-pdpile"><small>아직 안 나눈 월급</small><b id="pdPile" class="' + (left < 0 ? "neg" : "") + '">' + won(Math.max(st < 3 ? left : 0, left < 0 ? left : 0)) + '</b><span>실수령 ' + won(R.inc) + "</span></div>" +
      '<div class="px-pdv-row rit">' + PDE.map(function (x, i) { var v = i < 3 ? R[x[0]] : Math.max(0, left); return pdvHTML(x, short(v), (i === Math.min(st, 3) ? " on open" : "") + (i < st ? " done" : ""), "div", "<b>" + short(v) + "</b>"); }).join("") + "</div>" +
      '<p class="px-pdmsg">' + msg + "</p>" +
      (st < 3 ? '<div class="px-pdamt"><button data-px="pdadd" data-v="-10000">−1만</button><input id="pdAmt" inputmode="numeric" value="' + (cur ? num(cur) : "") + '" placeholder="0"><button data-px="pdadd" data-v="10000">+1만</button></div>' +
        (chips.length ? '<div class="px-pdchips">' + chips.map(function (c) { return '<button data-px="pdset1" data-v="' + c[1] + '">' + c[0] + ", " + short(c[1]) + "</button>"; }).join("") + "</div>" : "") : "") +
      (warn ? '<p class="px-pdwarn">' + warn + "</p>" : "") +
      (st === 3 ? '<label class="px-pdchk"><input type="checkbox" id="pdBud"' + (R.setBud ? " checked" : "") + '> 고정비 + 생활비(' + short(R.fix + R.live) + '원)를 이번 달 예산으로 정하기</label>' +
        '<label class="px-pdchk"><input type="checkbox" id="pdSv" checked> 저축 봉투 ' + won(R.sav) + "을 워터탱크 통장으로 옮겼어요. 저축 장부에 기록</label>" : "") +
      '<div class="px-pdnav">' + (st ? '<button class="px-ghost" data-px="pdstep" data-v="-1">← 이전</button>' : "") +
      (st < 3 ? '<button class="px-primary" data-px="pdstep" data-v="1"' + (st === 0 && !R.sav ? " disabled" : "") + ">" + (st === 0 && !R.sav ? "저축 봉투를 먼저 채워요" : "다음 봉투 →") + "</button>" : '<button class="px-primary" data-px="pdseal"' + (left < 0 ? " disabled" : "") + ">🔒 봉투 봉인하기</button>") + "</div>" + closeBtn());
    var a = document.getElementById("pdAmt");
    if (a) a.addEventListener("input", function () { var n = String(a.value).replace(/[^0-9]/g, "").slice(0, 10); a.value = n ? Number(n).toLocaleString("ko-KR") : ""; PDR[PDE[PDR.step][0]] = Number(n) || 0; var L = pdLeft(), pl = document.getElementById("pdPile"); if (pl) { pl.textContent = won(L); pl.classList.toggle("neg", L < 0); } document.querySelectorAll(".px-pdv-row ." + PDE[PDR.step][0] + " b").forEach(function (env) { env.textContent = short(Number(n) || 0); }); var nb = document.querySelector('[data-px="pdstep"][data-v="1"]'); if (nb && PDR.step === 0) { nb.disabled = !PDR.sav; nb.textContent = PDR.sav ? "다음 봉투 →" : "저축 봉투를 먼저 채워요"; } });
  }
  function pdFly(key) {
    var from = document.getElementById("pdPile"), to = document.querySelector(".px-pdv-row ." + key + " .pdv-env"); if (!from || !to) return;
    var a = from.getBoundingClientRect(), b = to.getBoundingClientRect();
    for (var i = 0; i < 4; i++) (function (i) { setTimeout(function () { var c = document.createElement("i"); c.className = "px-pdfly"; c.textContent = i % 2 ? "🪙" : "💵"; c.style.left = (a.left + a.width / 2) + "px"; c.style.top = a.top + "px"; c.style.setProperty("--dx", (b.left + b.width / 2 - a.left - a.width / 2) + "px"); c.style.setProperty("--dy", (b.top + 10 - a.top) + "px"); document.body.appendChild(c); setTimeout(function () { c.remove(); }, 700); }, i * 70); })(i);
  }
  function pdSeal() {
    var R = PDR; if (!R || pdLeft() < 0) return;
    var bud = (document.getElementById("pdBud") || {}).checked, sv = (document.getElementById("pdSv") || {}).checked, ym = (pdCycle() || { ym: ymOf(TODAY) }).ym, P = pdLoad();
    R.free = Math.max(0, pdLeft());
    P.done = P.done || {}; P.done[ym] = { sav: R.sav, fix: R.fix, live: R.live, free: R.free, at: TODAY }; delete P.snooze; pdSave(P);
    if (bud && R.fix + R.live > 0) { var bm = Object.assign({}, SET.budgetMonths || {}); bm[ym] = R.fix + R.live; SET = Object.assign({}, SET, { budgetMonths: bm }); send({ type: "settings", settings: SET }); reparse(); }
    if (sv && R.sav > 0) { try { ledgerAdd({ src: "payday", amt: R.sav, desc: "월급날 선저축 (" + (+ym.slice(5)) + "월)", key: "payday-" + ym }); } catch (e) {} }
    closeSheet(); PDR = null; renderApp();
    try { caChing(); } catch (e) {}
    if (typeof wishBurst === "function") wishBurst(["✉️", "💵", "🛟", "✨"]);
    toast("🔒 봉투 봉인! 저축 " + wonS(R.sav) + "원 먼저 떼어 뒀어요" + (bud ? ", 이번 달 예산 " + wonS(R.fix + R.live) + "원" : ""));
    if (window.pinchSay) pinchSay("payday", { amt: R.sav, pct: Math.round(R.sav / R.inc * 100), delay: 1600 });
  }
  // 🛟 비상금 워터탱크: 워터탱크(월급날 선저축/악마 퇴치/저주/위시 놓아주기…)이 모두 흘러들어요
  function efLoad() { return ls("pp-efund", {}) || {}; }
  function efBase() { var E = efLoad(), s = LAST_S || {}; if (E.base > 0) return E.base; var b = s.budget || s.prevTotal || pdInc() * 0.7; return Math.max(500000, Math.round((b || 1500000) / 10000) * 10000); }
  function efTarget() { var E = efLoad(); return Math.round(efBase() * (E.months || 3) / 100000) * 100000; }
  // E.man: 직접 적은 금액(E.from 시점 기준), 그 뒤의 워터탱크는 위에 더해요
  function saveFlow(gOver) {
    var E = efLoad(), T = efTarget(), G = gOver || goalLoad(), dep = [];
    try { dep = ledgerLoad().entries.filter(function (e) { return e.type === "deposit" && e.amt > 0; }).sort(function (a, b) { return (a.ts || 0) - (b.ts || 0); }); } catch (e) {}
    var R = { T: T, ef: +E.man || 0, gl: G ? +G.start || 0 : 0, G: G, other: 0, toEf: 0, toGl: 0, all: 0, out: 0, owe: 0 };
    // v586: 💸 꺼내 쓴 돈(E.out)도 날짜 순서대로 섞어서, 꺼낸 뒤의 저금은 탱크부터 다시 채워요
    var ev = dep.map(function (e) { return { a: e.amt, ts: e.ts || 0 }; }).concat((E.out || []).map(function (o) { return { a: -o.a, ts: o.ts || 0 }; })).sort(function (x, y) { return x.ts - y.ts; });
    ev.forEach(function (e) {
      var a = e.a, ts = e.ts;
      if (a < 0) { if (E.from && ts <= E.from) return; var need = -a, t1 = Math.min(need, R.ef); R.ef -= t1; need -= t1; var t2 = Math.min(need, R.other); R.other -= t2; need -= t2; var t3 = Math.min(need, R.toGl); R.toGl -= t3; R.out += -a; R.owe += -a - need; return; }
      R.all += a;
      if (E.from && ts <= E.from) return;   // 비상금을 직접 적기 전의 저축은 그 금액 안에 이미 들어 있어요
      if (R.ef < T) { var t = Math.min(a, T - R.ef); R.ef += t; R.toEf += t; R.owe = Math.max(0, R.owe - t); a -= t; }
      if (a > 0 && G && ts > (G.at || 0)) { R.gl += a; R.toGl += a; a = 0; }
      R.other += a;
    });
    return R;
  }
  function efBal() { var R = saveFlow(); return R.ef + R.toGl + R.other; }
  function efFromTxt() { var E = efLoad(), F = E.from; if (!F) return ""; var d = new Date(F); return (d.getMonth() + 1) + "월 " + d.getDate() + "일" + (E.man != null ? " 직접 입력 기준, " : "부터, "); }
  function efundHTML() {
    if (BOOT.demo) return "";
    var E = efLoad(), T = efTarget(), B = efBal(), pct = Math.min(100, T ? B / T * 100 : 0), full = B >= T, mo = efBase(), monthsHave = B / mo;
    var next = full ? "" : monthsHave < 1 ? "1개월치까지 " + wonS(mo - B) + "원" : monthsHave < (E.months || 3) ? Math.ceil(monthsHave + 0.0001) + "개월치까지 " + wonS(Math.ceil(monthsHave + 0.0001) * mo - B) + "원" : "";
    if (full && !E.fullAt) { E.fullAt = TODAY; lsSet("pp-efund", E); setTimeout(function () { if (typeof wishBurst === "function") wishBurst(["🛟", "🎉", "💧"]); toast("🛟 비상금 워터탱크가 가득 찼어요! 이제 급할 땐 카드론 말고 💸 꺼내 쓰기로 여기서 꺼내요"); }, 900); }
    return '<div class="card px-ef' + (full ? " full" : "") + '"><div class="px-h"><b>🛟 비상금 워터탱크</b><small>생활비 ' + (E.months || 3) + "개월치</small><button class=\"px-link\" data-px=\"efset\">목표 고치기</button></div>" +
      '<div class="px-efrow"><div class="px-eftw"><b class="px-efcap"></b><div class="px-eftank"><div class="px-efw" style="height:' + pct.toFixed(1) + '%"><div class="wvb w2"><svg viewBox="0 0 200 12" preserveAspectRatio="none" aria-hidden="true"><path d="M0 6 C 12.5 2.8 37.5 2.8 50 6 S 87.5 9.2 100 6 S 137.5 2.8 150 6 S 187.5 9.2 200 6 V 12 H 0 Z"/></svg></div><div class="wvb w1"><svg viewBox="0 0 200 12" preserveAspectRatio="none" aria-hidden="true"><path d="M0 6 C 12.5 3.6 37.5 3.6 50 6 S 87.5 8.4 100 6 S 137.5 3.6 150 6 S 187.5 8.4 200 6 V 12 H 0 Z"/></svg></div></div>' +
      [1, 2, 3, 4, 5, 6].slice(0, (E.months || 3) - 1).map(function (k) { return '<em style="bottom:' + (k / (E.months || 3) * 100) + '%">' + k + "개월</em>"; }).join("") + '<u class="px-efband" style="top:30%"></u><u class="px-efband" style="top:68%"></u></div><i class="px-efbase"></i><s class="px-eftap"><i class="vk"></i><i class="sp"></i></s><i class="px-efleg l"></i><i class="px-efleg r"></i><i class="px-efbrace"></i><i class="px-efshadow"></i></div>' +
      '<div class="px-efinfo"><b>' + won(B) + '</b><button class="px-link px-efman" data-px="efset" data-v="man">✏️ 지금 금액 직접 적기</button><small>' + efFromTxt() + '<span style="white-space:nowrap">목표 ' + wonS(T) + "원 중 " + Math.floor(pct) + "% 채움</span>" + (!efLoad().base && !(LAST_S && (LAST_S.budget || LAST_S.prevTotal)) && !pdInc() ? '<span style="display:block">한 달 150만원으로 잡은 목표예요. 예산을 정하면 내 생활비로 다시 잡아요</span>' : "") + "</small>" +
      (full ? '<p>가득 찼어요! 🎉 급할 땐 <b>카드론이나 현금서비스 대신</b> 여기서 꺼내 써요. 이제부터 넘친 물은 🎯 목표로 흘러가요.</p>' : '<p>' + (next ? "다음 눈금, <b>" + next + "</b><br>" : "") + "급할 때 빚 대신 꺼내 쓰는 돈이에요." + (function () { var G = null; try { G = JSON.parse(LS.get("pp-goal") || "null"); } catch (e) {} return G && G.amount && /비상|비상금|비상 자금/.test(G.what || "") ? "<br>📌 저축 목표 '" + esc(G.what) + "'과는 따로 세요." + (function () { var gs = 0; try { gs = goalSaved(G); } catch (e) {} return gs > B ? ' <button class="px-link" data-px="efmatch" data-v="' + gs + '" style="padding:0">🔗 같은 돈이에요, ' + wonS(gs) + "원으로 맞추기</button>" : " 같은 돈이라면 ✏️ 지금 금액 직접 적기로 맞춰 두세요"; })() : ""; })() + (T > B ? (function () { var mo = Math.max(50000, Math.round(T / 12 / 10000) * 10000); return "<br>🗓️ 매달 " + wonS(mo) + "원씩이면 약 " + (function (n) { return n < 12 ? n + "달" : n % 12 ? Math.floor(n / 12) + "년 " + n % 12 + "개월" : n / 12 + "년"; })(Math.ceil((T - B) / mo)) + " 뒤 가득 차요"; })() : "") + "</p>") + "</div></div>" +
      efFlowHTML() + "</div>";
  }
  function efFlowHTML() {
    if (typeof ledgerLoad !== "function") return "";
    var es = ledgerLoad().entries.filter(function (e) { return e.type === "deposit"; }), op = typeof OPEN !== "undefined" && OPEN.ledger, body = "";
    if (op) { var lc = ledgerCard(), i = lc.indexOf('<div class="lg-rows">'); body = i >= 0 ? '<div class="px-eflist">' + lc.slice(i, lc.length - 6) + "</div>" : ""; }
    var Rf = saveFlow(), Eo = (efLoad().out || []).slice(-1)[0];
    return (Rf.owe > 0 && Eo ? '<div class="px-efowe">💧 다시 채울 물 <b>' + wonS(Rf.owe) + "원</b><small>" + mdK(Eo.d) + " " + esc(Eo.why) + "에 꺼냄. 다음 월급에 먼저 채우시지요</small></div>" : "") +
      '<div class="px-efio"><button class="px-efadd" data-act="ledgeradd">💧 물 채우기 <small>저금 기록</small></button>' + (efBal() > 0 || (efLoad().out || []).length ? '<button class="px-eflog px-efout" data-px="efout">💸 꺼내 쓰기</button>' : "") +
      (es.length ? '<button class="px-eflog" data-toggle="ledger" aria-expanded="' + !!op + '">' + (op ? "접기" : "들어온 물 " + es.length + "건") + "</button>" : "") + "</div>" + body;
  }
  // v587: ⌨️ 키보드가 올라오면 시트도 키보드 위로 올리고, 누른 칸이 보이게 (iOS 홈 화면 앱은 키보드가 시트를 덮어요)
  (function () { var vv = window.visualViewport; if (!vv) return; var T = 0;
    var fit = function () { var s = document.getElementById("sheet"); if (!s) return; var open = document.body.classList.contains("sheet-open"), kb = window.innerHeight - vv.height - vv.offsetTop;
      if (open && kb > 80) { s.style.bottom = (kb + 6) + "px"; s.style.maxHeight = Math.max(200, vv.height - 24) + "px"; var a = document.activeElement; if (a && s.contains(a) && /INPUT|TEXTAREA|SELECT/.test(a.tagName)) { var r = a.getBoundingClientRect(), sr = s.getBoundingClientRect(); if (r.bottom > sr.bottom - 12 || r.top < sr.top + 12) s.scrollTop += r.top - sr.top - Math.max(60, (sr.height - r.height) / 3); } }
      else if (s.style.bottom || s.style.maxHeight) { s.style.bottom = ""; s.style.maxHeight = ""; } };
    var soon = function () { clearTimeout(T); T = setTimeout(fit, 60); };
    vv.addEventListener("resize", soon); vv.addEventListener("scroll", soon);
    document.addEventListener("focusin", function (e) { if (e.target && e.target.closest && e.target.closest("#sheet")) { setTimeout(fit, 120); setTimeout(fit, 420); } }, true);
    document.addEventListener("focusout", function () { setTimeout(fit, 300); }, true);
    try { new MutationObserver(soon).observe(document.body, { attributes: true, attributeFilter: ["class"] }); } catch (e) {}
  })();
  // v586: 💸 워터탱크에서 꺼내 쓰기 (pp-efund.out = [{id, a, why, d, ts, tag}])
  function mdK(k) { var p = String(k || "").split("-"); return p.length === 3 ? +p[1] + "월 " + +p[2] + "일" : ""; }
  var EF_WHY = [["🏥", "병원비"], ["🚗", "차 수리"], ["🏠", "집 수리"], ["📱", "고장 난 물건"], ["💼", "일 쉬는 동안"], ["👪", "가족 일"], ["✏️", "그 밖의 일"]];
  function efOutAdd(a, why, tag) { var E = efLoad(), O = E.out || []; var o = { id: "o" + Date.now().toString(36), a: a, why: why, d: TODAY, ts: Date.now() }; if (tag) o.tag = tag; O.push(o); E.out = O.slice(-60); lsSet("pp-efund", E); return o.id; }
  function efOutDel(id) { var E = efLoad(); E.out = (E.out || []).filter(function (o) { return o.id !== id; }); lsSet("pp-efund", E); }
  function efOutSheet() {
    var B = efBal(), O = (efLoad().out || []).slice().reverse();
    sheet('<div class="title">💸 워터탱크에서 꺼내 쓰기</div><p class="px-sub">지금 탱크에 <b>' + won(B) + "</b> 있어요. 급한 일에 쓰라고 모은 돈이니, 필요하면 마음 편히 꺼내시지요.</p>" +
      '<div class="px-fl">어디에 쓰나요?</div><div class="gg-chips px-efwhy">' + EF_WHY.map(function (w, i) { return '<button data-px="efwhy" data-v="' + i + '" class="' + (i ? "" : "on") + '">' + w[0] + " " + w[1] + "</button>"; }).join("") + "</div>" +
      '<div class="px-fl">얼마를 꺼낼까요?</div><div class="px-qrow"><input id="efOutA" inputmode="numeric" enterkeyhint="done" autocomplete="off" placeholder="꺼낼 금액"><span class="px-won">원</span></div>' +
      '<div class="px-seg2">' + (B >= 400000 ? [100000, 300000, 500000] : [10000, 30000, 50000, 100000]).filter(function (v) { return v < B; }).slice(0, 3).map(function (v) { return '<button data-px="efouta" data-v="' + v + '">' + short(v) + "원</button>"; }).join("") + (B > 0 ? '<button data-px="efouta" data-v="' + B + '">전부</button>' : "") + "</div>" +
      '<button class="px-primary" data-px="efoutgo" style="margin-top:14px">💸 꺼내기</button>' +
      '<p class="px-xsub" style="margin-top:10px">이 돈으로 쓴 지출은 평소처럼 적고, 내역에서 그 기록을 눌러 <b>🛟 비상금에서 꺼내 쓴 돈</b>을 켜 주세요. 이번 달 생활비 통계에서 빠져요.</p>' +
      (O.length ? '<div class="px-fl" style="margin-top:16px">꺼낸 기록</div>' + O.slice(0, 8).map(function (o) { return '<div class="px-fr"><span>' + mdK(o.d) + "</span><span>" + esc(o.why) + ", <b>" + won(o.a) + '</b></span><button data-px="efoutdel" data-v="' + o.id + '" aria-label="' + esc(o.why) + ' 꺼낸 기록 지우기">지우기</button></div>'; }).join("") : "") + closeBtn());
    var A = document.getElementById("efOutA"); if (A) A.addEventListener("input", function () { var v = Math.min(9999999999, parseInt(A.value.replace(/[^0-9]/g, ""), 10) || 0); A.value = v ? num(v) : ""; });
  }
  function efOutReg() {
  RXK.efout = function () { efOutSheet(); };
  RXK.efwhy = function (v, b) { [].forEach.call(document.querySelectorAll("#sheet .px-efwhy button"), function (x) { x.classList.toggle("on", x === b); }); };
  RXK.efouta = function (v) { var A = document.getElementById("efOutA"); if (A) A.value = num(+v); };
  RXK.efoutgo = function () {
    var a = parseInt(String((document.getElementById("efOutA") || {}).value || "").replace(/[^0-9]/g, ""), 10) || 0, B = efBal();
    var on = document.querySelector("#sheet .px-efwhy button.on"), w = EF_WHY[on ? +on.getAttribute("data-v") : 0] || EF_WHY[6];
    if (!(a > 0)) { toast("꺼낼 금액을 적어 주세요"); return; }
    if (a > B) { if (B > 0) toastAction("탱크에 " + won(B) + "만 있어요. 있는 만큼 꺼낼까요?", "전부 꺼내기", function () { var A2 = document.getElementById("efOutA"); if (A2) { A2.value = num(B); RXK.efoutgo(); } }, 6000); else toast("탱크가 비어 있어요"); return; }
    var id = efOutAdd(a, w[1]); closeSheet(); renderApp();
    toastAction("💸 " + w[1] + "에 " + wonS(a) + "원을 꺼냈어요. 다음 월급에 먼저 다시 채우시지요", "되돌리기", function () { efOutDel(id); renderApp(); }, 5000);
  };
  RXK.efoutdel = function (v) { ppAsk("이 꺼낸 기록을 지울까요?\n탱크에 그 금액이 다시 들어가요", "지우기", function () { efOutDel(v); renderApp(); efOutSheet(); toast("🛟 꺼낸 기록을 지웠어요"); }); };
  }
  // 내역에서 🛟 비상금 표시를 켜고 끌 때 탱크도 같이 (index.html에서 불러요)
  window.ppEfLink = function (tag, amt, item, on) {
    var E = efLoad(), linked = (E.out || []).filter(function (o) { return o.tag === tag; })[0];
    if (on && !linked && amt > 0) { var B = efBal(); if (B <= 0) return; var a = Math.min(amt, B); ppAsk("워터탱크에서도 " + won(a) + "을 뺄까요?\n" + (a < amt ? "탱크에 있는 만큼만 빼요" : "비상금으로 쓴 돈이라면 빼 두시지요"), "빼기", function () { efOutAdd(a, item || "비상 지출", tag); renderApp(); toast("💸 탱크에서 " + wonS(a) + "원을 뺐어요"); }, false); }
    else if (!on && linked) ppAsk("워터탱크에서 뺀 " + won(linked.a) + "도 다시 넣을까요?", "다시 넣기", function () { efOutDel(linked.id); renderApp(); toast("🛟 탱크에 다시 넣었어요"); }, false);
  };
  try { var v586 = document.createElement("style"); v586.textContent = ".px-efio{flex-wrap:wrap}.px-efio .px-efadd{flex:1 1 100%}.px-efio .px-eflog{flex:1 1 0}.px-efout{color:var(--text)!important}" +
    ".px-efowe{margin-top:12px;padding:11px 13px;border-radius:13px;background:rgba(49,130,246,.09);font-size:14px;line-height:1.45}.px-efowe b{color:var(--accent,#3182f6)}.px-efowe small{display:block;font-size:12px;color:var(--text2);margin-top:2px}"; document.head.appendChild(v586); } catch (e) {}
  function efSetSheet(focusMan) {
    var E = efLoad(), m = E.months || 3;
    sheet('<div class="title" style="font-size:20px">🛟 비상금 워터탱크</div>' +
      '<div class="field"><label>지금 모아 둔 비상금 <small>통장에 실제로 있는 금액을 적어요. 적은 뒤 채운 물은 여기에 더해져요</small></label><input class="tin" id="efMan" inputmode="numeric" placeholder="예: 1,500,000" value="' + num(efBal()) + '"></div>' +
      '<p class="px-sub">목표는 보통 생활비 3~6개월치를 권해요. 회사가 불안하거나 프리랜서면 6개월이 안전해요.</p>' +
      '<div class="px-pdchips">' + [3, 6].map(function (k) { return '<button data-px="efm" data-v="' + k + '" class="' + (k === m ? "on" : "") + '">' + k + "개월치</button>"; }).join("") + "</div>" +
      '<div class="field"><label>한 달 생활비 기준 <small>비워 두면 이번 달 예산(없으면 지난달 지출)으로 계산</small></label><input class="tin" id="efBase" inputmode="numeric" placeholder="자동, ' + num(efBase()) + '" value="' + (E.base ? num(E.base) : "") + '"></div>' +
      '<button class="px-primary" data-px="efsave">저장</button>' +
      '<div class="px-efreset"><b>🫗 워터탱크 비우기</b><p>지금까지 모은 ' + won(efBal()) + '을 워터탱크에서 빼고 0원부터 다시 채워요. 저축 장부 기록은 그대로 남아요.</p><button class="px-ghost" id="efRst" data-px="efreset">워터탱크 0원으로 초기화</button></div>' + closeBtn());
    ["efBase", "efMan"].forEach(function (id) { var el = document.getElementById(id); if (el) el.addEventListener("input", function () { var n = String(el.value).replace(/[^0-9]/g, "").slice(0, 10); el.value = n ? Number(n).toLocaleString("ko-KR") : ""; }); });
    if (focusMan) setTimeout(function () { var mi = document.getElementById("efMan"); if (mi) { mi.focus(); mi.select(); } }, 350);
  }
  // 🚦 연말정산 신호등: 카드 소득공제는 총급여의 25%를 넘게 쓴 돈부터. 문턱 전엔 혜택 좋은 신용카드, 넘으면 체크카드(30%) > 신용카드(15%)
  function txLoad() { return ls("pp-ystax", {}) || {}; }
  function txGross() { var T = txLoad(); return T.gross || (pdInc() ? Math.round(pdInc() / 0.85 * 12 / 1e6) * 1e6 : 0); }
  function txUse() {
    var y = TODAY.slice(0, 4), cr = 0, ck = 0, skip = /이체|저축|저금|적금|투자|보험/;
    (typeof ENTRIES !== "undefined" ? ENTRIES : []).forEach(function (e) {
      if (e.key.slice(0, 4) !== y || !e.card || skip.test(e.cat)) return;
      var t = cardOf(e.card, CARDS).type; if (t === "신용") cr += e.amount; else if (t === "체크") ck += e.amount;
    });
    return { cr: cr, ck: ck };
  }
  function ystaxHTML() {
    if (BOOT.demo) return "";
    var G = txGross(), U = txUse(), used = U.cr + U.ck, th = Math.round(G * 0.25), mLeft = 12 - +TODAY.slice(5, 7);
    if (!G) return '<div class="card px-tx"><div class="px-h"><b>🚦 연말정산 신호등</b></div><p class="px-pdp">연봉(총급여)을 알려 주면 <b>신용카드를 쓸 때인지, 체크카드로 바꿀 때인지</b> 알려 줘요.</p><button class="px-ghost sm" data-px="txset">💼 연봉 입력</button></div>';
    var over = used - th, light = over >= 0 ? "g" : -over <= th * 0.1 ? "y" : "r";
    var crO = Math.max(0, U.cr - th), ckO = Math.max(0, U.ck - Math.max(0, th - U.cr)), ded = Math.min(G <= 7e7 ? 3e6 : 2.5e6, crO * 0.15 + ckO * 0.3);
    var tip = light === "g" ? "문턱 통과! 지금부터 쓰는 돈은 <b>체크카드(30%)</b>가 신용카드(15%)보다 공제가 2배예요. 남은 " + mLeft + "개월은 체크카드로." :
      "문턱(총급여 25%, " + wonS(th) + "원)까지 <b>" + wonS(-over) + "원</b> 남았어요. 이 구간은 어느 카드든 공제가 0원이라, <b>포인트/할인 좋은 신용카드</b>로 실속을 챙겨요." + (light === "y" ? " 곧 넘어요!" : "");
    return '<div class="card px-tx"><div class="px-h"><b>🚦 연말정산 신호등</b><small>' + TODAY.slice(0, 4) + '년</small><button class="px-link" data-px="txset">연봉</button></div>' +
      '<div class="px-txrow"><div class="px-txl ' + light + '"><i class="r"></i><i class="y"></i><i class="g"></i></div><div><div class="px-txbar"><i style="width:' + Math.min(100, used / Math.max(1, th) * 100).toFixed(1) + '%"></i></div>' +
      '<small>올해 카드 ' + wonS(used) + "원 (신용 " + short(U.cr) + ", 체크 " + short(U.ck) + ") / 문턱 " + wonS(th) + "원</small></div></div>" +
      '<p class="px-pdp">' + tip + "</p>" + (ded > 0 ? '<p class="px-txded">예상 카드 공제 약 <b>' + wonS(ded) + "원</b>, 세금으로는 대략 " + wonS(ded * 0.15) + "원 안팎이 줄어요</p>" : "") +
      '<small class="px-txnote">대략 안내예요. 앱에 카드로 적은 돈 기준, 전통시장/대중교통/문화비 추가공제와 현금영수증은 빠져 있어요. 정확한 건 홈택스 ‘연말정산 미리보기’로.</small></div>';
  }
  function txSetSheet() {
    var g = txGross();
    sheet('<div class="title" style="font-size:20px">💼 올해 연봉(총급여)</div><p class="px-sub">세전 연봉이에요. 비과세(식대 등)는 빼고 적으면 더 정확해요.' + (txLoad().gross ? "" : g ? " 지금은 실수령으로 대략 추정한 값이에요." : "") + '</p>' +
      '<div class="field"><input class="tin" id="txG" inputmode="numeric" placeholder="예: 36,000,000" value="' + (g ? num(g) : "") + '"></div><button class="px-primary" data-px="txsave">저장</button>' + closeBtn());
    var el = document.getElementById("txG"); el.addEventListener("input", function () { var n = String(el.value).replace(/[^0-9]/g, "").slice(0, 11); el.value = n ? Number(n).toLocaleString("ko-KR") : ""; });
  }
  // 👍👎 일요일 TOP3 심사: 이번 주 큰 지출 3개를 ‘잘 썼다 / 아까웠다’로, 꼬집이가 기억해요
  function svLoad() { return ls("pp-sunday", {}) || {}; }
  function svTop(mon) {
    var end = addDays(mon, 6), skip = /이체|저축|저금|적금|투자|고정/;
    return (typeof ENTRIES !== "undefined" ? ENTRIES : []).filter(function (e) { return e.key >= mon && e.key <= end && !(e.fx >= 0) && !skip.test(e.cat); })
      .sort(function (a, b) { return b.amount - a.amount; }).slice(0, 3).map(function (e) { return { k: e.key, cat: e.cat, item: e.item || "", amt: e.amount }; });
  }
  var SVR = null;
  function svOpen(mon) {
    var L = svTop(mon); if (!L.length) { toast("이번 주엔 심사할 지출이 없어요. 대단해요 🐶"); return; }
    SVR = { mon: mon, list: L, i: 0, v: [] }; svDraw();
  }
  function svDraw() {
    var R = SVR; if (!R) return;
    if (R.i >= R.list.length) return svDone();
    var e = R.list[R.i], p = keyParts(e.k);
    sheet('<div class="title" style="font-size:20px">👍👎 이번 주 TOP 3 심사</div><p class="px-sub">' + R.list.length + "개 중 " + (R.i + 1) + "번째, 카드를 좌우로 밀거나 버튼을 눌러요</p>" +
      '<div class="px-svstage"><div class="px-svcard" id="svCard"><span class="px-svrank">' + ["🥇", "🥈", "🥉"][R.i] + "</span><i>" + icon(e.cat) + "</i><b>" + won(e.amt) + "</b><small>" + esc(e.cat) + (e.item ? ", " + esc(e.item) : "") + "</small><em>" + p.m + "/" + p.d + " (" + DOW[dow(e.k)] + ")</em><u class=\"l\">😣 아까웠다</u><u class=\"r\">👍 잘 썼다</u></div></div>" +
      '<div class="px-svbtn"><button data-px="svv" data-v="bad">😣 아까웠다</button><button data-px="svv" data-v="good">👍 잘 썼다</button></div>' + closeBtn());
    var c = document.getElementById("svCard"), sx = 0, dx = 0, on = false;
    c.addEventListener("pointerdown", function (ev) { on = true; sx = ev.clientX; c.style.transition = "none"; try { c.setPointerCapture(ev.pointerId); } catch (e2) {} });
    c.addEventListener("pointermove", function (ev) { if (!on) return; dx = ev.clientX - sx; c.style.transform = "translateX(" + dx + "px) rotate(" + dx / 14 + "deg)"; c.classList.toggle("gl", dx < -40); c.classList.toggle("gr", dx > 40); });
    var up = function () { if (!on) return; on = false; c.style.transition = ""; if (Math.abs(dx) > 90) svVote(dx > 0 ? "good" : "bad"); else { c.style.transform = ""; c.classList.remove("gl", "gr"); } dx = 0; };
    c.addEventListener("pointerup", up); c.addEventListener("pointercancel", up);
  }
  function svVote(v) {
    var R = SVR; if (!R) return; var c = document.getElementById("svCard");
    R.v.push(Object.assign({ v: v }, R.list[R.i])); R.i++;
    if (c) { c.style.transition = "transform .3s ease-in,opacity .3s"; c.style.transform = "translateX(" + (v === "good" ? 420 : -420) + "px) rotate(" + (v === "good" ? 24 : -24) + "deg)"; c.style.opacity = "0"; }
    try { navigator.vibrate && navigator.vibrate(10); } catch (e) {}
    setTimeout(svDraw, 280);
  }
  function svDone() {
    var R = SVR, S = svLoad(), bad = R.v.filter(function (x) { return x.v === "bad"; });
    S[R.mon] = { at: TODAY, v: R.v }; var ks = Object.keys(S).sort(); while (ks.length > 12) delete S[ks.shift()]; lsSet("pp-sunday", S);
    var bc = {}; bad.forEach(function (x) { bc[x.cat] = (bc[x.cat] || 0) + x.amt; }); var worst = Object.keys(bc).sort(function (a, b) { return bc[b] - bc[a]; })[0];
    var line = !bad.length ? "셋 다 잘 썼다고요? 🐶 믿어 볼게요. 대신 다음 주에 또 물어볼 거예요." : bad.length === 3 ? "셋 다 아까웠다니… 솔직해서 좋아요. 다음 주엔 <b>" + esc(worst) + "</b> 딱 한 번만 줄여 봐요." : "아까웠던 건 <b>" + esc(worst) + "</b>(" + wonS(bc[worst]) + "원). 다음 주에 " + esc(worst) + " 쓸 때 제가 옆에서 짖어 줄게요 🐶";
    sheet('<div class="title" style="font-size:20px">📋 심사 끝!</div><div class="px-svsum">' + R.v.map(function (x) { return "<div><span>" + (x.v === "good" ? "👍" : "😣") + " " + icon(x.cat) + " " + esc(x.cat) + (x.item ? ", " + esc(x.item) : "") + "</span><b>" + wonS(x.amt) + "원</b></div>"; }).join("") + "</div>" +
      '<p class="px-svline">🦮 ' + line + "</p>" + '<button class="px-primary" data-px="close">좋아요</button>');
    SVR = null; renderApp();
  }
  function svBtnHTML(mon) { var S = svLoad(); return S[mon] ? '<div class="px-svdone">👍 ' + S[mon].v.filter(function (x) { return x.v === "good"; }).length + ", 😣 " + S[mon].v.filter(function (x) { return x.v === "bad"; }).length + ", 이번 주 TOP 3 심사 완료</div>" : '<button class="px-primary sm" data-px="svgo" data-v="' + mon + '">👍👎 이번 주 TOP 3 심사하기</button>'; }
  // 🦮 꼬집이 기억력에 쓰는 재료: 지난 심사에서 아까웠던 카테고리, 요일 패턴, 줄어든 카테고리
  window.ppMemory = function () {
    var S = svLoad(), ks = Object.keys(S).sort(), last = ks.length ? S[ks[ks.length - 1]] : null, E = typeof ENTRIES !== "undefined" ? ENTRIES : [];
    var badCats = last ? last.v.filter(function (x) { return x.v === "bad"; }).map(function (x) { return x.cat; }) : [];
    var byDow = [0, 0, 0, 0, 0, 0, 0], nDow = [0, 0, 0, 0, 0, 0, 0], from = addDays(TODAY, -56);
    var days = {}; E.forEach(function (e) { if (e.key < from || e.key >= TODAY || e.fx >= 0) return; days[e.key] = (days[e.key] || 0) + e.amount; });
    for (var k = from; k < TODAY; k = addDays(k, 1)) { var d = dow(k); byDow[d] += days[k] || 0; nDow[d]++; }
    var avg = byDow.reduce(function (a, b) { return a + b; }, 0) / Math.max(1, nDow.reduce(function (a, b) { return a + b; }, 0));
    var td = dow(TODAY), dowHot = nDow[td] >= 4 && avg > 0 && byDow[td] / nDow[td] > avg * 1.6;
    var cnt = function (a, b) { var c = {}; E.forEach(function (e) { if (e.key >= a && e.key < b && !(e.fx >= 0)) c[e.cat] = (c[e.cat] || 0) + 1; }); return c; };
    var now = cnt(addDays(TODAY, -7), TODAY), before = cnt(addDays(TODAY, -28), addDays(TODAY, -7)), down = null;
    Object.keys(before).forEach(function (c) { var avgB = before[c] / 3, n = now[c] || 0; if (avgB >= 2 && n <= avgB / 2 && (!down || avgB - n > down[1])) down = [c, avgB - n, Math.round(avgB), n]; });
    return { badCats: badCats, dowHot: dowHot ? DOW[td] : "", down: down };
  };

  // ───────── 📣 폰 알림 (ntfy) ─────────
  // 앱이 닫혀 있어도 ntfy 앱으로 알림이 와요. 앱을 열 때마다 앞으로 3일 안의 알림을 ntfy 서버에 예약하고(바뀌면 취소/재예약),
  // 알림 버튼/카드 문자는 ‘받는 토픽(-in)’에 쌓였다가 앱을 열 때 가져와요. 기본은 금액/가게 이름을 알림에 안 써요.
  var NT_PREF = [["pinch", "🐶 꼬집이 잔소리", "아침 7시~밤 10시, 30분마다 (하루 31번)"], ["morning", "☀️ 오늘 쓸 돈", "매일 아침, 이 알림은 금액이 보여요"], ["payday", "💸 월급날 아침", "월급 들어오는 날"], ["wish", "🧊 위시 숙성 완료", "숙성 끝난 날, [살래요]/[놓아줄래요]"], ["fixed", "📌 고정비 하루 전", "빠져나가기 전날"],
    ["sunday", "👍 일요일 TOP3 심사", "아직 안 했으면"], ["night", "🌙 저녁 기록 확인", "기록 없는 날, [무지출 맞아] 버튼"], ["devil", "😈 악마 출장", "이틀 동안 앱을 안 열면 (하루 한 번까지)"],
    ["report", "🛟 비상금과 월말 결산", "비상금 눈금 돌파, 말일 저녁 9시"], ["sms", "💳 카드 문자 받기", "단축어로 보낸 문자를 앱에서 검토"]];
  function ntRand(n) { var c = "abcdefghijkmnpqrstuvwxyz23456789", a = new Uint8Array(n), s = ""; (window.crypto || {}).getRandomValues ? crypto.getRandomValues(a) : a.forEach(function (x, i) { a[i] = Math.random() * 256; }); a.forEach(function (x) { s += c[x % c.length]; }); return s; }
  function ntLoad() {
    var N = ls("pp-ntfy", null) || {};
    if (!N.topic) N.topic = "pp-" + ntRand(22);
    N.server = (N.server || "https://ntfy.sh").replace(/\/+$/, ""); N.prefs = N.prefs || {}; N.sched = N.sched || {}; N.tm = Object.assign({ morning: 8, payday: 9, wish: 10, fixed: 20, sunday: 20 }, N.tm || {});
    NT_PREF.forEach(function (p) { if (N.prefs[p[0]] == null) N.prefs[p[0]] = 1; });
    return N;
  }
  function ntSave(N) { lsSet("pp-ntfy", N); }
  function ntOn() { var N = ls("pp-ntfy", null); return !!(N && N.on && N.topic) && !BOOT.demo; }
  function ntHdr(N, json) { var h = {}; if (json) h["Content-Type"] = "application/json"; if (N.token) h.Authorization = "Bearer " + N.token; return h; }
  function ntPost(N, o) {
    o.topic = N.topic;
    return fetch(N.server + "/", { method: "POST", headers: ntHdr(N, 1), body: JSON.stringify(o) }).then(function (r) { if (!r.ok) throw new Error("HTTP " + r.status); return r; });
  }
  function ntDel(N, seq) { return fetch(N.server + "/" + N.topic + "/" + seq, { method: "DELETE", headers: ntHdr(N) }).then(function (r) { return r.ok || r.status === 404; }).catch(function () { return false; }); }
  function ntAt(k, h, m) { var p = keyParts(k); return new Date(p.y, p.m - 1, p.d, h, m || 0).getTime(); }
  function ntHash(s) { var h = 5381; for (var i = 0; i < s.length; i++) h = (h * 33 + s.charCodeAt(i)) | 0; return (h >>> 0).toString(36); }
  function ntBtn(N, label, body) {
    var a = { action: "http", label: label, url: N.server + "/" + N.topic + "-in", method: "POST", body: body, clear: true };
    if (N.token) a.headers = { Authorization: "Bearer " + N.token };
    return a;
  }
  var NT_DEVIL = ["안 오시네요? 그럼 제가 지갑 열어 볼게요 😈", "이틀째 기록이 없어요… 장부가 심심해서 제가 대신 쓰는 중 😈", "보고 싶어서 출장 왔어요. 결제 알림 쌓였죠? 😈", "앱 안 열면 쓴 돈이 사라진다고 믿는 거 아니죠? 😈", "택배 상자 소리 들렸는데… 기분 탓인가? 😈"];
  var NT_PINCH = {
    first: ["좋은 아침! 꼬집이 출근했어요. 오늘도 지갑은 제가 지킬게요 🐶"],
    last: ["오늘 잔소리 끝! 고생했어요. 내일 아침 7시에 또 올게요 🐶💤"],
    am: ["일어났어요? 지갑도 깨어 있는지 확인해요. 오늘은 커피 한 잔까지만 ☕", "출근길 편의점은 함정이에요. 그냥 지나가요 멍!", "아침부터 장바구니 열면 물어요 🐾", "오늘 목표는 어제보다 덜 쓰기. 쉽죠? 멍", "알람 끄듯이 충동구매도 꺼 봐요 ⏰", "어제 쓴 돈 다 적었어요? 꼬집이는 까먹어요. 적어 줘요 🐶", "커피 집에서 타 오면 4,500원 굳어요. 굳은 돈은 워터탱크로 🐟"],
    lunch: ["점심 메뉴 고르는 중이죠? 가격표도 같이 봐요 🍚", "디저트는 배가 아니라 지갑이 부르는 거예요 멍", "점심 먹고 쇼핑앱 켜는 거 다 보여요 👀", "배달비 3,000원이면 걸어서 5분이에요 🐾", "점심 얼마 썼어요? 지금 적으면 칭찬해 줄게요 🐶", "후식 커피는 회사 커피로! 멍멍"],
    pm: ["오후 3시는 충동구매 위험 시간이에요. 장바구니 닫아요 🐶", "간식 사러 가는 발걸음 멈춰! 멍멍", "‘오늘만 세일’은 내일도 해요. 진짜로요", "할인해도 사면 지출이에요. 아끼는 게 아니에요 🐾", "물 한 잔 마셔요. 공짜예요 💧", "사고 싶은 게 생겼으면 위시 냉장고에 넣어요. 식으면 진짜 필요한지 알아요 🧊", "택배 상자 소리 상상하는 중이죠? 꼬집이는 다 알아요 📦", "지금 쓰려는 돈, 몇 시간 일한 돈인지 계산해 봐요 ⏱️"],
    eve: ["퇴근했어요? 수고했어요. 보상 소비는 딱 하나만 🐶", "배달앱 열기 전에 냉장고부터 열어요 🍳", "오늘 쓴 돈 적어 두면 꼬집이가 꼬리 흔들어요 🐕", "‘수고한 나에게 선물’은 어제도 했잖아요 멍", "한 잔이 두 잔 되고, 두 잔이 택시 되는 거 알죠? 🚕", "저녁 장보기는 목록 들고 가요. 목록에 없으면 안 사요 🛒"],
    night: ["자기 전 쇼핑앱 금지! 밤 결제는 후회 1순위예요 🌙", "오늘 무지출이었으면 앱에서 자랑해 줘요 🐶", "오늘 기록 다 했어요? 빠진 거 있으면 지금 적어요 ✍️", "침대에서 ‘구매하기’ 누르면 꼬집이가 울어요 🥺"]
  };
  // 앞으로 71시간 안에 울려야 할 알림 목록
  function ntWant(N) {
    var P = N.prefs, now = Date.now(), lim = now + 71 * 3600e3, W = {}, sa = N.showAmt;
    var nowS = monthStats(ENTRIES, +TODAY.slice(0, 4), +TODAY.slice(5, 7), TODAY, SET, CARDS);
    var add = function (key, at, o) { if (at > now + 60e3 && at < lim) { o.at = at; W[key] = o; } };
    var day = function (n) { return addDays(TODAY, n); };
    if (P.morning) { var sm = nowS; if (sm && sm.isCurrent && sm.budget > 0 && sm.remainDays > 0) {
      var tSp = nowE().filter(function (e) { return e.key === TODAY && !(e.fx >= 0) && !SAV_CAT.test(e.cat); }).reduce(function (a, e) { return a + Math.max(0, vAmt(e)); }, 0);
      [0, 1, 2].forEach(function (n) { var k = day(n), rd = sm.remainDays - n; if (rd <= 0 || ymOf(k) !== ymOf(TODAY)) return;
        var left = n ? sm.left : sm.left + (sm.todayVar != null ? sm.todayVar : tSp), pd = left > 0 ? Math.floor(left / rd / 10) * 10 : 0;
        add("am" + k.replace(/-/g, ""), ntAt(k, N.tm.morning), pd > 0 ? { title: "☀️ 오늘 쓸 수 있는 돈 " + won(pd), tags: ["sunny"], priority: 3, message: "남은 생활비 " + won(left) + " ÷ " + rd + "일" + (n ? " (앱을 마지막으로 연 때 기준)" : "") + "\n이것만 넘지 않으면 이번 달은 무사해요 🐶" }
          : { title: "☀️ 오늘은 0원 모드", tags: ["sunny"], priority: 3, message: "이번 달 생활비를 이미 다 썼어요. 남은 " + rd + "일은 무지출로 버텨 봐요. 꼬집이가 응원할게요 🐶" });
      }); } }
    if (P.payday) { var PD = pdLoad(); if (PD.day) pdCands().filter(function (x) { return x.key >= TODAY && !(PD.done || {})[x.ym]; }).slice(0, 1).forEach(function (c) {
      add("pd" + c.key.replace(/-/g, ""), ntAt(c.key, N.tm.payday), { title: "💸 오늘 월급날!", tags: ["moneybag"], priority: 4, message: "쓰기 전에 봉투부터 봉인해요. 앱 열고 저축 먼저 떼어 두기 ✉️" + (c.key !== c.raw ? "\n(휴일이라 하루 이상 당겨 들어왔어요)" : "") });
    }); }
    if (P.wish && typeof WISH !== "undefined") WISH.forEach(function (w) {
      if (w.status === "bought" || w.status === "gaveup") return; var s = wishState(w);
      add("w" + w.id + "-" + s.ready.replace(/-/g, ""), ntAt(s.ready, N.tm.wish), { title: "🧊 냉장고 숙성 완료", tags: ["ice_cube"], priority: 3,
        message: (sa ? "‘" + w.name + "’ (" + won(w.price || 0) + ")" : "냉장고 속 물건 하나가") + " 다 익었어요. 지금도 정말 갖고 싶어요?", actions: [ntBtn(N, "살래요", "wish:buy:" + w.id), ntBtn(N, "놓아줄래요", "wish:let:" + w.id)] });
    });
    if (P.fixed) {
      var G = {}, s0 = nowS;
      if (s0 && s0.isCurrent) (s0.fixed || []).forEach(function (f) { if (f.actual || f.sav || !f.at) return; var p = keyParts(TODAY), k = dkey(p.y, p.m, f.at); if (k > TODAY) (G[k] = G[k] || []).push([f.name, f.amount]); });
      upcoming(nowS).forEach(function (u) { if (u.k > TODAY) (G[u.k] = G[u.k] || []).push([u.n, u.amt]); });
      Object.keys(G).forEach(function (k) { var L = G[k], tot = L.reduce(function (a, x) { return a + (x[1] || 0); }, 0);
        add("fx" + k.replace(/-/g, ""), ntAt(addDays(k, -1), N.tm.fixed), { title: "📌 내일 빠져나가요", tags: ["pushpin"], priority: 3,
          message: (sa ? L.slice(0, 2).map(function (x) { return x[0] + " " + won(x[1]); }).join(", ") + (L.length > 2 ? " 외 " + (L.length - 2) + "건, 합계 " + won(tot) : "") : "고정비와 정기 결제 " + L.length + "건") + "\n통장 잔고 미리 확인해요. 잔고 부족 수수료는 제일 아까운 돈이에요 🐶" });
      });
    }
    if (P.sunday) { var sun = day((7 - dow(TODAY)) % 7), mon = mondayOf(sun); if (!svLoad()[mon]) add("sv" + sun.replace(/-/g, ""), ntAt(sun, N.tm.sunday), { title: "👍 일요일 TOP3 심사", tags: ["scales"], priority: 3, message: "이번 주 큰 지출 3개, 잘 썼는지 아까웠는지 30초만 골라 줘요. 꼬집이가 기억해 둘게요 🐶" }); }
    if (P.night) { var R = remind(), h = R.on ? R.h : 21, m = R.on ? R.m : 0; [0, 1, 2].forEach(function (n) { var k = day(n);
      if (n === 0 && (!noRecordToday() || LS.get("pp-remind-x") === TODAY)) return;
      add("nt" + k.replace(/-/g, ""), ntAt(k, h, m), { title: "🌙 오늘 쓴 돈 있어요?", tags: ["crescent_moon"], priority: 3, message: "아직 오늘 기록이 없어요. 정말 안 썼다면 버튼 하나로 무지출 ✓\n(이미 메모에 적었다면 무시해요)", actions: [ntBtn(N, "무지출 맞아", "zero:" + k), ntBtn(N, "썼어, 이따 적을게", "later:" + k)] });
    }); }
    if (P.devil && (typeof saveOn !== "function" || saveOn())) { var k2 = day(2), hh = 12 + parseInt(ntHash(k2 + N.topic), 36) % 10;
      add("dv" + k2.replace(/-/g, ""), ntAt(k2, hh, 13), { title: "😈 악마 출장 왔어요", tags: ["smiling_imp"], priority: 3, message: NT_DEVIL[parseInt(ntHash(k2), 36) % NT_DEVIL.length] }); }
    if (P.report) { var p2 = keyParts(TODAY), last = dkey(p2.y, p2.m, dIn(p2.y, p2.m)), s1 = nowS;
      add("me" + last.replace(/-/g, ""), ntAt(last, 21), { title: "🏆 이번 달 마지막 날", tags: ["trophy"], priority: 3, message: (sa && s1 && s1.isCurrent ? "오늘 아침까지 쓴 돈 " + won(s1.total || 0) + ".\n" : "") + "자정 전에 월말 결산 보고 다음 달 봉투 준비해요 ✉️" }); }
    if (P.pinch) { var lim2 = now + 24 * 3600e3, ats = Object.keys(W).map(function (x) { return W[x].at; });
      [0, 1].forEach(function (n) { var k = day(n); for (var i = 0; i <= 30; i++) {
        var j = i === 0 || i === 30 ? 0 : parseInt(ntHash(k + ":" + i + N.topic), 36) % 9, mn = 420 + 30 * i + j, QW = qtWin();
        if (i === 0) mn = QW.s * 60; else if (i === 30) mn = QW.e * 60; else if (mn < QW.s * 60 + 30 || mn > QW.e * 60 - 30) continue;   // 🌙 조용한 시간
        var at = ntAt(k, Math.floor(mn / 60), mn % 60);
        if (at > lim2 || ats.some(function (t) { return Math.abs(t - at) < 10 * 60e3; })) continue;
        if (i !== 30 && (nagLv() === 1 ? i % 4 : nagLv() === 2 ? i % 2 : 0)) continue;
        if (LS.get("pp-off") === k) continue;   // 😴 꼬집이 휴무일   // 🌶️ 순한 맛 2시간, 보통 맛 1시간, 매운 맛 30분
        var hr = Math.floor(mn / 60), pool = i === 0 ? NT_PINCH.first : i === 30 ? NT_PINCH.last : NT_PINCH[hr < 11 ? "am" : hr < 14 ? "lunch" : hr < 18 ? "pm" : hr < 21 ? "eve" : "night"];
        add("pz" + k.replace(/-/g, "") + (i < 10 ? "0" : "") + i, at, { title: "🐶 꼬집이", tags: ["dog"], priority: 3, message: pool[(parseInt(ntHash(k + N.topic), 36) + i) % pool.length] });
      } }); }
    return W;
  }
  var NT_BUSY = 0, NT_T = 0;
  function ntSync(force) {
    if (!ntOn() || NT_BUSY || !navigator.onLine) return Promise.resolve();
    var N = ntLoad(), W = ntWant(N), now = Date.now(), S = N.sched, ops = [];
    Object.keys(S).forEach(function (k) { var o = S[k]; if (o.at < now) { delete S[k]; return; } if (!W[k] || force) ops.push(["del", k, o.seq]); });
    Object.keys(W).forEach(function (k) {
      var w = W[k], hs = ntHash(JSON.stringify(w)), o = S[k];
      if (o && o.h === hs && !force) return;
      if (o && !force) ops.push(["del", k, o.seq]);
      ops.push(["add", k, w, hs]);
    });
    if (!ops.length) { ntSave(N); return Promise.resolve(); }
    NT_BUSY = 1; var fail = 0;
    var run = ops.reduce(function (pr, op) {
      return pr.then(function () {
        if (fail) return;
        if (op[0] === "del") return ntDel(N, op[2]).then(function (ok) { if (ok) delete S[op[1]]; else fail = 1; });
        var w = op[2], seq = "pp" + op[1] + op[3];
        var body = { title: w.title, message: w.message, tags: w.tags, priority: w.priority, delay: String(Math.round(w.at / 1000)), sequence_id: seq };
        if (w.actions) body.actions = w.actions;
        if (!IS_IOS) body.click = location.origin + location.pathname;
        return ntPost(N, body).then(function () { S[op[1]] = { at: w.at, h: op[3], seq: seq }; }).catch(function () { fail = 1; });
      });
    }, Promise.resolve());
    return run.then(function () { NT_BUSY = 0; N.syncAt = now; N.err = fail ? 1 : 0; ntSave(N); });
  }
  function ntSoon() { clearTimeout(NT_T); NT_T = setTimeout(function () { ntSync(); }, 2500); }
  // 즉시 보내는 알림 (비상금 눈금 돌파)
  function ntEfCheck() {
    if (!ntOn()) return; var N = ntLoad(); if (!N.prefs.report) return;
    var E = efLoad(), mo = efBase(), lv = Math.min(E.months || 3, Math.floor(efBal() / mo));
    if (N.efLv == null || lv < N.efLv) { N.efLv = lv; ntSave(N); return; }
    if (lv > N.efLv) { N.efLv = lv; ntSave(N); var full = lv >= (E.months || 3);
      ntPost(N, { title: full ? "🛟 비상금 워터탱크 가득!" : "🛟 비상금 " + lv + "개월치 돌파!", tags: ["tada"], priority: 3, message: full ? "생활비 " + lv + "개월치가 모였어요. 이제 급할 땐 카드론 말고 여기서 꺼내 써요 🎉" : "급할 때 버틸 수 있는 시간이 " + lv + "개월이 됐어요. 물고기가 좋아해요 🐟" }).catch(function () {}); }
  }
  // 받는 토픽(-in): 알림 버튼 응답, 카드 문자
  var NT_POLL = 0;
  function ntInbox() { return ls("pp-ntfy-inbox", []) || []; }
  function ntPoll() {
    if (!ntOn() || !navigator.onLine || Date.now() - NT_POLL < 45e3) return; NT_POLL = Date.now();
    var N = ntLoad(), since = N.inId || "12h";
    fetch(N.server + "/" + N.topic + "-in/json?poll=1&since=" + encodeURIComponent(since), { headers: ntHdr(N) }).then(function (r) { if (!r.ok) throw 0; return r.text(); }).then(function (txt) {
      var L = txt.split("\n").map(function (x) { try { return JSON.parse(x); } catch (e) { return null; } }).filter(function (m) { return m && m.event === "message" && m.id; });
      if (!L.length) return; var N2 = ntLoad(); N2.inId = L[L.length - 1].id; ntSave(N2);
      var box = ntInbox(), seen = {}, did = [], acts = [];
      box.forEach(function (x) { seen[x.id] = 1; });
      L.forEach(function (m) {
        var t = String(m.message || "").trim(), a = t.match(/^(zero|later):(\d{4}-\d\d-\d\d)$/), w = t.match(/^wish:(buy|let):(\d+)$/);
        if (a) acts.push(a); else if (w) acts.push(w);
        else if (N2.prefs.sms && !seen[m.id] && payIs(t)) { box.push({ id: m.id, t: t.slice(0, 500), ts: m.time || 0 }); did.push(1); }
      });
      if (did.length) lsSet("pp-ntfy-inbox", box.slice(-30));
      ntApply(acts, did.length);
    }).catch(function () {});
  }
  function ntApply(acts, nSms) {
    var msg = [], wishOpen = null;
    acts.forEach(function (a) {
      if (a[1] === "zero") { if (a[2] === TODAY) { if (noRecordToday()) { LS.set("pp-remind-x", TODAY); zeroConfirm([TODAY]); msg.push("🌱 알림에서 ‘무지출 맞아’를 눌렀어요. 오늘은 무지출!"); } } else msg.push("🌱 " + (+a[2].slice(5, 7)) + "/" + (+a[2].slice(8)) + " 무지출 응답 받았어요"); }
      else if (a[1] === "later") msg.push("✍️ " + (a[2] === TODAY ? "오늘" : (+a[2].slice(5, 7)) + "/" + (+a[2].slice(8))) + " 쓴 돈, 지금 적어 볼까요?");
      else if (a[1] === "buy" || a[1] === "let") wishOpen = a;
    });
    if (nSms) msg.unshift("📩 카드 문자 " + nSms + "건이 도착했어요. 홈에서 하나씩 확인해요");
    if (msg.length || wishOpen) { if (typeof renderApp === "function") renderApp(); ntSoon(); }
    if (msg.length) setTimeout(function () { toast(msg.join("\n")); }, 900);
    if (wishOpen) setTimeout(function () {
      var w = (typeof WISH !== "undefined" ? WISH : []).filter(function (x) { return String(x.id) === wishOpen[2]; })[0];
      if (!w || w.status === "bought" || w.status === "gaveup") return;
      openWish(w.id); setTimeout(function () { toast(wishOpen[1] === "buy" ? "🛍️ 알림에서 ‘살래요’를 눌렀어요. 아래에서 한 번 더 확인하고 결정해요" : "🍃 알림에서 ‘놓아줄래요’를 눌렀어요. 아래에서 확정하면 아낀 돈이 워터탱크로 가요"); }, 500);
    }, msg.length ? 2600 : 900);
  }
  var NT_CUR = null;
  function ntboxHTML() {
    var B = ntInbox(); if (!B.length || !ntOn()) return "";
    return '<div class="card px-ntb"><div class="px-h"><b>📩 카드 문자 ' + B.length + '건</b><small>단축어로 받은 결제 문자예요. 하나씩 확인하고 기록해요</small></div>' + B.slice(0, 5).map(function (x) {
      var r = payParse(x.t) || {}, d = x.ts ? new Date(x.ts * 1000) : null;
      return '<div class="px-ntrow"><span><b>' + (r.amt ? won(r.amt) : "금액 확인") + "</b><small>" + esc(r.shop || r.card || "") + (d ? ", " + (d.getMonth() + 1) + "/" + d.getDate() + " " + pad2(d.getHours()) + ":" + pad2(d.getMinutes()) : "") + (r.cancel ? ", 취소" : "") + '</small></span><button class="px-mini" data-px="ntrec" data-v="' + esc(x.id) + '">기록</button><button class="px-mini px-ntx" data-px="ntdrop" data-v="' + esc(x.id) + '" aria-label="버리기">✕</button></div>';
    }).join("") + (B.length > 5 ? '<small class="px-hint">외 ' + (B.length - 5) + "건</small>" : "") + "</div>";
  }
  function ntDrop(id) { lsSet("pp-ntfy-inbox", ntInbox().filter(function (x) { return x.id !== id; })); }
  function ntSheet() {
    var N = ntLoad(), url = N.server + "/" + N.topic, inUrl = url + "-in";
    sheet('<div class="title" style="font-size:20px">📣 폰 알림 (ntfy)</div><p class="px-sub">앱을 닫아 둬도 <b>ntfy 앱</b>으로 알림이 와요. 앱을 열 때마다 앞으로 3일 치 알림을 예약해요.</p>' +
      '<label class="px-tg"><span>알림 켜기</span><input type="checkbox" id="ntOn"' + (N.on ? " checked" : "") + "></label>" +
      '<div class="px-fl">1. ntfy 앱 → <b>＋</b> → 아래 토픽 이름으로 구독</div><div class="px-ntk"><code id="ntTopic">' + esc(N.topic) + '</code><button class="px-mini" data-px="ntcopy" data-v="' + esc(N.topic) + '">복사</button></div>' +
      '<p class="px-hint">' + (N.server === "https://ntfy.sh" ? "서버는 기본(ntfy.sh) 그대로 두면 돼요. " : "서버: " + esc(N.server) + ", ") + '토픽 이름은 비밀번호처럼 다뤄요. 아는 사람은 누구나 알림을 볼 수 있어요.</p>' +
      '<div class="px-fl">2. 받을 알림</div>' + NT_PREF.map(function (p) { return '<label class="px-tg" for="ntp_' + p[0] + '"><span>' + p[1] + "<small>" + p[2] + "</small></span>" + (N.tm[p[0]] != null ? '<select class="nt-tm" data-ntt="' + p[0] + '" aria-label="' + p[1].replace(/^\S+ /, "") + ' 시간">' + (function () { var o = ""; for (var hh = 6; hh <= 23; hh++) o += '<option value="' + hh + '"' + (hh === N.tm[p[0]] ? " selected" : "") + ">" + (hh < 12 ? "오전 " + hh : "오후 " + (hh === 12 ? 12 : hh - 12)) + "시</option>"; return o; })() + "</select>" : "") + '<input type="checkbox" id="ntp_' + p[0] + '" data-ntp="' + p[0] + '"' + (N.prefs[p[0]] ? " checked" : "") + "></label>"; }).join("") +
      '<label class="px-tg"><span>알림에 금액과 이름 보이기<small>끄면 ‘고정비 2건’처럼만 보여요 (잠금화면 보호)</small></span><input type="checkbox" id="ntAmt"' + (N.showAmt ? " checked" : "") + "></label>" +
      '<details class="px-ntd"><summary>💳 카드 문자 자동으로 받기 (아이폰 단축어)</summary><ol><li>단축어 앱 → <b>자동화</b> → ＋ → <b>메시지</b></li><li>보낸 사람: 카드사 번호, 메시지 포함: <b>승인</b>, <b>즉시 실행</b></li><li>동작 <b>URL 콘텐츠 가져오기</b>: URL에 아래 주소, 방법 <b>POST</b>, 본문 <b>파일</b> → <b>단축어 입력</b>(메시지 내용)</li></ol>' +
      '<div class="px-ntk"><code>' + esc(inUrl) + '</code><button class="px-mini" data-px="ntcopy" data-v="' + esc(inUrl) + '">복사</button></div>' +
      '<p class="px-hint">⚠️ 받는 토픽(-in)은 구독하지 마세요. 문자는 서버에 12시간만 보관돼요. 그 안에 앱을 한 번 열면 홈에 쌓여요. 금액/가게 이름이 ntfy.sh 서버를 거쳐요. 더 안전하게 하려면 토큰을 쓰거나 직접 서버를 운영해요.</p></details>' +
      '<details class="px-ntd"><summary>⚙️ 고급 (서버, 토큰, 토픽)</summary><input id="ntSrv" class="px-in" autocomplete="off" placeholder="https://ntfy.sh" value="' + esc(N.server) + '"><input id="ntTok" class="px-in" type="password" autocomplete="off" placeholder="액세스 토큰 (tk_… 선택)" value="' + esc(N.token || "") + '">' +
      '<button class="px-ghost" data-px="ntnew">🔄 토픽 새로 만들기 (예전 토픽 버리기)</button></details>' +
      '<button class="px-primary" data-px="ntsave">저장하고 예약하기</button><button class="px-ghost" data-px="nttest">📨 테스트 알림 보내기</button>' +
      (N.syncAt ? '<p class="px-hint" style="text-align:center">' + (N.err ? "⚠️ 지난번 예약 중 일부가 실패했어요. 앱을 다시 열면 재시도해요" : "✅ 예약된 알림 " + Object.keys(N.sched).length + "개") + "</p>" : "") + closeBtn());
  }
  function ntRead(N) {
    var on = document.getElementById("ntOn"); if (!on) return N;
    N.on = on.checked ? 1 : 0; N.showAmt = document.getElementById("ntAmt").checked ? 1 : 0;
    document.querySelectorAll("[data-ntp]").forEach(function (x) { N.prefs[x.getAttribute("data-ntp")] = x.checked ? 1 : 0; }); document.querySelectorAll("[data-ntt]").forEach(function (x) { N.tm[x.getAttribute("data-ntt")] = +x.value; });
    var sv = (document.getElementById("ntSrv").value || "").trim().replace(/\/+$/, ""); if (/^https:\/\/[^\s/]+/.test(sv)) N.server = sv;
    N.token = (document.getElementById("ntTok").value || "").trim();
    return N;
  }
  function ntCancelAll(N) { return Promise.all(Object.keys(N.sched || {}).map(function (k) { return ntDel(N, N.sched[k].seq); })).then(function () { N.sched = {}; }); }
  function ntAction(a, v) {
    if (a === "ntfy") { ntSheet(); return; }
    if (a === "ntcopy") { (navigator.clipboard ? navigator.clipboard.writeText(v) : Promise.reject()).then(function () { toast("📋 복사했어요"); }).catch(function () { toast(v); }); return; }
    if (a === "ntsave") {
      var old = ntLoad(), N = ntRead(ntLoad()), chg = old.server !== N.server || old.token !== N.token;
      var go = function () { ntSave(N); closeSheet(); if (!N.on) { toast("🔕 폰 알림을 껐어요"); return; }
        if (N.efLv == null) { N.efLv = Math.min(efLoad().months || 3, Math.floor(efBal() / efBase())); ntSave(N); }
        toast("📣 예약하는 중…"); ntSync().then(function () { var M = ntLoad(); toast(M.err ? "⚠️ 일부 예약이 실패했어요. 토픽/서버를 확인하거나 잠시 뒤 다시 열어 주세요" : "📣 알림 " + Object.keys(M.sched).length + "개를 예약했어요. ntfy 앱에서 이 토픽을 구독했는지 확인해요"); }); };
      if ((!N.on || chg) && Object.keys(old.sched || {}).length) ntCancelAll(old).then(function () { N.sched = {}; go(); }); else go();
      return;
    }
    if (a === "nttest") { var T = ntRead(ntLoad()); ntSave(T);
      ntPost(T, { title: "🐷 Pinch Pennies 연결됐어요!", message: "이 알림이 보이면 성공이에요. 이제 꼬집이가 폰으로도 잔소리할게요 🐶", tags: ["pig"], priority: 3, actions: [ntBtn(T, "무지출 맞아", "zero:" + TODAY)] })
        .then(function () { toast("📨 보냈어요. ntfy 앱에 안 오면 토픽을 구독했는지 확인해요"); }).catch(function (e) { toast("⚠️ 보내기 실패 (" + (e && e.message || "네트워크") + "), 잠시 뒤 다시 해 봐요"); }); return; }
    if (a === "ntnew") { var O = ntLoad(); ntCancelAll(O).then(function () { O.topic = "pp-" + ntRand(22); O.inId = ""; ntSave(O); ntSheet(); toast("🔄 새 토픽을 만들었어요. ntfy 앱에서 다시 구독해요"); }); return; }
    if (a === "ntrec") { var x = ntInbox().filter(function (y) { return y.id === v; })[0]; if (!x) return; NT_CUR = v; payOpen(x.t); var r = payParse(x.t); if (!r || r.cancel) { ntDrop(v); NT_CUR = null; renderApp(); } return; }
    if (a === "ntdrop") { var id = v, keep = ntInbox(); ntDrop(id); renderApp(); toastAction("🗑️ 문자 1건을 버렸어요", "되돌리기", function () { lsSet("pp-ntfy-inbox", keep); renderApp(); }, 4000); return; }
  }
  function ntPaid() { if (NT_CUR) { ntDrop(NT_CUR); NT_CUR = null; } }
  function ntWake() { if (!ntOn()) return; ntPoll(); ntEfCheck(); ntSoon(); }
  setTimeout(ntWake, 2200);
  document.addEventListener("visibilitychange", function () { if (!document.hidden) ntWake(); });
  window.addEventListener("online", ntWake);

  // ───────── 🧭 처음 사용 가이드 ─────────
  // 꼬집이가 한 번에 하나씩 미션을 줘요. 설명은 짧게, 직접 해 보면 다음 단계로. 가이드 중엔 악마/카드 뽑기가 안 나와요.
  var GD_STEPS = [
    { id: "hi", t: "🐶 안녕하세요, 꼬집이예요", b: "돈이 새는 곳을 같이 꼬집어 볼게요. 한 번에 하나씩, 짧게만 알려 줄게요.", ok: "좋아요" },
    { id: "rec", tab: "home", t: "✍️ 오늘 쓴 돈 하나만 적어 봐요", b: "홈의 ⚡ 빠른 기록에서 카테고리 → 금액 → 기록. 커피 한 잔도 좋아요.", sel: ".px-quick", done: function (G) { return ENTRIES.length > (G.n0 || 0); } },
    { id: "bud", t: "💰 한 달 예산 정하기", b: "예산을 넣으면 하루에 쓸 수 있는 돈을 매일 계산해 줘요. 오른쪽 위 ⚙️에서 넣어 봐요.", sel: '.top [data-act="settings"]', skip: function () { return SET.budget > 0; }, done: function () { return SET.budget > 0; } },
    { id: "wish", t: "🧊 사고 싶은 게 생기면", b: "바로 사지 말고 위시 탭 냉장고에 넣어 둬요. 며칠 식히면 진짜 필요한지 보여요.", sel: '[data-tab="wish"]', done: function () { return st.tab === "wish"; } },
    { id: "wadd", tab: "wish", t: "🧊 냉장고에 하나 넣어 볼래요?", b: "요즘 눈에 밟히는 물건 아무거나. 나중에 지워도 돼요.", sel: '[data-act="wishadd"]', ok: "구경만 할게요", done: function (G) { return WISH.length > (G.w0 || 0); } },
    { id: "ana", t: "📊 돈이 어디서 새는지", b: "기록이 쌓이면 분석 탭이 범인을 찾아 줘요. 한번 눌러 봐요.", sel: '[data-tab="analysis"]', done: function () { return st.tab === "analysis"; } },
    { id: "chal", t: "🌱 놀면서 아끼기", b: "챌린지 탭엔 무지출 챌린지랑 보드게임 ‘티끌 타운’이 있어요. 구경 가 봐요.", sel: '[data-tab="challenge"]', done: function () { return st.tab === "challenge"; } },
    { id: "ntfy", t: "📣 앱을 닫아도 꼬집이가", b: "폰 알림을 켜면 아침마다 오늘 쓸 돈을 알려 주고, 가끔 잔소리도 해요. 설정 → 📣 폰 알림.", ok: "나중에 할래요", go: "지금 켜 볼래요" },
    { id: "end", t: "🎉 기본은 여기까지!", b: "나머지는 쓰다 보면 하나씩 발견할 거예요. 이제 악마들도 슬슬 나타나요… 😈 보이면 눌러서 쫓아내요.", ok: "알겠어요" }
  ];
  function gdLoad() { return ls("pp-guide", null); }
  function gdSave(G) { if (!BOOT.demo) LS.set("pp-guide", JSON.stringify(G)); }
  function gdActive() { var G = gdLoad(); return !!(G && G.on && !BOOT.demo); }
  var GD_T = 0, GD_CHEER = 0;
  function gdStart(i) { var G = { on: 1, i: i || 0 }; gdPrep(G); gdSave(G); gdTick(); clearInterval(GD_T); GD_T = setInterval(gdTick, 900); }
  function gdPrep(G) { G.n0 = ENTRIES.length; G.w0 = typeof WISH !== "undefined" ? WISH.length : 0; }
  function gdNext(G, cheer) {
    G.i++; while (G.i < GD_STEPS.length && GD_STEPS[G.i].skip && GD_STEPS[G.i].skip()) G.i++;
    gdPrep(G); gdSave(G);
    if (G.i >= GD_STEPS.length) return gdEnd();
    if (cheer) { GD_CHEER = Date.now(); gdDraw(G, "멍! 잘했어요 👏"); setTimeout(gdTick, 1300); } else gdTick();
  }
  function gdEnd(quiet) {
    lsSet("pp-guide", { on: 0, done: TODAY }); clearInterval(GD_T); document.body.classList.remove("guide-on");
    var el = document.getElementById("ppguide"); if (el) el.remove(); gdSpot(null);
    if (window.ppWdSchedule) window.ppWdSchedule(90000);
    try { var W = JSON.parse(LS.get("pp-wander") || "{}") || {}; W.next = Date.now() + 90000; LS.set("pp-wander", JSON.stringify(W)); } catch (e) {}
    if (quiet) toast("🧭 가이드를 껐어요. 설정에서 언제든 다시 볼 수 있어요");
  }
  function gdSpot(sel) {
    document.querySelectorAll(".gd-spot").forEach(function (x) { if (!sel || !x.matches(sel)) x.classList.remove("gd-spot"); });
    if (!sel) return null; var L = document.querySelectorAll(sel); L.forEach(function (t) { t.classList.add("gd-spot"); }); return L[L.length - 1] || null;
  }
  function gdDraw(G, cheer) {
    var S = GD_STEPS[G.i], el = document.getElementById("ppguide");
    if (!el) { el = document.createElement("div"); el.id = "ppguide"; el.setAttribute("role", "dialog"); el.setAttribute("aria-label", "처음 사용 가이드"); document.body.appendChild(el); }
    var key = G.i + "|" + (cheer || "") + "|" + st.tab; if (el.dataset.k === key) return; el.dataset.k = key;
    var needTab = S.tab && st.tab !== S.tab;
    el.className = cheer ? "cheer" : "";
    el.innerHTML = '<span class="gd-dog">🐶</span><div class="gd-box"><div class="gd-top"><small>' + GD_STEPS.length + "단계 중 " + GD_STEPS.slice(0, G.i + 1).length + "단계" + '</small><button class="gd-x" data-px="gdoff" aria-label="가이드 끄기">✕</button></div>' +
      (cheer ? "<b>" + cheer + "</b>" : "<b>" + S.t + "</b><p>" + (needTab ? "먼저 아래 <em>" + { home: "홈", wish: "위시" }[S.tab] + "</em> 탭으로 가요. " : "") + S.b + "</p>" +
      (S.ok || S.go ? '<div class="gd-btns">' + (S.go ? '<button class="gd-go" data-px="gdgo">' + S.go + "</button>" : "") + (S.ok ? '<button class="' + (S.done ? "gd-skip" : "gd-go") + '" data-px="gdok">' + S.ok + "</button>" : "") + "</div>" : '<div class="gd-btns"><button class="gd-skip" data-px="gdok">이건 건너뛸래요</button></div>')) + "</div>";
  }
  function gdTick() {
    var G = gdLoad(); if (!G || !G.on || BOOT.demo) { clearInterval(GD_T); document.body.classList.remove("guide-on"); return; }
    document.body.classList.add("guide-on");
    if (!PARSED || Date.now() - GD_CHEER < 1200) return;
    var S = GD_STEPS[G.i]; if (!S) return gdEnd();
    if (S.done && S.done(G)) return gdNext(G, 1);
    gdDraw(G);
    var nv = document.getElementById("tabs"); if (nv) document.body.style.setProperty("--gdb", Math.max(16, innerHeight - nv.getBoundingClientRect().top + 10) + "px");
    var el = document.getElementById("ppguide"), cover = document.body.classList.contains("sheet-open") || document.body.classList.contains("town-open");
    el.classList.toggle("hide", cover);
    var sel = S.tab && st.tab !== S.tab ? '[data-tab="' + S.tab + '"]' : S.sel || null, t = cover ? gdSpot(null) : gdSpot(sel);
    if (t && G.sc !== G.i + sel) { G.sc = G.i + sel; gdSave(G); var r = t.getBoundingClientRect(); if (r.top < 60 || r.bottom > innerHeight - 220) t.scrollIntoView({ behavior: "smooth", block: "center" }); }
  }
  function gdAction(a) {
    var G = gdLoad(); if (!G) return;
    if (a === "gdoff") { gdEnd(1); return; }
    if (a === "gdgo") { gdNext(G, 0); setTimeout(ntSheet, 200); return; }
    if (a === "gdok") gdNext(G, 0);
  }
  // 새로 시작한 사람(기록 3건 이하)에게만 자동으로, 예전부터 쓰던 사람은 설정에서 볼 수 있어요
  (function () {
    if (BOOT.demo || !PARSED) return;
    var G = gdLoad();
    if (!G) { if (ENTRIES.length <= 3) gdStart(0); else lsSet("pp-guide", { on: 0, old: 1 }); }
    else if (G.on) { GD_T = setInterval(gdTick, 900); setTimeout(gdTick, 600); }
  })();

  // ───────── 🏅 기록 명언 황금 명판 ─────────
  var QT = [
    ["독서는 풍부한 사람을, 토론은 준비된 사람을, 쓰기는 정확한 사람을 만든다.", "프랜시스 베이컨", "「학문에 대하여」"],
    ["아는 것이 힘이다.", "프랜시스 베이컨", "『성스러운 명상』"],
    ["측정해서 숫자로 나타낼 수 있을 때, 비로소 그것에 대해 무언가를 안다고 할 수 있다.", "켈빈 경", "1883년 강연"],
    ["한 줄도 긋지 않고 보내는 날은 없게 하라.", "화가 아펠레스", "플리니우스 『박물지』"],
    ["가장 흐린 잉크가 가장 좋은 기억보다 낫다.", "중국 속담", "好記性不如爛筆頭"],
    ["둔한 붓이 총명한 머리를 이긴다.", "옛말", "鈍筆勝聰"],
    ["말은 날아가고, 글은 남는다.", "라틴어 격언", "Verba volant, scripta manent"],
    ["죽자마자 잊히고 싶지 않다면, 읽을 가치가 있는 글을 쓰거나 쓸 가치가 있는 일을 하라.", "벤저민 프랭클린", "『가난한 리처드의 달력』"],
    ["덕목마다 한 쪽씩 작은 수첩을 만들어, 매일 어긴 것을 표시했다.", "벤저민 프랭클린", "『자서전』"],
    ["생각보다 결점이 훨씬 많아 놀랐지만, 그것이 줄어드는 걸 보는 기쁨이 있었다.", "벤저민 프랭클린", "『자서전』"],
    ["종이는 사람보다 참을성이 많다.", "안네 프랑크", "『안네의 일기』"],
    ["글을 쓰면 모든 걸 털어 낼 수 있다. 슬픔은 사라지고 용기가 다시 태어난다.", "안네 프랑크", "『안네의 일기』"],
    ["나는 일기 없이는 여행하지 않는다. 기차에서 읽을 자극적인 게 늘 있어야 하니까.", "오스카 와일드", "『진지함의 중요성』"],
    ["나는 내가 무엇을 생각하는지 알아내기 위해 쓴다.", "조앤 디디온", "「나는 왜 쓰는가」"],
    ["나였다는 게 어떤 것이었는지 기억하라. 그것이 늘 핵심이다.", "조앤 디디온", "「노트 쓰기에 대하여」"],
    ["내가 말한 것을 보기 전에 내가 무엇을 생각하는지 어떻게 알겠는가?", "E. M. 포스터", "『소설의 이해』"],
    ["나 자신이 내 책의 재료다.", "몽테뉴", "『수상록』 서문"],
    ["이 편지가 길어진 건 짧게 쓸 시간이 없었기 때문입니다.", "파스칼", "『시골 친구에게 보내는 편지』"],
    ["책은 우리 안의 얼어붙은 바다를 깨는 도끼여야 한다.", "프란츠 카프카", "오스카 폴락에게 보낸 편지"],
    ["가장 무서운 순간은 언제나 시작하기 바로 직전이다.", "스티븐 킹", "『유혹하는 글쓰기』"],
    ["하루를 어떻게 보내느냐가 곧 삶을 어떻게 보내느냐다.", "애니 딜러드", "『작가살이』"],
    ["좋은 날은 모자라지 않다. 얻기 어려운 건 좋은 삶이다.", "애니 딜러드", "『작가살이』"],
    ["작가는 두 번 산다.", "나탈리 골드버그", "『뼛속까지 내려가서 써라』"],
    ["좋은 산문은 유리창과 같다.", "조지 오웰", "「나는 왜 쓰는가」"],
    ["당신에게 쓰라고 명하는 이유를 찾아, 당신 안으로 들어가십시오.", "라이너 마리아 릴케", "『젊은 시인에게 보내는 편지』"],
    ["이 노트는 내 생각의 기록이 아니다. 이 노트가 곧 내 생각이다.", "리처드 파인만", "찰스 와이너와의 대화"],
    ["내 생각과 반대되는 사실을 만나면 즉시 메모했다. 그런 것일수록 기억에서 쉽게 빠져나가니까.", "찰스 다윈", "『자서전』"],
    ["삶은 산 것이 아니라 기억하는 것, 그리고 이야기하기 위해 어떻게 기억하느냐다.", "가브리엘 가르시아 마르케스", "『이야기하기 위해 살다』"],
    ["권력에 맞선 인간의 싸움은 망각에 맞선 기억의 싸움이다.", "밀란 쿤데라", "『웃음과 망각의 책』"],
    ["살아 보지도 않고 쓰려고 앉는 것은 얼마나 헛된가.", "헨리 데이비드 소로", "『일기』"],
    ["인간이 한 일이 세월 속에 잊히지 않도록 이 탐구를 기록한다.", "헤로도토스", "『역사』 첫머리"],
    ["이 기록은 한때의 박수를 위한 것이 아니라 영원한 재산으로 남기 위한 것이다.", "투키디데스", "『펠로폰네소스 전쟁사』"],
    ["역사는 시대의 증인이요, 진실의 빛이요, 기억의 생명이요, 삶의 스승이다.", "키케로", "『웅변가론』"],
    ["태어나기 전에 일어난 일을 모르는 것은 영원히 아이로 남는 것이다.", "키케로", "『웅변가』"],
    ["과거를 기억하지 못하는 자는 그것을 되풀이할 운명이다.", "조지 산타야나", "『이성의 삶』"],
    ["하늘과 사람의 관계를 탐구하고, 옛날과 지금의 변화를 꿰뚫어, 일가의 말을 이루고자 했다.", "사마천", "「보임안서」"],
    ["지나간 것은 서막이다.", "셰익스피어", "『템페스트』"],
    ["삶은 뒤돌아볼 때만 이해되지만, 앞을 향해 살아야 한다.", "쇠렌 키르케고르", "『일기』"],
    ["앞을 보며 점을 이을 수는 없다. 뒤돌아볼 때만 이을 수 있다.", "스티브 잡스", "2005 스탠퍼드 졸업 연설"],
    ["내가 더 멀리 보았다면, 거인들의 어깨 위에 서 있었기 때문이다.", "아이작 뉴턴", "로버트 훅에게 보낸 편지"],
    ["옛것을 익혀 새것을 안다.", "공자", "『논어』 溫故知新"],
    ["성찰하지 않는 삶은 살 가치가 없다.", "소크라테스", "플라톤 『변론』"],
    ["너 자신을 알라.", "델포이 신전의 격언", "γνῶθι σεαυτόν"],
    ["나는 하루에 세 번 나 자신을 돌아본다.", "증자", "『논어』 吾日三省吾身"],
    ["배우기만 하고 생각하지 않으면 얻는 게 없고, 생각만 하고 배우지 않으면 위태롭다.", "공자", "『논어』"],
    ["잘못하고도 고치지 않는 것, 이것을 잘못이라 한다.", "공자", "『논어』 過而不改"],
    ["아는 것을 안다 하고 모르는 것을 모른다 하는 것, 이것이 아는 것이다.", "공자", "『논어』"],
    ["배우고 때때로 익히면 또한 기쁘지 아니한가.", "공자", "『논어』 學而時習之"],
    ["군자는 말은 어눌하게, 행동은 민첩하게 하고자 한다.", "공자", "『논어』 訥言敏行"],
    ["산을 쌓다가 한 삼태기가 모자라 멈춰도, 멈춘 것은 나다.", "공자", "『논어』"],
    ["남을 아는 자는 지혜롭고, 자신을 아는 자는 밝다.", "노자", "『도덕경』 33장"],
    ["첫째 원칙은 자신을 속이지 않는 것이다. 그리고 가장 속이기 쉬운 사람이 자신이다.", "리처드 파인만", "「화물 숭배 과학」"],
    ["나를 알고 적을 알면 백 번 싸워도 위태롭지 않다.", "손자", "『손자병법』 知彼知己"],
    ["진실로 하루가 새로워지려면, 날마다 새롭게 하고 또 날마다 새롭게 하라.", "탕왕의 세숫대야 글", "『대학』 日日新"],
    ["우리 힘으로 할 수 있는 것이 있고, 할 수 없는 것이 있다.", "에픽테토스", "『엥케이리디온』"],
    ["좋은 사람이 어떤 사람인지 논하며 시간을 보내지 말고, 그런 사람이 되어라.", "마르쿠스 아우렐리우스", "『명상록』"],
    ["인생의 모든 행동을 마지막 행동인 것처럼 하라.", "마르쿠스 아우렐리우스", "『명상록』"],
    ["성격이 곧 운명이다.", "헤라클레이토스", "단편 119"],
    ["인생에서 그 무엇도 당신이 그것을 생각하는 동안만큼 중요하지는 않다.", "대니얼 카너먼", "『생각에 관한 생각』"],
    ["내 경험은 내가 주의를 기울이기로 한 것이다.", "윌리엄 제임스", "『심리학의 원리』"],
    ["주의는 관대함의 가장 드물고 순수한 형태다.", "시몬 베유", "조 부스케에게 보낸 편지"],
    ["주의를 기울이는 것은 헌신의 시작이다.", "메리 올리버", "『업스트림』"],
    ["말해 봐요, 단 하나뿐인 거칠고 소중한 삶으로 무엇을 할 건가요?", "메리 올리버", "「여름날」"],
    ["정보의 풍요는 주의력의 빈곤을 낳는다.", "허버트 사이먼", "1971년 강연"],
    ["무언가를 세어라.", "아툴 가완디", "『어떻게 일할 것인가』"],
    ["복잡한 상황에서 체크리스트는 도움이 될 뿐 아니라 성공의 필수 조건이다.", "아툴 가완디", "『체크! 체크리스트』"],
    ["세상은 숫자 없이 이해할 수 없다. 그러나 숫자만으로도 이해할 수 없다.", "한스 로슬링", "『팩트풀니스』"],
    ["우리는 목표 수준으로 올라가지 않는다. 시스템 수준으로 떨어진다.", "제임스 클리어", "『아주 작은 습관의 힘』"],
    ["모든 행동은 되고 싶은 사람에게 던지는 한 표다.", "제임스 클리어", "『아주 작은 습관의 힘』"],
    ["습관은 자기 계발의 복리다.", "제임스 클리어", "『아주 작은 습관의 힘』"],
    ["유능한 사람은 일에서 시작하지 않는다. 시간이 실제로 어디로 가는지 알아내는 데서 시작한다.", "피터 드러커", "『자기경영노트』"],
    ["시간은 가장 희소한 자원이다. 시간을 관리하지 못하면 아무것도 관리할 수 없다.", "피터 드러커", "『자기경영노트』"],
    ["계획 자체는 쓸모없지만, 계획하는 일은 전부다.", "드와이트 아이젠하워", "1957년 연설"],
    ["그림쇠와 곱자가 없으면 네모와 원을 그릴 수 없다.", "맹자", "『맹자』 離婁"],
    ["최선은 좋은 것의 적이다.", "볼테르", "「심술궂은 여자」"],
    ["시작이 일의 가장 중요한 부분이다.", "플라톤", "『국가』"],
    ["제비 한 마리가 왔다고 봄이 오는 것은 아니다.", "아리스토텔레스", "『니코마코스 윤리학』"],
    ["천천히 서둘러라.", "아우구스투스", "수에토니우스 『황제 열전』"],
    ["오늘을 붙잡아라.", "호라티우스", "『송가』 Carpe diem"],
    ["물방울이 바위를 뚫는다.", "오비디우스", "『흑해에서 보낸 편지』"],
    ["남이 한 번에 해내면 나는 백 번을 하고, 남이 열 번에 해내면 나는 천 번을 한다.", "자사", "『중용』"],
    ["미루는 것은 시간 도둑이다.", "에드워드 영", "『밤의 상념』"],
    ["잃어버린 시간은 다시 찾을 수 없다.", "벤저민 프랭클린", "『가난한 리처드의 달력』"],
    ["잘 말한 것보다 잘 해낸 것이 낫다.", "벤저민 프랭클린", "『가난한 리처드의 달력』"],
    ["부지런함은 행운의 어머니다.", "벤저민 프랭클린", "『가난한 리처드의 달력』"],
    ["오늘 할 수 있는 일을 내일로 미루지 마라.", "토머스 제퍼슨", "생활 규칙 10가지 (1825년 편지)"],
    ["한창때는 다시 오지 않고, 하루에 새벽은 두 번 오지 않는다. 세월은 사람을 기다리지 않는다.", "도연명", "「잡시」"],
    ["모든 것은 남의 것이고, 오직 시간만이 우리 것이다.", "세네카", "『루킬리우스에게 보낸 편지』"],
    ["우리가 미루는 사이 삶은 지나간다.", "세네카", "『루킬리우스에게 보낸 편지』"],
    ["삶이 짧은 게 아니라, 우리가 많이 낭비하는 것이다.", "세네카", "『인생의 짧음에 대하여』"],
    ["천 리 길도 한 걸음부터.", "노자", "『도덕경』 64장"],
    ["아름드리나무도 털끝 같은 싹에서 자라고, 9층 누대도 흙 한 줌에서 시작한다.", "노자", "『도덕경』 64장"],
    ["반걸음이 쌓이지 않으면 천 리에 이를 수 없다.", "순자", "『순자』 勸學"],
    ["작은 물줄기가 모이지 않으면 강과 바다를 이룰 수 없다.", "순자", "『순자』 勸學"],
    ["새기다 멈추지 않으면 쇠와 돌에도 새길 수 있다.", "순자", "『순자』 勸學"],
    ["천 길 둑도 개미구멍 하나로 무너진다.", "한비자", "『한비자』 喩老"],
    ["작은 것에 조금씩 보태기를 자주 하면, 그 작은 것은 곧 커진다.", "헤시오도스", "『일과 날』"],
    ["물방울이 떨어져 항아리가 가득 찬다.", "붓다", "『법구경』"],
    ["작은 일에 충실한 사람은 큰일에도 충실하다.", "누가복음", "16장 10절"],
    ["조금씩 모으는 자는 재물을 늘린다.", "잠언", "13장 11절"],
    ["게으른 자여, 개미에게 가서 그 하는 것을 보고 지혜를 얻으라.", "잠언", "6장 6절"],
    ["오늘 누군가 그늘에 앉아 있다면, 오래전 누군가 나무를 심었기 때문이다.", "워런 버핏", ""],
    ["티끌 모아 태산.", "속담", ""],
    ["가랑비에 옷 젖는 줄 모른다.", "속담", ""],
    ["낙숫물이 댓돌을 뚫는다.", "속담", ""],
    ["구슬이 서 말이라도 꿰어야 보배.", "속담", ""],
    ["개미 금탑 모으듯.", "속담", ""],
    ["열 번 찍어 안 넘어가는 나무 없다.", "속담", ""],
    ["공든 탑이 무너지랴.", "속담", ""],
    ["돌다리도 두들겨 보고 건너라.", "속담", ""],
    ["소 잃고 외양간 고친다.", "속담", ""],
    ["외상이면 소도 잡아먹는다.", "속담", ""],
    ["곳간에서 인심 난다.", "속담", ""],
    ["습관의 사슬은 너무 약해서 느껴지지 않다가, 끊을 수 없을 만큼 강해진다.", "새뮤얼 존슨", "「테오도르의 환상」"],
    ["작은 지출을 조심하라. 작은 구멍 하나가 큰 배를 가라앉힌다.", "벤저민 프랭클린", "『부자가 되는 길』"],
    ["1페니를 아끼면 2펜스를 번 셈이다.", "벤저민 프랭클린", "『가난한 리처드의 달력』"],
    ["조금씩이 모여 많아진다.", "벤저민 프랭클린", "『가난한 리처드의 달력』"],
    ["빈 자루는 똑바로 서지 못한다.", "벤저민 프랭클린", "『가난한 리처드의 달력』"],
    ["시간은 돈이다.", "벤저민 프랭클린", "「젊은 상인에게 주는 충고」"],
    ["신용은 돈이라는 것을 기억하라.", "벤저민 프랭클린", "「젊은 상인에게 주는 충고」"],
    ["근면은 빚을 갚고, 절망은 빚을 불린다.", "벤저민 프랭클린", "『부자가 되는 길』"],
    ["절약: 남이나 나에게 좋은 일 외에는 쓰지 마라. 즉, 아무것도 낭비하지 마라.", "벤저민 프랭클린", "『자서전』 13가지 덕목"],
    ["연 수입 20파운드에 지출 19파운드 19실링 6펜스면 행복, 지출 20파운드 6펜스면 불행.", "찰스 디킨스", "『데이비드 코퍼필드』"],
    ["어떤 것의 값은, 그것과 바꿔야 하는 삶의 양이다.", "헨리 데이비드 소로", "『월든』"],
    ["우리 삶은 사소한 것들로 낭비된다. 단순하게, 단순하게.", "헨리 데이비드 소로", "『월든』"],
    ["사랑보다, 돈보다, 명예보다 내게 진실을 달라.", "헨리 데이비드 소로", "『월든』"],
    ["바닥에 이르러서 아끼는 것은 너무 늦다.", "세네카", "『루킬리우스에게 보낸 편지』"],
    ["가난한 사람은 적게 가진 사람이 아니라 더 많이 원하는 사람이다.", "세네카", "『루킬리우스에게 보낸 편지』"],
    ["사람들은 절약이 얼마나 큰 수입인지 모른다.", "키케로", "『스토아 철학의 역설』"],
    ["누가 부자인가? 자기 몫에 기뻐하는 사람이다.", "『피르케이 아보트』", "4장 1절"],
    ["만족을 아는 사람이 부유하다.", "노자", "『도덕경』 33장"],
    ["누군가를 부자로 만들고 싶다면, 돈을 더해 주지 말고 욕심을 덜어 주어라.", "에피쿠로스", "단편"],
    ["탑을 세우려면 먼저 앉아서 비용을 계산하지 않겠느냐?", "누가복음", "14장 28절"],
    ["버는 것의 일부는 네가 가질 몫이다.", "조지 S. 클레이슨", "『바빌론 부자들의 돈 버는 지혜』"],
    ["처음 모은 동전 한 닢이 부의 나무가 자랄 씨앗이다.", "조지 S. 클레이슨", "『바빌론 부자들의 돈 버는 지혜』"],
    ["돈이 생기기 전에 돈을 쓰지 마라.", "토머스 제퍼슨", "생활 규칙 10가지 (1825년 편지)"],
    ["빚을 단지 불편함으로 여기지 마라. 그것은 재앙이다.", "새뮤얼 존슨", "보즈웰에게 보낸 편지"],
    ["빌리지도 말고 빌려주지도 마라.", "셰익스피어", "『햄릿』"],
    ["벌 수 있는 만큼 벌고, 모을 수 있는 만큼 모으고, 줄 수 있는 만큼 주라.", "존 웨슬리", "설교 「돈의 사용」"],
    ["돈은 아주 훌륭한 하인이지만 끔찍한 주인이다.", "P. T. 바넘", "『돈 버는 기술』"],
    ["가격은 당신이 내는 것이고, 가치는 당신이 얻는 것이다.", "워런 버핏", "2008년 주주 서한"],
    ["투자자의 가장 큰 문제, 심지어 최악의 적은 바로 자기 자신일 가능성이 크다.", "벤저민 그레이엄", "『현명한 투자자』"],
    ["부는 보이지 않는 것이다.", "모건 하우절", "『돈의 심리학』"],
    ["돈이 많다는 걸 보여 주려고 돈을 쓰는 것이 돈을 잃는 가장 빠른 길이다.", "모건 하우절", "『돈의 심리학』"],
    ["높은 소득 없이도 부자가 될 수 있지만, 높은 저축률 없이는 기회가 없다.", "모건 하우절", "『돈의 심리학』"],
    ["큰 수입은 내가 들어 본 행복의 가장 좋은 처방이다.", "제인 오스틴", "『맨스필드 파크』"],
    ["근면은 값을 매길 수 없는 보배요, 신중함은 몸을 지키는 부적이다.", "『명심보감』", "勤爲無價之寶"],
    ["조상에게 물려받은 것도 스스로 얻어야 진정 네 것이 된다.", "괴테", "『파우스트』"],
    ["매일이 한 해의 가장 좋은 날임을 마음에 새겨라.", "랠프 월도 에머슨", "「일과 날」"],
    ["시작이 전체의 절반이라고들 한다.", "아리스토텔레스", "『정치학』"]
  ];
  var QT_IDX = (function () { var n = QT.length, last = +LS.get("pp-qt-last"), r = Math.floor(Math.random() * n); if (n > 1 && r === last) r = (r + 1 + Math.floor(Math.random() * (n - 1))) % n; return r; })(), QT_FLIP = false, QT_HID = 0;
  // 명판 누르는 느낌, 뒤집기 애니메이션이 끝나면 정리
  document.addEventListener("pointerdown", function (e) { var f = e.target.closest && e.target.closest(".px-flip"); if (f && !(e.target.closest("button"))) f.classList.add("press"); }, true);
  ["pointerup", "pointercancel", "pointerleave", "scroll"].forEach(function (n) { document.addEventListener(n, function () { var f = document.querySelector(".px-flip.press"); if (f) f.classList.remove("press"); }, true); });
  document.addEventListener("animationend", function (e) {
    if (e.animationName === "pfOn" || e.animationName === "pfOff") { var f = e.target.closest(".px-flip"); if (f) f.classList.remove("go-on", "go-off"); }
    if (e.animationName === "svsh") { var s = e.target.closest(".px-plq.silver"); if (s) s.classList.remove("shine"); }
  });
  document.addEventListener("contextmenu", function (e) { if (e.target.closest && e.target.closest(".px-flip")) e.preventDefault(); });
  // v560: 📌 마음에 드는 명언 고정 (pp-qt-pin 에 문장을 저장, 고정 중엔 새 명언으로 안 넘어가요)
  function qtPinIdx() { var p = LS.get("pp-qt-pin"); if (!p) return -1; for (var i = 0; i < QT.length; i++) if (QT[i][0] === p) return i; return -1; }
  (function () { var i = qtPinIdx(); if (i >= 0) QT_IDX = i; })();
  // v577: 명언 판을 길게 누르면 문장을 복사해요 (짧게 누르면 지금처럼 뒤집기)
  (function () { var tm = 0, fired = false;
    document.addEventListener("pointerdown", function (e) { var f = e.target.closest && e.target.closest(".px-flip"); if (!f || e.target.closest(".qt-pin")) return; fired = false; clearTimeout(tm); tm = setTimeout(function () { if (QT_FLIP) return; var q = QT.filter(function (x) { return x[0] === QT_CUR; })[0]; if (!q) return; fired = true; var t = "“" + q[0] + "”" + (q[1] ? " " + q[1] : ""); try { navigator.clipboard.writeText(t).then(function () { toast("📋 명언을 복사했어요"); }); } catch (er) {} try { navigator.vibrate && navigator.vibrate(12); } catch (er) {} }, 600); }, true);
    ["pointerup", "pointercancel", "pointermove"].forEach(function (k) { document.addEventListener(k, function (e) { if (k === "pointermove" && !(Math.abs(e.movementX || 0) + Math.abs(e.movementY || 0) > 6)) return; clearTimeout(tm); }, true); });
    document.addEventListener("click", function (e) { if (fired && e.target.closest && e.target.closest(".px-flip")) { fired = false; e.stopImmediatePropagation(); e.preventDefault(); } }, true); })();
  function qtAdvance() { var pi = qtPinIdx(); if (pi >= 0) { QT_IDX = pi; QT_FLIP = false; return; } var n = QT.length; if (n > 1) QT_IDX = (QT_IDX + 1 + Math.floor(Math.random() * (n - 1))) % n; QT_FLIP = false; }
  function qtRefresh() { var el = document.querySelector(".px-flip"); if (!el) return; el.outerHTML = quoteHTML(); qtWrap(); var f = document.querySelector(".px-flip .px-plq.gold"); if (f) f.classList.add("shine"); }
  // 다른 탭에서 홈으로 돌아오면 새 명언
  (function () { var g0 = window.goNow; if (typeof g0 !== "function") return; window.goNow = function (tab) { if (tab === "home" && typeof st !== "undefined" && st.tab !== "home") qtAdvance(); return g0.apply(this, arguments); }; })();
  // 앱을 다시 켜면(1분 넘게 다른 앱에 있다가 돌아오면) 새 명언
  document.addEventListener("visibilitychange", function () {
    if (document.hidden) { QT_HID = Date.now(); return; }
    if (QT_HID && Date.now() - QT_HID > 60000 && typeof st !== "undefined" && st.tab === "home") { qtAdvance(); qtRefresh(); }
    QT_HID = 0;
  });
  // ── 🎯 나의 저축 목표 (SMART), pp-goal {what, amount, start, monthly, why, due:"YYYY-MM", at}
  /* 🥅 움직이지 않는 골대: 목표에 닿으면 골대를 자동으로 옮기지 않고, '이 정도면 충분' 기준선을 잠글지 물어요 */
  function goalEnoughAsk() {
    var g = goalLoad(); if (!g || document.body.classList.contains("sheet-open")) return;
    sheet('<div class="title" style="font-size:20px">🏁 ' + esc(g.what) + ', 다 왔어요</div><p class="px-sub">여기서 골대를 더 멀리 옮기지 않아도 돼요. <b>이 정도면 충분하다</b>고 정해 두는 것도 실력이에요.</p>' +
      '<div class="px-xsub" style="margin:0 0 14px">앞으로 더 모이는 돈은 🛟 비상금이나 빚 정리에 먼저 보태면, 갑자기 일이 생겨도 버틸 시간이 늘어나요.</div>' +
      '<button class="px-primary" data-px="goallock">🔒 ' + wonS(g.amount) + '원, 이 정도면 충분해요</button>' +
      '<button class="px-ghost" data-px="goalkeep">나중에 정할게요</button>');
  }
  function glLockNote() { var g = goalLoad(); return g && g.locked ? '<div class="px-xsub" style="margin:-4px 0 12px">🔒 기준선 <b>' + wonS(g.amount) + '원</b>을 잠가 뒀어요. 올리려면 상황이 바뀌었는지 한 번 물어볼게요</div>' : ""; }
  function goalLoad() { var g = ls("pp-goal", null); return g && g.amount > 0 && g.what ? g : null; }
  function goalSaved(g) { return saveFlow(g).gl; }
  function ymNow() { return TODAY.slice(0, 7); }
  function monthsTo(ym) { if (!ym) return 0; var a = ym.split("-"), b = ymNow().split("-"); return (+a[0] - +b[0]) * 12 + (+a[1] - +b[1]); }
  function ymAdd(n) { var b = ymNow().split("-"), t = +b[0] * 12 + (+b[1] - 1) + n; return Math.floor(t / 12) + "-" + ("0" + (t % 12 + 1)).slice(-2); }
  function ymLabel(ym) { var a = ym.split("-"); return a[0] + "년 " + (+a[1]) + "월"; }
  // ───────── ✒️ 은색 명판 맨 아래, 삶의 모토 각인 ─────────
  function mottoLoad() { return String(LS.get("pp-motto") || "").trim(); }
  function mottoHTML() {
    var m = mottoLoad();
    return '<button class="px-motto' + (m ? "" : " empty") + '" data-px="motto" aria-label="' + (m ? "삶의 모토 고치기" : "삶의 모토 새기기") + '"><span>' + (m ? esc(m) : "✎ 삶의 모토를 새겨 보세요") + "</span></button>";
  }
  function mottoSheet() {
    var m = mottoLoad(), ex = ["작게, 꾸준히, 끝까지", "오늘의 절제가 내일의 자유", "기록하는 만큼 자란다", "필요한 것과 원하는 것을 구분하자"];
    var sh = sheet('<div class="title" style="font-size:20px">✒️ 삶의 모토 새기기</div><p class="px-sub">은색 명판 맨 아래에 새겨져요. 흔들릴 때마다 보게 될 한 줄이에요.</p>' +
      '<input class="px-in" id="mtIn" maxlength="28" autocomplete="off" placeholder="나를 붙잡아 줄 한 줄" value="' + esc(m) + '">' +
      '<div class="px-glchips">' + ex.map(function (c) { return '<button data-px="mtchip" data-v="' + esc(c) + '">' + esc(c) + "</button>"; }).join("") + "</div>" +
      '<div class="px-mtprev"><span id="mtPrev">' + esc(m || "나를 붙잡아 줄 한 줄") + "</span></div>" +
      '<button class="px-primary" data-px="mottosave">명판에 새기기</button>' + (m ? '<button class="px-ghost" data-px="mottodel" style="color:var(--bad, #f04452)">모토 지우기</button>' : closeBtn()));
    if (!sh) return;
    var el = document.getElementById("mtIn");
    el.addEventListener("input", function () { var p = document.getElementById("mtPrev"); if (p) p.textContent = el.value.trim() || "나를 붙잡아 줄 한 줄"; });
    setTimeout(function () { el.focus(); }, 300);
  }
  function mottoCarve() {
    setTimeout(function () {
      var fl = document.querySelector(".px-flip"); if (fl) fl.scrollIntoView({ block: "center", behavior: "smooth" });
      var mt = document.querySelector(".px-flip .px-motto"); if (mt) { mt.classList.remove("carve"); void mt.offsetWidth; mt.classList.add("carve"); }
    }, 120);
  }
  function goalBackHTML() {
    var g = goalLoad();
    if (!g) return '<div class="px-svin"><small>나의 저축 목표</small><div class="svb"><p class="gl0">아직 새긴 목표가 없어요</p><span class="gl0s">무엇을, 얼마나, 언제까지 모을지<br>SMART 방법으로 1분이면 새겨요</span><button class="px-gbtn" data-px="goalset">저축 목표 세우기</button></div>' + mottoHTML() + '</div>';
    var sv = goalSaved(g), pct = Math.min(100, sv / g.amount * 100), left = Math.max(0, g.amount - sv), mo = monthsTo(g.due), done = sv >= g.amount;
    var need = mo > 0 ? Math.ceil(left / mo / 1000) * 1000 : left;
    return '<div class="px-svin"><small>나의 저축 목표</small><div class="svb">' +
      '<p class="gw">' + esc(g.what) + '</p><span class="gd">' + ymLabel(g.due) + "까지 " + won(g.amount) + "</span>" +
      '<div class="gbar"><i style="width:' + pct.toFixed(1) + '%"></i></div>' +
      '<span class="gs">' + (done ? "🎉 목표에 닿았어요! 정말 해냈어요" : won(sv) + ", " + Math.floor(pct) + "%, " + (mo > 0 ? "남은 " + mo + "개월, 매달 " + wonS(need) + "원" : "기한이 지났어요. 날짜를 다시 정해 봐요")) + "</span>" +
      (g.why ? '<em class="gy">“' + esc(g.why) + "”</em>" : "") + "</div>" +
      mottoHTML() + '<button class="px-svedit" data-px="goalset" aria-label="목표 고치기">✎</button><button class="px-svedit px-svupd" data-px="goalupd" aria-label="모은 돈 업데이트">＋</button></div>';
  }
  function goalSheet() {
    var g = goalLoad() || {}, p = (typeof SET !== "undefined" && SET.profile) || {};
    var due = g.due && monthsTo(g.due) > 0 ? g.due : ymAdd(12);
    var chips = ["비상금", "여행", "전세, 이사 자금", "노트북", "자기계발", "결혼 자금"];
    var sh = sheet('<div class="title" style="font-size:20px">🎯 나의 저축 목표</div>' + glLockNote() + '<p class="px-sub">SMART 방법으로 세우면 지킬 확률이 훨씬 높아요. 다 세우면 금색 명판 뒷면에 새겨져요.</p>' +
      '<div class="px-sm"><b>S</b><div><span>구체적으로, Specific</span><label>무엇을 위해 모으나요?</label></div></div><input class="px-in" id="glWhat" maxlength="24" autocomplete="off" placeholder="예: 제주도 여행, 비상금" value="' + esc(g.what || "") + '">' +
      '<div class="px-glchips">' + chips.map(function (c) { return '<button data-px="glchip" data-v="' + esc(c) + '">' + esc(c) + "</button>"; }).join("") + "</div>" +
      '<div class="px-sm"><b>M</b><div><span>측정 가능하게, Measurable</span><label>얼마를 모을까요?</label></div></div><div class="px-qrow"><input id="glAmt" inputmode="numeric" autocomplete="off" placeholder="목표 금액" value="' + (g.amount ? num(g.amount) : "") + '"><span class="px-won">원</span></div><div class="px-seg2">' + [1000000, 3000000, 5000000, 10000000].map(function (a) { return rxBtn("glav", a, short(a) + "원"); }).join("") + "</div>" +
      '<div class="px-fl" style="margin-top:8px">이미 모아 둔 돈 (선택)</div><div class="px-qrow"><input id="glStart" inputmode="numeric" autocomplete="off" placeholder="0" value="' + (g.start ? num(g.start) : "") + '"><span class="px-won">원</span></div>' +
      '<div class="px-sm"><b>A</b><div><span>달성 가능하게, Achievable</span><label>한 달에 얼마나 모을 수 있나요?</label></div></div><div class="px-qrow"><input id="glMon" inputmode="numeric" autocomplete="off" placeholder="매달 저축할 금액" value="' + (g.monthly ? num(g.monthly) : "") + '"><span class="px-won">원</span></div>' +
      '<div class="px-sm"><b>R</b><div><span>나에게 의미 있게, Relevant</span><label>왜 이 돈을 모으나요?</label></div></div><input class="px-in" id="glWhy" maxlength="40" autocomplete="off" placeholder="예: 급할 때 빚지지 않으려고" value="' + esc(g.why || "") + '">' +
      '<div class="px-sm"><b>T</b><div><span>기한을 정해서, Time-bound</span><label>언제까지 모을까요?</label></div></div><input type="month" class="px-in" id="glDue" min="' + ymAdd(1) + '" value="' + due + '">' +
      '<div class="px-glchk" id="glChk"></div>' +
      '<button class="px-primary" data-px="goalsave">명판에 새기기</button>' + (goalLoad() ? '<button class="px-ghost" data-px="goaldel" style="color:var(--bad, #f04452)">목표 지우기</button>' : '<button class="px-ghost" data-px="goallater">다음에 할래요</button>'));
    if (!sh) return;
    ["glAmt", "glStart", "glMon"].forEach(function (id) { var el = document.getElementById(id); el.addEventListener("input", function () { var n = String(el.value).replace(/[^0-9]/g, "").slice(0, 11); el.value = n ? Number(n).toLocaleString("ko-KR") : ""; goalCheck(); }); });
    document.getElementById("glDue").addEventListener("change", goalCheck); document.getElementById("glDue").addEventListener("input", goalCheck);
    goalCheck();
  }
  var GU_MODE = "add";
  function goalUpdSheet() {
    var g = goalLoad(); if (!g) { goalSheet(); return; }
    var sv = goalSaved(g), pct = Math.min(100, sv / g.amount * 100);
    var sh = sheet('<div class="title" style="font-size:20px">💰 ' + esc(g.what) + ' 업데이트</div><p class="px-sub">지금 ' + won(sv) + ", 목표 " + won(g.amount) + "의 " + Math.floor(pct) + "%</p>" +
      '<div class="px-pdchips"><button data-px="gumode" data-v="add" class="' + (GU_MODE === "add" ? "on" : "") + '">이번에 모은 돈 더하기</button><button data-px="gumode" data-v="set" class="' + (GU_MODE === "set" ? "on" : "") + '">지금 총액으로 맞추기</button></div>' +
      '<div class="px-fl" style="margin-top:14px">' + (GU_MODE === "add" ? "이번에 모은 돈" : "지금까지 모은 총액") + '</div><div class="px-qrow"><input id="guAmt" inputmode="numeric" autocomplete="off" placeholder="' + (GU_MODE === "add" ? "얼마를 넣었나요?" : num(sv)) + '" value="' + (GU_MODE === "set" ? num(sv) : "") + '"><span class="px-won">원</span></div>' +
      (GU_MODE === "add" ? '<div class="px-glchips">' + [10000, 50000, 100000, 300000, 500000].map(function (v) { return '<button data-px="guadd" data-v="' + v + '">+' + short(v) + "</button>"; }).join("") + "</div>" : "") +
      '<div class="px-glchk" id="guPrev"></div>' +
      '<button class="px-primary" data-px="gusave">명판에 반영하기</button>' + closeBtn());
    if (!sh) return;
    var el = document.getElementById("guAmt");
    el.addEventListener("input", function () { var n = String(el.value).replace(/[^0-9]/g, "").slice(0, 11); el.value = n ? Number(n).toLocaleString("ko-KR") : ""; guPreview(); });
    guPreview(); if (GU_MODE === "add") setTimeout(function () { el.focus(); }, 300);
  }
  function guTotal() { var g = goalLoad(), v = glNum("guAmt"); if (!g) return 0; return GU_MODE === "add" ? goalSaved(g) + v : v; }
  function guPreview() {
    var box = document.getElementById("guPrev"), g = goalLoad(); if (!box || !g) return;
    var tot = guTotal(), pct = Math.min(100, tot / g.amount * 100), left = Math.max(0, g.amount - tot), mo = monthsTo(g.due);
    box.innerHTML = tot >= g.amount ? "🎉 반영하면 <b>목표 달성</b>이에요!" : "반영하면 <b>" + won(tot) + ", " + Math.floor(pct) + "%</b><br>남은 " + won(left) + (mo > 0 ? ", 매달 " + wonS(Math.ceil(left / mo / 1000) * 1000) + "원이면 " + ymLabel(g.due) + "에 닿아요" : "");
  }
  function glNum(id) { var el = document.getElementById(id); return el ? Number(String(el.value).replace(/[^0-9]/g, "")) || 0 : 0; }
  // A(달성 가능성) 확인: 매달 필요한 돈 vs 매달 모을 수 있는 돈, 월급 대비 비율
  function goalCheck() {
    var box = document.getElementById("glChk"); if (!box) return;
    var amt = glNum("glAmt"), st0 = glNum("glStart"), mon = glNum("glMon"), due = (document.getElementById("glDue") || {}).value, mo = monthsTo(due), left = Math.max(0, amt - st0);
    var inc = (typeof SET !== "undefined" && SET.profile && SET.profile.income) || 0, h = "";
    if (!amt || !due || mo < 1) { box.innerHTML = '<span class="mut">금액과 기한을 적으면 가능한 목표인지 바로 계산해 드려요</span>'; return; }
    if (!left) { box.innerHTML = "🎉 이미 모아 둔 돈으로 목표에 닿아요! 금액을 조금 더 높여 볼까요?"; return; }
    var need = Math.ceil(left / mo / 1000) * 1000;
    h = "📐 " + ymLabel(due) + "까지 <b>" + mo + "개월</b>, 매달 <b>" + won(need) + "</b>이 필요해요";
    if (inc) h += ' <span class="mut">(월 실수령의 ' + Math.round(need / inc * 100) + "%)</span>";
    if (mon) {
      if (mon >= need) h += '<br><span class="ok">✅ 매달 ' + wonS(mon) + "원이면 충분히 닿아요. 좋은 목표예요!</span>";
      else { var m2 = Math.ceil(left / mon), y2 = ymAdd(m2); h += '<br><span class="wn">⚠️ 매달 ' + wonS(mon) + "원이면 " + m2 + "개월이 걸려요</span>" + (m2 <= 600 ? '<button class="px-glfix" data-px="glfix" data-v="' + y2 + '">기한을 ' + ymLabel(y2) + "로 늘리기</button>" : ""); }
    }
    box.innerHTML = h;
  }
  function goalAsk() {
    var sh = sheet('<div class="title" style="font-size:20px">🎯 저축 목표를 설정해 볼까요?</div><p class="px-sub">무엇을, 얼마나, 언제까지 모을지 SMART 방법으로 1분이면 세워요. 세운 목표는 홈의 금색 명판 뒷면에 새겨져요. 원하지 않으면 건너뛰어도 괜찮아요.</p>' +
      '<button class="px-primary" data-px="goalyes">네, 세워 볼래요</button><button class="px-ghost" data-px="goallater">다음에 할래요</button>');
    if (sh) LS.set("pp-goal-asked", "1");
  }
  var GA_TRY = 0;
  function goalAskMaybe() {
    if (BOOT.demo || goalLoad() || LS.get("pp-goal-asked") || typeof NOTE_RAW === "undefined" || !NOTE_RAW) return;
    var bc = document.body.classList;
    if (st.tab !== "home" || bc.contains("guide-on") || bc.contains("sheet-open") || bc.contains("town-open") || document.getElementById("cdov") || document.getElementById("wdcurse") || !(LS.get("pp-profile-asked") || (SET.profile && SET.profile.by))) { if (++GA_TRY < 12) setTimeout(goalAskMaybe, 3000); return; }
    goalAsk();
  }
  setTimeout(goalAskMaybe, 4500);
  // 줄바꿈 다듬기: 문장 끝 → 쉼표 → 단어 순으로 자연스러운 곳에서 넘기고, 3줄을 넘으면 한 단계씩 풀어요
  var QT_CUR = "";
  // 한 글자 낱말(백 번/좋은 일/할 수)과 '것/때/뿐'은 앞뒤 낱말과 붙여서 혼자 떨어지지 않게
  function qtGlue(x) {
    var y;
    do { y = x; x = x.replace(/(^|[\s\u00a0])([가-힣])[ ](?=\S)/g, "$1$2\u00a0").replace(/(\S)[ ]([가-힣])(?=[\s\u00a0,.?!]|$)/g, "$1\u00a0$2"); } while (x !== y);
    return x.replace(/[ ](?=(것|때|뿐|만큼|데서|줄)[^가-힣]?|않|아니)/g, "\u00a0");
  }
  function qtBody(t, lv) {
    t = qtGlue(t);
    if (lv >= 2) return esc(t);
    var S = t.replace(/([.?!])\s+/g, "$1\u0001").split("\u0001");
    var C = function (x) { return x.replace(/,\s+/g, ",\u0002").split("\u0002").map(function (c) { return '<span class="qc">' + esc(c) + "</span>"; }).join(" "); };
    return lv === 0 ? S.map(C).join("<br>") : S.map(C).join(" ");
  }
  function qtWrap() {
    var el = document.querySelector(".px-plq-in .qt"); if (!el || !QT_CUR) return;
    for (var lv = 0; lv < 3; lv++) { el.innerHTML = qtBody(QT_CUR, lv); if (el.offsetHeight <= 81) break; }
  }
  window.addEventListener("resize", function () { qtWrap(); });
  function quoteHTML() {
    var q = QT[(QT_IDX % QT.length + QT.length) % QT.length]; QT_CUR = q[0]; if (!BOOT.demo) LS.set("pp-qt-last", String(QT_IDX));
    return '<div class="px-flip' + (QT_FLIP ? " on" : "") + '" data-px="qtflip" role="button" tabindex="0" aria-label="' + (QT_FLIP ? "명언 보기" : "뒤집어서 나의 저축 목표 보기") + '"><div class="px-flipin">' +
      '<div class="px-plq gold"><i class="sc"></i><i class="sc"></i><i class="sc"></i><i class="sc"></i><div class="px-plq-in">' +
      '<button class="qt-pin' + (qtPinIdx() >= 0 ? " on" : "") + '" data-px="qtpin" aria-label="' + (qtPinIdx() >= 0 ? "명언 고정 풀기" : "이 명언 고정하기") + '"><svg viewBox="0 0 24 24" aria-hidden="true"><defs><linearGradient id="qtpg" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#8a5c10"/><stop offset=".3" stop-color="#f6dc8e"/><stop offset=".5" stop-color="#fff4cf"/><stop offset=".75" stop-color="#d4a53f"/><stop offset="1" stop-color="#7a500c"/></linearGradient><linearGradient id="qtpn" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#6b6f75"/><stop offset=".5" stop-color="#e9ecef"/><stop offset="1" stop-color="#6b6f75"/></linearGradient></defs><path d="M11.4 15.2h1.2L12.1 23h-.2z" fill="url(#qtpn)"/><ellipse cx="12" cy="15" rx="5.6" ry="1.9" fill="url(#qtpg)" stroke="#5a3d08" stroke-width=".45"/><path d="M9.6 6.6h4.8l-.7 7.6h-3.4z" fill="url(#qtpg)" stroke="#5a3d08" stroke-width=".45"/><ellipse cx="12" cy="5.4" rx="4.4" ry="2.4" fill="url(#qtpg)" stroke="#5a3d08" stroke-width=".45"/><ellipse cx="10.6" cy="4.7" rx="1.5" ry=".6" fill="#fffbe8" opacity=".8"/></svg></button><small>기록의 힘</small><p><span class="qt">' + qtBody(q[0], 0) + '</span></p><i class="orn"></i><b>' + esc(q[1]) + "</b><em>" + (q[2] ? esc(q[2]) : "&nbsp;") + "</em>" + '</div><i class="gl"></i><i class="sw"></i></div>' +
      '<div class="px-plq silver"><i class="sc"></i><i class="sc"></i><i class="sc"></i><i class="sc"></i>' + goalBackHTML() + '<i class="sv1"></i></div>' +
      "</div></div>";
  }

  // ───────── 📘 오늘의 금융 상식: 하루 한 장, 30초 ─────────
  // 읽은 장 수만큼 다음 카드로 넘어가요 (건너뛰는 카드 없이 내 속도대로), pp-fin {n: 읽은 수, d: 마지막 읽은 날, st: 연속 일수}
  var FIN = [["🛟", "비상금은 생활비 3~6개월", "갑자기 일을 쉬거나 아플 때 버틸 돈이에요. 이 돈이 있어야 급할 때 카드 할부나 대출에 손대지 않아요.", "내 한 달 생활비 × 3을 계산해 보기", 0], ["🥇", "월급날, 저축부터 떼기", "쓰고 남은 돈을 모으면 늘 남는 게 없어요. 월급이 들어오면 저축을 먼저 옮기고 나머지로 사는 게 '선저축 후지출'이에요.", "월급날 다음 날 자동이체 걸어 두기", 0], ["🧮", "72의 법칙", "72를 연 수익률로 나누면 돈이 두 배가 되는 대략의 햇수예요. 연 4%면 약 18년, 연 8%면 약 9년이에요.", "내 적금 금리로 두 배 되는 해 계산해 보기", 0], ["❄️", "복리는 시간이 키워요", "이자에 다시 이자가 붙는 게 복리예요. 같은 돈이라도 일찍 시작할수록 마지막에 붙는 이자가 훨씬 커져요.", "적은 돈이라도 오늘 시작하기", 0], ["🍰", "50/30/20 나누기", "세후 소득을 필수 지출 50%, 원하는 것 30%, 저축 20%로 나누는 간단한 기준이에요. 처음엔 비율보다 '저축 칸이 있다'는 게 중요해요.", "이번 달 저축 비율 확인해 보기", 0], ["⏰", "연체는 작아도 크게 남아요", "카드값이나 통신비를 며칠만 밀려도 신용점수가 깎일 수 있고, 회복엔 훨씬 오래 걸려요.", "결제일 하루 전 알림 맞춰 두기", 0], ["🌀", "리볼빙은 빚 미루기예요", "카드값 일부만 내고 나머지를 넘기는 서비스예요. 넘긴 돈엔 높은 이자가 붙고 다음 달에 또 쌓이기 쉬워요.", "카드 앱에서 리볼빙 신청 여부 확인하기", 0], ["💸", "현금서비스와 카드론", "카드로 받는 돈이라 쉬워 보여도 고금리 대출이에요. 이용 기록이 신용점수에도 영향을 줄 수 있어요.", "비상금 통장을 먼저 만들어 두기", 0], ["🧾", "할부엔 수수료가 붙어요", "무이자 행사가 아니면 할부는 이자(수수료)를 내는 거예요. 몇 달 나눠 내면 부담이 적어 보여 더 쓰게 되기도 해요.", "최근 할부 중 무이자가 아닌 것 찾아보기", 0], ["💳", "체크카드와 신용카드 소득공제", "연말정산에서 체크카드와 현금영수증은 신용카드보다 공제율이 높아요(30% 대 15%). 총급여의 25%를 넘게 쓴 부분부터 공제돼요.", "올해 카드 사용액 비율 확인하기", 1], ["🏦", "예금자보호", "은행이 망해도 1인당 한 금융회사에서 원금과 이자를 합쳐 1억 원까지 보호받아요. 큰돈은 여러 곳에 나누면 더 안전해요.", "내 예금이 보호 대상인지 상품 설명 보기", 1], ["🧾", "이자에도 세금이 있어요", "예금과 적금 이자엔 보통 15.4%의 세금이 떼여요. 광고하는 금리는 대부분 세금 떼기 전 숫자예요.", "내 적금 이자 세후로 계산해 보기", 1], ["🔍", "적금 금리 착시", "연 5% 적금이라도 매달 나눠 넣기 때문에 실제 이자는 같은 돈을 1년 예금한 것의 절반쯤이에요.", "적금 만기 예상 이자 직접 확인하기", 0], ["🅿️", "파킹통장", "하루만 넣어도 이자를 주는 입출금 통장이에요. 비상금처럼 언제든 꺼내야 하는 돈을 두기 좋아요.", "비상금을 일반 통장에서 옮길지 비교하기", 0], ["📈", "물가는 조용한 세금", "물가가 해마다 3%씩 오르면 약 24년 뒤 같은 돈으로 살 수 있는 게 절반이 돼요. 그래서 모으기만 하지 않고 불리는 것도 필요해요.", "올해 가장 많이 오른 내 지출 떠올려 보기", 0], ["🔁", "고정비부터 줄이기", "커피 한 잔보다 매달 자동으로 나가는 돈이 더 커요. 구독, 통신비, 보험을 한 번 줄이면 매달 저절로 아껴져요.", "안 쓰는 구독 하나 해지하기", 0], ["⏳", "24시간 규칙", "사고 싶은 게 생기면 하루만 기다려 봐요. 다음 날에도 필요하면 사도 늦지 않아요. 위시 냉장고가 바로 이거예요.", "오늘 사고 싶은 것 위시에 넣어 보기", 0], ["😮‍💨", "감정 소비 알아차리기", "피곤하거나 우울할 때 쓰는 돈은 기억에도 잘 안 남아요. '지금 기분이 어때?'라고 한 번 물어보는 것만으로 줄어요.", "이번 주 기분 따라 쓴 돈 찾아보기", 0], ["🚧", "카드 한도는 쓸 돈이 아니에요", "한도가 높으면 쓸 수 있는 돈처럼 느껴져요. 한도는 내 월급이 아니라 카드사가 빌려줄 수 있는 돈이에요.", "카드 한도를 필요한 만큼으로 낮춰 보기", 0], ["➖", "마이너스통장 이자", "마이너스통장은 쓴 금액에 매일 이자가 붙는 대출이에요. 잔고가 마이너스면 월급이 들어와도 이자부터 빠져요.", "마이너스통장 금리 확인하기", 0], ["📉", "원금균등과 원리금균등", "원금균등은 처음 부담이 크지만 총이자가 적고, 원리금균등은 매달 같은 돈을 내는 대신 총이자가 조금 더 많아요.", "내 대출 상환 방식 확인하기", 0], ["🔥", "빚은 비싼 것부터", "여러 빚이 있으면 금리가 가장 높은 것부터 갚는 게 이자를 가장 많이 줄여요. 리볼빙, 현금서비스가 보통 1순위예요.", "내 빚을 금리 순서로 적어 보기", 0], ["🧯", "투자 전에 비상금", "비상금 없이 투자하면 급할 때 손해를 보고 팔게 돼요. 비상금이 먼저, 투자는 그다음이에요.", "비상금 워터탱크 몇 % 찼는지 보기", 0], ["🧺", "계란을 한 바구니에 담지 않기", "한 종목에 몰아 넣으면 그 회사 하나에 내 돈이 달려요. 여러 곳에 나누는 게 분산투자예요.", "내 투자가 몇 군데에 나뉘었는지 보기", 0], ["🐢", "수수료는 작아 보여도", "연 1% 수수료도 20~30년이면 수익의 큰 부분을 가져가요. 비슷한 상품이면 수수료가 낮은 걸 고르는 게 이기는 방법이에요.", "내 펀드나 ETF 보수 확인하기", 0], ["🌍", "해외 결제는 현지 통화로", "해외에서 원화로 결제하면(DCC) 수수료가 이중으로 붙을 수 있어요. 현지 통화로 결제하는 게 대체로 더 싸요.", "카드 앱에서 해외 원화결제 차단 켜기", 0], ["🎁", "카드 포인트도 돈이에요", "카드 포인트는 보통 5년이 지나면 사라져요. 모아 둔 포인트는 현금으로 바꾸거나 결제에 써요.", "내 카드 포인트 얼마 있는지 확인하기", 1], ["🕵️", "잠자는 내 돈 찾기", "잊고 있던 통장이나 휴면예금이 있을 수 있어요. 금융결제원 '어카운트인포'에서 내 계좌를 한 번에 볼 수 있어요.", "어카운트인포에서 계좌 조회해 보기", 0], ["☂️", "보험은 보장부터", "보험은 큰 사고를 대비하는 거예요. 저축처럼 쓰는 보험보다 꼭 필요한 보장이 있는지 먼저 봐요.", "내가 든 보험 목록 적어 보기", 0], ["📄", "월급 명세서 읽기", "세전 월급에서 4대보험과 소득세가 빠져서 통장에 들어와요. 내가 실제로 쓸 수 있는 돈은 세후 금액이에요.", "이번 달 명세서에서 공제 항목 확인하기", 0], ["🧧", "13월의 월급", "연말정산은 미리 뗀 세금을 다시 계산해서 더 낸 건 돌려받는 거예요. 공제 받을 영수증을 미리 챙기면 돌려받는 돈이 커져요.", "연말정산 간소화 서비스 열리는 날 기억하기", 1], ["🏠", "청약통장은 일찍", "주택청약은 가입 기간과 납입 횟수가 중요해요. 큰돈이 아니어도 일찍 열어 꾸준히 넣는 게 유리해요.", "청약통장 납입 회차 확인하기", 1], ["🔐", "전세 계약 전 등기부등본", "집에 빚(근저당)이 얼마나 있는지 등기부등본으로 확인해요. 전세보증보험 가입이 되는지도 꼭 같이 봐요.", "인터넷등기소에서 열람하는 법 알아 두기", 0], ["📵", "기관은 이체를 요구하지 않아요", "검찰, 경찰, 금감원은 전화로 돈을 옮기라고 하지 않아요. 이런 전화는 끊고 직접 대표번호로 확인해요.", "가족에게도 이 한 줄 알려 주기", 0], ["💡", "기회비용", "무언가를 사면 그 돈으로 할 수 있었던 다른 일을 포기하는 거예요. '이 돈이면 뭘 할 수 있지?'를 떠올리면 선택이 쉬워져요.", "오늘 산 것의 기회비용 떠올려 보기", 0], ["🏷️", "할인도 지출이에요", "50% 할인은 50% 아낀 게 아니라 50%를 쓴 거예요. 원래 안 살 물건이었다면 할인은 의미가 없어요.", "최근 할인 때문에 산 것 떠올려 보기", 0], ["⚖️", "단위 가격 비교", "큰 용량이 늘 싼 건 아니에요. 100g당, 1개당 가격을 비교하면 진짜 싼 걸 고를 수 있어요.", "다음 장보기에서 단위 가격 보기", 0], ["📝", "장보기 목록", "목록 없이 장을 보면 계획에 없던 걸 사기 쉬워요. 미리 적고 그것만 사도 지출이 눈에 띄게 줄어요.", "다음 장보기 목록 미리 적기", 0], ["📊", "가계부의 진짜 힘", "기록하면 내가 어디에 쓰는지 보이고, 보이면 바꿀 수 있어요. 완벽하게보다 매일 조금씩이 중요해요.", "오늘 쓴 돈 하나 기록하기", 0], ["🎯", "목표엔 숫자와 날짜", "'돈 모으기'보다 '6월까지 300만 원'처럼 정하면 매달 얼마를 모아야 할지 보여요.", "목표 하나를 숫자와 날짜로 바꿔 보기", 0], ["👴", "연금저축 세액공제", "연금저축에 넣은 돈은 연말정산에서 일정 한도까지 세액공제를 받아요. 노후 준비와 절세를 같이 할 수 있어요.", "내 소득에서 공제율 확인해 보기", 1], ["🧳", "IRP(개인형 퇴직연금)", "퇴직금을 받아 두거나 따로 모을 수 있는 계좌예요. 연금저축과 합쳐 세액공제 한도가 늘어나요.", "IRP 수수료 낮은 곳 비교하기", 1], ["🗂️", "ISA 계좌", "여러 투자를 한 계좌에서 하고 수익의 일정 금액까지 세금을 줄여 주는 계좌예요. 의무 가입 기간이 있어요.", "ISA 조건 한 번 읽어 보기", 1], ["📜", "신용점수 올리는 습관", "연체 없이 꾸준히 쓰고 갚는 기록이 쌓이면 점수가 올라요. 통신비, 공공요금 납부 내역을 등록하면 도움이 될 수 있어요.", "신용평가사 앱에서 내 점수 확인하기", 0], ["🧠", "라떼 효과", "매일 쓰는 작은 돈도 1년이면 커요. 하루 5천 원이면 1년에 약 180만 원이에요.", "매일 반복되는 작은 지출 하나 찾기", 0], ["📆", "결제일과 이용 기간", "신용카드는 결제일마다 정해진 기간에 쓴 돈이 한꺼번에 나가요. 월급날 직후로 결제일을 맞추면 관리가 쉬워요.", "내 카드 결제일 확인하기", 0], ["🙅", "보증은 함부로 서지 않기", "보증을 서면 남의 빚을 내가 갚아야 할 수도 있어요. 가까운 사이일수록 정중히 거절하는 게 서로를 지키는 길이에요.", "거절할 문장 하나 미리 정해 두기", 0], ["🚗", "큰 지출은 1년 단위로", "차, 휴대폰, 여행처럼 큰 지출은 1년에 얼마가 드는지로 보면 매달 얼마를 모아야 할지 보여요.", "올해 예정된 큰 지출 적어 보기", 0], ["🏃", "작게 이긴 경험", "한 번에 크게 바꾸기보다 '이번 주 배달 한 번 줄이기' 같은 작은 승리를 쌓으면 오래 가요.", "이번 주 작은 목표 하나 정하기", 0], ["🌱", "통장 쪼개기", "월급, 생활비, 비상금, 저축 통장을 나누면 쓸 돈과 모을 돈이 섞이지 않아요.", "통장 몇 개로 나눌지 정해 보기", 0], ["📅", "월급날 직후가 가장 위험", "통장이 두둑할 때 지출이 가장 커져요. 월급날 뒤 첫 3일 동안 쓴 돈을 따로 살펴보면 내 소비 습관이 보여요.", "이번 달 월급 뒤 3일 지출 확인하기", 0], ["⏱️", "큰 물건은 시간으로 바꿔 보기", "30만 원짜리 물건이 내 시급으로 몇 시간인지 계산해 보면 정말 필요한지 더 잘 보여요.", "홈의 '일한 시간으로 보기' 카드 열어 보기", 0], ["🛒", "장바구니에 하루 묵히기", "온라인 쇼핑은 바로 결제하지 말고 장바구니에 하루 두세요. 다음 날이면 안 사도 되는 게 꽤 보여요.", "장바구니에 있는 것 하나 지우기", 0], ["📦", "무료 배송 기준의 함정", "무료 배송을 맞추려고 필요 없는 걸 더 담으면 배송비보다 더 쓰게 돼요.", "배송비와 더 담은 금액 비교하기", 0], ["🔔", "정기 결제 달력 만들기", "구독과 자동결제가 언제 빠지는지 한 곳에 적어 두면 깜짝 놀랄 일이 줄어요.", "자동결제 목록 3개 적어 보기", 0], ["🆓", "무료 체험은 해지 알림과 함께", "무료 체험이 끝나면 자동으로 유료 결제되는 경우가 많아요. 가입하는 날 해지 알림을 같이 맞춰 두세요.", "무료 체험 중인 서비스 확인하기", 0], ["📱", "휴대폰 요금제 점검", "데이터를 다 쓰지 않는다면 더 낮은 요금제나 알뜰폰으로 바꿔 매달 아낄 수 있어요. 약정 위약금이 있는지 먼저 확인해요.", "지난 3달 데이터 사용량 확인하기", 0], ["🍱", "배달비도 지출이에요", "음식값 말고도 배달비와 최소주문금액 때문에 더 쓰는 돈이 쌓여요. 포장 주문만 해도 아낄 수 있어요.", "이번 달 배달 횟수 세어 보기", 0], ["☕", "하루 한 잔의 1년", "하루 4,500원짜리 커피를 매일 마시면 1년에 약 164만 원이에요. 끊으라는 게 아니라 알고 마시자는 거예요.", "이번 주 커피값 합계 보기", 0], ["🎟️", "적립률보다 총액", "적립률이 높아도 쓰는 돈이 늘면 손해예요. 혜택은 원래 쓸 돈에서 받을 때만 이득이에요.", "혜택 때문에 산 것 떠올려 보기", 0], ["🧾", "결제 내역은 바로 확인", "결제 금액이 맞는지 그 자리에서 확인하는 습관이 이중 결제와 실수를 막아요.", "오늘 결제 내역 한 번 훑어보기", 0], ["🔁", "온라인 구매는 7일 안에 결정", "온라인으로 산 물건은 보통 받은 날부터 7일 안에 청약철회(반품)를 할 수 있어요. 기한을 넘기기 전에 결정해요.", "최근 산 것 중 반품할 것 있는지 보기", 1], ["🏷️", "'원래 가격' 다시 보기", "'원래 10만 원인데 5만 원'의 원래 가격이 진짜인지 확인해요. 할인 전 가격을 부풀리는 경우도 있어요.", "가격 비교로 최저가 확인하기", 0], ["🎁", "선물 예산 미리 정하기", "생일, 명절, 경조사처럼 해마다 오는 지출은 미리 예산을 잡아 두면 갑자기 흔들리지 않아요.", "올해 남은 경조사 적어 보기", 0], ["💌", "경조사비 기준 정하기", "관계마다 금액 기준을 미리 정해 두면 그때그때 고민하거나 무리하지 않아요.", "나만의 경조사비 기준 정하기", 0], ["🍻", "모임 회비 통장", "자주 만나는 모임은 회비를 모아 쓰면 누가 얼마를 냈는지 헷갈리지 않고 과소비도 줄어요.", "정기 모임에 회비 방식 제안해 보기", 0], ["🚕", "택시는 시간으로 계산", "택시로 아낀 시간이 그 돈만큼 가치 있는지 생각해 봐요. 습관적인 택시는 한 달이면 큰돈이 돼요.", "이번 달 택시비 합계 보기", 0], ["🧥", "옷장 먼저 열어 보기", "새 옷을 사기 전에 비슷한 옷이 있는지 먼저 보세요. 안 입는 옷은 중고로 팔아 돈으로 바꿀 수 있어요.", "안 입는 옷 하나 중고로 올리기", 0], ["♻️", "중고 거래도 습관", "필요 없어진 물건은 빨리 팔수록 제값을 받아요. 살 때도 중고를 먼저 찾아보면 크게 아낄 수 있어요.", "집에서 안 쓰는 물건 하나 찾기", 0], ["🏋️", "운동 회원권은 짧게 먼저", "1년권이 싸 보여도 몇 번 안 가면 비싸요. 처음엔 짧게 끊어 습관이 붙는지 먼저 확인해요.", "이번 달 운동 간 횟수 세어 보기", 0], ["📊", "신용점수는 무료로 확인", "신용평가사 앱이나 금융 앱에서 내 신용점수를 무료로 볼 수 있어요. 내가 조회해도 점수는 떨어지지 않아요.", "내 신용점수 확인하기", 0], ["🔎", "대출 금리는 비교하고", "같은 사람도 금융사마다 금리가 달라요. 대출 비교 서비스로 여러 곳을 보고 고르세요.", "대출이 있다면 지금 금리 확인하기", 0], ["📉", "금리인하요구권", "취업, 승진, 소득 증가처럼 신용 상태가 좋아지면 대출 금리를 낮춰 달라고 요청할 수 있어요.", "내 대출이 해당되는지 은행 앱에서 보기", 1], ["⏳", "중도상환수수료", "대출을 일찍 갚으면 수수료가 붙을 수 있어요. 보통 일정 기간(많게는 3년)이 지나면 없어져요.", "내 대출의 중도상환수수료 조건 보기", 1], ["🧮", "대출 이자 감 잡기", "1,000만 원을 연 5%로 빌리면 1년 이자는 약 50만 원이에요. 금리 1%p 차이가 1년에 10만 원이에요.", "내 대출 1년 이자 계산하기", 0], ["🚫", "불법 사금융 구별", "법정 최고금리는 연 20%예요. 이보다 높은 이자를 요구하면 불법이니 금융감독원(1332)에 신고할 수 있어요.", "금감원 1332 번호 저장하기", 1], ["📨", "대출 권유 문자 조심", "'저금리로 바꿔 준다'며 앱 설치나 선입금을 요구하는 건 대부분 사기예요.", "의심 문자는 바로 지우기", 0], ["🏛️", "서민 금융 상품", "소득이나 신용이 낮아 대출이 어렵다면 서민금융진흥원(1397) 상품을 먼저 알아보세요. 고금리 대출보다 훨씬 안전해요.", "서민금융 1397 번호 알아 두기", 1], ["📚", "학자금 대출은 나중에", "학자금 대출은 금리가 낮은 편이라, 고금리 빚이 있다면 그것부터 갚는 게 이자를 더 줄여요.", "내 빚의 금리 비교해 보기", 0], ["🧷", "생활비 대출은 신호예요", "생활비가 모자라 빌리는 대출은 다음 달을 더 모자라게 만들어요. 지출을 줄이는 게 먼저예요.", "이번 달 줄일 수 있는 지출 하나 찾기", 0], ["🤝", "빌려줄 땐 못 받아도 되는 만큼", "가까운 사람에게 빌려줄 땐 못 받아도 괜찮은 금액만 빌려주세요. 큰돈이면 차용증을 써요.", "빌려준 돈이 있다면 정리해 보기", 0], ["💳", "신용카드는 1~2장이면 충분", "카드가 많으면 실적 채우려다 더 쓰고 관리도 어려워요. 주로 쓰는 카드 한두 장이면 돼요.", "안 쓰는 카드 정리하기", 0], ["💨", "선결제 기능", "카드값은 결제일 전에 미리 낼 수 있어요. 큰 지출 뒤 바로 갚아 두면 한도도 돌아오고 마음도 편해요.", "카드 앱에서 선결제 메뉴 찾아보기", 0], ["🪜", "적금 풍차 돌리기", "매달 새 적금을 하나씩 열면 1년 뒤부터 매달 만기가 돌아와요. 꾸준히 모으는 재미가 생겨요.", "풍차 돌리기 방법 한 번 읽어 보기", 0], ["🏁", "첫 목표 1,000만 원", "처음 1,000만 원을 모으는 게 가장 어렵고 그다음부터는 빨라져요. 이자와 습관이 함께 붙기 때문이에요.", "1,000만 원까지 남은 금액 계산하기", 0], ["🔒", "만기 전 해지는 손해", "예금과 적금을 중간에 깨면 약속한 이자보다 훨씬 적게 받아요. 비상금을 따로 둬야 하는 이유예요.", "비상금과 적금이 섞여 있는지 확인하기", 0], ["🏦", "특판 금리의 조건", "높은 금리 상품엔 카드 실적, 자동이체 같은 우대 조건이 붙는 경우가 많아요. 다 채울 수 있는지 먼저 봐요.", "가입한 적금 우대 조건 확인하기", 0], ["💤", "잠자는 카드 포인트", "여러 카드사의 포인트를 '카드포인트 통합조회'로 한 번에 확인하고 계좌로 옮길 수 있어요.", "카드포인트 통합조회 해 보기", 0], ["🧓", "저축은 미래의 나에게 주는 월급", "오늘 모은 돈은 미래의 내가 쓸 월급이에요. 지금의 나와 미래의 나에게 공평하게 나눠요.", "미래의 나에게 한 줄 편지 쓰기", 0], ["🎯", "통장에 이름 붙이기", "'여행', '비상금', '이사'처럼 통장에 이름을 붙이면 쉽게 꺼내 쓰지 않게 돼요.", "통장 하나에 이름 붙이기", 0], ["💹", "예금과 적금 고르기", "목돈이 있으면 예금, 매달 모으려면 적금이 맞아요. 같은 금리라면 한 번에 넣는 예금의 이자가 더 많아요.", "내 상황에 맞는 쪽 골라 보기", 0], ["📐", "만기는 나눠 두기", "금리가 어떻게 될지는 아무도 몰라요. 만기를 짧은 것과 긴 것으로 나눠 두면 어느 쪽이든 덜 아쉬워요.", "내 예금 만기 날짜 확인하기", 0], ["🧑‍🎓", "청년 지원 상품 찾아보기", "정부와 지자체가 청년 대상 저축 지원 상품을 운영하는 경우가 있어요. 나이와 소득 조건을 확인해 봐요.", "내가 사는 지역 청년 지원 검색하기", 1], ["📊", "ETF란", "여러 주식이나 채권을 한 바구니에 담아 주식처럼 사고파는 상품이에요. 적은 돈으로 분산투자를 할 수 있어요.", "관심 있는 ETF 하나의 구성 종목 보기", 0], ["🌏", "지수 투자", "시장 전체를 따라가는 지수 투자는 종목을 고르지 않아도 돼서 초보에게 많이 권해져요. 오래 할수록 유리해요.", "지수 투자에 대한 글 하나 읽기", 0], ["📆", "적립식 투자", "매달 같은 금액을 사면 비쌀 땐 적게, 쌀 땐 많이 사게 돼서 평균 가격이 고르게 맞춰져요.", "매달 투자할 수 있는 금액 정하기", 0], ["🎢", "떨어질 때가 진짜 시험", "투자는 오를 때보다 떨어질 때 어떻게 하느냐가 결과를 좌우해요. 겁나서 팔면 손실이 확정돼요.", "내가 견딜 수 있는 손실 % 정해 보기", 0], ["🔮", "확실한 고수익은 없어요", "'원금 보장에 고수익'이라는 말은 대부분 사기예요. 수익이 높을수록 위험도 높아요.", "의심스러운 투자 권유 거절하기", 0], ["📰", "남의 추천은 참고만", "친구나 유튜브 추천 종목에 내 돈을 다 걸지 마세요. 내가 이해하는 것에만 투자해요.", "내 투자 이유를 한 줄로 써 보기", 0], ["💼", "쓸 시기에 맞춰 고르기", "1~2년 안에 쓸 돈은 투자보다 예금이 맞아요. 오래 안 쓸 돈일수록 투자에 어울려요.", "돈을 쓸 시기별로 나눠 보기", 0], ["🪙", "주식은 회사의 한 조각", "주식을 사는 건 그 회사의 주인이 되는 거예요. 회사가 돈을 잘 벌면 주식 가치도 올라가요.", "내가 매일 쓰는 회사 하나 찾아보기", 0], ["📜", "채권은 빌려준 돈", "채권은 나라나 회사에 돈을 빌려주고 이자를 받는 거예요. 주식보다 덜 흔들리는 대신 수익도 낮은 편이에요.", "채권 ETF가 무엇인지 찾아보기", 0], ["⚖️", "리밸런싱", "정해 둔 비율이 시장 변화로 틀어지면 1년에 한두 번 원래 비율로 맞춰요. 자연스럽게 비싼 걸 팔고 싼 걸 사게 돼요.", "내 자산 비율 적어 보기", 0], ["💱", "환율도 수익에 영향", "해외 주식은 주가와 함께 환율도 수익을 바꿔요. 달러가 오르면 원화로 바꿀 때 이득이고, 내리면 손해예요.", "해외 투자 비중 확인하기", 0], ["🧾", "해외 주식 수익과 세금", "해외 주식을 팔아 번 돈은 1년에 250만 원을 넘는 부분에 세금이 붙고, 다음 해 5월에 직접 신고해요.", "해외 주식 수익이 있다면 5월 신고 메모하기", 1], ["🪤", "레버리지는 신중하게", "빌린 돈으로 하는 투자나 레버리지 상품은 손실도 몇 배로 커져요. 초보라면 피하는 게 좋아요.", "내 투자에 레버리지가 있는지 확인하기", 0], ["🧑‍💻", "코인은 잃어도 되는 돈만", "가상자산은 하루에도 가격이 크게 움직여요. 생활비나 비상금으로는 하지 마세요.", "코인이 전체 자산의 몇 %인지 보기", 0], ["🧾", "연말정산 간소화 서비스", "1월 중순쯤 홈택스에서 의료비, 카드 사용액 같은 공제 자료를 한 번에 내려받을 수 있어요.", "홈택스 로그인 방법 미리 확인하기", 1], ["🏥", "의료비 공제", "의료비는 총급여의 3%를 넘게 쓴 부분부터 공제돼요. 안경과 콘택트렌즈도 1인당 50만 원까지 들어가요.", "올해 병원비 영수증 모아 두기", 1], ["📚", "교육비 공제", "본인의 대학원 등록금이나 직업 훈련비도 교육비 공제를 받을 수 있어요. 영수증을 챙겨 두세요.", "올해 교육비 지출 확인하기", 1], ["💝", "기부금도 공제", "기부한 돈은 연말정산에서 세액공제를 받아요. 기부금 영수증을 꼭 챙겨요.", "올해 기부 내역 확인하기", 1], ["🏠", "월세 세액공제", "무주택 세대주이고 소득 조건을 맞추면 낸 월세의 일부를 돌려받아요. 전입신고가 되어 있어야 해요.", "월세 공제 조건 확인하기", 1], ["🚌", "대중교통은 공제율이 높아요", "카드 소득공제에서 대중교통 사용액은 공제율이 더 높아요. 출퇴근 교통비도 그냥 넘기지 마세요.", "이번 달 교통비 확인하기", 1], ["📈", "13월의 세금 폭탄", "공제가 적고 미리 뗀 세금이 모자라면 연말정산에서 돈을 더 낼 수도 있어요. 홈택스 미리보기로 예상해 봐요.", "연말정산 미리보기 해 보기", 1], ["🧑‍🔧", "프리랜서 3.3%", "프리랜서 수입에서 떼는 3.3%는 미리 낸 세금이에요. 5월 종합소득세 신고 때 돌려받을 수도 있어요.", "프리랜서 수입이 있다면 5월 신고 메모하기", 1], ["🗓️", "5월은 종합소득세", "월급 말고 다른 소득이 있으면 다음 해 5월에 종합소득세를 신고해요. 빠뜨리면 가산세가 붙어요.", "부수입이 있는지 확인하기", 1], ["🎓", "중소기업 취업 청년 감면", "조건을 맞춘 청년이 중소기업에 취업하면 몇 년간 소득세를 크게 감면받을 수 있어요. 회사에 신청해야 해요.", "내가 대상인지 회사 담당자에게 물어보기", 1], ["💳", "카드 공제 한도를 채웠다면", "카드 소득공제엔 한도가 있어요. 이미 다 채웠다면 남은 기간엔 혜택 좋은 신용카드를 써도 괜찮아요.", "올해 카드 공제 한도 채웠는지 확인하기", 1], ["🩺", "실손보험", "실제로 쓴 병원비를 보장하는 보험이에요. 기본이 되는 보험이라 하나쯤 있는지 확인해 봐요.", "내 실손보험 가입 여부 확인하기", 0], ["🔍", "내 보험 한 번에 보기", "'내보험다보여' 같은 서비스로 가입된 보험을 한 번에 조회할 수 있어요.", "내 보험 목록 조회해 보기", 0], ["📑", "보험 해지는 신중하게", "보험을 중간에 해지하면 낸 돈보다 훨씬 적게 돌려받는 경우가 많아요. 해지 전에 해지환급금을 꼭 확인해요.", "내 보험 해지환급금 확인하기", 0], ["🧩", "겹치는 보장 정리", "같은 걸 보장하는 보험이 여러 개면 보험료만 많이 나가요. 실손보험처럼 중복으로 받을 수 없는 것도 있어요.", "보장이 겹치는 보험 찾아보기", 0], ["🚗", "자동차 보험 비교", "자동차 보험은 갱신할 때마다 여러 곳을 비교하면 보험료를 아낄 수 있어요.", "자동차 보험 만기일 확인하기", 0], ["✈️", "여행자 보험", "해외에선 병원비가 매우 비쌀 수 있어요. 짧은 여행이라도 여행자 보험을 챙겨요.", "다음 여행 일정에 보험 메모하기", 0], ["📞", "보험금 청구는 3년 안에", "보험금은 보통 사고가 난 날부터 3년 안에 청구해야 해요. 작은 병원비도 모아서 청구하세요.", "청구 안 한 병원비 찾아보기", 1], ["🏠", "전입신고와 확정일자", "이사하면 바로 전입신고와 확정일자를 받아야 보증금을 지키기 쉬워요.", "이사 계획이 있다면 체크리스트에 넣기", 0], ["🧾", "관리비 내역 보기", "관리비엔 공용 전기, 수도처럼 몰랐던 항목이 들어 있어요. 갑자기 오르면 이유를 물어봐요.", "이번 달 관리비 명세서 보기", 0], ["💡", "공과금 아끼기", "안 쓰는 플러그를 뽑고 보일러 온도를 1~2도만 낮춰도 요금이 줄어요.", "보일러 온도 1도 낮춰 보기", 0], ["📈", "청약 가점", "청약 가점은 무주택 기간, 부양가족 수, 청약통장 가입 기간으로 정해져요. 일찍 가입하면 기간 점수가 쌓여요.", "청약홈에서 내 가점 계산해 보기", 1], ["🏘️", "전세와 월세 비교", "전세 보증금을 대출로 마련하면 대출 이자가 사실상 월세예요. 이자와 월세를 직접 비교해 봐요.", "전세 대출 이자와 월세 비교하기", 0], ["🔑", "보증금 돌려받기 미리 챙기기", "계약이 끝나기 전에 나간다고 미리 알려야 보증금을 제때 받기 쉬워요. 계약서의 통보 기한을 확인해요.", "내 계약 만료일 확인하기", 0], ["🔗", "문자 속 링크는 누르지 않기", "택배, 청첩장, 부고처럼 보이는 문자 속 링크로 악성 앱이 깔릴 수 있어요.", "모르는 번호 문자 링크 누르지 않기", 0], ["👪", "가족 사칭 메신저", "'엄마 나 폰 고장났어'처럼 가족인 척 돈을 요구하면 꼭 전화로 직접 확인해요.", "가족과 확인용 질문 하나 정하기", 0], ["🛑", "사기 당했다면 지급정지", "사기로 돈을 보냈다면 바로 112나 은행에 지급정지를 요청해요. 빠를수록 돌려받을 가능성이 커요.", "112와 은행 고객센터 번호 저장하기", 0], ["🔐", "명의 도용 막기", "명의도용 방지서비스(엠세이퍼)로 내 이름으로 휴대폰이 몰래 개통되는 걸 막을 수 있어요.", "엠세이퍼에서 개통 현황 조회하기", 0], ["🧑‍💼", "통장 빌려주면 범죄", "통장이나 카드만 빌려주면 돈을 준다는 제안은 범죄에 쓰여요. 빌려준 사람도 처벌받을 수 있어요.", "통장 대여 제안은 무조건 거절하기", 0], ["📲", "원격 앱 설치 요구", "상담원이 원격제어 앱을 깔라고 하면 바로 끊어요. 내 폰과 계좌를 통째로 넘기는 거예요.", "폰에 모르는 원격 앱 없는지 확인하기", 0], ["👵", "국민연금은 기본 노후 소득", "직장인은 월급에서 국민연금이 자동으로 빠져요. 나중에 받는 기본 노후 소득이 돼요.", "국민연금 앱에서 예상 연금액 보기", 0], ["🧳", "퇴직금은 굴리기", "이직할 때 받는 퇴직금은 IRP로 받아 두면 세금을 미루고 노후 자금으로 이어 갈 수 있어요.", "내 퇴직연금 계좌 확인하기", 1], ["⏰", "노후 준비는 일찍 작게", "20대에 시작한 월 10만 원이 40대에 시작한 월 30만 원보다 클 수 있어요. 복리가 시간을 먹고 자라기 때문이에요.", "노후용으로 매달 얼마 넣을지 정하기", 0], ["📄", "근로계약서 꼭 받기", "근로계약서에는 월급, 근무시간, 수당이 적혀 있어요. 나중에 문제가 생겼을 때 나를 지켜 줘요.", "내 근로계약서가 어디 있는지 확인하기", 0], ["🕐", "최저임금과 주휴수당", "일주일에 15시간 이상 일하면 주휴수당을 받을 수 있어요. 시급이 올해 최저임금 이상인지도 확인해요.", "내 시급과 올해 최저임금 비교하기", 1], ["🧾", "4대보험 확인", "월급에서 국민연금, 건강보험, 고용보험이 빠지는지 확인해요. 고용보험이 있어야 실업급여를 받을 수 있어요.", "급여 명세서의 4대보험 항목 보기", 0], ["💼", "실업급여", "원치 않게 일을 그만두고 고용보험 가입 기간 같은 조건을 채우면 구직급여를 받을 수 있어요.", "고용24에서 조건 확인해 보기", 1], ["📈", "연봉 협상은 숫자로", "내가 한 일을 숫자로 정리해 두면 연봉 협상이 쉬워져요. 평소에 성과를 기록해 두세요.", "이번 달 내가 한 일 한 줄 기록하기", 0], ["💵", "연봉과 실수령액", "연봉을 12로 나눈 금액이 그대로 들어오지 않아요. 세금과 4대보험을 빼고 들어오고, 연봉이 높을수록 떼는 비율도 커져요.", "실수령액 계산기로 확인해 보기", 0], ["🎉", "첫 월급 계획", "첫 월급은 쓰고 싶은 게 많지만 저축 비율을 이때 정해야 습관이 돼요. 처음부터 일부를 떼어 두세요.", "다음 월급의 저축 비율 정하기", 0], ["👨‍👩‍👧", "가족 지원도 예산에", "부모님 용돈이나 가족 지원은 고정비처럼 미리 정해 두면 매달 흔들리지 않아요.", "가족 지원 금액을 고정비로 적어 두기", 0], ["📖", "나에게 하는 투자", "자격증, 공부, 건강에 쓰는 돈은 미래 소득을 늘리는 투자가 될 수 있어요. 대신 목표를 분명히 해요.", "올해 배우고 싶은 것 하나 적기", 0], ["🌟", "완벽함보다 꾸준함", "가계부도 저축도 한두 번 놓쳐도 괜찮아요. 다시 시작하는 사람이 결국 돈을 모아요.", "오늘 기록 하나 남기기", 0]];
  try { var fincss = document.createElement("style"); fincss.textContent = ".px-fin{padding:18px 20px}.px-fin-h{display:flex;justify-content:space-between;align-items:center;font-size:14px;color:var(--text2);font-weight:600}.px-fin-h small{font-size:12px;font-variant-numeric:tabular-nums;opacity:.8}.px-fin-t{display:flex;align-items:center;gap:8px;margin:10px 0 6px;font-size:18px;font-weight:700;color:var(--text-strong);letter-spacing:-.3px;word-break:keep-all}.px-fin-t i{font-style:normal;font-size:22px}.px-fin p{margin:0;font-size:15px;line-height:1.6;color:var(--text);word-break:keep-all}.px-fin-try{margin-top:12px;padding:11px 14px;border-radius:12px;background:var(--accent-soft);font-size:14px;line-height:1.5;color:var(--text-strong);word-break:keep-all}.px-fin-try b{display:block;font-size:12px;color:var(--accent-ink);margin-bottom:2px}.px-fin-ck{display:block;margin-top:8px;font-size:12px;color:var(--text2);word-break:keep-all}.px-fin-btn{display:block;width:100%;margin-top:12px;border:0;border-radius:14px;padding:13px;font-size:15px;font-weight:700;background:var(--accent);color:#fff}.px-fin-btn:active{transform:scale(.98)}.px-fin-ok{margin-top:12px;text-align:center;font-size:14px;font-weight:600;color:var(--good-ink)}.px-fin-ok small{font-weight:500;color:var(--text2)}.px-fin.done p,.px-fin.done .px-fin-try{opacity:.85}"; document.head.appendChild(fincss); } catch (e) {}
  function finState() { return ls("pp-fin", { n: 0, d: "", st: 0 }); }
  function finHTML() {
    var S = finState(), readToday = S.d === TODAY, i = readToday ? S.n - 1 : S.n, c = FIN[((i % FIN.length) + FIN.length) % FIN.length], no = (i % FIN.length) + 1;
    return '<div class="card px-fin' + (readToday ? " done" : "") + '"><div class="px-fin-h"><span>📘 오늘의 금융 상식</span><small>' + FIN.length + "장 중 " + no + "번째" + "</small></div>" +
      '<div class="px-fin-t"><i>' + c[0] + "</i>" + esc(c[1]) + "</div><p>" + esc(c[2]) + "</p>" +
      '<div class="px-fin-try"><b>오늘 해 볼 것</b>' + esc(c[3]) + "</div>" +
      (c[4] ? '<small class="px-fin-ck">숫자와 제도는 바뀔 수 있어요. 신청 전엔 공식 안내를 꼭 확인해요</small>' : "") +
      (readToday ? '<div class="px-fin-ok">✅ 오늘 카드 읽었어요' + (S.st > 1 ? " (" + S.st + "일 연속)" : "") + "<br><small>내일 새 카드가 와요</small></div>"
        : '<button class="px-fin-btn" data-px="finread">읽었어요 ✓</button>') + "</div>";
  }
  function finRead() {
    var S = finState(); if (S.d === TODAY) return;
    S.st = S.d === addDays(TODAY, -1) ? (S.st || 0) + 1 : 1; S.n = (S.n || 0) + 1; S.d = TODAY; lsSet("pp-fin", S);
    var b = document.querySelector(".px-fin"); if (b) b.outerHTML = finHTML();
    toast(S.st > 1 ? "📘 " + S.st + "일 연속 금융 공부! 멍멍 👏" : "📘 오늘 한 장 끝! 내일 또 만나요");
  }

  // ───────── 🔟 조사단 TOP 10 (v327) ─────────
  var X10_CSS = ".px-plus{flex:none;border:0;border-radius:10px;width:34px;height:34px;font-size:20px;font-weight:700;background:var(--accent-soft);color:var(--accent-ink)}.px-acc{display:flex;align-items:center;gap:8px;margin:-4px 0 10px;font-size:13px;font-weight:600;color:var(--accent-ink);font-variant-numeric:tabular-nums}.px-acc button{border:0;background:var(--fill);border-radius:8px;padding:2px 8px;color:var(--text2)}.px-editrow{display:flex;gap:8px}.px-editrow .px-edit{flex:1}" +
    ".px-x .title small{font-weight:500}.px-xrow{display:flex;justify-content:space-between;align-items:center;gap:10px;padding:9px 0;border-top:1px solid var(--line,rgba(127,127,127,.15));font-size:14px}.px-xrow:first-of-type{border-top:0}.px-xrow span{color:var(--text);word-break:keep-all}.px-xrow span small{display:block;font-size:12px;color:var(--text2)}.px-xrow b{white-space:nowrap;font-variant-numeric:tabular-nums;color:var(--text-strong)}" +
    ".px-xbig{font-size:26px;font-weight:800;letter-spacing:-.5px;color:var(--text-strong);margin:6px 0 2px;font-variant-numeric:tabular-nums}.px-xsub{font-size:13px;color:var(--text2);word-break:keep-all;line-height:1.5}" +
    ".px-xbtns{display:flex;gap:8px;margin-top:12px}.px-xbtns button{flex:1;border:0;border-radius:12px;padding:11px 8px;font-size:14px;font-weight:600;background:var(--fill);color:var(--text)}.px-xbtns button.pri{background:var(--accent);color:#fff}" +
    ".px-bars{display:flex;align-items:flex-end;gap:8px;height:130px;margin:14px 0 4px;position:relative}.px-bars>div{flex:1;display:flex;flex-direction:column;align-items:center;justify-content:flex-end;height:100%;gap:4px;font-size:11px;color:var(--text2)}.px-bars i{display:block;width:100%;max-width:34px;border-radius:7px 7px 3px 3px;background:var(--accent);opacity:.85}.px-bars .cur i{opacity:.4;background:repeating-linear-gradient(45deg,var(--accent) 0 5px,transparent 5px 9px);border:1px solid var(--accent)}.px-bars .hi i{background:var(--bad)}.px-bars em{font-style:normal;height:14px;line-height:14px}.px-bars small{font-size:11px;font-variant-numeric:tabular-nums;color:var(--text2)}.px-avg{position:absolute;left:0;right:0;border-top:1.5px dashed var(--text2);opacity:.6}" +
    "body.px-priv #app b,body.px-priv #app .big,body.px-priv #app .num,body.px-priv #app .px-xbig,body.px-priv #app .px-bars small,body.px-priv #sheet b{filter:blur(7px);transition:filter .2s}" +
    "#pxpriv{position:fixed;top:calc(env(safe-area-inset-top,0px) + 8px);left:50%;transform:translateX(-50%);z-index:60;border:0;border-radius:999px;padding:7px 14px;font-size:13px;font-weight:700;background:rgba(20,20,24,.82);color:#fff;box-shadow:0 4px 14px rgba(0,0,0,.25);display:none}body.px-priv #pxpriv{display:block}";
  try { var x10css = document.createElement("style"); x10css.textContent = X10_CSS; document.head.appendChild(x10css); } catch (e) {}
  function xVar(e) { return !(e.fx >= 0) && !SAV_CAT.test(e.cat || "") ? Math.max(0, vAmt(e)) : 0; }
  function xMS(y, m) { try { return monthStats(ENTRIES, y, m, TODAY, SET, CARDS); } catch (e) { return null; } }
  function xPrevYM(y, m, n) { var d = new Date(y, m - 1 - n, 1); return [d.getFullYear(), d.getMonth() + 1]; }
  function xNorm(t) { return String(t || "").toLowerCase().replace(/[\s\d()\[\]/.,\u00B7-]+/g, ""); }
  function xT() { return keyParts(TODAY); }

  // ① 🙈 금액 가리기 모드
  function privOn() { return LS.get("pp-priv") === "1"; }
  function privApply() {
    document.body.classList.toggle("px-priv", privOn());
    if (!document.getElementById("pxpriv")) { var b = document.createElement("button"); b.id = "pxpriv"; b.textContent = "🙈 금액 가리는 중 (눌러서 보기)"; b.onclick = function () { privSet(false); }; document.body.appendChild(b); }
  }
  function privSet(v) { LS.set("pp-priv", v ? "1" : "0"); privApply(); toast(v ? "🙈 금액을 가렸어요. 위의 알약을 누르면 다시 보여요" : "👀 금액이 다시 보여요"); }
  setTimeout(privApply, 0);

  // ② ⏱️ 일한 시간으로 보기 (월 실수령액 ÷ 209시간)
  function xHours(v, hr) { var mins = Math.round(v / hr * 60); if (mins >= 200 * 60) return "약 " + num(Math.round(mins / 480)) + "일 (하루 8시간)"; if (mins >= 600) return "약 " + Math.round(mins / 60) + "시간"; return mins < 60 ? mins + "분" : Math.floor(mins / 60) + "시간" + (mins % 60 ? " " + (mins % 60) + "분" : ""); }
  function workHTML(s) {
    if (!s || !s.isCurrent) return "";
    var inc = (SET.profile && +SET.profile.income) || 0;
    if (!inc) return '<div class="card px-x"><div class="title">⏱️ 일한 시간으로 보기</div><div class="px-xsub">월 실수령액을 넣으면 쓴 돈이 몇 시간 일한 값인지 알려 줘요</div><div class="px-xbtns"><button class="pri" data-act="profile">실수령액 넣기</button></div></div>';
    var hr = inc / 209, L = monthList(s.y, s.m), V = L.reduce(function (a, e) { return a + xVar(e); }, 0), tV = L.filter(function (e) { return e.key === TODAY; }).reduce(function (a, e) { return a + xVar(e); }, 0);
    var big = L.filter(function (e) { return xVar(e) > 0; }).sort(function (a, b) { return xVar(b) - xVar(a); })[0];
    return '<div class="card px-x"><div class="title">⏱️ 일한 시간으로 보기 <small>시급 ' + won(Math.round(hr)) + " 기준</small></div>" +
      '<div class="px-xrow"><span>이번 달 생활비</span><b>' + xHours(V, hr) + "</b></div>" +
      '<div class="px-xrow"><span>오늘 쓴 돈</span><b>' + (tV ? xHours(tV, hr) : "0분 🌱") + "</b></div>" +
      (big ? '<div class="px-xrow"><span>이번 달 가장 큰 지출<small>' + esc(big.item || big.cat) + " " + won(xVar(big)) + "</small></span><b>" + xHours(xVar(big), hr) + "</b></div>" : "") +
      '<div class="px-xsub" style="margin-top:6px">한 달 209시간 일한다고 보고 계산했어요</div></div>';
  }

  // ③ 🗓️ 이번 주 쓸 수 있는 돈
  function weekHTML(s) {
    if (!s || !s.isCurrent || !s.budget || !(s.perDay > 0)) return "";
    var mon = mondayOf(TODAY), sun = addDays(mon, 6), last = dkey(s.y, s.m, s.days), end = sun < last ? sun : last, rw = 0, k;
    for (k = TODAY; k <= end; k = addDays(k, 1)) rw++;
    var spent = monthList(s.y, s.m).filter(function (e) { return e.key >= mon && e.key < TODAY; }).reduce(function (a, e) { return a + xVar(e); }, 0) + (s.todayVar || 0);
    // 홈의 "오늘 쓸 수 있는 돈"과 같은 계산: 오늘 남은 돈 + 내일부터 하루 몫 × 남은 날 (오늘 넘게 쓴 돈은 남은 날에 나눠서 반영)
    var tv = s.todayVar || 0, tl = Math.max(0, s.perDay - tv), R1 = Math.max(0, (s.remainDays || 1) - 1);
    var tmr = R1 > 0 ? Math.floor(Math.max(0, s.left - tl) / R1 / 100) * 100 : 0;
    var can = tv ? tl + tmr * (rw - 1) : s.perDay * rw;
    var how = !tv ? "하루 " + won(s.perDay) + " 기준" : rw > 1 ? "오늘 남은 " + won(tl) + " + 내일부터 하루 " + won(tmr) + " × " + (rw - 1) + "일" : "오늘 남은 돈이에요";
    return '<div class="card px-x"><div class="title">🗓️ 이번 주 <small>' + keyParts(mon).m + "/" + keyParts(mon).d + "~" + keyParts(end).m + "/" + keyParts(end).d + "</small></div>" +
      '<div class="px-xrow"><span>이번 주 지금까지 쓴 돈</span><b>' + won(spent) + "</b></div>" +
      '<div class="px-xrow"><span>남은 ' + rw + "일 동안 쓸 수 있는 돈<small>" + how + "</small></span><b>" + won(can) + "</b></div></div>";
  }

  // ④ 🧹 중복 기록 감지
  function dupList() {
    var ok = ls("pp-dupok", {}), from = addDays(TODAY, -14), g = {};
    nowE().forEach(function (e) { if (e.key < from || !(e.amount > 0)) return; var k = e.key + "|" + e.amount + "|" + xNorm(e.item || e.cat) + "|" + (e.card || ""); (g[k] = g[k] || []).push(e); });
    return Object.keys(g).filter(function (k) { return g[k].length >= 2 && !ok[k]; }).map(function (k) { return { k: k, e: g[k][0], n: g[k].length }; }).slice(0, 3);
  }
  function dupHTML() {
    var D = dupList(); if (!D.length) return "";
    return '<div class="card px-x"><div class="title">🧹 혹시 두 번 적었나요?</div><div class="px-xsub">같은 날, 같은 금액, 같은 항목이 두 번 있어요. 진짜 두 번 샀으면 그대로 두면 돼요</div>' +
      D.map(function (d) { return '<div class="px-xrow"><span>' + esc(d.e.item || d.e.cat) + "<small>" + keyParts(d.e.key).m + "/" + keyParts(d.e.key).d + " " + d.n + "번 " + esc(d.e.card || "") + '</small></span><button class="px-ntx" style="border:0;border-radius:10px;padding:7px 10px;background:var(--fill);color:var(--text);font-size:13px;font-weight:600" data-px="dupok" data-v="' + esc(d.k) + '">둘 다 맞아요</button></div>'; }).join("") +
      '<div class="px-xbtns"><button class="pri" data-px="dupgo">내역에서 고치기</button></div></div>';
  }

  // ⑤ 🔁 매달 나가는 지출 → 고정비 후보
  function recurList() {
    var t = xT(), ok = ls("pp-recok", {}), M = [], i;
    for (i = 1; i <= 3; i++) M.push(xPrevYM(t.y, t.m, i));
    var maps = M.map(function (ym) { var g = {}; nowE().forEach(function (e) { if (e.y !== ym[0] || e.m !== ym[1] || e.fx >= 0 || SAV_CAT.test(e.cat || "") || !e.item) return; var k = xNorm(e.item); if (k.length < 2) return; (g[k] = g[k] || { n: e.item, a: [], d: [] }); g[k].a.push(e.amount); g[k].d.push(e.d); }); return g; });
    return Object.keys(maps[0]).filter(function (k) {
      if (ok[k] || !maps[1][k] || !maps[2][k]) return false;
      var a = [maps[0][k], maps[1][k], maps[2][k]].map(function (x) { return x.a.length === 1 ? x.a[0] : -1; });
      if (a.indexOf(-1) >= 0) return false;
      var mx = Math.max.apply(null, a), mn = Math.min.apply(null, a); return mn > 0 && (mx - mn) / mx <= 0.1;
    }).map(function (k) { var r = { k: k, n: maps[0][k].n, a: maps[0][k].a[0], d: maps[0][k].d[0] }; nowE().forEach(function (e) { if (e.y === t.y && e.m === t.m && !(e.fx >= 0) && e.item && xNorm(e.item) === k && e.amount !== r.a) { r.was = r.a; r.a = e.amount; } }); return r; }).sort(function (a, b) { return b.a - a.a; }).slice(0, 4);
  }
  function recurHTML() {
    var R = recurList(); if (!R.length) return "";
    return '<div class="card px-x"><div class="title">🔁 매달 나가는 것 같아요</div><div class="px-xsub">3달 연속 비슷한 금액이에요. 고정비로 등록하면 하루에 쓸 수 있는 돈이 더 정확해져요</div>' +
      R.map(function (r) { return '<div class="px-xrow"><span>' + esc(r.n) + "<small>매달 " + r.d + "일쯤, 1년이면 " + wonS(r.a * 12) + "원" + (r.was ? ", 이번 달부터 " + (r.a > r.was ? "올랐어요" : "내렸어요") : "") + "</small></span><b>" + won(r.a) + '</b><button style="border:0;border-radius:10px;padding:7px 10px;background:var(--fill);color:var(--text);font-size:13px;font-weight:600" data-px="recok" data-v="' + esc(r.k) + '">아니에요</button></div>'; }).join("") +
      '<div class="px-xbtns"><button class="pri" data-px="recadd" data-v="' + esc(R[0].n) + '" data-a="' + R[0].a + '">' + (R.length > 1 ? esc(R[0].n) + "부터 " : "") + "고정비로 등록하기</button></div></div>";
  }
  function recAdd(b) {
    var n = b.getAttribute("data-v") || "", a = +b.getAttribute("data-a") || 0, s = document.querySelector('[data-act="settings"]'); if (!s) return; s.click();
    setTimeout(function () { var fn = document.getElementById("fxn"), fa = document.getElementById("fxa"); if (!fn || !fa) return; fn.value = n; fa.value = num(a); fa.dispatchEvent(new Event("input"));
      var row = fn.closest(".fixin") || fn; try { row.scrollIntoView({ block: "center", behavior: "smooth" }); } catch (e) { row.scrollIntoView(); } row.classList.add("px-flash"); setTimeout(function () { row.classList.remove("px-flash"); }, 1800);
      toast("📌 " + n + " " + won(a) + "을 채워 뒀어요. ＋를 누르고 저장하면 끝나요"); }, 450);
  }

  // ⑥ 📆 다음 달 예산 추천 (지난 3달 평균)
  function budRec() {
    var t = xT(), xs = [], i;
    var st0 = startKey(ENTRIES) || ""; for (i = 1; i <= 3; i++) { var ym = xPrevYM(t.y, t.m, i), s = xMS(ym[0], ym[1]); if (st0.slice(0, 7) === ym[0] + "-" + ("0" + ym[1]).slice(-2) && +st0.slice(8) > 7) continue; if (s && s.count >= 10) xs.push({ v: Math.max(0, s.variable), f: Math.max(0, s.fixedSpend || 0) }); }
    if (xs.length < 2) return null;
    /* v579: 지난달 고정비가 비어 있어도(이체로 적은 월세 등) 이번 달 고정비를 그대로 더해요. 고정비는 아낄 대상이 아니라서 5%는 생활비에서만 */
    var cur = xMS(t.y, t.m), fx = Math.max(cur && cur.fixedSpend || 0, xs.reduce(function (a, b) { return a + b.f; }, 0) / xs.length), av = xs.reduce(function (a, b) { return a + b.v; }, 0) / xs.length, avg = av + fx;
    return { avg: avg, n: xs.length, rec: Math.round((av * 0.95 + fx) / 10000) * 10000, safe: Math.round(avg / 10000) * 10000 };
  }
  function budRecHTML(s) {
    var R = budRec(); if (!R) return "";
    var t = xT(), nym = +TODAY.slice(8) <= 7 ? [t.y, t.m] : xPrevYM(t.y, t.m, -1), nm = nym[1], nk = nym[0] + "-" + ("0" + nm).slice(-2), set0 = (SET.budgetMonths || {})[nk] || 0;
    return '<div class="card px-x"><div class="title">📆 ' + nm + "월 예산 추천 <small>지난 " + R.n + "달 평균</small></div>" +
      '<div class="px-xrow"><span>지난 ' + R.n + "달 평균 (생활비와 고정비)</span><b>약 " + won(Math.round(R.avg / 1000) * 1000) + "</b></div>" +
      '<div class="px-xrow"><span>그대로 가기</span><b>' + won(R.safe) + "</b></div>" +
      '<div class="px-xrow"><span>꼬집이 추천 (5% 아끼기)<small>한 번에 크게 줄이면 금방 포기해요. 조금씩 줄여요</small></span><b style="color:var(--accent-ink)">' + won(R.rec) + "</b></div>" +
      (s && s.budget ? '<div class="px-xsub" style="margin-top:4px">지금 예산은 ' + won(s.budget) + (s.budget < R.avg * 0.8 ? "이에요. 평균보다 많이 낮아서 버티기 힘들 수 있어요" : s.budget > R.avg * 1.3 ? "이에요. 평균보다 " + wonS(Math.round((s.budget - R.avg) / 10000) * 10000) + "원 넉넉해요. 남는 만큼은 월초에 저축으로 먼저 옮겨 두면 좋아요" : "이에요") + "</div>" : "") +
      (set0 ? '<div class="px-xsub" style="margin-top:4px">✅ ' + nm + "월 예산은 " + won(set0) + "으로 정해 뒀어요</div>" : "") +
      '<div class="px-xbtns">' + (set0 === R.rec ? "" : '<button class="pri" data-px="budrecset" data-v="' + R.rec + '" data-k="' + nk + '">' + wonS(R.rec) + "원으로 정하기</button>") + '<button data-act="settings">직접 정하기</button></div></div>';
  }

  // ⑦ 📈 6개월 흐름
  function trendHTML() {
    var t = xT(), B = [], i;
    for (i = 5; i >= 0; i--) { var ym = xPrevYM(t.y, t.m, i), s = xMS(ym[0], ym[1]); B.push({ m: ym[1], v: s ? s.variable : 0, cur: i === 0, has: s && s.count > 0 }); }
    var past = B.filter(function (b) { return !b.cur && b.has; }); if (past.length < 2) return "";
    var mx = Math.max.apply(null, B.map(function (b) { return b.v; })) || 1, avg = past.reduce(function (a, b) { return a + b.v; }, 0) / past.length, hi = past.slice().sort(function (a, b) { return b.v - a.v; })[0];
    return '<div class="card px-x"><div class="title">📈 6개월 생활비 흐름 <small>점선은 평균 ' + wonS(Math.round(avg)) + "원</small></div>" +
      '<div class="px-bars"><span class="px-avg" style="bottom:' + Math.round(18 + avg / mx * 84) + 'px"></span>' + B.map(function (b) { return '<div class="' + (b.cur ? "cur" : b === hi ? "hi" : "") + '"><small>' + (b.has ? short(b.v) : "") + '</small><i style="height:' + Math.max(2, Math.round(b.v / mx * 84)) + 'px"></i><em>' + b.m + "월</em></div>"; }).join("") + "</div>" +
      '<div class="px-xsub">빨간 막대가 가장 많이 쓴 달(' + hi.m + "월)이에요. 빗금은 진행 중인 이번 달이에요</div></div>";
  }

  // ⑧ 🎁 올해 결산
  function yearHTML() {
    var t = xT(), y = t.y, ms = [], m;
    for (m = 1; m <= t.m; m++) { var s = xMS(y, m); if (s && s.count > 0) ms.push({ m: m, v: s.variable, f: Math.max(0, s.fixedSpend || 0), n: s.count }); }
    if (ms.length < 2 && t.m < 12) return "";
    if (!ms.length) return "";
    var tot = ms.reduce(function (a, b) { return a + b.v; }, 0), cnt = ms.reduce(function (a, b) { return a + b.n; }, 0), full = ms.filter(function (b) { return b.m < t.m; });
    var hi = ms.slice().sort(function (a, b) { return b.v - a.v; })[0], lo = (full.length ? full : ms).slice().sort(function (a, b) { return a.v - b.v; })[0];
    var C = catSum(nowE().filter(function (e) { return e.y === y && !(e.fx >= 0); })), top = Object.keys(C).sort(function (a, b) { return C[b] - C[a]; }).slice(0, 3);
    var saved = (typeof WISH !== "undefined" ? WISH : []).filter(function (w) { return w.status === "gaveup" && String(w.doneAt || "").slice(0, 4) === String(y); }).reduce(function (a, w) { return a + (+w.price || 0); }, 0);
    return '<div class="card px-x"><div class="title">🎁 ' + y + "년 결산 <small>" + ms[0].m + "월" + (ms.length > 1 ? "~" + ms[ms.length - 1].m + "월" : "") + " 기록 기준</small></div>" +
      '<div class="px-xbig">' + won(tot) + '</div><div class="px-xsub">올해 생활비 (고정비 빼고), 기록 ' + num(cnt) + "건</div>" +
      (ms.length > 1 ? '<div class="px-xrow" style="margin-top:8px"><span>한 달 평균</span><b>' + won(Math.round(tot / ms.length)) + "</b></div>" +
      '<div class="px-xrow"><span>가장 많이 쓴 달</span><b>' + hi.m + "월 " + wonS(hi.v) + "원</b></div>" +
      (lo !== hi ? '<div class="px-xrow"><span>가장 아낀 달</span><b>' + lo.m + "월 " + wonS(lo.v) + "원</b></div>" : "") : "") +
      (top.length ? '<div class="px-xrow"><span>많이 쓴 곳 TOP ' + top.length + "</span><b>" + top.map(function (c) { return esc(c); }).join(", ") + "</b></div>" : "") +
      (saved ? '<div class="px-xrow"><span>🧊 위시 냉장고로 지킨 돈</span><b style="color:var(--good-ink)">' + won(saved) + "</b></div>" : "") + "</div>";
  }

  // ⑨ 📤 CSV 내보내기 (엑셀, 구글 시트용)
  function csvExport() {
    var q = function (v) { var num0 = typeof v === "number"; v = String(v == null ? "" : v); if (!num0 && /^[=+@\t\r-]/.test(v)) v = "'" + v; return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
    var rows = [["날짜", "카테고리", "항목", "금액", "결제수단", "고정비"]].concat(ENTRIES.slice().sort(function (a, b) { return a.key < b.key ? -1 : a.key > b.key ? 1 : a.id - b.id; }).map(function (e) { return [e.key, e.cat, e.item, e.amount, e.card || "", e.fx >= 0 ? "고정비" : ""]; }));
    var csv = "﻿" + rows.map(function (r) { return r.map(q).join(","); }).join("\r\n"), name = "pinch-pennies-" + TODAY + ".csv";
    try {
      var f = new File([csv], name, { type: "text/csv" });
      if (navigator.canShare && navigator.canShare({ files: [f] })) { navigator.share({ files: [f], title: name }).catch(function () {}); return; }
    } catch (e) {}
    var a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" })); a.download = name; document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 2000);
    toast("📤 " + num(rows.length - 1) + "건을 CSV로 내보냈어요");
  }

  // ⑩ 🐶 같은 곳에 3일 연속 쓰면 꼬집이가 한마디
  var NAG_CAT = /카페|커피|배달|간식|디저트|술|편의점|쇼핑|외식|택시|게임|빵/;
  function streakNag() {
    if (BOOT.demo || LS.get("pp-streaknag") === TODAY) return;
    var by = {}; nowE().forEach(function (e) { if (xVar(e) > 0 && NAG_CAT.test(e.cat || "")) (by[e.cat] = by[e.cat] || {})[e.key] = 1; });
    var best = null; Object.keys(by).forEach(function (c) { var n = 0, k = by[c][TODAY] ? TODAY : addDays(TODAY, -1); while (by[c][k]) { n++; k = addDays(k, -1); } if (n >= 3 && (!best || n > best.n)) best = { c: c, n: n }; });
    if (!best) return;
    LS.set("pp-streaknag", TODAY);
    var lines = ["멍! " + best.c + " " + best.n + "일 연속이에요. 오늘은 쉬어 가는 날 어때요? 🐶", best.c + "에 " + best.n + "일째 출근 도장 찍는 중이에요… 사장님이 알아보겠어요 👀", best.n + "일 연속 " + best.c + "! 내일 하루만 참으면 꼬집이가 칭찬해 줄게요 🦴"];
    if (typeof window.pinchSay === "function") window.pinchSay("text", { text: lines[Math.floor(Math.random() * lines.length)], delay: 7000 });
  }

  // 🌶️ 꼬집이 맛 (잔소리 강도): 1 순한 맛, 2 보통 맛, 3 매운 맛(기본, 원래 설정)
  function nagLv() { var v = +LS.get("pp-naglv"); return v >= 1 && v <= 3 ? v : 3; }
  window.ppNagLv = nagLv;
  function nagLabel() { return "🌶️ 꼬집이 맛: " + ["", "🌱 순한 맛", "🌶️ 보통 맛", "🔥 매운 맛"][nagLv()]; }
  // 🧘 심플 모드: 예산, 빠른 기록, 최근 내역만
  var SIMPLE_K = ["dup", "payday", "budget", "quick", "recent"];

  // ═══ ROUNDS START
  // 🔁 10라운드 개선 루프 (v331~)
  var RX_CSS = ".px-rch{display:flex;gap:6px;flex-wrap:wrap;margin-top:10px}.px-chip{border:0;border-radius:12px;padding:8px 0;min-width:0;flex:1 1 0;font-size:13px;font-weight:600;background:var(--fill);color:var(--text);display:flex;flex-direction:column;align-items:center;gap:2px;line-height:1.2}.px-chip small{font-size:11px;font-weight:500;color:var(--text2)}.px-chip.on{background:var(--accent);color:#fff}.px-chip.on small{color:rgba(255,255,255,.85)}.px-chip.ok{background:var(--good-soft,rgba(40,180,100,.15));color:var(--good-ink,#1a8f4f)}.px-chip.bad{background:var(--bad-soft,rgba(240,68,82,.12));color:var(--bad,#f04452)}.px-chip:disabled{opacity:.55}" +
    ".px-up,.px-xrow b.px-up{color:var(--bad,#f04452)}.px-dn,.px-xrow b.px-dn{color:var(--good-ink,#1a8f4f)}.px-xbig.bad{color:var(--bad,#f04452)}";
  try { var rxcss = document.createElement("style"); rxcss.textContent = RX_CSS; document.head.appendChild(rxcss); } catch (e) {}
  function rxAddSec(k, label, after, core) { SEC[k] = label; if (DEF.indexOf(k) < 0) { var i = DEF.indexOf(after); DEF.splice(i >= 0 ? i + 1 : DEF.length, 0, k); } if (core && HOME_CORE.indexOf(k) < 0) HOME_CORE.push(k); }
  function rxBtn(a, v, txt, cls) { return '<button class="' + (cls || "") + '" data-px="' + a + '"' + (v != null ? ' data-v="' + esc(String(v)) + '"' : "") + ">" + txt + "</button>"; }
  var RXH = {}, RXA = [], RXS = [], RXC = [], RXW = [], RXU = {};
  var RX = { home: function (parts, s) { Object.keys(RXH).forEach(function (k) { try { parts[k] = RXH[k](s) || ""; } catch (e) { console.error(e); parts[k] = ""; } }); },
    an: function (s) { return RXA.map(function (f) { try { return f(s) || ""; } catch (e) { console.error(e); return ""; } }).join(""); },
    set: function () { return RXS.map(function (f) { try { return f() || ""; } catch (e) { return ""; } }).join(""); },
    ch: function () { return RXC.map(function (f) { try { return f() || ""; } catch (e) { console.error(e); return ""; } }).join(""); },
    wish: function () { return RXW.map(function (f) { try { return f() || ""; } catch (e) { console.error(e); return ""; } }).join(""); },
    urgent: function (k, parts) { try { return !!(RXU[k] && RXU[k](parts)); } catch (e) { return false; } } };
  var RXK = {}; window.ppxRXH = RXH; efOutReg();
  RXK.recadd = function (v, b) { recAdd(b); };
  function hbOn() { return LS.get("pp-hidebig") === "1"; } function hbApply() { document.body.classList.toggle("px-hb", hbOn()); document.querySelectorAll(".eyebtn").forEach(function (x) { x.setAttribute("aria-label", hbOn() ? "금액 보이기" : "금액 가리기"); x.setAttribute("aria-pressed", hbOn() ? "true" : "false"); }); } setTimeout(hbApply, 0); document.addEventListener("ppx-render", hbApply);
  RXK.privtg = function () { LS.set("pp-hidebig", hbOn() ? "0" : "1"); hbApply(); };
  document.addEventListener("click", function (ev) {
    var b = ev.target.closest && ev.target.closest("[data-px]"); if (!b) return;
    var a = b.getAttribute("data-px"); if (RXK[a]) RXK[a](b.getAttribute("data-v"), b, ev);
  });

  // ── 2라운드 ①: 🌗 화면 테마 (자동, 밝게, 어둡게)
  function thMode() { var v = LS.get("pp-theme"); return v === "light" || v === "dark" ? v : "auto"; }
  function thFix(rules) {
    var m = thMode();
    Array.prototype.forEach.call(rules || [], function (r) {
      if (r.media && /prefers-color-scheme:\s*dark/.test(r.media.mediaText)) {
        var want = m === "dark" ? "(prefers-color-scheme: dark), (min-width: 0px)" : m === "light" ? "(prefers-color-scheme: dark) and (max-width: 0px)" : "(prefers-color-scheme: dark)";
        if (r.media.mediaText !== want) r.media.mediaText = want;
      }
      if (r.cssRules) thFix(r.cssRules);
    });
  }
  function thApply() {
    Array.prototype.forEach.call(document.styleSheets, function (sh) { try { thFix(sh.cssRules); } catch (e) {} });
    var m = thMode(); document.documentElement.setAttribute("data-pp-theme", m);
    document.querySelectorAll('meta[name="theme-color"]').forEach(function (mt) { var dk = /dark/.test(mt.getAttribute("media") || ""); if (!mt.dataset.media) mt.dataset.media = mt.getAttribute("media") || ""; if (m === "auto") mt.setAttribute("media", mt.dataset.media); else mt.setAttribute("media", (m === "dark") === dk ? "all" : "not all"); });
  }
  try { thApply(); new MutationObserver(function () { if (thMode() !== "auto") thApply(); }).observe(document.head, { childList: true }); } catch (e) {}
  setTimeout(thApply, 0);
  var TH_L = { auto: "📱 폰 설정 따라가기", light: "☀️ 밝게", dark: "🌙 어둡게" };
  RXS.push(function () { return '<button class="rowbtn" data-px="theme">🌗 화면 테마: ' + TH_L[thMode()] + "</button>"; });
  RXK.theme = function (v, b) { var n = { auto: "light", light: "dark", dark: "auto" }[thMode()]; LS.set("pp-theme", n); thApply(); b.textContent = "🌗 화면 테마: " + TH_L[n]; toast("🌗 " + TH_L[n]); };

  // ── 2라운드 ②: 🌱 무지출 데이 예약 (다음 7일 중 미리 약속)
  function zpLoad() { return ls("pp-zplan", {}) || {}; }
  function zpSpent(k) { return nowE().filter(function (e) { return e.key === k; }).reduce(function (a, e) { return a + xVar(e); }, 0); }
  function zpHTML(s) {
    if (!s || !s.isCurrent || BOOT.demo) return "";
    var Z = zpLoad(), days = [], i, mon = keyParts(TODAY);
    for (i = 0; i < 7; i++) days.push(addDays(TODAY, i));
    var past = Object.keys(Z).filter(function (k) { return k < TODAY && keyParts(k).y === mon.y && keyParts(k).m === mon.m; }).sort();
    var kept = past.filter(function (k) { return !zpSpent(k); }).length, today = Z[TODAY], tSp = today ? zpSpent(TODAY) : 0;
    var head = today ? (tSp ? '<div class="px-xbig bad">약속이 깨졌어요 💔</div><div class="px-xsub">오늘 ' + won(tSp) + " 썼어요. 괜찮아요, 다음 약속을 지키면 돼요</div>" : '<div class="px-xbig">오늘은 무지출 약속한 날 🌱</div><div class="px-xsub">지갑은 서랍에, 카드는 앱에서 잠깐 잊어요. 자정까지 버티면 성공!</div>')
      : '<div class="px-xsub">돈 안 쓸 날을 미리 골라요. 약속한 날엔 꼬집이가 지켜볼게요 👀</div>';
    return '<div class="card px-x"><div class="title">🌱 무지출 데이 예약 <small>' + (past.length ? "이번 달 " + past.length + "번 중 " + kept + "번 성공" : "다음 7일") + "</small></div>" + head +
      '<div class="px-rch">' + days.map(function (k) { var p = keyParts(k), on = !!Z[k]; return '<button class="px-chip' + (on ? " on" : "") + '" data-px="zpt" data-v="' + k + '"' + (k === TODAY && zpSpent(k) && !on ? " disabled" : "") + ">" + DOW[dow(k)] + "<small>" + (k === TODAY ? "오늘" : p.d + "일") + "</small></button>"; }).join("") + "</div></div>";
  }
  rxAddSec("zplan", "🌱 무지출 데이 예약", "plan");
  RXH.zplan = zpHTML;
  RXU.zplan = function () { var Z = zpLoad(); return !!(Z[TODAY] || Z[addDays(TODAY, 1)]); };
  RXK.zpt = function (k) {
    var Z = zpLoad();
    if (Z[k]) { delete Z[k]; lsSet("pp-zplan", Z); renderApp(); toast("약속을 취소했어요. 다른 날로 잡아 봐요"); return; }
    if (k === TODAY && zpSpent(k)) { toast("오늘은 이미 쓴 돈이 있어요. 내일부터 잡아요"); return; }
    Z[k] = 1; lsSet("pp-zplan", Z); renderApp();
    var p = keyParts(k); toast("🌱 " + p.m + "/" + p.d + " " + DOW[dow(k)] + "요일, 무지출 약속! 꼬집이가 기억할게요");
  };
  // 약속한 날 아침에 한마디
  setTimeout(function () { try { var Z = zpLoad(); if (Z[TODAY] && !zpSpent(TODAY) && LS.get("pp-zpsay") !== TODAY && typeof window.pinchSay === "function") { LS.set("pp-zpsay", TODAY); window.pinchSay("text", { text: "오늘은 무지출 약속한 날이에요 🌱 지갑 열면 꼬집이가 알아요 🐶", delay: 6000 }); } } catch (e) {} }, 2500);

  // ── 2라운드 ③: 🏷️ 자주 사는 것 가격 변화
  function priceList() {
    var from = addDays(TODAY, -240), g = {};
    nowE().forEach(function (e) { if (e.key < from || !e.item || e.fx >= 0 || SAV_CAT.test(e.cat || "") || /구독/.test(e.cat || "") || !(e.amount > 0)) return; var k = xNorm(e.item); if (k.length < 2) return; (g[k] = g[k] || { n: e.item, L: [] }).L.push(e); });
    return Object.keys(g).map(function (k) {
      var L = g[k].L.sort(function (a, b) { return a.key < b.key ? -1 : a.key > b.key ? 1 : a.id - b.id; }); if (L.length < 3) return null;
      var last = L[L.length - 1], prev = L.slice(0, -1).map(function (e) { return e.amount; }).sort(function (a, b) { return a - b; }), med = prev[Math.floor(prev.length / 2)];
      var lo = prev[Math.floor(prev.length * 0.1)], hi = prev[Math.floor(prev.length * 0.9)]; if ((hi - lo) / med > 0.4 || med > 50000) return null;   // 수량이 들쭉날쭉한 것, 5만원 넘는 물건은 빼요 (v591)
      var yr = L.filter(function (e) { return e.key >= addDays(TODAY, -365); }).length * 365 / Math.min(365, Math.max(30, (new Date(TODAY) - new Date(L[0].key)) / 864e5));
      return { n: g[k].n, c: L.length, med: med, last: last.amount, d: last.amount - med, r: (last.amount - med) / med, yr: Math.round(yr) };
    }).filter(Boolean).sort(function (a, b) { var A = Math.abs(a.r) >= 0.05, B = Math.abs(b.r) >= 0.05; return A !== B ? (A ? -1 : 1) : b.c - a.c; }).slice(0, 6);
  }
  RXA.push(function (s) {
    if (!s || !s.isCurrent) return ""; var P = priceList(); if (P.length < 2) return "";
    var up = P.filter(function (p) { return p.r >= 0.05 && p.d >= 200; })[0];
    return '<div class="card px-x"><div class="title">🏷️ 자주 사는 것 가격 변화 <small>최근 8달</small></div><div class="px-xsub">마지막에 산 값과 평소 값을 비교했어요. 오른 건 다른 가게를 찾아볼 때예요</div>' +
      (function () { var ch = P.filter(function (p) { return Math.abs(p.r) >= 0.05 && Math.abs(p.d) >= 200; }), same = P.filter(function (p) { return ch.indexOf(p) < 0; }); P = ch.length ? ch : P.slice(0, 3); return same.length && ch.length ? '<div class="px-xsub" style="margin:0 0 4px">✅ ' + same.slice(0, 4).map(function (p) { return esc(p.n); }).join(", ") + (same.length > 4 ? " 외 " + (same.length - 4) + "개" : "") + (same.length > 4 || typeof eunNeun !== "function" ? "는" : eunNeun(same[Math.min(3, same.length - 1)].n)) + " 평소 값 그대로예요</div>" : ""; })() +
      P.map(function (p) { var big = Math.abs(p.r) >= 0.05 && Math.abs(p.d) >= 200; return '<div class="px-xrow"><span>' + esc(p.n) + "<small>" + p.c + "번 샀어요, 평소 " + won(p.med) + "</small></span><b" + (big ? ' class="' + (p.d > 0 ? "px-up" : "px-dn") + '"' : "") + ">" + won(p.last) + (big ? " " + (p.d > 0 ? "▲" : "▼") + Math.round(Math.abs(p.r) * 100) + "%" : "") + "</b></div>"; }).join("") +
      (up ? '<div class="px-xsub" style="margin-top:6px">🐶 ' + esc(up.n) + " " + won(up.d) + " 오른 걸 1년 내내 사면 " + won(up.d * up.yr) + " 더 나가요 (1년에 " + up.yr + "번 기준)</div>" : "") + "</div>";
  });
  // ── 3라운드 ①: ❓ 하루 3문제 돈 OX 퀴즈 (챌린지 탭)
  var QZ = [
    ["예금자보호는 한 금융회사에서 원금과 이자를 합쳐 1인당 최대 1억 원까지예요", 1, "2025년 9월부터 5천만 원에서 1억 원으로 올랐어요. 은행이 달라지면 따로 보호돼요"],
    ["리볼빙을 쓰면 이번 달 결제가 줄고, 넘긴 돈엔 이자도 붙지 않아요", 0, "넘긴 금액에 높은 이자가 붙어요. 카드값이 눈덩이처럼 불어나는 지름길이에요"],
    ["체크카드 소득공제율(30%)은 신용카드(15%)보다 높아요", 1, "같은 돈을 써도 체크카드가 연말정산에 두 배 유리해요"],
    ["카드 소득공제는 총급여의 25%를 넘게 쓴 금액부터 적용돼요", 1, "25%까지는 공제가 없어요. 그 전엔 혜택 좋은 신용카드, 넘으면 체크카드가 유리해요"],
    ["현금서비스는 신용점수에 아무 영향이 없어요", 0, "현금서비스를 자주 쓰면 신용점수가 떨어질 수 있어요"],
    ["적금 연 4%면 1년 동안 넣은 돈 전체에 4% 이자가 붙어요", 0, "매달 넣은 돈은 남은 기간만큼만 이자가 붙어요. 실제로는 2% 남짓이에요"],
    ["예금 이자에서는 보통 15.4%를 세금으로 떼요", 1, "이자소득세 14%에 지방소득세 1.4%를 더한 값이에요"],
    ["ISA 계좌는 일정 한도까지 이자, 배당 소득에 세금을 안 매겨요", 1, "일반형은 200만 원, 서민형은 400만 원까지 비과세예요"],
    ["연 6% 복리면 원금이 2배가 되는 데 약 12년 걸려요", 1, "72의 법칙: 72 ÷ 수익률 = 두 배가 되는 햇수"],
    ["무이자 할부는 카드 한도와 신용에 전혀 영향이 없어요", 0, "남은 할부금만큼 한도가 묶여 있고, 많이 쌓이면 대출 심사에도 잡혀요"],
    ["비상금은 수익률이 높은 주식에 넣어 두는 게 좋아요", 0, "비상금은 언제든 꺼낼 수 있고 줄어들지 않아야 해요. 파킹통장, CMA가 맞아요"],
    ["소득공제는 세금 매길 소득을 줄이고, 세액공제는 낼 세금 자체를 줄여요", 1, "그래서 같은 금액이면 보통 세액공제가 체감이 더 커요"],
    ["카드값을 며칠만 늦게 내도 신용점수에 영향을 줄 수 있어요", 1, "짧은 연체도 기록될 수 있어요. 자동이체로 막아 두는 게 최고예요"],
    ["내 신용점수를 내가 자주 조회하면 점수가 떨어져요", 0, "본인 조회는 점수에 영향이 없어요. 마음껏 확인해요"],
    ["물가가 3% 오르면 1년 뒤 같은 돈으로 살 수 있는 게 줄어요", 1, "통장에 그냥 둔 돈도 사실은 조금씩 줄어드는 셈이에요"],
    ["분산투자를 하면 손실 가능성이 0이 돼요", 0, "위험을 줄여 줄 뿐, 없애지는 못해요"],
    ["보험은 많이 들수록 무조건 이득이에요", 0, "겹치는 보장은 돈만 나가요. 꼭 필요한 보장만 남겨요"],
    ["실손보험을 두 개 들어도 실제 쓴 병원비보다 더 받을 순 없어요", 1, "나눠서 받을 뿐이에요. 중복 가입은 보험료만 두 배예요"],
    ["월급이 들어오면 먼저 저축하고 남은 돈을 쓰는 걸 선저축이라고 해요", 1, "쓰고 남은 걸 모으면 남는 게 없어요. 순서가 핵심이에요"],
    ["적금을 중간에 깨도 약속한 이자는 다 받아요", 0, "중도해지 이율은 훨씬 낮아요. 급할 땐 예금담보대출이 나을 때도 있어요"],
    ["은행 예금과 달리 펀드는 원금을 잃을 수 있어요", 1, "펀드는 예금자보호 대상이 아니에요"],
    ["금리와 기간이 같다면 원금균등 상환이 원리금균등보다 총이자가 적어요", 1, "원금을 빨리 갚을수록 이자가 줄어요. 대신 처음 부담이 커요"],
    ["연금저축은 세액공제를 받지만, 중간에 깨면 세금을 다시 낼 수 있어요", 1, "중도 인출 시 기타소득세 16.5%가 붙을 수 있어요"],
    ["고정비 1만 원을 줄이면 1년에 12만 원을 아끼는 셈이에요", 1, "고정비는 한 번 줄이면 매달 저절로 아껴져요"],
    ["카드값을 최소 결제만 해도 남은 돈엔 이자가 안 붙어요", 0, "최소 결제는 사실상 리볼빙이에요. 남은 돈에 이자가 붙어요"],
    ["CMA는 하루만 맡겨도 이자가 붙는 계좌예요", 1, "비상금이나 잠깐 쉬는 돈을 두기 좋아요"],
    ["신용카드 포인트는 유효기간이 없어요", 0, "보통 5년이 지나면 사라져요. 잊기 전에 써요"],
    ["통장 쪼개기는 돈을 용도별로 나눠 관리하는 방법이에요", 1, "생활비, 비상금, 저축을 나누면 덜 쓰게 돼요"],
    ["청년도약계좌는 정부 기여금을 받을 수 있는 적금형 상품이에요", 1, "소득 조건이 있어요. 해당되면 꼭 챙겨요"],
    ["대출이 여러 개면 금리가 높은 것부터 갚는 게 이자를 가장 많이 줄여요", 1, "눈사태 방식이라고 해요. 마음이 급하면 작은 것부터 갚는 눈덩이 방식도 있어요"]
  ];
  function qzLoad() { var Q = ls("pp-quiz", null) || {}; if (Q.d !== TODAY) { Q.d = TODAY; Q.today = 0; Q.cur = null; } Q.ok = Q.ok || 0; Q.tot = Q.tot || 0; Q.seen = Q.seen || []; return Q; }
  function qzPick(Q) { var left = QZ.map(function (x, i) { return i; }).filter(function (i) { return Q.seen.indexOf(i) < 0; }); if (!left.length) { Q.seen = []; left = QZ.map(function (x, i) { return i; }); } return left[Math.floor(Math.random() * left.length)]; }
  function qzHTML() {
    var Q = qzLoad(), done = Q.today >= 3 && !Q.ans;
    if (Q.cur == null && !done) { Q.cur = qzPick(Q); lsSet("pp-quiz", Q); }
    var q = QZ[Q.cur] || QZ[0], body;
    if (done) body = '<div class="px-xbig">오늘 3문제 끝! 🎓</div><div class="px-xsub">내일 또 3문제가 기다려요. 지금까지 ' + Q.tot + "문제 중 " + Q.ok + "문제 맞혔어요</div>";
    else if (Q.ans) body = '<div class="px-xsub" style="font-size:15px;color:var(--text);margin-top:6px">' + esc(q[0]) + '</div><div class="px-xbig' + (Q.ans === "ok" ? "" : " bad") + '">' + (Q.ans === "ok" ? "정답이에요! ⭕" : "아쉬워요, 정답은 " + (q[1] ? "⭕" : "❌")) + '</div><div class="px-xsub">' + esc(q[2]) + '</div><div class="px-xbtns"><button class="pri" data-px="qznext">' + (Q.today >= 3 ? "오늘은 여기까지" : "다음 문제 (" + (Q.today + 1) + "/3)") + "</button></div>";
    else body = '<div class="px-xsub" style="font-size:16px;font-weight:600;color:var(--text);margin-top:6px;line-height:1.5">' + esc(q[0]) + '</div><div class="px-xbtns"><button data-px="qzans" data-v="1" aria-label="맞아요" style="font-size:22px">⭕</button><button data-px="qzans" data-v="0" aria-label="아니에요" style="font-size:22px">❌</button></div>';
    return '<div class="card px-x"><div class="title">❓ 돈 OX 퀴즈 <small>' + (Q.tot ? "정답률 " + Math.round(Q.ok / Q.tot * 100) + "%" : "하루 3문제") + "</small></div>" + body + "</div>";
  }
  RXC.push(qzHTML);
  RXK.qzans = function (v) { var Q = qzLoad(); if (Q.cur == null || Q.ans) return; var ok = +v === QZ[Q.cur][1]; Q.ans = ok ? "ok" : "no"; Q.tot++; if (ok) Q.ok++; Q.today++; Q.seen.push(Q.cur); lsSet("pp-quiz", Q); renderApp(); if (ok && typeof wishBurst === "function" && Q.today === 3) wishBurst(["🎓", "⭕", "✨"]); };
  RXK.qznext = function () { var Q = qzLoad(); Q.ans = null; Q.cur = null; lsSet("pp-quiz", Q); renderApp(); };

  // ── 3라운드 ②: 🎭 이번 달 소비 성격
  function personaOf(L, days) {
    var V = L.filter(function (e) { return xVar(e) > 0; }); if (V.length < 8) return null;
    var tot = V.reduce(function (a, e) { return a + xVar(e); }, 0), small = V.filter(function (e) { return xVar(e) <= 10000; }).length / V.length;
    var big3 = V.map(xVar).sort(function (a, b) { return b - a; }).slice(0, 3).reduce(function (a, b) { return a + b; }, 0) / tot;
    var C = {}; V.forEach(function (e) { C[e.cat] = (C[e.cat] || 0) + xVar(e); }); var cs = Object.keys(C).sort(function (a, b) { return C[b] - C[a]; }), top = C[cs[0]] / tot;
    var wk = V.filter(function (e) { var d = dow(e.key); return d === 0 || d === 6; }).reduce(function (a, e) { return a + xVar(e); }, 0) / tot, perDay = V.length / Math.max(1, days);
    var P = [
      [big3 >= 0.5, "🐘", "한 방 코끼리형", "평소엔 조용하다가 한 번에 크게 써요. 큰 지출 3건이 " + Math.round(big3 * 100) + "%예요", "큰돈 쓰기 전엔 하루만 재워 두기. 위시 냉장고가 딱이에요"],
      [small >= 0.7 && perDay >= 1.2, "🐜", "티끌 개미형", "만 원 이하 결제가 " + Math.round(small * 100) + "%, 하루 " + perDay.toFixed(1) + "번 결제해요", "티끌이 태산이 돼요. 하루 결제 횟수부터 한 번 줄여 봐요"],
      [top >= 0.4, "🎯", "한 우물형", esc(cs[0]) + "에 " + Math.round(top * 100) + "%를 써요", esc(cs[0]) + " 예산만 따로 정해도 효과가 커요"],
      [wk >= 0.5, "🎉", "주말 폭발형", "주말 이틀에 " + Math.round(wk * 100) + "%를 써요", "주말 전날 밤에 주말 예산을 미리 정해 봐요"],
      [cs.length >= 6 && top < 0.25, "🌈", "골고루형", cs.length + "가지 카테고리에 고르게 써요", "골고루 쓰면 새는 곳이 안 보여요. 가장 큰 곳 하나만 골라 줄여요"],
      [true, "🧭", "균형 잡힌 탐험가형", "특별히 쏠린 곳 없이 무난하게 써요", "지금처럼만! 남는 돈은 바로 저축으로 옮겨요"]
    ];
    var hit = P.filter(function (x) { return x[0]; })[0];
    return { e: hit[1], n: hit[2], why: hit[3], tip: hit[4], cnt: V.length, avg: Math.round(tot / V.length), small: small };
  }
  RXA.unshift(function (s) {
    return ""; /* v543: 이번 달 분석 집중도와 겹쳐서 뺌 */ var t = xT(), L = monthList(t.y, t.m); if (t.d < 5) { var pm = xPrevYM(t.y, t.m, 1); L = monthList(pm[0], pm[1]); }
    var P = personaOf(L, t.d < 5 ? 30 : t.d); if (!P) return "";
    var pm2 = xPrevYM(t.y, t.m, t.d < 5 ? 2 : 1), PP = personaOf(monthList(pm2[0], pm2[1]), 30);
    return '<div class="card px-x"><div class="title">🎭 ' + (t.d < 5 ? "지난달" : "이번 달") + ' 소비 성격</div><div class="px-xbig">' + P.e + " " + P.n + '</div><div class="px-xsub">' + P.why + "</div>" +
      '<div class="px-xrow" style="margin-top:8px"><span>결제 횟수</span><b>' + P.cnt + "번</b></div>" + '<div class="px-xrow"><span>한 번에 평균</span><b>' + won(P.avg) + "</b></div>" +
      (PP ? '<div class="px-xrow"><span>그 전 달엔</span><b>' + PP.e + " " + PP.n + "</b></div>" : "") +
      '<div class="px-xsub" style="margin-top:6px">🐶 ' + P.tip + "</div></div>";
  });

  // ── 3라운드 ③: 📈 구독료, 매달 내는 돈 인상 감지
  function hikeList() {
    var t = xT(), ok = ls("pp-hikeok", {}), out = [], g = {};
    nowE().forEach(function (e) { if (!e.item || SAV_CAT.test(e.cat || "") || !(e.amount > 0)) return; if (e.key < addDays(TODAY, -130)) return; var k = (e.fx >= 0 ? "fx" + e.fx : "") + xNorm(e.item); (g[k] = g[k] || { n: e.item, M: {} }); var mk = e.y * 12 + e.m; (g[k].M[mk] = g[k].M[mk] || []).push(e.amount); });
    var cm = t.y * 12 + t.m;
    Object.keys(g).forEach(function (k) {
      var M = g[k].M, ms = Object.keys(M).map(Number).sort(); if (ms.length < 3 || ms.some(function (m) { return M[m].length > 1; })) return;
      var last = ms[ms.length - 1]; if (last < cm - 1) return;
      var a1 = M[last][0], a0 = M[ms[ms.length - 2]][0], a00 = M[ms[ms.length - 3]][0];
      if (a0 !== a00 && Math.abs(a0 - a00) / a00 > 0.02) return;   // 원래 금액이 일정했던 것만
      if (a1 > a0 && (a1 - a0) / a0 >= 0.03 && ok[k] !== a1) out.push({ k: k, n: g[k].n, a0: a0, a1: a1 });
    });
    return out.sort(function (a, b) { return (b.a1 - b.a0) - (a.a1 - a.a0); }).slice(0, 3);
  }
  rxAddSec("hike", "📈 구독료 인상 감지", "recur", true);
  RXH.hike = function (s) {
    if (!s || !s.isCurrent) return ""; var RK = {}; try { recurList().forEach(function (r) { RK[r.k] = 1; }); } catch (e) {} var H = hikeList().filter(function (h) { return !RK[h.k]; }); if (!H.length) return "";
    return '<div class="card px-x"><div class="title">📈 매달 내는 돈이 올랐어요</div><div class="px-xsub">조용히 오르는 구독료가 제일 무서워요. 아직 쓸 만한 값인지 확인해 봐요</div>' +
      H.map(function (h) { return '<div class="px-xrow"><span>' + esc(h.n) + "<small>" + won(h.a0) + " → " + won(h.a1) + ", 1년이면 " + won((h.a1 - h.a0) * 12) + ' 더</small></span><b class="px-up">▲' + Math.round((h.a1 - h.a0) / h.a0 * 100) + '%</b><button style="border:0;border-radius:10px;padding:7px 10px;background:var(--fill);color:var(--text);font-size:13px;font-weight:600" data-px="hikeok" data-v="' + esc(h.k + "|" + h.a1) + '">확인</button></div>'; }).join("") + "</div>";
  };
  RXK.hikeok = function (v) { var i = v.lastIndexOf("|"), m = ls("pp-hikeok", {}); m[v.slice(0, i)] = +v.slice(i + 1); lsSet("pp-hikeok", m); renderApp(); toast("👌 확인했어요. 또 오르면 알려 줄게요"); };
  // ── 4라운드 ①: 🔠 큰 글씨 모드
  function bigOn() { return LS.get("pp-big") === "1"; }
  try { var bgcss = document.createElement("style"); bgcss.textContent = "body.px-big #app,body.px-big #sheet{zoom:1.13}"; document.head.appendChild(bgcss); } catch (e) {}
  function bigApply() { document.body.classList.toggle("px-big", bigOn()); }
  setTimeout(bigApply, 0);
  RXS.push(function () { return '<button class="rowbtn" data-px="bigtxt">🔠 큰 글씨 모드 ' + (bigOn() ? "(켜짐)" : "(꺼짐)") + "</button>"; });
  RXK.bigtxt = function (v, b) { LS.set("pp-big", bigOn() ? "0" : "1"); bigApply(); b.textContent = "🔠 큰 글씨 모드 " + (bigOn() ? "(켜짐)" : "(꺼짐)"); toast(bigOn() ? "🔠 글씨를 크게 했어요" : "글씨를 원래 크기로 돌렸어요"); };
  // ── 스킨: 🫧 리퀴드 글래스 (켜면 카드가 유리처럼 비쳐요, 투명도는 직접 조절)
  function skCur() { var v = LS.get("pp-skin"); return v === "glass" || v === "paper" ? v : ""; }
  function glOn() { return skCur() === "glass"; }
  function glT() { var t = +LS.get("pp-glass-t"); return t >= 0 && t <= 100 && LS.get("pp-glass-t") != null ? t : 80; }
  try { var glcss = document.createElement("style"); glcss.id = "px-glass"; glcss.textContent = "html[data-skin=glass] body::before{opacity:1;background:radial-gradient(42% 26% at 88% 6%,#b9c9e4,transparent 72%),radial-gradient(38% 24% at 4% 30%,#cdd4e2,transparent 72%),radial-gradient(44% 26% at 96% 54%,#c1cfe6,transparent 72%),radial-gradient(40% 24% at 8% 76%,#c6cedc,transparent 72%),radial-gradient(44% 26% at 80% 98%,#bacae3,transparent 72%)}html[data-skin=glass] .card{--card:var(--gs-card);--fill:rgba(110,120,145,.11);background-color:var(--gs-card);-webkit-backdrop-filter:blur(12px) saturate(170%);backdrop-filter:blur(12px) saturate(170%);box-shadow:inset 0 1px 0 rgba(255,255,255,.9),inset 0 0 0 1px rgba(255,255,255,.42),0 10px 28px -12px rgba(40,50,90,.18)}html[data-skin=glass]{--lg-bg:var(--gs-nav)}@media (prefers-color-scheme: dark){html[data-skin=glass] body::before{background:radial-gradient(42% 26% at 88% 6%,#1d2a40,transparent 72%),radial-gradient(38% 24% at 4% 30%,#202430,transparent 72%),radial-gradient(44% 26% at 96% 54%,#1b2639,transparent 72%),radial-gradient(40% 24% at 8% 76%,#21252f,transparent 72%),radial-gradient(44% 26% at 80% 98%,#1c283c,transparent 72%)}html[data-skin=glass] .card{--card:var(--gs-card-d);--fill:rgba(255,255,255,.07);background-color:var(--gs-card-d);box-shadow:inset 0 1px 0 rgba(255,255,255,.14),inset 0 0 0 1px rgba(255,255,255,.07),0 10px 28px -12px rgba(0,0,0,.6)}html[data-skin=glass]{--lg-bg:var(--gs-nav-d)}}.px-glr{display:flex;align-items:center;gap:12px;padding:4px 4px 12px}.px-glr input{flex:1;accent-color:var(--accent)}.px-glr b{min-width:42px;text-align:right;font-size:14px}"; document.head.appendChild(glcss); } catch (e) {}
  try { var pacss = document.createElement("style"); pacss.id = "px-paper"; pacss.textContent = "html[data-skin=paper]{--bg:#FAF8F3;--card:#FAF8F3;--fill:#F0EDE5;--press:#E6E1D6;--text:#111111;--text-strong:#111111;--text2:#45433F;--text3:#77746E;--text4:#9A968E;--line:#D3CEC4;--line2:#BDB7AC;--accent:#0077C8;--lg-bg:#FAF8F3;--lg-bg-hi:#FAF8F3;--lg-bg-solid:#FAF8F3;--lg-gloss:none;--lg-rim:transparent;--lg-rim-lo:transparent;--lg-stroke:transparent;--lg-tint:transparent;--lg-shadow:none;--lg-shadow-hi:0 0 0 1.5px var(--text);--surface-shadow:none;--shadow:none;--toast:#111111;--sheet-dim:rgba(17,17,17,.35)}html[data-skin=paper] body{-webkit-font-smoothing:antialiased;text-rendering:geometricPrecision}html[data-skin=paper] body::before{display:none}html[data-skin=paper] .card{background:transparent!important;background-image:none!important;box-shadow:none!important;border-radius:0!important;border:0!important;border-top:1px solid var(--text)!important;margin-bottom:0!important}html[data-skin=paper] .card .title,html[data-skin=paper] .top h1,html[data-skin=paper] #sheet .title{font-family:\"Noto Serif KR\",\"Nanum Myeongjo\",\"AppleMyungjo\",serif;font-weight:700;letter-spacing:-.6px}html[data-skin=paper] .top::before{background:var(--bg)!important;-webkit-backdrop-filter:none!important;backdrop-filter:none!important}html[data-skin=paper] .glass,html[data-skin=paper] nav#tabs,html[data-skin=paper] .top .iconbtn,html[data-skin=paper] .top .mbtn{-webkit-backdrop-filter:none!important;backdrop-filter:none!important;box-shadow:none!important;background-image:none!important}html[data-skin=paper] .top .iconbtn,html[data-skin=paper] .top .mbtn{background:transparent!important;border:1.5px solid var(--text)!important}html[data-skin=paper] nav#tabs{left:0;right:0;bottom:0;max-width:none;border-radius:0;background:var(--bg)!important;border-top:1.5px solid var(--text);padding:4px 6px calc(4px + env(safe-area-inset-bottom,0px))}html[data-skin=paper] nav#tabs::after{display:none}html[data-skin=paper] nav#tabs button{color:var(--text3);border-radius:0}html[data-skin=paper] nav#tabs button.on{color:var(--text);font-weight:800}html[data-skin=paper] .tabpill{background:transparent!important;box-shadow:none!important;border-radius:0!important;top:-1.5px!important;height:0!important;border-top:3px solid var(--text)}html[data-skin=paper] #sheet{border-radius:4px 4px 0 0!important;box-shadow:0 -1.5px 0 var(--text)!important;background:var(--bg)!important;-webkit-backdrop-filter:none!important;backdrop-filter:none!important}html[data-skin=paper] .rowbtn{border-radius:2px}html[data-skin=paper] #toast{background:var(--toast)!important;color:var(--bg)!important;border-radius:2px!important;-webkit-backdrop-filter:none!important;backdrop-filter:none!important}@media (prefers-color-scheme: dark){html[data-skin=paper]{--bg:#1A1A1A;--card:#1A1A1A;--fill:#242424;--press:#2B2B29;--text:#F2EFE8;--text-strong:#F2EFE8;--text2:#BDB9B0;--text3:#8E8A82;--text4:#6F6C66;--line:#3E3D39;--line2:#55534E;--accent:#69A9D5;--lg-bg:#1A1A1A;--lg-bg-hi:#1A1A1A;--lg-bg-solid:#1A1A1A;--toast:#F2EFE8;--sheet-dim:rgba(0,0,0,.55)}}#pxInk{position:fixed;inset:0;z-index:2147483000;pointer-events:none;display:none}#pxInk.s1{display:block;-webkit-backdrop-filter:invert(1);backdrop-filter:invert(1)}#pxInk.s2{display:block;background:#000}#pxInk.s3{display:block;background:var(--bg)}.px-skn{padding:6px 2px 10px}.px-skn>b{display:block;font-size:15px;margin:4px 2px 2px}"; document.head.appendChild(pacss); } catch (e) {}
  var SK_FONT = false;
  function skFont() { if (SK_FONT) return; SK_FONT = true; try { var l = document.createElement("link"); l.rel = "stylesheet"; l.href = "https://fonts.googleapis.com/css2?family=Noto+Serif+KR:wght@600;700&display=swap"; document.head.appendChild(l); } catch (e) {} }
  function skMeta() {
    var k = skCur(), dk = document.documentElement.getAttribute("data-pp-theme") === "dark" || (document.documentElement.getAttribute("data-pp-theme") !== "light" && window.matchMedia && matchMedia("(prefers-color-scheme: dark)").matches);
    document.querySelectorAll('meta[name="theme-color"]').forEach(function (mt) { if (!mt.dataset.c0) mt.dataset.c0 = mt.getAttribute("content"); var isDk = /dark/.test(mt.dataset.media || mt.getAttribute("media") || ""); mt.setAttribute("content", k === "paper" ? (isDk ? "#1A1A1A" : "#FAF8F3") : mt.dataset.c0); });
    return dk;
  }
  function glApply() {
    var r = document.documentElement, k = skCur(), t = glT(), a = Math.round((0.92 - t * 0.0086) * 100) / 100;
    if (k) r.setAttribute("data-skin", k); else r.removeAttribute("data-skin");
    if (k === "paper") skFont();
    r.style.setProperty("--gs-card", "rgba(255,255,255," + a + ")");
    r.style.setProperty("--gs-card-d", "rgba(34,36,46," + Math.min(0.95, a + 0.12) + ")");
    r.style.setProperty("--gs-nav", "rgba(255,255,255," + Math.min(0.9, a + 0.1) + ")");
    r.style.setProperty("--gs-nav-d", "rgba(34,36,46," + Math.min(0.95, a + 0.2) + ")");
    skMeta();
  }
  glApply(); setTimeout(glApply, 0);
  // 페이퍼: 전자잉크 전체 새로고침 (반전, 검정, 빈 종이, 다시 그리기). 탭을 넘길 때 가끔 또는 매번.
  function inkMode() { var v = LS.get("pp-ink"); return v === "off" || v === "every" ? v : "some"; }
  var INK_N = 0, INK_BUSY = false, INK_L = { some: "가끔 (3번에 한 번)", every: "매번", off: "끄기" };
  function inkFlash() {
    if (INK_BUSY) return; INK_BUSY = true;
    var o = document.getElementById("pxInk"); if (!o) { o = document.createElement("div"); o.id = "pxInk"; document.body.appendChild(o); }
    [[0, "s1"], [120, "s2"], [220, "s3"], [300, ""]].forEach(function (x) { setTimeout(function () { o.className = x[1]; if (!x[1]) INK_BUSY = false; }, x[0]); });
  }
  document.addEventListener("click", function (ev) {
    if (skCur() !== "paper" || inkMode() === "off") return;
    var b = ev.target.closest && ev.target.closest("nav#tabs button"); if (!b || b.classList.contains("on")) return;
    try { if (window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches) return; } catch (e) {}
    INK_N++; if (inkMode() === "every" || INK_N % 3 === 0) inkFlash();
  }, true);
  var SK_L = { "": "기본", glass: "🫧 리퀴드 글래스", paper: "📄 페이퍼" };
  function glRow() { return '<div class="px-glr"><span>투명도</span><input type="range" id="pxGlR" min="0" max="100" step="5" value="' + glT() + '"><b id="pxGlV">' + glT() + "%</b></div>"; }
  function skExtra() { var k = skCur(); return k === "glass" ? glRow() : k === "paper" ? '<button class="rowbtn" data-px="inkm">⚡ 새로고침 깜빡임: ' + INK_L[inkMode()] + "</button>" : ""; }
  function skChips() { return ["", "glass", "paper"].map(function (k) { return '<button class="px-chip' + (skCur() === k ? " on" : "") + '" data-px="skin" data-v="' + k + '">' + SK_L[k] + "</button>"; }).join(""); }
  RXS.push(function () { return '<div class="px-skn"><b>🎨 스킨</b><div class="px-rch" id="pxSkC">' + skChips() + '</div><div id="pxGlBox">' + skExtra() + "</div></div>"; });
  RXK.skin = function (v) { LS.set("pp-skin", v || ""); glApply(); var c = document.getElementById("pxSkC"); if (c) c.innerHTML = skChips(); var bx = document.getElementById("pxGlBox"); if (bx) bx.innerHTML = skExtra(); toast(v === "glass" ? "🫧 리퀴드 글래스로 바꿨어요. 아래 막대로 투명도를 조절해요" : v === "paper" ? "📄 페이퍼로 바꿨어요. 탭을 넘길 때 가끔 화면이 새로고침돼요" : "기본 화면으로 돌렸어요"); if (v === "paper") inkFlash(); };
  RXK.inkm = function (v, b) { var n = { some: "every", every: "off", off: "some" }[inkMode()]; LS.set("pp-ink", n); b.textContent = "⚡ 새로고침 깜빡임: " + INK_L[n]; if (n !== "off") inkFlash(); };
  RXK.glass = function () { RXK.skin(glOn() ? "" : "glass"); };
  document.addEventListener("input", function (ev) { if (!ev.target || ev.target.id !== "pxGlR") return; LS.set("pp-glass-t", String(ev.target.value)); glApply(); var o = document.getElementById("pxGlV"); if (o) o.textContent = ev.target.value + "%"; });
  try { localStorage.removeItem("pp-pomo"); } catch (e) {}   // v351 뽀모도로를 지운 뒤 남은 기록 정리

  // ── 4라운드 ②: ✂️ 카테고리 끊기 7일 챌린지 (챌린지 탭)
  var CUT_NEED = /식사|식비|마트|장보기|교통|의료|병원|약국|주거|월세|관리비|공과금|통신|보험|육아|교육|경조/;
  function cutLoad() { return ls("pp-cut", null); }
  function cutDay(cat, k) { return nowE().filter(function (e) { return e.key === k && e.cat === cat; }).reduce(function (a, e) { return a + xVar(e); }, 0); }
  function cutCats() { var from = addDays(TODAY, -30), C = {}; nowE().forEach(function (e) { if (e.key >= from && xVar(e) > 0 && e.cat && !CUT_NEED.test(e.cat)) C[e.cat] = (C[e.cat] || 0) + xVar(e); }); return Object.keys(C).sort(function (a, b) { return C[b] - C[a]; }).slice(0, 6).map(function (c) { return { c: c, a: C[c] }; }); }
  function cutHTML() {
    var C = cutLoad(), hist = ls("pp-cut-hist", []) || [];
    if (!C) {
      var cs = cutCats(); if (!cs.length) return "";
      return '<div class="card px-x"><div class="title">✂️ 7일 끊기 챌린지' + (hist.length ? " <small>지금까지 " + hist.filter(function (h) { return h.ok >= 7; }).length + "번 완주</small>" : "") + '</div><div class="px-xsub">딱 일주일만 한 가지를 끊어 봐요. 최근 30일에 많이 쓴 곳이에요</div><div class="px-rch">' +
        cs.map(function (x) { return '<button class="px-chip" style="flex:1 1 30%" data-px="cutgo" data-v="' + esc(x.c) + '">' + esc(x.c) + "<small>30일 " + wonS(x.a) + "원</small></button>"; }).join("") + "</div></div>";
    }
    var days = [], i, ok = 0, bad = 0;
    for (i = 0; i < 7; i++) { var k = addDays(C.from, i), sp = k <= TODAY ? cutDay(C.cat, k) : 0, st = k > TODAY ? "" : sp ? "bad" : k < TODAY ? "ok" : ""; if (st === "ok") ok++; if (st === "bad") bad++; days.push('<span class="px-chip ' + st + '" style="pointer-events:none">' + (st === "ok" ? "✓" : st === "bad" ? "✗" : k === TODAY ? "오늘" : i + 1) + "<small>" + keyParts(k).d + "일</small></span>"); }
    var end = addDays(C.from, 6), over = TODAY > end, save = Math.round(C.avg * ok / 100) * 100;
    return '<div class="card px-x"><div class="title">✂️ ' + esc(C.cat) + " 끊기 <small>" + keyParts(C.from).m + "/" + keyParts(C.from).d + "~" + keyParts(end).m + "/" + keyParts(end).d + "</small></div>" +
      '<div class="px-xbig' + (bad ? " bad" : "") + '">' + (over ? (ok >= 7 ? "완주! 🏆" : "7일 중 " + ok + "일 성공") : TODAY < C.from ? "내일부터 시작! 🔔" : bad ? "앗, " + bad + "번 무너졌어요" : ok + "일째 참는 중 💪") + "</div>" +
      '<div class="px-xsub">' + (ok ? "참은 " + ok + "일 동안 평소대로면 " + won(save) + "쯤 썼을 거예요. 그만큼 지켰어요" : TODAY < C.from ? "오늘은 이미 " + esc(C.cat) + "에 썼으니 내일부터 세요" : "오늘 " + esc(C.cat) + "에 안 쓰면 첫 칸이 채워져요") + "</div>" +
      '<div class="px-rch">' + days.join("") + '</div><div class="px-xbtns">' + (over ? '<button class="pri" data-px="cutend">결과 저장하고 새로 고르기</button>' : '<button data-px="cutend">그만두기</button>') + "</div></div>";
  }
  // (끊기 챌린지 카드는 v345에서 뺐어요)
  RXK.cutgo = function (c) { var from = addDays(TODAY, -30), a = nowE().filter(function (e) { return e.key >= from && e.key < TODAY && e.cat === c; }).reduce(function (x, e) { return x + xVar(e); }, 0); lsSet("pp-cut", { cat: c, from: cutDay(c, TODAY) ? addDays(TODAY, 1) : TODAY, avg: a / 30 }); renderApp(); toast("✂️ " + c + " 끊기 시작! 7일만 버텨요"); };
  RXK.cutend = function (v, b) {
    var C = cutLoad(); if (!C) return; var over = TODAY > addDays(C.from, 6);
    if (!over && !b.dataset.sure) { b.dataset.sure = "1"; b.textContent = "🐶 진짜요? 한 번 더 누르면 그만둬요"; return; }
    var ok = 0, i; for (i = 0; i < 7; i++) { var k = addDays(C.from, i); if (k < TODAY && !cutDay(C.cat, k)) ok++; }
    var H = ls("pp-cut-hist", []) || []; H.push({ cat: C.cat, from: C.from, ok: ok }); lsSet("pp-cut-hist", H.slice(-30)); LS.set("pp-cut", "null"); renderApp();
    toast(over ? (ok >= 7 ? "🏆 " + C.cat + " 7일 완주를 기록했어요" : "📒 " + ok + "일 성공을 기록했어요. 다음엔 더 길게!") : "괜찮아요. 준비되면 다시 도전해요");
  };

  // ── 4라운드 ③: 📅 작년 이맘때와 비교 (분석)
  RXA.push(function (s) {
    return ""; /* v548: 기간별 지출 카드의 작년 이맘때와 겹쳐서 뺌 */ var t = xT(), ly = t.y - 1;
    var A = monthList(ly, t.m), Lc = monthList(t.y, t.m); if (A.filter(function (e) { return xVar(e) > 0; }).length < 5) return "";
    var Aupto = A.filter(function (e) { return e.d <= t.d; }), sum = function (L) { return L.reduce(function (a, e) { return a + xVar(e); }, 0); };
    var now = sum(Lc), then = sum(Aupto), full = sum(A), diff = now - then;
    var C1 = {}, C0 = {}; Lc.forEach(function (e) { if (xVar(e)) C1[e.cat] = (C1[e.cat] || 0) + xVar(e); }); Aupto.forEach(function (e) { if (xVar(e)) C0[e.cat] = (C0[e.cat] || 0) + xVar(e); });
    var D = Object.keys(Object.assign({}, C0, C1)).map(function (c) { return { c: c, d: (C1[c] || 0) - (C0[c] || 0) }; }).filter(function (x) { return Math.abs(x.d) >= 5000; }).sort(function (a, b) { return Math.abs(b.d) - Math.abs(a.d); }).slice(0, 3);
    return '<div class="card px-x"><div class="title">📅 작년 이맘때와 비교 <small>' + ly + "년 " + t.m + "월 1~" + t.d + "일</small></div>" +
      (Math.abs(diff) < Math.max(3000, then * 0.02) ? '<div class="px-xbig">거의 같아요</div><div class="px-xsub">작년 같은 기간과 ' + wonS(Math.abs(diff)) + "원 차이예요. 씀씀이가 꾸준해요</div>" : '<div class="px-xbig' + (diff > 0 ? " bad" : "") + '">' + (diff > 0 ? "▲ " : "▼ ") + won(Math.abs(diff)) + '</div><div class="px-xsub">작년 같은 기간보다 ' + (diff > 0 ? "더 썼어요" : "덜 썼어요" + (diff < -10000 ? " 👏" : "")) + "</div>") +
      '<div class="px-xrow" style="margin-top:8px"><span>올해 ' + t.m + "월 1~" + t.d + "일</span><b>" + won(now) + "</b></div>" +
      '<div class="px-xrow"><span>작년 ' + t.m + "월 1~" + t.d + "일</span><b>" + won(then) + "</b></div>" +
      '<div class="px-xrow"><span>작년 ' + t.m + "월 한 달 전체</span><b>" + won(full) + "</b></div>" +
      D.map(function (x) { return '<div class="px-xrow"><span>' + esc(x.c) + '</span><b class="' + (x.d > 0 ? "px-up" : "px-dn") + '">' + (x.d > 0 ? "+" : "−") + won(Math.abs(x.d)) + "</b></div>"; }).join("") + "</div>";
  });
  /* v581: 아무 데서도 못 찾으면 이 말이 속할 카테고리를 알려 줘요 (축의금 → 경조사) */
  window.ppxSearchHint = function (q) {
    var g = typeof guessCat === "function" ? guessCat("", q) : "기타"; if (!g || g === "기타") return "";
    var n = ENTRIES.filter(function (e) { return !e.synth && e.cat === g && e.key <= TODAY; }).length; if (!n) return "";
    return '<div style="margin-top:10px"><button class="pill" data-px="srhint" data-v="' + esc(g) + '">💡 ‘' + esc(g) + "’로 찾으면 " + n + "건 있어요</button></div>";
  };
  RXK.srhint = function (v) { var i = document.querySelector('input[placeholder*="검색"]'); if (!i) return; i.value = v; i.dispatchEvent(new Event("input", { bubbles: true })); };
  // ── 5라운드 ①: 🔎 검색하면 전체 기간 합계 (내역 탭)
  window.ppxSearchAll = function (q, filter, cat) {
    var L = ENTRIES.filter(function (e) {
      var c = cardOf(e.card, CARDS); if (cat && e.cat !== cat) return false;
      if (filter === "체크" && c.type !== "체크") return false; if (filter === "신용" && c.type !== "신용") return false; if (filter && filter.indexOf("card:") === 0 && e.card !== filter.slice(5)) return false;
      return (e.cat + " " + e.item + " " + c.label + " " + c.type).toLowerCase().indexOf(q) >= 0 && e.key <= TODAY;
    });
    if (!L.length) return "";
    var tot = L.reduce(function (a, e) { return a + e.amount; }, 0), keys = L.map(function (e) { return e.key; }).sort(), f = keyParts(keys[0]), t = xT();
    var months = Math.max(1, (t.y - f.y) * 12 + t.m - f.m + 1), M = {}, i, dspan = Math.max(1, dayDiff(keys[0], TODAY) + 1), mon = tot / Math.max(1, dspan / 30.4), dm = {};
    L.forEach(function (e) { dm[e.y * 12 + e.m] = 1; }); var steady = L.length >= 3 && Object.keys(dm).length >= 2;   /* 한두 번 산 물건은 한 달 평균, 1년 환산을 빼요 */
    L.forEach(function (e) { var k = e.y * 12 + e.m; M[k] = (M[k] || 0) + e.amount; });
    var rows = [], fIdx = f.y * 12 + f.m; for (i = 5; i >= 0; i--) { var ym = xPrevYM(t.y, t.m, i); if (ym[0] * 12 + ym[1] >= fIdx) rows.push({ m: ym[1], v: M[ym[0] * 12 + ym[1]] || 0 }); }
    var mx = Math.max.apply(null, rows.map(function (r) { return r.v; })) || 1;
    // 📚 v508: 다른 달 내역도 여기서 펼쳐 보고 눌러서 열어요 (월별로 묶어서)
    var vm = curYM(), oth = L.filter(function (e) { return !e.synth && !(e.y === vm.y && e.m === vm.m); }).sort(function (a, b) { return a.key < b.key ? 1 : a.key > b.key ? -1 : b.amount - a.amount; }), lastM = "";
    var othH = !oth.length ? "" : '<details class="px-srall"><summary>📚 다른 달 ' + num(oth.length) + "건도 보기</summary>" + oth.slice(0, 80).map(function (e) {
      var mk = e.y + "." + e.m, hd = mk !== lastM ? '<div class="px-srm">' + (e.y !== vm.y ? e.y + "년 " : "") + e.m + "월<span>" + (M[e.y * 12 + e.m] ? won(M[e.y * 12 + e.m]) : "") + "</span></div>" : ""; lastM = mk;
      return hd + '<button type="button" data-px="srod" data-v="' + e.id + '"><span>' + e.m + "/" + e.d + "</span><b>" + esc(e.item) + "</b><small>" + esc(cardOf(e.card, CARDS).label) + "</small><em>" + won(e.amount) + "</em></button>";
    }).join("") + (oth.length > 80 ? '<div class="hint">최근 80건만 보여요</div>' : "") + "</details>";
    return '<div class="card px-x"><div class="title">🔎 "' + esc(q) + '" 전체 기간 <small>' + (f.y !== t.y ? f.y + "년 " : "") + f.m + "월 " + f.d + "일부터</small></div>" +
      '<div class="px-xbig">' + won(tot) + '</div><div class="px-xsub">' + num(L.length) + "건" + (steady ? ", 한 달 평균 약 " + won(Math.round(mon / 1000) * 1000) : "") + ", 한 번에 평균 " + won(Math.round(tot / L.length / 10) * 10) + "</div>" +
      (rows.filter(function (r) { return r.v; }).length < 2 ? "" : '<div class="px-bars" style="height:100px"><span></span>' + rows.map(function (r, j) { return '<div class="' + (j === rows.length - 1 ? "cur" : "") + '"><small>' + (r.v ? short(r.v) : "") + '</small><i style="height:' + Math.max(2, Math.round(r.v / mx * 56)) + 'px"></i><em>' + r.m + "월</em></div>"; }).join("") + "</div>") +
      (steady ? '<div class="px-xsub">1년이면 약 ' + won(Math.round(mon * 12 / 1000) * 1000) + "이에요</div>" : "") + othH + "</div>";
  };
  RXK.srod = function (v) { openDetail(+v); };
  try { var srx = document.createElement("style"); srx.textContent = ".px-srall{margin-top:14px;border-top:1px solid var(--line,rgba(0,0,0,.08));padding-top:10px}.px-srall summary{cursor:pointer;font-weight:700;font-size:14.5px;color:var(--accent-ink,var(--accent));padding:10px 0;min-height:44px;box-sizing:border-box;list-style:none}.px-srall summary::-webkit-details-marker{display:none}.px-srall summary::after{content:' ›';display:inline-block;transition:transform .15s}.px-srall[open] summary::after{transform:rotate(90deg)}.px-srm{display:flex;justify-content:space-between;font-size:12.5px;font-weight:700;color:var(--text2);margin:12px 0 2px}.px-srall button{display:flex;align-items:center;gap:8px;width:100%;border:0;background:none;color:var(--text);font:inherit;padding:9px 0;min-height:44px;text-align:left;border-bottom:1px solid var(--line,rgba(0,0,0,.05))}.px-srall button span{font-size:13px;color:var(--text2);width:40px;flex:none}.px-srall button b{font-weight:600;font-size:14.5px;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.px-srall button small{font-size:12px;color:var(--text3);flex:1;white-space:nowrap}.px-srall button em{font-style:normal;font-weight:700;font-size:14.5px;white-space:nowrap}"; document.head.appendChild(srx); } catch (e) {}

  // ── 5라운드 ②: 😊 오늘 기분 기록 → 기분과 지출
  var MOODS = ["😫", "😕", "😐", "🙂", "😄"], MOOD_N = ["힘든 날", "별로인 날", "그저 그런 날", "괜찮은 날", "최고의 날"];
  function mdLoad() { return ls("pp-mood", {}) || {}; }
  rxAddSec("mood", "😊 오늘 기분", "remind", true);
  RXH.mood = function (s) {
    if (!s || !s.isCurrent || BOOT.demo) return ""; var M = mdLoad(); if (M[TODAY] || new Date().getHours() < 17) return "";
    return '<div class="card px-x"><div class="title">😊 오늘 하루 어땠어요?</div><div class="px-xsub">기분을 남기면 기분과 지출을 같이 봐 드려요</div><div class="px-rch">' +
      MOODS.map(function (m, i) { return '<button class="px-chip" style="font-size:24px;padding:10px 0" data-px="mood" data-v="' + (i + 1) + '" aria-label="' + MOOD_N[i] + '">' + m + "</button>"; }).join("") + "</div></div>";
  };
  RXK.mood = function (v) { var M = mdLoad(); M[TODAY] = +v; lsSet("pp-mood", M); renderApp(); var n = Object.keys(M).length; toast(MOODS[v - 1] + " 기록했어요" + (n < 7 ? ". " + (7 - n) + "일 더 모이면 분석 탭에서 기분과 지출을 비교해 드려요" : ". 분석 탭에서 기분별 지출을 볼 수 있어요")); };
  RXA.push(function (s) {
    if (!s || !s.isCurrent) return ""; var M = mdLoad(), ks = Object.keys(M).filter(function (k) { return k < TODAY || k === TODAY; }); if (ks.length < 7) return "";
    var by = {}; ks.forEach(function (k) { var v = M[k], sp = nowE().filter(function (e) { return e.key === k; }).reduce(function (a, e) { return a + xVar(e); }, 0); (by[v] = by[v] || []).push(sp); });
    var R = Object.keys(by).map(Number).sort().map(function (v) { var a = by[v]; return { v: v, n: a.length, avg: a.reduce(function (x, y) { return x + y; }, 0) / a.length }; });
    var low = R.filter(function (r) { return r.v <= 2; }), hi = R.filter(function (r) { return r.v >= 4; });
    var avgOf = function (X) { var n = X.reduce(function (a, r) { return a + r.n; }, 0); return n ? X.reduce(function (a, r) { return a + r.avg * r.n; }, 0) / n : 0; }, la = avgOf(low), ha = avgOf(hi);
    var msg = low.length && hi.length ? (la > ha * 1.3 ? "기분이 안 좋은 날 " + (la / Math.max(1, ha)).toFixed(1) + "배 더 써요. 힘든 날엔 결제 전에 물 한 잔 🐶" : ha > la * 1.3 ? "기분 좋은 날 지갑이 더 열려요. 신날 때 조심!" : "기분에 휘둘리지 않고 쓰고 있어요 👏") : "기분이 다양하게 쌓이면 더 정확해져요";
    return '<div class="card px-x"><div class="title">😊 기분과 지출 <small>' + ks.length + "일 기록</small></div>" +
      R.map(function (r) { return '<div class="px-xrow"><span>' + MOODS[r.v - 1] + " " + MOOD_N[r.v - 1] + "<small>" + r.n + "일</small></span><b>하루 " + won(Math.round(r.avg / 10) * 10) + "</b></div>"; }).join("") +
      '<div class="px-xsub" style="margin-top:6px">' + msg + "</div></div>";
  });

  // ── 5라운드 ③: 🖼️ 이번 달 리포트 이미지 (공유, 저장)
  function rptDraw(y, m) {
    var s = xMS(y, m); if (!s) return null;
    var W = 1080, H = 1350, cv = document.createElement("canvas"); cv.width = W; cv.height = H; var c = cv.getContext("2d");
    var dark = matchMedia("(prefers-color-scheme: dark)").matches, BG = dark ? "#17171c" : "#f2f4f6", CARD = dark ? "#202027" : "#ffffff", TX = dark ? "#f9f9fb" : "#191f28", T2 = dark ? "#9e9ea7" : "#6b7684", AC = "#3182f6";
    var F = function (w, sz) { return w + " " + sz + 'px "Pretendard Variable", Pretendard, -apple-system, "Apple SD Gothic Neo", sans-serif'; }, hide = privOn();
    var rr = function (x, yy, w, h, r) { c.beginPath(); c.moveTo(x + r, yy); c.arcTo(x + w, yy, x + w, yy + h, r); c.arcTo(x + w, yy + h, x, yy + h, r); c.arcTo(x, yy + h, x, yy, r); c.arcTo(x, yy, x + w, yy, r); c.closePath(); };
    c.fillStyle = BG; c.fillRect(0, 0, W, H);
    c.fillStyle = T2; c.font = F(600, 34); c.fillText("🐶 Pinch Pennies", 72, 110);
    c.fillStyle = TX; c.font = F(800, 64); c.fillText(y + "년 " + m + "월 리포트", 72, 196);
    rr(48, 240, W - 96, 300, 40); c.fillStyle = CARD; c.fill();
    var L = monthList(y, m), V = L.reduce(function (a, e) { return a + xVar(e); }, 0);
    c.fillStyle = T2; c.font = F(500, 34); c.fillText(s.isCurrent ? m + "월 " + xT().d + "일까지 쓴 생활비" : m + "월에 쓴 생활비", 96, 310);
    c.fillStyle = TX; c.font = F(800, 92); c.fillText(hide ? "••••••원" : won(V), 96, 420);
    c.fillStyle = T2; c.font = F(500, 32);
    var lim = s.budget ? (s.avail > 0 ? s.avail : s.budget) : 0, sub = lim ? (hide ? "생활비 한도의 " + Math.round(V / lim * 100) + "% 사용" : "생활비 한도 " + won(lim) + " 중 " + Math.round(V / lim * 100) + "% 사용") : "기록 " + L.length + "건"; c.fillText(sub, 96, 490);
    rr(48, 580, W - 96, 520, 40); c.fillStyle = CARD; c.fill();
    c.fillStyle = TX; c.font = F(700, 40); c.fillText("많이 쓴 곳", 96, 650);
    var C = {}; L.forEach(function (e) { if (xVar(e)) C[e.cat] = (C[e.cat] || 0) + xVar(e); }); var cs = Object.keys(C).sort(function (a, b) { return C[b] - C[a]; }).slice(0, 5), mx = cs.length ? C[cs[0]] : 1;
    cs.forEach(function (k, i) { var yy = 720 + i * 74; c.fillStyle = TX; c.font = F(600, 34); c.fillText(k.length > 6 ? k.slice(0, 6) + "…" : k, 96, yy + 30); rr(300, yy + 4, Math.max(20, (W - 96 - 300 - 230) * C[k] / mx), 34, 17); c.fillStyle = i ? (dark ? "#3c5a8a" : "#a8c8fb") : AC; c.fill(); c.fillStyle = T2; c.font = F(600, 32); c.textAlign = "right"; c.fillText(hide ? Math.round(C[k] / Math.max(1, V) * 100) + "%" : wonS(C[k]) + "원", W - 96, yy + 30); c.textAlign = "left"; });
    if (!cs.length) { c.fillStyle = T2; c.font = F(500, 34); c.fillText("아직 기록이 없어요", 96, 740); }
    var zero = 0, d, last = s.isCurrent ? xT().d - 1 : s.days, by = {}; L.forEach(function (e) { by[e.d] = (by[e.d] || 0) + xVar(e); }); for (d = 1; d <= last; d++) if (!by[d]) zero++;
    var P = personaOf(L, s.isCurrent ? xT().d : s.days);
    rr(48, 1140, (W - 120) / 2, 150, 32); c.fillStyle = CARD; c.fill(); rr(72 + (W - 120) / 2, 1140, (W - 120) / 2, 150, 32); c.fill();
    c.fillStyle = T2; c.font = F(500, 30); c.fillText("무지출 데이", 88, 1200); c.fillText("소비 성격", 112 + (W - 120) / 2, 1200);
    c.fillStyle = TX; c.font = F(800, 46); c.fillText("🌱 " + zero + "일", 88, 1258); c.font = F(800, 40); c.fillText(P ? P.e + " " + P.n : "기록 모으는 중", 112 + (W - 120) / 2, 1258);
    return cv;
  }
  function rptShare() {
    var t = xT(), ym = t.d < 4 ? xPrevYM(t.y, t.m, 1) : [t.y, t.m], cv = rptDraw(ym[0], ym[1]); if (!cv) return;
    var name = "pinch-pennies-" + ym[0] + "-" + (ym[1] < 10 ? "0" : "") + ym[1] + ".png";
    cv.toBlob(function (bl) {
      try { var f = new File([bl], name, { type: "image/png" }); if (navigator.canShare && navigator.canShare({ files: [f] })) { navigator.share({ files: [f], title: ym[1] + "월 리포트" }).catch(function () {}); return; } } catch (e) {}
      var a = document.createElement("a"); a.href = URL.createObjectURL(bl); a.download = name; document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 2000); toast("🖼️ 리포트 이미지를 저장했어요");
    }, "image/png");
  }
  window.ppxReport = rptDraw;
  RXA.unshift(function (s) { return s && s.isCurrent ? '<button class="px-retrobtn" data-px="rpt">🖼️ ' + (xT().d < 4 ? "지난달" : "이번 달") + " 리포트 이미지로 공유하기" + (privOn() ? " (금액 가림)" : "") + "</button>" : ""; });
  RXK.rpt = rptShare;
  // ── 6라운드 ①: ✈️ 여행 모드 (기간 예산 따로 보기)
  function trLoad() { return ls("pp-trip", null); }
  function trSpent(T) { return nowE().filter(function (e) { return e.key >= T.from && e.key <= T.to; }).reduce(function (a, e) { return a + xVar(e); }, 0); }
  function trLenTxt(a, b) { if (!/^\d{4}-\d\d-\d\d$/.test(a || "") || !/^\d{4}-\d\d-\d\d$/.test(b || "")) return ""; if (b < a) return "⚠️ 돌아오는 날이 출발보다 빨라요"; var n = trDays(a, b); return n === 1 ? "🧳 당일치기" : "🧳 " + (n - 1) + "박 " + n + "일"; }
  RXK.trbv = function (v) { var B = document.getElementById("trB"); if (B) B.value = num(+v); };
  document.addEventListener("change", function (e) { var id = e.target && e.target.id; if (id !== "trF" && id !== "trT") return; var F = document.getElementById("trF"), T2 = document.getElementById("trT"), L = document.getElementById("trLen"); if (!F || !T2) return; if (id === "trF" && F.value && T2.value && T2.value < F.value) T2.value = F.value; if (L) L.textContent = trLenTxt(F.value, T2.value); }, true);
  function trDays(a, b) { var n = 0, k = a; while (k <= b && n < 400) { n++; k = addDays(k, 1); } return n; }
  function trSheet() {
    var T = trLoad() || { name: "", from: TODAY, to: addDays(TODAY, 2), bud: 0 };
    sheet('<div class="title" style="font-size:20px">✈️ 여행 모드</div><p class="px-sub">여행 기간에 쓴 돈만 따로 모아서 여행 예산이랑 비교해 줘요. 기록은 평소처럼 하면 돼요</p>' +
      '<div class="px-fl">어디 가요?</div><input id="trN" class="px-in" maxlength="16" autocomplete="off" placeholder="예: 제주도, 부산" value="' + esc(T.name || "") + '">' +
      '<div class="px-fl">출발</div><input type="date" id="trF" class="px-in" value="' + T.from + '"><div class="px-fl">돌아오는 날</div><input type="date" id="trT" class="px-in" value="' + T.to + '"><div class="px-xsub" id="trLen" aria-live="polite">' + trLenTxt(T.from, T.to) + "</div>" +
      '<div class="px-fl">여행 예산 (숙소, 교통 미리 낸 건 빼고)</div><div class="px-qrow"><input id="trB" inputmode="numeric" data-cb="1" autocomplete="off" placeholder="얼마까지 쓸까요?" value="' + (T.bud ? num(T.bud) : "") + '"><span class="px-won">원</span></div><div class="px-seg2">' + [300000, 500000, 1000000, 2000000].map(function (a) { return rxBtn("trbv", a, short(a) + "원"); }).join("") + "</div>" +
      '<button class="px-primary" data-px="trsave">' + (trLoad() ? "저장" : "여행 모드 켜기") + "</button>" + (trLoad() ? '<button class="px-ghost" data-px="trdel" style="color:var(--bad, #f04452)">여행 모드 끄기</button>' : "") + closeBtn());
  }
  RXS.push(function () { var T = trLoad(); return '<button class="rowbtn" data-px="trip">✈️ 여행 모드' + (T ? " (" + esc(T.name || "켜짐") + ")" : "") + "</button>"; });
  RXK.trip = trSheet;
  RXK.trsave = function () {
    var g = function (id) { return (document.getElementById(id) || {}).value || ""; }, f = g("trF"), t = g("trT"), b = parseWon(g("trB"));
    if (!/^\d{4}-\d\d-\d\d$/.test(f) || !/^\d{4}-\d\d-\d\d$/.test(t)) { toast("✈️ 출발과 돌아오는 날을 골라 주세요"); return; }
    if (t < f) { toast("✈️ 돌아오는 날이 출발보다 빨라요"); return; }
    if (trDays(f, t) > 60) { toast("✈️ 여행은 60일까지만 잡을 수 있어요"); return; }
    lsSet("pp-trip", { name: g("trN").trim().slice(0, 16) || "여행", from: f, to: t, bud: b || 0 }); closeSheet(); renderApp(); toast("✈️ 여행 모드를 켰어요. 즐겁게, 그래도 꼬집게!");
  };
  RXK.trdel = function () { var T = trLoad(); if (T) { var H = ls("pp-trip-hist", []) || []; H.push({ name: T.name, from: T.from, to: T.to, bud: T.bud, spent: trSpent(T) }); lsSet("pp-trip-hist", H.slice(-20)); } LS.set("pp-trip", "null"); closeSheet(); renderApp(); toast("여행 모드를 껐어요. 여행 기록은 남겨 뒀어요"); };
  rxAddSec("trip", "✈️ 여행 모드", "budget", true);
  RXH.trip = function (s) {
    var T = trLoad(); if (!T || !s || !s.isCurrent) return "";
    if (TODAY > addDays(T.to, 3)) return "";
    var sp = trSpent(T), n = trDays(T.from, T.to), before = TODAY < T.from, done = TODAY > T.to, left = done ? 0 : trDays(TODAY < T.from ? T.from : TODAY, T.to);
    var todaySp = nowE().filter(function (e) { return e.key === TODAY; }).reduce(function (a, e) { return a + xVar(e); }, 0);
    var per = T.bud && left ? Math.max(0, Math.floor((T.bud - sp + (before ? 0 : todaySp)) / left / 100) * 100) : 0;
    var C = {}; nowE().forEach(function (e) { if (e.key >= T.from && e.key <= T.to && xVar(e)) C[e.cat] = (C[e.cat] || 0) + xVar(e); }); var cs = Object.keys(C).sort(function (a, b) { return C[b] - C[a]; }).slice(0, 3);
    return '<div class="card px-x"><div class="title">✈️ ' + esc(T.name) + " <small>" + keyParts(T.from).m + "/" + keyParts(T.from).d + "~" + keyParts(T.to).m + "/" + keyParts(T.to).d + ", " + n + "일</small></div>" +
      (before ? '<div class="px-xbig">D-' + (trDays(TODAY, T.from) - 1) + '</div><div class="px-xsub">여행 가서 쓴 돈은 여기에 따로 모아 보여 줄게요' + (T.bud ? ". 예산 " + won(T.bud) + ", 하루 " + won(Math.floor(T.bud / n / 100) * 100) : "") + "</div>" :
        '<div class="px-xbig' + (T.bud && sp > T.bud ? " bad" : "") + '">' + won(sp) + '</div><div class="px-xsub">' + (done ? "여행에서 쓴 돈이에요. 수고했어요! " : "여행에서 지금까지 쓴 돈") + (T.bud ? (sp > T.bud ? ", 예산보다 " + won(sp - T.bud) + " 넘었어요" : ", 예산 " + won(T.bud) + " 중 " + Math.round(sp / T.bud * 100) + "%") : "") + "</div>" +
        (!done && T.bud ? '<div class="px-xrow" style="margin-top:8px"><span>남은 ' + left + "일, 하루에<small>오늘 쓴 돈 포함</small></span><b>" + won(per) + "</b></div>" + (!before && todaySp > 0 ? '<div class="px-xrow"><span>오늘 남은 돈</span><b' + (per - todaySp < 0 ? ' class="bad"' : "") + ">" + (per - todaySp < 0 ? won(todaySp - per) + " 넘음" : won(per - todaySp)) + "</b></div>" : "") : "") +
        cs.map(function (c) { return '<div class="px-xrow"><span>' + esc(c) + "</span><b>" + won(C[c]) + "</b></div>"; }).join("")) +
      '<div class="px-xbtns"><button data-px="trip">' + (done ? "끝내고 기록 남기기" : "여행 설정") + "</button></div></div>";
  };
  RXU.trip = function () { var T = trLoad(); return !!(T && TODAY >= addDays(T.from, -1) && TODAY <= addDays(T.to, 1)); };

  // ── 6라운드 ②: 🏁 월말 스퍼트 (마지막 7일)
  rxAddSec("spurt", "🏁 월말 스퍼트", "budget", true);
  RXH.spurt = function (s) {
    if (!s || !s.isCurrent || !s.budget || s.remainDays > 7 || s.remainDays < 1) return "";
    var first = dkey(s.y, s.m, s.days - 6), k, chips = [], ok = 0, lim = s.perDay, by = {};
    monthList(s.y, s.m).forEach(function (e) { by[e.key] = (by[e.key] || 0) + xVar(e); });
    for (k = first; k <= dkey(s.y, s.m, s.days); k = addDays(k, 1)) { var past = k < TODAY, sp = by[k] || 0, st = past ? (sp <= lim ? "ok" : "bad") : ""; if (st === "ok") ok++; chips.push('<span class="px-chip ' + st + '" style="pointer-events:none">' + (st === "ok" ? "✓" : st === "bad" ? "✗" : k === TODAY ? "오늘" : DOW[dow(k)]) + "<small>" + keyParts(k).d + "일</small></span>"); }
    var over = s.left < 0;
    return '<div class="card px-x"><div class="title">🏁 월말 스퍼트 <small>' + s.m + "월 마지막 7일</small></div>" +
      '<div class="px-xbig' + (over ? " bad" : "") + '">' + (over ? "예산을 " + won(-s.left) + " 넘었어요" : s.remainDays + "일 동안 " + won(Math.max(0, s.left + (s.todayVar || 0)))) + "</div>" +
      '<div class="px-xsub">' + (over ? "지금부터라도 무지출로 버티면 다음 달이 편해요. 꼬집이가 응원할게요 🐶" : "하루 " + won(lim) + " 안에서만 쓰면 무사히 결승선! 칸을 모두 ✓로 채워 봐요") + "</div>" +
      '<div class="px-rch">' + chips.join("") + "</div></div>";
  };
  RXU.spurt = function () { var s = window.PP_LAST_S; return !!(s && s.budget && s.remainDays <= 7); };

  // ── 6라운드 ③: 🤔 살까 말까 계산기 (위시 탭)
  function buyCalc() {
    var g = function (id) { return (document.getElementById(id) || {}).value || ""; }, P = parseWon(g("pxBuyP")), U = parseWon(g("pxBuyU")), out = document.getElementById("pxBuyR"); if (!out) return;
    if (!(P > 0)) { out.innerHTML = '<div class="px-xsub">가격을 넣으면 꼬집이가 계산해요</div>'; return; }
    var inc = (SET.profile && +SET.profile.income) || 0, s = window.PP_LAST_S, rows = [];
    try { s = monthStats(ENTRIES, +TODAY.slice(0, 4), +TODAY.slice(5, 7), TODAY, SET, CARDS); } catch (e) {}   // v515: 위시 탭에서 바로 열어도 이번 달 숫자로
    if (inc) rows.push(["⏱️ 일해서 버는 시간", xHours(P, inc / 209)]);
    if (s && s.isCurrent && s.budget > 0) rows.push(s.left <= 0 ? ["💰 이번 달 남은 생활비", "이미 다 썼어요"] : ["💰 남은 생활비 " + wonS(s.left) + "원", P > s.left ? won(P - s.left) + " 모자라요" : "남은 돈의 " + Math.max(1, Math.round(P / s.left * 100)) + "%"]);
    if (s && s.perDay > 0) rows.push(["📅 하루 예산으로는", (P / s.perDay).toFixed(1) + "일치"]);
    if (U > 0) rows.push(["🔁 " + U + "번 쓰면 한 번에", won(Math.round(P / U / 10) * 10)]);
    rows.push(["🌱 안 사고 1년 모으면", "약 " + won(Math.round(P * (1 + 0.035 * 0.846) / 100) * 100) + " (연 3.5%, 이자 세금 15.4% 뗀 값)"]);
    var score = (inc && P > inc * 0.1 ? 2 : 0) + (U > 0 && P / U > 10000 ? 1 : 0) + (U > 0 && U < 5 ? 1 : 0) + (s && s.perDay > 0 && P > s.perDay * 5 ? 1 : 0) + (s && s.isCurrent && s.budget > 0 && P > Math.max(0, s.left) ? 1 : 0);
    /* 🔭 세 갈래 길: 지금 사기 / 한 달 뒤 / 안 사기를 나란히. 고르지 않고 비춰만 줘요 */
    var pathH = "";
    if (s && s.isCurrent && s.budget > 0) {
      var lf = Math.max(0, s.left), dayB = s.budget / (s.days || 30), rwd = dayB > 0 ? Math.round(P / dayB) : 0;
      pathH = '<div class="px-path"><small>🔭 3개월 뒤 세 갈래 길 (어느 쪽이 맞는지는 당신이 알아요)</small>' + [
        ["🛍️ 지금 사기", lf >= P ? "이번 달 남는 생활비 " + wonS(lf - P) + "원" : "이번 달 " + wonS(P - lf) + "원 모자라요"],
        ["📅 한 달 뒤 사기", "이번 달 " + wonS(lf) + "원 그대로, 다음 달 생활비에서 " + wonS(P) + "원"],
        ["🌱 안 사기", "석 달 뒤에도 " + wonS(P) + "원이 남아요" + (rwd > 0 ? ", 생활비로 약 " + (rwd >= 365 ? Math.floor(rwd / 365) + "년" + (Math.floor(rwd % 365 / 30) ? " " + Math.floor(rwd % 365 / 30) + "개월" : "") : rwd >= 60 ? Math.floor(rwd / 30) + "개월" : rwd + "일") + " 버틸 수 있는 돈" : "")]
      ].map(function (r) { return '<div class="px-xrow"><span>' + r[0] + "</span><b>" + r[1] + "</b></div>"; }).join("") + "</div>";
    }
    var vd = U === 0 ? "몇 번 쓸지 적어 보면 판단이 쉬워져요" : score >= 3 ? "🧊 꼬집이 의견: 냉장고에 넣고 며칠 식혀요" : score >= 1 ? "🤔 꼬집이 의견: 하루만 자고 다시 생각해요" : "👍 꼬집이 의견: 자주 쓸 거라면 괜찮은 소비예요";
    out.innerHTML = rows.map(function (r) { return '<div class="px-xrow"><span>' + r[0] + "</span><b>" + r[1] + "</b></div>"; }).join("") + pathH + '<div class="px-xsub" style="margin-top:6px;font-weight:600;color:var(--text)">' + vd + "</div>" +
      '<div class="px-xbtns">' + (coolNight() ? '<button class="pri" data-px="coolnight" data-a="' + P + '" data-n="' + esc(g("pxBuyN").trim() || "고민 중인 물건") + '">🌙 내일 아침에 다시 보기</button>' : '<button class="pri" data-px="coolstart" data-a="' + P + '" data-n="' + esc(g("pxBuyN").trim() || "고민 중인 물건") + '">⏳ 24시간 뒤에 다시 묻기</button>') +
      '<button data-px="coolfridge" data-a="' + P + '" data-n="' + esc(g("pxBuyN").trim() || "고민 중인 물건") + '">🧊 위시 냉장고에 넣기</button></div>' +
      (coolNight() ? '<div class="px-xsub" style="margin-top:6px">🌙 밤엔 지갑이 쉽게 열려요. 아침에 맑은 머리로 다시 봐도 늦지 않아요</div>' : "");
  }
  RXW.push(function () { return coolHTML(); });   /* v539: 살까 말까에서 건 ⏳ 타이머를 위시 탭에서도 바로 봐요 */
  RXW.push(function () {
    return '<div class="card px-x" id="pxBuy"><div class="title">🤔 살까 말까 계산기</div><div class="px-xsub">사기 전에 숫자로 한 번 보면 마음이 차분해져요</div>' +
      '<input id="pxBuyN" class="px-in" style="margin-top:10px" maxlength="20" autocomplete="off" placeholder="뭘 사려고요? (선택)">' +
      '<div class="px-qrow" style="margin-top:8px"><input id="pxBuyP" inputmode="numeric" data-cb="1" autocomplete="off" placeholder="가격"><span class="px-won">원</span></div>' +
      '<div class="px-qrow" style="margin-top:8px"><input id="pxBuyU" inputmode="numeric" autocomplete="off" placeholder="몇 번 쓸까요?"><span class="px-won">번</span></div><div id="pxBuyR"><div class="px-xsub">가격을 넣으면 꼬집이가 계산해요</div></div></div>';
  });
  document.addEventListener("input", function (ev) { var t = ev.target; if (t && /^pxBuy[PUN]$/.test(t.id || "")) buyCalc(); });
  // ── 7라운드 ①: 💧 새는 돈 (만 원 이하 자잘한 결제)
  RXA.push(function (s) {
    if (!s || !s.isCurrent) return ""; var from = addDays(TODAY, -29), L = nowE().filter(function (e) { return e.key >= from && e.key <= TODAY && xVar(e) > 0; });
    var S = L.filter(function (e) { return xVar(e) <= 10000 && !CUT_NEED.test(e.cat || ""); }); if (S.length < 8) return "";
    var tot = L.reduce(function (a, e) { return a + xVar(e); }, 0), st = S.reduce(function (a, e) { return a + xVar(e); }, 0), G = {};
    S.forEach(function (e) { var k = e.item || e.cat; (G[k] = G[k] || { n: 0, a: 0 }); G[k].n++; G[k].a += xVar(e); });
    var top = Object.keys(G).sort(function (a, b) { return G[b].a - G[a].a; }).slice(0, 3);
    return '<div class="card px-x"><div class="title">💧 새는 돈 <small>최근 30일, 만 원 이하 (밥, 교통 빼고)</small></div>' +
      '<div class="px-xbig">' + won(st) + '</div><div class="px-xsub">' + S.length + "번, " + (S.length >= 26 ? "하루 " + Math.round(S.length / 30) + "번" : "일주일에 약 " + Math.max(1, Math.round(S.length / 30 * 7)) + "번") + " 꼴이에요. 전체 생활비의 " + Math.round(st / Math.max(1, tot) * 100) + "%</div>" +
      top.map(function (k) { return '<div class="px-xrow"><span>' + esc(k) + "<small>" + G[k].n + "번, 1년이면 " + won(Math.round(G[k].a * 365 / 30 / 1000) * 1000) + "</small></span><b>" + won(G[k].a) + "</b></div>"; }).join("") +
      '<div class="px-xsub" style="margin-top:6px">🐶 한 번은 작아도 모이면 커요. 1년이면 ' + won(Math.round(st * 365 / 30 / 10000) * 10000) + "이에요. 일주일에 두 번만 참아도 1년에 " + won(Math.round(st / S.length * 104 / 10000) * 10000) + " 아껴요</div></div>";
  });

  // ── 7라운드 ②: 🌙 폰 알림 조용한 시간 (꼬집이 알림 시작, 끝 시각)
  function qtWin() { var Q = ls("pp-quiet", null) || {}; var s = +Q.s, e = +Q.e; return { s: s >= 6 && s <= 12 ? s : 7, e: e >= 17 && e <= 23 ? e : 22 }; }
  function qtSheet() {
    var Q = qtWin(), opt = function (a, b, v) { var h = "", i; for (i = a; i <= b; i++) h += '<option value="' + i + '"' + (i === v ? " selected" : "") + ">" + (i < 12 ? "오전 " + i : i === 12 ? "낮 12" : "오후 " + (i - 12)) + "시</option>"; return h; };
    sheet('<div class="title" style="font-size:20px">🌙 알림 조용한 시간</div><p class="px-sub">꼬집이 폰 알림(ntfy)은 이 시간 안에서만 울려요. 저녁 기록 알림처럼 직접 정한 알림은 그대로예요</p>' +
      '<div class="px-fl">첫 알림</div><select id="qtS" class="px-in">' + opt(6, 12, Q.s) + '</select><div class="px-fl">마지막 알림</div><select id="qtE" class="px-in">' + opt(17, 23, Q.e) + "</select>" +
      '<button class="px-primary" data-px="qtsave">저장</button>' + closeBtn());
  }
  RXS.push(function () { var Q = qtWin(); return '<button class="rowbtn" data-px="quiet">🌙 꼬집이 알림 시간: ' + Q.s + "시~" + Q.e + "시</button>"; });
  RXK.quiet = qtSheet;
  RXK.qtsave = function () { var s = +(document.getElementById("qtS") || {}).value || 7, e = +(document.getElementById("qtE") || {}).value || 22; lsSet("pp-quiet", { s: s, e: e }); closeSheet(); if (ntOn()) ntSoon(); renderApp(); toast("🌙 꼬집이는 " + s + "시부터 " + e + "시까지만 말 걸게요"); };

  // ── 7라운드 ③: 👥 나눠 내기 계산기 (빠른 기록)
  var SPL = { t: 0, n: 2 };
  function splitShare() { return SPL.t > 0 ? Math.ceil(SPL.t / SPL.n / 100) * 100 : 0; }
  function splitSheet() {
    var el = document.getElementById("pxAmt"), v = el ? parseWon(el.value) : 0; if (v > 0) SPL.t = v;
    sheet('<div class="title" style="font-size:20px">👥 나눠 내기</div><p class="px-sub">전체 금액과 인원을 넣으면 내 몫만 기록해요. 100원 단위로 올려서 계산해요</p>' +
      '<div class="px-fl">전체 금액</div><div class="px-qrow"><input id="splT" inputmode="numeric" data-cb="1" autocomplete="off" placeholder="모두 합쳐 얼마?" value="' + (SPL.t ? num(SPL.t) : "") + '"><span class="px-won">원</span></div>' +
      '<div class="px-fl">몇 명이서?</div><div class="px-rch">' + [2, 3, 4, 5, 6, 8].map(function (n) { return '<button class="px-chip' + (SPL.n === n ? " on" : "") + '" data-px="spln" data-v="' + n + '">' + n + "명</button>"; }).join("") + "</div>" +
      '<div class="px-xbig" id="splR" style="margin-top:14px">' + (splitShare() ? "내 몫 " + won(splitShare()) : "") + "</div>" +
      '<button class="px-primary" data-px="splgo">내 몫을 빠른 기록에 넣기</button>' + closeBtn());
  }
  function splitUpd() { var r = document.getElementById("splR"); if (r) r.textContent = splitShare() ? "내 몫 " + won(splitShare()) : ""; }
  document.addEventListener("input", function (ev) { if (ev.target && ev.target.id === "splT") { SPL.t = parseWon(ev.target.value); splitUpd(); } });
  RXK.split = splitSheet;
  RXK.spln = function (v, b) { SPL.n = +v; Array.prototype.forEach.call(b.parentNode.children, function (x) { x.classList.toggle("on", x === b); }); splitUpd(); };
  RXK.splgo = function () {
    var sh = splitShare(); if (!sh) { toast("전체 금액을 적어 주세요"); return; } closeSheet();
    setTimeout(function () { var el = document.getElementById("pxAmt"); if (el) { el.value = num(sh); el.scrollIntoView({ block: "center", behavior: "smooth" }); el.focus(); } var it = document.getElementById("pxItem"); if (it && !it.value) it.value = SPL.n + "명 나눠 냄"; toast("👥 " + SPL.n + "명 중 내 몫 " + won(sh) + ", 카테고리 고르고 기록해요"); SPL.t = 0; }, 250);
  };
  var rxHome0 = RX.home;
  RX.home = function (parts, s) { rxHome0(parts, s); if (parts.quick) parts.quick = parts.quick.replace(/<\/div>\s*$/, '<button class="px-ghost" data-px="split" style="margin-top:6px">👥 같이 냈어요? 나눠 내기 계산</button></div>'); };
  // ── 8라운드 ①: ⚖️ 50/30/20 진단 (지난달)
  RXA.push(function (s) {
    if (!s || !s.isCurrent) return ""; var t = xT(), ym = xPrevYM(t.y, t.m, 1), L = monthList(ym[0], ym[1]); if (L.length < 10) return "";
    var need = 0, want = 0, sav = 0;
    var fxSeen = {};
    L.forEach(function (e) { if (e.fx >= 0) fxSeen[e.fx] = 1; if (SAV_CAT.test(e.cat || "") || (e.fx >= 0 && SAV_CAT.test(e.item || ""))) { sav += Math.max(0, e.amount); return; } if (e.fx >= 0) { need += Math.max(0, e.amount); return; } var v = xVar(e); if (CUT_NEED.test(e.cat || "")) need += v; else want += v; });
    (SET.fixed || []).forEach(function (f, i) { if (fxSeen[i] || !(+f.amount > 0)) return; if (SAV_CAT.test(f.name || "")) sav += +f.amount; else need += +f.amount; });   // 장부에 안 적힌 고정비도 냈다고 봐요
    var inc = (SET.profile && +SET.profile.income) || 0, base = inc || need + want + sav; if (!base) return "";
    if (inc) sav = Math.max(sav, inc - need - want);   // 쓰고 남은 돈도 저축으로 봐요
    var R = [["🏠 꼭 필요한 돈", need, 50, "고정비, 밥, 교통, 생활 필수"], ["🎈 하고 싶은 것", want, 30, "카페, 쇼핑, 배달, 취미"], ["🌱 저축, 투자", sav, 20, inc ? "적금 + 쓰고 남은 돈" : "적금, 저축"]];
    var pc = R.map(function (r) { return Math.round(r[1] / base * 100); }), msg = pc[1] > 35 ? "하고 싶은 것 비중이 높아요. " + Math.round((pc[1] - 30) * base / 100 / 10000) + "만 원만 저축으로 옮기면 딱 맞아요" : pc[2] >= 20 ? "저축 20%를 넘겼어요. 정말 잘하고 있어요 👏" : pc[0] > 55 ? "필수 지출이 커요. 고정비 심사부터 해 봐요" : "균형이 괜찮아요. 저축 비중만 조금 더 올려 봐요";
    return '<div class="card px-x"><div class="title">⚖️ 50:30:20 진단 <small>' + ym[1] + "월, " + (inc ? "실수령액 기준" : "쓴 돈 기준") + "</small></div>" +
      '<div class="px-xsub" style="margin-bottom:4px">월급을 <b style="filter:none">꼭 필요한 돈 50%, 하고 싶은 것 30%, 저축 20%</b>로 나누는 간단한 예산 규칙이에요. 막대 위 세로선이 목표예요</div>' +
      R.map(function (r, i) { var over = i < 2 ? pc[i] > r[2] + 5 : pc[i] < r[2]; return '<div class="px-xrow"><span>' + r[0] + "<small>" + r[3] + ", 목표 " + r[2] + '%</small></span><b class="' + (over ? "px-up" : "px-dn") + '">' + pc[i] + "%</b></div>" +
        '<div style="height:8px;border-radius:4px;background:var(--fill);position:relative;overflow:hidden;margin:-2px 0 6px"><i style="position:absolute;left:0;top:0;bottom:0;width:' + Math.min(100, pc[i]) + '%;background:' + (over ? "var(--bad,#f04452)" : "var(--accent)") + ';border-radius:4px"></i><i style="position:absolute;top:0;bottom:0;left:' + r[2] + '%;width:2px;background:var(--text2)"></i></div>'; }).join("") +
      '<div class="px-xsub" style="margin-top:4px">🐶 ' + msg + (inc ? "" : ". 설정에서 실수령액을 넣으면 더 정확해요") + "</div></div>";
  });

  // ── 8라운드 ②: 🤝 빌려준 돈, 빌린 돈 장부
  function iouLoad() { return ls("pp-iou", []) || []; }
  function iouDays(k) { var n = 0, x = k; while (x < TODAY && n < 999) { n++; x = addDays(x, 1); } return n; }
  var IOU_DIR = "out";
  function iouSheet() {
    var L = iouLoad(), open = L.filter(function (x) { return !x.done; }), done = L.filter(function (x) { return x.done; }).slice(-5).reverse();
    var get = open.filter(function (x) { return x.dir === "out"; }).reduce(function (a, x) { return a + x.amt; }, 0), pay = open.filter(function (x) { return x.dir === "in"; }).reduce(function (a, x) { return a + x.amt; }, 0);
    sheet('<div class="title" style="font-size:20px">🤝 빌려준 돈, 빌린 돈</div><p class="px-sub">받을 돈 ' + won(get) + ", 갚을 돈 " + won(pay) + ". 잊으면 돈도 사람도 잃어요</p>" +
      open.map(function (x) { return '<div class="px-xrow"><span>' + (x.dir === "out" ? "📥 " + esc(x.who) + "에게 받을 돈" : "📤 " + esc(x.who) + "에게 갚을 돈") + "<small>" + keyParts(x.date).m + "/" + keyParts(x.date).d + ", " + (iouDays(x.date) ? iouDays(x.date) + "일째" : "오늘") + (x.memo ? ", " + esc(x.memo) : "") + "</small></span><b>" + won(x.amt) + '</b></div><div class="px-xbtns" style="margin:0 0 8px"><button data-px="iouok" data-v="' + x.id + '">' + (x.dir === "out" ? "받았어요" : "갚았어요") + "</button>" + (x.dir === "out" ? '<button data-px="iouask" data-v="' + x.id + '">💬 부드럽게 말하기</button>' : "") + "</div>"; }).join("") +
      '<div class="px-fl">새로 적기</div><div class="px-seg" style="margin-bottom:8px"><button class="' + (IOU_DIR === "out" ? "on" : "") + '" data-px="ioudir" data-v="out">빌려줬어요</button><button class="' + (IOU_DIR === "in" ? "on" : "") + '" data-px="ioudir" data-v="in">빌렸어요</button></div>' +
      '<input id="iouW" class="px-in" maxlength="12" autocomplete="off" placeholder="누구? (예: 민수)"><div class="px-qrow" style="margin-top:8px"><input id="iouA" inputmode="numeric" data-cb="1" autocomplete="off" placeholder="얼마?"><span class="px-won">원</span></div>' +
      '<input id="iouM" class="px-in" style="margin-top:8px" maxlength="20" autocomplete="off" placeholder="메모 (선택, 예: 점심값)"><button class="px-primary" data-px="iouadd">적어 두기</button>' +
      (done.length ? '<div class="px-fl" style="margin-top:14px">최근 정리한 것</div>' + done.map(function (x) { return '<div class="px-xrow"><span>✅ ' + esc(x.who) + "<small>" + (x.dir === "out" ? "받음" : "갚음") + "</small></span><b>" + won(x.amt) + "</b></div>"; }).join("") : "") + closeBtn());
  }
  RXS.push(function () { var L0 = iouLoad().filter(function (x) { return !x.done; }), n = L0.length, inA = L0.reduce(function (a, x) { return a + (x.dir === "out" ? +x.amt || +x.a || 0 : 0); }, 0); return '<button class="rowbtn" data-px="iou">🤝 빌려준 돈, 빌린 돈' + (n ? " (" + n + "건" + (inA ? ", 받을 돈 " + wonS(inA) + "원" : "") + ")" : "") + "</button>"; });
  RXK.iou = iouSheet;
  RXK.ioudir = function (v, b) { IOU_DIR = v; Array.prototype.forEach.call(b.parentNode.children, function (x) { x.classList.toggle("on", x === b); }); };
  RXK.iouadd = function () {
    var w = ((document.getElementById("iouW") || {}).value || "").trim(), a = parseWon((document.getElementById("iouA") || {}).value), m = ((document.getElementById("iouM") || {}).value || "").trim();
    if (!w) { toast("누구인지 적어 주세요"); return; } if (!(a > 0)) { toast("금액을 적어 주세요"); return; }
    var L = iouLoad(); L.push({ id: "i" + Date.now().toString(36), who: w.slice(0, 12), amt: Math.min(a, 999999999), dir: IOU_DIR, date: TODAY, memo: m.slice(0, 20) }); lsSet("pp-iou", L); iouSheet(); renderApp();
    toast(IOU_DIR === "out" ? "📥 " + w + "에게 받을 돈을 적었어요. 1주일 지나면 꼬집이가 알려 줄게요" : "📤 " + w + "에게 갚을 돈을 적었어요. 빨리 갚을수록 마음이 편해요");
  };
  RXK.iouok = function (id) { var L = iouLoad(); L.forEach(function (x) { if (x.id === id) { x.done = TODAY; } }); lsSet("pp-iou", L); if (document.body.classList.contains("sheet-open")) iouSheet(); renderApp(); toast("✅ 정리했어요. 깔끔!"); };
  RXK.iouask = function (id) { var x = iouLoad().filter(function (y) { return y.id === id; })[0]; if (!x) return; share(x.who + "야, 혹시 " + keyParts(x.date).m + "월 " + keyParts(x.date).d + "일" + (x.memo ? " " + x.memo : "") + " " + won(x.amt) + " 기억나? 시간 될 때 보내 주면 고마워 🙏"); };
  rxAddSec("iou", "🤝 받을 돈 알림", "dup", true);
  RXH.iou = function (s) {
    if (!s || !s.isCurrent) return ""; var L = iouLoad().filter(function (x) { return !x.done && iouDays(x.date) >= 7; }).sort(function (a, b) { return a.date < b.date ? -1 : 1; }).slice(0, 3); if (!L.length) return "";
    return '<div class="card px-x"><div class="title">🤝 잊지 말아요</div>' + L.map(function (x) { return '<div class="px-xrow"><span>' + (x.dir === "out" ? esc(x.who) + "에게 받을 돈" : esc(x.who) + "에게 갚을 돈") + "<small>" + iouDays(x.date) + "일째" + (x.memo ? ", " + esc(x.memo) : "") + "</small></span><b>" + won(x.amt) + "</b></div>"; }).join("") + '<div class="px-xbtns"><button class="pri" data-px="iou">정리하기</button></div></div>';
  };

  // ── 8라운드 ③: 📮 다음 달의 나에게 한 줄
  function ltLoad() { return ls("pp-letter", null); }
  function ltNext() { var t = xT(), n = xPrevYM(t.y, t.m, -1); return n[0] + "-" + (n[1] < 10 ? "0" : "") + n[1]; }
  function ltCur() { var t = xT(); return t.y + "-" + (t.m < 10 ? "0" : "") + t.m; }
  RXA.push(function (s) {
    if (!s || !s.isCurrent) return ""; var Lt = ltLoad(), mine = Lt && Lt.for === ltNext(), nm = +ltNext().slice(5);
    return '<div class="card px-x"><div class="title">📮 ' + nm + "월의 나에게 <small>" + nm + "월 1일에 홈에서 열려요</small></div>" +
      (mine ? '<div class="px-xsub" style="font-size:15px;color:var(--text);margin-top:6px">"' + esc(Lt.text) + '"</div><div class="px-xbtns"><button data-px="ltedit">다시 쓰기</button></div>' :
        '<div class="px-xsub">이번 달에 배운 걸 다음 달의 나에게 한 줄로 남겨요. 생각보다 큰 힘이 돼요</div><input id="ltIn" class="px-in" style="margin-top:10px" maxlength="60" autocomplete="off" placeholder="예: 배달은 주말에만!"><div class="px-xbtns"><button class="pri" data-px="ltsave">편지 봉하기 ✉️</button></div>') + "</div>";
  });
  RXK.ltsave = function () { var v = ((document.getElementById("ltIn") || {}).value || "").replace(/\s+/g, " ").trim(); if (!v) { toast("✉️ 한 줄만 적어 주세요"); return; } lsSet("pp-letter", { for: ltNext(), text: v.slice(0, 60), at: TODAY }); renderApp(); toast("✉️ 편지를 봉했어요. " + (+ltNext().slice(5)) + "월 1일에 열려요"); };
  RXK.ltedit = function () { LS.set("pp-letter", "null"); renderApp(); };
  rxAddSec("letter", "📮 지난달의 편지", "dup", true);
  RXH.letter = function (s) {
    var Lt = ltLoad(); if (!Lt || Lt.for !== ltCur() || !s || !s.isCurrent || xT().d > 7 || LS.get("pp-letter-x") === ltCur()) return "";
    return '<div class="card px-x"><div class="title">📮 지난달의 내가 보낸 편지</div><div class="px-xbig" style="font-size:20px;line-height:1.45;word-break:keep-all">"' + esc(Lt.text) + '"</div><div class="px-xsub">' + keyParts(Lt.at).m + "/" + keyParts(Lt.at).d + "에 쓴 편지예요</div>" +
      '<div class="px-xbtns"><button class="pri" data-px="ltx">읽었어요 💌</button></div></div>';
  };
  RXK.ltx = function () { LS.set("pp-letter-x", ltCur()); renderApp(); toast("💌 이번 달도 같이 꼬집어요"); };
  // ── 9라운드 ①: 🧺 1년에 한 번 나가는 돈 (연간 지출 적립)
  function anLoad() { return ls("pp-annual", []) || []; }
  var AN_SUG = [["🚗 자동차세", 6], ["🛡️ 보험료 (연납)", 3], ["🧧 설날", 1], ["🌕 추석", 9], ["🎂 가족 생일", 5], ["🏖️ 여름 휴가", 7], ["💳 카드 연회비", 4]];
  function anSheet() {
    var L = anLoad(), mon = L.reduce(function (a, x) { return a + x.amt / 12; }, 0), opt = ""; for (var i = 1; i <= 12; i++) opt += '<option value="' + i + '">' + i + "월</option>";
    sheet('<div class="title" style="font-size:20px">🧺 1년에 한 번 나가는 돈</div><p class="px-sub">자동차세, 명절, 연회비처럼 가끔 크게 나가는 돈을 매달 조금씩 미리 모아 두면 그달이 무너지지 않아요</p>' +
      (L.length ? L.map(function (x) { return '<div class="px-xrow"><span>' + esc(x.name) + "<small>매년 " + x.m + "월, 한 달에 " + won(Math.ceil(x.amt / 12 / 100) * 100) + '씩</small></span><b>' + won(x.amt) + '</b><button style="border:0;border-radius:10px;padding:7px 10px;background:var(--fill);color:var(--text2);font-size:13px" data-px="andel" data-v="' + x.id + '">빼기</button></div>'; }).join("") + '<div class="px-xrow"><span><b style="filter:none">매달 모을 돈</b></span><b style="color:var(--accent-ink)">' + won(Math.ceil(mon / 1000) * 1000) + "</b></div>" : "") +
      '<div class="px-fl" style="margin-top:12px">추가하기</div><div class="px-rch">' + AN_SUG.map(function (x) { return '<button class="px-chip" style="flex:1 1 30%;padding:8px 4px" data-px="ansug" data-v="' + x[1] + "|" + esc(x[0]) + '">' + esc(x[0]) + "</button>"; }).join("") + "</div>" +
      '<input id="anN" class="px-in" style="margin-top:10px" maxlength="16" autocomplete="off" placeholder="이름"><div class="px-qrow" style="margin-top:8px"><input id="anA" inputmode="numeric" data-cb="1" autocomplete="off" placeholder="1년에 얼마?"><span class="px-won">원</span></div>' +
      '<select id="anM" class="px-in" aria-label="나가는 달" style="margin-top:8px">' + opt + '</select><button class="px-primary" data-px="anadd">추가</button>' + closeBtn());
  }
  RXK.annual = anSheet;
  RXS.push(function () { return '<button class="rowbtn" data-px="annual">🧺 1년에 한 번 나가는 돈</button>'; });
  RXK.ansug = function (v) { var i = v.indexOf("|"), n = document.getElementById("anN"), m = document.getElementById("anM"); if (n) n.value = v.slice(i + 1).replace(/^\S+\s/, ""); if (m) m.value = v.slice(0, i); var a = document.getElementById("anA"); if (a) a.focus(); };
  RXK.anadd = function () { var n = ((document.getElementById("anN") || {}).value || "").trim(), a = parseWon((document.getElementById("anA") || {}).value), m = +(document.getElementById("anM") || {}).value || 1; if (!n) { toast("이름을 적어 주세요"); return; } if (!(a > 0)) { toast("금액을 적어 주세요"); return; } var L = anLoad(); L.push({ id: "a" + Date.now().toString(36), name: n.slice(0, 16), amt: Math.min(a, 999999999), m: m }); lsSet("pp-annual", L); anSheet(); renderApp(); toast("🧺 " + n + " 추가! 한 달에 " + won(Math.ceil(a / 12 / 100) * 100) + "씩이에요"); };
  RXK.andel = function (id) { lsSet("pp-annual", anLoad().filter(function (x) { return x.id !== id; })); anSheet(); renderApp(); };
  RXA.push(function (s) {
    if (!s || !s.isCurrent) return ""; var L = anLoad(), t = xT();
    if (!L.length) return ""; /* v543 */ if (!L.length) return pxFold("anannual", "🧺 1년에 한 번 나가는 돈", "아직 없어요", '<div class="card px-x"><div class="title">🧺 1년에 한 번 나가는 돈</div><div class="px-xsub">자동차세, 명절, 연회비처럼 가끔 크게 나가는 돈 때문에 그달 예산이 무너지곤 해요. 미리 적어 두면 매달 얼마씩 모을지 알려 줘요</div><div class="px-xbtns"><button class="pri" data-px="annual">적어 보기</button></div></div>');
    var mon = Math.ceil(L.reduce(function (a, x) { return a + x.amt / 12; }, 0) / 1000) * 1000;
    var next = L.map(function (x) { var d = (x.m - t.m + 12) % 12; return { x: x, d: d }; }).sort(function (a, b) { return a.d - b.d; }).slice(0, 3);
    return '<div class="card px-x"><div class="title">🧺 1년에 한 번 나가는 돈 <small>' + L.length + "개</small></div>" +
      '<div class="px-xbig">매달 ' + won(mon) + '</div><div class="px-xsub">이만큼 따로 모아 두면 큰 달이 와도 끄떡없어요</div>' +
      next.map(function (n) { return '<div class="px-xrow"><span>' + esc(n.x.name) + "<small>" + (n.d === 0 ? "이번 달!" : n.d + "달 뒤, " + n.x.m + "월") + "</small></span><b" + (n.d <= 1 ? ' class="px-up"' : "") + ">" + won(n.x.amt) + "</b></div>"; }).join("") +
      '<div class="px-xbtns"><button data-px="annual">고치기</button></div></div>';
  });

  // ── 9라운드 ②: 📏 나만의 소비 규칙 (예: 카페는 하루 1번)
  function rxEun(w) { var c = String(w || "").charCodeAt(String(w || "").length - 1); return c >= 0xac00 && c <= 0xd7a3 && (c - 0xac00) % 28 ? "은" : "는"; }
  function ruLoad() { return ls("pp-rules", []) || []; }
  function ruCount(r) { var from = r.per === "week" ? mondayOf(TODAY) : TODAY; return nowE().filter(function (e) { return e.cat === r.cat && e.key >= from && e.key <= TODAY && xVar(e) > 0; }).length; }
  var RUD = { cat: "", lim: 1, per: "day" };
  function ruHTML() {
    var L = ruLoad(), cs = topCats(40, 3).filter(function (c) { return !CUT_NEED.test(c); }).slice(0, 8);
    return '<div class="card px-x"><div class="title">📏 나만의 소비 규칙 <small>지키면 ✓, 넘으면 꼬집이가 짖어요</small></div>' +
      L.map(function (r, i) { var n = ruCount(r), over = n > r.lim; return '<div class="px-xrow"><span>' + esc(r.cat) + rxEun(r.cat) + " " + (r.per === "week" ? "일주일에" : "하루에") + " " + r.lim + "번까지<small>" + (r.per === "week" ? "이번 주 " : "오늘 ") + n + "번" + (over ? ", 넘었어요!" : n === r.lim ? ", 딱 맞게 썼어요" : "") + '</small></span><b class="' + (over ? "px-up" : "px-dn") + '">' + (over ? "✗" : "✓") + '</b><button style="border:0;border-radius:10px;padding:7px 10px;background:var(--fill);color:var(--text2);font-size:13px" data-px="rudel" data-v="' + i + '">빼기</button></div>'; }).join("") +
      (L.length < 5 && cs.length ? '<div class="px-fl" style="margin-top:10px">규칙 만들기</div><div class="px-rch">' + cs.map(function (c) { return '<button class="px-chip' + (RUD.cat === c ? " on" : "") + '" style="flex:1 1 22%;padding:8px 2px" data-px="rucat" data-v="' + esc(c) + '">' + esc(c) + "</button>"; }).join("") + "</div>" +
        '<div class="px-rch"><button class="px-chip' + (RUD.per === "day" ? " on" : "") + '" data-px="ruper" data-v="day">하루에</button><button class="px-chip' + (RUD.per === "week" ? " on" : "") + '" data-px="ruper" data-v="week">일주일에</button>' + [1, 2, 3].map(function (n) { return '<button class="px-chip' + (RUD.lim === n ? " on" : "") + '" data-px="rulim" data-v="' + n + '">' + n + "번</button>"; }).join("") + "</div>" +
        '<div class="px-xbtns"><button class="pri" data-px="ruadd">' + (RUD.cat ? esc(RUD.cat) + rxEun(RUD.cat) + " " + (RUD.per === "week" ? "일주일에" : "하루에") + " " + RUD.lim + "번까지!" : "카테고리를 골라요") + "</button></div>" : "") + "</div>";
  }
  // (소비 규칙 카드는 v345에서 뺐어요)
  RXK.rucat = function (v) { RUD.cat = v; renderApp(); };
  RXK.ruper = function (v) { RUD.per = v; renderApp(); };
  RXK.rulim = function (v) { RUD.lim = +v; renderApp(); };
  RXK.ruadd = function () { if (!RUD.cat) { toast("카테고리를 먼저 골라요"); return; } var L = ruLoad().filter(function (r) { return r.cat !== RUD.cat; }); L.push({ cat: RUD.cat, lim: RUD.lim, per: RUD.per }); lsSet("pp-rules", L); toast("📏 규칙을 정했어요: " + RUD.cat + rxEun(RUD.cat) + " " + (RUD.per === "week" ? "일주일에" : "하루에") + " " + RUD.lim + "번까지"); RUD.cat = ""; renderApp(); };
  RXK.rudel = function (i) { var L = ruLoad(); L.splice(+i, 1); lsSet("pp-rules", L); renderApp(); };
  function ruCheck() {
    if (BOOT.demo) return; var W = ls("pp-rules-w", {}) || {}, ch = false;
    ruLoad().forEach(function (r) { var n = ruCount(r), k = r.cat + "|" + (r.per === "week" ? mondayOf(TODAY) : TODAY); if (n > r.lim && W[k] !== n) { W[k] = n; ch = true; var msg = "멍멍! " + r.cat + " " + (r.per === "week" ? "이번 주" : "오늘") + " " + n + "번째예요. 규칙은 " + r.lim + "번까지였어요 🐶"; toast("📏 " + msg); if (typeof window.pinchSay === "function") window.pinchSay("text", { text: msg, delay: 5000 }); } });
    if (ch) { var keep = {}; Object.keys(W).forEach(function (k) { if (k.slice(k.indexOf("|") + 1) >= addDays(TODAY, -14)) keep[k] = W[k]; }); lsSet("pp-rules-w", keep); }
  }
  var rxHome1 = RX.home; RX.home = function (parts, s) { rxHome1(parts, s); };

  // ── 9라운드 ③: 🎁 지킨 돈을 물건으로 환산 (위시 탭)
  var TANG = [["🍗", "치킨", 23000, "마리"], ["☕", "아메리카노", 4500, "잔"], ["🎬", "영화", 15000, "편"], ["🍜", "라면", 1000, "봉지"], ["✈️", "제주 왕복 항공권", 120000, "번"], ["📚", "책", 17000, "권"]];
  RXW.push(function () {
    var W2 = typeof WISH !== "undefined" ? WISH : [], gave = W2.filter(function (w) { return w.status === "gaveup"; }), tot = gave.reduce(function (a, w) { return a + (+w.price || 0); }, 0); if (!tot) return "";
    var T = (typeof hasFavs === "function" && hasFavs() ? favList() : TANG).filter(function (x) { return tot >= x[2]; }).slice(0, 5);
    return '<div class="card px-x"><div class="title">🎁 지금까지 지킨 돈 <small>놓아준 물건 ' + gave.length + "개</small></div>" +
      '<div class="px-xbig">' + won(tot) + '</div><div class="px-xsub">안 사기로 한 덕분에 이만큼이 남았어요. 이걸로 치면…</div>' +
      '<div class="px-rch">' + T.map(function (x) { return '<span class="px-chip" style="pointer-events:none;flex:1 1 40%;padding:10px 4px;font-size:15px">' + x[0] + " " + num(Math.floor(tot / x[2])) + x[3] + "<small>" + x[1] + "</small></span>"; }).join("") + "</div></div>";
  });
  // ── 10라운드 ①: 😴 오늘은 꼬집이 휴무 (잔소리, 폰 알림, 악마 하루 쉬기)
  window.ppOff = function () { return LS.get("pp-off") === TODAY; };
  function offLabel() { return window.ppOff() ? "😴 오늘은 꼬집이 휴무 중 (눌러서 깨우기)" : "😴 오늘 하루 꼬집이 쉬게 하기"; }
  RXS.push(function () { return '<button class="rowbtn" data-px="off">' + offLabel() + "</button>"; });
  RXK.off = function (v, b) {
    var on = !window.ppOff(); LS.set("pp-off", on ? TODAY : ""); if (b && b.classList.contains("rowbtn")) b.textContent = offLabel(); if (ntOn()) ntSoon(); renderApp();
    toast(on ? "😴 오늘은 꼬집이가 조용히 쉴게요. 기록은 계속 할 수 있어요. 내일 다시 꼬집으러 와요 🐶" : "🐶 꼬집이 출근! 다시 지켜볼게요");
  };
  var rxHome2 = RX.home; RX.home = function (parts, s) { rxHome2(parts, s); if (window.ppOff() && s && s.isCurrent) parts.off = '<button class="px-more" data-px="off" style="margin-bottom:10px">😴 오늘은 꼬집이 휴무 중, 눌러서 깨우기</button>'; else parts.off = ""; };
  rxAddSec("off", "😴 꼬집이 휴무 표시", "dup", true);
  RXU.off = function (parts) { return !!parts.off; };

  // ── 10라운드 ②: 👻 지난주의 나와 대결
  rxAddSec("ghost", "👻 지난주의 나와 대결", "week", true);
  // 꼭 필요한 지출(✅ 필요해서, 🎁 선물/모임으로 고른 것, 또는 "대결에서 빼기"를 누른 것)은 비교에서 빼요. 필요한 데 쓴 돈으로 "졌다"고 하지 않게
  function ghSkip() { return ls("pp-ghost-skip", {}) || {}; }
  function ghOut(e) { var id = e.key + "|" + e.raw, r = whyLoad()[id], T = trLoad(); return r === "need" || r === "people" || !!ghSkip()[id] || !!(T && T.from && e.key >= T.from && e.key <= T.to); }   /* v593: 여행 중 지출은 대결에서 빼요 */
  RXH.ghost = function (s) {
    if (!s || !s.isCurrent) return ""; var mon = mondayOf(TODAY), lmon = addDays(mon, -7), n = 0, k;
    for (k = mon; k <= TODAY; k = addDays(k, 1)) n++;
    var inW = function (a, b) { return nowE().filter(function (e) { return e.key >= a && e.key <= b && xVar(e) > 0; }); };
    var sum = function (L) { return L.reduce(function (x, e) { return x + (ghOut(e) ? 0 : xVar(e)); }, 0); };
    var meL = inW(mon, TODAY), me = sum(meL), gh = sum(inW(lmon, addDays(lmon, n - 1))), ghAll = sum(inW(lmon, addDays(lmon, 6)));
    var outL = meL.filter(ghOut), outSum = outL.reduce(function (x, e) { return x + xVar(e); }, 0);
    if (!ghAll && !me && !outSum) return "";
    var mx = Math.max(me, gh, 1), win = me <= gh, d = Math.abs(gh - me), early = n <= 2;
    var big = meL.filter(function (e) { return !ghOut(e) && xVar(e) >= 20000; }).sort(function (a, b) { return xVar(b) - xVar(a); })[0];
    var bar = function (lbl, v, c) { return '<div class="px-xrow" style="border:0;padding:6px 0 2px"><span>' + lbl + "</span><b>" + won(v) + '</b></div><div style="height:10px;border-radius:5px;background:var(--fill);overflow:hidden"><i style="display:block;height:100%;width:' + Math.max(2, Math.round(v / mx * 100)) + "%;background:" + c + ';border-radius:5px"></i></div>'; };
    var lastK = nowE().map(function (e) { return e.key; }).sort().pop() || "", blank = !meL.length && n >= 3 && lastK < addDays(TODAY, -3);
    var head = blank ? "아직 빈칸이에요 📝" : d < 1000 ? "막상막하! 🤝" : win ? won(d) + " 앞서는 중 🏃" : wonS(d) + "원 더 쓰는 중";
    var sub = blank ? "정말 안 썼다면 지금 이기고 있어요. 빠진 기록이 있으면 적고 나서 다시 겨뤄요" : win ? "덜 쓴 쪽이 이겨요. 지난주 나는 결국 한 주에 " + won(ghAll) + " 썼어요. 이대로 가요!"
      : early ? "한 주는 이제 시작이에요. 남은 " + (7 - n) + "일 동안 천천히 가면 충분해요"
      : "지난주의 나는 이맘때 " + won(gh) + " 썼어요. 남은 " + (7 - n) + "일, 조금만 천천히 가 봐요";
    return '<div class="card px-x"><div class="title">👻 지난주의 나와 대결<small style="margin-left:auto">' + (n === 1 ? "오늘, 월요일" : "월~" + DOW[dow(TODAY)] + "요일") + "</small></div>" +
      '<div class="px-xbig"' + (win || d < 1000 ? "" : ' style="color:var(--text-strong)"') + ">" + head + "</div>" +
      bar("🙋 이번 주의 나", me, win ? "var(--accent)" : "#f2a33a") + bar("👻 지난주의 나", gh, "var(--text3,#999)") +
      '<div class="px-xsub" style="margin-top:8px">' + sub + "</div>" +
      (outSum ? '<div class="px-xsub" style="margin-top:6px">✅ ' + (function () { var T = trLoad(); return T && T.from && outL.some(function (e) { return e.key >= T.from && e.key <= T.to; }) ? "여행 중 지출, 꼭 필요했던 지출 " : "꼭 필요했던 지출 "; })() + won(outSum) + "은 대결에서 뺐어요" + (outL.some(function (e) { return ghSkip()[e.key + "|" + e.raw]; }) ? ' <button class="px-ghx" data-px="ghundo">되돌리기</button>' : "") + "</div>" : "") +
      (big && !win ? '<button class="px-more" data-px="ghskip" data-v="' + esc(big.key + "|" + big.raw) + '" style="margin-top:10px">' + esc(big.item || big.cat) + " " + won(xVar(big)) + ", 꼭 필요했던 거면 대결에서 빼기</button>" : "") + "</div>";
  };
  RXK.ghskip = function (v) { var G = ghSkip(); G[v] = 1; var ks = Object.keys(G); if (ks.length > 200) ks.sort().slice(0, ks.length - 200).forEach(function (k) { delete G[k]; }); lsSet("pp-ghost-skip", G); renderApp(); toast("✅ 필요한 데 쓴 돈은 진 게 아니에요. 대결에서 뺐어요"); };
  RXK.ghundo = function () { var G = ghSkip(), mon = mondayOf(TODAY); Object.keys(G).forEach(function (k) { if (k.slice(0, 10) >= mon) delete G[k]; }); lsSet("pp-ghost-skip", G); renderApp(); };

  // ── 10라운드 ③: 🆕 새 기능 둘러보기 (10라운드에서 생긴 30가지)
  var NEWF = [["⚡", "빠른 기록 ＋로 금액 더하기", "home"], ["🌶️", "꼬집이 맛 (잔소리 강도)", "set"], ["🧘", "홈 심플 모드", "set"], ["🌗", "화면 테마 고르기", "set"], ["🌱", "무지출 데이 예약", "home"], ["🏷️", "자주 사는 것 가격 변화", "analysis"],
    ["❓", "하루 3문제 돈 OX 퀴즈", "challenge"], ["🎭", "이번 달 소비 성격", "analysis"], ["📈", "구독료 인상 감지", "home"], ["🔠", "큰 글씨 모드", "set"], ["📅", "작년 이맘때와 비교", "analysis"],
    ["🖼️", "월간 리포트 이미지 공유", "analysis"], ["🔎", "검색하면 전체 기간 합계", "history"], ["😊", "오늘 기분과 지출", "home"], ["✈️", "여행 모드", "set"], ["🏁", "월말 스퍼트", "home"], ["🤔", "살까 말까 계산기", "wish"],
    ["💧", "새는 돈 찾기", "analysis"], ["🌙", "꼬집이 알림 시간", "set"], ["👥", "나눠 내기 계산", "home"], ["⚖️", "50/30/20 진단", "analysis"], ["🤝", "빌려준 돈, 빌린 돈", "set"], ["📮", "다음 달의 나에게 편지", "analysis"],
    ["🧺", "1년에 한 번 나가는 돈", "analysis"], ["🎁", "지킨 돈 환산", "wish"], ["😴", "꼬집이 휴무일", "set"], ["👻", "지난주의 나와 대결", "home"], ["🆕", "새 기능 둘러보기", "set"]];
  var TABN = { home: "홈", analysis: "분석", challenge: "챌린지", history: "내역", wish: "위시", set: "설정" };
  var NEWL = [
    ["5루프 ⑤ 마무리 다듬기 (v440)", [["🏅", "분석 맨 위, 이번 달 잘한 점", "analysis"], ["☀️", "하루 몫 넘친 다음 날 아침 리셋 인사", "home"], ["🧐", "평소와 너무 다른 금액이면 한 번 확인", "home"], ["🔢", "금액에 쉼표가 저절로", "home"], ["✕", "금액 한 번에 지우기", "home"], ["🔍", "금액으로도 내역 검색", "history"], ["➗", "내역에 하루 평균", "history"], ["🧭", "챌린지 탭 바로가기", "challenge"], ["↑", "긴 화면엔 맨 위로 단추", "analysis"], ["📖", "돈 용어 사전", "set"], ["🆕", "새로 생긴 설정엔 NEW 표시", "set"], ["💾", "마지막 백업 날짜 표시", "set"], ["💼", "실수령 기준 예산 추천", "home"], ["📌", "고정비 몫 카드에서 고정비 다시 보기", "analysis"], ["👆", "작은 칩 누르기 쉽게, 글래스 날짜 머리 또렷하게", "history"]]],
    ["5루프 ④ 자잘한 불편 (v439)", [["🔔", "시트가 열리면 알림은 위로", "set"], ["👈", "내역을 왼쪽으로 밀어서 삭제", "history"], ["🎁", "탭바에 숙성 끝난 위시 개수", "wish"], ["🔴", "오늘 퀴즈 남으면 챌린지 탭에 점", "challenge"], ["✍️", "금액 칸 누르면 통째로 골라 덮어쓰기", "home"], ["🗣️", "화면 읽기(VoiceOver) 이름표", "home"], ["🌙", "다크모드 대비 보정", "history"], ["⏪", "기록 되돌리기 7초", "home"], ["🐷", "위시 가격, 하루 얼마씩 며칠", "wish"], ["🧮", "적금 계산기", "set"], ["✨", "업데이트 소식", "set"], ["↻", "내역 상세에서 같은 걸 또 적기", "history"], ["📍", "분석 바로가기에 지금 보는 곳 표시", "analysis"], ["⌨️", "시트 입력칸은 키보드 위로", "set"], ["👋", "오랜만에 오면 몰아서 적기 안내", "home"]]],
    ["5루프 ③ 투명한 숫자 (v438)", [["📊", "하루 몫 막대", "home"], ["🧮", "하루 몫 누르면 계산 방법", "home"], ["📅", "큰 지출은 하루 몫 며칠치", "home"], ["🌱", "무지출 연속이 끊기면 다독임", "home"], ["💸", "월급날 효과 카드", "home"], ["🎉", "금요일 오후, 주말 예산", "home"], ["🚨", "리볼빙, 현금서비스 경고", "home"], ["💼", "월급 대비 이번 달", "analysis"], ["📺", "구독 1년 환산", "analysis"], ["🎊", "첫 월급 체크리스트", "set"], ["🎁", "보너스, 성과급 나누기", "set"], ["🔵", "내역에서 오늘 날짜 파랗게", "history"], ["📂", "더보기 단추에 숨은 카드 미리보기", "home"], ["🤫", "3천원 미만은 왜 썼는지 안 물어요", "home"], ["💬", "하루 몫 설명 문장 다듬기", "home"]]],
    ["5루프 ② 손에 붙게 (v437)", [["👇", "단추 누르면 눌리는 반응", "home"], ["🐢", "동작 줄이기 설정 존중", "set"], ["📌", "내역 날짜 머리 위에 고정", "history"], ["🖍️", "검색어 형광펜", "history"], ["⚖️", "고정비 몫 진단", "analysis"], ["💳", "신용카드 비중과 연말정산 팁", "analysis"], ["💐", "축의금, 조의금 가이드", "set"], ["🏦", "통장 쪼개기 가이드", "set"], ["🌱", "어제 무지출 아침 축하", "home"], ["📝", "빠진 어제 기록 바로 적기", "home"], ["😤", "스트레스로 쓴 돈과 0원 대안", "analysis"], ["📆", "월말, 다음 달 예산 준비", "home"], ["🧊", "빈 위시 냉장고 예시 물건", "wish"], ["🔎", "설정 찾기", "set"], ["🧭", "분석 바로가기 위에 고정", "analysis"]]],
    ["5루프 ① 쉬운 기록 (v436)", [["🔤", "금액 한글 읽기", "home"], ["⚠️", "100만원 넘으면 0 확인", "home"], ["💰", "자주 쓴 금액 칩", "home"], ["🏷️", "자주 쓴 내용 칩", "home"], ["💡", "내용 칸 예시도 내 기록으로", "home"], ["📅", "며칠 전 지출도 기록", "home"], ["🤔", "두 번 눌림 확인", "home"], ["✅", "기록하면 오늘 남은 돈", "home"], ["⌨️", "금액 칸 키보드에 안 가리게", "home"], ["🧭", "분석 탭 바로가기", "analysis"], ["🌙", "밤 9시 넘으면 오늘 마감 카드", "home"], ["👉", "나를 눌러줘는 세 번이면 그만", "home"], ["🛵", "배달, 마트 같은 빠진 아이콘", "history"], ["🌱", "내역에 무지출 날 표시", "history"], ["🫶", "지난달보다 더 썼을 때 다정한 한 줄", "home"]]]
  ];
  var NEW_N = NEWF.length + NEWL.reduce(function (a, g) { return a + g[1].length; }, 0);
  function newRow(f, tag) { return '<button class="px-xrow" style="width:100%;background:none;border-left:0;border-right:0;border-bottom:0;text-align:left;font:inherit" data-px="newgo" data-v="' + f[2] + '"><span>' + f[0] + " " + esc(f[1]) + (tag ? "<small>" + tag + "</small>" : "") + "</span><b style=\"font-weight:600;color:var(--text2)\">" + (TABN[f[2]] || "열기") + " ›</b></button>"; }
  function newSheet() {
    sheet('<div class="title" style="font-size:20px">🆕 새로 좋아진 것들</div><p class="px-sub">최근에 바뀐 것들이에요. 누르면 그 화면으로 가요</p>' +
      NEWL.map(function (g, i) { var vOf = function (x) { return +((x[0].match(/\(v(\d+)\)/) || [])[1] || 0); }, BAND = [[519, 538, "🎟️ 이번 개선"], [504, 518, "🎯 지난 15루프"], [489, 503, "🧭 그 전 15루프"], [480, 488, "💸 지난 돈 관리 루프"], [470, 479, "🔧 지난 점검 10루프"], [465, 469, "✨ 그전 5루프"], [453, 457, "세 번 전 5루프"], [442, 451, "네 번 전 10루프"], [436, 440, "처음 5루프"]], bOf = function (v) { for (var j = 0; j < BAND.length; j++) if (v >= BAND[j][0] && v <= BAND[j][1]) return j; return -1; }, v = vOf(g), b = bOf(v), pb = i ? bOf(vOf(NEWL[i - 1])) : -2, hd = ""; if (b >= 0 && b !== pb) hd = '<div class="px-ytitle" style="margin-top:' + (i ? 22 : 14) + 'px">' + BAND[b][2] + " <b>" + NEWL.filter(function (x) { return bOf(vOf(x)) === b; }).reduce(function (a, x) { return a + x[1].length; }, 0) + "가지</b> (v" + BAND[b][0] + "~v" + BAND[b][1] + ")</div>"; return hd + '<div class="px-fl" style="margin-top:18px">' + g[0] + "</div>" + g[1].map(function (f) { return newRow(f, ""); }).join(""); }).join("") +
      '<div class="px-fl" style="margin-top:18px">그전 10라운드</div>' + NEWF.map(function (f, i) { return newRow(f, (Math.floor(i / 3) + 1) + "라운드"); }).join("") + closeBtn());
    LS.set("pp-new30", "1"); LS.set("pp-new103", "1"); LS.set("pp-new253", "1"); LS.set("pp-new328", "1"); LS.set("pp-new465", "1"); LS.set("pp-new470", "1"); LS.set("pp-new480", "1"); LS.set("pp-new489", "1"); LS.set("pp-new504", "1"); LS.set("pp-new519", "1");
  }
  RXS.unshift(function () { return '<button class="rowbtn" data-px="newf">🆕 새 기능 둘러보기</button>'; });
  RXK.newf = newSheet;
  RXK.newgo = function (v) { closeSheet(); if (v === "set") { setTimeout(function () { var b = document.querySelector('[data-act="settings"]'); if (b) b.click(); }, 250); return; } go(v); window.scrollTo(0, 0); };
  rxAddSec("newf", "🆕 새 기능 안내", "dup", true);
  RXH.newf = function (s) { return ""; if (!s || !s.isCurrent || LS.get("pp-new519") === "1" || BOOT.demo) return ""; var rn = NEWL.reduce(function (a, g) { var v = +((g[0].match(/\(v(\d+)\)/) || [])[1] || 0); return a + (v >= 519 ? g[1].length : 0); }, 0); return '<button class="px-more" data-px="newf" style="margin-bottom:10px">🆕 ' + (rn ? "이번 업데이트로 " + rn + "가지가 좋아졌어요" : "새 기능 둘러보기") + " ›</button>"; };
  RXU.newf = function (parts) { return !!parts.newf; };
  // ── 🍽️ 좋아하는 먹거리 (가입할 때 최대 5개 + 가격) → 아낀 돈 환산 기준
  var FV_SUG = [["☕", "아메리카노", 4500, "잔"], ["🧋", "버블티", 5500, "잔"], ["🍗", "치킨", 23000, "마리"], ["🍕", "피자", 25000, "판"], ["🍜", "짜장면", 7000, "그릇"], ["🌶️", "떡볶이", 5000, "인분"], ["🍣", "초밥", 15000, "세트"], ["🍔", "햄버거 세트", 9000, "세트"], ["🍰", "케이크 조각", 6500, "조각"], ["🥐", "빵", 4000, "개"], ["🍺", "맥주", 5000, "잔"], ["🍦", "아이스크림", 3000, "개"]];
  var FV_GUESS = [[/커피|라떼|아메리카노|카푸치노|에스프레소/, "☕", "잔"], [/버블티|밀크티|티$|에이드|스무디|주스/, "🧋", "잔"], [/맥주|소주|와인|하이볼|칵테일/, "🍺", "잔"], [/치킨|닭/, "🍗", "마리"], [/피자/, "🍕", "판"], [/짜장|짬뽕|라면|국수|우동|냉면|쌀국수|국밥|찌개|탕$|마라/, "🍜", "그릇"], [/떡볶이|순대/, "🌶️", "인분"], [/초밥|스시|회$/, "🍣", "세트"], [/버거|햄버거/, "🍔", "세트"], [/케이크|디저트|마카롱|쿠키/, "🍰", "개"], [/빵|베이글|크루아상|도넛/, "🥐", "개"], [/아이스크림|빙수|젤라또/, "🍦", "개"], [/삼겹|고기|갈비|소고기|곱창/, "🥩", "인분"], [/돈까스|돈가스/, "🍱", "그릇"], [/샐러드|포케/, "🥗", "그릇"], [/김밥/, "🍙", "줄"], [/파스타/, "🍝", "접시"], [/타코|부리또/, "🌮", "개"]];
  function fvGuess(n) { for (var i = 0; i < FV_GUESS.length; i++) if (FV_GUESS[i][0].test(n)) return FV_GUESS[i]; return [null, "🍽️", "번"]; }
  function fvLoad() { var f = ls("pp-favs", null); return Array.isArray(f) ? f : null; }
  var FVD = null;
  function fvRows() {
    return FVD.map(function (x, i) {
      return '<div class="px-fv"><span class="px-fve">' + (x.n ? x.e : '<i class="px-fvi">' + (i + 1) + "</i>") + '</span><input class="px-in px-fvn" data-fi="' + i + '" maxlength="12" autocomplete="off" placeholder="' + (i + 1) + '번째 먹거리" value="' + esc(x.n || "") + '">' +
        '<span class="px-fvp"><input class="px-in" data-fp="' + i + '" inputmode="numeric" data-cb="1" autocomplete="off" placeholder="가격" value="' + (x.p ? num(x.p) : "") + '"><i>원</i></span></div>';
    }).join("");
  }
  function fvRead() { document.querySelectorAll("[data-fi]").forEach(function (el) { var x = FVD[+el.getAttribute("data-fi")], n = el.value.trim(); if (n !== x.n) { var g = fvGuess(n); var sg = FV_SUG.filter(function (q) { return q[1] === n; })[0]; x.n = n; x.e = sg ? sg[0] : g[1]; x.u = sg ? sg[3] : g[2]; } }); document.querySelectorAll("[data-fp]").forEach(function (el) { FVD[+el.getAttribute("data-fp")].p = parseWon(el.value); }); }
  function fvPaint() { var w = document.getElementById("fvRows"); if (w) w.innerHTML = fvRows(); var c = document.getElementById("fvSug"); if (c) c.innerHTML = fvSug(); }
  function fvSug() { var have = FVD.map(function (x) { return x.n; }); return FV_SUG.map(function (q, i) { var on = have.indexOf(q[1]) >= 0; return '<button class="px-chip' + (on ? " on" : "") + '" data-px="fvsug" data-v="' + i + '" style="flex:0 0 auto;padding:7px 10px;flex-direction:row">' + q[0] + " " + q[1] + "</button>"; }).join(""); }
  function fvSheet(ask) {
    var F = fvLoad() || []; FVD = []; for (var i = 0; i < 5; i++) FVD.push(F[i] ? { e: F[i].e, n: F[i].n, p: F[i].p, u: F[i].u } : { e: "", n: "", p: 0, u: "" });
    sheet('<div class="title" style="font-size:20px">🍽️ 뭘 사 먹는 걸 좋아해요?</div><p class="px-sub">참아서 아낀 돈을 좋아하는 먹거리로 바꿔서 보여 줄게요. 최대 5개, 평소에 내는 가격으로 적어 주세요</p>' +
      '<div class="px-fl">눌러서 고르기</div><div class="px-rch" id="fvSug" style="margin-top:0;margin-bottom:12px">' + fvSug() + "</div>" +
      '<div class="px-fl">내 먹거리와 가격</div><div id="fvRows">' + fvRows() + "</div>" +
      '<button class="px-primary" data-px="fvsave">저장하기</button>' + (ask ? '<button class="px-ghost" data-px="fvskip">나중에 할게요</button>' : "") + (ask ? "" : closeBtn()));
  }
  RXK.favs = function () { fvSheet(false); };
  RXK.fvsug = function (v) {
    fvRead(); var q = FV_SUG[+v], at = -1;
    FVD.forEach(function (x, i) { if (x.n === q[1]) at = i; });
    if (at >= 0) { FVD[at] = { e: "", n: "", p: 0, u: "" }; }
    else { var e = -1; FVD.forEach(function (x, i) { if (e < 0 && !x.n) e = i; }); if (e < 0) { toast("🍽️ 5개까지만 고를 수 있어요. 하나를 지우고 골라 주세요"); return; } FVD[e] = { e: q[0], n: q[1], p: q[2], u: q[3] }; }
    fvPaint();
  };
  RXK.fvsave = function () {
    fvRead(); var L = FVD.filter(function (x) { return x.n; });
    if (L.some(function (x) { return !(x.p > 0); })) { toast("🍽️ 가격이 빠진 먹거리가 있어요"); return; }
    if (L.some(function (x) { return x.p > 1000000; })) { toast("🍽️ 가격을 다시 확인해 주세요"); return; }
    lsSet("pp-favs", L.map(function (x) { return { e: x.e || "🍽️", n: x.n.slice(0, 12), p: x.p, u: x.u || "번" }; })); LS.set("pp-favs-ask", "");
    closeSheet(); renderApp(); toast(L.length ? "🍽️ 이제 아낀 돈을 " + L[0].n + (L.length > 1 ? " 외 " + (L.length - 1) + "개" : "") + "로 계산해 줄게요" : "🍽️ 기본 먹거리로 계산할게요");
  };
  RXK.fvskip = function () { LS.set("pp-favs-ask", ""); closeSheet(); toast("🍽️ 위시 탭이나 설정에서 언제든 적을 수 있어요"); };
  RXS.push(function () { var F = fvLoad(); return '<button class="rowbtn" data-px="favs">🍽️ 좋아하는 먹거리 (아낀 돈 계산용)' + (F && F.length ? " " + F.length + "개" : "") + "</button>"; });
  // 처음엔 안내(꼬집이 가이드)와 겹치지 않게, 기록이 3건쯤 쌓인 뒤에 물어봐요
  function fvAskTry(n) { if (LS.get("pp-favs-ask") !== "1" || fvLoad() || BOOT.demo) return; var bc = document.body.classList; if (bc.contains("guide-on") || bc.contains("sheet-open") || bc.contains("cd-open") || bc.contains("town-open") || !ENTRIES || ENTRIES.length < 3) { if ((n || 0) < 60) setTimeout(function () { fvAskTry((n || 0) + 1); }, 5000); return; } fvSheet(true); }
  setTimeout(fvAskTry, 1400);
  try { var fvcss = document.createElement("style"); fvcss.textContent = ".px-fv{display:flex;gap:6px;align-items:center;margin-bottom:6px}.px-fv .px-in{margin:0}.px-fve{flex:0 0 26px;text-align:center;font-size:20px}.px-fvn{flex:1;min-width:0}.px-fvp{flex:0 0 112px;position:relative}.px-fvp .px-in{padding-right:26px;text-align:right;font-variant-numeric:tabular-nums}.px-fvp i{position:absolute;right:10px;top:50%;transform:translateY(-50%);font-style:normal;font-size:13px;color:var(--text2)}"; document.head.appendChild(fvcss); } catch (e) {}
  // ── ✍️ 키들린의 법칙: 지출 이유 태그 (기록하자마자 "왜 썼어요?" 한 번 누르기)
  var WHY = [["hungry", "😋", "배고파서"], ["bored", "🥱", "심심해서"], ["stress", "😤", "스트레스"], ["need", "✅", "필요해서"], ["people", "🎁", "선물, 모임"], ["sale", "🏷️", "세일이라"]];
  var WHY_CAT = "";
  var WHY_FOOD = /식사|배달|카페|간식|편의점|술|야식|디저트/;
  function whyLoad() { return ls("pp-why", {}) || {}; }
  function whyOf(e) { return whyLoad()[e.key + "|" + e.raw] || ""; }
  var WHY_T = null, WHY_K = null;
  function whyHide() { clearTimeout(WHY_T); var b = document.getElementById("pxWhy"); if (b) { b.classList.add("out"); setTimeout(function () { if (b.parentNode) b.parentNode.removeChild(b); }, 220); } }
  function whyAsk(k, line, amt) {
    if (BOOT.demo || !line || LS.get("pp-why-off") === "1" || (amt > 0 && amt < 3000)) return;
    WHY_K = k + "|" + String(line).trim(); whyHide();
    var b = document.createElement("div"); b.id = "pxWhy"; b.className = "px-why";
    b.innerHTML = '<div class="px-whyh"><b>왜 썼어요?</b><small>' + won(amt) + ', 월말에 이유별로 모아 줘요</small><button data-px="whyx" aria-label="닫기">✕</button></div><div class="px-whyc">' +
      WHY.filter(function (w) { var f = WHY_FOOD.test(WHY_CAT); return f ? w[0] !== "sale" : w[0] !== "hungry"; }).map(function (w) { return '<button data-px="whyset" data-v="' + w[0] + '">' + w[1] + "<span>" + w[2] + "</span></button>"; }).join("") + "</div>";
    clearTimeout(whyAsk.t); whyAsk.t = setTimeout(function () { var o = document.getElementById("pxWhy"); if (o && o.parentNode) o.parentNode.removeChild(o); document.body.appendChild(b); }, 350);
    clearTimeout(WHY_T); WHY_T = setTimeout(whyHide, 12000);
  }
  RXK.whyset = function (v) {
    if (!WHY_K) return; var W = whyLoad(); W[WHY_K] = v;
    var ks = Object.keys(W); if (ks.length > 3000) ks.sort().slice(0, ks.length - 3000).forEach(function (k) { delete W[k]; });
    lsSet("pp-why", W); var w = WHY.filter(function (x) { return x[0] === v; })[0]; whyHide(); WHY_K = null;
    toast(w[1] + " " + w[2] + ", 기억해 둘게요");
    if (st.tab === "analysis") renderApp();
  };
  RXK.whyx = function () { whyHide(); WHY_K = null; };
  try { var bA0 = window.bookAdd; if (typeof bA0 === "function") window.bookAdd = function (k, cat, item, amt, card, tag) { var ln = bA0.apply(this, arguments); try { if (amt > 0 && !CUT_NEED_FIX.test(cat || "") && !/(의료|병원|약국|건강|부모님|가족|경조사|선물|교통|고정비|구독)/.test(cat || "")) WHY_CAT = cat || "", whyAsk(k, ln, amt); } catch (e) {} return ln; }; } catch (e) {}
  var CUT_NEED_FIX = /주거|월세|관리비|공과금|통신|보험|적금|저축|이체|대출/;
  RXA.push(function (s) {
    if (!s || !s.entries) return ""; var W = whyLoad(), by = {}, tot = 0, n = 0;
    s.entries.forEach(function (e) { var r = W[e.key + "|" + e.raw], v = xVar(e); if (!r || !(v > 0)) return; by[r] = (by[r] || 0) + v; tot += v; n++; });
    if (!n) return ""; /* v543 */ if (!n) return pxFold("anwhy", "🤔 왜 썼을까", "아직 없어요", '<div class="card px-x"><div class="title">🤔 왜 썼을까</div><div class="px-xsub">기록할 때 뜨는 "왜 썼어요?"를 누르면 이유별로 모아 보여 줘요. 문제를 정확히 적으면 반은 해결된 거래요 (키들린의 법칙)</div></div>');
    var emo = (by.bored || 0) + (by.stress || 0), mx = Math.max.apply(null, WHY.map(function (w) { return by[w[0]] || 0; }));
    return '<div class="card px-x"><div class="title">🤔 왜 썼을까 <small>이유를 고른 ' + n + "건</small></div>" +
      (emo ? '<div class="px-xbig">' + won(emo) + '</div><div class="px-xsub">심심하거나 스트레스 받아서 쓴 돈이에요. 고른 지출의 ' + Math.round(emo / tot * 100) + "%</div>" : '<div class="px-xsub">심심해서, 스트레스로 쓴 돈은 아직 없어요 👍</div>') +
      '<div class="px-whyl">' + WHY.filter(function (w) { return by[w[0]]; }).sort(function (a, b) { return by[b[0]] - by[a[0]]; }).map(function (w) {
        return '<div class="px-whyr"><span>' + w[1] + " " + w[2] + '</span><i><b style="width:' + Math.max(4, Math.round(by[w[0]] / mx * 100)) + '%"></b></i><em>' + wonS(by[w[0]]) + "원</em></div>";
      }).join("") + "</div></div>";
  });
  RXS.push(function () { return '<button class="rowbtn" data-px="whyoff">🤔 기록할 때 "왜 썼어요?" 묻기 ' + (LS.get("pp-why-off") === "1" ? "(꺼짐)" : "(켜짐)") + "</button>"; });
  RXK.whyoff = function (v, b) { var off = LS.get("pp-why-off") !== "1"; LS.set("pp-why-off", off ? "1" : ""); if (b) b.textContent = '🤔 기록할 때 "왜 썼어요?" 묻기 ' + (off ? "(꺼짐)" : "(켜짐)"); toast(off ? "이제 이유를 묻지 않을게요" : "기록할 때 이유를 물어볼게요"); };

  // ── 🫴 길버트의 법칙: 예산을 넘을 것 같으면 꾸짖는 대신 해결책 카드 3장 중 하나 고르기
  function fixLoad() { var F = ls("pp-fix", null); return F && F.ym === TODAY.slice(0, 7) ? F : null; }
  function fixCalc(s) {
    var v = Math.max(0, s.variable), pace = v / s.elapsed, proj = Math.round(typeof projVar === "function" ? projVar(v, s) : v + pace * (s.days - s.elapsed)), left = s.avail - v, R = Math.max(1, s.remainDays || 1);
    var from = addDays(TODAY, -14), C = {}; nowE().forEach(function (e) { if (e.key >= from && e.key <= TODAY && xVar(e) > 0 && !CUT_NEED.test(e.cat || "")) C[e.cat] = (C[e.cat] || 0) + xVar(e); });
    var top = Object.keys(C).sort(function (a, b) { return C[b] - C[a]; })[0];
    return { v: v, pace: pace, proj: proj, over: proj - s.avail, left: left, R: R, per: Math.max(0, Math.floor(left / R / 100) * 100), cut: top, cutW: top ? Math.round(C[top] / 2) : 0 };
  }
  function fixSpent(from, to, cat) { return nowE().filter(function (e) { return e.key >= from && e.key <= to && (!cat || e.cat === cat); }).reduce(function (a, e) { return a + xVar(e); }, 0); }
  RXH.fix = function (s) {
    if (!s || !s.isCurrent || !s.budget || s.elapsed < 3 || BOOT.demo) return "";
    var X = fixCalc(s), F = fixLoad();
    if (F && F.at && addDays(F.at, 6) < TODAY) F = null;
    if (!F && (X.over <= 0 || s.left <= 0)) return "";
    if (F) {
      var body = "", end = addDays(F.at, 6), ep = keyParts(end);
      if (F.pick === "day") { var tS = fixSpent(TODAY, TODAY), ok = tS <= F.per; body = '<div class="px-xbig' + (ok ? "" : " bad") + '">오늘 ' + won(tS) + '<small style="font-size:.55em;font-weight:600;color:var(--text3)"> 하루 한도 ' + won(F.per) + '</small></div><div class="px-xsub">' + (ok ? "한도 안이에요. 남은 " + won(F.per - tS) + "까지 써도 돼요" : "오늘은 넘었어요. 내일 다시 한도부터 시작해요") + "</div>"; }
      if (F.pick === "cut") { var cS = Math.max(0, fixSpent(F.at, TODAY, F.cat) - (F.base || 0)); body = '<div class="px-xbig' + (cS ? " bad" : "") + '">' + esc(F.cat) + " 쉬는 중 " + (dayDiffX(F.at, TODAY) + 1) + '일째</div><div class="px-xsub">' + (cS ? "그새 " + won(cS) + " 썼어요. 괜찮아요, " + ep.m + "월 " + ep.d + "일" + "까지 다시 쉬어 봐요" : "아직 0원이에요 👍 " + ep.m + "월 " + ep.d + "일" + "까지 버티면 약 " + won(F.save) + " 아껴요") + "</div>"; }
      if (F.pick === "zero") { var Z = ls("pp-zplan", {}) || {}, zk = Object.keys(Z).filter(function (k) { return k >= F.at && k <= end; }).sort()[0], zp = zk ? keyParts(zk) : null;
        body = zk ? '<div class="px-xbig">' + zp.m + "/" + zp.d + " " + DOW[dow(zk)] + '요일은 무지출</div><div class="px-xsub">' + (zk < TODAY ? (fixSpent(zk, zk) ? "아쉽게 깨졌어요. 이번 주에 하루 더 잡아 볼까요?" : "약속 지켰어요! 🎉 약 " + won(F.save) + " 아꼈어요") : "그날은 꼬집이가 지켜볼게요 👀") + "</div>" : '<div class="px-xsub">무지출 날을 아직 못 골랐어요. 🌱 무지출 데이 예약에서 하루 골라요</div>'; }
      return '<div class="card px-x"><div class="title">🫴 내가 고른 해결책 <small>' + ep.m + "월 " + ep.d + "일" + "까지</small></div>" + body + '<button class="px-more" data-px="fixre" style="margin-top:10px">다른 해결책으로 바꾸기</button></div>';
    }
    var cards = [["day", "📏", "하루 한도 지키기", X.left > 0 ? "남은 " + X.R + "일, 하루 " + wonS(X.per) + "원까지" : "남은 " + X.R + "일은 꼭 필요한 것만"]];
    if (X.cut && X.cutW >= 5000) cards.push(["cut", "✂️", X.cut + " 일주일 쉬기", "약 " + wonS(X.cutW) + "원 아껴요"]);
    cards.push(["zero", "🌱", "이번 주 무지출 하루", "하루 쉬면 약 " + wonS(Math.round(X.pace / 100) * 100) + "원"]);
    return '<div class="card px-x"><div class="title">🫴 이렇게 하면 돼요 <small>하나만 골라요</small></div><div class="px-xsub">이 속도면 월말에 생활비가 <b>' + wonS(X.over) + "원</b> 넘어요. 꾸중 대신 해결책을 골라요. 결과는 내 손에 있어요</div>" +
      '<div class="px-fixc">' + cards.map(function (c) { return '<button data-px="fixpick" data-v="' + c[0] + '"><i>' + c[1] + "</i><b>" + esc(c[2]) + "</b><small>" + c[3] + "</small></button>"; }).join("") + "</div></div>";
  };
  function dayDiffX(a, b) { var n = 0, k = a; while (k < b && n < 400) { k = addDays(k, 1); n++; } return n; }
  rxAddSec("fix", "🫴 해결책 카드", "forecast", true);
  RXU.fix = function (parts) { return !!parts.fix && !fixLoad(); };
  RXK.fixpick = function (v) {
    var s = stats(), X = fixCalc(s), F = { ym: TODAY.slice(0, 7), at: TODAY, pick: v };
    if (v === "day") { F.per = X.per; toast("📏 오늘부터 하루 " + won(X.per) + "까지! 꼬집이가 같이 셀게요"); }
    if (v === "cut") { F.cat = X.cut; F.save = X.cutW; F.base = fixSpent(TODAY, TODAY, X.cut); toast("✂️ " + X.cut + " 일주일 쉬기 시작! 💪"); }
    if (v === "zero") {
      F.save = Math.round(X.pace / 100) * 100; var Z = ls("pp-zplan", {}) || {}, k = addDays(TODAY, 1), i;
      for (i = 1; i <= 6; i++) { var kk = addDays(TODAY, i); if (Z[kk]) { k = null; break; } }
      if (k) { Z[k] = 1; lsSet("pp-zplan", Z); var p = keyParts(k); toast("🌱 내일(" + p.m + "월 " + p.d + "일" + ")을 무지출 날로 잡았어요. 바꾸려면 무지출 데이 예약에서 골라요"); } else toast("🌱 이번 주 무지출 약속이 이미 있어요. 그날 지켜 봐요");
    }
    lsSet("pp-fix", F); renderApp();
  };
  RXU.cool = function (parts) { return !!parts.cool; };
  RXK.fixre = function () { LS.set("pp-fix", "null"); renderApp(); };
  try { var whycss = document.createElement("style"); whycss.textContent = ".px-why{position:fixed;left:12px;right:12px;top:calc(env(safe-area-inset-top, 0px) + 10px);z-index:9000;max-width:496px;margin:0 auto;background:var(--card);color:var(--text);border-radius:18px;padding:12px 12px 10px;box-shadow:0 10px 30px rgba(0,0,0,.18);animation:pxwhyin .25s cubic-bezier(.2,.8,.2,1)}.px-why.out{opacity:0;transform:translateY(-10px);transition:.2s}@keyframes pxwhyin{from{opacity:0;transform:translateY(-12px)}}" +
    ".px-whyh{display:flex;align-items:baseline;gap:8px;padding:0 4px}.px-whyh b{font-size:15px}.px-whyh small{flex:1;min-width:0;font-size:12px;color:var(--text2)}.px-whyh button{border:0;background:none;color:var(--text3,#999);font-size:15px;padding:0 2px}" +
    ".px-whyc{display:flex;gap:6px;margin-top:10px}.px-whyc button{flex:1 1 0;min-width:0;border:0;border-radius:12px;background:var(--fill);color:var(--text);padding:8px 0 7px;font-size:20px;display:flex;flex-direction:column;align-items:center;gap:3px}.px-whyc button span{font-size:11px;font-weight:600;color:var(--text2);white-space:nowrap}.px-whyc button:active{transform:scale(.95)}" +
    ".px-ghx{border:0;background:none;padding:0;margin-left:4px;font-size:12.5px;font-weight:700;color:var(--accent-ink,#3182f6);text-decoration:underline}.px-whyl{margin-top:12px}.px-whyr{display:flex;align-items:center;gap:8px;padding:5px 0;font-size:14px}.px-whyr span{flex:0 0 96px}.px-whyr i{flex:1;height:8px;border-radius:4px;background:var(--fill);overflow:hidden}.px-whyr i b{display:block;height:100%;border-radius:4px;background:var(--accent)}.px-whyr em{flex:0 0 60px;text-align:right;font-style:normal;font-weight:700;font-variant-numeric:tabular-nums}" +
    ".px-fixc{display:flex;flex-direction:column;gap:8px;margin-top:12px}.px-fixc button{display:grid;grid-template-columns:34px 1fr;grid-template-rows:auto auto;align-items:center;text-align:left;border:0;border-radius:14px;background:var(--fill);color:var(--text);padding:11px 14px}.px-fixc i{grid-row:1/3;font-style:normal;font-size:22px}.px-fixc b{font-size:15px}.px-fixc small{font-size:12.5px;color:var(--text2)}.px-fixc button:active{transform:scale(.98)}"; document.head.appendChild(whycss); } catch (e) {}

  // ═══ 5루프 개선 ① (v436): 기록이 쉬워지는 15가지
  try { var l1css = document.createElement("style"); l1css.textContent =
    ".px-amtk{min-height:18px;margin:-6px 0 8px;font-size:13px;font-weight:600;color:var(--text2)}.px-amtk.warn{color:var(--bad,#f04452)}" +
    ".px-qx{display:flex;gap:6px;overflow-x:auto;margin:-2px 0 10px;padding-bottom:2px;scrollbar-width:none}.px-qx::-webkit-scrollbar{display:none}.px-qx button{flex:0 0 auto;border:0;border-radius:999px;background:var(--fill);color:var(--text);padding:7px 12px;font-size:13px;font-weight:600}.px-qx button:active{transform:scale(.95)}" +
    ".px-qx.it{margin:-4px 0 10px}.px-qx.it button{background:var(--accent-soft);color:var(--accent-ink)}" +
    ".px-zd{margin:2px 0 10px;padding:9px 12px;border-radius:12px;background:var(--good-soft,rgba(26,143,79,.1));color:var(--good-ink,#1a8f4f);font-size:13px;font-weight:600}.px-zd small{font-weight:500;opacity:.8;margin-left:4px}" +
    ".px-soft{display:inline-block;margin-top:4px;font-size:12.5px;color:var(--text2);font-weight:500}" +
    ".px-jump{display:flex;gap:6px;overflow-x:auto;margin:0 0 12px;padding:2px 0;scrollbar-width:none}.px-jump::-webkit-scrollbar{display:none}.px-jump button{flex:0 0 auto;border:0;border-radius:999px;background:var(--card);color:var(--text);padding:8px 13px;font-size:13px;font-weight:700;box-shadow:0 1px 3px rgba(0,0,0,.06)}" +
    ".px-dgrid{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin:14px 0}.px-dgrid button{border:0;border-radius:14px;background:var(--fill);color:var(--text);padding:12px 0;font-size:14px;font-weight:700;display:flex;flex-direction:column;align-items:center;gap:2px}.px-dgrid button small{font-size:11.5px;font-weight:500;color:var(--text2)}" +
    ".px-night{background:linear-gradient(135deg,#1f2a44,#2d3b63);color:#eef2ff}.px-night .px-h b,.px-night p{color:#eef2ff}.px-night p{margin:8px 0 0;font-size:14px;line-height:1.55}.px-night small{color:#b9c4e6}" +
    "body.px-notap .tapme{display:none}";
    document.head.appendChild(l1css); } catch (e) {}
  // ①② 금액 한글 읽기, 큰 금액이면 한 번 더 보라고
  function korWon(n) { if (!(n > 0)) return ""; var e = Math.floor(n / 1e8), m = Math.floor(n % 1e8 / 1e4), r = n % 1e4, p = []; if (e) p.push(e + "억"); if (m) p.push(num(m) + "만"); if (r) p.push(num(r)); return p.join(" ") + "원"; }
  function amtRead() {
    var A = document.getElementById("pxAmt"), K = document.getElementById("pxAmtK"); if (!A || !K) return;
    var v = parseWon(A.value), big = v >= 1000000;
    K.textContent = v >= 10000 ? korWon(v) + (big ? ", 큰 금액이에요. 0이 맞는지 한 번만 봐요" : "") : "";
    K.classList.toggle("warn", big);
  }
  document.addEventListener("input", function (ev) { if (ev.target && ev.target.id === "pxAmt") amtRead(); });
  // ③④ 카테고리별로 자주 쓴 금액, 자주 쓴 내용
  function qxFreq(cat) {
    var from = addDays(TODAY, -90), A = {}, I = {};
    nowE().forEach(function (e) { if (e.key < from || e.cat !== cat || !(xVar(e) > 0)) return; var a = Math.round(e.amount); A[a] = (A[a] || 0) + 1; var it = String(e.item || "").trim(); if (it && it !== cat && it.length <= 14) I[it] = (I[it] || 0) + 1; });
    var top = function (o) { return Object.keys(o).filter(function (k) { return o[k] >= 2; }).sort(function (a, b) { return o[b] - o[a]; }).slice(0, 4); };
    return { a: top(A).map(Number).sort(function (x, y) { return x - y; }), i: top(I) };
  }
  function qxHTML(cat) {
    return "";   // ✂️ v519: 사용자 요청으로 추천 금액, 추천 내용 칩을 없앴어요
    var F = qxFreq(cat);
    return '<div class="px-qx" id="pxQa">' + F.a.map(function (a) { return '<button data-px="qxa" data-v="' + a + '">' + num(a) + "원</button>"; }).join("") + "</div>" +
      '<div class="px-qx it" id="pxQi">' + F.i.map(function (i) { return '<button data-px="qxi" data-v="' + esc(i) + '">' + esc(i) + "</button>"; }).join("") + "</div>";
  }
  function qxPaint() {
    var w = document.getElementById("pxQx"); if (!w) return; w.innerHTML = qxHTML(PXQ.cat);
    var I = document.getElementById("pxItem"); if (I) I.placeholder = "내용 (선택), 예: " + ({ "카페": "아메리카노", "식사": "점심", "편의점": "생수", "교통": "버스" }[PXQ.cat] || "아메리카노");
  }
  RXK.qxa = function (v, b) { var A = document.getElementById("pxAmt"); if (!A) return; A.value = num(+v); if (typeof QDRAFT !== "undefined") QDRAFT.a = A.value; amtRead(); document.querySelectorAll('[data-px="qxa"]').forEach(function (x) { x.classList.toggle("on", x === b); }); };
  RXK.qxi = function (v) { var I = document.getElementById("pxItem"); if (I) I.value = v; };
  document.addEventListener("click", function (ev) { if (ev.target.closest && ev.target.closest('[data-px="qcat"]')) setTimeout(qxPaint, 0); });
  // ⑤ 그저께나 며칠 전 기록도 바로 (몰아서 적는 주말용)
  var _qh = quickHTML;
  quickHTML = function () {
    var h = _qh(); if (!h) return h;
    var dk = PXQ.dk, lab = dk ? (+dk.slice(5, 7)) + "/" + (+dk.slice(8)) : "📅";
    h = h.replace('data-v="1">어제</button></span>', 'data-v="1">어제</button><button class="' + (dk ? "on" : "") + '" data-px="qdate" aria-label="다른 날 고르기">' + lab + "</button></span>");
    if (dk) h = h.replace(/(data-px="qday" data-v="[01]")/g, "$1").replace('class="on" data-px="qday"', 'class="" data-px="qday"');
    h = h.replace('<div class="px-cgw">', '<div class="px-amtk" id="pxAmtK" aria-live="polite"></div><div class="px-cgw">');
    /* v519: 추천 칩 자리(pxQx)는 더 안 넣어요 */
    setTimeout(qxPaint, 0);
    return h;
  };
  RXK.qdate = function () {
    var b = "", i, k;
    for (i = 2; i <= 7; i++) { k = addDays(TODAY, -i); b += '<button data-px="qdpick" data-v="' + k + '">' + (i === 2 ? "그저께" : i + "일 전") + "<small>" + (+k.slice(5, 7)) + "/" + (+k.slice(8)) + " " + DOW[dow(k)] + "</small></button>"; }
    sheet('<div class="title" style="font-size:20px">📅 언제 쓴 돈이에요?</div><p class="px-sub">몰아서 적어도 괜찮아요. 날짜만 맞으면 하루 몫 계산도 맞아요</p><div class="px-dgrid">' + b + '</div><div class="px-fl">더 예전이면 달력에서</div><input type="date" id="qdIn" class="px-in" max="' + TODAY + '" min="' + addDays(TODAY, -365) + '"><button class="px-primary" data-px="qdok">이 날로 적기</button>' + closeBtn());
  };
  function qdSet(k) { if (!k || k > TODAY) { toast("오늘이나 지난 날을 골라 주세요"); return; } PXQ.dk = k === TODAY ? 0 : k; PXQ.day = k === addDays(TODAY, -1) ? 1 : 0; if (PXQ.day) PXQ.dk = 0; closeSheet(); keepQuick(); toast("📅 " + dateLabel(k) + "로 적을게요"); }
  RXK.qdpick = function (v) { qdSet(v); };
  RXK.qdok = function () { qdSet(((document.getElementById("qdIn") || {}).value || "").trim()); };
  // ⑥ 두 번 눌림 막기: 90초 안에 같은 금액, 같은 카테고리면 한 번 물어봐요
  var QX_LAST = null;
  window.ppxDupTap = function (amt, cat, item) {
    var now = Date.now(), L = QX_LAST; QX_LAST = { amt: amt, cat: cat, t: now };
    if (L && L.amt === amt && L.cat === cat && now - L.t < 90000) { QX_LAST = null; toastAction("🤔 방금 " + cat + " " + won(amt) + "을 적었어요. 한 번 더 적을까요?", "또 적기", function () { quickAdd(true); }, 5000); return true; }
    return false;
  };
  // ⑦ 기록하자마자 오늘 남은 돈
  window.ppxLeftTxt = function (k) {
    var s = window.PP_LAST_S; if (k !== TODAY || !s || !s.budget || !s.isCurrent || privOn()) return "";
    if (s.todayLeft >= 0) return ", 오늘 " + won(s.todayLeft) + " 남았어요";
    if (LS.get("pp-overtxt") === TODAY) return ""; LS.set("pp-overtxt", TODAY); return ", 오늘 몫보다 " + won(-s.todayLeft) + " 더 썼어요";
  };
  // ⑧ 금액 칸을 누르면 키보드에 가리지 않게 카드를 위로
  document.addEventListener("focusin", function (ev) { if (!ev.target || ev.target.id !== "pxAmt") return; setTimeout(function () { var c = ev.target.closest(".px-quick"); if (!c) return; var r = c.getBoundingClientRect(); if (r.top > 140 || r.top < 0) window.scrollTo({ top: window.scrollY + r.top - 70, behavior: "smooth" }); }, 280); });
  // ⑨ 분석 탭 바로가기
  var JUMPS = [["📊 요약", "이번 달 분석"], ["🍩 카테고리", "카테고리"], ["📈 흐름", "누적 지출"], ["📆 요일", "요일별 평균"], ["🧮 예산 추천", "예산 추천"], ["🗓️ 기간별", "기간별 지출"]];
  function anJumpBar() {
    var app = document.getElementById("app"); if (!app || st.tab !== "analysis" || document.getElementById("pxJump")) return;
    var hd = app.querySelector(".pg > *"); if (!hd) return;
    var bar = document.createElement("div"); bar.className = "px-jump"; bar.id = "pxJump";
    bar.innerHTML = JUMPS.map(function (j) { return '<button data-px="anjump" data-v="' + j[1] + '">' + j[0] + "</button>"; }).join("");
    hd.parentNode.insertBefore(bar, hd.nextSibling);
  }
  RXK.anjump = function (v) {
    var app = document.getElementById("app"), best = null, w = document.createTreeWalker(app, NodeFilter.SHOW_TEXT), n;
    while ((n = w.nextNode())) { if (n.nodeValue.indexOf(v) >= 0 && n.nodeValue.length < 40 && !n.parentElement.closest("#pxJump")) { best = n.parentElement; break; } }
    if (!best) { toast("이번 달엔 아직 볼 내용이 없어요"); return; }
    var d = best.closest("details"); if (d) d.open = true;
    window.scrollTo({ top: window.scrollY + best.getBoundingClientRect().top - 80, behavior: "smooth" });
  };
  // ⑩ 밤 마감 카드: 하루를 숫자로 닫아요
  rxAddSec("night", "🌙 오늘 마감", "budget", true);
  RXH.night = function (s) {
    var h = new Date().getHours(); if (!s || !s.isCurrent || (h < 21 && h >= 4)) return "";
    var L = nowE().filter(function (e) { return e.key === TODAY && xVar(e) > 0; }), t = L.reduce(function (a, e) { return a + xVar(e); }, 0);
    var tmr = s.budget && s.remainDays > 1 ? Math.floor(Math.max(0, s.left) / (s.remainDays - 1) / 100) * 100 : 0;
    return '<div class="card px-night"><div class="px-h"><b>🌙 오늘 마감</b><small>' + (L.length ? L.length + "건" : "기록 없음") + "</small></div><p>" +
      (t ? "오늘은 <b>" + won(t) + "</b> 썼어요." : "오늘은 <b>무지출</b>이에요. 이대로 자면 하루 추가!") + (tmr ? "<br>내일 쓸 수 있는 돈은 하루 <b>" + won(tmr) + "</b>쯤이에요." : "") +
      "<br><small>빠진 기록이 없는지 한 번만 떠올려 보고 푹 자요 😴</small></p></div>";
  };
  RXU.night = function () { var h = new Date().getHours(); return h >= 21 || h < 4; };
  // ⑪ "나를 눌러줘"는 세 번 눌러 보면 그만 보여요
  function tapHide() { document.body.classList.toggle("px-notap", (+LS.get("pp-tapme") || 0) >= 3); }
  document.addEventListener("click", function (ev) { if (ev.target.closest && ev.target.closest(".big.cheerable")) { LS.set("pp-tapme", String((+LS.get("pp-tapme") || 0) + 1)); setTimeout(tapHide, 1500); } });
  tapHide();
  // 그린 뒤에 붙이는 것들
  try { new MutationObserver(function () { try { anJumpBar(); amtRead(); } catch (e) {} }).observe(document.getElementById("app"), { childList: true }); } catch (e) {}

  // ═══ 5루프 개선 ② (v437): 손에 붙는 화면, 돈 진단, 사회초년생 도움말
  try { var l2css = document.createElement("style"); l2css.textContent =
    ".px-chip,.rowbtn,.px-ghost,.px-primary,.px-mini,.chip,.px-retrobtn,.px-more,.px-qx button,.px-dgrid button,.px-jump button{transition:transform .14s cubic-bezier(.3,.7,.4,1)}" +
    ".px-chip:active,.rowbtn:active,.px-ghost:active,.px-primary:active,.px-mini:active,.chip:active,.px-retrobtn:active,.px-more:active,.px-dgrid button:active,.px-jump button:active{transform:scale(.965)}" +
    "@media (prefers-reduced-motion: reduce){*,*::before,*::after{animation-duration:.01ms!important;animation-iteration-count:1!important;transition-duration:.01ms!important;scroll-behavior:auto!important}}" +
    ".hist .dhd{position:sticky;top:calc(56px + env(safe-area-inset-top, 0px));z-index:2;background:var(--card);margin:0 -8px;padding-left:8px;padding-right:8px}" +
    "html[data-skin=glass] .hist .dhd{background:#f6f7f9;border-radius:10px}@media (prefers-color-scheme: dark){html[data-skin=glass] .hist .dhd{background:#1b1e26}}" +
    "mark.px-mk{background:rgba(255,196,0,.35);color:inherit;border-radius:3px;padding:0 1px}" +
    "#pxJump{position:sticky;top:calc(58px + env(safe-area-inset-top, 0px));z-index:5;margin-left:-4px;margin-right:-4px;padding:4px}" +
    ".px-gd{margin:12px 0;border-radius:14px;background:var(--fill);padding:12px 14px}.px-gd b{display:block;font-size:14.5px;margin-bottom:6px}.px-gd table{width:100%;border-collapse:collapse;font-size:13.5px}.px-gd td{padding:5px 0;border-top:1px solid var(--line)}.px-gd td:last-child{text-align:right;font-weight:700}.px-gd tr:first-child td{border-top:0}.px-gd p{margin:6px 0 0;font-size:12.5px;color:var(--text2);line-height:1.5}" +
    ".px-bar2{display:flex;height:12px;border-radius:6px;overflow:hidden;margin:10px 0 6px;background:var(--fill)}.px-bar2 i{display:block;height:100%}" +
    ".px-wex{display:flex;flex-wrap:wrap;gap:6px;margin-top:12px;justify-content:center}.px-wex button{border:0;border-radius:999px;background:var(--fill);color:var(--text);padding:8px 12px;font-size:13px;font-weight:600}" +
    ".px-ssr{display:flex;align-items:center;gap:8px;margin:10px 0 8px;padding:0 12px;border-radius:12px;background:var(--fill)}.px-ssr input{flex:1;min-width:0;border:0;background:none;padding:11px 0;font-size:15px;color:var(--text);outline:none}";
    document.head.appendChild(l2css); } catch (e) {}
  // ④ 내역 검색어를 형광펜으로
  function histMark() {
    if (st.tab !== "history" || !st.q || !st.q.trim()) return; var q = st.q.trim().toLowerCase();
    document.querySelectorAll("#app .hist .n, #app .hist .mt").forEach(function (el) {
      if (el.querySelector("mark")) return; var t = el.textContent, i = t.toLowerCase().indexOf(q); if (i < 0 || el.children.length) return;
      el.innerHTML = esc(t.slice(0, i)) + '<mark class="px-mk">' + esc(t.slice(i, i + q.length)) + "</mark>" + esc(t.slice(i + q.length));
    });
  }
  // ⑤ 고정비가 차지하는 몫
  RXA.push(function (s) {
    return ""; /* v543: 맨 위 요약, 50/30/20 진단과 겹쳐서 뺌 */
    var fx = s.fixed.reduce(function (a, f) { return a + (f.transfer || f.sav ? 0 : f.amount); }, 0), base = s.budget || (fx + s.variable); if (!(fx > 0) || !(base > 0)) return "";
    var p = Math.round(fx / base * 100), lv = p >= 60 ? ["🚨", "고정비가 너무 무거워요", "고정비는 한 번 줄이면 매달 저절로 아껴져요. 통신비 요금제, 안 보는 구독부터 봐요"] : p >= 40 ? ["⚠️", "고정비가 조금 무거워요", "생활비가 빠듯해지기 쉬워요. 구독 하나만 정리해도 숨통이 트여요"] : ["👍", "고정비가 가벼워요", "생활비에 여유가 생기는 구조예요. 이대로 지켜요"];
    return '<div class="card px-x"><div class="title">' + lv[0] + " 고정비 몫 <small>" + (s.budget ? "예산 기준" : "이번 달 쓴 돈 기준") + '</small></div><div class="px-xbig' + (p >= 60 ? " bad" : "") + '">' + p + "%, " + lv[1] + '</div><div class="px-bar2"><i style="width:' + Math.min(100, p) + '%;background:var(--bad,#f04452);opacity:.75"></i><i style="flex:1;background:var(--accent,#3182f6);opacity:.35"></i></div><div class="px-xsub">고정비 ' + won(fx) + ", 기준 " + won(base) + ". " + lv[2] + "</div>" + (p >= 40 ? '<div class="px-xbtns"><button data-px="fxgo">📌 고정비 다시 보기</button></div>' : "") + "</div>";
  });
  // ⑥ 체크카드, 신용카드 비중 (연말정산 공제율 차이)
  RXA.push(function (s) {
    return ""; /* v543: 결제수단 한눈에와 겹쳐서 뺌 */ var ck = 0, cr = 0;
    s.entries.forEach(function (e) { var v = xVar(e); if (!(v > 0)) return; var t = cardOf(e.card, CARDS).type; if (t === "신용") cr += v; else if (t === "체크") ck += v; });
    var tot = ck + cr; if (tot < 50000 || !cr) return ""; var p = Math.round(cr / tot * 100);
    return '<div class="card px-x"><div class="title">💳 신용카드 비중 <small>생활비 기준</small></div><div class="px-xbig">신용 ' + p + "%, 체크 " + (100 - p) + '%</div><div class="px-bar2"><i style="width:' + p + '%;background:#f59e0b"></i><i style="flex:1;background:#22c55e"></i></div><div class="px-xsub">' +
      (p >= 50 ? "신용카드는 다음 달에 갚는 돈이라 지금 쓴 느낌이 덜해요. 연말정산 공제율도 체크카드(30%)가 신용카드(15%)의 두 배예요. 일상 결제는 체크로 바꿔 보는 건 어때요?" : "체크카드 위주로 잘 쓰고 있어요. 연말정산 공제율도 체크카드(30%)가 신용카드(15%)보다 높아요") + "</div></div>";
  });
  // ⑦ 축의금, 조의금 가이드
  function gdSheet() {
    sheet('<div class="title" style="font-size:20px">💐 축의금, 조의금 얼마가 좋을까</div><p class="px-sub">정답은 없지만 많이들 이렇게 해요. 내 형편이 먼저예요</p>' +
      '<div class="px-gd"><b>💒 축의금</b><table><tr><td>얼굴만 아는 회사 동료, 지인</td><td>5만원</td></tr><tr><td>같은 팀, 자주 보는 친구</td><td>5~10만원</td></tr><tr><td>친한 친구, 가까운 선후배</td><td>10만원 이상</td></tr><tr><td>못 가고 돈만 보낼 때</td><td>5만원</td></tr></table><p>식장에 가서 밥을 먹으면 조금 더 내는 편이에요. 홀수(3, 5, 7만원)로 맞추는 게 오래된 관습이에요</p></div>' +
      '<div class="px-gd"><b>🖤 조의금</b><table><tr><td>회사 동료, 지인</td><td>5만원</td></tr><tr><td>가까운 사이</td><td>10만원</td></tr></table><p>조의금도 홀수로 맞추는 게 관습이에요. 새 지폐보다 쓰던 지폐를 넣는 게 예의예요</p></div>' +
      '<div class="px-gd"><b>🐷 미리 모아 두기</b><p>사회초년생은 결혼식이 몰리는 봄, 가을에 경조사비가 한꺼번에 나가요. 1년에 한 번 나가는 돈에 "경조사비"를 적어 두면 매달 조금씩 나눠 준비할 수 있어요</p></div>' +
      '<button class="px-primary" data-px="annual">🧺 1년에 한 번 나가는 돈에 적기</button>' + closeBtn());
  }
  RXK.gift = gdSheet; RXK.gguide = gdSheet;
  RXS.push(function () { return '<button class="rowbtn" data-px="gguide">💐 축의금, 조의금 얼마가 좋을까</button>'; });
  // ⑧ 통장 쪼개기 가이드
  function splitAcc() {
    var LS0 = window.PP_LAST_S || {}, b = LS0.budget ? Math.max(0, LS0.avail != null ? LS0.avail : LS0.budget) : 0;   /* v592: 고정비는 월급 통장에서 나가니 생활비 통장엔 생활비 몫만 */
    sheet('<div class="title" style="font-size:20px">🏦 통장 쪼개기</div><p class="px-sub">월급이 한 통장에 섞여 있으면 얼마 썼는지 감이 안 와요. 역할별로 나누면 돈이 저절로 보여요</p>' +
      '<div class="px-gd"><table><tr><td>① 월급 통장<br><small>월급이 들어오고 고정비가 나가요</small></td><td>들어오는 곳</td></tr><tr><td>② 생활비 통장<br><small>체크카드를 연결해 한 달 쓸 돈만</small></td><td>' + (b ? won(b) : "예산만큼") + '</td></tr><tr><td>③ 비상금 통장<br><small>생활비 3개월치까지, 바로 꺼낼 수 있게</small></td><td>파킹통장</td></tr><tr><td>④ 저축, 투자 통장<br><small>월급날 자동이체로 먼저 떼어요</small></td><td>적금, 연금</td></tr></table>' +
      "<p>순서가 핵심이에요. 월급날 ④ 저축부터 자동이체, 그다음 ② 생활비를 옮기고, 남는 건 ③ 비상금으로. 생활비 통장 잔고가 곧 이번 달 남은 돈이 돼요</p></div>" + closeBtn());
  }
  RXK.acct = splitAcc;
  RXS.push(function () { return '<button class="rowbtn" data-px="acct">🏦 통장 쪼개기 가이드</button>'; });
  // ⑨⑩ 아침 첫 실행: 어제 무지출 축하, 혹시 빠진 기록이면 바로 적게
  setTimeout(function () {
    try {
      var h = new Date().getHours(), y = addDays(TODAY, -1); if (h < 5 || LS.get("pp-ymorn") === TODAY || BOOT.demo || !NOTE_RAW) return;
      var L = nowE(), act = L.some(function (e) { return e.key < y && e.key >= addDays(TODAY, -10); }); if (!act) return;
      if (L.some(function (e) { return e.key === y && xVar(e) > 0; })) return;
      LS.set("pp-ymorn", TODAY);
      toastAction("🌱 어제 무지출이었네요! 정말 대단해요. 혹시 빠진 기록이 있으면 바로 적어요", "어제 기록", function () { go("home"); setTimeout(function () { PXQ.day = 1; PXQ.dk = 0; keepQuick(); var A = document.getElementById("pxAmt"); if (A) A.focus(); }, 200); }, 6500);
    } catch (e) {}
  }, 2500);
  // ⑪ 스트레스로 쓴 돈에는 0원 대안
  RXA.push(function (s) {
    if (!s || !s.isCurrent) return ""; var W = whyLoad(), n = 0, a = 0;
    s.entries.forEach(function (e) { if (W[e.key + "|" + e.raw] === "stress") { n++; a += e.amount; } }); if (n < 2) return "";
    return '<div class="card px-x"><div class="title">😤 스트레스로 쓴 돈 <small>이번 달</small></div><div class="px-xbig">' + n + "번, " + won(a) + '</div><div class="px-xsub">힘든 날 나를 달래는 건 당연해요. 다음엔 0원 대안을 먼저 하나 해 보고, 그래도 사고 싶으면 그때 사요<br>🚶 10분 산책, 🚿 따뜻한 샤워, 📞 친구에게 전화, 🎧 좋아하는 노래 3곡, ✍️ 지금 기분 한 줄 적기</div></div>';
  });
  // ⑫ 월말 3일 전: 다음 달 예산 미리
  rxAddSec("nextbud", "📆 다음 달 예산 준비", "budget", true);
  RXH.nextbud = function (s) {
    if (!s || !s.isCurrent || s.remainDays > 3 || LS.get("pp-nextbud") === s.y + "-" + s.m) return ""; var nm = s.m === 12 ? 1 : s.m + 1;
    return '<div class="card px-x"><div class="title">📆 ' + nm + "월 예산, 미리 정해 둘까요?</div><div class=\"px-xsub\">새 달이 시작되기 전에 정해 두면 첫날부터 하루 몫이 보여요. 분석 탭의 예산 추천도 참고해요</div><div class=\"px-xbtns\">" + rxBtn("nbset", null, "예산 정하러 가기", "pri") + rxBtn("nbno", null, "이번엔 그대로") + "</div></div>";
  };
  RXK.nbset = function () { var b = document.querySelector('[data-act="settings"]'); if (b) b.click(); };
  RXK.nbno = function () { var s = window.PP_LAST_S; if (s) LS.set("pp-nextbud", s.y + "-" + s.m); renderApp(); toast("👌 지금 예산 그대로 이어 갈게요"); };
  // ⑬ 위시 냉장고가 비었을 때 예시
  var WEX = [["🎧", "무선 이어폰", 199000], ["👟", "러닝화", 129000], ["⌚", "스마트워치", 299000], ["🧥", "겨울 코트", 189000], ["🎮", "게임기", 398000]];
  RXW.unshift(function () {
    if ((window.WISH || []).length || (typeof WISH !== "undefined" && WISH.length)) return "";
    return '<div class="px-wex">' + WEX.map(function (w, i) { return '<button data-px="wex" data-v="' + i + '">' + w[0] + " " + w[1] + "</button>"; }).join("") + "</div>";
  });
  RXK.wex = function (v) { var w = WEX[+v]; var b = document.querySelector('[data-act="wishadd"]'); if (!w || !b) return; b.click(); setTimeout(function () { var n = document.getElementById("wname"), p = document.getElementById("wprice"); if (n) { n.value = w[1]; n.dispatchEvent(new Event("input", { bubbles: true })); } if (p) { p.value = num(w[2]); p.dispatchEvent(new Event("input", { bubbles: true })); p.focus(); } }, 350); };
  // ⑭ 설정 찾기
  function setSearch() {
    var sh = document.getElementById("sheet"), L = sh && sh.querySelector(".px-sgl"); if (!L || sh.querySelector("#pxSS")) return;
    var box = document.createElement("label"); box.className = "px-ssr"; box.innerHTML = '🔍<input id="pxSS" type="search" placeholder="설정 찾기 (예: 알림, 백업)" autocomplete="off">';
    var tt = sh.querySelector(".title, h2, .px-h"); if (tt && tt.parentNode) tt.parentNode.insertBefore(box, tt.nextSibling); else L.parentNode.insertBefore(box, L);
    box.querySelector("input").addEventListener("pp-old-input", function () {
      var q = this.value.trim(); clearTimeout(setSearch.t); setSearch.t = setTimeout(function () { if (!q) return; var f = null; L.querySelectorAll(".list > *").forEach(function (el) { if (!f && el.style.display !== "none" && el.offsetParent) f = el; }); if (f) sh.scrollTo({ top: sh.scrollTop + f.getBoundingClientRect().top - sh.getBoundingClientRect().top - 140, behavior: "smooth" }); else toast("‘" + q + "’ 설정을 못 찾았어요"); }, 700);
      L.querySelectorAll("details.px-sg").forEach(function (d) {
        var hit = 0; d.querySelectorAll(".list > *").forEach(function (el) { var ok = !q || (el.textContent || "").indexOf(q) >= 0; el.style.display = ok ? "" : "none"; if (ok && q) hit++; });
        d.style.display = q && !hit ? "none" : ""; if (q) d.open = hit > 0;
      });
    });
  }
  try { new MutationObserver(function () { setTimeout(setSearch, 60); }).observe(document.getElementById("sheet"), { childList: true }); } catch (e) {}
  try { new MutationObserver(function () { try { histMark(); } catch (e) {} }).observe(document.getElementById("app"), { childList: true }); } catch (e) {}
  // ⑮ 분석 바로가기 줄은 위에 붙어 다녀요 (CSS #pxJump), 검색칸 입력 중에도 형광펜
  document.addEventListener("input", function (ev) { if (ev.target && ev.target.id === "q") setTimeout(histMark, 30); });

  // ═══ 5루프 개선 ③ (v438): 돈 심리, 월급, 투명한 계산
  try { var l3css = document.createElement("style"); l3css.textContent =
    ".px-pbar{display:block;height:6px;border-radius:3px;background:rgba(0,0,0,.08);margin-top:10px;overflow:hidden}.px-pbar i{display:block;height:100%;border-radius:3px;background:var(--accent,#3182f6);transition:width .5s}.px-pbar.over i{background:var(--bad,#f04452)}.perday{flex-wrap:wrap}.perday .px-pbar{flex:1 0 100%}" +
    ".hist .dhd.px-today span:first-child{color:var(--accent-ink,#3182f6)}" +
    ".px-mnames{display:block;font-size:12px;font-weight:500;color:var(--text2);margin-top:3px}" +
    ".px-calc{margin:14px 0;border-radius:14px;background:var(--fill);padding:6px 14px}.px-calc div{display:flex;justify-content:space-between;padding:9px 0;border-top:1px solid var(--line);font-size:14.5px}.px-calc div:first-child{border-top:0}.px-calc b{font-variant-numeric:tabular-nums}.px-calc .tot{font-weight:800;font-size:16px}" +
    ".px-ck{display:flex;gap:10px;align-items:flex-start;padding:10px 2px;border-top:1px solid var(--line);font-size:14.5px;line-height:1.45}.px-ck:first-child{border-top:0}.px-ck input{width:20px;height:20px;flex:none;margin-top:1px;accent-color:var(--accent,#3182f6)}.px-ck small{display:block;color:var(--text2);font-size:12.5px}.px-ck.on span{opacity:.55;text-decoration:line-through}";
    document.head.appendChild(l3css); } catch (e) {}
  // ① 하루 몫 막대, ⑮ 하루 몫을 누르면 계산 방법
  function pdBar() {
    var s = window.PP_LAST_S, b = document.querySelector("#app .perday"); if (!b || !s || !s.budget || !s.isCurrent || b.querySelector(".px-pbar")) return;
    var p = s.perDay > 0 ? Math.min(100, s.todayVar / s.perDay * 100) : 100;
    var e = document.createElement("span"); e.className = "px-pbar" + (s.todayVar > s.perDay ? " over" : ""); e.innerHTML = '<i style="width:' + Math.round(p) + '%"></i>'; b.appendChild(e);
    b.setAttribute("role", "button"); b.setAttribute("aria-label", "하루 몫 계산 방법 보기");
  }
  document.addEventListener("click", function (ev) {
    var b = ev.target.closest && ev.target.closest("#app .perday"); if (!b || ev.target.closest("button")) return; var s = window.PP_LAST_S; if (!s || !s.budget) return;
    var fx = s.fixedSpend || 0, used = Math.max(0, s.variable - s.todayVar), r = s.budget - fx - used;
    sheet('<div class="title" style="font-size:20px">🧮 하루 몫은 이렇게 나와요</div><p class="px-sub">하루 몫은 오늘 아침 기준이에요. 오늘 쓴 돈은 아래 오늘 남은 돈에서 빠져요</p><div class="px-calc">' +
      "<div><span>이번 달 예산</span><b>" + won(s.budget) + "</b></div><div><span>− 고정비</span><b>" + won(fx) + "</b></div><div><span>− 어제까지 쓴 생활비</span><b>" + won(used) + "</b></div>" +
      '<div><span>= 남은 돈</span><b>' + (r < 0 ? "-" : "") + won(Math.abs(r)) + "</b></div><div><span>÷ 남은 날 (오늘 포함)</span><b>" + s.remainDays + "일</b></div>" +
      '<div class="tot"><span>= 하루 몫</span><b>' + won(s.perDay) + "</b></div></div>" +
      '<p class="px-sub">오늘 ' + won(s.todayVar) + " 썼으니 오늘 남은 돈은 " + (s.todayLeft >= 0 ? won(s.todayLeft) : "없어요 (" + won(-s.todayLeft) + " 더 씀)") + ". 덜 쓴 날의 돈은 남은 날로 골고루 나눠져요</p>" + closeBtn());
  });
  // ② 큰 지출은 하루 몫 며칠치인지, ③ 무지출 연속이 끊기면 다독여요
  var _lt = window.ppxLeftTxt;
  function zeroRun() { var n = 0, k = addDays(TODAY, -1), L = nowE(); while (n < 60) { var kk = k; if (L.some(function (e) { return e.key === kk && xVar(e) > 0; })) break; if (!L.some(function (e) { return e.key < kk; })) break; n++; k = addDays(k, -1); } return n; }
  window.ppxLeftTxt = function (k) {
    var t = _lt ? _lt(k) : "", s = window.PP_LAST_S; if (!s || !s.isCurrent || k !== TODAY) return t;
    var today = nowE().filter(function (e) { return e.key === TODAY && xVar(e) > 0; });
    if (today.length === 1) { var z = zeroRun(); if (z >= 3) setTimeout(function () { if (Date.now() - (window.__ANGT || 0) < 4000) return; toast("🌱 " + z + "일 연속 무지출, 정말 멋졌어요. 끊겨도 괜찮아요, 내일 다시 시작해요"); }, 400); }
    var last = today[today.length - 1]; if (last && s.perDay > 0 && xVar(last) >= s.perDay * 3) t += " (하루 몫 " + Math.round(xVar(last) / s.perDay) + "일치)";
    return t;
  };
  // ④ 월급 들어온 첫 3일 (월급날 효과)
  rxAddSec("payfx", "💸 월급날 효과", "budget", true);
  RXH.payfx = function (s) {
    if (!s || !s.isCurrent || !pdLoad().day) return ""; var c = pdCycle(); if (!c || c.key > TODAY || addDays(c.key, 3) < TODAY) return "";
    var L = nowE(), win = L.filter(function (e) { return e.key >= c.key && e.key <= TODAY; }).reduce(function (a, e) { return a + xVar(e); }, 0);
    var from = addDays(c.key, -30), base = L.filter(function (e) { return e.key >= from && e.key < c.key; }).reduce(function (a, e) { return a + xVar(e); }, 0) / 30, n = 0, k; for (k = c.key; k <= TODAY; k = addDays(k, 1)) n++;
    if (!(base > 0) || win < 30000 || win / n < base * 1.5) return "";
    return '<div class="card px-x"><div class="title">💸 월급날 효과 <small>월급 ' + n + "일째</small></div><div class=\"px-xbig bad\">평소의 " + (Math.round(win / n / base * 10) / 10) + '배 쓰는 중</div><div class="px-xsub">월급이 들어오면 통장이 두둑해 보여서 누구나 지갑이 열려요. 평소엔 하루 ' + won(Math.round(base / 100) * 100) + ", 월급 뒤엔 하루 " + won(Math.round(win / n / 100) * 100) + "이에요. 사흘만 평소처럼 버텨 봐요</div></div>";
  };
  RXU.payfx = function (parts) { return !!parts.payfx; };
  // ⑤ 금요일 오후, 주말 예산
  rxAddSec("wkend", "🎉 이번 주말 예산", "week", true);
  RXH.wkend = function (s) {
    var d = dow(TODAY), h = new Date().getHours(); if (!s || !s.isCurrent || !(d === 5 && h >= 12)) return ""; /* v549: 토요일엔 이번 주 카드의 남은 돈과 숫자가 달라 보여서 금요일 오후에만 */
    var sat = d === 5 ? addDays(TODAY, 1) : TODAY, lsat = addDays(sat, -7), L = nowE();
    var last = L.filter(function (e) { return (e.key === lsat || e.key === addDays(lsat, 1)) && xVar(e) > 0; }).reduce(function (a, e) { return a + xVar(e); }, 0);
    var days = d === 5 ? 3 : 2, cap = s.budget && s.perDay > 0 ? s.perDay * days : last ? Math.round(last * 0.9 / 1000) * 1000 : 0; if (!cap) return "";
    return '<div class="card px-x"><div class="title">🎉 이번 주말 예산 <small>' + (d === 5 ? "금, 토, 일" : "토, 일") + '</small></div><div class="px-xbig">' + won(cap) + ' 안에서 놀아요</div><div class="px-xsub">' + (last ? "지난 주말엔 " + won(last) + " 썼어요. " : "") + "약속이 있다면 미리 금액을 정해 두는 것만으로도 덜 써요" + (s.budget ? ". 하루 몫 × " + days + "일로 계산했어요" : "") + "</div></div>";
  };
  RXU.wkend = function (parts) { return !!parts.wkend; };
  // ⑥ 리볼빙, 현금서비스, 카드론 경고
  rxAddSec("revol", "🚨 위험한 카드 대출 감지", "dup", true);
  RXH.revol = function () {
    var from = addDays(TODAY, -60), R = /리볼빙|현금\s*서비스|카드\s*론|단기\s*카드\s*대출|장기\s*카드\s*대출/, L = nowE().filter(function (e) { return e.key >= from && R.test((e.item || "") + " " + (e.cat || "")); });
    if (!L.length || LS.get("pp-revol-ok") === L[L.length - 1].key) return "";
    return '<div class="card px-x"><div class="title">🚨 카드 대출 기록이 있어요</div><div class="px-xsub" style="color:var(--text)">최근 ' + esc(L[L.length - 1].item || L[L.length - 1].cat) + " 기록이 보여요. 리볼빙과 현금서비스는 연 15~20%가 넘는 높은 이자가 붙고, 신용점수에도 영향을 줘요.<br>✅ 가장 먼저 갚을 돈으로 정하기<br>✅ 카드사 앱에서 리볼빙 자동 신청이 켜져 있는지 확인하기<br>✅ 비상금이 생기면 이것부터 정리하기</div><div class=\"px-xbtns\">" + rxBtn("revolok", L[L.length - 1].key, "확인했어요", "pri") + "</div></div>";
  };
  RXK.revolok = function (v) { LS.set("pp-revol-ok", v); renderApp(); toast("👍 갚을 계획까지 세우면 반은 해결이에요"); };
  RXU.revol = function (parts) { return !!parts.revol; };
  // ⑦ 월급 대비 이번 달
  RXA.unshift(function (s) {
    var inc = (SET.profile && +SET.profile.income) || 0; if (!s || !s.isCurrent || !(inc > 0)) return "";
    var spent = s.variable + (s.fixedSpend || 0), p = Math.round(spent / inc * 100), keep = inc - spent;
    return '<div class="card px-x"><div class="title">💼 월급 대비 이번 달 <small>실수령 ' + won(inc) + '</small></div><div class="px-xbig' + (p > 100 ? " bad" : "") + '">' + p + "% 썼어요</div><div class=\"px-bar2\"><i style=\"width:" + Math.min(100, p) + '%;background:' + (p > 90 ? "var(--bad,#f04452)" : "var(--accent,#3182f6)") + '"></i></div><div class="px-xsub">' +
      (keep > 0 ? "지금까지 쓴 돈과 이번 달 고정비를 빼면 " + won(keep) + "이 남아요. " + (s.elapsed >= 3 ? (function () { var fx = Math.max((s.fixed || []).reduce(function (a, f) { return a + f.amount; }, 0), s.fixedSpend || 0), e = inc - s.variable / s.elapsed * s.days - fx; return e > 0 ? "이 속도면 월말엔 약 " + wonS(e) + "원 (월급의 " + Math.round(e / inc * 100) + "%). " : ""; })() : "") : "월급보다 " + won(-keep) + " 더 나갔어요. ") + "사회초년생은 월급의 30~50%를 먼저 떼어 모으는 걸 많이 권해요</div></div>";
  });
  // ⑧ "꾹 누르면 삭제" 힌트는 다섯 번 보면 숨겨요, ⑨ 오늘 날짜는 파랗게
  var HV = 0;
  function histDeco() {
    if (st.tab !== "history") return;
    document.querySelectorAll("#app .hist .dhd").forEach(function (d) { if (/^오늘/.test(d.textContent)) d.classList.add("px-today"); });
    var ph = document.querySelector("#app .presshint"); if (!ph) return;
    if (!HV) { HV = 1; LS.set("pp-phint", String((+LS.get("pp-phint") || 0) + 1)); }
    if ((+LS.get("pp-phint") || 0) > 5) ph.style.display = "none";
  }
  document.addEventListener("click", function (ev) { if (ev.target.closest && ev.target.closest("[data-tab]")) HV = 0; });
  // ⑪ 첫 월급 체크리스트
  var FIRST = [["월급 통장 말고 생활비 통장 따로 만들기", "통장 쪼개기 가이드를 참고해요"], ["월급날 다음 날로 적금 자동이체 걸기", "남는 돈이 아니라 먼저 떼는 돈이에요"], ["비상금 목표 정하기", "생활비 3개월치, 비상금 워터탱크에서 시작"], ["체크카드 하나를 주 결제 수단으로", "신용카드는 1장, 할부는 되도록 안 하기"], ["고정비 적어 두기", "월세, 통신비, 구독, 보험을 설정에 등록"], ["부모님, 고마운 분께 작은 선물", "예산을 미리 정하면 마음 편히 써요"], ["다음 달 예산 정하기", "첫 달 지출이 기준이 돼요"]];
  function firstSheet() {
    var D = ls("pp-first", {}) || {}, n = FIRST.filter(function (x, i) { return D[i]; }).length;
    sheet('<div class="title" style="font-size:20px">🎉 첫 월급 체크리스트</div><p class="px-sub">' + FIRST.length + "개 중 " + n + "개 완료. 첫 달에 습관을 잡으면 1년이 편해요</p><div>" + FIRST.map(function (x, i) { return '<label class="px-ck' + (D[i] ? " on" : "") + '"><input type="checkbox" data-fck="' + i + '"' + (D[i] ? " checked" : "") + "><span>" + x[0] + "<small>" + x[1] + "</small></span></label>"; }).join("") + "</div>" + rxBtn("acct", null, "🏦 통장 쪼개기 가이드 보기", "px-ghost") + closeBtn());
  }
  document.addEventListener("change", function (ev) { var i = ev.target && ev.target.getAttribute && ev.target.getAttribute("data-fck"); if (i == null) return; var D = ls("pp-first", {}) || {}; if (ev.target.checked) D[i] = 1; else delete D[i]; lsSet("pp-first", D); ev.target.parentNode.classList.toggle("on", ev.target.checked); if (Object.keys(D).length === FIRST.length) toast("🎉 첫 월급 체크리스트 완료! 든든한 출발이에요"); });
  RXK.first = firstSheet;
  RXS.push(function () { return '<button class="rowbtn" data-px="first">🎉 첫 월급 체크리스트</button>'; });
  // ⑫ 구독, 1년이면 얼마
  RXA.push(function (s) {
    if (!s || !s.isCurrent) return ""; var R = /넷플릭스|유튜브|티빙|웨이브|쿠팡|디즈니|멜론|스포티파이|지니|왓챠|애플|아이클라우드|챗GPT|ChatGPT|네이버\s*플러스|밀리|구독/i, M = {};
    (s.fixed || []).forEach(function (f) { if (R.test(f.name)) M[f.name] = f.amount; });
    nowE().forEach(function (e) { if (e.key >= addDays(TODAY, -35) && (/구독/.test(e.cat) || R.test(e.item || "")) && xVar(e) + (e.fx >= 0 ? e.amount : 0) > 0) { var n = String(e.item || e.cat).trim(); if (!M[n]) M[n] = e.amount; } });
    var ks = Object.keys(M); if (ks.length < 2) return ""; var sum = ks.reduce(function (a, k) { return a + M[k]; }, 0);
    return '<div class="card px-x"><div class="title">📺 구독 ' + ks.length + '개 <small>최근 한 달</small></div><div class="px-xbig">한 달 ' + won(sum) + '</div><div class="px-xsub" style="margin-top:2px">1년이면 <b>' + won(sum * 12) + '</b></div><div class="px-xsub">' + ks.slice(0, 6).map(esc).join(", ") + (ks.length > 6 ? " 외" : "") + ". 지난 2주 동안 한 번도 안 쓴 구독이 있다면 해지하고, 필요할 때 다시 가입해도 늦지 않아요</div></div>";
  });
  // ⑬ 보너스, 성과급 나누기
  function bonusPaint() { var v = parseWon((document.getElementById("bnA") || {}).value), r = document.getElementById("bnR"); if (!r) return; if (!(v > 0)) { r.innerHTML = ""; return; } var a = Math.round(v * 0.5 / 1000) * 1000, b = Math.round(v * 0.3 / 1000) * 1000, c = v - a - b; r.innerHTML = '<div class="px-calc"><div><span>🛟 50% 비상금, 저축</span><b>' + won(a) + "</b></div><div><span>🎯 30% 목표, 빚 갚기</span><b>" + won(b) + "</b></div><div><span>🎁 20% 나에게 주는 선물</span><b>" + won(c) + '</b></div></div><p class="px-sub">선물 몫은 죄책감 없이 써요. 그래야 나머지 80%를 지킬 수 있어요</p>'; }
  RXK.bonus = function () { sheet('<div class="title" style="font-size:20px">🎁 보너스, 성과급 나누기</div><p class="px-sub">한꺼번에 들어온 돈은 계획 없이 두면 몇 주 만에 사라져요. 들어오자마자 나눠요</p><div class="px-fl">받은 금액</div><input id="bnA" class="px-in" inputmode="numeric" autocomplete="off" placeholder="예: 1,000,000"><div id="bnR"></div>' + closeBtn()); };
  document.addEventListener("input", function (ev) { if (ev.target && ev.target.id === "bnA") bonusPaint(); });
  RXS.push(function () { return '<button class="rowbtn" data-px="bonus">🎁 보너스, 성과급 나누기</button>'; });
  try { new MutationObserver(function () { try { pdBar(); histDeco(); } catch (e) {} }).observe(document.getElementById("app"), { childList: true }); } catch (e) {}

  // ═══ 5루프 개선 ④ (v439): 베타테스터가 찾은 불편, 접근성, 손맛
  try { var l4css = document.createElement("style"); l4css.textContent =
    "body.sheet-open #toast{bottom:auto;top:calc(14px + env(safe-area-inset-top, 0px));transform:translate(-50%,-20px)}body.sheet-open #toast.on{transform:translate(-50%,0)}" +
    "@media (prefers-color-scheme: dark){.px-zd{background:rgba(52,199,89,.16);color:#7ee2a0}mark.px-mk{background:rgba(255,204,0,.32);color:#fff}.px-qx.it button{background:rgba(49,130,246,.22);color:#9cc3ff}.px-pbar{background:rgba(255,255,255,.14)}.px-jump button{box-shadow:none;background:var(--fill)}}" +
    "#tabs button{position:relative}#tabs .px-badge{position:absolute;top:4px;left:calc(50% + 8px);min-width:17px;height:17px;padding:0 5px;border-radius:9px;background:var(--bad,#f04452);color:#fff;font-size:11px;font-weight:800;line-height:17px;text-align:center;box-sizing:border-box;pointer-events:none}#tabs .px-dot{position:absolute;top:7px;left:calc(50% + 10px);width:8px;height:8px;border-radius:50%;background:var(--bad,#f04452);pointer-events:none}" +
    ".hist .it[data-id]{transition:transform .25s cubic-bezier(.25,.8,.3,1)}.hist .it.px-sw{transition:none}.hist .list{position:relative}.px-swbg{position:absolute;right:0;display:flex;align-items:center;justify-content:flex-end;padding-right:16px;color:#fff;font-weight:700;font-size:14px;background:var(--bad,#f04452);border-radius:12px;pointer-events:none;opacity:0;transition:opacity .15s}" +
    ".px-wsave{margin-top:6px;font-size:12.5px;color:var(--text2);line-height:1.5}" +
    ".px-chg{margin:12px 0}.px-chg b{display:block;font-size:14px;margin:12px 0 6px}.px-chg li{font-size:14px;line-height:1.55;margin:3px 0}.px-chg ul{margin:0;padding-left:18px}";
    document.head.appendChild(l4css); } catch (e) {}
  // ② 금액 칸을 누르면 이미 있는 숫자를 통째로 골라요 (바로 덮어쓰기)
  document.addEventListener("focusin", function (ev) { var t = ev.target; if (t && (t.id === "pxAmt" || t.id === "wprice" || t.id === "bnA" || t.id === "svM") && t.value) setTimeout(function () { try { t.select(); } catch (e) {} }, 0); });
  // ③ 화면 읽기(VoiceOver)용 이름표
  function a11y() { document.querySelectorAll('[data-px="qxa"]:not([aria-label])').forEach(function (b) { b.setAttribute("aria-label", b.textContent + " 넣기"); }); document.querySelectorAll('[data-px="qxi"]:not([aria-label])').forEach(function (b) { b.setAttribute("aria-label", "내용 " + b.textContent + " 넣기"); }); var dq = document.querySelector('[data-px="qdate"]'); if (dq && /\//.test(dq.textContent)) dq.setAttribute("aria-label", dq.textContent + "로 기록 중, 다른 날 고르기"); }
  // ⑥⑦ 탭바 알림: 위시는 숙성 끝난 개수, 챌린지는 오늘 퀴즈 남았으면 점
  function tabBadge() {
    var T = document.getElementById("tabs"); if (!T) return;
    T.querySelectorAll(".px-badge,.px-dot").forEach(function (x) { x.remove(); });
    var n = 0; try { n = (WISH || []).filter(function (w) { var s = wishState(w); return !s.done && s.ok; }).length; } catch (e) {}
    var wb = T.querySelector('[data-tab="wish"]'); if (wb && n && st.tab !== "wish") { var b = document.createElement("span"); b.className = "px-badge"; b.textContent = n; wb.appendChild(b); wb.setAttribute("aria-label", "위시, 숙성 끝난 물건 " + n + "개"); }
    var Q = ls("pp-quiz", null) || {}, left = Q.d !== TODAY || (Q.today || 0) < 3, cb = T.querySelector('[data-tab="challenge"]');
    if (cb && left && st.tab !== "challenge" && LS.get("pp-qzdot") !== TODAY) { var d = document.createElement("span"); d.className = "px-dot"; cb.appendChild(d); }
  }
  document.addEventListener("click", function (ev) { var t = ev.target.closest && ev.target.closest('#tabs [data-tab="challenge"]'); if (t) LS.set("pp-qzdot", TODAY); });
  // ⑧ 내역을 왼쪽으로 밀어서 삭제 (iOS처럼)
  var SW = null;
  document.addEventListener("touchstart", function (ev) { if (st.tab !== "history" || document.body.classList.contains("sheet-open")) return; var r = ev.target.closest && ev.target.closest(".hist .it[data-id]"); if (!r) return; var t = ev.touches[0]; SW = { el: r, x: t.clientX, y: t.clientY, dx: 0, on: false }; }, { passive: true });
  document.addEventListener("touchmove", function (ev) {
    if (!SW) return; var t = ev.touches[0], dx = t.clientX - SW.x, dy = t.clientY - SW.y;
    if (!SW.on) { if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) { SW = null; return; } if (dx < -12 && Math.abs(dx) > Math.abs(dy) * 1.5) { SW.on = true; SW.el.classList.add("px-sw"); try { holdCancel(); } catch (e) {} var bg = document.createElement("div"); bg.className = "px-swbg"; bg.textContent = "🗑️ 삭제"; bg.style.top = SW.el.offsetTop + "px"; bg.style.height = SW.el.offsetHeight + "px"; bg.style.width = "100%"; SW.el.parentNode.insertBefore(bg, SW.el); SW.bg = bg; } else return; }
    SW.dx = Math.min(0, dx); SW.el.style.transform = "translateX(" + Math.max(-140, SW.dx) + "px)"; if (SW.bg) SW.bg.style.opacity = Math.min(1, -SW.dx / 70);
  }, { passive: true });
  function swEnd() {
    if (!SW) return; var S = SW; SW = null; if (!S.on) return; S.el.classList.remove("px-sw"); S.el.style.transform = "";
    setTimeout(function () { if (S.bg) S.bg.remove(); }, 260);
    if (S.dx < -90) { var id = Number(S.el.getAttribute("data-id")); LP_AT = Date.now(); setTimeout(function () { openDelete(id); }, 120); }
  }
  document.addEventListener("touchend", swEnd, { passive: true }); document.addEventListener("touchcancel", swEnd, { passive: true });
  // ⑨ 위시 가격을 적으면 "하루 얼마씩 아끼면 며칠"
  document.addEventListener("input", function (ev) {
    if (!ev.target || ev.target.id !== "wprice") return; var v = parseWon(ev.target.value), g = document.getElementById("wgp"); if (!g) return;
    var x = document.getElementById("pxWsv"); if (!x) { x = document.createElement("div"); x.id = "pxWsv"; x.className = "px-wsave"; g.parentNode.insertBefore(x, g.nextSibling); }
    x.textContent = v >= 10000 ? "🐷 하루 5천원씩 아끼면 " + Math.ceil(v / 5000) + "일, 1만원씩이면 " + Math.ceil(v / 10000) + "일 만에 모여요" : "";
  });
  // ⑩ 적금 계산기 (세금 15.4% 뺀 만기 금액)
  function svPaint() {
    var m = parseWon((document.getElementById("svM") || {}).value), r = parseFloat(((document.getElementById("svR") || {}).value || "").replace(/[^\d.]/g, "")), n = +(document.getElementById("svN") || {}).value || 12, o = document.getElementById("svO"); if (!o) return;
    if (!(m > 0) || !(r > 0) || r > 30) { o.innerHTML = ""; return; }
    var it = Math.floor(m * (r / 100) * (n * (n + 1) / 2) / 12), tax = Math.floor(it * 0.154 / 10) * 10, pr = m * n;
    o.innerHTML = '<div class="px-calc"><div><span>넣은 돈 (' + n + "개월)</span><b>" + won(pr) + "</b></div><div><span>이자 (세전)</span><b>" + won(it) + "</b></div><div><span>− 세금 15.4%</span><b>" + won(tax) + '</b></div><div class="tot"><span>= 만기에 받는 돈</span><b>' + won(pr + it - tax) + '</b></div></div><p class="px-sub">적금은 첫 달 돈만 1년 내내 이자를 받고, 마지막 달 돈은 한 달치만 받아요. 그래서 연 ' + r + "% 적금의 실제 이자는 생각보다 작아요 (원금 대비 약 " + (Math.round((it - tax) / pr * 1000) / 10) + "%)</p>";
  }
  RXK.saving = function () {
    sheet('<div class="title" style="font-size:20px">🧮 적금 계산기</div><p class="px-sub">매달 같은 돈을 넣는 정기적금 기준이에요 (단리, 일반과세)</p><div class="px-fl">매달 넣을 돈</div><input id="svM" class="px-in" inputmode="numeric" autocomplete="off" placeholder="예: 300,000"><div class="px-fl">연 이자율 (%)</div><input id="svR" class="px-in" inputmode="decimal" autocomplete="off" placeholder="예: 3.5"><div class="px-fl">기간</div><select id="svN" class="px-in"><option value="6">6개월</option><option value="12" selected>12개월</option><option value="24">24개월</option><option value="36">36개월</option></select><div id="svO"></div>' + closeBtn());
  };
  document.addEventListener("input", function (ev) { if (ev.target && /^sv[MR]$/.test(ev.target.id)) svPaint(); });
  document.addEventListener("change", function (ev) { if (ev.target && ev.target.id === "svN") svPaint(); });
  RXS.push(function () { return '<button class="rowbtn" data-px="saving">🧮 적금 계산기</button>'; });
  // ⑪ 업데이트하면 "뭐가 바뀌었나" 한 번 알려 줘요
  var CHG = [
    ["v436", "기록이 쉬워졌어요", ["금액 아래 한글 읽기 (1만 2,500원), 100만원 넘으면 한 번 더 확인", "카테고리마다 자주 쓴 금액과 내용을 한 번에 넣는 칩", "📅 버튼으로 그저께나 며칠 전 지출도 기록", "90초 안에 똑같은 기록을 또 누르면 한 번 물어봐요", "기록하면 오늘 남은 돈을 바로 알려줘요", "내역에 무지출 날이 🌱로 보여요", "분석 탭 맨 위 바로가기", "밤 9시 넘으면 🌙 오늘 마감 카드"]],
    ["v437", "더 손에 붙게", ["내역 날짜가 스크롤해도 위에 붙어 있고, 검색어는 형광펜", "분석: 고정비 몫, 신용카드 비중, 스트레스로 쓴 돈", "설정: 축의금 가이드, 통장 쪼개기, 설정 찾기", "어제 무지출이면 아침에 축하, 월말엔 다음 달 예산 준비"]],
    ["v438", "숫자가 투명해졌어요", ["하루 몫 막대, 눌러 보면 계산 방법", "큰 지출은 하루 몫 며칠치인지", "월급날 효과, 주말 예산, 카드 대출 경고 카드", "분석: 월급 대비 이번 달, 구독 1년 환산", "설정: 첫 월급 체크리스트, 보너스 나누기"]],
    ["v439", "자잘한 불편을 고쳤어요", ["시트가 열려 있을 땐 알림이 위에 떠서 버튼을 안 가려요", "내역을 왼쪽으로 밀면 삭제", "탭바에 숙성 끝난 위시 개수와 오늘 퀴즈 점", "금액 칸을 누르면 숫자를 통째로 골라 바로 덮어쓰기", "위시 가격을 적으면 하루 얼마씩 며칠이면 모이는지", "설정: 적금 계산기", "기록 되돌리기 시간을 7초로 늘렸어요", "내역 상세에서 같은 걸 오늘 또 적기", "분석 바로가기에 지금 보는 곳 표시", "며칠 만에 오면 몰아서 적기 안내"]],
    ["v440", "마무리 다듬기", ["분석 맨 위에 이번 달 잘한 점", "평소와 너무 다른 금액이면 0이 맞는지 한 번 확인", "금액을 적으면 쉼표가 저절로, ✕로 한 번에 지우기", "내역: 금액으로도 검색, 하루 평균", "챌린지 탭 바로가기, 긴 화면엔 맨 위로 단추", "설정: 돈 용어 사전, 새로 생긴 설정엔 NEW, 마지막 백업 날짜", "실수령을 적어 두면 월급 기준 예산 추천", "하루 몫을 넘긴 다음 날 아침엔 다정한 리셋"]]
  ];
  function chgSheet(from) {
    var L = CHG.filter(function (c) { return !from || c[0] > from; }); if (!L.length) L = CHG.slice(-1);
    sheet('<div class="title" style="font-size:20px">✨ 업데이트 소식</div><div class="px-chg">' + L.slice().reverse().map(function (c) { return "<b>" + c[0] + ", " + c[1] + "</b><ul>" + c[2].map(function (x) { return "<li>" + x + "</li>"; }).join("") + "</ul>"; }).join("") + "</div>" + closeBtn());
  }
  RXK.chg = function () { chgSheet(null); };
  RXS.push(function () { return '<button class="rowbtn" data-px="chg">✨ 최근 업데이트 소식</button>'; });
  setTimeout(function () {
    try {
      var v = window.PP_VER || "", seen = LS.get("pp-seenver"); if (!v || BOOT.demo) return;
      LS.set("pp-seenver", v); if (!seen || seen === v || !CHG.some(function (c) { return c[0] > seen && c[0] <= v; })) return;
      toastAction("✨ 앱이 새로워졌어요 (" + v + ")", "뭐가 바뀌었나", function () { chgSheet(seen); }, 7000);
    } catch (e) {}
  }, 3800);
  try { new MutationObserver(function () { try { a11y(); tabBadge(); } catch (e) {} }).observe(document.getElementById("app"), { childList: true }); } catch (e) {}
  // ⑫ 내역 상세에서 "같은 걸 또 적기"
  var DET_ID = null;
  document.addEventListener("click", function (ev) { var r = ev.target.closest && ev.target.closest(".it[data-id]"); if (r) DET_ID = Number(r.getAttribute("data-id")); }, true);
  function detDeco() {
    var sh = document.getElementById("sheet"); if (!sh || !sh.querySelector("#ddel") || sh.querySelector("#pxAgain") || DET_ID == null || !NOTE_RAW || BOOT.demo) return;
    var b = document.createElement("button"); b.id = "pxAgain"; b.className = "ghost"; b.setAttribute("data-px", "again"); b.style.marginTop = "10px"; b.textContent = "↻ 같은 걸 오늘 또 적기"; sh.querySelector("#ddel").parentNode.insertBefore(b, sh.querySelector("#ddel"));
  }
  RXK.again = function () {
    var e = ENTRIES.filter(function (x) { return x.id === DET_ID; })[0]; if (!e) return; closeSheet(); go("home");
    PXQ.cat = e.cat; PXQ.day = 0; PXQ.dk = 0; if (e.card) PXQ.card = e.card;
    setTimeout(function () { keepQuick(); var A = document.getElementById("pxAmt"), I = document.getElementById("pxItem"); if (A) A.value = num(e.amount); if (I) I.value = String(e.item || "").trim() === e.cat ? "" : String(e.item || "").trim(); amtRead(); var c = document.querySelector(".px-quick"); if (c) window.scrollTo({ top: window.scrollY + c.getBoundingClientRect().top - 70, behavior: "smooth" }); toast("✍️ 채워 뒀어요. 맞으면 기록하기를 눌러요"); }, 300);
  };
  // ⑬ 분석 바로가기: 지금 보고 있는 곳에 불이 들어와요
  var JS_T = 0;
  window.addEventListener("scroll", function () {
    return; JS_T = setTimeout(function () {
      JS_T = 0; var bar = document.getElementById("pxJump"); if (!bar) return; var cur = null, w = document.createTreeWalker(document.getElementById("app"), NodeFilter.SHOW_TEXT), n, pos = {};
      while ((n = w.nextNode())) { JUMPS.forEach(function (j) { if (pos[j[1]] == null && n.nodeValue.indexOf(j[1]) >= 0 && n.nodeValue.length < 40 && !n.parentElement.closest("#pxJump")) pos[j[1]] = n.parentElement.getBoundingClientRect().top; }); }
      JUMPS.forEach(function (j) { if (pos[j[1]] != null && pos[j[1]] < 200) cur = j[1]; });
      bar.querySelectorAll("button").forEach(function (b) { var on = b.getAttribute("data-v") === cur; b.classList.toggle("on", on); if (on && b.scrollIntoView && !b._on) { var L = b.offsetLeft - 16; bar.scrollTo({ left: L, behavior: "smooth" }); } b._on = on; });
    }, 120);
  }, { passive: true });
  try { var l4b = document.createElement("style"); l4b.textContent = ".px-jump button.on{background:var(--accent,#3182f6);color:#fff}"; document.head.appendChild(l4b); } catch (e) {}
  // ⑭ 시트 안 입력칸을 누르면 키보드 위로 올려요
  document.addEventListener("focusin", function (ev) { var t = ev.target; if (!t || !t.closest || !t.closest("#sheet") || !/INPUT|TEXTAREA|SELECT/.test(t.tagName)) return; setTimeout(function () { try { t.scrollIntoView({ block: "center", behavior: "smooth" }); } catch (e) {} }, 320); });
  // ⑮ 오랜만에 오면 다정하게
  setTimeout(function () {
    try {
      var last = LS.get("pp-lastopen"); LS.set("pp-lastopen", TODAY); if (!last || BOOT.demo || last >= addDays(TODAY, -2)) return;
      var n = 0, k = last; while (k < TODAY && n < 400) { k = addDays(k, 1); n++; }
      toastAction("👋 " + n + "일 만이에요. 다시 와 줘서 반가워요! 빠진 기록은 📅로 몰아서 적어도 돼요", "몰아서 적기", function () { go("home"); setTimeout(function () { RXK.qdate(); }, 250); }, 7000);
    } catch (e) {}
  }, 1500);
  try { new MutationObserver(function () { try { detDeco(); } catch (e) {} }).observe(document.getElementById("sheet"), { childList: true }); } catch (e) {}

  // ═══ 5루프 개선 ⑤ (v440): 마무리 다듬기
  try { var l5css = document.createElement("style"); l5css.textContent =
    ".px-qx button,.px-wex button,.px-jump button{min-height:38px}" +
    ".px-good{background:linear-gradient(135deg,rgba(52,199,89,.12),rgba(49,130,246,.08))}.px-good li{margin:6px 0;font-size:14.5px;line-height:1.5}.px-good ul{margin:8px 0 0;padding-left:4px;list-style:none}" +
    ".px-top{position:fixed;right:16px;bottom:calc(104px + env(safe-area-inset-bottom, 0px));z-index:40;width:44px;height:44px;border-radius:22px;border:0;background:var(--card);color:var(--text);font-size:20px;font-weight:800;box-shadow:0 4px 14px rgba(0,0,0,.16);opacity:0;transform:translateY(10px) scale(.9);pointer-events:none;transition:opacity .2s,transform .25s cubic-bezier(.3,1.4,.5,1)}.px-top.on{opacity:1;transform:none;pointer-events:auto}body.sheet-open .px-top{opacity:0;pointer-events:none}" +
    ".px-amtx{border:0;background:var(--fill);color:var(--text2);width:26px;height:26px;border-radius:13px;font-size:13px;font-weight:800;flex:none;display:none}.px-amtx.on{display:block}" +
    ".rowbtn .px-new{display:inline-block;margin-left:6px;padding:1px 6px;border-radius:8px;background:var(--bad,#f04452);color:#fff;font-size:10.5px;font-weight:800;vertical-align:2px;font-style:normal}.rowbtn .px-bk{font-size:12.5px;font-weight:500;color:var(--text2);margin-left:4px}.rowbtn .px-bk.old{color:var(--bad,#f04452);font-weight:700}" +
    ".px-dict dt{font-weight:800;font-size:14.5px;margin-top:12px}.px-dict dd{margin:3px 0 0;font-size:13.5px;color:var(--text2);line-height:1.55}";
    document.head.appendChild(l5css); } catch (e) {}
  // ① 이번 달 잘한 점
  RXA.unshift(function (s) {
    if (!s || !s.isCurrent || s.elapsed < 5) return ""; var G = [];
    if (s.noSpend) G.push("🌱 무지출 " + s.noSpend + "일" + (s.noSpend >= 5 ? ", 대단해요" : ""));
    var t = xT(), pv = xPrevYM(t.y, t.m, 1), C = {}, P = {}, d0 = keyParts(TODAY).d;
    nowE().forEach(function (e) { var p = keyParts(e.key); if (p.d > d0) return; var v = xVar(e); if (!(v > 0)) return; if (p.y === t.y && p.m === t.m) C[e.cat] = (C[e.cat] || 0) + v; else if (p.y === pv[0] && p.m === pv[1]) P[e.cat] = (P[e.cat] || 0) + v; });
    var best = Object.keys(P).filter(function (c) { return P[c] >= 20000; }).map(function (c) { return [c, P[c] - (C[c] || 0)]; }).sort(function (a, b) { return b[1] - a[1]; })[0];
    if (best && best[1] >= 10000) G.push("✂️ " + best[0] + "에 지난달 이맘때보다 " + won(best[1]) + " 덜 썼어요");
    if (s.budget && s.perDay > 0) { var by = {}, n = 0; s.entries.forEach(function (e) { by[e.key] = (by[e.key] || 0) + xVar(e); }); var k; for (k = TODAY.slice(0, 8) + "01"; k < TODAY; k = addDays(k, 1)) if ((by[k] || 0) <= s.perDay) n++; if (n) G.push("📏 하루 몫 안에서 지낸 날 " + n + "일"); }
    var rec = s.entries.filter(function (e) { return !e.synth; }).length; if (rec >= 10) G.push("✍️ 이번 달 " + rec + "건 꼬박꼬박 기록 중");
    if (!G.length) return "";
    return '<div class="card px-x px-good"><div class="title">🏅 이번 달 잘한 점</div><ul>' + G.slice(0, 3).map(function (g) { return "<li>" + g + "</li>"; }).join("") + "</ul></div>";
  });
  // ② 하루 몫을 넘긴 다음 날 아침, 다정한 리셋
  setTimeout(function () {
    try {
      var s = window.PP_LAST_S, h = new Date().getHours(), y = addDays(TODAY, -1); if (!s || !s.budget || !(s.perDay > 0) || h < 5 || h > 13 || LS.get("pp-reset") === TODAY || LS.get("pp-ymorn") === TODAY) return;
      var sp = nowE().filter(function (e) { return e.key === y; }).reduce(function (a, e) { return a + xVar(e); }, 0); if (sp < s.perDay * 1.5) return;
      LS.set("pp-reset", TODAY); toast("☀️ 어제는 조금 넘쳤지만 괜찮아요. 오늘은 새 하루, 하루 몫 " + won(s.perDay) + "부터 다시 시작해요");
    } catch (e) {}
  }, 3200);
  // ③ 평소와 너무 다른 금액 (0 하나 더?)
  var _dt = window.ppxDupTap;
  window.ppxDupTap = function (amt, cat, item) {
    if (_dt(amt, cat, item)) return true;
    var L = nowE().filter(function (e) { return e.cat === cat && xVar(e) > 0 && e.key >= addDays(TODAY, -120); }).map(function (e) { return e.amount; }).sort(function (a, b) { return a - b; });
    if (L.length < 5) return false; var med = L[Math.floor(L.length / 2)];
    if (amt >= med * 8 && amt >= 10000 && amt === Math.round(med * 10 / 100) * 100 || amt >= med * 15 && amt >= 20000) { QX_LAST = null; toastAction("🧐 " + cat + eunNeun(cat) + " 평소 " + won(med) + "쯤인데 " + won(amt) + " 맞아요?", "맞아요, 적기", function () { quickAdd(true); }, 7000); var A = document.getElementById("pxAmt"); if (A) A.focus(); return true; }
    return false;
  };
  // ④ 금액에 쉼표가 저절로, ⑤ ✕로 한 번에 지우기
  document.addEventListener("input", function (ev) {
    var A = ev.target; if (!A || A.id !== "pxAmt") return; var x = document.getElementById("pxAmtX"); if (x) x.classList.toggle("on", !!A.value);
    if (!/^[\d,]+$/.test(A.value)) return; var v = A.value.replace(/,/g, ""); if (!v || v.length > 12) return; var f = Number(v).toLocaleString("ko-KR"); if (f !== A.value) { A.value = f; try { A.setSelectionRange(f.length, f.length); } catch (e) {} }
  });
  var _qh2 = quickHTML;
  quickHTML = function () { var h = _qh2(); return h ? h.replace('<span class="px-won">원</span>', '<button class="px-amtx" id="pxAmtX" data-px="amtx" aria-label="금액 지우기">✕</button><span class="px-won">원</span>') : h; };
  RXK.amtx = function () { var A = document.getElementById("pxAmt"); if (!A) return; A.value = ""; A.focus(); amtRead(); var x = document.getElementById("pxAmtX"); if (x) x.classList.remove("on"); };
  // ⑥ 챌린지 탭 바로가기
  var JUMPS_C = [["🎯 무지출", ".chero"], ["🧩 미니 챌린지", "🧩"], ["🏙️ 티끌 타운", ".towncard"], ["📅 달력", "달력"], ["🏅 배지", "배지 진열장"], ["❓ 퀴즈", "OX 퀴즈"]];
  function chJumpBar() {
    var app = document.getElementById("app"); if (!app || st.tab !== "challenge" || document.getElementById("pxJump")) return;
    var hd = app.querySelector(".pg > *"); if (!hd) return;
    var bar = document.createElement("div"); bar.className = "px-jump"; bar.id = "pxJump";
    bar.innerHTML = JUMPS_C.map(function (j) { return '<button data-px="anjump" data-v="' + j[1] + '">' + j[0] + "</button>"; }).join("");
    hd.parentNode.insertBefore(bar, hd.nextSibling);
  }
  // ⑦ 긴 화면엔 맨 위로 단추
  var TOPB = null;
  window.addEventListener("scroll", function () {
    if (!TOPB) { TOPB = document.createElement("button"); TOPB.className = "px-top"; TOPB.setAttribute("aria-label", "맨 위로"); TOPB.textContent = "↑"; TOPB.addEventListener("click", function () { window.scrollTo({ top: 0, behavior: "smooth" }); }); document.body.appendChild(TOPB); }
    TOPB.classList.toggle("on", window.scrollY > 2200 && window.scrollY + window.innerHeight < document.documentElement.scrollHeight - 180);
  }, { passive: true });
  // ⑧ 돈 용어 사전
  var DICT = [["실수령액", "세금, 4대 보험을 떼고 통장에 실제로 들어오는 월급"], ["고정비", "월세, 통신비, 보험, 구독처럼 매달 거의 같은 금액이 나가는 돈"], ["변동비 (생활비)", "식비, 카페, 쇼핑처럼 내가 조절할 수 있는 돈. 아끼기는 여기서 시작해요"], ["선저축 후지출", "월급이 들어오면 저축부터 떼고 남은 돈으로 사는 방법"], ["비상금", "갑자기 일을 쉬거나 아플 때 꺼내 쓰는 돈. 생활비 3~6개월치가 기준"], ["파킹통장", "언제든 넣고 뺄 수 있으면서 하루만 맡겨도 이자를 주는 통장. 비상금 두기 좋아요"], ["적금, 예금", "적금은 매달 나눠 넣고, 예금은 한 번에 맡겨요. 같은 이율이면 예금 이자가 더 커요"], ["리볼빙", "카드값 일부만 내고 나머지를 미루는 것. 이자가 높아서 될 수 있으면 피해요"], ["할부", "한 번에 낼 돈을 몇 달에 나눠 내는 것. 무이자여도 다음 달 예산을 미리 쓰는 셈이에요"], ["신용점수", "돈을 잘 갚는 사람인지 보여 주는 점수. 연체만 안 해도 천천히 올라요"], ["연말정산", "1년 동안 미리 뗀 세금을 다시 계산해서 더 냈으면 돌려받는 것. 13월의 월급"], ["소득공제", "세금을 매기는 소득에서 빼 주는 것. 체크카드는 30%, 신용카드는 15% 공제"], ["4대 보험", "국민연금, 건강보험, 고용보험, 산재보험. 월급에서 자동으로 빠져요"]];
  RXK.dict = function () { sheet('<div class="title" style="font-size:20px">📖 돈 용어 사전</div><p class="px-sub">앱이나 은행에서 자주 보는 말을 쉽게 풀었어요</p><dl class="px-dict">' + DICT.map(function (d) { return "<dt>" + d[0] + "</dt><dd>" + d[1] + "</dd>"; }).join("") + "</dl>" + closeBtn()); };
  RXS.push(function () { return '<button class="rowbtn" data-px="dict">📖 돈 용어 사전</button>'; });
  // ⑨ 새로 생긴 설정엔 NEW, ⑩ 백업은 언제 했는지
  var NEWK = ["gift", "acct", "first", "bonus", "saving", "chg", "dict"];
  function setDeco() {
    var sh = document.getElementById("sheet"); if (!sh || !sh.querySelector(".px-sgl")) return; var seen = ls("pp-newseen", {}) || {};
    NEWK.forEach(function (k) { var b = sh.querySelector('.rowbtn[data-px="' + k + '"]'); if (b && !seen[k] && !b.querySelector(".px-new")) b.insertAdjacentHTML("beforeend", '<i class="px-new">NEW</i>'); });
    sh.querySelectorAll(".rowbtn").forEach(function (b) {
      if (b.querySelector(".px-bk") || !/백업, 복원/.test(b.textContent)) return; var at = +(LS.get("pp-backup-at") || 0), d = bkAgo(at);
      b.insertAdjacentHTML("beforeend", '<span class="px-bk' + (d < 0 || d > 14 ? " old" : "") + '">' + (d < 0 ? "아직 안 했어요" : d === 0 ? "오늘 함" : d + "일 전") + "</span>");
    });
  }
  document.addEventListener("click", function (ev) { var b = ev.target.closest && ev.target.closest(".rowbtn[data-px]"); if (!b) return; var k = b.getAttribute("data-px"); if (NEWK.indexOf(k) < 0) return; var seen = ls("pp-newseen", {}) || {}; if (!seen[k]) { seen[k] = 1; lsSet("pp-newseen", seen); } }, true);
  // ⑪ 고정비 몫 카드에서 바로 고정비 보러 가기
  document.addEventListener("click", function (ev) { if (ev.target.closest && ev.target.closest('[data-px="fxgo"]')) { var b = document.querySelector('[data-act="settings"]'); if (b) b.click(); } });
  try { new MutationObserver(function () { setTimeout(setDeco, 80); }).observe(document.getElementById("sheet"), { childList: true }); } catch (e) {}
  try { new MutationObserver(function () { try { chJumpBar(); var A = document.getElementById("pxAmt"), x = document.getElementById("pxAmtX"); if (A && x) x.classList.toggle("on", !!A.value); } catch (e) {} }).observe(document.getElementById("app"), { childList: true }); } catch (e) {}

  // ═══ 10루프 (v442~): 루프마다 업데이트 소식과 새 기능 안내에 같이 올려요
  function rxLoop(ver, title, items) { CHG.push([ver, title, items.map(function (x) { return x[1]; })]); NEWL.unshift([title + " (" + ver + ")", items]); NEW_N += items.length; }
  // ═══ 루프 6 (v442): 위시와 챌린지
  try { var l6css = document.createElement("style"); l6css.textContent =
    ".px-wsum{display:flex;gap:8px;margin:0 0 12px}.px-wsum div{flex:1;background:var(--card);border-radius:16px;padding:12px;box-shadow:var(--shadow)}.px-wsum small{display:block;font-size:12px;color:var(--text2)}.px-wsum b{font-size:17px}" +
    ".px-dots{display:flex;gap:6px;margin:10px 0 4px}.px-dots i{flex:1;height:30px;border-radius:9px;background:var(--fill);display:flex;align-items:center;justify-content:center;font-style:normal;font-size:12px;font-weight:700;color:var(--text2)}.px-dots i.z{background:var(--good-soft,rgba(26,143,79,.14));color:var(--good-ink,#1a8f4f)}.px-dots i.t{outline:2px solid var(--accent,#3182f6)}" +
    ".px-csum{margin:0 0 12px;padding:12px 16px;border-radius:16px;background:var(--card);box-shadow:var(--shadow);font-size:14.5px;font-weight:600}" +
    ".px-sos{font-size:64px;font-weight:800;text-align:center;margin:18px 0 6px;font-variant-numeric:tabular-nums}.px-sosq{font-size:15px;line-height:1.7;margin:10px 0}" +
    ".px-tipok{margin-top:10px;border:0;border-radius:12px;background:var(--good-soft,rgba(26,143,79,.12));color:var(--good-ink,#1a8f4f);padding:9px 14px;font-weight:700;font-size:13.5px}";
    document.head.appendChild(l6css); } catch (e) {}
  // ①②③ 위시 냉장고 요약: 숙성 중 합계, 하루 몫 며칠치, 근무 시간, 놓아준 돈
  RXW.unshift(function () {
    var W = (typeof WISH !== "undefined" && WISH) || []; if (!W.length) return "";
    var act = W.filter(function (w) { return !wishState(w).done; }), sum = act.reduce(function (a, w) { return a + (+w.price || 0); }, 0), gave = W.filter(function (w) { return w.status === "gaveup"; }).reduce(function (a, w) { return a + (+w.price || 0); }, 0);
    var s = window.PP_LAST_S, inc = (SET.profile && +SET.profile.income) || 0, sub = [];
    if (sum && s && s.perDay > 0) sub.push("하루 몫 " + Math.round(sum / s.perDay) + "일치"); if (sum && inc) sub.push("일한 시간 " + xHours(sum, inc / 209));
    return '<div class="px-wsum"><div><small>🧊 숙성 중 ' + act.length + "개</small><b>" + won(sum) + "</b>" + (sub.length ? "<small>" + sub.join(", ") + "</small>" : "") + '</div><div><small>🍃 놓아줘서 지킨 돈</small><b>' + won(gave) + "</b></div></div>";
  });
  // ④⑤ 퀴즈 오답 노트, 연속 출석
  var _qa = RXK.qzans;
  RXK.qzans = function (v) {
    var Q0 = qzLoad(), cur = Q0.cur, was = Q0.ans; _qa(v); if (cur == null || was) return; var Q = qzLoad();
    if (Q.ans === "no") { var N = ls("pp-qzwrong", []) || []; if (N.indexOf(cur) < 0) N.push(cur); lsSet("pp-qzwrong", N.slice(-40)); }
    else { lsSet("pp-qzwrong", (ls("pp-qzwrong", []) || []).filter(function (x) { return x !== cur; })); }
    if (Q.today === 3) { var S = ls("pp-qzstreak", {}) || {}; if (S.d !== TODAY) { S.n = S.d === addDays(TODAY, -1) ? (S.n || 0) + 1 : 1; S.d = TODAY; lsSet("pp-qzstreak", S); if (S.n >= 2) setTimeout(function () { toast("🔥 퀴즈 " + S.n + "일 연속! 돈 공부가 습관이 되는 중이에요"); }, 600); } }
  };
  RXC.push(function () {
    var N = ls("pp-qzwrong", []) || [], S = ls("pp-qzstreak", {}) || {}, live = S.d === TODAY || S.d === addDays(TODAY, -1);
    if (!N.length && !(live && S.n >= 2)) return "";
    return '<div class="card px-x"><div class="title">📓 퀴즈 기록' + (live && S.n >= 2 ? " <small>🔥 " + S.n + "일 연속</small>" : "") + "</div>" + (N.length ? '<div class="px-xsub">틀렸던 문제 ' + N.length + "개가 오답 노트에 있어요. 다시 보면 오래 기억해요</div><div class=\"px-xbtns\">" + rxBtn("qzwrong", null, "📓 오답 노트 보기", "pri") + "</div>" : '<div class="px-xsub">틀린 문제가 하나도 없어요. 대단해요!</div>') + "</div>";
  });
  RXK.qzwrong = function () {
    var N = ls("pp-qzwrong", []) || [];
    sheet('<div class="title" style="font-size:20px">📓 오답 노트</div><p class="px-sub">다음에 같은 문제를 맞히면 노트에서 빠져요</p>' + N.map(function (i) { var q = QZ[i]; return q ? '<div class="px-gd"><b>' + esc(q[0]) + "</b><p>정답 " + (q[1] ? "⭕" : "❌") + ", " + esc(q[2]) + "</p></div>" : ""; }).join("") + closeBtn());
  };
  // ⑥⑨ 이번 주 무지출 미니 목표 (주 2일) + 지난달 이맘때와 비교
  RXC.unshift(function () {
    var mon = mondayOf(TODAY), L = nowE(), z = 0, dots = "", k, i, spent = function (kk) { return L.some(function (e) { return e.key === kk && xVar(e) > 0; }); };
    for (i = 0; i < 7; i++) { k = addDays(mon, i); var past = k < TODAY, zz = past && !spent(k); if (zz) z++; dots += '<i class="' + (zz ? "z" : "") + (k === TODAY ? " t" : "") + '">' + (zz ? "🌱" : DOW[dow(k)]) + "</i>"; }
    var t = xT(), pv = xPrevYM(t.y, t.m, 1), d0 = keyParts(TODAY).d, pz = 0, cz = 0, hasPv = false;
    for (i = 1; i < d0; i++) { var a = pv[0] + "-" + ("0" + pv[1]).slice(-2) + "-" + ("0" + i).slice(-2), c = TODAY.slice(0, 8) + ("0" + i).slice(-2); if (L.some(function (e) { return e.key === a; })) hasPv = true; if (!spent(a)) pz++; if (!spent(c)) cz++; }
    return ""; /* v543: 한 달 무지출 목표와 겹쳐서 뺌 */ return '<div class="card px-x"><div class="title">🗓️ 이번 주 무지출 <small>목표 주 2일</small></div><div class="px-xbig">' + z + " / 2일" + (z >= 2 ? " 달성! 🎉" : "") + '</div><div class="px-dots">' + dots + '</div><div class="px-xsub">' + (z >= 2 ? "이번 주 목표 끝! 더 하면 보너스예요" : "한 주에 이틀만 0원이면 한 달에 8일이 돼요") + (hasPv ? ". 지난달 이맘때 무지출 " + pz + "일, 이번 달 " + cz + "일" + (cz > pz ? " 👍" : "") : "") + "</div></div>";
  });
  // ⑦ 무지출 연속 신기록
  setTimeout(function () {
    try { var z = zeroRun(), b = +LS.get("pp-zbest") || 0; if (z > b) { LS.set("pp-zbest", String(z)); if (z >= 3 && b > 0) { toast("🏆 무지출 " + z + "일 연속, 신기록이에요!"); if (typeof wishBurst === "function") wishBurst(["🏆", "🌱", "✨"]); } } } catch (e) {}
  }, 5200);
  // ⑧ 오늘의 팁 "해봤어요"
  function tipDeco() {
    var c = document.querySelector("#app .tipcard"); if (!c || c.querySelector(".px-tipok")) return; var D = ls("pp-tipdone", {}) || {}, n = Object.keys(D).length;
    c.insertAdjacentHTML("beforeend", '<button class="px-tipok" data-px="tipok">' + (D[TODAY] ? "✅ 오늘 해봤어요" : "🙌 이 팁 해봤어요") + (n ? " (지금까지 " + n + "번)" : "") + "</button>");
  }
  RXK.tipok = function (v, b) { var D = ls("pp-tipdone", {}) || {}; if (D[TODAY]) { toast("오늘은 이미 해봤어요 👍"); return; } D[TODAY] = 1; lsSet("pp-tipdone", D); b.textContent = "✅ 오늘 해봤어요 (지금까지 " + Object.keys(D).length + "번)"; toast("🙌 실천이 제일 어려운데 해냈어요!"); };
  // ⑩ 아침의 무지출 다짐
  /* v543: 무지출 다짐 홈 카드 뺌 */
  RXH.pledge = function (s) {
    var h = new Date().getHours(), P = LS.get("pp-zpledge"); if (!s || !s.isCurrent) return "";
    var spentT = nowE().some(function (e) { return e.key === TODAY && xVar(e) > 0; });
    if (P === TODAY) return spentT ? "" : '<div class="px-csum">🤞 오늘 무지출 도전 중! 지금까지 0원, 잘 버티고 있어요</div>';
    if (h < 6 || h >= 12 || spentT) return "";
    return '<div class="card px-x"><div class="title">🤞 오늘 무지출 도전할래요?</div><div class="px-xsub">아침에 마음먹은 날은 그냥 지나간 날보다 훨씬 잘 지켜져요</div><div class="px-xbtns">' + rxBtn("pledge", null, "도전!", "pri") + rxBtn("pledgeno", null, "오늘은 쉬어요") + "</div></div>";
  };
  RXK.pledge = function () { LS.set("pp-zpledge", TODAY); renderApp(); toast("🤞 도전 시작! 저녁에 결과를 알려 줄게요"); };
  RXK.pledgeno = function () { LS.set("pp-zpledge", "x" + TODAY); renderApp(); };
  setTimeout(function () { try { var y = addDays(TODAY, -1); if (LS.get("pp-zpledge") === y && LS.get("pp-zpres") !== y) { LS.set("pp-zpres", y); var ok = !nowE().some(function (e) { return e.key === y && xVar(e) > 0; }); toast(ok ? "🎉 어제 무지출 다짐 성공! 말한 대로 해냈어요" : "🤞 어제 다짐은 아쉬웠지만, 마음먹은 것만으로도 덜 썼을 거예요"); } } catch (e) {} }, 4400);
  // ⑪ 숙성 끝난 위시가 있으면 홈에서도
  rxAddSec("wready", "🔔 숙성 끝난 위시", "budget", true);
  RXH.wready = function (s) {
    if (!s || !s.isCurrent) return ""; var R = ((typeof WISH !== "undefined" && WISH) || []).filter(function (w) { var x = wishState(w); return !x.done && x.ok; }); if (!R.length) return "";
    return '<div class="card px-x"><div class="title">🔔 숙성 끝난 위시 ' + R.length + "개</div><div class=\"px-xsub\">" + R.slice(0, 3).map(function (w) { return esc(w.name); }).join(", ") + (R.length > 3 ? " 외" : "") + ". 기다린 지금도 갖고 싶나요? 사도 되고, 놓아줘도 돼요</div><div class=\"px-xbtns\">" + rxBtn("gowish", null, "위시 보러 가기", "pri") + "</div></div>";
  };
  RXK.gowish = function () { go("wish"); window.scrollTo(0, 0); };
  // ⑫ 위시 넣기 전에 스스로 물어보기
  function wishAddDeco() { var n = document.getElementById("wname"); if (!n || document.getElementById("pxWq")) return; var f = n.closest(".field"); if (!f) return; f.insertAdjacentHTML("afterend", '<div id="pxWq" class="px-wsave" style="margin:-4px 2px 12px">🔁 집에 비슷한 게 있나요? 중고로도 찾아봤나요? 둘 다 "아니요"면 냉장고에 넣어요</div>'); }
  // ⑬ 챌린지 탭 맨 위 한 줄 요약
  function chSum() {
    return; /* v557: 아래 무지출 카드와 같은 말이라 뺌 */ if (st.tab !== "challenge" || document.getElementById("pxCsum")) return; var bar = document.getElementById("pxJump"); if (!bar) return;
    var t = nowE().filter(function (e) { return e.key === TODAY; }).reduce(function (a, e) { return a + xVar(e); }, 0);
    bar.insertAdjacentHTML("afterend", '<div class="px-csum" id="pxCsum">' + (t ? "오늘 " + won(t) + " 썼어요. 내일 다시 0원 도전!" : "🌱 오늘은 아직 0원, 무지출 진행 중이에요") + "</div>");
  }
  // ⑭⑮ 지름신 SOS: 60초 숨 고르기 + 질문 세 개
  var SOS_T = null;
  RXW.push(function () { return '<button class="px-retrobtn" data-px="sos">🆘 지금 너무 사고 싶어요 (60초 SOS)</button>'; });
  RXK.sos = function () {
    clearInterval(SOS_T); var n = 60;
    sheet('<div class="title" style="font-size:20px">🆘 60초만 같이 버텨요</div><p class="px-sub">사고 싶은 마음은 파도 같아서, 1분만 지나도 조금 낮아져요. 천천히 숨 쉬면서 아래 질문에 답해 봐요</p><div class="px-sos" id="sosN">60</div><div class="px-sosq">1. 이거 없으면 이번 주에 정말 곤란해요?<br>2. 한 달 뒤에도 이 물건을 쓰고 있을까요?<br>3. 이 돈이면 하루 몫으로 며칠이에요?</div><button class="px-primary" data-px="sosfr">🧊 일단 위시 냉장고에 넣기</button>' + closeBtn());
    SOS_T = setInterval(function () { n--; var e = document.getElementById("sosN"); if (!e || !document.body.classList.contains("sheet-open")) { clearInterval(SOS_T); return; } e.textContent = n > 0 ? n : "🌊"; if (n <= 0) { clearInterval(SOS_T); toast("🌊 파도가 지나갔어요. 아직도 사고 싶으면 냉장고에 넣고 숙성시켜요"); } }, 1000);
  };
  RXK.sosfr = function () { clearInterval(SOS_T); closeSheet(); setTimeout(function () { var b = document.querySelector('[data-act="wishadd"]'); if (b) b.click(); }, 300); };
  try { new MutationObserver(function () { try { tipDeco(); chSum(); } catch (e) {} }).observe(document.getElementById("app"), { childList: true }); } catch (e) {}
  try { new MutationObserver(function () { setTimeout(wishAddDeco, 50); }).observe(document.getElementById("sheet"), { childList: true }); } catch (e) {}
  rxLoop("v442", "루프 6 위시와 챌린지", [["🧊", "위시 냉장고 요약 (숙성 중 합계)", "wish"], ["📅", "위시 합계를 하루 몫 며칠치로", "wish"], ["⏱️", "위시 합계를 일한 시간으로", "wish"], ["🍃", "놓아줘서 지킨 돈", "wish"], ["📓", "퀴즈 오답 노트", "challenge"], ["🔥", "퀴즈 연속 출석", "challenge"], ["🗓️", "이번 주 무지출 주 2일 목표", "challenge"], ["🏆", "무지출 연속 신기록 축하", "challenge"], ["🙌", "오늘의 팁 해봤어요", "challenge"], ["📊", "지난달 이맘때 무지출과 비교", "challenge"], ["🤞", "아침 무지출 다짐과 다음 날 결과", "home"], ["🔔", "숙성 끝난 위시 홈 알림", "home"], ["🔁", "위시 넣기 전 스스로 묻기", "wish"], ["🌱", "챌린지 맨 위 오늘 한 줄", "challenge"], ["🆘", "지름신 SOS 60초", "wish"]]);

  // ═══ 루프 7 (v443): 분석 탭의 새 발견 (한 카드에 모아서)
  try { var l7css = document.createElement("style"); l7css.textContent =
    ".px-fd .px-fr{display:flex;gap:10px;align-items:flex-start;padding:11px 0;border-top:1px solid var(--line);font-size:14px;line-height:1.5}.px-fd .px-fr:first-of-type{border-top:0}.px-fd .px-fr>span:first-child{font-size:18px;flex:none;width:24px;text-align:center}.px-fd .px-fr>span:nth-child(2){flex:1;min-width:0}.px-fd .px-fr button{flex:none;border:0;background:none;color:var(--text3,#999);font-size:12px;padding:2px 0 2px 6px}" +
    ".px-fd .px-hero{margin:10px 0 6px;padding:12px 14px;border-radius:14px;background:var(--accent-soft);color:var(--accent-ink);font-weight:700;font-size:15px;line-height:1.5}";
    document.head.appendChild(l7css); } catch (e) {}
  function fdSum(L) { return L.reduce(function (a, e) { return a + xVar(e); }, 0); }
  function fdFinds(s) {
    var L = nowE().filter(function (e) { return xVar(e) > 0; }), F = [], t = xT(), i;
    var inR = function (a, b) { return L.filter(function (e) { return e.key >= a && e.key <= b; }); };
    // ① 이번 주 갑자기 늘어난 카테고리
    var mon = mondayOf(TODAY), W = {}, B = {}; inR(mon, TODAY).forEach(function (e) { W[e.cat] = (W[e.cat] || 0) + xVar(e); }); inR(addDays(mon, -28), addDays(mon, -1)).forEach(function (e) { B[e.cat] = (B[e.cat] || 0) + xVar(e) / 4; });
    var up = Object.keys(W).filter(function (c) { return W[c] >= 15000 && W[c] > (B[c] || 0) * 2; }).sort(function (a, b) { return W[b] - W[a]; })[0];
    if (up) F.push(["wkup", "📈", "이번 주 <b>" + esc(up) + "</b>에 " + won(W[up]) + ", 평소 한 주(" + won(Math.round((B[up] || 0) / 100) * 100) + ")의 " + (B[up] ? (Math.round(W[up] / B[up] * 10) / 10) + "배" : "처음") + "예요"]);
    // ② 요일 + 카테고리 버릇
    var from90 = addDays(TODAY, -90), DC = {}, DT = {}; inR(from90, TODAY).forEach(function (e) { var d = dow(e.key), k = d + "|" + e.cat; DC[k] = (DC[k] || 0) + xVar(e); DT[e.cat] = (DT[e.cat] || 0) + xVar(e); });
    var best = Object.keys(DC).filter(function (k) { var c = k.split("|")[1]; return DT[c] >= 30000 && DC[k] / DT[c] >= 0.4; }).sort(function (a, b) { return DC[b] - DC[a]; })[0];
    if (best) { var bp = best.split("|"); F.push(["dowcat", "📆", "<b>" + DOW[+bp[0]] + "요일</b>엔 " + esc(bp[1]) + ". 최근 3달 " + esc(bp[1]) + "의 " + Math.round(DC[best] / DT[bp[1]] * 100) + "%가 " + DOW[+bp[0]] + "요일이에요"]); }
    // ③ 무지출 다음 날 반동
    var byD = {}; inR(from90, addDays(TODAY, -1)).forEach(function (e) { byD[e.key] = (byD[e.key] || 0) + xVar(e); }); var after = [], all = [], k;
    for (k = from90; k < TODAY; k = addDays(k, 1)) { all.push(byD[k] || 0); if (!byD[addDays(k, -1)] && k > from90 && addDays(k, -1) >= from90) after.push(byD[k] || 0); }
    var avg = function (a) { return a.length ? a.reduce(function (x, y) { return x + y; }, 0) / a.length : 0; };
    if (after.length >= 4 && avg(all) > 0) { var r = avg(after) / avg(all); if (r >= 1.3) F.push(["rebound", "🎢", "무지출 다음 날엔 평소보다 <b>" + (Math.round(r * 10) / 10) + "배</b> 써요. 참은 걸 보상하는 반동이에요. 다음 날도 하루 몫 안에서!"]); else if (r <= 0.9) F.push(["rebound", "🧘", "무지출 다음 날에도 평소처럼 차분해요. 반동이 없는 건 진짜 실력이에요"]); }
    // ④ 하루 평균 결제 횟수
    var n30 = inR(addDays(TODAY, -29), TODAY).length; if (n30 >= 10) F.push(["cnt", "🧾", "최근 30일 하루 평균 <b>" + (Math.round(n30 / 30 * 10) / 10) + "번</b> 결제했어요. 결제 한 번 줄이기가 금액 줄이기보다 쉬워요"]);
    // ⑤ 3달째 늘고 있는 카테고리
    var M = [0, 1, 2].map(function (o) { var ym = xPrevYM(t.y, t.m, 3 - o), m = {}; L.forEach(function (e) { var p = keyParts(e.key); if (p.y === ym[0] && p.m === ym[1]) m[e.cat] = (m[e.cat] || 0) + xVar(e); }); return m; });
    var grow = Object.keys(M[2]).filter(function (c) { return M[0][c] > 0 && M[1][c] > M[0][c] * 1.1 && M[2][c] > M[1][c] * 1.1 && M[2][c] >= 30000; })[0];
    if (grow) F.push(["grow", "🪜", "<b>" + esc(grow) + "</b>가 3달 연속 늘었어요. " + won(M[0][grow]) + " → " + won(M[1][grow]) + " → " + won(M[2][grow])]);
    // ⑥ 고정비 1년이면
    var fx = (s.fixed || []).reduce(function (a, f) { return a + (f.sav || /적금|저축|청약|투자|연금|ISA/i.test(f.name) ? 0 : f.amount); }, 0); if (fx > 0) F.push(["fxy", "📌", "고정비는 1년이면 <b>" + won(fx * 12) + "</b>. 1만원만 줄여도 1년에 12만원이에요"]);
    // ⑦ 새로 생긴 지출
    var old = {}; inR(addDays(TODAY, -120), addDays(TODAY, -31)).forEach(function (e) { old[String(e.item || e.cat).trim()] = 1; });
    var nw = {}; inR(addDays(TODAY, -30), TODAY).forEach(function (e) { var n = String(e.item || e.cat).trim(); if (!old[n]) nw[n] = (nw[n] || 0) + xVar(e); });
    var nk = Object.keys(nw).filter(function (n) { return nw[n] >= 10000; }).sort(function (a, b) { return nw[b] - nw[a]; }).slice(0, 3);
    if (nk.length) F.push(["newsp", "🆕", "최근 한 달 새로 생긴 지출: " + nk.map(function (n) { return "<b>" + esc(n) + "</b> " + wonS(nw[n]) + "원"; }).join(", ") + ". 새 습관이 될지 한 번 봐요"]);
    // ⑧ 반복 구매 간격
    var IT = {}; inR(addDays(TODAY, -120), TODAY).forEach(function (e) { var n = String(e.item || "").trim(); if (n && n !== e.cat && e.amount >= 10000) (IT[n] = IT[n] || []).push(e.key); });
    var rep = Object.keys(IT).map(function (n) { var d = IT[n].filter(function (x, i, a) { return a.indexOf(x) === i; }).sort(); if (d.length < 3) return null; var g = 0; for (var j = 1; j < d.length; j++) { var x = d[j - 1], c = 0; while (x < d[j] && c < 200) { x = addDays(x, 1); c++; } g += c; } return [n, g / (d.length - 1), d.length]; }).filter(Boolean).sort(function (a, b) { return a[1] - b[1]; })[0];
    if (rep) F.push(["gap", "🔁", "<b>" + esc(rep[0]) + "</b>은 평균 <b>" + Math.round(rep[1]) + "일</b>마다 사요. 간격을 이틀만 늘려도 한 달에 덜 사게 돼요"]);
    // ⑨ 월급 전 1주 vs 후 1주
    try { var P = pdLoad(); if (P.day) { var c = pdCycle(); if (c && addDays(c.key, 6) < TODAY) { var bef = fdSum(inR(addDays(c.key, -7), addDays(c.key, -1))), aft = fdSum(inR(c.key, addDays(c.key, 6))); if (bef > 0 && aft > bef * 1.3) F.push(["payw", "💸", "월급 전 1주는 " + won(bef) + ", 월급 뒤 1주는 <b>" + won(aft) + "</b>. 월급 들어오면 지갑이 열려요"]); } } } catch (e) {}
    // ⑩ 올해 지금까지 vs 작년 같은 기간
    var ys = t.y + "-01-01", ly = (t.y - 1) + TODAY.slice(4), ytd = fdSum(inR(ys, TODAY)), lytd = fdSum(inR((t.y - 1) + "-01-01", ly));
    if (lytd > 0 && L.some(function (e) { return e.key < (t.y - 1) + "-02-01"; })) F.push(["ytd", "🗓️", "올해 지금까지 생활비 <b>" + won(ytd) + "</b>, 작년 이맘때보다 " + won(Math.abs(ytd - lytd)) + (ytd > lytd ? " 더 썼어요" : " 덜 썼어요 👍")]);
    // ⑪ 한 번에 쓰는 돈이 오른 카테고리
    var pv = xPrevYM(t.y, t.m, 1), U = {}; L.forEach(function (e) { var p = keyParts(e.key), w = p.y === t.y && p.m === t.m ? 1 : p.y === pv[0] && p.m === pv[1] ? 0 : -1; if (w < 0) return; var o = U[e.cat] = U[e.cat] || [[0, 0], [0, 0]]; o[w][0] += xVar(e); o[w][1]++; });
    var uc = Object.keys(U).filter(function (c) { var o = U[c]; return o[0][1] >= 4 && o[1][1] >= 3 && o[1][0] / o[1][1] > o[0][0] / o[0][1] * 1.15; })[0];
    if (uc) { var o = U[uc]; F.push(["unit", "🏷️", "<b>" + esc(uc) + "</b> 한 번에 평균 " + won(Math.round(o[0][0] / o[0][1] / 100) * 100) + " → " + won(Math.round(o[1][0] / o[1][1] / 100) * 100) + ". 횟수가 아니라 단가가 올랐어요"]); }
    return F;
  }
  RXA.push(function (s) {
    if (!s || !s.isCurrent) return ""; var H = ls("pp-fdhide", {}) || {}, F = fdFinds(s).filter(function (f) { return !H[f[0]]; }); if (!F.length) return "";
    var day = +TODAY.slice(8), hero = F[day % F.length];
    return '<div class="card px-x px-fd" id="pxFd"><div class="title">💡 새로운 발견 <small>' + F.length + '개</small></div><div class="px-hero">' + hero[1] + " " + hero[2].replace(/<[^>]+>/g, "") + "</div>" +
      F.filter(function (f) { return f !== hero; }).map(function (f) { return '<div class="px-fr"><span>' + f[1] + "</span><span>" + f[2] + '</span><button data-px="fdhide" data-v="' + f[0] + '" aria-label="이 발견 숨기기">숨기기</button></div>'; }).join("") +
      (Object.keys(H).length ? '<div class="px-fr"><span></span><span><button data-px="fdshow" style="color:var(--accent-ink);padding:0">숨긴 발견 ' + Object.keys(H).length + "개 다시 보기</button></span></div>" : "") + "</div>";
  });
  RXK.fdhide = function (v) { var H = ls("pp-fdhide", {}) || {}; H[v] = 1; lsSet("pp-fdhide", H); renderApp(); toastAction("🙈 숨겼어요. 맨 아래에서 다시 볼 수 있어요", "되돌리기", function () { var H2 = ls("pp-fdhide", {}) || {}; delete H2[v]; lsSet("pp-fdhide", H2); renderApp(); }, 4500); };
  RXK.fdshow = function () { lsSet("pp-fdhide", {}); renderApp(); };
  JUMPS.splice(1, 0, ["💡 발견", "새로운 발견"]);
  rxLoop("v443", "루프 7 분석의 새 발견", [["📈", "이번 주 갑자기 늘어난 카테고리", "analysis"], ["📆", "요일마다 버릇 (금요일엔 배달 같은)", "analysis"], ["🎢", "무지출 다음 날 반동 소비", "analysis"], ["🧾", "하루 평균 결제 횟수", "analysis"], ["🪜", "3달 연속 늘어난 카테고리", "analysis"], ["📌", "고정비 1년 합계", "analysis"], ["🆕", "최근 한 달 새로 생긴 지출", "analysis"], ["🔁", "자주 사는 것의 평균 간격", "analysis"], ["💸", "월급 전 1주와 후 1주", "analysis"], ["🗓️", "올해 지금까지, 작년 이맘때와", "analysis"], ["🏷️", "한 번에 쓰는 돈이 오른 카테고리", "analysis"], ["💡", "발견을 한 카드에 모아 보기", "analysis"], ["⭐", "매일 바뀌는 오늘의 발견 한 줄", "analysis"], ["🙈", "필요 없는 발견은 숨기기", "analysis"], ["🧭", "바로가기에 발견 추가", "analysis"]]);

  // ═══ 루프 8 (v444): 안정성과 접근성
  try { var l8css = document.createElement("style"); l8css.textContent =
    "button,a,[role=button],input,select,label{touch-action:manipulation}" +
    "button:focus-visible,[role=button]:focus-visible,summary:focus-visible{outline:3px solid var(--accent,#3182f6)!important;outline-offset:2px;border-radius:8px}" +
    ".px-fd .px-fr button,.px-link{position:relative}.px-fd .px-fr button::before{content:\"\";position:absolute;inset:-12px -8px}" +
    ".px-qx button{max-width:180px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}" +
    "@media (prefers-contrast: more){:root{--text2:#3a3f47;--text3:#555b64}.px-xsub,.px-sub,.px-hint,small{color:var(--text)!important}}" +
    ".px-off{position:fixed;left:50%;top:calc(8px + env(safe-area-inset-top, 0px));transform:translateX(-50%);z-index:9500;padding:7px 14px;border-radius:999px;background:#3a3f47;color:#fff;font-size:12.5px;font-weight:700;box-shadow:0 4px 14px rgba(0,0,0,.2)}" +
    ".px-chk li{margin:6px 0;font-size:14px;line-height:1.5}.px-chk ul{padding-left:18px;margin:8px 0}";
    document.head.appendChild(l8css); } catch (e) {}
  // ① 저장 공간
  function lsSize() { var n = 0; try { for (var i = 0; i < localStorage.length; i++) { var k = localStorage.key(i); n += k.length + (localStorage.getItem(k) || "").length; } } catch (e) {} return n * 2; }
  setTimeout(function () { try { var b = lsSize(); if (b > 4.2e6 && LS.get("pp-lswarn") !== TODAY) { LS.set("pp-lswarn", TODAY); toastAction("💾 이 폰에 저장 공간이 거의 찼어요 (" + (Math.round(b / 1e5) / 10) + "MB). 백업해 두면 안심이에요", "백업", function () { backupSheet(); }, 8000); } } catch (e) {} }, 6000);
  // ② 예상 못 한 오류가 나면 한 번만 부드럽게 알려요
  var ERR_N = 0;
  window.addEventListener("error", function (ev) { try { var f = String(ev.filename || ""); if (!/pinch-pennies|localhost|plus\.js|town\.js|index\.html|\/$/.test(f) || ERR_N++) return; setTimeout(function () { toastAction("😵 화면에 작은 문제가 생겼어요. 기록은 안전해요", "새로고침", function () { location.reload(); }, 7000); }, 300); } catch (e) {} });
  // ③ 오프라인 표시
  function offBar() { var e = document.getElementById("pxOff"); if (navigator.onLine) { if (e) e.remove(); return; } if (!e) { e = document.createElement("div"); e.id = "pxOff"; e.className = "px-off"; e.textContent = "📴 오프라인이에요. 기록은 그대로 저장돼요"; document.body.appendChild(e); setTimeout(function () { if (e.parentNode) e.style.opacity = ".85"; }, 4000); } }
  window.addEventListener("online", function () { offBar(); toast("📶 다시 연결됐어요"); }); window.addEventListener("offline", offBar); setTimeout(offBar, 1000);
  // ④ 앱 아이콘 배지 (숙성 끝난 위시 수, 지원하는 폰만)
  function appBadge() { try { if (!navigator.setAppBadge) return; var n = ((typeof WISH !== "undefined" && WISH) || []).filter(function (w) { var x = wishState(w); return !x.done && x.ok; }).length; if (n) navigator.setAppBadge(n).catch(function () {}); else if (navigator.clearAppBadge) navigator.clearAppBadge().catch(function () {}); } catch (e) {} }
  // ⑨ 알림(토스트)은 눌러서 바로 닫기
  document.addEventListener("click", function (ev) { var t = ev.target.closest && ev.target.closest("#toast"); if (!t || ev.target.closest("button")) return; t.classList.remove("on"); });
  // ⑩ 빠른 기록에 적던 내용은 탭을 옮겨도 남아요
  var QDRAFT = { a: "", i: "" };
  document.addEventListener("input", function (ev) { if (!ev.target) return; if (ev.target.id === "pxAmt") QDRAFT.a = ev.target.value; else if (ev.target.id === "pxItem") QDRAFT.i = ev.target.value; });
  document.addEventListener("click", function (ev) { if (ev.target.closest && ev.target.closest('[data-px="qadd"]')) setTimeout(function () { var A = document.getElementById("pxAmt"); if (A && !A.value) QDRAFT = { a: "", i: "" }; }, 400); }, true);
  function qRestore() { var A = document.getElementById("pxAmt"), I = document.getElementById("pxItem"); if (A && !A.value && QDRAFT.a) { A.value = QDRAFT.a; amtRead(); var x = document.getElementById("pxAmtX"); if (x) x.classList.add("on"); } if (I && !I.value && QDRAFT.i) I.value = QDRAFT.i; }
  var _amtx = RXK.amtx; RXK.amtx = function () { QDRAFT.a = ""; _amtx(); };
  // ⑧ 데이터 점검
  RXK.dcheck = function () {
    var L = ENTRIES, fut = L.filter(function (e) { return e.key > TODAY && !e.synth && !e.fut; }).length, zero = L.filter(function (e) { return !e.synth && !(e.amount > 0); }).length, big = L.filter(function (e) { return !e.synth && e.amount >= 5000000; }).length, D = {}, dup = 0;
    L.forEach(function (e) { if (e.synth) return; var k = e.key + "|" + e.amount + "|" + String(e.item || "").trim(); D[k] = (D[k] || 0) + 1; }); Object.keys(D).forEach(function (k) { if (D[k] > 1) dup += D[k] - 1; });
    var b = lsSize(), at = +(LS.get("pp-backup-at") || 0), items = [];
    items.push((fut ? "⚠️ 오늘보다 미래 날짜 기록 " + fut + "건" : "✅ 미래 날짜 기록 없음"));
    items.push((zero ? "⚠️ 금액이 0원인 기록 " + zero + "건" : "✅ 0원 기록 없음"));
    items.push((big ? "⚠️ 500만원 넘는 기록 " + big + "건 (0을 더 누르지 않았는지)" : "✅ 너무 큰 금액 없음"));
    items.push((dup ? "🤔 같은 날, 같은 금액, 같은 내용 " + dup + "건 (진짜 두 번 샀으면 괜찮아요)" : "✅ 겹치는 기록 없음"));
    items.push("💾 이 폰에 쓰는 공간 " + (b < 1e6 ? Math.round(b / 1024) + "KB" : Math.round(b / 1e4) / 100 + "MB") + (b > 4e6 ? " (거의 참)" : ""));
    items.push(at ? "📝 마지막 백업 " + (bkAgo(at) ? bkAgo(at) + "일 전" : "오늘") : "📝 아직 백업한 적이 없어요");
    sheet('<div class="title" style="font-size:20px">🩺 데이터 점검</div><p class="px-sub">기록 ' + L.filter(function (e) { return !e.synth; }).length + "건을 훑어봤어요. 고칠 건 내역에서 눌러서 고쳐요</p><div class=\"px-gd px-chk\"><ul>" + items.map(function (x) { return "<li>" + x + "</li>"; }).join("") + "</ul></div>" + (dup ? rxBtn("dckgo", null, "🧾 내역 보러 가기", "px-ghost") : "") + closeBtn());
  };
  RXK.dckgo = function () { closeSheet(); go("history"); window.scrollTo(0, 0); };
  RXS.push(function () { return '<button class="rowbtn" data-px="dcheck">🩺 데이터 점검</button>'; });
  // ⑬ 최신 버전 받기
  RXK.upchk = function () { toast("🔎 최신 버전을 찾는 중…"); try { navigator.serviceWorker.getRegistration().then(function (g) { return g ? g.update() : 0; }).catch(function () {}); } catch (e) {}
    fetch("sw.js?v=" + Date.now(), { cache: "no-store" }).then(function (r) { return r.text(); }).then(function (t) { var m = String(t).match(/pinch-pennies-(v\d+)/); if (m && m[1] !== window.PP_VER && +m[1].slice(1) > +String(window.PP_VER).slice(1)) { toastAction("✨ " + m[1] + "가 나왔어요", "지금 받기", function () { location.reload(); }, 8000); } else toast("👍 지금이 최신이에요 (" + window.PP_VER + ")"); }).catch(function () { toast("📴 인터넷이 연결되면 다시 해 봐요"); }); };
  RXS.push(function () { return '<button class="rowbtn" data-px="upchk">🔄 최신 버전 확인 <span class="px-bk">지금 ' + esc(window.PP_VER || "") + "</span></button>"; });
  // ⑭ 큰 숫자를 꾹 누르면 금액 가리기 (화면 캡처할 때)
  var PV_T = null;
  document.addEventListener("pointerdown", function (ev) { var b = ev.target.closest && ev.target.closest("#app .big.cheerable"); if (!b) return; clearTimeout(PV_T); PV_T = setTimeout(function () { PV_T = "done"; privSet(!privOn()); }, 650); });
  ["pointerup", "pointercancel", "pointerleave"].forEach(function (t) { document.addEventListener(t, function () { if (PV_T !== "done") clearTimeout(PV_T); }); });
  document.addEventListener("click", function (ev) { if (PV_T === "done" && ev.target.closest && ev.target.closest("#app .big.cheerable")) { PV_T = null; ev.stopImmediatePropagation(); ev.preventDefault(); } }, true);
  try { new MutationObserver(function () { try { qRestore(); appBadge(); } catch (e) {} }).observe(document.getElementById("app"), { childList: true }); } catch (e) {}
  rxLoop("v444", "루프 8 안정성과 접근성", [["💾", "저장 공간이 거의 차면 알려줘요", "set"], ["😵", "화면 오류가 나면 부드럽게 안내", "home"], ["📴", "오프라인 표시", "home"], ["🔴", "앱 아이콘에 숙성 끝난 위시 수 (지원 폰)", "wish"], ["👆", "단추 두 번 눌러도 화면 확대 안 돼요", "home"], ["⌨️", "키보드로 쓸 때 초점 테두리", "home"], ["🎯", "작은 숨기기 단추 누르기 쉽게", "analysis"], ["🩺", "데이터 점검 (미래 날짜, 0원, 겹침, 공간)", "set"], ["👋", "알림은 눌러서 바로 닫기", "home"], ["✍️", "적던 기록은 탭을 옮겨도 남아요", "home"], ["✂️", "긴 내용 칩은 말줄임", "home"], ["🔆", "고대비 설정이면 글씨를 더 진하게", "home"], ["🔄", "설정에서 최신 버전 확인", "set"], ["🙈", "큰 숫자를 꾹 누르면 금액 가리기", "home"], ["🧾", "점검에서 바로 내역으로", "set"]]);

  // ═══ 루프 9 (v445): 사회초년생 돈 건강검진
  try { var l9css = document.createElement("style"); l9css.textContent =
    ".px-hc .px-score{display:flex;align-items:baseline;gap:8px;margin:6px 0 4px}.px-hc .px-score b{font-size:34px;font-weight:800}.px-hc .px-score small{color:var(--text2);font-size:13px}" +
    ".px-wf{margin:12px 0}.px-wf div{display:flex;align-items:center;gap:8px;margin:7px 0;font-size:13.5px}.px-wf span{width:76px;flex:none;color:var(--text2)}.px-wf i{display:block;height:22px;border-radius:6px;min-width:4px}.px-wf b{flex:none;font-variant-numeric:tabular-nums}";
    document.head.appendChild(l9css); } catch (e) {}
  function incOf() { return (SET.profile && +SET.profile.income) || 0; }
  function fxMatch(s, re) { return (s.fixed || []).filter(function (f) { return re.test(f.name); }).reduce(function (a, f) { return a + f.amount; }, 0); }
  function catMon(re, days) { var from = addDays(TODAY, -(days || 30)); return nowE().filter(function (e) { return e.key >= from && re.test((e.cat || "") + " " + (e.item || "")); }).reduce(function (a, e) { return a + xVar(e); }, 0); }
  function svGoal() { var v = +LS.get("pp-svgoal"); return v >= 10 && v <= 70 ? v : 30; }
  function hcRows(s) {
    var inc = incOf(), R = [];
    var rent = fxMatch(s, /월세|관리비|주거/); if (inc && rent) { var p = Math.round(rent / inc * 100); R.push([p <= 30, "🏠", "주거비 월급의 " + p + "%", p <= 30 ? "30% 안이라 건강해요" : "30%를 넘으면 다른 데서 숨이 막혀요. 다음 집을 구할 때 기준으로 기억해요"]); }
    var tel = fxMatch(s, /통신|휴대폰|핸드폰|폰 요금|요금제/); if (tel) R.push([tel <= 55000, "📱", "통신비 한 달 " + won(tel), tel <= 55000 ? "적당해요" : "같은 통신망의 월 3만원대 알뜰폰 요금제로 바꾸면 한 달 " + wonS(Math.round((tel - 30000) / 1000) * 1000) + "원, 1년이면 " + won(Math.round((tel - 30000) * 12 / 10000) * 10000) + "쯤 아낄 수 있어요"]);
    var ins = fxMatch(s, /보험/); if (inc && ins) { var q = Math.round(ins / inc * 100); R.push([q <= 10, "🛡️", "보험료 월급의 " + q + "%", q <= 10 ? "10% 안이에요" : "보험료는 월급의 10% 안쪽을 많이 권해요. 겹치는 보장이 없는지 한 번 봐요"]); }
    var pd = pdLoad().day; if (pd) { var early = (s.fixed || []).filter(function (f) { return f.day && f.day < pd && f.day > pd - 10; }); if (early.length >= 2) R.push([false, "📆", "월급 전에 나가는 자동이체 " + early.length + "개", early.slice(0, 3).map(function (f) { return esc(f.name); }).join(", ") + "는 월급날(" + pd + "일) 바로 다음 날로 옮기면 통장이 덜 아슬아슬해요"]); else R.push([true, "📆", "자동이체 날짜", "월급 뒤에 잘 몰려 있어요"]); }
    var gift = catMon(/경조|축의|조의|부조/, 365); if (gift) R.push([gift <= inc * 1.2 || !inc, "💐", "1년 경조사비 " + won(gift), "봄, 가을에 몰려요. 1년에 한 번 나가는 돈에 적어 두면 매달 나눠 준비돼요"]);
    var lunch = catMon(/식사|점심/, 30); if (lunch >= 100000) { var box = 22 * 4500; R.push([lunch < 180000, "🍱", "점심 한 달 " + won(lunch), "일주일에 두 번만 도시락이면 한 달에 " + won(Math.max(0, Math.round((lunch / 22 - 4500) * 8 / 1000) * 1000)) + "쯤 아껴요"]); }
    var tr = catMon(/교통|택시|버스|지하철/, 30); if (tr >= 60000) { var taxi = catMon(/택시/, 30); R.push([taxi < tr * 0.4, "🚇", "교통비 한 달 " + won(tr), taxi >= tr * 0.4 ? "택시가 " + won(taxi) + "으로 절반 가까이예요. 출퇴근은 정기권이나 교통비 할인 카드를 알아봐요" : "대중교통 위주라 좋아요. 정기권이나 할인 카드도 알아봐요"]); }
    var cafe = catMon(/카페|커피/, 30); if (cafe >= 30000) { var m = cafe, it = Math.floor(m * 0.035 * 78 / 12), net = m * 12 + it - Math.floor(it * 0.154); R.push([cafe < 60000, "☕", "카페 한 달 " + won(cafe), "이 돈을 1년 적금(연 3.5%)에 넣으면 만기 " + won(Math.round(net / 1000) * 1000) + "이에요"]); }
    if (inc && s.elapsed >= 5) { var pj = s.elapsed > 0 ? s.variable / s.elapsed * s.days : s.variable, fxAll = (s.fixed || []).reduce(function (a2, f) { return a2 + f.amount; }, 0), spent = pj + Math.max(fxAll, s.fixedSpend || 0), sv = Math.round((inc - spent) / inc * 100), g = svGoal(); R.push([sv >= g, "🐷", "이 속도면 월말에 월급의 " + Math.max(0, sv) + "% 남아요", sv >= g ? "목표 " + g + "%를 넘었어요!" : "목표 " + g + "%까지 " + won(Math.round(inc * (g - sv) / 100 / 1000) * 1000) + " 남았어요"]); }
    return R;
  }
  RXA.unshift(function (s) {
    if (!s || !s.isCurrent) return ""; var inc = incOf(), R = hcRows(s);
    if (!inc) return ""; /* v543: 비었을 땐 숨김 */ if (!inc) return '<div class="card px-x"><div class="title">🩺 내 돈 건강검진</div><div class="px-xsub">월 실수령액을 적으면 주거비, 보험료, 저축률까지 월급 기준으로 진단해 드려요</div><div class="px-xbtns">' + rxBtn("pdset", null, "💼 실수령 적기", "pri") + "</div></div>";
    if (!R.length) return ""; var ok = R.filter(function (x) { return x[0]; }).length, sc = Math.round(ok / R.length * 100);
    return '<div class="card px-x px-hc" id="pxHc"><div class="title">🩺 내 돈 건강검진 <small>' + R.length + '가지 확인</small></div><div class="px-score"><b>' + sc + "점</b><small>" + (sc >= 80 ? "아주 건강해요" : sc >= 50 ? "조금만 손보면 돼요" : "같이 하나씩 고쳐 봐요") + "</small></div>" +
      R.map(function (x) { return '<div class="px-fr"><span>' + (x[0] ? "✅" : "⚠️") + "</span><span>" + x[1] + " <b>" + x[2] + "</b><br><small style=\"color:var(--text2)\">" + x[3] + "</small></span></div>"; }).join("") +
      '<div class="px-xbtns">' + rxBtn("mmap", null, "🗺️ 내 돈 지도", "pri") + rxBtn("road", null, "🧭 첫 1년 로드맵") + "</div></div>";
  });
  try { document.head.appendChild(Object.assign(document.createElement("style"), { textContent: ".px-hc .px-fr{display:flex;gap:10px;align-items:flex-start;padding:10px 0;border-top:1px solid var(--line);font-size:14px;line-height:1.5}.px-hc .px-fr>span:first-child{flex:none}" })); } catch (e) {}
  // 돈 지도: 실수령 → 고정비 → 생활비 → 남는 돈
  RXK.mmap = function () {
    var s = window.PP_LAST_S, inc = incOf(); if (!s || !inc) return; var fx = s.fixedSpend || 0, v = s.variable, left = inc - fx - v, mx = inc;
    var row = function (n, a, c) { return "<div><span>" + n + '</span><i style="width:' + Math.max(1, Math.abs(a) / mx * 62) + "%;background:" + c + '"></i><b>' + (a < 0 ? "-" : "") + won(Math.abs(a)) + "</b></div>"; };
    sheet('<div class="title" style="font-size:20px">🗺️ 내 돈 지도 <small style="font-size:13px;color:var(--text2)">' + s.m + "월</small></div><p class=\"px-sub\">월급이 어디로 흘러가는지 한눈에 봐요</p><div class=\"px-wf\">" + row("💼 실수령", inc, "var(--accent,#3182f6)") + row("📌 고정비", fx, "#f59e0b") + row("🛒 생활비", v, "#ef4444") + row(left >= 0 ? "🐷 남는 돈" : "😰 모자란 돈", left, left >= 0 ? "#22c55e" : "#991b1b") + '</div><p class="px-sub">' + (left >= 0 ? "지금 속도면 월급의 " + Math.round(left / inc * 100) + "%가 남아요. 월말에 남은 돈은 비상금이나 목표로 옮겨요" : "월급보다 더 쓰고 있어요. 고정비부터 하나 줄이는 게 제일 빨라요") + "</p>" + closeBtn());
  };
  // 첫 1년 로드맵
  RXK.road = function () {
    sheet('<div class="title" style="font-size:20px">🧭 사회초년생 첫 1년 로드맵</div><p class="px-sub">한 번에 다 하려 하지 말고, 석 달에 하나씩</p>' +
      '<div class="px-gd"><b>1~3개월: 기록하고 쪼개기</b><p>지출을 매일 적고, 생활비 통장을 따로 만들어요. 첫 달 지출이 다음 달 예산의 기준이 돼요</p></div>' +
      '<div class="px-gd"><b>4~6개월: 비상금 1달치</b><p>생활비 한 달치를 파킹통장에 먼저 모아요. 이게 있어야 급할 때 카드 할부나 대출을 안 써요</p></div>' +
      '<div class="px-gd"><b>7~9개월: 선저축 자동이체</b><p>월급 다음 날 적금 자동이체를 걸어요. 처음엔 월급의 20%로 시작해서 석 달마다 5%씩 올려요</p></div>' +
      '<div class="px-gd"><b>10~12개월: 비상금 3달치, 다음 목표</b><p>비상금 3달치를 채우고 연금, 청약, 투자 공부를 시작해요. 연말정산 전에 체크카드 비중도 확인해요</p></div>' + closeBtn());
  };
  // 매달 초 돈 체크업
  rxAddSec("mcheck", "🗒️ 매달 초 돈 체크업", "budget", true);
  RXH.mcheck = function (s) {
    if (!s || !s.isCurrent || keyParts(TODAY).d > 3 || LS.get("pp-mcheck") === TODAY.slice(0, 7)) return "";
    return '<div class="card px-x"><div class="title">🗒️ 새 달 돈 체크업 <small>5분</small></div><div class="px-xsub">① 분석 탭에서 지난달 돌아보기<br>② 고정비에 바뀐 게 없는지 확인<br>③ 이번 달 예산 정하기<br>④ 백업 한 번</div><div class="px-xbtns">' + rxBtn("mcgo", null, "지난달 보기", "pri") + rxBtn("mcdone", null, "다 했어요") + "</div></div>";
  };
  RXU.mcheck = function (parts) { return !!parts.mcheck; };
  RXK.mcgo = function () { var b = document.querySelector('[data-mk="prev"], .mprev'); go("analysis"); window.scrollTo(0, 0); toast("👀 위의 달 단추로 지난달을 골라 봐요"); };
  RXK.mcdone = function () { LS.set("pp-mcheck", TODAY.slice(0, 7)); renderApp(); toast("✅ 이번 달 준비 끝! 든든하게 시작해요"); };
  // 저축률 목표
  RXS.push(function () { return '<button class="rowbtn" data-px="svgoal">🐷 저축률 목표: 월급의 ' + svGoal() + "%</button>"; });
  RXK.svgoal = function (v, b) { var n = { 10: 20, 20: 30, 30: 40, 40: 50, 50: 10 }[svGoal()] || 30; LS.set("pp-svgoal", String(n)); b.textContent = "🐷 저축률 목표: 월급의 " + n + "%"; toast("🐷 월급의 " + n + "%를 남기는 걸 목표로 할게요"); };
  /* v543: 건강검진 바로가기 뺌 */
  rxLoop("v445", "루프 9 사회초년생 돈 건강검진", [["🩺", "분석 맨 위 내 돈 건강검진 카드", "analysis"], ["💯", "건강검진 점수", "analysis"], ["🏠", "주거비가 월급의 몇 %인지", "analysis"], ["📱", "통신비 진단과 알뜰폰 팁", "analysis"], ["🛡️", "보험료 비율 진단", "analysis"], ["📆", "월급 전에 나가는 자동이체 찾기", "analysis"], ["💐", "1년 경조사비", "analysis"], ["🍱", "점심값과 도시락 이틀", "analysis"], ["🚇", "교통비와 택시 비중", "analysis"], ["☕", "카페값을 적금에 넣으면", "analysis"], ["🐷", "저축률 목표 설정", "set"], ["🗺️", "내 돈 지도 (월급이 흘러가는 길)", "analysis"], ["🧭", "사회초년생 첫 1년 로드맵", "analysis"], ["🗒️", "매달 초 돈 체크업 카드", "home"], ["💼", "실수령이 없으면 적으라고 안내", "analysis"]]);

  // ═══ 루프 10 (v446): 돈 심리와 습관
  try { var l10css = document.createElement("style"); l10css.textContent =
    ".px-sat{display:flex;gap:6px;margin-top:10px}.px-sat button{flex:1;border:0;border-radius:12px;background:var(--fill);color:var(--text);padding:10px 0;font-size:14px;font-weight:700}" +
    ".px-scale{display:flex;gap:6px;margin-top:10px}.px-scale button{flex:1;border:0;border-radius:12px;background:var(--fill);padding:9px 0;font-size:20px}" +
    ".px-joy{display:flex;gap:6px;margin-top:10px}.px-joy input{flex:1;min-width:0;border:0;border-radius:12px;background:rgba(255,255,255,.14);color:inherit;padding:10px 12px;font-size:14px}.px-joy input::placeholder{color:#b9c4e6}.px-joy button{border:0;border-radius:12px;background:#eef2ff;color:#1f2a44;font-weight:800;padding:0 14px}" +
    ".px-ckin{margin:0 0 12px;font-size:13px;color:var(--text2);text-align:center}";
    document.head.appendChild(l10css); } catch (e) {}
  // ①~④ 산 지 3일 지난 큰 지출, 지금 생각하면? (만족, 후회 분석)
  function satLoad() { return ls("pp-sat", {}) || {}; }
  function satNext() { var S = satLoad(), a = addDays(TODAY, -14), b = addDays(TODAY, -3); return nowE().filter(function (e) { return e.key >= a && e.key <= b && xVar(e) >= 30000 && S[e.key + "|" + e.raw] == null && !/고정|월세|관리비|보험|통신/.test(e.cat) && !CARE_CAT.test(e.cat || "") && !/약국|병원|진료|축의|조의|부의|선물|부모님/.test(e.item || ""); }).sort(function (x, y) { return y.amount - x.amount; })[0]; }
  rxAddSec("sat", "🤔 그때 산 것, 지금은?", "budget", true);
  RXH.sat = function (s) {
    if (!s || !s.isCurrent) return ""; var e = satNext(); if (!e) return "";
    return '<div class="card px-x"><div class="title">🤔 그때 산 것, 지금은?</div><div class="px-xsub" style="color:var(--text)">' + keyParts(e.key).m + "월 " + keyParts(e.key).d + "일에 산 <b>" + esc(dispName(e)) + "</b> " + won(e.amount) + '. 며칠 지나 다시 보면 진짜 마음이 보여요</div><div class="px-sat">' + rxBtn("sat", e.key + "|" + e.raw + "|1", "😊 만족해요") + rxBtn("sat", e.key + "|" + e.raw + "|0", "😐 그냥요") + rxBtn("sat", e.key + "|" + e.raw + "|-1", "😣 후회해요") + "</div></div>";
  };
  RXK.sat = function (v) { var i = v.lastIndexOf("|"), S = satLoad(); S[v.slice(0, i)] = +v.slice(i + 1); lsSet("pp-sat", S); renderApp(); toast({ "1": "😊 잘 산 거예요. 이런 지출은 아까워하지 않아도 돼요", "0": "😐 그런 것도 있죠. 다음엔 냉장고에 며칠 넣어 봐요", "-1": "😣 솔직해서 멋져요. 이 느낌이 다음 지름을 막아 줄 거예요" }[v.slice(i + 1)]); };
  RXA.push(function (s) {
    var S = satLoad(), ids = Object.keys(S); if (ids.length < 3) return ""; var E = {}; nowE().forEach(function (e) { E[e.key + "|" + e.raw] = e; });
    var g = 0, b = 0, gs = 0, bs = 0, BC = {}, top = []; ids.forEach(function (id) { var e = E[id]; if (!e) return; if (S[id] > 0) { g++; gs += e.amount; top.push(e); } else if (S[id] < 0) { b++; bs += e.amount; BC[e.cat] = (BC[e.cat] || 0) + e.amount; } });
    if (g + b < 2) return ""; var bc = Object.keys(BC).sort(function (x, y) { return BC[y] - BC[x]; })[0]; top.sort(function (x, y) { return y.amount - x.amount; });
    return '<div class="card px-x"><div class="title">🤔 만족한 지출, 후회한 지출 <small>' + (g + b) + '개 돌아봄</small></div><div class="px-xbig">만족 ' + Math.round(g / (g + b) * 100) + '%</div><div class="px-bar2"><i style="width:' + Math.round(g / (g + b) * 100) + '%;background:#22c55e"></i><i style="flex:1;background:#ef4444;opacity:.7"></i></div><div class="px-xsub">😊 ' + won(gs) + ", 😣 " + won(bs) + (bc ? ". 후회는 <b>" + esc(bc) + "</b>에서 가장 많아요. 여기서 살 땐 하루만 기다려요" : "") + (top.length ? "<br>가장 만족한 것: " + top.slice(0, 3).map(function (e) { return esc(dispName(e)); }).join(", ") : "") + "</div></div>";
  });
  // ⑤⑪ 밤 마감 카드: 무지출이면 0원 선물 추천과 0원 행복 한 줄
  var ZGIFT = ["🚶 좋아하는 길로 20분 산책", "📚 도서관에서 책 한 권", "🛁 따뜻한 물로 오래 샤워", "🎧 좋아하는 앨범 처음부터 끝까지", "📞 보고 싶은 사람에게 전화", "🍳 냉장고 재료로 요리", "🧘 스트레칭 10분", "📝 오늘 잘한 일 세 가지 적기"];
  var _nt = RXH.night;
  RXH.night = function (s) {
    var h = _nt(s); if (!h) return h; var z = !nowE().some(function (e) { return e.key === TODAY && xVar(e) > 0; }); if (!z) return h;
    var J = ls("pp-joy", {}) || {}, g = ZGIFT[+TODAY.slice(8) % ZGIFT.length];
    return h.replace(/<\/p><\/div>$/, "<br><small>🎁 오늘의 0원 선물: " + g + "</small></p>" + (J[TODAY] ? '<p><small>📔 ' + esc(J[TODAY]) + "</small></p>" : '<div class="px-joy"><input id="pxJoy" maxlength="40" placeholder="0원으로 좋았던 것 한 줄"><button data-px="joy">저장</button></div>') + "</div>");
  };
  RXK.joy = function () { var v = ((document.getElementById("pxJoy") || {}).value || "").trim(); if (!v) { toast("한 줄만 적어 주세요"); return; } var J = ls("pp-joy", {}) || {}; J[TODAY] = v.slice(0, 40); lsSet("pp-joy", J); renderApp(); toast("📔 0원 행복 노트에 적었어요"); };
  // ⑫ 0원 행복 노트
  RXA.push(function () { var J = ls("pp-joy", {}) || {}, ks = Object.keys(J).sort().reverse(); if (!ks.length) return ""; return '<div class="card px-x"><div class="title">📔 0원 행복 노트 <small>' + ks.length + "줄</small></div><div class=\"px-xsub\" style=\"color:var(--text)\">" + ks.slice(0, 5).map(function (k) { return "<b>" + keyParts(k).m + "/" + keyParts(k).d + "</b> " + esc(J[k]); }).join("<br>") + "</div></div>"; });
  // ⑥ 이번 주 스트레스 지출이 두 번 넘으면
  rxAddSec("care", "🫂 나를 돌보는 시간", "budget", true);
  RXH.care = function (s) {
    if (!s || !s.isCurrent || LS.get("pp-care") === mondayOf(TODAY)) return ""; var W = whyLoad(), mon = mondayOf(TODAY), n = 0, a = 0;
    nowE().forEach(function (e) { if (e.key >= mon && W[e.key + "|" + e.raw] === "stress") { n++; a += e.amount; } }); if (n < 2) return "";
    return '<div class="card px-x"><div class="title">🫂 이번 주 많이 힘들었죠</div><div class="px-xsub">스트레스로 ' + n + "번, " + won(a) + " 썼어요. 돈을 아끼는 것보다 지금은 쉬는 게 먼저예요. 오늘은 일찍 자고, 내일 아침에 10분만 걸어 봐요</div><div class=\"px-xbtns\">" + rxBtn("careok", null, "고마워요") + "</div></div>";
  };
  RXK.careok = function () { LS.set("pp-care", mondayOf(TODAY)); renderApp(); };
  // ⑦ 하루 몫 두 배를 넘겼을 때 다독이기
  var _lt2 = window.ppxLeftTxt;
  window.ppxLeftTxt = function (k) { var t = _lt2(k), s = window.PP_LAST_S; if (s && s.budget && s.perDay > 0 && k === TODAY && s.todayVar >= s.perDay * 2 && LS.get("pp-over2") !== TODAY) { LS.set("pp-over2", TODAY); setTimeout(function () { if (Date.now() - (window.__ANGT || 0) < 9000) return; toast("🫶 그럴 수 있는 날이에요. 남은 날로 골고루 나누면 돼요. 자책은 금지!"); }, 5600); } return t; };
  // ⑧ 앱 체크인 연속일
  (function () { try { var C = ls("pp-ckin", {}) || {}; if (C.d !== TODAY) { C.n = C.d === addDays(TODAY, -1) ? (C.n || 0) + 1 : 1; C.d = TODAY; lsSet("pp-ckin", C); if (C.n === 7 || C.n === 30 || C.n === 100) setTimeout(function () { toast("📒 " + C.n + "일 연속 체크인! 돈을 들여다보는 습관이 생겼어요"); if (typeof wishBurst === "function") wishBurst(["📒", "✨", "🔥"]); }, 6000); } } catch (e) {} })();
  // ⑨ 기록 습관 신호
  var CUES = [["coffee", "☕ 커피 마신 뒤"], ["lunch", "🍚 점심 먹고 나서"], ["commute", "🚇 퇴근길 지하철에서"], ["bed", "🛏️ 자기 전 침대에서"]];
  function cueOf() { var c = LS.get("pp-cue"); return CUES.filter(function (x) { return x[0] === c; })[0]; }
  RXS.push(function () { var c = cueOf(); return '<button class="rowbtn" data-px="cue">🔗 기록 습관 신호: ' + (c ? c[1] : "정하기") + "</button>"; });
  RXK.cue = function () { sheet('<div class="title" style="font-size:20px">🔗 언제 기록할까요?</div><p class="px-sub">"~하고 나서 기록"처럼 이미 하는 일에 붙이면 습관이 훨씬 잘 붙어요</p><div class="px-fixc">' + CUES.map(function (c) { return '<button data-px="cueset" data-v="' + c[0] + '" style="display:block;padding:14px;font-size:15px;font-weight:700">' + c[1] + " 기록하기</button>"; }).join("") + "</div>" + closeBtn()); };
  RXK.cueset = function (v) { LS.set("pp-cue", v); closeSheet(); renderApp(); toast("🔗 " + cueOf()[1] + " 기록하기, 약속!"); };
  function ckinLine() { if (st.tab !== "home" || document.getElementById("pxCk")) return; var q = document.querySelector("#app .px-quick"); if (!q) return; var C = ls("pp-ckin", {}) || {}, c = cueOf(); if (!c && (C.n || 0) < 2) return; q.insertAdjacentHTML("beforebegin", '<div class="px-ckin" id="pxCk">' + ((C.n || 0) >= 2 ? "📒 " + C.n + "일 연속 체크인" : "") + (c && (C.n || 0) >= 2 ? ", " : "") + (c ? c[1] + " 기록하기" : "") + "</div>"); }
  // ⑩ 또래 비교에 한 줄
  function peerDeco() { var c = document.querySelector("#app .peercard"); if (!c || c.querySelector(".px-peer")) return; c.insertAdjacentHTML("beforeend", '<div class="px-peer px-hint">🙂 또래는 참고만 해요. 진짜 비교 상대는 지난달의 나예요</div>'); }
  // ⑬⑭ 일요일 밤 돈 걱정 체크 (1~5) + 추세
  rxAddSec("worry", "🌡️ 돈 걱정 온도", "budget", true);
  RXH.worry = function (s) { var d = dow(TODAY), W = ls("pp-worry", {}) || {}; if (!s || !s.isCurrent || !(d === 0 || d === 1 && new Date().getHours() < 12) || W[mondayOf(addDays(TODAY, d === 0 ? -6 : 0))] != null) return ""; return '<div class="card px-x"><div class="title">🌡️ 이번 주 돈 걱정 온도</div><div class="px-xsub">1은 마음 편함, 5는 잠이 안 올 만큼. 매주 적으면 걱정이 줄어드는 게 보여요</div><div class="px-scale">' + [1, 2, 3, 4, 5].map(function (n) { return rxBtn("worry", n, ["😌", "🙂", "😐", "😟", "😫"][n - 1]); }).join("") + "</div></div>"; };
  RXK.worry = function (v) { var d = dow(TODAY), W = ls("pp-worry", {}) || {}; W[mondayOf(addDays(TODAY, d === 0 ? -6 : 0))] = +v; lsSet("pp-worry", W); renderApp(); toast(+v >= 4 ? "🫂 적은 것만으로도 반은 정리됐어요. 분석 탭 건강검진부터 같이 봐요" : "🙂 기록했어요. 이 온도를 계속 지켜요"); };
  RXA.push(function () { var W = ls("pp-worry", {}) || {}, ks = Object.keys(W).sort(); if (ks.length < 2) return ""; var L = ks.slice(-6); return '<div class="card px-x"><div class="title">🌡️ 돈 걱정 온도 <small>최근 ' + L.length + '주</small></div><div class="px-xbig">' + L.map(function (k) { return ["😌", "🙂", "😐", "😟", "😫"][W[k] - 1]; }).join(" ") + '</div><div class="px-xsub">' + (W[L[L.length - 1]] < W[L[0]] ? "걱정이 줄고 있어요. 기록의 힘이에요" : W[L[L.length - 1]] > W[L[0]] ? "걱정이 조금 늘었어요. 혼자 안고 있지 말고 고정비부터 같이 정리해요" : "온도가 일정해요") + "</div></div>"; });
  // ⑮ 사흘 연속 하루 몫 지키면 칭찬
  setTimeout(function () { try { var s = window.PP_LAST_S; if (!s || !s.budget || !(s.perDay > 0) || LS.get("pp-keep3") === TODAY) return; var L = nowE(), ok = 0; for (var i = 1; i <= 3; i++) { var k = addDays(TODAY, -i), t = L.filter(function (e) { return e.key === k; }).reduce(function (a, e) { return a + xVar(e); }, 0); if (t <= s.perDay) ok++; } if (ok === 3 && !(s.todayVar > s.perDay)) { LS.set("pp-keep3", TODAY); toast("👏 사흘 연속 하루 몫 안에서 지냈어요. 이게 진짜 실력이에요"); } } catch (e) {} }, 7600);
  try { new MutationObserver(function () { try { ckinLine(); peerDeco(); } catch (e) {} }).observe(document.getElementById("app"), { childList: true }); } catch (e) {}
  rxLoop("v446", "루프 10 돈 심리와 습관", [["🤔", "산 지 3일 지난 큰 지출, 지금은 만족해요?", "home"], ["😊", "만족한 지출, 후회한 지출 비율", "analysis"], ["😣", "후회가 많은 카테고리", "analysis"], ["⭐", "가장 만족한 지출", "analysis"], ["🎁", "무지출 날 밤, 오늘의 0원 선물", "home"], ["🫂", "스트레스 지출이 잦은 주엔 쉬어 가기", "home"], ["🫶", "하루 몫 두 배를 넘긴 날 다독이기", "home"], ["📒", "앱 체크인 연속일", "home"], ["🔗", "기록 습관 신호 정하기", "set"], ["🙂", "또래 비교엔 지난달의 나 한 줄", "analysis"], ["📔", "0원으로 좋았던 것 한 줄", "home"], ["📖", "0원 행복 노트", "analysis"], ["🌡️", "일요일 밤 돈 걱정 온도", "home"], ["📉", "돈 걱정 온도 추세", "analysis"], ["👏", "사흘 연속 하루 몫 지키면 칭찬", "home"]]);
  // ── v447 루프 11: 올해 돌아보기와 새해 준비
  function yrYear() { var y = +TODAY.slice(0, 4), m = +TODAY.slice(5, 7); return m === 1 ? y - 1 : y; }
  function yrWin() { var m = +TODAY.slice(5, 7), d = +TODAY.slice(8, 10); return m === 12 && d >= 15 || m === 1 && d <= 10; }
  function yrStats(Y) {
    var y = String(Y), L = nowE().filter(function (e) { return e.key.slice(0, 4) === y; }); if (L.length < 5) return null;
    var R = { y: y, n: L.length, tot: 0, vr: 0, fx: 0, C: {}, M: {}, P: {}, D: [0, 0, 0, 0, 0, 0, 0], big: null, cafe: 0, cafeA: 0, first: L[0].key };
    L.forEach(function (e) { var v = xVar(e); R.tot += e.amount; if (e.fx >= 0) R.fx += e.amount; R.vr += v; if (e.key < R.first) R.first = e.key; if (!v) return; R.C[e.cat] = (R.C[e.cat] || 0) + v; var m = e.key.slice(5, 7); R.M[m] = (R.M[m] || 0) + v; var p = dispName(e); R.P[p] = (R.P[p] || 0) + 1; R.D[dow(e.key)] += v; if (!R.big || e.amount > R.big.amount) R.big = e; if (/카페|커피/.test(e.cat + " " + (e.item || ""))) { R.cafe++; R.cafeA += v; } });
    var sp = {}; L.forEach(function (e) { if (xVar(e) > 0) sp[e.key] = 1; }); var z = 0, run = 0, best = 0, k = R.first, end = y === TODAY.slice(0, 4) ? TODAY : y + "-12-31";
    while (k <= end) { if (!sp[k]) { z++; run++; if (run > best) best = run; } else run = 0; k = addDays(k, 1); }
    R.zero = z; R.zrun = best; var cur = TODAY.slice(0, 7), fm = +R.first.slice(8, 10) > 7 ? R.first.slice(5, 7) : "", ms = Object.keys(R.M).filter(function (m) { return y + "-" + m !== cur && m !== fm; }).sort(function (a, b) { return R.M[a] - R.M[b]; });
    R.low = ms[0]; R.high = ms[ms.length - 1]; R.avg = ms.length ? Math.round(ms.reduce(function (a, m) { return a + R.M[m]; }, 0) / ms.length) : 0; R.mcount = ms.length;
    R.cats = Object.keys(R.C).sort(function (a, b) { return R.C[b] - R.C[a]; }).slice(0, 3); R.place = Object.keys(R.P).sort(function (a, b) { return R.P[b] - R.P[a]; })[0];
    var dd = 0; R.D.forEach(function (v, i) { if (v > R.D[dd]) dd = i; }); R.dow = DOW[dd];
    var W = (typeof WISH !== "undefined" && WISH) || []; R.gave = W.filter(function (w) { return w.status === "gaveup"; }).reduce(function (a, w) { return a + (+w.price || 0); }, 0);
    return R;
  }
  function yrTitle(R) { var a = R.zero >= 100 ? "무지출 고수" : R.zrun >= 5 ? "버티기 장인" : "꾸준한 기록가", b = R.cafe >= 100 ? "커피 애호가" : R.cats[0] ? R.cats[0] + " 탐험가" : "알뜰러"; return a + ", " + b; }
  // ① 홈 카드: 12/15~1/10 올해 돌아보기
  rxAddSec("yr", "🎞️ 올해 돌아보기", "budget", true);
  RXH.yr = function (s) { if (!yrWin() || LS.get("pp-yrhide") === String(yrYear())) return ""; var R = yrStats(yrYear()); if (!R) return ""; return '<div class="card px-x"><div class="title">🎞️ ' + R.y + "년, 내 돈 이야기</div><div class=\"px-xsub\">" + R.n + "번의 기록이 모였어요. 1분이면 다 봐요</div><div class=\"px-xbtns\">" + rxBtn("yrhide", null, "나중에") + rxBtn("yr", null, "돌아보기", "pri") + "</div></div>"; };
  RXK.yrhide = function () { LS.set("pp-yrhide", String(yrYear())); renderApp(); toast("설정에서 언제든 다시 볼 수 있어요"); };
  RXS.push(function () { return yrStats(yrYear()) ? '<button class="rowbtn" data-px="yr">🎞️ ' + yrYear() + "년 돌아보기</button>" : ""; });
  // ②~⑪ 돌아보기 시트
  RXK.yr = function () {
    var R = yrStats(yrYear()); if (!R) { toast("기록이 조금 더 쌓이면 보여드릴게요"); return; } var row = function (e, t) { return '<div class="px-yrow"><span>' + e + "</span><div>" + t + "</div></div>"; }, s = window.PP_LAST_S;
    var h = '<div class="title" style="font-size:20px">🎞️ ' + R.y + '년 돌아보기</div><div class="px-yhero"><small>올해 생활비</small><b>' + won(R.vr) + "</b>" + (R.avg ? "<small>한 달 평균 약 " + won(Math.round(R.avg / 1000) * 1000) + (R.fx ? ", 고정비 " + short(R.fx) + "는 따로" : "") + "</small>" : "") + '</div><div class="px-ytiles"><div><b>' + num(R.n) + "</b><small>기록</small></div><div><b>" + R.zero + "일</b><small>무지출</small></div><div><b>" + R.zrun + "일</b><small>최장 연속</small></div></div><div class=\"px-ytitle\">올해의 나: <b>" + esc(yrTitle(R)) + "</b></div>";
    if (R.cats.length) h += row("🏷️", "가장 많이 쓴 곳: " + R.cats.map(function (c, i) { return (i ? "" : "<b>") + esc(c) + (i ? "" : "</b>") + " " + short(R.C[c]); }).join(", "));
    if (R.big) h += row("🎯", "가장 큰 한 번: " + keyParts(R.big.key).m + "/" + keyParts(R.big.key).d + " <b>" + esc(dispName(R.big)) + "</b> " + won(R.big.amount));
    if (R.place && R.P[R.place] >= 3) h += row("📍", "가장 자주 쓴 곳: <b>" + esc(R.place) + "</b> " + R.P[R.place] + "번");
    if (R.low && R.high && R.low !== R.high) h += row("📅", "가장 알뜰한 달 <b>" + +R.low + "월</b> " + short(R.M[R.low]) + ", 가장 많이 쓴 달 " + +R.high + "월 " + short(R.M[R.high]));
    h += row("🗓️", "돈을 가장 많이 쓰는 요일은 <b>" + R.dow + "요일</b>");
    if (R.cafe >= 5) h += row("☕", "카페 " + R.cafe + "번, " + won(R.cafeA) + ". 절반만 줄였으면 " + short(Math.round(R.cafeA / 2)) + "원 저금이에요");
    if (R.gave) h += row("🍃", "위시를 놓아줘서 지킨 돈 <b>" + won(R.gave) + "</b>");
    // ⑬ 새해 한 달 생활비 제안
    if (R.avg) { var sug = Math.max(100000, Math.round(R.avg * 0.95 / 10000) * 10000); h += row("🧭", "내년 한 달 생활비는 <b>" + won(sug) + "</b> 어때요? 올해 평균보다 5% 적게, 무리하지 않는 선이에요" + (s && s.budget ? "<br><small>" + (s.avail > 0 && s.avail < s.budget ? "지금 생활비 몫 " + won(s.avail) + " (예산 " + won(s.budget) + "에서 고정비를 뺀 돈)" : "지금 예산 " + won(s.budget)) + "</small>" : "")); }
    // ⑭ 내년 고정비 1년치
    if (s && s.fixedSpend) h += row("🔁", "지금 고정비가 그대로면 내년에 <b>" + won(s.fixedSpend * 12) + "</b>. 하나만 줄여도 1년이면 커요");
    h += '<div class="px-xbtns">' + rxBtn("yrcopy", null, "📋 요약 복사") + rxBtn("ny", null, "🎍 새해 다짐 고르기", "pri") + "</div>" + closeBtn();
    sheet(h);
  };
  // ⑮ 요약 복사 (금액은 빼고, 숫자는 횟수만)
  RXK.yrcopy = function () { var R = yrStats(yrYear()); if (!R) return; var t = "🎞️ " + R.y + "년 내 돈 돌아보기 (Pinch Pennies)\n올해의 나: " + yrTitle(R) + "\n기록 " + R.n + "번, 무지출 " + R.zero + "일, 최장 " + R.zrun + "일 연속\n" + (R.low ? "가장 알뜰한 달: " + +R.low + "월\n" : "") + "많이 쓰는 요일: " + R.dow + "요일"; try { navigator.clipboard.writeText(t).then(function () { toast("📋 금액 없이 복사했어요. 자랑해도 안전해요"); }, function () { toast("복사가 안 됐어요"); }); } catch (e) { toast("복사가 안 됐어요"); } };
  // ⑫ 새해 다짐 3개
  var NYP = [["cafe", "☕ 카페는 주 3번까지"], ["zero", "🌱 무지출 주 2일"], ["keep", "🎯 하루 몫 지키는 날 늘리기"], ["wish", "🧊 사고 싶은 건 위시 냉장고 먼저"], ["fix", "🔁 고정비 하나 줄이기"], ["save", "🐷 월급날 저금부터"]];
  RXK.ny = function () { var N = ls("pp-ny", {}) || {}, P = N.p || []; sheet('<div class="title" style="font-size:20px">🎍 새해 다짐 3개</div><p class="px-sub">딱 3개만요. 적을수록 지켜져요. 1월 한 달 홈에서 같이 챙길게요</p><div class="px-fixc">' + NYP.map(function (x) { var on = P.indexOf(x[0]) >= 0; return '<button data-px="nyt" data-v="' + x[0] + '" style="display:block;padding:13px;font-size:15px;font-weight:700' + (on ? ";background:var(--accent);color:#fff" : "") + '">' + (on ? "✓ " : "") + x[1] + "</button>"; }).join("") + "</div>" + closeBtn()); };
  RXK.nyt = function (v) { var N = ls("pp-ny", {}) || {}, P = N.p || [], i = P.indexOf(v); if (i >= 0) P.splice(i, 1); else { if (P.length >= 3) { toast("3개까지만요. 하나를 먼저 빼 주세요"); return; } P.push(v); } lsSet("pp-ny", { y: String(yrYear() + 1), p: P }); RXK.ny(); if (P.length === 3) toast("🎍 다짐 3개 완성! 1월에 홈에서 만나요"); };
  rxAddSec("ny", "🎍 새해 다짐", "budget", true);
  RXH.ny = function (s) {
    var N = ls("pp-ny", {}) || {}; if (!N.p || !N.p.length || N.y !== TODAY.slice(0, 4) || TODAY.slice(5, 7) !== "01" || !s || !s.isCurrent) return ""; var mon = mondayOf(TODAY), L = nowE(), wk = L.filter(function (e) { return e.key >= mon; });
    var st2 = { cafe: function () { var n = wk.filter(function (e) { return xVar(e) > 0 && /카페|커피/.test(e.cat + " " + (e.item || "")); }).length; return [n <= 3, "이번 주 " + n + "번"]; },
      zero: function () { var z = 0, k = mon; while (k < TODAY) { var k2 = k; if (!L.some(function (e) { return e.key === k2 && xVar(e) > 0; })) z++; k = addDays(k, 1); } return [z >= 2, "이번 주 " + z + "일"]; },
      keep: function () { var ok = 0, k = TODAY.slice(0, 8) + "01"; while (k < TODAY) { var k2 = k; if (L.filter(function (e) { return e.key === k2; }).reduce(function (a, e) { return a + xVar(e); }, 0) <= s.perDay) ok++; k = addDays(k, 1); } return [ok > 0, "이번 달 " + ok + "일"]; },
      wish: function () { var W = (typeof WISH !== "undefined" && WISH) || []; return [W.length > 0, "냉장고 " + W.filter(function (w) { return !wishState(w).done; }).length + "개"]; },
      fix: function () { return [false, "정리하면 설정에서"]; }, save: function () { return [false, "월급날 체크"]; } };
    return '<div class="card px-x"><div class="title">🎍 새해 다짐</div>' + N.p.map(function (k) { var x = NYP.filter(function (y) { return y[0] === k; })[0], r = st2[k] ? st2[k]() : [false, ""]; return x ? '<div class="px-yrow"><span>' + (r[0] ? "✅" : "⬜") + "</span><div>" + x[1].slice(2) + " <small>" + r[1] + "</small></div></div>" : ""; }).join("") + "</div>";
  };
  try { var l11css = document.createElement("style"); l11css.textContent = (".px-yrow{display:flex;gap:10px;align-items:flex-start;padding:9px 0;border-top:1px solid var(--line,rgba(0,0,0,.06));font-size:15px;line-height:1.45;word-break:keep-all}.px-yrow:first-of-type{border-top:0}.px-yrow>span{font-size:18px;width:24px;flex:none;text-align:center}.px-yrow>div{flex:1;min-width:0}.px-yrow>b{flex:none;white-space:nowrap}.px-ytiles{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin:10px 0 6px}.px-ytiles div{background:var(--fill);border-radius:14px;padding:12px 6px;text-align:center}.px-ytiles b{display:block;font-size:20px;font-variant-numeric:tabular-nums;letter-spacing:-.3px}.px-ytiles small{display:block;font-size:12px;color:var(--text2);margin-top:2px}.px-yhero{text-align:center;margin:14px 0 4px}.px-yhero small{display:block;font-size:13px;color:var(--text2)}.px-yhero b{display:block;font-size:30px;letter-spacing:-.6px;font-variant-numeric:tabular-nums;margin-top:2px}.px-yrow small{color:var(--text2)}.px-ytitle{background:var(--fill);border-radius:14px;padding:12px;margin:8px 0 6px;font-size:15px;text-align:center}"); document.head.appendChild(l11css); } catch (e) {}
  rxLoop("v447", "루프 11 올해 돌아보기와 새해 준비", [["🎞️", "12월 중순부터 올해 돌아보기 카드", "home"], ["💸", "올해 생활비와 한 달 평균", "home"], ["🏷️", "올해 가장 많이 쓴 곳 TOP 3", "home"], ["🎯", "올해 가장 큰 한 번", "home"], ["📍", "올해 가장 자주 쓴 곳", "home"], ["🌱", "올해 무지출 날과 최장 연속", "home"], ["📅", "가장 알뜰한 달, 가장 많이 쓴 달", "home"], ["🗓️", "돈을 가장 많이 쓰는 요일", "home"], ["☕", "올해 카페 횟수와 절반 저금 환산", "home"], ["🍃", "위시를 놓아줘서 지킨 돈", "home"], ["🏅", "올해의 나 한 줄 별명", "home"], ["🎍", "새해 다짐 3개 고르고 1월에 체크", "home"], ["🧭", "내년 한 달 생활비 제안", "home"], ["🔁", "내년 고정비 1년치 미리 보기", "home"], ["📋", "금액 없이 요약 복사", "set"]]);
  // ═══ 루프 12 (v448): 데이터 안전과 개인정보
  // ①②③⑫⑮ 최근 지운 기록 30일 보관 (휴지통)
  function trshLoad() { var T = ls("pp-trash", []) || [], lim = Date.now() - 30 * 864e5; return T.filter(function (x) { return x.at > lim; }); }
  function trCount(k, raw) { var cur = null, n = 0; bookLines(NOTE_RAW).forEach(function (x) { var kk = bookKeyOf(x); if (kk) { cur = kk; return; } if (cur === k && x.trim() === raw) n++; }); return n; }
  function trLive() { return trshLoad().filter(function (x) { return trCount(x.k, x.raw) <= x.left; }); }
  if (typeof deleteEntry === "function") { var _de = deleteEntry; deleteEntry = function (e) { try { if (appMode() && e && e.raw) { var T = trshLoad(); T.unshift({ k: e.key, raw: e.raw, a: e.amount || 0, n: dispName(e), at: Date.now(), left: Math.max(0, trCount(e.key, e.raw) - 1) }); lsSet("pp-trash", T.slice(0, 50)); } } catch (x) {} return _de.apply(this, arguments); }; }
  RXS.push(function () { var n = appMode() ? trLive().length : 0; return n ? '<button class="rowbtn" data-px="trash">🗑️ 최근 지운 기록 ' + n + "개</button>" : ""; });
  RXK.trash = function () {
    var T = trLive(); if (!T.length) { closeSheet(); toast("최근 지운 기록이 없어요"); return; }
    sheet('<div class="title" style="font-size:20px">🗑️ 최근 지운 기록</div><p class="px-sub">지운 지 30일이 지나면 사라져요. 실수로 지웠다면 눌러서 되살려요</p>' + T.map(function (x, i) { var p = keyParts(x.k), d = 30 - Math.floor((Date.now() - x.at) / 864e5); return '<div class="px-yrow"><span>🧾</span><div style="flex:1">' + p.m + "/" + p.d + " <b>" + esc(x.n) + "</b> " + won(x.a) + "<br><small>" + d + "일 뒤 사라져요</small></div>" + rxBtn("trres", x.at + "|" + i, "되살리기", "px-mini") + "</div>"; }).join("") + '<div class="px-xbtns">' + rxBtn("trall", null, "모두 되살리기") + rxBtn("trempty", null, "휴지통 비우기") + "</div>" + closeBtn());
  };
  function trRestore(x) { if (trCount(x.k, x.raw) > x.left) return false; bookCommit(bookInsert(NOTE_RAW || BOOK_HEAD, x.k, x.raw)); return true; }
  RXK.trres = function (v) { var at = +v.split("|")[0], x = trshLoad().filter(function (y) { return y.at === at; })[0]; if (x && trRestore(x)) { renderApp(); toast("↩️ " + x.n + " 되살렸어요"); } else toast("이미 장부에 있어요"); if (trLive().length) RXK.trash(); else closeSheet(); };
  RXK.trall = function () { var n = 0; trLive().forEach(function (x) { if (trRestore(x)) n++; }); renderApp(); closeSheet(); toast("↩️ " + n + "개 되살렸어요"); };
  RXK.trempty = function () { ppAsk("지운 기록을 영영 지울까요?\n되살릴 수 없어요", "비우기", function () { lsSet("pp-trash", []); closeSheet(); renderApp(); toast("🧹 휴지통을 비웠어요"); }); };
  // ④⑤⑥⑬ 하루 한 번 장부 스냅샷 (백업, 복원과 따로 보관해서 복원을 되돌릴 수도 있어요)
  function snLoad() { try { return JSON.parse(localStorage.getItem("ppx-snap") || "[]") || []; } catch (e) { return []; } }
  function snSave(S) { try { localStorage.setItem("ppx-snap", JSON.stringify(S.slice(0, 3))); return true; } catch (e) { return false; } }
  function snTake(label) { if (!NOTE_RAW || !appMode() || lsSize() > 3.5e6) return; var S = snLoad(); S.unshift({ d: TODAY, l: label || "", n: ENTRIES.length, t: NOTE_RAW, at: Date.now() }); snSave(S); }
  setTimeout(function () {
    try { if (!appMode() || !NOTE_RAW) return; var S = snLoad(), last = S[0], n = ENTRIES.length;
      if (last && last.n >= 20 && n < last.n * 0.7 && LS.get("pp-snwarn") !== TODAY) { LS.set("pp-snwarn", TODAY); toastAction("🚨 기록이 " + last.n + "개에서 " + n + "개로 갑자기 줄었어요", "확인", function () { RXK.snap(); }, 9000); return; }
      if (!last || last.d !== TODAY) snTake(); } catch (e) {}
  }, 3000);
  RXS.push(function () { return appMode() && snLoad().length ? '<button class="rowbtn" data-px="snap">📸 장부 자동 스냅샷 ' + snLoad().length + "개</button>" : ""; });
  RXK.snap = function () {
    var S = snLoad(), n = ENTRIES.length; if (!S.length) { toast("아직 스냅샷이 없어요. 내일부터 하루 한 번 자동으로 찍어요"); return; }
    sheet('<div class="title" style="font-size:20px">📸 장부 자동 스냅샷</div><p class="px-sub">하루 한 번 장부를 알아서 찍어 둬요(최근 3개). 뭔가 사라졌다면 그날로 돌아갈 수 있어요. 지금은 기록 ' + n + "개</p>" + S.map(function (x, i) { var p = keyParts(x.d), df = n - x.n; return '<div class="px-yrow"><span>📸</span><div style="flex:1">' + p.m + "/" + p.d + (x.l ? " " + esc(x.l) : "") + " <b>" + x.n + "개</b><br><small>지금과 " + (df === 0 ? "같아요" : (df > 0 ? "+" : "") + df + "개 차이") + "</small></div>" + rxBtn("snres", i, "이때로", "px-mini") + "</div>"; }).join("") + closeBtn());
  };
  RXK.snres = function (v) { var S = snLoad(), x = S[+v]; if (!x) return; ppAsk(keyParts(x.d).m + "월 " + keyParts(x.d).d + "일 장부(" + x.n + "개)로 돌아갈까요?\n지금 장부도 스냅샷으로 남겨 둬요", "돌아가기", function () { var t = x.t; snTake("되돌리기 전"); bookCommit(t); renderApp(); closeSheet(); toast("⏪ 그날 장부로 돌아갔어요. 마음이 바뀌면 스냅샷에서 다시 바꿀 수 있어요"); }, false); };
  // ⑪ 백업 복원 직전에도 스냅샷
  if (typeof backupApply === "function") { var _ba = backupApply; backupApply = function (o) { try { snTake("복원 전"); } catch (e) {} return _ba.apply(this, arguments); }; }
  // ⑦⑧ 열 때, 5분 넘게 나갔다 오면 금액 가리기
  var PRVO = [["0", "끔"], ["open", "열 때마다"], ["away", "5분 넘게 나갔다 오면"]];
  function prvo() { return LS.get("pp-privopen") || "0"; }
  RXS.push(function () { var o = prvo(); return '<button class="rowbtn" data-px="prvo">🙈 자동으로 금액 가리기: ' + PRVO.filter(function (x) { return x[0] === o; })[0][1] + "</button>"; });
  RXK.prvo = function (v, b) { var i = 0; PRVO.forEach(function (x, j) { if (x[0] === prvo()) i = j; }); var nx = PRVO[(i + 1) % 3]; LS.set("pp-privopen", nx[0]); if (b) b.textContent = "🙈 자동으로 금액 가리기: " + nx[1]; toast(nx[0] === "0" ? "자동 가리기를 껐어요" : "🙈 " + nx[1] + " 금액을 가려요. 옆 사람 눈치 끝"); };
  if (prvo() !== "0" && LS.get("pp-priv") !== "1") setTimeout(function () { LS.set("pp-priv", "1"); privApply(); }, 0);
  var PRV_HID = 0; document.addEventListener("visibilitychange", function () { if (document.hidden) { PRV_HID = Date.now(); return; } if (prvo() === "away" && PRV_HID && Date.now() - PRV_HID > 3e5 && LS.get("pp-priv") !== "1") { LS.set("pp-priv", "1"); privApply(); } });
  // ⑨⑩⑭ 내 데이터는 어디에? + 폰 바꿀 때 3단계 + 안전 점수
  RXS.push(function () { return '<button class="rowbtn" data-px="dsafe">🔐 내 데이터 안전 점검</button>'; });
  RXK.dsafe = function () {
    var at = +(LS.get("pp-backup-at") || 0), dd = bkAgo(at), kb = Math.round(lsSize() / 1024), sc = 40, tips = [];
    if (dd >= 0 && dd <= 14) sc += 30; else if (dd >= 0 && dd <= 45) { sc += 15; tips.push("백업한 지 " + dd + "일 됐어요. 한 번 더 해 두면 마음 편해요"); } else tips.push("아직 백업이 없거나 오래됐어요. 폰을 잃어버리면 기록도 같이 사라져요");
    if (snLoad().length) sc += 15; else tips.push("자동 스냅샷은 내일부터 쌓여요");
    if (prvo() !== "0") sc += 15; else tips.push("밖에서 자주 연다면 자동으로 금액 가리기를 켜 봐요");
    sheet('<div class="title" style="font-size:20px">🔐 내 데이터 안전 점검</div><div class="px-ytitle">안전 점수 <b>' + sc + '점</b></div>' +
      '<div class="px-yrow"><span>📱</span><div>기록은 <b>이 폰 안에만</b> 있어요. 서버로 보내지 않아서 아무도 못 봐요. 대신 폰을 잃어버리면 같이 사라져요</div></div>' +
      '<div class="px-yrow"><span>📦</span><div>기록 ' + ENTRIES.length + "개, 앱 데이터 약 " + kb + "KB</div></div>" +
      '<div class="px-yrow"><span>💾</span><div>마지막 백업: <b>' + (dd < 0 ? "없음" : dd === 0 ? "오늘" : dd + "일 전") + "</b></div></div>" +
      (tips.length ? '<div class="px-yrow"><span>💡</span><div>' + tips.join("<br>") + "</div></div>" : "") +
      '<div class="px-fl" style="margin-top:12px">📲 폰 바꿀 때 3단계</div><div class="px-xsub" style="color:var(--text)">1. 옛 폰에서 💾 백업을 메모에 저장<br>2. 새 폰에서 메모가 동기화됐는지 확인<br>3. 새 폰 앱에서 ‘메모에서 복원’에 붙여 넣기</div>' +
      '<div class="px-xbtns">' + rxBtn("dsbk", null, "💾 지금 백업", "pri") + "</div>" + closeBtn());
  };
  RXK.dsbk = function () { backupSheet(); };
  rxLoop("v448", "루프 12 데이터 안전과 개인정보", [["🗑️", "최근 지운 기록 30일 보관", "set"], ["↩️", "지운 기록 하나씩 되살리기", "set"], ["♻️", "모두 되살리기", "set"], ["🧹", "휴지통 비우기", "set"], ["⏳", "며칠 뒤 사라지는지 표시", "set"], ["🛡️", "이미 있는 기록은 두 번 안 되살려요", "set"], ["📸", "하루 한 번 장부 자동 스냅샷", "set"], ["⏪", "스냅샷 날로 되돌리기", "set"], ["🔢", "스냅샷마다 지금과 기록 개수 차이", "set"], ["🚨", "기록이 갑자기 줄면 바로 알려요", "home"], ["🧯", "백업 복원 직전 상태도 남겨 둬요", "set"], ["🙈", "열 때마다 금액 가리기", "set"], ["🚪", "5분 넘게 나갔다 오면 금액 가리기", "set"], ["🔐", "내 데이터 안전 점검과 점수", "set"], ["📲", "폰 바꿀 때 3단계", "set"]]);
  // ═══ 루프 13 (v449): 더 빨리 적기
  try { var l13css = document.createElement("style"); l13css.textContent =
    ".px-sug{display:flex;gap:6px;overflow-x:auto;margin:8px 0 0;padding-bottom:2px;scrollbar-width:none}.px-sug::-webkit-scrollbar{display:none}.px-sug button{flex:none;border:0;border-radius:999px;background:var(--fill);color:var(--text);padding:7px 11px;font-size:13px;font-weight:600;white-space:nowrap}.px-sug button small{color:var(--text2);font-weight:500;margin-left:3px}.px-sug b{flex:none;align-self:center;font-size:12px;color:var(--text2);font-weight:600}" +
    ".px-won[data-px]{cursor:pointer;-webkit-tap-highlight-color:transparent}.px-won.fx{color:var(--accent)}";
    document.head.appendChild(l13css); } catch (e) {}
  // ①②③④⑬⑮ 내용 기억: 적어 본 내용, 자주 쓴 카테고리와 금액
  var SGI = null, SGN = -1, SUGS = [];
  function sgNorm(t) { return String(t || "").replace(/\s+/g, "").toLowerCase(); }
  function sgIndex() {
    if (SGI && SGN === ENTRIES.length) return SGI; SGI = {}; SGN = ENTRIES.length;
    nowE().forEach(function (e) { if (!(e.amount > 0) || e.fx >= 0) return; var it = cleanName(e.item); if (!it || it === e.cat) return; var k = sgNorm(it), r = SGI[k] || (SGI[k] = { t: it, n: 0, C: {}, A: {}, last: "" }); r.n++; r.C[e.cat] = (r.C[e.cat] || 0) + 1; r.A[e.amount] = (r.A[e.amount] || 0) + 1; if (e.key >= r.last) { r.last = e.key; r.t = it; } });
    return SGI;
  }
  function topOf(O) { return Object.keys(O).sort(function (a, b) { return O[b] - O[a]; })[0]; }
  function sgOff() { return LS.get("pp-sugoff") === "1"; }
  function catAmts(cat) { var A = {}; nowE().forEach(function (e) { if (e.cat === cat && e.amount > 0 && !(e.fx >= 0)) A[e.amount] = (A[e.amount] || 0) + 1; }); return Object.keys(A).filter(function (a) { return A[a] >= 2; }).sort(function (a, b) { return A[b] - A[a]; }).slice(0, 4).map(Number); }
  function sgPaint() {
    if (sgOff()) return; var I = document.getElementById("pxItem"), A = document.getElementById("pxAmt"); if (!I || !A) return;
    var box = document.getElementById("pxSug"); if (!box) { I.insertAdjacentHTML("afterend", '<div class="px-sug" id="pxSug"></div>'); box = document.getElementById("pxSug"); }
    var q = sgNorm(I.value), X = sgIndex(), h = ""; SUGS = [];
    if (q) { SUGS = Object.keys(X).filter(function (k) { return k.indexOf(q) >= 0 && k !== q; }).sort(function (a, b) { return (b.indexOf(q) === 0) - (a.indexOf(q) === 0) || X[b].n - X[a].n; }).slice(0, 5).map(function (k) { return X[k]; }); h = SUGS.map(function (r, i) { return '<button data-px="qsug" data-v="' + i + '">' + esc(r.t) + "<small>" + short(+topOf(r.A)) + "</small></button>"; }).join(""); }
    else if (0) { var am = catAmts(PXQ.cat); if (am.length) h = "<b>" + esc(PXQ.cat) + "</b>" + am.map(function (a) { return '<button data-px="qamt" data-v="' + a + '">' + num(a) + "</button>"; }).join(""); else { var seen = {}; SUGS = Object.keys(X).map(function (k) { return X[k]; }).filter(function (r) { return r.n >= 2; }).sort(function (a, b) { return a.last < b.last ? 1 : -1; }).filter(function (r) { if (seen[r.t]) return false; seen[r.t] = 1; return true; }).slice(0, 3); h = SUGS.length ? "<b>최근</b>" + SUGS.map(function (r, i) { return '<button data-px="qsug" data-v="' + i + '">' + esc(r.t) + "<small>" + short(+topOf(r.A)) + "</small></button>"; }).join("") : ""; } }
    box.innerHTML = h; box.style.display = h ? "" : "none";
  }
  function qSetCat(c) { if (!c) return; PXQ.cat = c; var hit = 0; document.querySelectorAll('[data-px="qcat"]').forEach(function (x) { var on = x.getAttribute("data-v") === c; if (on) hit = 1; x.classList.toggle("on", on); }); if (!hit) { var y = window.scrollY; keepQuick(); window.scrollTo(0, y); } }
  RXK.qsug = function (v) {
    var r = SUGS[+v]; if (!r) return; var I = document.getElementById("pxItem"), A = document.getElementById("pxAmt"); if (!I || !A) return;
    I.value = r.t; QDRAFT.i = r.t; var c = topOf(r.C); qSetCat(c); I = document.getElementById("pxItem"); A = document.getElementById("pxAmt"); if (I) I.value = r.t;
    if (A && !parseWon(A.value)) { A.value = num(+topOf(r.A)); QDRAFT.a = A.value; amtRead(); }
    sgPaint(); toast("⚡ " + r.t + ", " + c + (r.n >= 3 ? ". 평소 금액도 채웠어요" : ""));
  };
  RXK.qamt = function (v) { var A = document.getElementById("pxAmt"); if (!A) return; A.value = num(+v); QDRAFT.a = A.value; amtRead(); sgPaint(); };
  document.addEventListener("input", function (ev) {
    var t = ev.target; if (!t) return;
    if (t.id === "pxItem") { var r = sgIndex()[sgNorm(t.value)]; if (r && r.n >= 2) { var c = topOf(r.C); if (c && c !== PXQ.cat) qSetCat(c); }
      /* 💐 v540: 축의금, 조의금, 결혼식처럼 적으면 경조사 칩을 자동으로 (한 번도 안 쓴 사람도) */
      else if (PXQ.cat !== "경조사" && /축의|조의|부의금|부조|돌잔치|결혼식|장례|조문|화환|근조/.test(t.value)) { qSetCat("경조사"); document.querySelectorAll(".px-quick .cgc").forEach(function (x) { x.classList.toggle("has", !!x.parentNode && !!document.querySelector('.px-quick [data-cgp="' + x.getAttribute("data-cg") + '"] [data-v="경조사"]')); }); toast("💐 경조사로 골랐어요"); }
      sgPaint(); }
    if (t.id === "pxAmt") sgPaint();
  });
  document.addEventListener("click", function (ev) { if (ev.target.closest && ev.target.closest('[data-px="qcat"]')) setTimeout(sgPaint, 0); });
  RXS.push(function () { return '<button class="rowbtn" data-px="sugoff">💡 적던 내용 자동 완성: ' + (sgOff() ? "끔" : "켬") + "</button>"; });
  RXK.sugoff = function (v, b) { LS.set("pp-sugoff", sgOff() ? "0" : "1"); if (b) b.textContent = "💡 적던 내용 자동 완성: " + (sgOff() ? "끔" : "켬"); toast(sgOff() ? "제안 칩을 껐어요" : "⚡ 적어 본 내용과 자주 쓴 금액을 제안해요"); };
  // ⑧⑨⑩⑪⑫ 외화로 적기: 원 글자를 누르면 $ ¥ € 로 바뀌어요
  var CURS = [["KRW", "원", 1], ["USD", "$", 1], ["JPY", "¥", 100], ["EUR", "€", 1]];
  function fxRates() { return Object.assign({ USD: 1400, JPY: 930, EUR: 1500 }, ls("pp-fxr", {}) || {}); }
  function curOf(c) { return CURS.filter(function (x) { return x[0] === (c || "KRW"); })[0] || CURS[0]; }
  function fxKrw(v) { var c = curOf(PXQ.cur), R = fxRates(); return c[0] === "KRW" ? v : Math.round(v * R[c[0]] / c[2]); }
  function curPaint() { var w = document.querySelector("#app .px-quick .px-won"), A = document.getElementById("pxAmt"); if (!w || !A) return; var c = curOf(PXQ.cur); w.setAttribute("data-px", "qcur"); w.setAttribute("role", "button"); w.setAttribute("aria-label", "통화 바꾸기"); w.tabIndex = 0; w.textContent = c[1]; w.classList.toggle("fx", c[0] !== "KRW"); A.inputMode = c[0] === "KRW" ? "numeric" : "decimal"; A.placeholder = c[0] === "KRW" ? "얼마 썼어요?" : c[0] === "JPY" ? "엔화 금액" : c[0] === "USD" ? "달러 금액" : "유로 금액"; }
  RXK.qcur = function () { var i = 0; CURS.forEach(function (x, j) { if (x[0] === (PXQ.cur || "KRW")) i = j; }); PXQ.cur = CURS[(i + 1) % CURS.length][0]; var A = document.getElementById("pxAmt"); if (A) A.value = ""; curPaint(); amtRead(); var c = curOf(PXQ.cur), R = fxRates(); toast(c[0] === "KRW" ? "원화로 돌아왔어요" : "💱 " + c[1] + " 로 적어요. " + c[1] + c[2] + " = " + num(R[c[0]]) + "원으로 바꿔 기록해요"); };
  function fxVal() { var A = document.getElementById("pxAmt"); return A ? parseFloat(String(A.value).replace(/[^\d.]/g, "")) || 0 : 0; }
  var _ar13 = amtRead; amtRead = function () { _ar13(); var K = document.getElementById("pxAmtK"), c = curOf(PXQ.cur); if (!K || c[0] === "KRW") return; var v = fxVal(); K.textContent = v ? "≈ " + won(fxKrw(v)) : ""; K.classList.remove("warn"); };
  var _qa13 = quickAdd; quickAdd = function (force) {
    var c = curOf(PXQ.cur), A = document.getElementById("pxAmt"), I = document.getElementById("pxItem");
    if (c[0] !== "KRW" && A) { var v = fxVal(); if (v > 0) { A.value = String(fxKrw(v)); if (I) I.value = (I.value.trim() + " (" + (c[0] === "USD" ? "US" : "") + c[1] + (Math.round(v * 100) / 100) + ")").trim(); } PXQ.cur = "KRW"; }
    return _qa13(force);
  };
  RXS.push(function () { var R = fxRates(); return '<button class="rowbtn" data-px="fxrate">💱 환율: $1 ' + num(R.USD) + "원, ¥100 " + num(R.JPY) + "원, €1 " + num(R.EUR) + "원</button>"; });
  RXK.fxrate = function () { var R = fxRates(); sheet('<div class="title" style="font-size:20px">💱 해외 결제 환율</div><p class="px-sub">빠른 기록에서 ‘원’ 글자를 누르면 $ ¥ € 로 적을 수 있어요. 카드사 환율과 조금 다를 수 있으니 여행 전에 한 번 맞춰 두세요</p>' + [["USD", "🇺🇸 1달러는 몇 원?", 100, "100달러"], ["JPY", "🇯🇵 100엔은 몇 원?", 100, "1만 엔"], ["EUR", "🇪🇺 1유로는 몇 원?", 100, "100유로"]].map(function (x) { return '<div class="px-fl">' + x[1] + '</div><div class="fx-row"><input class="px-in fx-in" id="fx' + x[0] + '" inputmode="numeric" data-n="' + x[2] + '" data-l="' + x[3] + '" value="' + num(R[x[0]]) + '"><span>원</span></div><p class="fx-pv" id="fxp' + x[0] + '"></p>'; }).join("") + '<button class="px-primary" data-px="fxsave" style="margin-top:12px">저장</button>' + closeBtn()); };
  // v574: 환율 칸에 쉼표, 바로 아래 예시 계산
  document.addEventListener("input", function (e) { var el = e.target; if (!el || !el.classList || !el.classList.contains("fx-in")) return; fxPv(el); }, true);
  function fxPv(el) { var v = parseInt(String(el.value).replace(/[^0-9]/g, ""), 10) || 0; if (document.activeElement === el) el.value = v ? num(v) : ""; var p = document.getElementById("fxp" + el.id.slice(2)); if (p) p.textContent = v ? el.getAttribute("data-l") + (/[엔원]$/.test(el.getAttribute("data-l")) ? "이면" : "면") + " 약 " + won(v * +el.getAttribute("data-n")) : ""; }
  var _fx574 = RXK.fxrate; RXK.fxrate = function () { _fx574(); document.querySelectorAll("#sheet .fx-in").forEach(fxPv); };
  try { var fxc = document.createElement("style"); fxc.textContent = ".fx-row{display:flex;align-items:center;gap:8px}.fx-row .px-in{flex:1;text-align:right;font-weight:700}.fx-row span{color:var(--text2);font-weight:600}.fx-pv{margin:4px 2px 0;font-size:12.5px;color:var(--text3);min-height:17px}#app .chmsg{display:flex;flex-direction:column;align-items:center;gap:1px}"; document.head.appendChild(fxc); } catch (e) {}
  RXK.fxsave = function () { var R = {}; ["USD", "JPY", "EUR"].forEach(function (k) { var n = parseWon((document.getElementById("fx" + k) || {}).value); if (n > 0) R[k] = n; }); lsSet("pp-fxr", R); closeSheet(); renderApp(); toast("💱 저장했어요" + (R.USD ? ", 1달러 " + won(R.USD) : "") + (R.JPY ? ", 100엔 " + won(R.JPY) : "")); };
  try { new MutationObserver(function () { try { if (st.tab === "home") { curPaint(); if (!document.getElementById("pxSug")) sgPaint(); } } catch (e) {} }).observe(document.getElementById("app"), { childList: true }); } catch (e) {}
  setTimeout(function () { try { curPaint(); sgPaint(); } catch (e) {} }, 0);
  rxLoop("v449", "루프 13 더 빨리 적기", [["⚡", "내용을 적으면 예전에 적은 내용 제안", "home"], ["🏷️", "제안을 누르면 카테고리 자동", "home"], ["💰", "제안을 누르면 평소 금액도 자동", "home"], ["🧠", "아는 내용이면 카테고리를 알아서 골라요", "home"], ["🔁", "외화로 적고 나면 다시 원화로", "home"], ["💱", "원 글자를 누르면 $ ¥ € 로", "home"], ["🌏", "외화로 적으면 원화로 바꿔 기록", "home"], ["🧾", "원래 외화 금액도 내용에 같이", "home"], ["⚙️", "환율 직접 맞추기", "set"], ["👀", "외화 입력 중 원화 미리 보기", "home"], ["🥇", "많이 쓴 내용부터 제안", "home"], ["💡", "제안 칩 끄기", "set"]]);
  // ═══ 루프 14 (v450): 나만의 홈
  try { var l14css = document.createElement("style"); l14css.textContent =
    ".px-greet{margin:-4px 4px 14px;font-size:14px;color:var(--text2);line-height:1.5;word-break:keep-all}.px-greet b{color:var(--text);font-size:16px}.px-greet .dd{display:inline-block;margin-top:4px;background:var(--card);box-shadow:var(--shadow);border-radius:999px;padding:4px 11px;font-size:13px;color:var(--text);font-weight:600}" +
    "body.px-cmp #app .card{padding:14px 16px;margin-bottom:8px;border-radius:16px}body.px-big #app,body.px-big #sheet{zoom:1.08}" +
    ".px-dec .px-fl{margin-top:14px}.px-swc{display:flex;gap:10px;margin-top:8px}.px-swc button{width:40px;height:40px;border-radius:50%;border:3px solid transparent}.px-swc button.on{border-color:var(--text)}.px-seg2{display:flex;gap:6px;flex-wrap:wrap;margin-top:8px}.px-seg2 button{border:0;border-radius:12px;background:var(--fill);color:var(--text);padding:9px 12px;font-size:14px;font-weight:600}.px-seg2 button.on{background:var(--accent);color:#fff}";
    document.head.appendChild(l14css); } catch (e) {}
  // ①②③④⑥ 시간대 인사말, 별명, 날짜, 월급날과 생일
  function nick() { return (LS.get("pp-nick") || "").trim(); }
  function grHTML() {
    var h = new Date().getHours(), n = nick(), nm = n ? esc(n) + "님" : "", p = keyParts(TODAY), bd = LS.get("pp-bday"), pd = 0;
    try { pd = +pdLoad().day || 0; } catch (e) {}
    var g = h < 5 ? "🌙 아직 깨어 있네요" : h < 11 ? "☀️ 좋은 아침이에요" : h < 14 ? "🍚 점심은 맛있게 먹었어요?" : h < 18 ? "🌤️ 오후도 힘내요" : h < 22 ? "🌆 오늘도 수고했어요" : "🌙 푹 쉬어요";
    if (bd && bd === TODAY.slice(5)) g = "🎂 생일 축하해요"; else if (pd && pd === p.d) g = "💸 월급날이에요! 저금부터 먼저";
    var D = ls("pp-dday", null), dd = "";
    if (D && D.d) { var diff = Math.round((new Date(D.d + "T00:00:00") - new Date(TODAY + "T00:00:00")) / 864e5); if (diff >= 0) dd = '<br><span class="dd" data-px="dday" role="button">' + esc(D.e || "📌") + " " + esc(D.n || "그날") + " " + (diff ? "D-" + diff : "D-DAY") + (D.a > 0 && diff > 0 ? ", 하루 " + won(Math.ceil(D.a / diff / 100) * 100) + "씩" : "") + "</span>"; else if (diff > -8) dd = '<br><span class="dd" data-px="dday" role="button">✅ ' + esc(D.n || "그날") + " 지났어요. 다음 D-day 정하기</span>"; }
    return '<div class="px-greet" id="pxGr"><b>' + g + (nm ? ", " + nm : "") + "</b><br>" + p.m + "월 " + p.d + "일 " + DOW[dow(TODAY)] + "요일" + dd + "</div>";
  }
  function grPaint() { if (st.tab !== "home" || LS.get("pp-greetoff") === "1" || document.getElementById("pxGr")) return; var t = document.querySelector("#app > .top, #app .top"); if (t) t.insertAdjacentHTML("afterend", grHTML()); }
  // ⑥ 생일이면 폭죽 한 번
  setTimeout(function () { try { var bd = LS.get("pp-bday"); if (bd && bd === TODAY.slice(5) && LS.get("pp-bdayx") !== TODAY) { LS.set("pp-bdayx", TODAY); toast("🎂 " + (nick() ? nick() + "님, " : "") + "생일 축하해요! 오늘은 나를 위해 써도 되는 날이에요"); if (typeof wishBurst === "function") wishBurst(["🎂", "🎉", "🎁"]); } } catch (e) {} }, 2500);
  // ⑩⑪ 강조 색 (다크 모드에서도 어울리게)
  var ACC = [["blue", "파랑", "", ""], ["green", "초록", "#0ca678", "#20c997"], ["purple", "보라", "#7048e8", "#9775fa"], ["orange", "주황", "#f76707", "#ff922b"], ["pink", "분홍", "#d6336c", "#f06595"]];
  function accApply() { var a = ACC.filter(function (x) { return x[0] === LS.get("pp-accent"); })[0], el = document.getElementById("pxAcc"); if (!el) { el = document.createElement("style"); el.id = "pxAcc"; document.head.appendChild(el); } el.textContent = a && a[2] ? ":root:root{--accent:" + a[2] + "}@media (prefers-color-scheme: dark){:root:root{--accent:" + a[3] + "}}" : ""; }
  accApply();
  // ⑬⑭ 촘촘하게, 글자 크게
  function lookApply() { document.body.classList.toggle("px-cmp", LS.get("pp-cmp") === "1"); document.body.classList.toggle("px-big", LS.get("pp-big") === "1"); }
  lookApply();
  // ⑫ 시작 탭
  var STT = [["home", "홈"], ["analysis", "분석"], ["history", "내역"], ["challenge", "챌린지"]];
  (function () { var t = LS.get("pp-starttab"); if (t && t !== "home" && !location.search && !location.hash) setTimeout(function () { try { if (st.tab === "home" && !document.body.classList.contains("sheet-open")) go(t); } catch (e) {} }, 60); })();
  // ⑮ 홈 꾸미기 한곳에서
  RXS.push(function () { return '<button class="rowbtn" data-px="deco">🎨 홈 꾸미기</button>'; });
  RXK.deco = function () {
    var bd = LS.get("pp-bday") || "", acc = LS.get("pp-accent") || "blue", stt = LS.get("pp-starttab") || "home", D = ls("pp-dday", null) || {}, on = function (k) { return LS.get(k) === "1"; };
    var mo = "", da = ""; for (var m = 1; m <= 12; m++) mo += '<option value="' + pad2(m) + '"' + (bd.slice(0, 2) === pad2(m) ? " selected" : "") + ">" + m + "월</option>"; for (var d = 1; d <= 31; d++) da += '<option value="' + pad2(d) + '"' + (bd.slice(3) === pad2(d) ? " selected" : "") + ">" + d + "일</option>";
    sheet('<div class="px-dec"><div class="title" style="font-size:20px">🎨 홈 꾸미기</div>' +
      '<div class="px-fl">🙋 뭐라고 부를까요?</div><input class="px-in" id="dcNick" maxlength="10" placeholder="별명 (비워 두면 이름 없이)" value="' + esc(nick()) + '">' +
      '<div class="px-fl">🎂 생일</div><div style="display:flex;gap:8px"><select id="dcBm" class="px-in" aria-label="생일 달"><option value="">월</option>' + mo + '</select><select id="dcBd" class="px-in" aria-label="생일 날"><option value="">일</option>' + da + "</select></div>" +
      '<div class="px-fl">📌 D-day 하나</div><div style="display:flex;gap:8px"><input class="px-in" id="dcDe" maxlength="2" aria-label="D-day 그림" style="width:56px;text-align:center" placeholder="✈️" value="' + esc(D.e || "") + '"><input class="px-in" id="dcDn" maxlength="14" placeholder="예: 제주 여행" value="' + esc(D.n || "") + '" style="flex:1"></div><div style="display:flex;gap:8px;margin-top:8px"><input class="px-in" id="dcDd" type="date" aria-label="D-day 날짜" value="' + esc(D.d || "") + '" style="flex:1"><input class="px-in" id="dcDa" inputmode="numeric" placeholder="모을 돈 (선택)" value="' + (D.a ? num(D.a) : "") + '" style="flex:1"></div>' +
      '<div class="px-fl">🎨 강조 색</div><div class="px-swc">' + ACC.map(function (a) { return '<button data-px="dcacc" data-v="' + a[0] + '" aria-label="' + a[1] + '" class="' + (a[0] === acc ? "on" : "") + '" style="background:' + (a[2] || "#3182f6") + '"></button>'; }).join("") + "</div>" +
      '<div class="px-fl">🚪 앱을 열면 먼저</div><div class="px-seg2">' + STT.map(function (t) { return '<button data-px="dcstt" data-v="' + t[0] + '" class="' + (t[0] === stt ? "on" : "") + '">' + t[1] + "</button>"; }).join("") + "</div>" +
      '<div class="px-fl">👓 보기</div><div class="px-seg2"><button data-px="dctog" data-v="pp-cmp" class="' + (on("pp-cmp") ? "on" : "") + '">촘촘하게</button><button data-px="dctog" data-v="pp-big" class="' + (on("pp-big") ? "on" : "") + '">글자 크게</button><button data-px="dctog" data-v="pp-greetoff" class="' + (on("pp-greetoff") ? "on" : "") + '">인사말 숨기기</button></div>' +
      '<button class="px-primary" data-px="dcsave" style="margin-top:16px">저장</button>' + closeBtn() + "</div>");
  };
  RXK.dcacc = function (v, b) { LS.set("pp-accent", v); accApply(); document.querySelectorAll('[data-px="dcacc"]').forEach(function (x) { x.classList.toggle("on", x === b); }); };
  RXK.dcstt = function (v, b) { LS.set("pp-starttab", v); document.querySelectorAll('[data-px="dcstt"]').forEach(function (x) { x.classList.toggle("on", x === b); }); };
  RXK.dctog = function (v, b) { LS.set(v, LS.get(v) === "1" ? "0" : "1"); b.classList.toggle("on", LS.get(v) === "1"); lookApply(); };
  RXK.dcsave = function () {
    var g = function (id) { return ((document.getElementById(id) || {}).value || "").trim(); };
    LS.set("pp-nick", g("dcNick").slice(0, 10)); var bm = g("dcBm"), bdd = g("dcBd"); LS.set("pp-bday", bm && bdd ? bm + "-" + bdd : "");
    var dn = g("dcDn"), dd = g("dcDd"); if (dn && /^\d{4}-\d{2}-\d{2}$/.test(dd)) lsSet("pp-dday", { n: dn, d: dd, e: g("dcDe"), a: parseWon(g("dcDa")) || 0 }); else if (!dn && !dd) lsSet("pp-dday", null);
    closeSheet(); renderApp(); toast("🎨 " + (nick() ? nick() + "님만의 " : "나만의 ") + "홈으로 꾸몄어요");
  };
  RXK.dday = function () { RXK.deco(); setTimeout(function () { var e = document.getElementById("dcDn"); if (e) e.scrollIntoView({ block: "center" }); }, 50); };
  try { new MutationObserver(function () { try { grPaint(); } catch (e) {} }).observe(document.getElementById("app"), { childList: true }); } catch (e) {}
  setTimeout(function () { try { grPaint(); } catch (e) {} }, 0);
  rxLoop("v450", "루프 14 나만의 홈", [["☀️", "홈 위에 시간대별 인사말", "home"], ["🙋", "부를 별명 정하기", "set"], ["📅", "오늘 날짜와 요일", "home"], ["💸", "월급날엔 월급날 인사", "home"], ["🎂", "생일 정하기", "set"], ["🎉", "생일엔 축하 인사와 폭죽", "home"], ["📌", "D-day 하나 정하기", "set"], ["🐷", "D-day까지 하루에 모을 돈", "home"], ["✅", "D-day 지나면 다음 D-day 안내", "home"], ["🎨", "강조 색 5가지", "set"], ["🌙", "강조 색은 다크 모드에 맞춰 밝게", "set"], ["🚪", "앱을 열면 먼저 볼 탭", "set"], ["📐", "촘촘하게 보기", "set"], ["🔍", "글자 크게 보기", "set"], ["🖌️", "홈 꾸미기 한곳에서", "set"]]);
  // ═══ 루프 15 (v451): 정리와 마무리
  // ①②③④ 홈 알림 카드는 한 번에 2개까지, 끝내면 다음 차례 (꼬집이 휴무 중엔 쉬어요)
  var NUDGE = ["care", "wready", "yr", "nyr", "mcheck", "sat", "pledge", "worry"], NUDGE_ALL = 0;
  var rxHome15 = RX.home; RX.home = function (parts, s) {
    rxHome15(parts, s); var on = NUDGE.filter(function (k) { return parts[k]; }), off = window.ppOff && ppOff();
    var keep = off ? on.filter(function (k) { return k === "care"; }) : NUDGE_ALL ? on : on.slice(0, 2);
    on.forEach(function (k) { if (keep.indexOf(k) < 0) parts[k] = ""; });
    var hid = on.length - keep.length; if (hid > 0 && !off && keep.length) { var last = keep[keep.length - 1]; parts[last] += '<button class="px-more" data-px="nudgeall" style="margin:-4px 0 12px">🔔 알림 ' + hid + "개 더 보기</button>"; }
  };
  RXK.nudgeall = function () { NUDGE_ALL = 1; renderApp(); };
  // ⑩ 2월 첫 주: 1월 다짐 돌아보기
  rxAddSec("nyr", "🎍 1월 다짐 돌아보기", "budget", true);
  RXH.nyr = function () { var N = ls("pp-ny", {}) || {}; if (!N.p || !N.p.length || N.y !== TODAY.slice(0, 4) || TODAY.slice(5, 7) !== "02" || +TODAY.slice(8) > 7 || LS.get("pp-nyr") === N.y) return ""; return '<div class="card px-x"><div class="title">🎍 1월 다짐, 어땠어요?</div><div class="px-xsub">' + N.p.length + "개 다짐을 한 달 동안 챙겼어요. 솔직하게 골라 봐요</div><div class=\"px-scale\">" + rxBtn("nyr", 2, "😀 잘 지켰어") + rxBtn("nyr", 1, "😐 반쯤") + rxBtn("nyr", 0, "😣 어려웠어") + "</div></div>"; };
  RXK.nyr = function (v) { var N = ls("pp-ny", {}) || {}; LS.set("pp-nyr", N.y || TODAY.slice(0, 4)); renderApp(); toast({ "2": "😀 대단해요! 2월에도 그대로 가요", "1": "😐 반이면 충분히 잘한 거예요. 제일 쉬운 하나만 남겨 봐요", "0": "😣 괜찮아요. 다짐을 하나로 줄이면 훨씬 쉬워져요" }[v]); if (+v < 2) setTimeout(function () { RXK.ny(); }, 900); };
  // ⑤ 인사말을 누르면 홈 꾸미기
  document.addEventListener("click", function (ev) { var g = ev.target.closest && ev.target.closest("#pxGr"); if (g && !ev.target.closest("[data-px]")) RXK.deco(); });
  // ⑥ 0원 행복 한 줄은 엔터로 저장
  document.addEventListener("keydown", function (ev) { if (ev.key === "Enter" && !ev.isComposing && ev.target && ev.target.id === "pxJoy") { ev.preventDefault(); RXK.joy(); } });
  // ⑦ 생일엔 하루 몫 넘겨도 다그치지 않아요
  var _lt15 = window.ppxLeftTxt; window.ppxLeftTxt = function (k) { if (LS.get("pp-bday") && LS.get("pp-bday") === TODAY.slice(5) && LS.get("pp-over2") !== TODAY) LS.set("pp-over2", TODAY); return _lt15(k); };
  // ⑧ 올해 돌아보기: 작년과 비교
  var _yr15 = RXK.yr; RXK.yr = function () {
    _yr15(); var R = yrStats(yrYear()), P = yrStats(yrYear() - 1), sh = document.getElementById("sheet"); if (!R || !P || !sh || !R.avg || !P.avg) return;
    var d = R.avg - P.avg, x = sh.querySelector(".px-ytitle"); if (x) x.insertAdjacentHTML("afterend", '<div class="px-yrow"><span>' + (d <= 0 ? "📉" : "📈") + "</span><div>작년보다 한 달 평균 <b>" + short(Math.abs(d)) + (d <= 0 ? " 덜" : " 더") + "</b> 썼어요" + (d <= 0 ? ". 1년 동안 쌓인 실력이에요" : ". 물가 탓도 있으니 자책은 금지") + "</div></div>");
  };
  // ⑨ 분석 탭에서도 올해 돌아보기
  RXA.push(function () { return ""; /* v543: 2026년 결산과 겹쳐서 뺌, 설정에서 열 수 있어요 */ if (!yrWin() || !yrStats(yrYear())) return ""; return '<div class="card px-x"><div class="title">🎞️ ' + yrYear() + '년 돌아보기</div><div class="px-xsub">올해 내 돈 이야기를 1분 만에</div><div class="px-xbtns">' + rxBtn("yr", null, "열기", "pri") + "</div></div>"; });
  // ⑪ 스냅샷은 백업에 안 들어간다는 안내
  var _ds15 = RXK.dsafe; RXK.dsafe = function () { _ds15(); var b = document.querySelector("#sheet .px-fl"); if (b) b.insertAdjacentHTML("beforebegin", '<div class="px-yrow"><span>📸</span><div>자동 스냅샷 ' + snLoad().length + "개는 이 폰에만 따로 있어요. 용량 때문에 백업 메모엔 안 들어가요</div></div>"); };
  // ⑫ 다크 모드에서 새 카드 줄 색 보정
  try { var l15css = document.createElement("style"); l15css.textContent = ".px-yrow{border-top-color:var(--line)}@media (prefers-color-scheme: dark){.px-sug button,.px-ytitle{background:rgba(255,255,255,.08)}}"; document.head.appendChild(l15css); } catch (e) {}
  // ⑬⑭ 외화로 적는 중엔 원화 금액 칩과 원화 자동 채우기를 멈춰요
  var _sg15 = sgPaint; sgPaint = function () { _sg15(); if (PXQ.cur && PXQ.cur !== "KRW") { var b = document.getElementById("pxSug"); if (b) b.querySelectorAll('[data-px="qamt"], b').forEach(function (x) { x.remove(); }); if (b && !b.children.length) b.style.display = "none"; } };
  var _qs15 = RXK.qsug; RXK.qsug = function (v) { if (PXQ.cur && PXQ.cur !== "KRW") { var A = document.getElementById("pxAmt"), a = A ? A.value : ""; _qs15(v); if (A && document.getElementById("pxAmt")) document.getElementById("pxAmt").value = a; amtRead(); return; } _qs15(v); };
  // ⑮ D-day 당일엔 폭죽 한 번
  setTimeout(function () { try { var D = ls("pp-dday", null); if (D && D.d === TODAY && LS.get("pp-ddayx") !== TODAY) { LS.set("pp-ddayx", TODAY); toast("🎉 " + (D.e || "📌") + " " + (D.n || "그날") + " D-DAY! 기다린 만큼 즐겨요"); if (typeof wishBurst === "function") wishBurst(["🎉", D.e || "✨", "🥳"]); } } catch (e) {} }, 3200);
  rxLoop("v451", "루프 15 정리와 마무리", [["🔔", "홈 알림 카드는 한 번에 2개까지", "home"], ["➡️", "하나 끝내면 다음 알림 차례", "home"], ["👀", "알림 더 보기", "home"], ["😴", "꼬집이 휴무 중엔 알림 카드도 쉬어요", "home"], ["👆", "인사말을 누르면 홈 꾸미기", "home"], ["⏎", "0원 행복 한 줄은 엔터로 저장", "home"], ["🎂", "생일엔 하루 몫 넘겨도 다그치지 않아요", "home"], ["📉", "올해 돌아보기에 작년과 비교", "home"], ["🎞️", "분석 탭에서도 올해 돌아보기", "analysis"], ["🎍", "2월 첫 주 1월 다짐 돌아보기", "home"], ["📸", "스냅샷은 백업과 따로라는 안내", "set"], ["🌙", "다크 모드에서 새 카드 색 보정", "home"], ["🧾", "외화 입력 중엔 원화 금액 자동 채우기 멈춤", "home"], ["🎉", "D-day 당일 폭죽", "home"]]);
  // ═══ 루프 16 (v453): 내역 탭 더 똑똑하게
  try { var l16css = document.createElement("style"); l16css.textContent =
    ".px-hx{display:flex;gap:6px;overflow-x:auto;margin:-2px 0 10px;padding-bottom:2px;scrollbar-width:none}.px-hx::-webkit-scrollbar{display:none}.px-hx button{flex:none;border:0;border-radius:999px;background:var(--card);box-shadow:var(--shadow);color:var(--text);padding:7px 12px;font-size:13px;font-weight:600;white-space:nowrap}.px-hx button small{color:var(--text2);font-weight:500;margin-left:4px}" +
    ".px-wk{display:flex;justify-content:space-between;margin:14px 0 0;padding:7px 12px;border-radius:10px;background:var(--fill);font-size:12px;font-weight:700;color:var(--text2)}.px-dbar{display:block;height:2px;border-radius:2px;background:var(--fill);margin:4px 0 2px;overflow:hidden}.px-dbar i{display:block;height:100%;background:var(--accent);border-radius:2px}.px-dbar.over i{background:#ef4444;opacity:.45}.dhd .px-od{color:#ef4444;margin-left:4px}.dsec.px-we .dhd>span:first-child{color:var(--accent)}" +
    ".px-top5 summary.title{margin:0;display:flex;justify-content:space-between;align-items:center}.px-top5 summary::-webkit-details-marker{display:none}.px-top5:not([open]){padding-top:16px;padding-bottom:16px}.px-top5[open] summary{margin-bottom:8px}.px-top5[open] summary small{display:none}" +
    ".px-qh{display:flex;gap:6px;flex-wrap:wrap;margin:-4px 0 10px}.px-qh button{border:0;border-radius:999px;background:var(--fill);color:var(--text2);padding:6px 10px;font-size:12px}";
    document.head.appendChild(l16css); } catch (e) {}
  function hxMonth() { var s = window.PP_LAST_S; return (s && s.entries) || []; }
  function hxPlain() { return !st.q.trim() && (!st.filter || st.filter === "all") && !st.cat && !st.sel; }
  function hxQh() { return ls("pp-qhist", []) || []; }
  if (typeof viewHistory === "function") {
    var _vh16 = viewHistory; viewHistory = function () {
      var h = _vh16(), L = hxMonth(), V = L.filter(function (e) { return xVar(e) > 0; }), add = "", q = st.q.trim();
      // ③⑬ 카테고리 칩 (이번 달 금액과 함께)
      if (!st.cat && !q && V.length) { var C = {}; V.forEach(function (e) { C[e.cat] = (C[e.cat] || 0) + xVar(e); }); var cs = Object.keys(C).sort(function (a, b) { return C[b] - C[a]; }).slice(0, 8); add += '<div class="px-hx">' + cs.map(function (c) { return '<button data-cat="' + esc(c) + '">' + esc(c) + "<small>" + short(C[c]) + "</small></button>"; }).join("") + "</div>"; }
      // ④ #태그 칩
      var T = {}; L.forEach(function (e) { (String(e.item || "").match(/#[^\s#,]+/g) || []).forEach(function (t) { T[t] = (T[t] || 0) + e.amount; }); });
      var tk = Object.keys(T); if (tk.length && !q) add += '<div class="px-hx">' + tk.slice(0, 8).map(function (t) { return '<button data-px="hxq" data-v="' + esc(t) + '">' + esc(t) + "<small>" + short(T[t]) + "</small></button>"; }).join("") + "</div>";
      // ⑪ 최근 검색어
      var QH = hxQh(); if (!q && QH.length) add += '<div class="px-qh">' + QH.slice(0, 5).map(function (x) { return '<button data-px="hxq" data-v="' + esc(x) + '">🕘 ' + esc(x) + "</button>"; }).join("") + '<button data-px="hxqx">지우기</button></div>';
      if (add) h = h.replace(/(<div class="card hsum">)/, add + "$1");
      // ②⑨ 검색 요약 + 지난달과 비교
      if (q) { var ql = q.toLowerCase(), R = L.filter(function (e) { return (e.cat + " " + e.item).toLowerCase().indexOf(ql) >= 0; }); if (R.length >= 2) { var big = R.reduce(function (a, e) { return e.amount > a.amount ? e : a; }), tot = R.reduce(function (a, e) { return a + e.amount; }, 0), s = window.PP_LAST_S, pm = 0; try { var py = xPrevYM(s.y, s.m, 1), pk = py[0] + "-" + pad2(py[1]); pm = nowE().filter(function (e) { return e.key.slice(0, 7) === pk && (e.cat + " " + e.item).toLowerCase().indexOf(ql) >= 0; }).length; } catch (x) {} h = h.replace(/(<div class="card hsum">)/, '<div class="px-hx" style="flex-wrap:wrap"><button>평균<small>' + won(Math.round(tot / R.length / 10) * 10) + "</small></button><button>가장 큰<small>" + won(big.amount) + "</small></button><button>지난달<small>" + pm + "번 → 이번 달 " + R.length + "번</small></button></div>$1"); } }
      /* v549: 이달 큰 지출 TOP 5는 바로 아래 '금액 큰 순' 단추와 겹쳐서 뺌 */
      // ⑧ 지금 목록 복사
      h = h.replace(/(<div class="presshint">)/, '<button class="px-more" data-px="hxcopy" style="margin:6px 0">📋 지금 보이는 목록 복사</button>' + (st.mk > 0 && !st.q ? '<button class="px-more" data-px="mkprev" style="margin:0 0 6px">◀ ' + (MK[st.mk - 1] % 12 + 1) + "월 내역 보기</button>" : "") + '$1');
      return h;
    };
  }
  // ⑤⑥⑦⑭ 주별 소계, 하루 몫 막대, 넘긴 날 표시, 주말 색
  function hxDeco() {
    return;
    if (st.tab !== "history") return; var box = document.querySelector("#app .card.hist"); if (!box || box.getAttribute("data-px16")) return; box.setAttribute("data-px16", "1");
    var s = window.PP_LAST_S, pd = s && s.budget && s.days ? Math.max(0, s.budget - (s.fixedPlan || 0)) / s.days : 0, M = {}, k = s && s.days ? s.y + "-" + pad2(s.m) + "-01" : null;
    if (k) for (var i = 0; i < 31; i++) { var kk = addDays(k, i); if (kk.slice(0, 7) !== k.slice(0, 7)) break; M[dateLabel(kk)] = kk; }
    var V = {}; hxMonth().forEach(function (e) { V[e.key] = (V[e.key] || 0) + xVar(e); });
    var lastW = null, secs = box.querySelectorAll(".dsec");
    secs.forEach(function (sec) {
      var lb = sec.querySelector(".dhd span"), key = lb && M[lb.textContent.trim()]; if (!key) return; var d = dow(key);
      if (d === 0 || d === 6) sec.classList.add("px-we");
      var v = V[key] || 0; if (pd && v && hxPlain()) { var hd = sec.querySelector(".dhd"); hd.insertAdjacentHTML("afterend", '<span class="px-dbar' + (v > pd ? " over" : "") + '"><i style="width:' + Math.min(100, Math.round(v / pd * 100)) + '%"></i></span>'); if (v > pd) lb.insertAdjacentHTML("beforeend", '<span class="px-od">●</span>'); }
      var w = mondayOf(key); if (hxPlain() && w !== lastW) { lastW = w; var w1 = w < key.slice(0, 8) + "01" ? key.slice(0, 8) + "01" : w; var ws = 0, n = 0; for (var j = 0; j < 7; j++) { var x = addDays(w, j); if (x.slice(0, 7) === key.slice(0, 7)) { ws += V[x] || 0; n++; } } sec.insertAdjacentHTML("beforebegin", '<div class="px-wk"><span>' + keyParts(w1).m + "/" + keyParts(w1).d + "~" + keyParts(addDays(w, 6) > key.slice(0, 8) + "31" ? key : addDays(w, 6)).d + "</span><span>생활비 " + won(ws) + "</span></div>"); }
    });
  }
  RXK.hxq = function (v) { st.q = v; renderApp(); };
  RXK.hxqx = function () { lsSet("pp-qhist", []); renderApp(); };
  document.addEventListener("change", function (ev) { if (ev.target && ev.target.id === "q") { var v = ev.target.value.trim(); if (v.length < 2) return; var Q = hxQh().filter(function (x) { return x !== v; }); Q.unshift(v); lsSet("pp-qhist", Q.slice(0, 8)); } });
  RXK.hxcopy = function () {
    var out = []; document.querySelectorAll("#app .card.hist .dsec").forEach(function (sec) { var lb = sec.querySelector(".dhd span"); out.push("[" + (lb ? lb.textContent.replace("●", "").trim() : "") + "]"); sec.querySelectorAll(".it .main").forEach(function (m) { var n = m.querySelector(".n"), row = m.closest(".it"), a = row && row.querySelector(".a"); out.push("- " + (n ? n.textContent.trim() : "") + (a ? " " + a.textContent.trim() : "")); }); });
    var t = out.join("\n"); if (!t) { toast("복사할 내역이 없어요"); return; } try { navigator.clipboard.writeText(t).then(function () { toast("📋 " + out.filter(function (x) { return x[0] === "-"; }).length + "건 복사했어요. 정산할 때 붙여 넣어요"); }, function () { toast("복사가 안 됐어요"); }); } catch (e) { toast("복사가 안 됐어요"); }
  };
  // ⑫ 이번 달 무지출 날 수 + ⑩ 지난달 이맘때 비교 (요약 카드 한 줄)
  function hxSumLine() {
    if (st.tab !== "history" || !hxPlain() || document.getElementById("pxHs")) return; var c = document.querySelector("#app .card.hsum"), s = window.PP_LAST_S; if (!c || !s || !s.isCurrent) return;
    var el = s.elapsed || 0, py = xPrevYM(s.y, s.m, 1), pk = py[0] + "-" + pad2(py[1]) + "-", pv = 0; nowE().forEach(function (e) { if (e.key.slice(0, 8) === pk && +e.key.slice(8) <= el) pv += xVar(e); });
    var cv = hxMonth().reduce(function (a, e) { return a + xVar(e); }, 0), d = cv - pv;
    (c.firstElementChild || c).insertAdjacentHTML("beforeend", '<div class="hplan" id="pxHs">' + (s.noSpend ? "🌱 무지출 " + s.noSpend + "일" + (pv && el >= 3 ? ", " : "") : pv && el >= 3 ? "📊 " : "이번 달 첫 무지출을 기다려요") + (pv && el >= 3 ? "지난달 이맘때보다 <span style=\"white-space:nowrap\">" + short(Math.abs(d)) + (d > 0 ? "원 더 썼어요" : "원 덜 썼어요") + "</span>" : "") + "</div>");
  }
  try { new MutationObserver(function () { try { hxDeco(); hxSumLine(); } catch (e) { console.error(e); } }).observe(document.getElementById("app"), { childList: true }); } catch (e) {}
  rxLoop("v453", "루프 16 내역 탭 더 똑똑하게", [["💰", "이달 큰 지출 TOP 5", "history"], ["🔍", "검색하면 평균과 가장 큰 금액", "history"], ["🏷️", "내역 위 카테고리 칩", "history"], ["#️⃣", "메모 속 #태그 칩", "history"], ["📋", "지금 보이는 목록 복사", "history"], ["🔁", "검색어 지난달과 횟수 비교", "history"], ["🕰️", "지난달 이맘때보다 얼마나", "history"], ["🕘", "최근 검색어", "history"], ["🌱", "이번 달 무지출 날 수", "history"], ["💵", "카테고리 칩마다 이번 달 금액", "history"], ["📅", "이달 가장 많이 쓴 날", "history"]]);
  // ═══ 루프 17 (v454): 카드와 결제수단
  function cdStat(ym, lim) {
    var R = { C: {}, T: { 체크: 0, 신용: 0, 기타: 0 }, N: {}, small: 0, smallA: 0, nocard: 0, tot: 0, D: {}, we: 0, CC: {} };
    nowE().forEach(function (e) { if (e.key.slice(0, 7) !== ym || lim && +e.key.slice(8) > lim) return; var v = xVar(e); if (!v) return; R.tot += v; if (!e.card || e.card === "기타") R.nocard++; var c = cardOf(e.card, CARDS), lb = e.card ? c.label : "카드 없음", ty = c.type === "체크" || c.type === "신용" ? c.type : "기타";
      R.C[lb] = (R.C[lb] || 0) + v; R.N[lb] = (R.N[lb] || 0) + 1; R.T[ty] += v; if (v < 10000) { R.small++; R.smallA += v; } var dk = e.key + "|" + lb; R.D[dk] = (R.D[dk] || 0) + 1; var d = dow(e.key); if (d === 0 || d === 6) R.we += v; R.CC[lb] = R.CC[lb] || {}; R.CC[lb][e.cat] = (R.CC[lb][e.cat] || 0) + v; });
    return R;
  }
  RXA.push(function (s) {
    if (!s || !s.y) return ""; var ym = s.y + "-" + pad2(s.m), R = cdStat(ym); if (R.tot < 30000) return ""; var py = xPrevYM(s.y, s.m, 1), P = cdStat(py[0] + "-" + pad2(py[1]), s.isCurrent ? s.elapsed : 0);
    var ks = Object.keys(R.C).sort(function (a, b) { return R.C[b] - R.C[a]; }), mx = R.C[ks[0]], h = "", inc = (SET.profile && +SET.profile.income) || 0;
    // ①⑥⑨ 카드별 금액, 평균 결제, 지난달 대비
    h += ks.slice(0, 5).map(function (k) { var d = R.C[k] - (P.C[k] || 0); return '<div class="px-yrow"><span>💳</span><div style="flex:1"><b>' + esc(k) + "</b> " + won(R.C[k]) + " <small>" + R.N[k] + "번, 평균 " + short(Math.round(R.C[k] / R.N[k])) + (P.C[k] ? ", 지난달 이맘때보다 " + short(Math.abs(d)) + (d >= 0 ? "원 더" : "원 덜") : "") + '</small><span class="px-dbar"><i style="width:' + Math.round(R.C[k] / mx * 100) + '%"></i></span></div></div>'; }).join("");
    // ②⑦⑩ 체크, 신용, 기타 비율
    var cp = Math.round(R.T.체크 / R.tot * 100), cr = Math.round(R.T.신용 / R.tot * 100), ot = 100 - cp - cr;
    h += '<div class="px-bar2" style="margin-top:10px"><i style="width:' + cp + '%;background:#22c55e"></i><i style="width:' + cr + '%;background:#f59e0b"></i><i style="flex:1;background:var(--fill)"></i></div><div class="px-xsub">체크 ' + cp + "%, 신용 " + cr + "%" + (ot > 0 ? ", 기타 " + ot + "%" : "") + "</div>";
    var tips = [];
    if (cr >= 50) tips.push("🚨 생활비 절반 넘게 신용카드예요. 다음 달 결제일에 한꺼번에 나가요. 체크카드로 쓰면 남은 돈이 바로 보여요");
    // ④ 소득공제 한 줄
    if (inc && R.T.신용 > 0) tips.push("🧾 연말정산: 총급여의 25%를 넘게 쓴 뒤부터는 체크카드 공제율(30%)이 신용카드(15%)의 두 배예요. 한 해에 " + short(Math.round(inc * 12 * 0.25 / 10000) * 10000) + " 넘게 쓰는 사람이라면 그다음부턴 체크카드가 유리해요");
    // ⑤ 가장 많이 쓴 카드의 주 카테고리
    var cc = R.CC[ks[0]], tc = cc && Object.keys(cc).sort(function (a, b) { return cc[b] - cc[a]; })[0]; if (tc) tips.push("🔎 " + esc(ks[0]) + " 결제는 주로 <b>" + esc(tc) + "</b>에 써요 (" + short(cc[tc]) + ")");
    // ⑫ 티끌 결제
    /* v489: 1만원 미만 티끌은 "이번 달 분석"의 습관 줄과 겹쳐서 뺐어요 */
    // ⑬ 하루에 같은 카드 3번 이상
    var hot = Object.keys(R.D).filter(function (k) { return R.D[k] >= 3; }).length; if (hot) tips.push("⚡ 하루에 같은 카드로 3번 넘게 긁은 날 " + hot + "일. 그런 날은 지갑을 집에 두고 나가 봐요");
    // ⑭ 주말 비중
    var wp = Math.round(R.we / R.tot * 100); if (false && wp >= 40) tips.push("🎉 생활비의 " + wp + "%가 주말에 나가요. 주말 예산 카드를 켜 두면 좋아요");
    // ⑪ 카드 정보 없는 기록
    if (R.nocard >= 3) tips.push("❔ 카드가 안 적힌 기록 " + R.nocard + "건. 빠른 기록에서 기본 카드를 정해 두면 자동으로 붙어요");
    return '<div class="card px-x" id="pxCd"><div class="title">💳 결제수단 한눈에 <small>' + s.m + "월</small></div>" + h + (tips.length ? '<div class="px-xsub" style="margin-top:10px;color:var(--text)">' + tips.join("<br><br>") + "</div>" : "") + "</div>";
  });
  JUMPS.push(["💳 결제수단", "결제수단 한눈에"]);
  // ⑮ 빠른 기록 기본 카드 정하기
  RXS.push(function () { var d = LS.get("pp-defcard"), c = d ? cardOf(d, CARDS) : null; return CARDS.length ? '<button class="rowbtn" data-px="defcard">💳 빠른 기록 기본 카드: ' + (c ? esc(c.label) : "최근 쓴 카드") + "</button>" : ""; });
  RXK.defcard = function () { var d = LS.get("pp-defcard") || ""; sheet('<div class="title" style="font-size:20px">💳 빠른 기록 기본 카드</div><p class="px-sub">빠른 기록을 열면 이 카드가 먼저 골라져 있어요</p><div class="px-seg2">' + [["", "최근 쓴 카드"]].concat(CARDS.map(function (c) { return [c.key, c.label]; })).map(function (x) { return '<button data-px="defcset" data-v="' + esc(x[0]) + '" class="' + (x[0] === d ? "on" : "") + '">' + esc(x[1]) + "</button>"; }).join("") + "</div>" + closeBtn()); };
  RXK.defcset = function (v) { LS.set("pp-defcard", v || ""); if (v) PXQ.card = v; else PXQ.card = ""; closeSheet(); renderApp(); toast(v ? "💳 " + cardOf(v, CARDS).label + "로 먼저 적을게요" : "최근 쓴 카드로 적을게요"); };
  (function () { var d = LS.get("pp-defcard"); if (d && CARDS.some(function (c) { return c.key === d; })) PXQ.card = d; })();
  var _qa17 = quickAdd; quickAdd = function (f) { var r = _qa17(f), d = LS.get("pp-defcard"); if (d && CARDS.some(function (c) { return c.key === d; })) PXQ.card = d; return r; };
  rxLoop("v454", "루프 17 카드와 결제수단", [["💳", "분석 탭 결제수단 한눈에", "analysis"], ["📊", "카드별 이번 달 금액 막대", "analysis"], ["🔢", "카드별 횟수와 평균 결제", "analysis"], ["↕️", "카드별 지난달 이맘때 대비", "analysis"], ["🟢", "체크, 신용, 기타 비율", "analysis"], ["🚨", "신용카드가 절반 넘으면 알려요", "analysis"], ["🧾", "연말정산 체크카드 공제 한 줄", "analysis"], ["🔎", "가장 많이 쓴 카드의 주 카테고리", "analysis"], ["🪙", "1만원 안 되는 티끌 결제 모아 보기", "analysis"], ["⚡", "하루에 같은 카드 3번 넘게 긁은 날", "analysis"], ["🎉", "주말 결제 비중", "analysis"], ["❔", "카드 없는 기록 알림", "analysis"], ["🧭", "분석 바로 가기에 결제수단", "analysis"], ["📌", "빠른 기록 기본 카드 정하기", "set"], ["🔁", "기록 뒤에도 기본 카드 유지", "home"]]);
  // ═══ 루프 18 (v455): 7일 미니 챌린지
  try { var l18css = document.createElement("style"); l18css.textContent = ".px-mdots{display:flex;gap:5px;margin:10px 0 4px}.px-mdots i{flex:1;height:30px;border-radius:9px;background:var(--fill);display:flex;align-items:center;justify-content:center;font-style:normal;font-size:14px}.px-mdots i.ok{background:#22c55e;color:#fff}.px-mdots i.no{background:#fca5a5;color:#fff}.px-mdots i.now{outline:2px solid var(--accent)}"; document.head.appendChild(l18css); } catch (e) {}
  var MCH = [["cafe", "☕ 카페 안 가기", function (e) { return /카페|커피/.test(e.cat + " " + (e.item || "")); }, "카페"],
    ["deliv", "🛵 배달 안 시키기", function (e) { return /배달/.test(e.cat + " " + (e.item || "")); }, "배달"],
    ["conv", "🏪 편의점 안 가기", function (e) { return /편의점/.test(e.cat + " " + (e.item || "")); }, "편의점"],
    ["taxi", "🚕 택시 안 타기", function (e) { return /택시/.test(e.cat + " " + (e.item || "")); }, "택시"],
    ["shop", "🛍️ 쇼핑 멈추기", function (e) { return /쇼핑|옷/.test(e.cat + " " + (e.item || "")); }, "쇼핑"],
    ["day1", "💸 하루 1만원 이하", null, ""]];
  function mchDef(id) { return MCH.filter(function (x) { return x[0] === id; })[0]; }
  function mchDay(def, k) { var L = nowE().filter(function (e) { return e.key === k && xVar(e) > 0; }); return def[2] ? !L.some(def[2]) : L.reduce(function (a, e) { return a + xVar(e); }, 0) <= 10000; }
  function mchCur() { var M = ls("pp-mch", null); return M && M.id && mchDef(M.id) ? M : null; }
  function mchProg(M) { var def = mchDef(M.id), r = []; for (var i = 0; i < M.len; i++) { var k = addDays(M.s, i); r.push(k > TODAY ? "" : k === TODAY ? (mchDay(def, k) ? "now" : "no") : mchDay(def, k) ? "ok" : "no"); } return r; }
  function mchPast(def) { var a = 0, b = addDays(TODAY, -28); nowE().forEach(function (e) { if (e.key >= b && e.key < TODAY && xVar(e) > 0 && (def[2] ? def[2](e) : 1)) a += xVar(e); }); return a / 28; }
  // ⑪ 추천: 최근 4주 가장 많이 쓴 쪽
  function mchRec() { var best = null, bv = 0; MCH.forEach(function (d) { if (!d[2]) return; var v = mchPast(d); if (v > bv) { bv = v; best = d[0]; } }); return best; }
  RXC.unshift(function () {
    var M = mchCur();
    if (!M) { var rc = mchRec(), D = ls("pp-mchdone", []) || []; return '<div class="card px-x"><div class="title">🧩 7일 미니 챌린지' + (D.length ? " <small>완주 " + D.length + "번</small>" : "") + '</div><div class="px-xsub">무지출이 어렵다면 딱 하나만 끊어 봐요. 7일이면 습관이 보여요</div><div class="px-seg2">' + MCH.map(function (d) { return '<button data-px="mchgo" data-v="' + d[0] + '"' + (d[0] === rc ? ' class="on"' : "") + ">" + d[1] + (d[0] === rc ? " ★" : "") + "</button>"; }).join("") + "</div>" + (rc ? '<div class="px-xsub">★ 최근 4주 가장 많이 쓴 쪽이에요</div>' : "") + '<button class="px-link" data-px="mchpaste" style="margin-top:8px">📩 받은 도전장 넣기</button></div>'; }
    var def = mchDef(M.id), P = mchProg(M), ok = P.filter(function (x) { return x === "ok" || x === "now"; }).length, no = P.filter(function (x) { return x === "no"; }).length;
    var save = Math.max(0, Math.round(mchPast(def) * P.filter(function (x) { return x === "ok"; }).length / 100) * 100);
    var ti = Math.round((new Date(TODAY + "T00:00:00") - new Date(M.s + "T00:00:00")) / 864e5), st2 = P[ti] === "now" ? "오늘은 아직 지키는 중이에요" : P[ti] === "no" ? "오늘은 놓쳤어요. 내일 다시 이어 가요" : "";
    return '<div class="card px-x"><div class="title">🧩 ' + def[1] + " <small>" + keyParts(M.s).m + "/" + keyParts(M.s).d + "부터 " + M.len + "일" + (M.fr ? ", 👯 친구와" : "") + '</small></div><div class="px-mdots">' + P.map(function (x, i) { return '<i class="' + x + '">' + (x === "ok" ? "✓" : x === "no" ? "✕" : i + 1) + "</i>"; }).join("") + '</div><div class="px-xsub">' + ok + "일 지킴" + (no ? ", " + no + "일 놓침" : "") + (save ? ". 평소대로면 쓸 뻔한 돈 약 <b>" + won(save) + "</b> 아꼈어요" : "") + (st2 ? "<br>" + st2 : "") + (no ? "<br>🫶 " + M.len + "일 중 " + (M.len - 2) + "일만 지켜도 🥈 은메달이에요" : "") + '</div><div class="px-xbtns">' + rxBtn("mchshare", null, "📣 도전장 보내기") + rxBtn("mchstop", null, "그만하기") + "</div></div>";
  });
  RXK.mchgo = function (v) { var d = mchDef(v); sheet('<div class="title" style="font-size:20px">🧩 ' + d[1] + '</div><p class="px-sub">며칠 동안 해 볼까요? 오늘부터 시작해요</p><div class="px-xbtns">' + rxBtn("mchst", v + "|7", "7일", "pri") + rxBtn("mchst", v + "|14", "14일") + "</div>" + closeBtn()); };
  RXK.mchst = function (v) { var p = v.split("|"); lsSet("pp-mch", { id: p[0], s: TODAY, len: +p[1] }); closeSheet(); renderApp(); toast("🧩 " + mchDef(p[0])[1] + " " + p[1] + "일, 시작! 기록만 하면 제가 매일 채점할게요"); };
  RXK.mchstop = function () { ppAsk("미니 챌린지를 그만할까요?", "그만하기", function () { lsSet("pp-mch", null); renderApp(); toast("쉬어 가도 괜찮아요. 준비되면 다시 골라요"); }); };
  // ⑫ 도전장: 링크로 보내면 친구 앱의 챌린지에 바로 떠요 (v525)
  function mchLink(M) { return location.origin + location.pathname + "#mch=" + M.id + "." + M.len; }
  RXK.mchshare = function () { var M = mchCur(); if (!M) return; var u = mchLink(M), t = "📣 도전장! 나 " + M.len + "일 동안 " + mchDef(M.id)[1].replace(/^\S+\s+/, "") + " 도전 중이야. 같이 할래? 링크를 누르면 네 챌린지에 바로 들어가 👇";
    var cp = function () { try { navigator.clipboard.writeText(t + "\n" + u).then(function () { toast("📣 도전장 링크를 복사했어요. 친구에게 붙여 넣어 보내요"); }); } catch (e) {} };
    try { if (navigator.share) { navigator.share({ text: t, url: u }).catch(function (er) { if (!er || er.name !== "AbortError") cp(); }); return; } } catch (e) {} cp(); };
  function mchParse(s) { var m = String(s || "").match(/mch[=\-]([a-z0-9]+)[.\-](\d+)/i); if (!m) return null; var d = mchDef(m[1].toLowerCase()), n = +m[2]; return d && (n === 7 || n === 14) ? { id: d[0], len: n } : null; }
  function mchInvite(x) {
    var d = mchDef(x.id); if (!d || !(x.len === 7 || x.len === 14)) { toast("도전장을 읽지 못했어요. 링크를 다시 받아 봐요"); return; }
    var M = mchCur();
    if (M && M.id === x.id) { if (!M.fr) { M.fr = 1; lsSet("pp-mch", M); renderApp(); } toast("👯 이미 같은 " + d[1].replace(/^\S+\s+/, "") + " 하는 중이에요. 친구와 같이 하는 걸로 표시했어요"); return; }
    var fresh = !LS.get("pp-mode") && !LS.get("pp-note"), ios = /iP(hone|ad|od)/.test(navigator.userAgent) && !navigator.standalone, code = "mch-" + x.id + "-" + x.len;
    sheet('<div class="title" style="font-size:20px">📣 친구가 도전장을 보냈어요</div><div class="px-mchinv"><b>' + d[1] + "</b><span>" + x.len + "일 동안, 오늘부터</span></div>" +
      '<p class="px-sub">기록만 하면 제가 매일 채점해요. 끝나면 메달도 받아요' + (M ? "<br>지금 하던 <b>" + mchDef(M.id)[1] + "</b>는 그만두고 바꿔요" : "") + "</p>" +
      (fresh && ios ? '<div class="px-hint">📱 홈 화면에 깐 앱을 쓰고 있다면 그 앱은 이 링크를 바로 못 받아요. 코드를 복사해서 앱의 챌린지 탭, <b>📩 받은 도전장 넣기</b>에 붙여 넣어요<br><button class="px-link" data-px="mchcopy" data-v="' + code + '" style="padding:6px 0">📋 코드 복사 (' + code + ")</button></div>" : "") +
      '<div class="px-xbtns" style="margin-top:14px">' + rxBtn("mchacc", x.id + "|" + x.len, "👯 도전 받기", "pri") + "</div>" + closeBtn());
  }
  RXK.mchacc = function (v) { var p = String(v).split("|"); lsSet("pp-mch", { id: p[0], s: TODAY, len: +p[1], fr: 1 }); closeSheet(); try { go("challenge"); } catch (e) {} renderApp(); toast("👯 " + mchDef(p[0])[1] + " " + p[1] + "일, 친구와 같이 시작!"); if (typeof wishBurst === "function") wishBurst(["📣", "🧩", "✨"]); };
  RXK.mchcopy = function (v) { try { navigator.clipboard.writeText(v).then(function () { toast("📋 코드를 복사했어요"); }); } catch (e) {} };
  RXK.mchpaste = function () { sheet('<div class="title" style="font-size:20px">📩 받은 도전장 넣기</div><p class="px-sub">친구가 보낸 메시지, 링크, 코드 무엇이든 붙여 넣어요</p><textarea class="px-in" id="mchIn" rows="3" placeholder="예: mch-conv-7"></textarea><div class="px-xbtns" style="margin-top:10px">' + (navigator.clipboard && navigator.clipboard.readText ? rxBtn("mchclip", null, "📋 붙여 넣기") : "") + rxBtn("mchread", null, "확인", "pri") + "</div>" + closeBtn()); };
  RXK.mchclip = function () { try { navigator.clipboard.readText().then(function (t) { var el = document.getElementById("mchIn"); if (el) el.value = t; }).catch(function () { toast("길게 눌러서 붙여 넣어 주세요"); }); } catch (e) {} };
  RXK.mchread = function () { var x = mchParse((document.getElementById("mchIn") || {}).value); if (!x) { toast("도전장 코드를 못 찾았어요. 받은 링크를 통째로 붙여 넣어요"); return; } closeSheet(); setTimeout(function () { mchInvite(x); }, 250); };
  setTimeout(function () { try { if (BOOT.mch) { var x = BOOT.mch; BOOT.mch = null; BOOT.mchAt = Date.now(); try { go("challenge"); } catch (e) {} mchInvite(x); } } catch (e) {} }, 1100);
  try { var mcss = document.createElement("style"); mcss.textContent = ".px-mchinv{display:flex;flex-direction:column;align-items:center;gap:4px;padding:18px;margin:6px 0 4px;border-radius:16px;background:var(--fill)}.px-mchinv b{font-size:22px}.px-mchinv span{font-size:14px;color:var(--text2)}"; document.head.appendChild(mcss); } catch (e) {}
  // ④⑤⑩⑭ 끝나면 메달, 다음 단계 제안
  setTimeout(function () { try { var M = mchCur(); if (!M) return; var end = addDays(M.s, M.len - 1); if (TODAY <= end) { if (TODAY === end && LS.get("pp-mchlast") !== TODAY) { LS.set("pp-mchlast", TODAY); toast("🏁 미니 챌린지 마지막 날! 오늘만 버티면 완주예요"); } return; }
    var P = []; for (var i = 0; i < M.len; i++) P.push(mchDay(mchDef(M.id), addDays(M.s, i))); var ok = P.filter(Boolean).length, md = ok === M.len ? "🥇" : ok >= M.len - 2 ? "🥈" : "🥉";
    var D = ls("pp-mchdone", []) || []; D.push({ id: M.id, s: M.s, len: M.len, ok: ok, md: md }); lsSet("pp-mchdone", D); lsSet("pp-mch", null);
    // v588: 7일 이상 하루도 안 놓치면 티끌 타운 첫 5판 동안 나만 시작 돈 +5만 원 (성공이 확정된 다음 날부터)
    var win = ok === M.len && M.len >= 7, OBJ = { cafe: "카페를", deliv: "배달을", conv: "편의점을", taxi: "택시를", shop: "쇼핑을", day1: "하루 만 원 살기를" };
    if (win) lsSet("pp-town-mchb", { left: 5, from: addDays(end, 1), id: M.id, obj: OBJ[M.id] || "그걸", dur: M.len === 7 ? "일주일" : M.len % 7 ? M.len + "일" : M.len / 7 + "주" });
    toastAction(md + " " + mchDef(M.id)[1] + " " + M.len + "일 중 " + ok + "일! " + (md === "🥇" ? "완벽해요" + (win ? ". 🏙️ 티끌 타운 첫 5판, 내 시작 돈 +5만 원!" : "") : md === "🥈" ? "거의 다 왔어요" : "도전한 것만으로 멋져요"), M.len === 7 && md !== "🥉" ? "14일 도전" : "다시", function () { lsSet("pp-mch", { id: M.id, s: TODAY, len: M.len === 7 && md !== "🥉" ? 14 : M.len }); renderApp(); }, 9000);
    if (md !== "🥉" && typeof wishBurst === "function") wishBurst([md, "🧩", "✨"]); renderApp(); } catch (e) {} }, 4200);
  // ⑥ 메달 진열
  RXC.push(function () { var D = ls("pp-mchdone", []) || []; if (!D.length) return ""; return '<div class="card px-x"><div class="title">🏅 미니 챌린지 메달 <small>' + D.length + "개</small></div><div class=\"px-xsub\" style=\"color:var(--text)\">" + D.slice(-8).reverse().map(function (x) { var d = mchDef(x.id); return x.md + " " + (d ? d[1].slice(2) : "") + " " + x.ok + "/" + x.len; }).join("<br>") + "</div></div>"; });
  // ⑧ 홈에 한 줄
  rxAddSec("mch", "🧩 미니 챌린지", "budget", true);
  RXH.mch = function (s) { var M = mchCur(); if (!M || !s || !s.isCurrent) return ""; var P = mchProg(M), i = P.indexOf("now"); if (i < 0) return ""; return '<button class="px-more" data-tab="challenge" style="margin-bottom:10px">🧩 ' + mchDef(M.id)[1] + " " + (i + 1) + "일째, 오늘도 지키는 중</button>"; };
  // ⑬ 챌린지 중 그 카테고리를 적으면
  var _qa18 = quickAdd; quickAdd = function (f) { var M = mchCur(), c = PXQ.cat, it = ((document.getElementById("pxItem") || {}).value || ""); var r = _qa18(f); try { var d = M && mchDef(M.id); if (d && d[2] && d[2]({ cat: c, item: it })) setTimeout(function () { toast("🧩 앗, " + d[1].slice(2) + " 챌린지 중이었죠. 그래도 숨기지 않고 적은 게 진짜 실력이에요"); }, 5800); } catch (e) {} return r; };
  rxLoop("v455", "루프 18 7일 미니 챌린지", [["🧩", "카페, 배달, 편의점 등 하나만 끊는 미니 챌린지", "challenge"], ["⭐", "최근 4주 가장 많이 쓴 쪽 추천", "challenge"], ["📅", "7일, 14일 중 고르기", "challenge"], ["✅", "기록으로 매일 자동 채점", "challenge"], ["🟢", "날마다 지킴과 놓침 칸", "challenge"], ["💰", "챌린지로 아낀 돈 추정", "challenge"], ["🫶", "놓쳐도 은메달 기회", "challenge"], ["🏁", "마지막 날 응원", "challenge"], ["🥇", "끝나면 금, 은, 동 메달", "challenge"], ["⏫", "7일 성공하면 14일 도전 제안", "challenge"], ["🏅", "미니 챌린지 메달 진열", "challenge"], ["📣", "친구에게 도전장 복사", "challenge"], ["🏠", "홈에 오늘 몇 일째인지 한 줄", "home"], ["🙊", "챌린지 중 그 지출을 적으면 다독이기", "home"], ["⏸️", "언제든 그만하기", "challenge"]]);
  // ═══ 루프 19 (v456): 💌 경조사 장부
  var GTY = [["wed", "💍 결혼"], ["fun", "🕯️ 장례"], ["dol", "👶 돌잔치"], ["bday", "🎂 생일"], ["house", "🏠 집들이"], ["etc", "🎁 기타"]];
  var GSTD = [["지인, 회사 동료", 50000], ["친한 친구, 팀원", 100000], ["아주 가까운 친구", 150000], ["가족, 친척", 200000]];
  function gLoad() { return ls("pp-gift", []) || []; }
  function gSave(L) { lsSet("pp-gift", L); }
  function gTy(t) { return (GTY.filter(function (x) { return x[0] === t; })[0] || GTY[5])[1]; }
  function gPerson(n) { var k = String(n || "").replace(/\s+/g, ""); return gLoad().filter(function (g) { return g.p.replace(/\s+/g, "") === k; }); }
  function gRow(g, i) { var p = keyParts(g.d); return '<div class="px-yrow"><span>' + gTy(g.t).slice(0, 2) + '</span><div style="flex:1"><b>' + esc(g.p) + "</b>" + (g.io === "in" ? "에게 받음" : "에게 냄") + " <small>" + p.y + "." + pad2(p.m) + "." + pad2(p.d) + (g.m ? ", " + esc(g.m) : "") + "</small></div><b style=\"color:" + (g.io === "in" ? "#16a34a" : "var(--text)") + '">' + (g.io === "in" ? "+" : "-") + num(g.a) + '</b><button class="px-mini" data-px="gdel" data-v="' + g.id + '" aria-label="지우기" style="margin-left:6px">✕</button></div>'; }
  // ①②③⑬⑭ 장부 시트
  RXK.gift = function (v) {
    var L = gLoad().sort(function (a, b) { return a.d < b.d ? 1 : -1; }), q = (v || "").trim(), V = q ? L.filter(function (g) { return g.p.indexOf(q) >= 0; }) : L, y = TODAY.slice(0, 4);
    var gin = 0, gout = 0; L.forEach(function (g) { if (g.d.slice(0, 4) === y) { if (g.io === "in") gin += g.a; else gout += g.a; } });
    var owe = {}; L.forEach(function (g) { var k = g.p.replace(/\s+/g, ""); owe[k] = owe[k] || { p: g.p, i: 0, o: 0 }; if (g.io === "in") owe[k].i += g.a; else owe[k].o += g.a; });
    var ow = Object.keys(owe).filter(function (k) { return owe[k].i > 0 && owe[k].o === 0; }).map(function (k) { return owe[k]; });
    sheet('<div class="title" style="font-size:20px">💌 경조사 장부</div><p class="px-sub">누구에게 얼마 냈고, 누구에게 얼마 받았는지. 다음에 갈 때 고민이 줄어요</p>' +
      '<div class="px-wsum"><div><small>' + y + "년 낸 돈</small><b>" + won(gout) + '</b></div><div><small>' + y + "년 받은 돈</small><b>" + won(gin) + "</b></div></div>" +
      '<div class="px-xbtns" style="margin-top:0">' + rxBtn("gadd", null, "✍️ 적기", "pri") + rxBtn("gstd", null, "📏 나의 기준") + "</div>" +
      '<input class="px-in" id="gQ" placeholder="이름으로 찾기" value="' + esc(q) + '" style="margin-top:12px">' +
      (ow.length && !q ? '<div class="px-fl" style="margin-top:14px">🫶 받았는데 아직 마음을 못 전한 사람</div><div class="px-xsub" style="color:var(--text)">' + ow.slice(0, 6).map(function (o) { return esc(o.p) + " " + short(o.i); }).join(", ") + "</div>" : "") +
      '<div class="px-fl" style="margin-top:14px">' + (q ? "‘" + esc(q) + "’ " + V.length + "건" : "전체 " + L.length + "건") + "</div>" + (V.length ? V.slice(0, 60).map(gRow).join("") : '<div class="px-xsub">아직 기록이 없어요</div>') +
      (L.length ? '<button class="px-link" data-px="gcopy" style="margin-top:10px">📋 장부 전체 복사</button>' : "") + closeBtn());
    var e = document.getElementById("gQ"); if (e) e.addEventListener("change", function () { RXK.gift(e.value); });
  };
  // ① 적기 + ⑤ 예전에 받은 금액 자동 표시
  RXK.gadd = function (pre) {
    sheet('<div class="title" style="font-size:20px">✍️ 경조사 적기</div><div class="px-seg2" id="gIo"><button data-px="gio" data-v="out" class="on">💸 냈어요</button><button data-px="gio" data-v="in">💌 받았어요</button></div>' +
      '<div class="px-fl">누구</div><input class="px-in" id="gP" maxlength="16" placeholder="예: 김민지 (회사)" value="' + esc(pre || "") + '"><div class="px-xsub" id="gHint"></div>' +
      '<div class="px-fl">무슨 일</div><div class="px-seg2" id="gTy">' + GTY.map(function (t, i) { return '<button data-px="gty" data-v="' + t[0] + '"' + (i ? "" : ' class="on"') + ">" + t[1] + "</button>"; }).join("") + "</div>" +
      '<div class="px-fl">얼마</div><input class="px-in" id="gA" inputmode="numeric" placeholder="예: 50,000"><div class="px-seg2">' + [30000, 50000, 100000, 200000].map(function (a) { return rxBtn("gamt", a, short(a)); }).join("") + "</div>" +
      '<div class="px-fl">언제</div><input class="px-in" id="gD" type="date" value="' + TODAY + '"><div class="px-xsub">앞으로 갈 날을 적으면 사흘 전에 홈에서 알려 줘요</div>' +
      '<div class="px-fl">메모 (선택)</div><input class="px-in" id="gM" maxlength="30" placeholder="예: 식장 강남, 화환 대신">' +
      '<button class="px-primary" data-px="gsave" style="margin-top:14px">저장</button>' + closeBtn());
    var P = document.getElementById("gP"), A = document.getElementById("gA"); P.addEventListener("input", gHint); A.addEventListener("input", function () { var n = parseWon(A.value); A.value = n ? num(n) : ""; }); gHint();
  };
  function gHint() { var P = document.getElementById("gP"), H = document.getElementById("gHint"); if (!P || !H) return; var L = gPerson(P.value); if (!P.value.trim() || !L.length) { H.textContent = ""; return; } var i = L.filter(function (g) { return g.io === "in"; }), o = L.filter(function (g) { return g.io === "out"; }); H.innerHTML = "📒 " + esc(P.value.trim()) + (i.length ? "에게 " + i.map(function (g) { return keyParts(g.d).y + "년 " + gTy(g.t).slice(2).trim() + " " + won(g.a); }).join(", ") + " 받았어요" : "") + (o.length ? (i.length ? ", " : "에게 ") + "낸 적 " + o.length + "번 (" + won(o.reduce(function (a, g) { return a + g.a; }, 0)) + ")" : ""); }
  function segOn(box, b) { document.querySelectorAll("#" + box + " button").forEach(function (x) { x.classList.toggle("on", x === b); }); }
  RXK.gio = function (v, b) { segOn("gIo", b); };
  RXK.gty = function (v, b) { segOn("gTy", b); };
  RXK.gamt = function (v) { var A = document.getElementById("gA"); if (A) A.value = num(+v); };
  RXK.gsave = function () {
    var g = function (id) { return ((document.getElementById(id) || {}).value || "").trim(); }, io = (document.querySelector("#gIo .on") || {}).getAttribute ? document.querySelector("#gIo .on").getAttribute("data-v") : "out", ty = document.querySelector("#gTy .on") ? document.querySelector("#gTy .on").getAttribute("data-v") : "etc";
    var p = g("gP"), a = parseWon(g("gA")), d = /^\d{4}-\d{2}-\d{2}$/.test(g("gD")) ? g("gD") : TODAY; if (!p) { toast("누구인지 적어 주세요"); return; } if (!(a > 0)) { toast("금액을 적어 주세요"); return; }
    var L = gLoad(); L.push({ id: "g" + Date.now().toString(36), p: p.slice(0, 16), t: ty, io: io, a: a, d: d, m: g("gM").slice(0, 30) }); gSave(L); renderApp(); RXK.gift();
    toast(io === "in" ? "💌 받은 마음을 적어 뒀어요. 나중에 꼭 돌려줘요" : d > TODAY ? "🗓️ 적어 뒀어요. 사흘 전에 알려 줄게요" : "💸 적어 뒀어요" + (d <= TODAY && Date.now() - (window.__GFROMREC || 0) > 120000 ? ". 생활비 장부에도 적었는지 확인해요" : ""));   /* v542: 방금 장부에 적고 넘어온 거면 확인하라고 하지 않아요 */
  };
  RXK.gdel = function (v) { ppAsk("이 기록을 지울까요?", "지우기", function () { gSave(gLoad().filter(function (g) { return g.id !== v; })); RXK.gift(); }); };
  RXK.gcopy = function () { var t = gLoad().sort(function (a, b) { return a.d < b.d ? 1 : -1; }).map(function (g) { return g.d + " " + g.p + " " + gTy(g.t).slice(2).trim() + " " + (g.io === "in" ? "받음 +" : "냄 -") + num(g.a) + (g.m ? " (" + g.m + ")" : ""); }).join("\n"); try { navigator.clipboard.writeText("💌 경조사 장부\n" + t).then(function () { toast("📋 복사했어요. 메모에 붙여 두면 든든해요"); }); } catch (e) {} };
  // ④ 나의 경조사비 기준
  RXK.gstd = function () { var S = ls("pp-giftstd", null) || GSTD.map(function (x) { return x[1]; }); sheet('<div class="title" style="font-size:20px">📏 나의 경조사비 기준</div><p class="px-sub">관계마다 기준을 정해 두면 매번 고민하지 않아요. 무리하지 않는 게 최고의 예의예요</p>' + GSTD.map(function (x, i) { return '<div class="px-fl">' + x[0] + '</div><input class="px-in" id="gs' + i + '" inputmode="numeric" value="' + num(S[i] || x[1]) + '">'; }).join("") + '<button class="px-primary" data-px="gstdsave" style="margin-top:14px">저장</button>' + closeBtn()); };
  RXK.gstdsave = function () { lsSet("pp-giftstd", GSTD.map(function (x, i) { return parseWon((document.getElementById("gs" + i) || {}).value) || x[1]; })); toast("📏 기준을 정했어요. 적을 때 칩으로 보여요"); RXK.gift(); };
  // 기준을 정했으면 적기 칩을 내 기준으로
  var _ga19 = RXK.gadd; RXK.gadd = function (pre) { _ga19(pre); var S = ls("pp-giftstd", null); if (!S) return; var box = document.querySelector('[data-px="gamt"]'); if (box) box.parentNode.innerHTML = GSTD.map(function (x, i) { return rxBtn("gamt", S[i], x[0].split(",")[0] + " " + short(S[i])); }).join(""); };
  RXS.push(function () { return '<button class="rowbtn" data-px="gift">💌 경조사 장부' + (gLoad().length ? " " + gLoad().length + "건" : "") + "</button>"; });
  // ⑦ 다가오는 경조사 홈 카드 (사흘 전부터)
  rxAddSec("giftup", "💌 다가오는 경조사", "budget", true);
  RXH.giftup = function (s) { if (!s || !s.isCurrent) return ""; var U = gLoad().filter(function (g) { return g.io === "out" && g.d >= TODAY && g.d <= addDays(TODAY, 3); }).sort(function (a, b) { return a.d < b.d ? -1 : 1; }); if (!U.length) return ""; return '<div class="card px-x"><div class="title">💌 다가오는 경조사</div><div class="px-xsub" style="color:var(--text)">' + U.map(function (g) { var dd = Math.round((new Date(g.d + "T00:00:00") - new Date(TODAY + "T00:00:00")) / 864e5); return (dd ? "D-" + dd : "오늘") + " " + gTy(g.t) + " <b>" + esc(g.p) + "</b> " + won(g.a); }).join("<br>") + '</div><div class="px-xsub">하루 몫에서 미리 빼 두면 당일에 덜 놀라요</div></div>'; };
  // ⑥⑧ 분석 탭: 올해 경조사비, 월급 비율, 한 달 적립 제안
  RXA.push(function () { var L = gLoad(), y = TODAY.slice(0, 4), out = L.filter(function (g) { return g.io === "out" && g.d.slice(0, 4) === y; }); if (!out.length) return ""; var t = out.reduce(function (a, g) { return a + g.a; }, 0), inc = (SET.profile && +SET.profile.income) || 0, py = L.filter(function (g) { return g.io === "out" && g.d.slice(0, 4) === String(+y - 1); }).reduce(function (a, g) { return a + g.a; }, 0), base = Math.max(t, py);
    return '<div class="card px-x"><div class="title">💌 ' + y + "년 경조사비 <small>" + out.length + '번</small></div><div class="px-xbig">' + won(t) + '</div><div class="px-xsub">' + (inc ? "월급의 " + Math.round(t / inc * 100) + "%예요. " : "") + "매달 <b>" + won(Math.ceil(base / 12 / 10000) * 10000) + "</b>씩 경조사 통장에 떼어 두면 봄, 가을에 한꺼번에 나가도 흔들리지 않아요</div>" + rxBtn("gift", null, "장부 열기", "px-mini") + "</div>"; });
  // ⑨ 빠른 기록에 축의, 조의를 적으면 장부에도
  var _qa19 = quickAdd; quickAdd = function (f) { var it = ((document.getElementById("pxItem") || {}).value || ""), r = _qa19(f); if (/축의|조의|부의|돌잔치|결혼식/.test(it)) { var nm = it.replace(/축의금?|조의금?|부의금?|돌잔치|결혼식/g, "").trim(); setTimeout(function () { toastAction("💌 방금 적은 " + (it.trim().length > 14 ? it.trim().slice(0, 14) + "…" : it.trim()) + ", 경조사 장부에도 남길까요?", "남기기", function () { window.__GFROMREC = Date.now(); RXK.gadd(nm); }, 7000); }, 1600);   /* v541: 기록 알림 바로 다음 차례로, 무엇을 묻는지 이름까지 */ } return r; };
  rxLoop("v456", "루프 19 경조사 장부", [["💌", "낸 돈, 받은 돈 경조사 장부", "set"], ["💍", "결혼, 장례, 돌잔치, 생일, 집들이", "set"], ["🔎", "이름으로 주고받은 내역 찾기", "set"], ["📒", "이름을 적으면 예전에 받은 금액이 바로", "set"], ["📏", "관계별 나의 경조사비 기준", "set"], ["👆", "기준 금액 칩으로 한 번에", "set"], ["📊", "올해 낸 돈, 받은 돈 합계", "set"], ["🫶", "받았는데 아직 마음 못 전한 사람", "set"], ["🗓️", "앞으로 갈 경조사 사흘 전 홈 알림", "home"], ["💼", "올해 경조사비가 월급의 몇 %", "analysis"], ["🐷", "한 달에 떼어 둘 경조사비 제안", "analysis"], ["✍️", "빠른 기록에 축의금을 적으면 장부에도", "home"], ["📝", "메모 한 줄 (식장, 화환 등)", "set"], ["📋", "장부 전체 복사", "set"], ["✕", "잘못 적은 건 지우기", "set"]]);
  // ═══ 루프 20 (v457): 정리와 마무리 2
  // ⑮ 경조사 알림도 홈 알림 2개 제한에 (돌봄 다음 순서)
  NUDGE.splice(1, 0, "giftup");
  // ③ 큰 지출 TOP 5 펼침 기억
  document.addEventListener("toggle", function (ev) { var d = ev.target; if (d && d.classList && d.classList.contains("px-top5")) LS.set("pp-top5open", d.open ? "1" : "0"); }, true);
  // ⑭ 카테고리를 고르면 지난달 이맘때와 비교
  var _vh20 = viewHistory; viewHistory = function () {
    var h = _vh20(); if (LS.get("pp-top5open") === "1") h = h.replace('<details class="card px-x px-top5">', '<details class="card px-x px-top5" open>');
    var s = window.PP_LAST_S; if (st.cat && s && s.isCurrent && !st.q.trim()) { var py = xPrevYM(s.y, s.m, 1), pk = py[0] + "-" + pad2(py[1]) + "-", pv = 0, cv = 0; nowE().forEach(function (e) { if (e.cat !== st.cat) return; if (e.key.slice(0, 8) === pk && +e.key.slice(8) <= s.elapsed) pv += xVar(e); if (e.key.slice(0, 7) === TODAY.slice(0, 7)) cv += xVar(e); });
      if (pv || cv) h = h.replace(/(<div class="card hsum">)/, '<div class="px-hx"><button>' + esc(st.cat) + " 지난달 이맘때<small>" + won(pv) + "</small></button><button>이번 달<small>" + won(cv) + (pv ? " (" + (cv >= pv ? "+" : "-") + short(Math.abs(cv - pv)) + ")" : "") + "</small></button></div>$1"); }
    return h;
  };
  // ⑦⑧ 올해 돌아보기에 경조사비와 미니 챌린지 메달
  var _yr20 = RXK.yr; RXK.yr = function () { _yr20(); var sh = document.getElementById("sheet"), y = String(yrYear()); if (!sh || !sh.querySelector(".px-ytitle")) return; var add = "", G = gLoad().filter(function (g) { return g.io === "out" && g.d.slice(0, 4) === y; }); if (G.length) add += '<div class="px-yrow"><span>💌</span><div>경조사 ' + G.length + "번, " + won(G.reduce(function (a, g) { return a + g.a; }, 0)) + ". 마음을 잘 챙긴 한 해예요</div></div>"; var D = (ls("pp-mchdone", []) || []).filter(function (x) { return String(x.s).slice(0, 4) === y; }); if (D.length) add += '<div class="px-yrow"><span>🏅</span><div>미니 챌린지 ' + D.length + "번 완주, " + D.map(function (x) { return x.md; }).join("") + "</div></div>"; var b = sh.querySelector(".px-xbtns"); if (add && b) b.insertAdjacentHTML("beforebegin", add); };
  // ⑨ 안전 점검에 경조사 장부 안내
  var _ds20 = RXK.dsafe; RXK.dsafe = function () { _ds20(); var n = gLoad().length, b = document.querySelector("#sheet .px-fl"); if (n && b) b.insertAdjacentHTML("beforebegin", '<div class="px-yrow"><span>💌</span><div>경조사 장부 ' + n + "건도 백업 메모에 같이 들어가요. 이름이 있으니 메모는 잠가 두면 좋아요</div></div>"); };
  // ⑩⑪ 미니 챌린지 칸 읽기 라벨, 기록 안 한 날 안내
  function mchA11y() { document.querySelectorAll("#app .px-mdots i:not([aria-label])").forEach(function (x, i) { x.setAttribute("role", "img"); x.setAttribute("aria-label", (i + 1) + "일째 " + (x.classList.contains("ok") ? "지킴" : x.classList.contains("no") ? "놓침" : x.classList.contains("now") ? "오늘, 지키는 중" : "아직")); }); var d = document.querySelector("#app .px-mdots"); if (d && !d.parentNode.querySelector(".px-mnote")) d.parentNode.querySelector(".px-xsub").insertAdjacentHTML("beforeend", '<br><small class="px-mnote">기록이 없는 날은 지킨 걸로 쳐요. 쓴 건 꼭 적어 주세요</small>'); }
  // ⑫ 받은 적 있는 사람에게 낼 때 ‘받은 만큼’ 칩
  var _gh20 = gHint; gHint = function () { _gh20(); var P = document.getElementById("gP"), I = document.querySelector("#gIo .on"); var old = document.getElementById("gSame"); if (old) old.remove(); if (!P || !I || I.getAttribute("data-v") !== "out") return; var R = gPerson(P.value).filter(function (g) { return g.io === "in"; }).sort(function (a, b) { return a.d < b.d ? 1 : -1; })[0]; if (!R) return; var H = document.getElementById("gHint"); if (H) H.insertAdjacentHTML("afterend", '<div class="px-seg2" id="gSame">' + rxBtn("gamt", R.a, "🤝 받은 만큼 " + short(R.a)) + "</div>"); };
  var _gio20 = RXK.gio; RXK.gio = function (v, b) { _gio20(v, b); gHint(); };
  // ⑬ 결제수단이 하나뿐이면 막대 없이
  function cdTidy() { var c = document.getElementById("pxCd"); if (!c || c.getAttribute("data-t")) return; c.setAttribute("data-t", "1"); var rows = c.querySelectorAll(".px-yrow"); if (rows.length === 1) { var b = rows[0].querySelector(".px-dbar"); if (b) b.remove(); } }
  try { new MutationObserver(function () { try { mchA11y(); cdTidy(); } catch (e) {} }).observe(document.getElementById("app"), { childList: true }); } catch (e) {}
  // ⑥ 분석 바로 가기에 경조사
  JUMPS.push(["💌 경조사", "년 경조사비"]);
  rxLoop("v457", "루프 20 정리와 마무리 2", [["✨", "새 기능 안내에 이번 5루프 묶음", "set"], ["🆕", "새 기능 배너 다시 알림", "home"], ["💰", "큰 지출 TOP 5 펼침 기억", "history"], ["📋", "목록 복사에 금액까지 정확히", "history"], ["🧭", "분석 바로 가기에 경조사", "analysis"], ["💌", "올해 돌아보기에 경조사비", "home"], ["🏅", "올해 돌아보기에 미니 챌린지 메달", "home"], ["🔐", "안전 점검에 경조사 장부 백업 안내", "set"], ["♿", "미니 챌린지 칸 읽어 주기 라벨", "challenge"], ["📝", "기록 안 한 날은 지킨 걸로 친다는 안내", "challenge"], ["🤝", "받은 사람에게 낼 땐 ‘받은 만큼’ 칩", "set"], ["💳", "카드가 하나면 막대 없이 깔끔하게", "analysis"], ["↕️", "카테고리 고르면 지난달 이맘때와 비교", "history"], ["🔔", "경조사 알림도 홈 알림 2개 제한에", "home"]]);
  // ═══ v460: 분석 바로가기 다시 만들기 (카드 제목으로 찾고, 바로가기 줄 바로 아래에 맞춰요)
  try { var jfix = document.createElement("style"); jfix.textContent = "#pxJump{background:var(--bg);margin-left:-16px;margin-right:-16px;padding:6px 16px 8px}"; document.head.appendChild(jfix); } catch (e) {}
  function jTarget(v) { if (v.charAt(0) === ".") return document.querySelector("#app .card" + v); var C = document.querySelectorAll("#app .card"); for (var i = 0; i < C.length; i++) { var t = C[i].querySelector(".title, .px-h b, summary, h2, h3"); if (t && t.textContent.indexOf(v) >= 0 && !C[i].closest("#pxJump")) return C[i]; } return null; }
  function jOff() { var bar = document.getElementById("pxJump"); if (!bar) return 120; return (parseFloat(getComputedStyle(bar).top) || 0) + bar.offsetHeight + 8; }
  anJumpBar = function () {
    var app = document.getElementById("app"); if (!app || st.tab !== "analysis" || document.getElementById("pxJump")) return;
    var hd = app.querySelector(".pg > *"); if (!hd) return; var L = JUMPS.filter(function (j) { return jTarget(j[1]); }).sort(function (a, b) { return jTarget(a[1]).compareDocumentPosition(jTarget(b[1])) & 2 ? 1 : -1; }); if (L.length < 2) return;
    var bar = document.createElement("div"); bar.className = "px-jump"; bar.id = "pxJump";
    bar.innerHTML = L.map(function (j) { return '<button data-px="anjump" data-v="' + esc(j[1]) + '">' + j[0] + "</button>"; }).join("");
    hd.parentNode.insertBefore(bar, hd.nextSibling);
  };
  var J_LOCK = 0;
  RXK.anjump = function (v, b) {
    var c = jTarget(v); if (!c) { toast("이번 달엔 아직 볼 내용이 없어요"); return; }
    var d = c.closest("details"); if (d && !d.open) d.open = true; if (c.tagName === "DETAILS") c.open = true;
    var y = Math.max(0, window.scrollY + c.getBoundingClientRect().top - jOff()), mx = document.documentElement.scrollHeight - window.innerHeight;
    if (y > mx) { var pg = document.querySelector("#app .pg") || document.getElementById("app"), sp = document.getElementById("pxJsp"); if (!sp) { sp = document.createElement("div"); sp.id = "pxJsp"; pg.appendChild(sp); } sp.style.height = ((parseFloat(sp.style.height) || 0) + y - mx + 4) + "px"; }
    J_LOCK = Date.now(); jMark(v); window.scrollTo({ top: y, behavior: CALM_NOW ? "auto" : "smooth" });
    /* 🎯 도착한 뒤 한 번 더 재서, 지나오며 카드 높이가 바뀌었으면 살짝 맞춰요 */
    var jy = -1, jk = 0, jn = 0, jt0 = Date.now();
    var jSettle = function () { setTimeout(function () { if (!c.isConnected || st.tab !== "analysis" && st.tab !== "challenge" || Date.now() - jt0 > 4000) return; var sy = Math.round(window.scrollY); if (sy !== jy) { jy = sy; jSettle(); return; } var off = c.getBoundingClientRect().top - jOff(); if (Math.abs(off) > 8 && jn < 2 && window.scrollY + off <= document.documentElement.scrollHeight - window.innerHeight + 1) { jn++; jy = -1; J_LOCK = Date.now(); window.scrollTo({ top: Math.max(0, window.scrollY + off), behavior: CALM_NOW ? "auto" : "smooth" }); jSettle(); } }, 160); };
    jSettle();
  };
  function jMark(v) { var bar = document.getElementById("pxJump"); if (!bar) return; bar.querySelectorAll("button").forEach(function (b) { var on = b.getAttribute("data-v") === v; b.classList.toggle("on", on); if (on && !b._on) bar.scrollTo({ left: b.offsetLeft - 16, behavior: "smooth" }); b._on = on; }); }
  var J_T = 0;
  window.addEventListener("scroll", function () {
    if (st.tab !== "analysis" && st.tab !== "challenge" || J_T) return; J_T = setTimeout(function () {
      J_T = 0; if (Date.now() - J_LOCK < 900) return; var bar = document.getElementById("pxJump"); if (!bar) return; var off = jOff() + 30, cur = null;
      bar.querySelectorAll("button").forEach(function (b) { var v = b.getAttribute("data-v"), c = jTarget(v); if (c && c.getClientRects().length && c.getBoundingClientRect().top <= off) cur = v; });   // v507: 접혀 숨은 카드는 건너뛰어요
      jMark(cur);
    }, 120);
  }, { passive: true });
  // ═══ v461: 내역 날짜 줄은 평소엔 투명, 위에 붙었을 때만 배경
  try { var dhfix = document.createElement("style"); dhfix.textContent = "html .hist .dhd:not(.px-stuck){background:transparent!important;box-shadow:none!important}.hist .dhd{transition:background-color .12s,box-shadow .12s}html .hist .dhd.px-stuck{background:var(--card)!important;border-radius:12px;box-shadow:0 6px 14px -8px rgba(0,0,0,.18)}html[data-skin=glass] .hist .dhd.px-stuck{background:#f6f7f9!important}@media (prefers-color-scheme: dark){html[data-skin=glass] .hist .dhd.px-stuck{background:#1b1e26!important}}"; document.head.appendChild(dhfix); } catch (e) {}
  var DH_R = 0;
  function dhStuck() { DH_R = 0; if (st.tab !== "history") return; var L = document.querySelectorAll("#app .hist .dhd"); if (!L.length) return; var top = parseFloat(getComputedStyle(L[0]).top) || 0, cur = null;
    L.forEach(function (d) { var r = d.getBoundingClientRect(), sec = d.parentElement.getBoundingClientRect(); if (r.top <= top + 1 && sec.bottom > top + r.height + 4 && window.scrollY > 0) cur = d; });
    L.forEach(function (d) { d.classList.toggle("px-stuck", d === cur); }); }
  window.addEventListener("scroll", function () { if (!DH_R) DH_R = requestAnimationFrame(dhStuck); }, { passive: true });
  try { new MutationObserver(function () { if (!DH_R) DH_R = requestAnimationFrame(dhStuck); }).observe(document.getElementById("app"), { childList: true }); } catch (e) {}
  // ═══ v462: 챌린지 바로가기도 카드로 찾기
  chJumpBar = function () {
    var app = document.getElementById("app"); if (!app || st.tab !== "challenge" || document.getElementById("pxJump")) return;
    var hd = app.querySelector(".pg > *"); if (!hd) return; var L = JUMPS_C.filter(function (j) { return jTarget(j[1]); }).sort(function (a, b) { return jTarget(a[1]).compareDocumentPosition(jTarget(b[1])) & 2 ? 1 : -1; }); if (L.length < 2) return;
    var bar = document.createElement("div"); bar.className = "px-jump"; bar.id = "pxJump";
    bar.innerHTML = L.map(function (j) { return '<button data-px="anjump" data-v="' + esc(j[1]) + '">' + j[0] + "</button>"; }).join("");
    hd.parentNode.insertBefore(bar, hd.nextSibling);
  };
  // ═══ v463: 위시 칩은 두 줄로 감싸서 정렬 버튼까지 다 보이게
  try { var wcfix = document.createElement("style"); wcfix.textContent = "#app .chips:has([data-wfil]){flex-wrap:wrap;overflow:visible;row-gap:8px}#app .chips:has([data-wfil]) .chip{flex:0 0 auto}"; document.head.appendChild(wcfix); } catch (e) {}
  // ═══ v464: 설정 검색 다시 만들기 (결과만 바로 아래에, 누르면 그 설정으로)
  try { var ssx = document.createElement("style"); ssx.textContent = ".px-ssres{margin:4px 0 14px}.px-ssres button{display:flex;align-items:center;gap:10px;width:100%;border:0;background:var(--fill);color:var(--text);border-radius:14px;padding:13px 14px;margin-top:8px;font:inherit;font-size:15px;font-weight:600;text-align:left}.px-ssres button small{display:block;font-size:12px;color:var(--text2);font-weight:500;margin-top:2px}.px-ssres button>span{flex:1;min-width:0}.px-ssres button>i{font-style:normal;color:var(--text3)}.px-ssres .px-ssno{padding:18px 6px;text-align:center;color:var(--text2);font-size:14px;line-height:1.6}@keyframes pxhit{0%,40%{box-shadow:0 0 0 3px var(--accent)}100%{box-shadow:0 0 0 3px transparent}}.px-hit{animation:pxhit 1.8s ease-out;border-radius:14px}"; document.head.appendChild(ssx); } catch (e) {}
  var SS_AL = { "카드": ["결제", "카드"], "체크": ["카드", "결제"], "신용": ["카드", "실적"], "축의": ["경조사"], "조의": ["경조사"], "부의": ["경조사"], "결혼": ["경조사"], "삭제": ["지운", "지우", "휴지통", "초기화"], "초기화": ["지우"], "리셋": ["지우"], "지운": ["지운", "휴지통"], "되돌": ["스냅샷", "지운"], "색": ["꾸미기"], "글자": ["꾸미기"], "별명": ["꾸미기"], "이름": ["꾸미기"], "생일": ["꾸미기"], "디데이": ["꾸미기"], "d-day": ["꾸미기"], "시작": ["꾸미기"], "달러": ["환율"], "엔화": ["환율"], "유로": ["환율"], "해외": ["환율", "여행"], "여행": ["여행", "환율"], "숨기": ["가리기", "숨기"], "가리": ["가리기"], "비밀": ["가리기", "데이터"], "잠금": ["가리기", "데이터"], "개인정보": ["데이터", "가리기"], "알람": ["알림"], "푸시": ["알림"], "복원": ["백업"], "폰": ["백업", "데이터"], "기기": ["백업", "데이터"], "월급": ["월급", "실수령", "저축률"], "급여": ["월급", "실수령"], "적금": ["저축"], "예산": ["예산"], "목표": ["목표"], "구독": ["고정비", "구독"], "제외": ["제외"], "새기능": ["새 기능"], "업데이트": ["새 기능", "버전"], "버전": ["버전"], "제안": ["제안"], "자동완성": ["제안"], "습관": ["습관"], "엑셀": ["CSV"], "내보내": ["CSV", "백업"] };
  function ssNorm(t) { return String(t || "").replace(/\s+/g, "").toLowerCase(); }
  function ssIndex(sh) {
    var out = [], seen = [];
    sh.querySelectorAll(".field").forEach(function (f) { if (f.querySelector(".px-sgl")) return; var lb = f.querySelector("label, .lbl, .flabel") || f.firstElementChild; var t = lb ? lb.textContent.trim() : ""; if (t && t.length < 50) { out.push({ t: t.split("\n")[0], g: "기본 설정", el: f }); seen.push(f); } });
    sh.querySelectorAll(".rowbtn, .px-sgl .list > *").forEach(function (el) { if (seen.indexOf(el) >= 0 || el.closest(".px-ssres")) return; var t = (el.textContent || "").trim().replace(/\s+/g, " "); if (!t) return; seen.push(el); var d = el.closest("details"), g = d && d.querySelector("summary") ? d.querySelector("summary").textContent.trim().replace(/\s+/g, " ").replace(/\s*\d+개$/, "") : (el.closest(".field") && el.closest(".field").querySelector("label") ? el.closest(".field").querySelector("label").textContent.trim() : "더 많은 설정"); out.push({ t: t.slice(0, 40), g: g.slice(0, 24), el: el }); });
    return out;
  }
  var SS_HITS = [];
  function ssRun(inp) {
    var sh = document.getElementById("sheet"), box = inp.closest(".px-ssr"); if (!sh || !box) return; var q = ssNorm(inp.value), res = document.getElementById("pxSSR");
    if (!res) { res = document.createElement("div"); res.id = "pxSSR"; res.className = "px-ssres"; box.parentNode.insertBefore(res, box.nextSibling); }
    var kids = [].slice.call(box.parentNode.children).filter(function (c) { return c !== box && c !== res && !c.classList.contains("grab") && !c.classList.contains("title"); });
    if (!q) { res.innerHTML = ""; res.style.display = "none"; kids.forEach(function (c) { c.style.display = c._ssd || ""; }); return; }
    var keys = [q], mk = Object.keys(SS_AL).filter(function (k) { return q.indexOf(ssNorm(k)) >= 0; });
    mk.filter(function (k) { return !mk.some(function (o) { return o !== k && ssNorm(o).indexOf(ssNorm(k)) >= 0; }); }).forEach(function (k) { keys = keys.concat(SS_AL[k].map(ssNorm)); });   /* 쿠폰 안의 폰처럼 더 긴 말에 묻힌 짧은 말은 빼요 */
    kids.forEach(function (c) { if (c._ssd == null) c._ssd = c.style.display; c.style.display = "none"; });
    SS_HITS = ssIndex(sh).filter(function (x) { var n = ssNorm(x.t + " " + x.el.textContent); return keys.some(function (k) { return n.indexOf(k) >= 0; }); }).slice(0, 20);
    res.style.display = ""; res.innerHTML = SS_HITS.length ? SS_HITS.map(function (x, i) { return '<button data-px="ssgo" data-v="' + i + '"><span>' + esc(x.t) + "<small>" + esc(x.g) + "</small></span><i>›</i></button>"; }).join("") : '<div class="px-ssno">‘' + esc(inp.value.trim()) + "’ 설정을 못 찾았어요<br>다른 말로 찾아봐요. 예: 알림, 백업, 카드, 예산</div>";
  }
  document.addEventListener("input", function (ev) { if (ev.target && ev.target.id === "pxSS") ssRun(ev.target); });
  RXK.ssgo = function (v) {
    var x = SS_HITS[+v], inp = document.getElementById("pxSS"), sh = document.getElementById("sheet"); if (!x || !inp || !sh) return; inp.value = ""; ssRun(inp); inp.blur();
    var d = x.el.closest("details"); if (d) d.open = true; x.el.style.display = "";
    setTimeout(function () { var r = x.el.getBoundingClientRect(), sr = sh.getBoundingClientRect(); sh.scrollTo({ top: sh.scrollTop + r.top - sr.top - 90, behavior: "smooth" }); x.el.classList.remove("px-hit"); void x.el.offsetWidth; x.el.classList.add("px-hit"); }, 60);
  };
  // ═══ 루프 21 (v465): 🎟️ 만료 지갑 (기프티콘, 무료 체험, 포인트, 쿠폰)
  var WK = [["gc", "🎁 기프티콘"], ["trial", "⏳ 무료 체험"], ["pt", "🪙 포인트"], ["cp", "🎫 쿠폰, 상품권"]];
  function wlLoad() { return ls("pp-wal", []) || []; }
  function wlSave(L) { lsSet("pp-wal", L); }
  function wlK(k) { return (WK.filter(function (x) { return x[0] === k; })[0] || WK[0])[1]; }
  function wlDd(d) { return Math.round((new Date(d + "T00:00:00") - new Date(TODAY + "T00:00:00")) / 864e5); }
  function wlLive() { return wlLoad().filter(function (w) { return !w.st; }).sort(function (a, b) { return a.d < b.d ? -1 : 1; }); }
  function wlDdTxt(w) { var n = wlDd(w.d); return n < 0 ? "지났어요" : n === 0 ? "오늘까지" : "D-" + n; }
  function wlCol(w) { var n = wlDd(w.d); return n < 0 ? "var(--text3)" : n <= 3 ? "#e11d48" : n <= 7 ? "#d97706" : "var(--text2)"; }
  try { var wlc = document.createElement("style"); wlc.textContent = ".px-wl{display:flex;align-items:center;gap:10px;padding:12px 0;border-bottom:1px solid var(--line)}.px-wl>span{font-size:22px;flex:none}.px-wl>div{flex:1;min-width:0}.px-wl>div>b{display:block;font-size:15px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.px-wl>div>small{display:block;font-size:12px;color:var(--text2);margin-top:2px}.px-wl>em{font-style:normal;font-weight:800;font-size:13px;flex:none}.px-wlb{display:flex;flex-wrap:wrap;gap:6px;margin:-4px 0 4px 32px;padding-bottom:10px;border-bottom:1px solid var(--line)}.px-wlb button{border:0;border-radius:10px;background:var(--fill);color:var(--text);font:inherit;font-size:13px;font-weight:600;padding:7px 11px;white-space:nowrap}.px-wlb button.ok{background:var(--accent);color:#fff}.px-wl.has{border-bottom:0}"; document.head.appendChild(wlc); } catch (e) {}
  // ①②③⑧⑩ 지갑 시트
  RXK.wal = function () {
    var L = wlLive(), A = wlLoad(), m = TODAY.slice(0, 7), y = TODAY.slice(0, 4);
    var soon = L.filter(function (w) { return w.d.slice(0, 7) === m && wlDd(w.d) >= 0; }).reduce(function (a, w) { return a + (w.k === "trial" ? 0 : w.a || 0); }, 0);
    var kept = A.filter(function (w) { return (w.st === "used" || w.st === "cancel") && (w.sd || "").slice(0, 4) === y; }).reduce(function (a, w) { return a + (w.a || 0); }, 0);
    var lost = A.filter(function (w) { return w.st === "lost" && (w.sd || "").slice(0, 4) === y; }).reduce(function (a, w) { return a + (w.a || 0); }, 0);
    sheet('<div class="title" style="font-size:20px">🎟️ 만료 지갑</div><p class="px-sub">기프티콘, 무료 체험, 포인트처럼 날짜가 지나면 사라지는 돈. 적어 두면 사라지기 전에 홈에서 알려 줘요</p>' +
      '<div class="px-wsum"><div><small>이번 달 사라질 돈</small><b>' + won(soon) + '</b></div><div><small>' + y + "년 챙긴 돈</small><b>" + won(kept) + "</b></div></div>" +
      '<div class="px-xbtns" style="margin-top:0">' + rxBtn("waladd", null, "✍️ 적기", "pri") + (A.length ? rxBtn("walcopy", null, "📋 복사") : "") + "</div>" +
      '<div class="px-fl" style="margin-top:14px">남은 것 ' + L.length + "개</div>" +
      (L.length ? L.map(function (w) { var tr = w.k === "trial"; return '<div class="px-wl has"><span>' + wlK(w.k).slice(0, 2) + "</span><div><b>" + esc(w.n) + "</b><small>" + wlK(w.k).slice(2).trim() + (w.a ? (tr ? ", 한 달 " : ", ") + won(w.a) : "") + (w.m ? ", " + esc(w.m) : "") + ", " + keyParts(w.d).m + "월 " + keyParts(w.d).d + "일" + (tr ? " 결제" : "까지") + '</small></div><em style="color:' + wlCol(w) + '">' + wlDdTxt(w) + '</em></div><div class="px-wlb">' + (tr ? rxBtn("walst", w.id + ":cancel", "✂️ 해지했어요", "ok") + rxBtn("walst", w.id + ":keep", "계속 쓸래요") : rxBtn("walst", w.id + ":used", "✅ 썼어요", "ok") + (wlDd(w.d) < 0 ? rxBtn("walst", w.id + ":lost", "놓쳤어요") : "")) + rxBtn("waldel", w.id, "✕") + "</div>"; }).join("") : '<div class="px-xsub">아직 없어요. 카톡 선물함이나 구독 앱을 한번 열어 봐요</div>') +
      (lost ? '<div class="px-xsub" style="margin-top:12px">🫠 올해 놓친 돈 ' + won(lost) + ". 괜찮아요, 다음엔 홈 알림이 먼저 챙길게요</div>" : "") + closeBtn());
  };
  RXK.waladd = function () {
    sheet('<div class="title" style="font-size:20px">✍️ 만료 지갑에 적기</div><div class="px-seg2" id="wlK">' + WK.map(function (k, i) { return '<button data-px="wlk" data-v="' + k[0] + '"' + (i ? "" : ' class="on"') + ">" + k[1] + "</button>"; }).join("") + "</div>" +
      '<div class="px-fl">이름</div><input class="px-in" id="wlN" maxlength="20" placeholder="예: 아메리카노 T, 넷플릭스">' +
      '<div class="px-fl" id="wlAL">금액</div><input class="px-in" id="wlA" inputmode="numeric" placeholder="예: 4,500">' +
      '<div class="px-fl" id="wlDL">언제까지</div><input class="px-in" id="wlD" type="date" value="' + addDays(TODAY, 30) + '"><div class="px-seg2">' + [[7, "1주 뒤"], [30, "한 달 뒤"], [90, "3달 뒤"], [365, "1년 뒤"]].map(function (x) { return rxBtn("wld", x[0], x[1]); }).join("") + "</div>" +
      '<div class="px-fl">어디서 (선택)</div><input class="px-in" id="wlM" maxlength="20" placeholder="예: 카톡 선물함, 스타벅스 앱">' +
      '<div class="px-xsub" id="wlH">사라지기 7일 전, 3일 전, 하루 전에 홈에서 알려 줘요</div><button class="px-primary" data-px="walsave" style="margin-top:14px">저장</button>' + closeBtn());
    var A = document.getElementById("wlA"); A.addEventListener("input", function () { var n = parseWon(A.value); A.value = n ? num(n) : ""; });
  };
  RXK.wlk = function (v, b) { document.querySelectorAll("#wlK button").forEach(function (x) { x.classList.toggle("on", x === b); }); var tr = v === "trial"; document.getElementById("wlAL").textContent = tr ? "체험 끝나면 한 달 요금" : v === "pt" ? "포인트 (원)" : "금액"; document.getElementById("wlDL").textContent = tr ? "첫 결제일" : "언제까지"; document.getElementById("wlH").textContent = tr ? "결제 사흘 전과 하루 전에 알려 줘요. 해지할지 그때 정해요" : "사라지기 7일 전, 3일 전, 하루 전에 홈에서 알려 줘요"; if (tr) document.getElementById("wlD").value = addDays(TODAY, 30); };
  RXK.wld = function (v) { var D = document.getElementById("wlD"); if (D) D.value = addDays(TODAY, +v); };
  RXK.walsave = function () {
    var g = function (id) { return ((document.getElementById(id) || {}).value || "").trim(); }, k = (document.querySelector("#wlK .on") || { getAttribute: function () { return "gc"; } }).getAttribute("data-v");
    var n = g("wlN"), d = g("wlD"); if (!n) { toast("이름을 적어 주세요"); return; } if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) { toast("날짜를 골라 주세요"); return; }
    var L = wlLoad(); L.push({ id: "w" + Date.now().toString(36), n: n.slice(0, 20), k: k, d: d, a: parseWon(g("wlA")) || 0, m: g("wlM").slice(0, 20) }); wlSave(L); renderApp(); RXK.wal();
    toast(wlDd(d) < 0 ? "🫠 이미 지난 날짜예요. 그래도 적어 뒀어요" : k === "trial" ? "⏳ 결제 사흘 전에 꼭 알려 줄게요" : "🎟️ 적어 뒀어요. 사라지기 전에 알려 줄게요");
  };
  // ④⑤⑥ 썼어요, 해지했어요, 계속 쓸래요, 놓쳤어요
  RXK.walst = function (v) {
    var p = String(v).split(":"), L = wlLoad(), w = L.filter(function (x) { return x.id === p[0]; })[0]; if (!w) return;
    if (p[1] === "keep") { w.st = "keep"; w.sd = TODAY; wlSave(L); renderApp(); RXK.wal(); toast(w.a ? "📌 계속 써요. 1년이면 " + won(w.a * 12) + "이에요. 고정비에도 넣어 두면 예산이 정확해져요" : "📌 계속 써요. 고정비에도 넣어 두면 예산이 정확해져요"); return; }
    w.st = p[1]; w.sd = TODAY; wlSave(L); renderApp(); RXK.wal();
    toast(p[1] === "used" ? "✅ 버리지 않고 챙겼어요" + (w.a ? " (+" + won(w.a) + ")" : "") : p[1] === "cancel" ? "✂️ 잘 끊었어요! " + (w.a ? "1년에 " + won(w.a * 12) + " 지켰어요" : "자동 결제를 막았어요") : "🫠 괜찮아요. 다음엔 먼저 알려 줄게요");
  };
  RXK.waldel = function (v) { ppAsk("지갑에서 지울까요?", "지우기", function () { wlSave(wlLoad().filter(function (w) { return w.id !== v; })); renderApp(); RXK.wal(); }); };
  RXK.walcopy = function () { var t = wlLive().map(function (w) { return wlDdTxt(w) + " " + wlK(w.k).slice(2).trim() + " " + w.n + (w.a ? " " + num(w.a) + "원" : "") + (w.m ? " (" + w.m + ")" : "") + " ~" + w.d; }).join("\n"); try { navigator.clipboard.writeText("🎟️ 만료 지갑\n" + (t || "남은 것 없음")).then(function () { toast("📋 복사했어요"); }); } catch (e) {} };
  RXS.push(function () { var n = wlLive().length; return '<button class="rowbtn" data-px="wal">🎟️ 만료 지갑 (기프티콘, 무료 체험)' + (n ? " " + n + "개" : "") + "</button>"; });
  // ⑦ 홈 알림: 기프티콘 7, 3, 1일 전과 당일 / 무료 체험 사흘 전부터
  rxAddSec("walup", "🎟️ 곧 사라지는 돈", "budget", true);
  RXH.walup = function (s) {
    if (!s || !s.isCurrent) return ""; var U = wlLive().filter(function (w) { var n = wlDd(w.d); return n >= 0 && (w.k === "trial" ? n <= 3 : n <= 7); }); if (!U.length) return "";
    return '<div class="card px-x"><div class="title">🎟️ 곧 사라지는 돈</div>' + U.slice(0, 3).map(function (w) { return '<div class="px-wl"><span>' + wlK(w.k).slice(0, 2) + "</span><div><b>" + esc(w.n) + "</b><small>" + (w.k === "trial" ? "체험이 끝나면 " + (w.a ? won(w.a) + " 결제돼요" : "결제가 시작돼요") : (w.a ? won(w.a) + ", " : "") + (w.m ? esc(w.m) : wlK(w.k).slice(2).trim())) + '</small></div><em style="color:' + wlCol(w) + '">' + wlDdTxt(w) + "</em></div>"; }).join("") + (U.length > 3 ? '<div class="px-xsub">그 밖에 ' + (U.length - 3) + "개 더 있어요</div>" : "") + '<div class="px-xbtns">' + rxBtn("wal", null, "지갑 열기", "pri") + "</div></div>";
  };
  NUDGE.splice(1, 0, "walup");
  // ⑨ 분석 탭: 올해 챙긴 돈과 끊은 구독
  RXA.push(function () { var y = TODAY.slice(0, 4), A = wlLoad().filter(function (w) { return (w.sd || "").slice(0, 4) === y; }); var u = A.filter(function (w) { return w.st === "used"; }), c = A.filter(function (w) { return w.st === "cancel"; }); if (!u.length && !c.length) return ""; var su = u.reduce(function (a, w) { return a + (w.a || 0); }, 0), sc = c.reduce(function (a, w) { return a + (w.a || 0); }, 0);
    return '<div class="card px-x"><div class="title">🎟️ 만료 지갑 성적 <small>' + y + '년</small></div><div class="px-xbig">' + won(su + sc * 12) + '</div><div class="px-xsub">' + (u.length ? "기프티콘, 쿠폰 " + u.length + "개를 버리지 않고 " + won(su) + " 챙겼어요. " : "") + (c.length ? "무료 체험 " + c.length + "개를 제때 끊어서 1년에 " + won(sc * 12) + "을 지켰어요" : "") + "</div>" + rxBtn("wal", null, "지갑 열기", "px-mini") + "</div>"; });
  // ⑪ 빠른 기록에 기프티콘, 체험 같은 말을 적으면 지갑 제안
  var _qa21 = quickAdd; quickAdd = function (f) { var it = ((document.getElementById("pxItem") || {}).value || ""), r = _qa21(f); if (/무료\s?체험|기프티콘|모바일\s?상품권/.test(it)) setTimeout(function () { toastAction("🎟️ 만료 지갑에도 적어 둘까요?", "적기", function () { RXK.waladd(); }, 7000); }, 5600); return r; };
  // ⑫ 설정 묶음과 검색
  SG[0][2].push("px:wal"); SS_AL["기프티콘"] = ["만료"]; SS_AL["쿠폰"] = ["만료"]; SS_AL["체험"] = ["만료"]; SS_AL["포인트"] = ["만료"]; SS_AL["상품권"] = ["만료"]; SS_AL["구독"] = ["고정비", "구독", "만료"];
  // ⑬ 데이터 안전 점검에 지갑도 백업된다는 안내는 백업이 ls 전체를 담으니 자동
  rxLoop("v465", "루프 21 만료 지갑", [["🎟️", "기프티콘, 무료 체험, 포인트, 쿠폰 만료 지갑", "set"], ["📅", "남은 날 D-day 순서로", "set"], ["🚦", "사흘 안은 빨강, 일주일 안은 주황", "set"], ["🏠", "7일 전부터 홈에 곧 사라지는 돈", "home"], ["⏳", "무료 체험은 결제 사흘 전부터 알림", "home"], ["✅", "썼어요 단추를 누르면 챙긴 돈에", "set"], ["✂️", "해지했어요 단추를 누르면 1년치 지킨 돈", "set"], ["📌", "계속 쓰면 1년 요금과 고정비 안내", "set"], ["💸", "이번 달 사라질 돈 합계", "set"], ["🫠", "놓친 돈도 다정하게 기록", "set"], ["🗓️", "1주, 한 달, 3달, 1년 날짜 칩", "set"], ["📊", "분석 탭 만료 지갑 성적", "analysis"], ["✍️", "빠른 기록에 기프티콘, 무료 체험을 적으면 지갑 제안", "home"], ["🔍", "설정 검색에서 기프티콘, 구독으로 찾기", "set"], ["📋", "지갑 목록 복사", "set"]]);
  // ═══ 루프 22 (v466): 📦 중고로 팔기 장부
  var SLC = [["cl", "👕 옷, 잡화"], ["bk", "📚 책"], ["el", "📱 전자기기"], ["hm", "🪑 가구, 살림"], ["hb", "🎮 취미"], ["etc", "📦 기타"]];
  var SL_HUNT = ["안 입은 지 1년 넘은 옷", "다 읽은 책", "서랍 속 예전 폰, 태블릿", "선물 받고 안 쓴 것", "박스째 그대로인 물건", "두 개 있는 살림살이", "안 하는 취미 도구"];
  function slLoad() { return ls("pp-sell", []) || []; }
  function slSave(L) { lsSet("pp-sell", L); }
  function slC(c) { return (SLC.filter(function (x) { return x[0] === c; })[0] || SLC[5])[1]; }
  function slAge(x) { return Math.round((new Date(TODAY + "T00:00:00") - new Date(x.d + "T00:00:00")) / 864e5); }
  function slYear(y) { return slLoad().filter(function (x) { return x.st && (x.sd || "").slice(0, 4) === y; }); }
  function slGoal() { return +ls("pp-sellgoal", 0) || 0; }
  // ①②③④⑤⑥⑧⑫ 장부 시트
  RXK.sell = function () {
    var L = slLoad(), y = TODAY.slice(0, 4), m = TODAY.slice(0, 7), on = L.filter(function (x) { return !x.st; }).sort(function (a, b) { return a.d < b.d ? -1 : 1; }), Y = slYear(y);
    var ty = Y.reduce(function (a, x) { return a + (x.sp || 0); }, 0), tm = Y.filter(function (x) { return x.sd.slice(0, 7) === m; }).reduce(function (a, x) { return a + (x.sp || 0); }, 0), G = slGoal(), pd = (window.PP_LAST_S && PP_LAST_S.perDay) || 0;
    var hunt = ls("pp-sellhunt", {}) || {};
    sheet('<div class="title" style="font-size:20px">📦 중고로 팔기</div><p class="px-sub">안 쓰는 물건은 집에 있는 돈이에요. 올려 둘 것, 판 것을 한곳에 적어요</p>' +
      '<div class="px-wsum"><div><small>' + y + "년 판 돈</small><b>" + won(ty) + '</b></div><div><small>이번 달</small><b>' + won(tm) + "</b></div></div>" +
      (G ? '<div class="px-xsub" style="margin:2px 0 6px">🎯 올해 목표 ' + won(G) + "의 <b>" + Math.min(100, Math.round(ty / G * 100)) + '%</b></div><div class="px-slbar"><i style="width:' + Math.min(100, Math.round(ty / G * 100)) + '%"></i></div>' : "") +
      (ty && pd ? '<div class="px-xsub">판 돈이면 하루 몫 <b>' + Math.floor(ty / pd) + "일치</b>예요</div>" : "") +
      '<div class="px-xbtns">' + rxBtn("selladd", null, "✍️ 팔 물건 적기", "pri") + rxBtn("sellgoal", null, "🎯 " + (G ? "목표 바꾸기" : "올해 목표")) + "</div>" +
      '<div class="px-fl" style="margin-top:14px">올려 둔 물건 ' + on.length + "개</div>" +
      (on.length ? on.map(function (x) { var a = slAge(x), cut = a >= 14 && x.p >= 5000; return '<div class="px-wl has"><span>' + slC(x.c).slice(0, 2) + "</span><div><b>" + esc(x.n) + "</b><small>" + won(x.p) + ", 올린 지 " + (a ? a + "일" : "오늘") + (cut ? ", " + won(Math.round(x.p * 0.9 / 1000) * 1000) + "으로 내려 볼까요?" : "") + '</small></div></div><div class="px-wlb">' + rxBtn("sellsold", x.id, "💰 팔았어요", "ok") + rxBtn("sellfree", x.id, "나눔했어요") + rxBtn("selltxt", x.id, "글 복사") + rxBtn("selldel", x.id, "✕") + "</div>"; }).join("") : '<div class="px-xsub">아직 없어요. 아래 보물찾기부터 해 봐요</div>') +
      '<div class="px-fl" style="margin-top:16px">🔦 집 안 보물찾기</div>' + SL_HUNT.map(function (h, i) { return '<button class="px-hunt' + (hunt[i] ? " on" : "") + '" data-px="sellhunt" data-v="' + i + '"><i>' + (hunt[i] ? "✓" : "") + "</i>" + h + "</button>"; }).join("") +
      (Y.length ? '<div class="px-fl" style="margin-top:16px">' + y + "년 비운 물건 " + Y.length + "개</div>" + Y.sort(function (a, b) { return a.sd < b.sd ? 1 : -1; }).slice(0, 20).map(function (x) { var df = x.st === "sold" && x.p ? x.sp - x.p : 0; return '<div class="px-wl"><span>' + slC(x.c).slice(0, 2) + "</span><div><b>" + esc(x.n) + "</b><small>" + keyParts(x.sd).m + "월 " + keyParts(x.sd).d + "일" + (x.st === "free" ? ", 나눔" : df ? ", 생각보다 " + won(Math.abs(df)) + (df > 0 ? " 더" : " 덜") : "") + '</small></div><em style="color:' + (x.st === "free" ? "var(--text2)" : "#16a34a") + '">' + (x.st === "free" ? "나눔" : "+" + num(x.sp)) + "</em></div>"; }).join("") : "") + closeBtn());
  };
  try { var slc = document.createElement("style"); slc.textContent = ".px-slbar{height:8px;border-radius:8px;background:var(--fill);overflow:hidden;margin-bottom:8px}.px-slbar>i{display:block;height:100%;background:#16a34a;border-radius:8px}.px-hunt{display:flex;align-items:center;gap:10px;width:100%;border:0;background:none;color:var(--text);font:inherit;font-size:15px;padding:9px 0;text-align:left}.px-hunt>i{flex:none;width:22px;height:22px;border-radius:7px;border:2px solid var(--text3);font-style:normal;font-size:13px;font-weight:800;display:flex;align-items:center;justify-content:center;color:#fff}.px-hunt.on{color:var(--text2);text-decoration:line-through}.px-hunt.on>i{background:#16a34a;border-color:#16a34a}"; document.head.appendChild(slc); } catch (e) {}
  RXK.selladd = function (pre) {
    sheet('<div class="title" style="font-size:20px">✍️ 팔 물건 적기</div><div class="px-fl">무엇</div><input class="px-in" id="slN" maxlength="24" placeholder="예: 에어팟 2세대" value="' + esc(pre || "") + '">' +
      '<div class="px-fl">종류</div><div class="px-seg2" id="slC">' + SLC.map(function (c, i) { return '<button data-px="slc" data-v="' + c[0] + '"' + (i ? "" : ' class="on"') + ">" + c[1] + "</button>"; }).join("") + "</div>" +
      '<div class="px-fl">올릴 가격</div><input class="px-in" id="slP" inputmode="numeric" placeholder="예: 50,000"><div class="px-xsub">비슷한 물건 시세를 먼저 찾아보고, 시세보다 조금 낮으면 빨리 팔려요</div>' +
      '<button class="px-primary" data-px="sellsave" style="margin-top:14px">저장</button>' + closeBtn());
    var P = document.getElementById("slP"); P.addEventListener("input", function () { var n = parseWon(P.value); P.value = n ? num(n) : ""; });
  };
  RXK.slc = function (v, b) { document.querySelectorAll("#slC button").forEach(function (x) { x.classList.toggle("on", x === b); }); };
  RXK.sellsave = function () { var n = ((document.getElementById("slN") || {}).value || "").trim(), p = parseWon((document.getElementById("slP") || {}).value) || 0, c = (document.querySelector("#slC .on") || { getAttribute: function () { return "etc"; } }).getAttribute("data-v"); if (!n) { toast("무엇인지 적어 주세요"); return; } var L = slLoad(); L.push({ id: "s" + Date.now().toString(36), n: n.slice(0, 24), c: c, p: p, d: TODAY }); slSave(L); renderApp(); RXK.sell(); toast("📦 적어 뒀어요. 오늘 사진 찍어 올려 봐요"); };
  // ② 팔았어요: 실제 받은 금액
  RXK.sellsold = function (v) { var x = slLoad().filter(function (s) { return s.id === v; })[0]; if (!x) return; sheet('<div class="title" style="font-size:20px">💰 얼마에 팔았어요?</div><p class="px-sub">' + esc(x.n) + (x.p ? ", 올린 가격 " + won(x.p) : "") + '</p><input class="px-in" id="slS" inputmode="numeric" value="' + (x.p ? num(x.p) : "") + '"><button class="px-primary" data-px="sellsdone" data-v="' + x.id + '" style="margin-top:14px">팔았어요</button>' + rxBtn("sell", null, "돌아가기", "px-ghost")); var S = document.getElementById("slS"); S.addEventListener("input", function () { var n = parseWon(S.value); S.value = n ? num(n) : ""; }); };
  RXK.sellsdone = function (v) { var sp = parseWon((document.getElementById("slS") || {}).value) || 0; if (!(sp > 0)) { toast("받은 금액을 적어 주세요"); return; } var L = slLoad(), x = L.filter(function (s) { return s.id === v; })[0]; if (!x) return; x.st = "sold"; x.sp = sp; x.sd = TODAY; slSave(L); renderApp(); RXK.sell(); var ty = slYear(TODAY.slice(0, 4)).reduce(function (a, s) { return a + (s.sp || 0); }, 0), G = slGoal(); toast(G && ty >= G && ty - sp < G ? "🎉 올해 목표 " + won(G) + " 달성!" : "💰 +" + won(sp) + "! 집이 넓어지고 돈이 생겼어요"); };
  RXK.sellfree = function (v) { var L = slLoad(), x = L.filter(function (s) { return s.id === v; })[0]; if (!x) return; x.st = "free"; x.sp = 0; x.sd = TODAY; slSave(L); renderApp(); RXK.sell(); toast("🤲 나눔도 멋진 비움이에요"); };
  RXK.selldel = function (v) { ppAsk("목록에서 지울까요?", "지우기", function () { slSave(slLoad().filter(function (s) { return s.id !== v; })); renderApp(); RXK.sell(); }); };
  // ⑬ 판매 글 초안 복사
  RXK.selltxt = function (v) { var x = slLoad().filter(function (s) { return s.id === v; })[0]; if (!x) return; var t = "[판매] " + x.n + "\n가격: " + (x.p ? num(x.p) + "원" : "가격 제안 받아요") + "\n상태: 깨끗하게 썼어요 (사진 참고)\n거래: 직거래, 택배 모두 가능해요\n궁금한 점 편하게 물어봐 주세요!"; try { navigator.clipboard.writeText(t).then(function () { toast("📋 판매 글 초안을 복사했어요. 상태만 고쳐서 올려요"); }); } catch (e) {} };
  RXK.sellhunt = function (v) { var h = ls("pp-sellhunt", {}) || {}; if (h[v]) delete h[v]; else h[v] = 1; lsSet("pp-sellhunt", h); var sh = document.getElementById("sheet"), st = sh ? sh.scrollTop : 0; RXK.sell(); if (h[v]) setTimeout(function () { toastAction("🔦 찾았어요! 팔 물건으로 적을까요?", "적기", function () { RXK.selladd(); }, 6000); }, 100); if (sh) sh.scrollTop = st; };
  RXK.sellgoal = function () { sheet('<div class="title" style="font-size:20px">🎯 올해 중고 판매 목표</div><p class="px-sub">작게 시작해요. 한 달에 하나씩이면 충분해요</p><input class="px-in" id="slG" inputmode="numeric" value="' + (slGoal() ? num(slGoal()) : "") + '" placeholder="예: 300,000"><div class="px-seg2">' + [100000, 300000, 500000, 1000000].map(function (a) { return rxBtn("slgv", a, short(a)); }).join("") + '</div><button class="px-primary" data-px="sellgsave" style="margin-top:14px">저장</button>' + rxBtn("sell", null, "돌아가기", "px-ghost")); };
  RXK.slgv = function (v) { var G = document.getElementById("slG"); if (G) G.value = num(+v); };
  RXK.sellgsave = function () { lsSet("pp-sellgoal", parseWon((document.getElementById("slG") || {}).value) || 0); toast("🎯 목표를 정했어요"); RXK.sell(); };
  RXS.push(function () { var n = slLoad().filter(function (x) { return !x.st; }).length; return '<button class="rowbtn" data-px="sell">📦 중고로 팔기' + (n ? " (올린 것 " + n + "개)" : "") + "</button>"; });
  SG[0][2].push("px:sell"); SS_AL["중고"] = ["중고"]; SS_AL["판매"] = ["중고"]; SS_AL["팔"] = ["중고"]; SS_AL["나눔"] = ["중고"]; SS_AL["당근"] = ["중고"]; SS_AL["번개"] = ["중고"]; SS_AL["비우"] = ["중고"]; SS_AL["정리"] = ["중고"];
  // ⑨ 홈: 올린 지 2주 넘은 물건 (일요일만, 조용히)
  rxAddSec("sellup", "📦 중고로 팔기", "budget", true);
  RXH.sellup = function (s) { if (!s || !s.isCurrent || dow(TODAY) !== 0) return ""; var O = slLoad().filter(function (x) { return !x.st && slAge(x) >= 14; }); if (!O.length) return ""; return '<div class="card px-x"><div class="title">📦 아직 안 팔린 물건 ' + O.length + '개</div><div class="px-xsub" style="color:var(--text)">' + O.slice(0, 3).map(function (x) { return esc(x.n) + " " + slAge(x) + "일째"; }).join("<br>") + '</div><div class="px-xsub">일요일 저녁은 중고 거래가 가장 활발해요. 가격을 조금 내리거나 끌어올려 봐요</div><div class="px-xbtns">' + rxBtn("sell", null, "장부 열기", "pri") + "</div></div>"; };
  NUDGE.push("sellup");
  // ⑩⑪ 분석 탭
  RXA.push(function () { var y = TODAY.slice(0, 4), Y = slYear(y); if (!Y.length) return ""; var t = Y.reduce(function (a, x) { return a + (x.sp || 0); }, 0), by = {}; Y.forEach(function (x) { by[x.c] = (by[x.c] || 0) + (x.sp || 0); }); var top = Object.keys(by).sort(function (a, b) { return by[b] - by[a]; })[0];
    return '<div class="card px-x"><div class="title">📦 ' + y + "년 중고로 번 돈 <small>" + Y.length + '개 비움</small></div><div class="px-xbig">' + won(t) + '</div><div class="px-xsub">' + (by[top] ? slC(top) + " 쪽에서 가장 많이 벌었어요 (" + won(by[top]) + "). " : "") + "이 돈은 지출이 아니라 쓸 수 있는 여윳돈이에요</div>" + rxBtn("sell", null, "장부 열기", "px-mini") + "</div>"; });
  // ⑭ 빠른 기록에 중고로 샀다고 적으면 칭찬
  var _qa22 = quickAdd; quickAdd = function (f) { var it = ((document.getElementById("pxItem") || {}).value || ""), r = _qa22(f); if (/중고/.test(it)) setTimeout(function () { toast("♻️ 중고로 샀군요! 새것 대신 고른 거 멋져요"); }, 5600); return r; };
  rxLoop("v466", "루프 22 중고로 팔기", [["📦", "팔 물건과 판 물건 장부", "set"], ["💰", "팔았어요 단추를 누르면 받은 금액 기록", "set"], ["🤲", "나눔도 비움으로 기록", "set"], ["📈", "올린 가격보다 더 받았는지, 덜 받았는지", "set"], ["🏷️", "2주 넘게 안 팔리면 10% 낮춘 가격 제안", "set"], ["🔦", "집 안 보물찾기 체크리스트", "set"], ["✍️", "보물을 찾으면 바로 팔 물건으로", "set"], ["🎯", "올해 중고 판매 목표와 막대", "set"], ["🎉", "목표 넘으면 축하", "set"], ["🗓️", "판 돈이 하루 몫 며칠치인지", "set"], ["📋", "판매 글 초안 복사", "set"], ["🏠", "일요일엔 안 팔린 물건 홈 알림", "home"], ["📊", "분석 탭 올해 중고로 번 돈", "analysis"], ["♻️", "중고로 산 기록엔 칭찬", "home"], ["🔍", "설정 검색에서 중고, 판매, 정리로 찾기", "set"]]);
  // ═══ 루프 23 (v467): 🛒 마트 모드 (장바구니 계산기)
  function mtCur() { return ls("pp-mart", null); }
  function mtSave(M) { lsSet("pp-mart", M); }
  function mtHist() { return ls("pp-marth", []) || []; }
  function mtSum(M) { return (M.it || []).reduce(function (a, x) { return a + x.p * x.q; }, 0); }
  function mtNorm(n) { return String(n || "").replace(/\s+/g, ""); }
  var MT_WL = null;
  function mtWake(on) { try { if (on && !MT_WL && navigator.wakeLock) navigator.wakeLock.request("screen").then(function (l) { MT_WL = l; l.addEventListener("release", function () { MT_WL = null; }); }).catch(function () {}); if (!on && MT_WL) { MT_WL.release(); MT_WL = null; } } catch (e) {} }
  try { var mtc = document.createElement("style"); mtc.textContent = ".px-mtot{margin:0 0 12px;padding:4px 0 14px;border-bottom:1px solid var(--line)}.px-wl>.px-mq{flex:none}.px-mtot>div{display:flex;align-items:baseline;justify-content:space-between;gap:8px}.px-mtot b{font-size:28px;font-weight:800;letter-spacing:-.5px}.px-mtot small{font-size:13px;color:var(--text2)}.px-mtot .over{color:#e11d48}.px-mbar{height:8px;border-radius:8px;background:var(--fill);overflow:hidden;margin-top:8px}.px-mbar>i{display:block;height:100%;border-radius:8px;background:#16a34a;transition:width .25s}.px-mbar.warn>i{background:#d97706}.px-mbar.over>i{background:#e11d48}.px-madd{display:flex;gap:6px;margin-top:4px}.px-madd>input{flex:1;min-width:0}.px-madd>input.p{flex:0 0 96px}.px-madd>button{flex:none;border:0;border-radius:12px;background:var(--accent);color:#fff;font:inherit;font-weight:700;padding:0 14px}.px-mq{display:flex;align-items:center;gap:4px;flex:none}.px-mq button{width:28px;height:28px;border:0;border-radius:9px;background:var(--fill);color:var(--text);font:inherit;font-weight:800;padding:0}.px-mq span{min-width:18px;text-align:center;font-weight:700;font-size:14px}.px-mtag{display:inline-block;font-size:11px;font-weight:700;color:#d97706;background:rgba(217,119,6,.12);border-radius:6px;padding:1px 6px;margin-left:4px;vertical-align:1px}.px-mpl{display:flex;flex-wrap:wrap;gap:6px;margin:6px 0 4px}.px-mpl button{border:0;border-radius:999px;background:var(--fill);color:var(--text);font:inherit;font-size:13px;font-weight:600;padding:7px 12px}.px-mpl button.on{background:rgba(22,163,74,.14);color:#16a34a;text-decoration:line-through}"; document.head.appendChild(mtc); } catch (e) {}
  // ① 시작: 오늘 장보기 예산과 살 것 목록
  RXK.mart = function () {
    var M = mtCur(); if (M) { mtSheet(); return; }
    var H = mtHist(), avg = H.length ? Math.round(H.slice(-6).reduce(function (a, h) { return a + h.t; }, 0) / Math.min(6, H.length) / 1000) * 1000 : 0;
    sheet('<div class="title" style="font-size:20px">🛒 마트 모드</div><p class="px-sub">담을 때마다 적으면 계산대 가기 전에 합계를 알아요. 끝나면 장부에 한 줄로 적어 줘요</p>' +
      '<div class="px-fl">오늘 장보기 예산</div><input class="px-in" id="mtB" inputmode="numeric" placeholder="예: 50,000" value="' + (avg ? num(avg) : "") + '"><div class="px-seg2">' + [30000, 50000, 100000].map(function (a) { return rxBtn("mtbv", a, short(a) + "원"); }).join("") + rxBtn("mtbv", 0, "안 정해요") + "</div>" + (avg ? '<div class="px-xsub">최근 장보기 평균 ' + won(avg) + "이라 미리 넣어 뒀어요</div>" : "") +
      '<div class="px-fl">살 것 목록 (쉼표로)</div><input class="px-in" id="mtP" placeholder="예: 우유, 계란, 두부, 휴지"><div class="px-xsub">목록에 없던 걸 담으면 살짝 표시해 줘요. 충동 구매 줄이기에 최고예요</div>' +
      '<button class="px-primary" data-px="mtgo" style="margin-top:14px">장보기 시작</button>' + closeBtn());
    var B = document.getElementById("mtB"); B.addEventListener("input", function () { var n = parseWon(B.value); B.value = n ? num(n) : ""; });
  };
  RXK.mtbv = function (v) { var B = document.getElementById("mtB"); if (B) B.value = +v ? num(+v) : ""; };
  RXK.mtgo = function () { var b = parseWon((document.getElementById("mtB") || {}).value) || 0, pl = ((document.getElementById("mtP") || {}).value || "").split(/[,，\n]/).map(function (x) { return x.trim(); }).filter(Boolean).slice(0, 30); mtSave({ b: b, plan: pl, it: [], t: Date.now(), d: TODAY }); renderApp(); mtSheet(); toast("🛒 장보기 시작! 화면이 꺼지지 않게 해 둘게요"); };
  // ②③④⑤⑥⑦ 장바구니 화면
  function mtSheet(focus) {
    var M = mtCur(); if (!M) return; var t = mtSum(M), b = M.b, pct = b ? Math.min(100, Math.round(t / b * 100)) : 0, over = b && t > b, PR = ls("pp-mprice", {}) || {};
    var got = {}; (M.it || []).forEach(function (x) { got[mtNorm(x.n)] = 1; }); var mtGot = function (q) { q = mtNorm(q); return (M.it || []).some(function (x) { var k = mtNorm(x.n); return k.indexOf(q) >= 0 || q.indexOf(k) >= 0; }); };
    var outT = (M.it || []).filter(function (x) { return x.x; }).reduce(function (a, x) { return a + x.p * x.q; }, 0);
    var fav = {}; mtHist().slice(-10).forEach(function (h) { (h.ns || []).forEach(function (n) { fav[n] = (fav[n] || 0) + 1; }); }); var favs = Object.keys(fav).filter(function (n) { return !got[mtNorm(n)] && (M.plan || []).map(mtNorm).indexOf(mtNorm(n)) < 0; }).sort(function (a, c) { return fav[c] - fav[a]; }).slice(0, 6);
    var html = ('<div class="title" style="font-size:20px">🛒 장바구니</div>' +
      '<div class="px-mtot"><div><b class="' + (over ? "over" : "") + '">' + won(t) + "</b><small>" + (b ? (over ? won(t - b) + " 넘었어요" : won(b - t) + " 남았어요") : (M.it || []).length + "개 담았어요") + "</small></div>" + (b ? '<div class="px-mbar' + (over ? " over" : pct >= 80 ? " warn" : "") + '"><i style="width:' + pct + '%"></i></div>' : "") + "</div>" +
      ((M.plan || []).length ? '<div class="px-fl" style="margin-top:4px">살 것 ' + M.plan.filter(function (n) { return mtGot(n); }).length + "/" + M.plan.length + '</div><div class="px-mpl">' + M.plan.map(function (n) { return '<button data-px="mtpick" data-v="' + esc(n) + '"' + (mtGot(n) ? ' class="on"' : "") + ">" + esc(n) + "</button>"; }).join("") + "</div>" : "") +
      '<div class="px-madd"><input class="px-in" id="mtN" maxlength="20" placeholder="담은 것"><input class="px-in p" id="mtA" inputmode="numeric" placeholder="가격"><button data-px="mtadd">담기</button></div><div class="px-xsub" id="mtHint"></div>' +
      (favs.length ? '<div class="px-mpl">' + favs.map(function (n) { return '<button data-px="mtpick" data-v="' + esc(n) + '">+ ' + esc(n) + "</button>"; }).join("") + "</div>" : "") +
      (M.it || []).slice().reverse().map(function (x, ri) { var i = M.it.length - 1 - ri; return '<div class="px-wl"><div><b>' + esc(x.n) + (x.x ? '<span class="px-mtag">목록 밖</span>' : "") + "</b><small>" + won(x.p) + (x.q > 1 ? " × " + x.q : "") + '</small></div><div class="px-mq">' + rxBtn("mtq", i + ":-1", x.q > 1 ? "−" : "✕") + "<span>" + x.q + "</span>" + rxBtn("mtq", i + ":1", "+") + "</div></div>"; }).join("") +
      (outT && t ? '<div class="px-xsub" style="margin-top:10px">🙊 목록 밖에서 담은 게 ' + won(outT) + "이에요. 계산대 가기 전에 하나만 다시 볼까요?</div>" : "") +
      '<div class="px-xbtns" style="margin-top:16px">' + rxBtn("mtdone", null, "🧾 계산 끝, 장부에 적기", "pri") + "</div>" + '<div class="px-xbtns" style="margin-top:6px">' + rxBtn("close", null, "잠깐 닫기") + rxBtn("mtquit", null, "그만두기") + "</div>");
    var sh0 = document.getElementById("sheet"), row0 = sh0 && sh0.querySelector(".px-madd"), hint0 = sh0 && sh0.querySelector("#mtHint");
    if (focus === "soft" && row0 && hint0) { var tmp = document.createElement("div"); tmp.innerHTML = html; var tr = tmp.querySelector(".px-madd"), th = tmp.querySelector("#mtHint"); while (row0.previousSibling && !(row0.previousSibling.classList && row0.previousSibling.classList.contains("grab"))) row0.previousSibling.remove(); while (hint0.nextSibling) hint0.nextSibling.remove(); while (tmp.firstChild !== tr) row0.parentNode.insertBefore(tmp.firstChild, row0); var after = th.nextSibling; while (after) { var nx = after.nextSibling; sh0.appendChild(after); after = nx; } return; }
    sheet(html);
    mtWake(1);
    var N = document.getElementById("mtN"), A = document.getElementById("mtA"), Hn = document.getElementById("mtHint");
    A.addEventListener("input", function () { var n = parseWon(A.value); A.value = n ? num(n) : ""; });
    N.addEventListener("input", function () { var p = PR[mtNorm(N.value)]; Hn.textContent = p ? "지난번엔 " + won(p) + "이었어요" : ""; if (p && !A.value) A.placeholder = num(p); });
    [N, A].forEach(function (e) { e.addEventListener("keydown", function (ev) { if (ev.key === "Enter") { ev.preventDefault(); if (e === N) A.focus(); else RXK.mtadd(); } }); });
    if (focus) setTimeout(function () { (focus === "a" ? A : N).focus(); }, 50);
  }
  RXK.mtpick = function (v) { var N = document.getElementById("mtN"), A = document.getElementById("mtA"); if (!N) return; N.value = v; N.dispatchEvent(new Event("input")); A.focus(); };
  RXK.mtadd = function () {
    var M = mtCur(); if (!M) return; var N = document.getElementById("mtN"), A = document.getElementById("mtA"), n = (N.value || "").trim(), p = parseWon(A.value) || parseWon(A.placeholder); if (!n) { N.focus(); return; } if (!(p > 0)) { toast("가격을 적어 주세요"); A.focus(); return; }
    var PR = ls("pp-mprice", {}) || {}, old = PR[mtNorm(n)], inPlan = !(M.plan || []).length || M.plan.some(function (q) { q = mtNorm(q); var k = mtNorm(n); return q && (k.indexOf(q) >= 0 || q.indexOf(k) >= 0); });
    var same = M.it.filter(function (x) { return mtNorm(x.n) === mtNorm(n) && x.p === p; })[0]; if (same) same.q++; else M.it.push({ n: n.slice(0, 20), p: p, q: 1, x: inPlan ? 0 : 1 });
    PR[mtNorm(n)] = p; lsSet("pp-mprice", PR); var was = mtSum(M) - p; mtSave(M); mtSheet("soft"); N.value = ""; A.value = ""; A.placeholder = "가격"; var hn = document.getElementById("mtHint"); if (hn) hn.textContent = ""; N.focus();
    if (old && old !== p) toast(p > old ? "📈 지난번보다 " + won(p - old) + " 올랐어요" : "📉 지난번보다 " + won(old - p) + " 싸요!");
    else if (M.b && was <= M.b && mtSum(M) > M.b) toast("🚨 예산을 넘었어요. 꼭 필요한 것만 남겨 봐요");
    else if (M.b && was < M.b * 0.8 && mtSum(M) >= M.b * 0.8) toast("⚠️ 예산의 80%예요");
  };
  RXK.mtq = function (v) { var M = mtCur(); if (!M) return; var p = String(v).split(":"), x = M.it[+p[0]]; if (!x) return; x.q += +p[1]; if (x.q <= 0) M.it.splice(+p[0], 1); mtSave(M); mtSheet("soft"); if (x.q <= 0) toast("👋 내려놨어요. " + won(x.p) + " 아꼈어요"); };
  // ⑧ 계산 끝: 장부에 한 줄
  RXK.mtdone = function () {
    var M = mtCur(); if (!M) return; var t = mtSum(M); if (!t) { toast("아직 담은 게 없어요"); return; }
    var names = M.it.map(function (x) { return x.n; }), item = "마트 " + names.slice(0, 3).join(", ") + (names.length > 3 ? " 외 " + (names.length - 3) + "개" : "");
    try { bookAdd(TODAY, "장보기", item, t, LS.get("pp-defcard") || "", ""); } catch (e) { toast("장부에 적지 못했어요. 직접 적어 주세요"); return; }
    var H = mtHist(); H.push({ d: TODAY, t: t, b: M.b, out: M.it.filter(function (x) { return x.x; }).reduce(function (a, x) { return a + x.p * x.q; }, 0), ns: names.slice(0, 30) }); lsSet("pp-marth", H.slice(-60)); localStorage.removeItem("pp-mart"); mtWake(0); closeSheet(); renderApp();
    toast(M.b && t <= M.b ? "🧾 " + won(t) + " 적었어요. 예산 안에서 끝냈어요! " + won(M.b - t) + " 남았어요" : "🧾 " + won(t) + " 장보기로 적었어요");
  };
  RXK.mtquit = function () { ppAsk("장바구니를 비우고 그만둘까요?", "그만두기", function () { localStorage.removeItem("pp-mart"); mtWake(0); closeSheet(); renderApp(); }); };
  document.addEventListener("visibilitychange", function () { if (document.visibilityState === "visible" && mtCur() && document.querySelector("#sheet .px-mtot")) mtWake(1); });
  // ⑨ 홈: 장보기 중이면 이어 하기, 빠른 기록 근처에 마트 모드 단추
  rxAddSec("martnow", "🛒 마트 모드", "budget", true);
  RXH.martnow = function (s) { var M = mtCur(); if (!M || !s || !s.isCurrent) return ""; if (M.d !== TODAY) return ""; return '<div class="card px-x"><div class="title">🛒 장보기 중 <small>' + (M.it || []).length + '개</small></div><div class="px-xbig">' + won(mtSum(M)) + '</div><div class="px-xbtns">' + rxBtn("mart", null, "이어서 담기", "pri") + rxBtn("mtdone", null, "계산 끝") + "</div></div>"; };
  RXS.push(function () { return '<button class="rowbtn" data-px="mart">🛒 마트 모드 (장바구니 계산기)</button>'; });
  SG[0][2].push("px:mart"); SS_AL["마트"] = ["마트"]; SS_AL["장보기"] = ["마트"]; SS_AL["장바구니"] = ["마트"]; SS_AL["계산기"] = ["계산기"];
  // ⑩ 빠른 기록 화면에 마트 모드 칩
  new MutationObserver(function () { var q = document.getElementById("pxItem"); if (!q) return; var box = q.closest(".card") || q.parentNode; if (!box || box.querySelector(".px-mtchip")) return; var b = document.createElement("button"); b.className = "px-link px-mtchip"; b.setAttribute("data-px", "mart"); b.textContent = mtCur() ? "🛒 장보기 이어서" : "🛒 마트에서 담으며 계산하기"; b.style.cssText = "display:block;margin-top:10px"; box.appendChild(b); }).observe(document.getElementById("app") || document.body, { childList: true, subtree: true });
  // ⑪⑫ 분석 탭: 장보기 평균과 목록 밖 비율
  RXA.push(function () { var m = TODAY.slice(0, 7), H = mtHist(), Hm = H.filter(function (h) { return h.d.slice(0, 7) === m; }); if (H.length < 2) return ""; var avg = Math.round(H.slice(-8).reduce(function (a, h) { return a + h.t; }, 0) / Math.min(8, H.length)), tot = H.slice(-8).reduce(function (a, h) { return a + h.t; }, 0), out = H.slice(-8).reduce(function (a, h) { return a + (h.out || 0); }, 0), inb = H.slice(-8).filter(function (h) { return h.b && h.t <= h.b; }).length, wb = H.slice(-8).filter(function (h) { return h.b; }).length;
    return '<div class="card px-x"><div class="title">🛒 마트 모드 장보기 <small>최근 ' + Math.min(8, H.length) + '번</small></div><div class="px-xbig">한 번에 ' + won(avg) + '</div><div class="px-xsub">' + (Hm.length ? "이번 달 " + Hm.length + "번 장을 봤어요. " : "") + (tot ? "목록 밖에서 담은 게 " + Math.round(out / tot * 100) + "%예요. " : "") + (wb ? "예산을 정한 " + wb + "번 중 " + inb + "번을 지켰어요" : "") + "</div>" + rxBtn("mart", null, "마트 모드", "px-mini") + "</div>"; });
  rxLoop("v467", "루프 23 마트 모드", [["🛒", "담을 때마다 적는 장바구니 계산기", "home"], ["💰", "오늘 장보기 예산과 남은 돈", "home"], ["🚦", "80%면 주황, 넘으면 빨강", "home"], ["📝", "살 것 목록 미리 적고 담으면 줄 긋기", "home"], ["🙊", "목록 밖에서 담은 것 표시와 합계", "home"], ["➕", "같은 걸 또 담으면 개수만 늘리기", "home"], ["👋", "내려놓으면 아낀 돈 알려 줘요", "home"], ["📈", "지난번보다 비싸졌는지, 싸졌는지", "home"], ["⭐", "자주 담는 것 칩", "home"], ["🧾", "계산 끝나면 장부에 장보기 한 줄", "home"], ["🔆", "장보는 동안 화면 꺼짐 방지 (지원 폰)", "home"], ["⏸️", "잠깐 닫아도 장바구니 그대로", "home"], ["🏠", "장보기 중이면 홈에서 이어 하기", "home"], ["⚡", "빠른 기록에서 바로 마트 모드", "home"], ["📊", "분석 탭 장보기 평균과 예산 지킨 횟수", "analysis"]]);
  // ═══ 루프 24 (v468): 🧾 고지서 장부 (관리비, 전기, 가스, 수도)
  var BLK = [["mg", "🏢", "관리비"], ["el", "💡", "전기"], ["gs", "🔥", "가스"], ["wt", "🚿", "수도"], ["net", "📶", "인터넷, TV"]];
  function blLoad() { return ls("pp-bill", {}) || {}; }
  function blYm(off) { var y = +TODAY.slice(0, 4), m = +TODAY.slice(5, 7) + (off || 0); while (m < 1) { m += 12; y--; } while (m > 12) { m -= 12; y++; } return y + "-" + pad2(m); }
  function blShift(ym, off) { var y = +ym.slice(0, 4), m = +ym.slice(5, 7) + off; while (m < 1) { m += 12; y--; } while (m > 12) { m -= 12; y++; } return y + "-" + pad2(m); }
  function blTot(o) { return BLK.reduce(function (a, k) { return a + ((o || {})[k[0]] || 0); }, 0); }
  function blAvg(B, k, ym) { var v = []; for (var i = 1; i <= 6; i++) { var x = (B[blShift(ym, -i)] || {})[k]; if (x) v.push(x); } return v.length >= 2 ? v.reduce(function (a, b) { return a + b; }, 0) / v.length : 0; }
  function blDiff(a, b) { if (!a || !b) return ""; var d = a - b; return d === 0 ? '<i class="px-bd">그대로</i>' : '<i class="px-bd ' + (d > 0 ? "up" : "dn") + '">' + (d > 0 ? "▲" : "▼") + num(Math.abs(d)) + "</i>"; }
  function blTip(ym) { var m = +ym.slice(5, 7); return m === 12 || m <= 2 ? "🔥 겨울엔 가스비가 1년 중 가장 많이 나와요. 보일러는 외출 모드로, 실내는 20도 안팎이면 충분해요" : m >= 7 && m <= 8 ? "💡 여름엔 전기 누진 구간을 조심해요. 에어컨은 26도 이상, 처음에 세게 틀고 줄이는 게 덜 나와요" : m >= 3 && m <= 5 ? "🌸 봄엔 난방을 끄면서 가스비가 확 줄어요. 줄어든 만큼 비상금으로 옮겨 봐요" : "🍂 고지서는 한 달 늦게 와요. 이번 달 고지서는 지난달에 쓴 만큼이에요"; }
  try { var blc = document.createElement("style"); blc.textContent = ".px-bd{font-style:normal;font-size:12px;font-weight:700;color:var(--text2);margin-left:6px}.px-bd.up{color:#e11d48}.px-bd.dn{color:#16a34a}.px-bch{display:flex;align-items:flex-end;gap:4px;height:84px;margin:12px 0 4px}.px-bch>div{flex:1;min-width:0;display:flex;flex-direction:column;align-items:center;justify-content:flex-end;height:100%}.px-bch>div>i{display:block;width:100%;max-width:22px;border-radius:6px 6px 2px 2px;background:var(--accent);opacity:.35;min-height:2px}.px-bch>div.on>i{opacity:1}.px-bch>div>small{font-size:10px;color:var(--text2);margin-top:4px}.px-bgr{display:grid;grid-template-columns:auto 1fr;gap:8px 10px;align-items:center}.px-bgr>label{font-size:15px;font-weight:600;white-space:nowrap}"; document.head.appendChild(blc); } catch (e) {}
  // ①③④⑤⑥⑧⑫ 장부 시트
  RXK.bill = function (ym) {
    ym = ym || blYm(0); var B = blLoad(), cur = B[ym] || {}, prev = B[blShift(ym, -1)] || {}, ly = B[blShift(ym, -12)] || {}, t = blTot(cur), pt = blTot(prev), lt = blTot(ly);
    var yr = ym.slice(0, 4), yms = Object.keys(B).filter(function (k) { return k.slice(0, 4) === yr && blTot(B[k]); }), ysum = yms.reduce(function (a, k) { return a + blTot(B[k]); }, 0), top = yms.sort(function (a, b) { return blTot(B[b]) - blTot(B[a]); })[0];
    var bars = []; for (var i = 11; i >= 0; i--) bars.push(blShift(ym, -i)); var mx = Math.max.apply(null, bars.map(function (k) { return blTot(B[k]); }).concat([1]));
    sheet('<div class="title" style="font-size:20px">🧾 고지서 장부</div><p class="px-sub">관리비, 전기, 가스, 수도를 달마다 적어 두면 갑자기 오른 걸 바로 알아요</p>' +
      '<div class="px-xbtns" style="margin-top:0">' + rxBtn("bill", blShift(ym, -1), "‹ " + (+blShift(ym, -1).slice(5)) + "월") + '<button class="pri" data-px="billin" data-v="' + ym + '">✍️ ' + (+ym.slice(5)) + "월 적기</button>" + (ym < blYm(0) ? rxBtn("bill", blShift(ym, 1), (+blShift(ym, 1).slice(5)) + "월 ›") : "") + "</div>" +
      '<div class="px-wsum" style="margin-top:12px"><div><small>' + (+ym.slice(5)) + "월 고지서</small><b>" + won(t) + "</b></div><div><small>지난달보다</small><b>" + (t && pt ? (t >= pt ? "+" : "-") + num(Math.abs(t - pt)) + "원" : '<small style="font-size:13px;color:var(--text3)">' + (t ? "지난달 기록 없음" : "적으면 보여요") + "</small>") + "</b></div></div>" +
      (t ? BLK.map(function (k) { var v = cur[k[0]] || 0; if (!v) return ""; var av = blAvg(B, k[0], ym), bs = ly[k[0]] || av, hot = bs && v > bs * 1.3; return '<div class="px-wl"><span>' + k[1] + "</span><div><b>" + k[2] + blDiff(v, prev[k[0]]) + "</b><small>" + (hot ? "⚠️ " + (ly[k[0]] ? "작년 " + (+ym.slice(5)) + "월" : "최근 평균") + " " + won(Math.round(bs)) + "보다 " + Math.round((v / bs - 1) * 100) + "% 많아요" : ly[k[0]] ? "작년 " + (+ym.slice(5)) + "월엔 " + won(ly[k[0]]) : av ? "최근 평균 " + won(Math.round(av)) : "첫 기록이에요") + '</small></div><em style="color:var(--text)">' + won(v) + "</em></div>"; }).join("") : '<div class="px-xsub" style="margin:10px 0">' + (+ym.slice(5)) + "월 고지서를 아직 안 적었어요</div>") +
      '<div class="px-fl" style="margin-top:16px">최근 12달</div><div class="px-bch">' + bars.map(function (k) { var v = blTot(B[k]); return '<div class="' + (k === ym ? "on" : "") + '"><i style="height:' + Math.round(v / mx * 64) + 'px"></i><small>' + +k.slice(5) + "</small></div>"; }).join("") + "</div>" +
      (ysum ? '<div class="px-xsub">' + yr + "년 합계 " + won(ysum) + ", 한 달 평균 약 " + won(Math.round(ysum / yms.length / 1000) * 1000) + (top ? ". 가장 많이 나온 달은 " + +top.slice(5) + "월 (" + won(blTot(B[top])) + ")" : "") + "</div>" : "") +
      (lt && t ? '<div class="px-xsub">작년 ' + +ym.slice(5) + "월보다 " + won(Math.abs(t - lt)) + (t > lt ? " 더 나왔어요" : " 덜 나왔어요") + "</div>" : "") +
      '<div class="px-xsub" style="margin-top:10px;color:var(--text)">' + blTip(ym) + "</div>" +
      (Object.keys(B).length ? '<button class="px-link" data-px="billcopy" style="margin-top:10px">📋 고지서 기록 복사</button>' : "") + closeBtn());
  };
  // ② 적기: 지난달 값을 회색으로 보여 주고 바뀐 것만
  RXK.billin = function (ym) {
    ym = ym || blYm(0); var B = blLoad(), cur = B[ym] || {}, prev = B[blShift(ym, -1)] || {};
    sheet('<div class="title" style="font-size:20px">✍️ ' + +ym.slice(0, 4) + "년 " + +ym.slice(5) + '월 고지서</div><p class="px-sub">안 쓰는 건 비워 두세요. 지난달 금액이 흐리게 보여요</p><div class="px-bgr">' +
      BLK.map(function (k) { return "<label>" + k[1] + " " + k[2] + '</label><input class="px-in" id="bl_' + k[0] + '" inputmode="numeric" value="' + (cur[k[0]] ? num(cur[k[0]]) : "") + '" placeholder="' + (prev[k[0]] ? "지난달 " + num(prev[k[0]]) : "0") + '" style="margin:0">'; }).join("") + "</div>" +
      (Object.keys(prev).length && !Object.keys(cur).length ? '<button class="px-link" data-px="billsame" style="margin-top:10px">↺ 지난달과 같게 채우기</button>' : "") +
      '<div class="px-xsub" style="margin-top:10px">장부의 고정비와는 따로 모아요. 고정비로 이미 적었다면 그대로 두세요</div><button class="px-primary" data-px="billsave" data-v="' + ym + '" style="margin-top:14px">저장</button>' + rxBtn("bill", ym, "돌아가기", "px-ghost"));
    BLK.forEach(function (k) { var e = document.getElementById("bl_" + k[0]); e.addEventListener("input", function () { var n = parseWon(e.value); e.value = n ? num(n) : ""; }); });
  };
  RXK.billsame = function () { var prev = blLoad()[blYm(-1)] || {}; BLK.forEach(function (k) { var e = document.getElementById("bl_" + k[0]); if (e && prev[k[0]]) e.value = num(prev[k[0]]); }); };
  RXK.billsave = function (ym) {
    var B = blLoad(), o = {}; BLK.forEach(function (k) { var v = parseWon((document.getElementById("bl_" + k[0]) || {}).value); if (v > 0) o[k[0]] = Math.min(v, 99999999); });
    if (Object.keys(o).length) B[ym] = o; else delete B[ym]; lsSet("pp-bill", B); renderApp(); RXK.bill(ym);
    var hot = BLK.filter(function (k) { var bs = (B[blShift(ym, -12)] || {})[k[0]] || blAvg(B, k[0], ym); return o[k[0]] && bs && o[k[0]] > bs * 1.3; }); toast(hot.length ? "⚠️ " + hot.map(function (k) { return k[2]; }).join(", ") + iGa(hot[hot.length - 1][2]) + " 평소보다 많이 나왔어요" : "🧾 적어 뒀어요");
  };
  RXK.billcopy = function () { var B = blLoad(), t = Object.keys(B).sort().reverse().map(function (k) { return k + " " + BLK.filter(function (x) { return B[k][x[0]]; }).map(function (x) { return x[2] + " " + num(B[k][x[0]]); }).join(", ") + " (합계 " + num(blTot(B[k])) + ")"; }).join("\n"); try { navigator.clipboard.writeText("🧾 고지서 장부\n" + t).then(function () { toast("📋 복사했어요"); }); } catch (e) {} };
  RXS.push(function () { return '<button class="rowbtn" data-px="bill">🧾 고지서 장부 (관리비, 전기, 가스)</button>'; });
  SG[1][2].push("px:bill"); SS_AL["관리비"] = ["고지서"]; SS_AL["전기"] = ["고지서"]; SS_AL["가스"] = ["고지서"]; SS_AL["수도"] = ["고지서"]; SS_AL["공과금"] = ["고지서"]; SS_AL["난방"] = ["고지서"]; SS_AL["인터넷"] = ["고지서"];
  // ⑨ 홈: 고지서를 적어 본 사람에게만, 매달 20일 넘어 이번 달 칸이 비어 있으면
  rxAddSec("billup", "🧾 고지서 적기", "budget", true);
  RXH.billup = function (s) { if (!s || !s.isCurrent) return ""; var B = blLoad(); if (!Object.keys(B).length || B[blYm(0)] || +TODAY.slice(8) < 20) return ""; var p = B[blYm(-1)]; return '<div class="card px-x"><div class="title">🧾 ' + +TODAY.slice(5, 7) + '월 고지서 왔어요?</div><div class="px-xsub">' + (p ? "지난달은 " + won(blTot(p)) + "이었어요. " : "") + "적어 두면 오른 걸 바로 알려 줘요</div><div class=\"px-xbtns\">" + rxBtn("billin", blYm(0), "적기", "pri") + "</div></div>"; };
  NUDGE.push("billup");
  // ⑩ 분석 탭: 이번 달 고지서와 변화
  RXA.push(function () { var B = blLoad(), ym = B[blYm(0)] ? blYm(0) : B[blYm(-1)] ? blYm(-1) : ""; if (!ym) return ""; var c = B[ym], p = B[blShift(ym, -1)] || {}, t = blTot(c), pt = blTot(p), big = BLK.filter(function (k) { return c[k[0]] && p[k[0]]; }).sort(function (a, b) { return (c[b[0]] - p[b[0]]) - (c[a[0]] - p[a[0]]); })[0];
    return '<div class="card px-x"><div class="title">🧾 ' + +ym.slice(5) + '월 고지서</div><div class="px-xbig">' + won(t) + blDiff(t, pt) + '</div><div class="px-xsub">' + (big && c[big[0]] !== p[big[0]] ? big[2] + "가 " + won(Math.abs(c[big[0]] - p[big[0]])) + (c[big[0]] > p[big[0]] ? " 늘어서 가장 많이 변했어요. " : " 줄어서 가장 많이 변했어요. ") : "") + blTip(ym).slice(2).split(".")[0] + "</div>" + rxBtn("bill", null, "장부 열기", "px-mini") + "</div>"; });
  // ⑪ 빠른 기록에 관리비, 전기요금 등을 적으면 고지서 장부 제안
  var _qa24 = quickAdd; quickAdd = function (f) { var it = ((document.getElementById("pxItem") || {}).value || ""), r = _qa24(f); if (/관리비|전기\s?요금|가스\s?요금|도시가스|수도\s?요금/.test(it)) setTimeout(function () { toastAction("🧾 고지서 장부에도 적어 둘까요? 달마다 비교해 줘요", "적기", function () { RXK.billin(); }, 7000); }, 5600); return r; };
  rxLoop("v468", "루프 24 고지서 장부", [["🧾", "관리비, 전기, 가스, 수도, 인터넷 고지서 장부", "set"], ["✍️", "달마다 적기, 지난달 금액이 흐리게", "set"], ["↺", "지난달과 같게 한 번에 채우기", "set"], ["▲", "항목마다 지난달보다 오르고 내린 금액", "set"], ["⚠️", "최근 작년 같은 달이나 평균보다 30% 넘게 나오면 알려요", "set"], ["📅", "작년 같은 달과 비교", "set"], ["📊", "최근 12달 막대", "set"], ["🧮", "올해 합계와 한 달 평균", "set"], ["🔥", "가장 많이 나온 달", "set"], ["🌡️", "계절마다 아끼는 팁 (겨울 가스, 여름 전기)", "set"], ["‹", "지난 달로 넘겨 보기", "set"], ["🏠", "20일이 지나도 안 적었으면 홈 알림", "home"], ["📈", "분석 탭 이번 달 고지서와 가장 변한 것", "analysis"], ["⚡", "빠른 기록에 관리비를 적으면 고지서 장부 제안", "home"], ["📋", "고지서 기록 복사", "set"]]);
  // ═══ 루프 25 (v469): 정리와 마무리 3
  // ① 분석 바로가기에 새 카드들
  JUMPS.push(["🧾 고지서", "월 고지서"], ["🎟️ 만료 지갑", "만료 지갑 성적"], ["📦 중고", "중고로 번 돈"], ["🛒 장보기", "마트 모드 장보기"]);
  // ② 올해 돌아보기에 만료 지갑, 중고, 고지서
  var _yr25 = RXK.yr; RXK.yr = function () { _yr25(); var sh = document.getElementById("sheet"), y = String(yrYear()); if (!sh || !sh.querySelector(".px-ytitle")) return; var add = "";
    var W = wlLoad().filter(function (w) { return (w.sd || "").slice(0, 4) === y && (w.st === "used" || w.st === "cancel"); }); if (W.length) add += '<div class="px-yrow"><span>🎟️</span><div>기프티콘, 무료 체험 ' + W.length + "개를 사라지기 전에 챙겼어요 (" + won(W.reduce(function (a, w) { return a + (w.st === "cancel" ? (w.a || 0) * 12 : w.a || 0); }, 0)) + ")</div></div>";
    var S = slYear(y); if (S.length) add += '<div class="px-yrow"><span>📦</span><div>물건 ' + S.length + "개를 비우고 중고로 " + won(S.reduce(function (a, x) { return a + (x.sp || 0); }, 0)) + " 벌었어요</div></div>";
    var B = blLoad(), bk = Object.keys(B).filter(function (k) { return k.slice(0, 4) === y; }); if (bk.length >= 3) add += '<div class="px-yrow"><span>🧾</span><div>고지서 ' + bk.length + "달치, " + won(bk.reduce(function (a, k) { return a + blTot(B[k]); }, 0)) + ". 한 달 평균 " + won(Math.round(bk.reduce(function (a, k) { return a + blTot(B[k]); }, 0) / bk.length)) + "</div></div>";
    var b = sh.querySelector(".px-xbtns"); if (add && b) b.insertAdjacentHTML("beforebegin", add); };
  // ③ 데이터 안전 점검에 새 장부들
  var _ds25 = RXK.dsafe; RXK.dsafe = function () { _ds25(); var b = document.querySelector("#sheet .px-fl"), n = wlLoad().length + slLoad().length + Object.keys(blLoad()).length + mtHist().length; if (n && b) b.insertAdjacentHTML("beforebegin", '<div class="px-yrow"><span>🗂️</span><div>만료 지갑, 중고 장부, 고지서, 마트 기록도 백업 메모에 같이 들어가요</div></div>'); };
  // ④ 마트 모드: 날짜가 지난 장바구니는 그 날짜로 기록, 안내 한 줄
  RXK.mtdone = (function (orig) { return function () { var M = mtCur(); if (M && M.d && M.d < TODAY) { var t = mtSum(M); if (!t) { toast("아직 담은 게 없어요"); return; } var names = M.it.map(function (x) { return x.n; }); try { bookAdd(M.d, "장보기", "마트 " + names.slice(0, 3).join(", ") + (names.length > 3 ? " 외 " + (names.length - 3) + "개" : ""), t, LS.get("pp-defcard") || "", ""); } catch (e) { toast("장부에 적지 못했어요. 직접 적어 주세요"); return; } var H = mtHist(); H.push({ d: M.d, t: t, b: M.b, out: M.it.filter(function (x) { return x.x; }).reduce(function (a, x) { return a + x.p * x.q; }, 0), ns: names.slice(0, 30) }); lsSet("pp-marth", H.slice(-60)); localStorage.removeItem("pp-mart"); mtWake(0); closeSheet(); renderApp(); toast("🧾 " + keyParts(M.d).m + "월 " + keyParts(M.d).d + "일 장보기로 " + won(t) + " 적었어요"); return; } orig(); }; })(RXK.mtdone);
  new MutationObserver(function () { var tt = document.querySelector("#sheet .px-mtot"), M = mtCur(); if (!tt || !M || !M.d || M.d >= TODAY || document.getElementById("pxMtOld")) return; tt.insertAdjacentHTML("beforebegin", '<div id="pxMtOld" class="px-xsub" style="margin:-4px 0 8px">📅 ' + keyParts(M.d).m + "월 " + keyParts(M.d).d + "일에 담던 장바구니예요. 계산 끝을 누르면 그날로 적어요</div>"); }).observe(document.getElementById("sheet") || document.body, { childList: true, subtree: true });
  // ⑤ 마트 모드: 담은 것 입력에 예전 이름 자동완성
  new MutationObserver(function () { var N = document.getElementById("mtN"); if (!N || N.getAttribute("list")) return; var dl = document.createElement("datalist"); dl.id = "pxMtDl"; dl.innerHTML = Object.keys(ls("pp-mprice", {}) || {}).slice(0, 80).map(function (n) { return '<option value="' + esc(n) + '">'; }).join(""); N.parentNode.appendChild(dl); N.setAttribute("list", "pxMtDl"); }).observe(document.getElementById("sheet") || document.body, { childList: true, subtree: true });
  // ⑥ 만료 지갑: 최근 사흘 안에 지난 것은 홈 카드에서 한 번 더 묻기
  var _wu25 = RXH.walup; RXH.walup = function (s) { var h = _wu25(s); if (!s || !s.isCurrent) return h; var X = wlLive().filter(function (w) { var n = wlDd(w.d); return n < 0 && n >= -3 && w.k !== "trial"; }); if (!X.length) return h; var row = X.slice(0, 2).map(function (w) { return '<div class="px-wl has"><span>' + wlK(w.k).slice(0, 2) + "</span><div><b>" + esc(w.n) + "</b><small>날짜가 지났어요. 혹시 썼나요?</small></div></div>" + '<div class="px-wlb">' + rxBtn("walst2", w.id + ":used", "✅ 썼어요", "ok") + rxBtn("walst2", w.id + ":lost", "놓쳤어요") + "</div>"; }).join(""); return h ? h.replace('<div class="px-xbtns">', row + '<div class="px-xbtns">') : '<div class="card px-x"><div class="title">🎟️ 만료 지갑</div>' + row + "</div>"; };
  RXK.walst2 = function (v) { RXK.walst(v); closeSheet(); };
  // ⑦ 무료 체험은 결제 당일 아침에도 한 번 더 (홈 카드 글자를 빨갛게 "오늘 결제")
  var _wd25 = wlDdTxt; wlDdTxt = function (w) { return w.k === "trial" && wlDd(w.d) === 0 ? "오늘 결제" : _wd25(w); };
  // ⑧ 중고로 판 날은 인사말 아래 한 줄
  var _grf25 = grHTML; grHTML = function () { var h = _grf25(), S = slLoad().filter(function (x) { return x.st === "sold" && x.sd === TODAY; }); if (!S.length) return h; return h.replace(/<\/div>$/, '<br><span class="dd">📦 오늘 중고로 ' + won(S.reduce(function (a, x) { return a + x.sp; }, 0)) + " 벌었어요!</span></div>"); };
  // ⑩ 설정 검색 비슷한 말 보강
  SS_AL["선물함"] = ["만료"]; SS_AL["넷플"] = ["만료", "고정비"]; SS_AL["해지"] = ["만료", "고정비"]; SS_AL["월세"] = ["고지서", "고정비"]; SS_AL["물가"] = ["마트"];
  rxLoop("v469", "루프 25 정리와 마무리 3", [["✨", "새 기능 안내에 이번 5루프 묶음과 배너", "set"], ["🧭", "분석 바로가기에 고지서, 만료 지갑, 중고, 장보기", "analysis"], ["🎞️", "올해 돌아보기에 챙긴 기프티콘과 끊은 체험", "home"], ["📦", "올해 돌아보기에 중고로 번 돈", "home"], ["🧾", "올해 돌아보기에 고지서 1년", "home"], ["🔐", "안전 점검에 새 장부들도 백업된다는 안내", "set"], ["📅", "어제 담던 장바구니는 그날로 기록", "home"], ["⌨️", "마트 모드 예전에 담은 이름 자동완성", "home"], ["🎟️", "날짜 지난 기프티콘은 홈에서 썼는지 한 번 더", "home"], ["⏰", "무료 체험 결제 당일엔 오늘 결제 표시", "home"], ["📦", "중고로 판 날은 인사말에 번 돈", "home"], ["🔍", "설정 검색에 해지, 월세, 선물함 같은 말", "set"]]);
  // ═══ 루프 26 (v470): 점검 1
  SEC.ledger = SEC.ledger || "🛟 워터탱크 저축 기록";
  // 분석, 챌린지 바로가기 줄: 오른쪽이 더 있으면 흐리게
  try { var jf = document.createElement("style"); jf.textContent = ".px-jump.more{-webkit-mask-image:linear-gradient(90deg,#000 calc(100% - 44px),transparent);mask-image:linear-gradient(90deg,#000 calc(100% - 44px),transparent)}"; document.head.appendChild(jf); } catch (e) {}
  function jFade(b) { if (b) b.classList.toggle("more", b.scrollLeft + b.clientWidth < b.scrollWidth - 4); }
  document.addEventListener("scroll", function (ev) { if (ev.target && ev.target.classList && ev.target.classList.contains("px-jump")) jFade(ev.target); }, true);
  new MutationObserver(function () { var b = document.getElementById("pxJump"); if (b && !b._jf) { b._jf = 1; jFade(b); } }).observe(document.getElementById("app") || document.body, { childList: true, subtree: true });
  // 경조사 장부에서 '얼마가 좋을까' 가이드로
  var _gf26 = RXK.gift; RXK.gift = function (v) { _gf26(v); var c = document.querySelector('#sheet [data-px="gstd"]'); if (c && !document.querySelector('#sheet [data-px="gguide"]')) c.insertAdjacentHTML("afterend", rxBtn("gguide", null, "💐 얼마가 좋을까")); };
  rxLoop("v470", "점검 1 버그와 터치", [["🐞", "설정 묶음 안 단추를 누르면 무지출 목표가 깨지던 버그", "set"], ["🧩", "홈 화면 편집에 이름 없이 뜨던 카드 이름", "set"], ["💐", "축의금 가이드가 다시 가이드로 열려요", "set"], ["🔗", "경조사 장부에서 얼마가 좋을까 바로 보기", "set"], ["👆", "원 글자 누르기 쉽게", "home"], ["👆", "결제 수단 삭제, 텍스트 가져오기 누르기 쉽게", "set"], ["👆", "분석 발견 숨기기 누르기 쉽게", "analysis"], ["⌨️", "마트 모드에서 담아도 키보드가 안 닫혀요", "home"], ["📜", "마트 모드 개수 바꿔도 화면이 위로 안 튀어요", "home"], ["➡️", "바로가기 줄 오른쪽에 더 있으면 흐리게", "analysis"]]);
  // ═══ 루프 27 (v471): 점검 2
  // 시트가 열려 있으면 떠다니는 악마는 흐리게, 눌러도 뒤 칸이 눌리게 (입력 방해 금지)
  try { var wdx = document.createElement("style"); wdx.textContent = "body.sheet-open .wander{opacity:.22;pointer-events:none;transition:opacity .2s}"; document.head.appendChild(wdx); } catch (e) {}
  // 고지서 막대는 두 달 이상 적었을 때만
  var _bl27 = RXK.bill; RXK.bill = function (ym) { _bl27(ym); var n = Object.keys(blLoad()).length, c = document.querySelector("#sheet .px-bch"); if (c && n < 2) { var lab = c.previousElementSibling; c.remove(); if (lab && /최근 12달/.test(lab.textContent)) lab.remove(); } };
  // 경조사 장부 가이드 단추 이름 짧게
  var _gf27 = RXK.gift; RXK.gift = function (v) { _gf27(v); var b = document.querySelector('#sheet [data-px="gguide"]'); if (b) b.textContent = "💐 가이드"; };
  rxLoop("v471", "점검 2 엉뚱한 반응", [["💱", "설정 환율 줄을 누르면 엉뚱한 해지 안내가 뜨던 버그", "set"], ["✈️", "여행 모드 이름 칸에 엉뚱한 글자가 보이던 버그", "set"], ["😈", "시트를 열면 떠다니는 악마가 흐려지고 입력을 안 가려요", "home"], ["🧾", "고지서를 두 달 이상 적어야 막대가 보여요", "set"], ["💐", "경조사 장부 가이드 단추 이름 짧게", "set"]]);
  // ═══ 루프 28 (v472): 점검 3
  // 탭을 옮기면 "왜 썼어요?" 쪽지는 접어요 (내역 검색창을 가리지 않게)
  try { var _go28 = window.go; if (typeof _go28 === "function") window.go = function (t) { try { if (t !== st.tab) { clearTimeout(whyAsk.t); whyHide(); } } catch (e) {} return _go28.apply(this, arguments); }; } catch (e) {}
  // 기록 고치기 시트의 환급, 통계 제외 줄을 눌러지는 줄처럼
  try { var tx28 = document.createElement("style"); tx28.textContent = ".list.txl{display:flex;flex-direction:column;gap:8px}.list.txl>.rowbtn{position:relative;background:var(--fill);border-radius:14px;padding:14px 40px 14px 16px;font-size:15px;border:0}.list.txl>.rowbtn::after{content:'›';position:absolute;right:16px;top:50%;transform:translateY(-52%);font-size:22px;font-weight:400;color:var(--text3)}"; document.head.appendChild(tx28); } catch (e) {}
  // 분석 "고정비 다시 보기"는 설정의 고정비 칸으로 바로
  document.addEventListener("click", function (ev) { if (!(ev.target.closest && ev.target.closest('[data-px="fxgo"]'))) return; setTimeout(function () { var sh = document.getElementById("sheet"); if (!sh) return; var lb = [].filter.call(sh.querySelectorAll(".field>label"), function (l) { return /고정비, 예산에서 먼저/.test(l.textContent); })[0]; if (!lb) return; var f = lb.parentNode, d = f.closest("details"); if (d) d.open = true; var r = f.getBoundingClientRect(), sr = sh.getBoundingClientRect(); sh.scrollTo({ top: sh.scrollTop + r.top - sr.top - 90, behavior: "smooth" }); f.classList.remove("px-hit"); void f.offsetWidth; f.classList.add("px-hit"); }, 420); });
  rxLoop("v472", "점검 3 숨은 고장", [["✈️", "여행 모드가 켜도 안 보이던 고장 수리 (휴지통과 이름이 겹쳤어요)", "home"], ["🤔", "탭을 옮기면 왜 썼어요? 쪽지가 알아서 접혀요", "home"], ["🛵", "배달, 마트가 먹고 마시기 묶음에 들어갔어요", "history"], ["🧾", "기록 고치기의 환급, 통계 제외 줄이 눌러지는 모양으로", "history"], ["🔎", "검색 결과에 한 달치만 있으면 막대 그래프는 숨겨요", "history"], ["📌", "분석의 고정비 다시 보기가 설정 고정비 칸으로 바로 가요", "analysis"]]);
  // ═══ 루프 29 (v473): 점검 4
  // 코인이 없을 때 단추 글씨가 안 보이던 것 (흐린 노랑 위 흐린 글씨)
  try { var cb29 = document.createElement("style"); cb29.textContent = ".coinbtn:disabled{opacity:1;background:rgba(120,100,40,.08);color:var(--text3);box-shadow:none;font-weight:600}html[data-theme=dark] .coinbtn:disabled{background:rgba(255,255,255,.07)}@media (prefers-color-scheme:dark){html:not([data-theme=light]) .coinbtn:disabled{background:rgba(255,255,255,.07)}}"; document.head.appendChild(cb29); } catch (e) {}
  rxLoop("v473", "점검 4 말과 빈칸", [["🗣️", "식사이 생활비의 22% 같은 어색한 조사를 바로잡았어요", "analysis"], ["🚕", "택시, 버스, 기차, 주유, 주차 기록은 알맞은 그림으로", "history"], ["📐", "홈 이번 달 지출 설명이 한 단어씩 떨어지지 않게", "home"], ["📊", "기록 없는 달엔 빈 요일, 일별 그래프를 숨겨요", "analysis"], ["🪙", "코인이 없을 때 단추 글씨가 잘 보이게", "challenge"], ["🛟", "워터탱크 설명을 짧게", "home"], ["🎆", "새해 첫날 화면도 미리 점검했어요", "home"]]);
  // ═══ 루프 30 (v474): 점검 5
  // 알림 말풍선이 화면 절반 폭에 갇혀 5줄로 쪼개지던 것 (left:50% 때문에 남은 폭만 썼어요)
  // 위시 예시 칩은 배경과 같은 색이라 첫 칩만 떠 보였어요, 빈 화면 문장은 줄 균형 맞추기
  try { var t30 = document.createElement("style"); t30.textContent = "#toast{width:max-content;max-width:min(360px,calc(100vw - 32px));box-sizing:border-box}" +
    "#app [data-px=wex]{background:var(--card);box-shadow:0 1px 3px rgba(0,0,0,.06)}" +
    ".empty,.hint,.px-sub,.px-hint,.px-xsub{text-wrap:pretty}.empty{text-wrap:balance}"; document.head.appendChild(t30); } catch (e) {}
  // 빠른 기록 후에도 금액과 내용이 칸에 남던 것 (임시 저장이 방금 적은 값을 되살렸어요, 두 번 적힐 위험)
  var _qa30 = quickAdd; quickAdd = function (f) { var n0 = NOTE_RAW, r = _qa30(f); if (NOTE_RAW !== n0) { QDRAFT = { a: "", i: "" }; } return r; };
  rxLoop("v474", "점검 5 말풍선과 빠른 기록", [["💬", "알림 말풍선이 화면 절반 폭에 갇혀 5줄로 쪼개지던 것, 이제 넓게 2줄", "home"], ["✍️", "빠른 기록 뒤에도 금액과 내용이 칸에 남던 것 (두 번 적힐 뻔)", "home"], ["🧊", "위시 예시 칩이 배경에 묻히지 않게", "wish"], ["📝", "설명 문장 끝 단어가 혼자 떨어지지 않게 줄 균형", "home"]]);
  // ═══ 루프 31 (v475): 점검 6
  // 냉장고 이름표의 "129,000원, D-365"가 종이 밖으로 삐져나가던 것
  try { var fr31 = document.createElement("style"); fr31.textContent = ".fr-tag small{white-space:normal;word-break:keep-all;line-height:1.3}"; document.head.appendChild(fr31); } catch (e) {}
  // 설정 검색: 다크, 통신비, 비상금, 가계부 같은 말로도 찾게
  try { [["다크", ["테마"]], ["어둡", ["테마"]], ["라이트", ["테마"]], ["밝게", ["테마"]], ["야간", ["테마"]], ["통신비", ["고정비"]], ["월세", ["고정비"]], ["보험", ["고정비"]], ["넷플", ["고정비", "만료"]],
    ["비상금", ["저축 기능", "통장 쪼개기"]], ["워터탱크", ["저축 기능"]], ["가계부", ["내보내기", "백업"]], ["장부", ["내보내기", "백업"]], ["엑셀", ["csv"]], ["휴지통", ["지운", "데이터 점검"]],
    ["푸시", ["알림"]], ["폰트", ["글씨"]], ["글꼴", ["글씨"]], ["비밀", ["가리기", "안전"]], ["잠금", ["가리기", "안전"]], ["이자", ["적금 계산기"]], ["적금", ["적금 계산기"]], ["용돈", ["예산"]], ["생활비", ["예산"]],
    ["먹거리", ["먹거리"]], ["음식", ["먹거리"]], ["고향", ["경조사"]], ["빌려", ["빌려준"]], ["갚", ["빌려준"]], ["연회비", ["1년에 한 번"]], ["자동차세", ["1년에 한 번"]]].forEach(function (x) { SS_AL[x[0]] = (SS_AL[x[0]] || []).concat(x[1]); }); } catch (e) {}
  rxLoop("v475", "점검 6 위시와 설정 찾기", [["🧊", "냉장고 이름표의 가격, 날짜가 종이 밖으로 삐져나가지 않게", "wish"], ["🧾", "청구서와 넣기 화면의 아메리카노 몇 잔 숫자가 서로 다르던 것", "wish"], ["🍽️", "청구서도 내가 좋아하는 먹거리로 계산해요", "wish"], ["🐷", "1만원씩이면 13일이면 모여요 같은 어색한 문장 고침", "wish"], ["🔍", "설정 찾기에 다크, 통신비, 비상금, 가계부, 이자 같은 말 추가", "home"], ["🎯", "쿠폰을 찾으면 폰이 들어간 엉뚱한 설정까지 나오던 것", "home"]]);
  rxLoop("v476", "점검 7 줄바꿈", [["↩️", "문장 사이 줄바꿈이 화면 전환 효과에 묻혀 사라지던 것, 앱 전체에서 바로잡았어요", "home"], ["🧩", "미니 챌린지 1일 지킴오늘은 처럼 문장이 붙던 것", "challenge"], ["🧊", "빈 냉장고 안내 문장을 짧게", "wish"], ["📝", "새 기능 안내의 단추 이름 문장을 읽기 쉽게", "home"]]);
  rxLoop("v477", "점검 8 말 맞추기", [["🏙️", "티끌 타운에서 임대료와 이용료를 섞어 쓰던 것, 이용료로 통일", "challenge"], ["🏷️", "계획 소비, 결제 알림 기록에서 카테고리를 소비 성격이라 부르던 것 (분석의 소비 성격과 헷갈려요)", "home"], ["🆕", "새 기능 안내에 이번 점검 루프 묶음 머리글", "home"]]);
  // ═══ 루프 32 (v478): 점검 9
  // 내보내기 시트의 이번 달, 전체 고르기 단추가 손가락보다 얇던 것
  try { var s32 = document.createElement("style"); s32.textContent = ".seg2 button{min-height:38px}.card.deep>.title>small{padding-left:8px;white-space:nowrap}"; document.head.appendChild(s32); } catch (e) {}
  rxLoop("v478", "점검 9 작은 화면과 큰 글씨", [["🔠", "큰 글씨 모드, 작은 폰에서 고정비 설명이 한 단어씩 떨어지던 것", "analysis"], ["🔎", "설정 찾기 칸 안내 글이 잘리지 않게 짧게", "home"], ["📏", "더 깊이 보기 제목과 금액이 겹치지 않게", "analysis"], ["👆", "내보내기의 이번 달, 전체 고르기 단추를 누르기 쉽게", "home"]]);
  rxLoop("v479", "점검 10 마무리", [["🆕", "홈의 새 기능 알림이 이번 점검 내용으로 다시 떠요", "home"], ["🧪", "모든 탭 버튼, 모든 설정 시트 안 버튼까지 눌러 보는 전체 점검 통과 (오류 0건)", "home"], ["🌙", "다크 모드, 큰 글씨, 360px 작은 폰, 새해 첫날 날짜로도 점검", "home"]]);
  // ═══ 루프 33 (v480): 🏦 내 자산 장부 (순자산, 빚, 비상금 몇 달치)
  var NWK = [["bank", "💵", "통장, 현금", 1], ["sav", "🐷", "적금, 예금", 1], ["inv", "📈", "투자 (주식, 코인)", 1], ["dep", "🏠", "보증금", 1], ["pen", "🧓", "연금, 청약", 1], ["loan", "💳", "대출, 빚", -1]];
  function nwLoad() { return { acc: [], h: {} }; } /* v487: 자산 장부는 뺐어요 (저장된 pp-nw는 그대로 두고 안 써요) */
  function nwSave(o) { lsSet("pp-nw", o); }
  function nwK(k) { return NWK.filter(function (x) { return x[0] === k; })[0] || NWK[0]; }
  function nwSum(o, f) { return (o.acc || []).reduce(function (a, x) { var k = nwK(x.k); return a + (f ? f(x, k) : k[3] * (x.v || 0)); }, 0); }
  function nwAss(o) { return nwSum(o, function (x, k) { return k[3] > 0 ? x.v || 0 : 0; }); }
  function nwDebt(o) { return nwSum(o, function (x, k) { return k[3] < 0 ? x.v || 0 : 0; }); }
  function nwLiq(o) { return nwSum(o, function (x) { return x.k === "bank" || x.k === "sav" ? x.v || 0 : 0; }); }
  function nwYm(off) { var y = +TODAY.slice(0, 4), m = +TODAY.slice(5, 7) + (off || 0); while (m < 1) { m += 12; y--; } while (m > 12) { m -= 12; y++; } return y + "-" + pad2(m); }
  function nwSnap(o) { o.h = o.h || {}; o.h[TODAY.slice(0, 7)] = nwSum(o); o.at = TODAY; }
  function nwNeed() { var s = window.PP_LAST_S || {}; return s.budget || SET.budget || 0; }
  function nwSgn(n) { return (n >= 0 ? "+" : "-") + wonS(Math.abs(n)) + "원"; }
  try { var nwc = document.createElement("style"); nwc.textContent = ".px-nwbig{font-size:30px;font-weight:800;letter-spacing:-.5px;margin:4px 0 2px}.px-nwbig.neg{color:#e11d48}.px-nwmix{display:flex;height:12px;border-radius:6px;overflow:hidden;margin:10px 0 6px;background:var(--fill)}.px-nwmix i{display:block;height:100%}.px-nwlg{display:flex;flex-wrap:wrap;gap:4px 12px;font-size:12px;color:var(--text2)}.px-nwlg i{display:inline-block;width:8px;height:8px;border-radius:4px;margin-right:4px}.px-wl.nw{cursor:pointer}.px-wl.nw>em.neg{color:#e11d48}"; document.head.appendChild(nwc); } catch (e) {}
  var NWC = { bank: "#3b82f6", sav: "#22c55e", inv: "#a855f7", dep: "#f59e0b", pen: "#14b8a6" };
  // ① ② ③ ④ ⑤ 장부 시트: 순자산 큰 숫자, 자산 구성 막대, 지난달보다, 계좌 목록
  RXK.nw = function () {
    var o = nwLoad(), t = nwSum(o), A = nwAss(o), D = nwDebt(o), pv = (o.h || {})[nwYm(-1)], liq = nwLiq(o), need = nwNeed();
    var mix = NWK.filter(function (k) { return k[3] > 0; }).map(function (k) { return [k, nwSum(o, function (x) { return x.k === k[0] ? x.v || 0 : 0; })]; }).filter(function (x) { return x[1] > 0; });
    var bars = []; for (var i = 5; i >= 0; i--) bars.push(nwYm(-i)); var hv = bars.map(function (k) { return k === TODAY.slice(0, 7) ? t : (o.h || {})[k]; }), has = hv.filter(function (v) { return v != null; }).length >= 2, mx = Math.max.apply(null, hv.map(function (v) { return Math.abs(v || 0); }).concat([1]));
    sheet('<div class="title" style="font-size:20px">🏦 내 자산 장부</div><p class="px-sub">한 달에 한 번, 통장 잔고만 옮겨 적으면 돼요. 쓰는 돈 말고 쌓이는 돈을 보는 곳이에요</p>' +
      (o.acc.length ? '<div class="px-fl" style="margin-top:4px">순자산 <small style="font-weight:500">가진 것에서 빚을 뺀 돈</small></div><div class="px-nwbig' + (t < 0 ? " neg" : "") + '">' + won(t) + "</div>" +
        (pv != null && o.h[TODAY.slice(0, 7)] != null ? '<div class="px-xsub" style="margin-top:0">지난달보다 <b style="color:' + (t >= pv ? "#16a34a" : "#e11d48") + '">' + nwSgn(t - pv) + "</b></div>" : "") +
        (mix.length ? '<div class="px-nwmix">' + mix.map(function (x) { return '<i style="width:' + (x[1] / A * 100).toFixed(1) + "%;background:" + NWC[x[0][0]] + '"></i>'; }).join("") + '</div><div class="px-nwlg">' + mix.map(function (x) { return '<span><i style="background:' + NWC[x[0][0]] + '"></i>' + x[0][2].split(/[ ,]/)[0] + " " + Math.round(x[1] / A * 100) + "%</span>"; }).join("") + "</div>" : "") +
        '<div class="px-wsum" style="margin-top:12px"><div><small>가진 것</small><b>' + short(A) + '원</b></div><div><small>갚을 것</small><b>' + wonS(D) + "원</b></div></div>" +
        (need && liq ? '<div class="px-xsub">🛟 바로 꺼낼 수 있는 돈(통장, 적금)은 한 달 예산의 <b>' + (liq / need).toFixed(1) + "달치</b>예요. " + (liq / need < 3 ? "3달치까지 모아 두면 갑자기 일이 생겨도 버틸 수 있어요" : liq / need < 6 ? "든든해요. 6달치면 이직이나 휴직도 버틸 수 있어요" : "아주 든든해요. 남는 돈은 굴리는 쪽도 생각해 봐요") + "</div>" : "") +
        (A && D / A >= 0.4 ? '<div class="px-xsub" style="color:#e11d48">⚠️ 빚이 가진 것의 ' + Math.round(D / A * 100) + "%예요. 이자가 높은 빚부터 먼저 갚는 게 가장 확실한 재테크예요</div>" : "")
        : '<div class="px-empty" style="padding:18px 0 8px;text-align:center"><div style="font-size:40px">🏦</div><b style="display:block;margin:6px 0 4px">아직 적은 통장이 없어요</b><small style="color:var(--text2)">월급 통장 하나만 적어도 시작이에요</small></div><div class="px-wex">' + [["a", "💵 월급 통장"], ["b", "🐷 적금"], ["c", "📈 주식 계좌"], ["d", "💳 학자금 대출"]].map(function (x) { return rxBtn("nwpre", x[0], x[1]); }).join("") + "</div>") +
      '<div class="px-xbtns">' + rxBtn("nwadd", null, "＋ 통장, 빚 추가", "pri") + (o.acc.length ? rxBtn("nwcopy", null, "📋 복사") : "") + "</div>" +
      (o.acc.length ? '<div class="px-fl" style="margin-top:14px">눌러서 잔고 고치기</div>' + o.acc.map(function (x) { var k = nwK(x.k); return '<div class="px-wl nw" data-px="nwed" data-v="' + x.id + '"><span>' + k[1] + "</span><div><b>" + esc(x.n) + "</b><small>" + k[2] + (x.at ? ", " + +x.at.slice(5, 7) + "월 " + +x.at.slice(8) + "일에 고침" : "") + '</small></div><em class="' + (k[3] < 0 ? "neg" : "") + '">' + (k[3] < 0 ? "-" : "") + wonS(x.v || 0) + "원</em></div>"; }).join("") : "") +
      (has ? '<div class="px-fl" style="margin-top:16px">최근 6달 순자산</div><div class="px-bch">' + bars.map(function (k, j) { var v = hv[j] || 0; return '<div class="' + (k === TODAY.slice(0, 7) ? "on" : "") + '"><i style="height:' + Math.max(2, Math.round(Math.abs(v) / mx * 64)) + "px" + (v < 0 ? ";background:#e11d48" : "") + '"></i><small>' + +k.slice(5) + "</small></div>"; }).join("") + "</div>" : "") +
      '<div class="px-xsub" style="margin-top:10px">숫자는 이 폰에만 저장돼요. 정확하지 않아도 괜찮아요, 만원 단위면 충분해요</div>' + closeBtn());
  };
  // ⑥ 추가, ⑦ 고치기, ⑧ 지우기
  function nwForm(x) {
    x = x || { k: "bank", n: "", v: 0 };
    sheet('<div class="title" style="font-size:20px">' + (x.id ? "✏️ 잔고 고치기" : "＋ 통장, 빚 추가") + '</div><div class="px-seg2" id="nwK" style="flex-wrap:wrap">' + NWK.map(function (k) { return '<button data-px="nwk" data-v="' + k[0] + '"' + (k[0] === x.k ? ' class="on"' : "") + ">" + k[1] + " " + k[2].split(/[ ,]/)[0] + "</button>"; }).join("") + "</div>" +
      '<div class="px-fl">이름</div><input class="px-in" id="nwN" maxlength="16" value="' + esc(x.n || "") + '" placeholder="예: 월급 통장, 청년도약계좌, 학자금">' +
      '<div class="px-fl" id="nwAL">' + (x.k === "loan" ? "남은 빚" : "지금 잔고") + '</div><input class="px-in" id="nwV" inputmode="numeric" value="' + (x.v ? num(x.v) : "") + '" placeholder="예: 1,200,000"><div id="nwR" class="px-xsub" style="min-height:18px"></div>' +
      '<button class="px-primary" data-px="nwsave" data-v="' + (x.id || "") + '" style="margin-top:12px">저장</button>' + (x.id ? rxBtn("nwdel", x.id, "🗑️ 이 항목 지우기", "px-ghost") : "") + rxBtn("nw", null, "돌아가기", "px-ghost"));
    var V = document.getElementById("nwV"), R = document.getElementById("nwR");
    function rd() { var n = parseWon(V.value); V.value = n ? num(n) : ""; R.textContent = n ? wonS(n) + "원" + (x.id && x.v && n !== x.v ? ", 지금보다 " + nwSgn(n - x.v) : "") : ""; }
    V.addEventListener("input", rd); rd();
  }
  RXK.nwadd = function () { nwForm(); setTimeout(function () { var n = document.getElementById("nwN"); if (n) n.focus(); }, 250); };
  RXK.nwed = function (id) { var x = nwLoad().acc.filter(function (a) { return a.id === id; })[0]; if (x) nwForm(x); };
  RXK.nwk = function (v, b) { document.querySelectorAll("#nwK button").forEach(function (e) { e.classList.toggle("on", e === b); }); var L = document.getElementById("nwAL"); if (L) L.textContent = v === "loan" ? "남은 빚" : v === "dep" ? "보증금" : "지금 잔고"; };
  RXK.nwsave = function (id) {
    var o = nwLoad(), n = ((document.getElementById("nwN") || {}).value || "").trim(), v = Math.min(parseWon((document.getElementById("nwV") || {}).value) || 0, 99999999999), k = (document.querySelector("#nwK .on") || { getAttribute: function () { return "bank"; } }).getAttribute("data-v");
    if (!n) n = nwK(k)[2].split(",")[0].split(" ")[0];
    if (id) { o.acc.forEach(function (a) { if (a.id === id) { a.n = n; a.v = v; a.k = k; a.at = TODAY; } }); } else o.acc.push({ id: "n" + Date.now().toString(36), n: n, k: k, v: v, at: TODAY });
    nwSnap(o); nwSave(o); RXK.nw(); renderApp(); toast(k === "loan" ? "💳 빚도 적어 둬야 줄어드는 게 보여요" : "🏦 적어 뒀어요");
  };
  RXK.nwdel = function (id) {
    var o = nwLoad(), x = o.acc.filter(function (a) { return a.id === id; })[0]; if (!x) return; o.acc = o.acc.filter(function (a) { return a.id !== id; }); nwSnap(o); nwSave(o); RXK.nw(); renderApp();
    toastAction("🗑️ " + x.n + " 지웠어요", "되돌리기", function () { var p = nwLoad(); p.acc.push(x); nwSnap(p); nwSave(p); RXK.nw(); renderApp(); });
  };
  // ⑨ 복사
  RXK.nwcopy = function () { var o = nwLoad(), t = "🏦 내 자산 (" + TODAY + ")\n" + o.acc.map(function (x) { var k = nwK(x.k); return k[1] + " " + x.n + " " + (k[3] < 0 ? "-" : "") + num(x.v || 0) + "원"; }).join("\n") + "\n순자산 " + num(nwSum(o)) + "원"; try { navigator.clipboard.writeText(t); toast("📋 복사했어요"); } catch (e) { toast("복사가 안 되는 브라우저예요"); } };
  // ⑩ 설정 줄, 검색 별명
  // ⑪ 홈: 적어 본 사람에게 순자산 한 줄, ⑫ 달이 바뀌면 잔고 옮겨 적기 알림
  // ⑬ 분석: 순자산 흐름 (2달 이상 기록이 있을 때)
  // ⑭ 빈 장부: 자주 쓰는 항목을 한 번에 골라 시작
  RXK.nwpre = function (v) { var p = { a: ["bank", "월급 통장"], b: ["sav", "적금"], c: ["inv", "주식 계좌"], d: ["loan", "학자금 대출"] }[v]; if (!p) return; nwForm({ k: p[0], n: p[1], v: 0 }); setTimeout(function () { var e = document.getElementById("nwV"); if (e) e.focus(); }, 250); };
  // ═══ 루프 34 (v481): 💸 앞으로 나갈 돈 (카드값, 할부, 고정비, 월급날까지 현금흐름)
  // ① 새 기능 안내에서 탭이 아닌 기능도 바로 열리게
  var _ng34 = RXK.newgo; RXK.newgo = function (v, b) { if (v && ["home", "challenge", "analysis", "history", "wish", "set"].indexOf(v) < 0 && RXK[v]) { closeSheet(); setTimeout(function () { RXK[v](); }, 260); return; } return _ng34(v, b); };
  function fwDays(k) { return pdDays(TODAY, k); }
  function fwMd(k) { var p = keyParts(k); return p.m + "/" + p.d + " " + DOW[new Date(p.y, p.m - 1, p.d).getDay()]; }
  // 앞으로 n일 동안 빠져나갈 것: 카드 결제(할부 포함), 이번 달 남은 고정비, 다음 달 고정비, 1년에 한 번 나가는 돈
  function fwList(n) {
    var end = addDays(TODAY, n), out = [], C = {}, s = window.PP_LAST_S || {};
    (DATA.entries || []).forEach(function (e) { if (!e.synth || !e.fut || e.key > end) return; var k = e.card + "|" + e.key; if (!C[k]) C[k] = { k: e.key, t: "card", ic: "💳", n: cardOf(e.card, CARDS).label + " 카드값", a: 0, inst: 0 }; C[k].a += e.amtOrig || 0; if (e.synth.n > 1) C[k].inst += e.amtOrig || 0; });
    Object.keys(C).forEach(function (k) { out.push(C[k]); });
    var cardKeys = {}; CARDS.forEach(function (c) { cardKeys[c.label] = 1; });
    (s.fixed || []).forEach(function (f) {
      if (!(f.amount > 0) || !f.day) return; var y = +TODAY.slice(0, 4), m = +TODAY.slice(5, 7);
      [0, 1].forEach(function (o) { var mm = m + o, yy = y; if (mm > 12) { mm -= 12; yy++; } var k = dkey(yy, mm, Math.min(f.day, new Date(yy, mm, 0).getDate())); if (k < TODAY || k > end) return; if (o === 0 && f.ok) return; var a0 = o === 0 ? Math.max(0, (f.actual && f.multi ? f.plan : f.amount) - (f.memo || 0)) : f.plan || f.amount; if (!(a0 > 0)) return; out.push({ k: k, t: "fix", sav: !!f.sav, ic: f.sav ? "🐷" : "📌", n: f.name, a: a0 }); /* 🩹 v509: paid는 월초에 예산에서 미리 뺀 돈이라 이미 나간 돈이 아니에요, 실제로 나갔는지는 f.ok로 */ });
    });
    anLoad().forEach(function (x) { var y = +TODAY.slice(0, 4); [y, y + 1].forEach(function (yy) { var k = dkey(yy, x.m, 1); if (k <= TODAY.slice(0, 8) + "01" && yy === y && x.m === +TODAY.slice(5, 7)) k = TODAY; if (k < TODAY || k > end) return; out.push({ k: k, t: "an", ic: "🧺", n: x.name, a: x.amt, soft: 1 }); }); });
    return out.sort(function (a, b) { return a.k < b.k ? -1 : a.k > b.k ? 1 : b.a - a.a; });
  }
  function fwInstLeft() { var t = 0, last = "", M = {}; (DATA.entries || []).forEach(function (e) { if (e.synth && e.fut && e.synth.n > 1) { t += e.amtOrig || 0; if (e.key > last) last = e.key; var ym = e.key.slice(0, 7); M[ym] = (M[ym] || 0) + (e.amtOrig || 0); } }); var f = Object.keys(M).sort()[0]; return { t: t, last: last, mon: f ? M[f] : 0 }; }
  try { var fwc = document.createElement("style"); fwc.textContent = ".px-fw{display:flex;align-items:center;gap:10px;padding:10px 0;border-bottom:1px solid var(--line)}.px-fw>i{font-style:normal;font-size:12px;font-weight:700;color:var(--text2);width:52px;flex:none;line-height:1.3}.px-fw>i b{display:block;font-size:11px;font-weight:600;color:var(--text3)}.px-fw>span{font-size:20px;flex:none}.px-fw>div{flex:1;min-width:0;font-size:14.5px;font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.px-fw>div small{display:block;font-size:12px;font-weight:500;color:var(--text2)}.px-fw>em{font-style:normal;font-weight:800;font-size:14px;flex:none}.px-fw.pd{background:var(--fill);border-radius:12px;padding:10px 12px;margin:6px 0;border:0}.px-fw.pd>div{color:#16a34a}"; document.head.appendChild(fwc); } catch (e) {}
  // ② ③ ④ ⑤ ⑥ 시트: 앞으로 45일 타임라인, 월급날 줄, 월급날까지 합계, 통장 잔고와 비교
  /* 💳 v527: 결제일을 안 적은 신용카드는 이번 달 쓴 만큼을 '날짜 모름'으로 잡아요 (0원으로 보이지 않게) */
  function fwNoDue() { var ym = TODAY.slice(0, 7), M = {}; (DATA.entries || ENTRIES || []).forEach(function (e) { if (e.synth || !e.card || e.key.slice(0, 7) !== ym || !(e.amount > 0)) return; var c = cardOf(e.card, CARDS); if (c.type !== "신용" || c.dueDay) return; M[c.label] = (M[c.label] || 0) + e.amount; }); return Object.keys(M).map(function (k) { return { k: "9999", t: "card", ic: "💳", n: k + " 카드값", a: M[k], nodue: 1 }; }); }
  RXK.flow = function () {
    var L = fwList(45).concat(fwNoDue()), P = pdLoad(), nx = P.day ? pdNext() : "", toPd = L.filter(function (x) { return !nx || x.k < nx; }), sumPd = toPd.reduce(function (a, x) { return a + x.a; }, 0), tot = L.reduce(function (a, x) { return a + x.a; }, 0);
    var nw = nwLoad(), bank = nw.acc.filter(function (x) { return x.k === "bank"; }).reduce(function (a, x) { return a + (x.v || 0); }, 0), il = fwInstLeft(), pdDone = false;
    var rows = L.map(function (x) {
      var pre = ""; if (nx && !pdDone && x.k >= nx) { pdDone = true; pre = '<div class="px-fw pd"><i>' + fwMd(nx) + '</i><span>💸</span><div>월급날' + (pdInc() ? " +" + wonS(pdInc()) + "원" : "") + "</div></div>"; }
      return pre + '<div class="px-fw"><i>' + (x.nodue ? "날짜 모름" : fwMd(x.k)) + "<b>" + (x.nodue ? "" : fwDays(x.k) === 0 ? "오늘" : fwDays(x.k) + "일 뒤") + "</b></i><span>" + x.ic + "</span><div>" + esc(x.n) + "<small>" + (x.t === "card" ? (x.nodue ? "결제일을 몰라 이번 달 쓴 만큼으로 어림" + '<button class="px-link" data-px="fwdue" data-v="' + esc(x.n.replace(/ 카드값$/, "")) + '" style="padding:0;margin-left:6px">결제일 정하기 ›</button>' : x.inst ? "할부 " + wonS(x.inst) + "원 포함" : "일시불") : x.t === "an" ? "1년에 한 번, " + +x.k.slice(5, 7) + "월 중" : x.sav ? "저축 이체" : "고정비") + "</small></div><em>" + won(x.a) + "</em></div>";
    }).join("") + (nx && !pdDone && fwDays(nx) <= 45 ? '<div class="px-fw pd"><i>' + fwMd(nx) + '</i><span>💸</span><div>월급날' + (pdInc() ? " +" + wonS(pdInc()) + "원" : "") + "</div></div>" : "");
    sheet('<div class="title" style="font-size:20px">💸 앞으로 나갈 돈</div><p class="px-sub">카드값, 할부, 고정비가 언제 얼마 빠져나가는지 45일치를 한 줄로 봐요</p>' +
      '<div class="px-wsum"><div><small>' + (nx ? "월급날(" + +nx.slice(5, 7) + "/" + +nx.slice(8) + ")까지" : "45일 동안") + "</small><b>" + won(nx ? sumPd : tot) + "</b></div><div><small>" + (il.t ? "남은 할부 전부" : nx ? "45일 합계" : "그중 카드값") + "</small><b>" + won(il.t || (nx ? tot : L.reduce(function (a, x) { return a + (x.t === "card" ? x.a : 0); }, 0))) + "</b></div></div>" +
      (bank && nx ? '<div class="px-xsub" style="margin-top:0;' + (bank - sumPd < 0 ? "color:#e11d48" : "") + '">' + (bank - sumPd < 0 ? "⚠️ 통장 잔고 " + wonS(bank) + "원으로는 월급날 전에 " + wonS(sumPd - bank) + "원이 모자라요. 생활비를 줄이거나 비상금을 옮겨 둬요" : "🏦 통장 잔고 " + wonS(bank) + "원에서 다 빠져도 " + wonS(bank - sumPd) + "원이 남아요 (생활비 빼고)") + "</div>" : "") +
      (function () { var sv = L.reduce(function (a, x) { return a + (x.sav ? x.a : 0); }, 0); return sv ? '<div class="px-xsub" style="margin-top:0">🐷 이 중 저축 이체 ' + wonS(sv) + "원은 쓰는 돈이 아니라 모으는 돈이에요. 빼면 " + wonS((nx ? sumPd : tot) - (nx ? toPd : L).reduce(function (a, x) { return a + (x.sav ? x.a : 0); }, 0)) + "원</div>" : ""; })() +
      (il.t ? '<div class="px-xsub">💳 할부는 다음 결제 때 약 ' + wonS(Math.round(il.mon / 1000) * 1000) + "원, " + +il.last.slice(5, 7) + "월까지 남아 있어요" + (il.last.slice(0, 4) !== TODAY.slice(0, 4) ? " (" + il.last.slice(0, 4) + "년)" : "") + "</div>" : "") +
      (L.length ? '<div style="margin-top:8px">' + rows + "</div>" : '<div class="px-empty" style="padding:18px 0;text-align:center"><div style="font-size:36px">🍃</div><b style="display:block;margin-top:6px">45일 안에 빠져나갈 게 안 보여요</b><small style="color:var(--text2)">신용카드 결제일과 고정비 날짜를 적어 두면 여기 모여요</small></div>') +
      (!P.day ? '<button class="px-link" data-px="pdset" style="margin-top:10px">💸 월급날을 알려 주면 월급날 전까지 합계를 따로 봐요</button>' : "") +
      (L.some(function (x) { return x.nodue; }) ? "" : '<div class="px-xsub" style="margin-top:10px">신용카드는 결제일을 정해 두면 그 날짜에 잡혀요</div>') + closeBtn());
  };
  // ⑦ 설정 줄과 검색 별명
  RXS.push(function () { return '<button class="rowbtn" data-px="flow">💸 앞으로 나갈 돈 (카드값, 할부)</button>'; });
  SG[1][2].splice(1, 0, "px:flow");
  ["카드값", "카드 값", "결제일", "할부", "현금흐름", "나갈 돈", "빠져나갈"].forEach(function (k) { SS_AL[k] = (SS_AL[k] || []).concat(["앞으로 나갈 돈"]); });
  // ⑧ 홈: 사흘 안에 카드값이나 고정비가 크게 빠져나가면 미리 알림
  rxAddSec("flowup", "💸 곧 빠져나갈 돈", "budget", true);
  RXH.flowup = function (s) {
    if (!s || !s.isCurrent || BOOT.demo || !alCfg().fix) return ""; var L = fwList(3).filter(function (x) { return x.t !== "an" && x.a >= 30000; }); if (!L.length) return "";
    var t = L.reduce(function (a, x) { return a + x.a; }, 0);
    return '<div class="card px-x"><div class="title">💸 ' + (fwDays(L[0].k) === 0 ? "오늘" : fwDays(L[0].k) === 1 ? "내일" : fwDays(L[0].k) + "일 뒤") + " " + short(t) + '원이 빠져나가요</div><div class="px-xsub">' + L.slice(0, 3).map(function (x) { return x.ic + " " + esc(x.n) + " " + wonS(x.a) + "원"; }).join(", ") + ". 통장에 잔고가 있는지 확인해요</div>" + '<div class="px-xbtns">' + rxBtn("flow", null, "빠져나갈 돈 모두 보기") + "</div></div>";
  };
  // ⑨ 분석: 다가오는 카드값 미리보기 (가장 가까운 결제 달)
  RXA.push(function (s) {
    if (!s || !s.isCurrent) return ""; var M = {};
    (DATA.entries || []).forEach(function (e) { if (!e.synth || !e.fut) return; var ym = e.key.slice(0, 7); M[ym] = M[ym] || { a: 0, ins: 0, d: {} }; M[ym].a += e.amtOrig || 0; if (e.synth.n > 1) M[ym].ins += e.amtOrig || 0; M[ym].d[e.key] = 1; });
    var ks = Object.keys(M).sort(); if (!ks.length) return ""; var o = M[ks[0]], nx = M[ks[1]], ds = Object.keys(o.d).sort();
    return '<div class="card px-x"><div class="title">💳 다가오는 카드값 <small>' + ds.map(function (k) { return +k.slice(5, 7) + "/" + +k.slice(8); }).join(", ") + ' 결제</small></div><div class="px-xbig">' + won(o.a) + '</div><div class="px-xsub">' + (o.ins ? "그중 할부가 " + wonS(o.ins) + "원이에요. " : "") + (nx ? "그다음 달에도 벌써 " + wonS(nx.a) + "원이 잡혀 있어요. " : "") + "결제일 전에 통장에 넣어 둬요</div><div class=\"px-xbtns\">" + rxBtn("flow", null, "날짜별로 보기") + "</div></div>";
  });
  // ⑩ 장부 시트 Enter 키: 이름 칸에서 Enter 누르면 금액 칸으로
  document.addEventListener("keydown", function (ev) { if (ev.key === "Enter" && ev.target && ev.target.id === "nwN") { ev.preventDefault(); var v = document.getElementById("nwV"); if (v) v.focus(); } else if (ev.key === "Enter" && ev.target && ev.target.id === "nwV") { ev.preventDefault(); var b = document.querySelector('[data-px="nwsave"]'); if (b) b.click(); } });
  // ⑪ 자산 장부에서 앞으로 나갈 돈으로 바로
  var _nw34 = RXK.nw; RXK.nw = function () { _nw34(); var x = document.querySelector("#sheet .px-xbtns"); if (x && nwLoad().acc.length) x.insertAdjacentHTML("afterend", '<button class="px-link" data-px="flow" style="margin-top:8px">💸 월급날까지 빠져나갈 돈 보기</button>'); };
  rxLoop("v481", "💸 앞으로 나갈 돈", [["💸", "설정 > 앞으로 나갈 돈: 카드값, 할부, 고정비를 45일치 날짜순으로", "flow"], ["📅", "월급날 줄이 끼어 있어서 월급 전후로 나눠 봐요", "flow"], ["🧮", "월급날까지 빠져나갈 합계", "flow"], ["💳", "남은 할부 전부와 언제 끝나는지", "flow"], ["🧺", "1년에 한 번 나가는 돈도 그달에 함께", "flow"], ["🏠", "홈: 사흘 안에 3만원 넘게 빠져나가면 미리 알림", "home"], ["📊", "분석: 다가오는 카드값과 그다음 달 잡힌 금액", "analysis"], ["🆕", "새 기능 안내에서 설정 속 기능도 바로 열려요", "newf"], ["🔍", "설정 찾기: 카드값, 결제일, 할부, 현금흐름", "flow"]]);
  // ═══ 루프 35 (v482): 💰 들어온 돈 장부 (월급, 부수입) 와 진짜 저축률
  var INK = [["sal", "💼", "월급"], ["side", "🛠️", "부수입"], ["bon", "🎉", "보너스"], ["ref", "🧾", "환급, 이자"], ["etc", "🎁", "용돈, 기타"]];
  function inLoad() { var o = ls("pp-inc", {}); return o && typeof o === "object" ? o : {}; }
  function inSum(ym) { return (inLoad()[ym] || []).reduce(function (a, x) { return a + (x.a || 0); }, 0); }
  function inK(k) { return INK.filter(function (x) { return x[0] === k; })[0] || INK[4]; }
  function inOut(ym) { var y = +ym.slice(0, 4), m = +ym.slice(5, 7), s = monthStats(ENTRIES, y, m, TODAY, SET, CARDS); var sv = (s.fixed || []).reduce(function (a, f) { return a + (/적금|저축|저금|투자|청약|연금저축/.test(f.name || "") && !/국민연금|보험/.test(f.name || "") ? f.paid || 0 : 0); }, 0); return Math.max(0, (s.outNow != null ? s.outNow : s.total || 0) - Math.max(sv, s.savPaid || 0)); }
  function inRate(ym) { var i = inSum(ym); return i > 0 ? Math.round((i - inOut(ym)) / i * 100) : null; }
  // ① ② ③ ④ ⑤ 시트: 이번 달 들어온 돈, 나간 돈, 남긴 돈, 저축률 목표와 비교, 6달 막대
  RXK.inc = function (ym) {
    ym = ym || TODAY.slice(0, 7); var I = inLoad(), L = I[ym] || [], tin = inSum(ym), out = inOut(ym), left = tin - out, r = inRate(ym), g = svGoal(), cur = ym === TODAY.slice(0, 7);
    var bars = []; for (var i = 5; i >= 0; i--) bars.push(blShift(ym, -i)); var mx = Math.max.apply(null, bars.map(function (k) { return Math.max(inSum(k), inOut(k)); }).concat([1]));
    var hasSal = L.some(function (x) { return x.k === "sal"; }), inc = pdInc();
    sheet('<div class="title" style="font-size:20px">💰 들어온 돈</div><p class="px-sub">월급, 부수입을 적으면 쓴 돈과 맞대서 진짜 얼마 남겼는지 보여요</p>' +
      '<div class="px-xbtns" style="margin-top:0">' + rxBtn("inc", blShift(ym, -1), "‹ " + +blShift(ym, -1).slice(5) + "월") + '<button class="pri" data-px="incadd" data-v="' + ym + '">＋ ' + +ym.slice(5) + "월에 적기</button>" + (cur ? "" : rxBtn("inc", blShift(ym, 1), +blShift(ym, 1).slice(5) + "월 ›")) + "</div>" +
      '<div class="px-wsum" style="margin-top:12px"><div><small>들어온 돈</small><b>' + short(tin) + '원</b></div><div><small>쓴 돈</small><b>' + short(out) + '원</b></div><div><small>남긴 돈</small><b style="color:' + (!tin ? "var(--text2)" : left >= 0 ? "var(--good-ink)" : "var(--bad)") + '">' + (!tin ? "아직 몰라요" : (left < 0 ? "-" : "") + wonS(Math.abs(left)) + "원") + "</b></div></div>" +
      (r != null ? '<div class="px-xsub" style="margin-top:0">🐷 저축률 <b>' + r + "%</b>, 목표 " + g + "%" + (r >= g ? ". 목표 달성이에요! 🎉" : cur ? ". 목표까지 " + wonS(Math.ceil(tin * (g - r) / 100)) + "원 덜 쓰면 돼요" : ". 다음 달엔 " + wonS(Math.ceil(tin * (g - r) / 100)) + "원만 덜 써 봐요") + "</div>" : '<div class="px-xsub" style="margin-top:0">들어온 돈을 적으면 저축률(들어온 돈 중 남긴 몫)이 나와요</div>') +
      (cur && !hasSal && inc ? '<button class="px-link" data-px="incsal" data-v="' + ym + '" style="margin-top:6px">💼 월급 ' + wonS(inc) + "원 들어왔어요 (한 번에 적기)</button>" : "") +
      (L.length ? '<div class="px-fl" style="margin-top:14px">' + +ym.slice(5) + "월에 들어온 것</div>" + L.map(function (x, j) { var k = inK(x.k); return '<div class="px-wl"><span>' + k[1] + "</span><div><b>" + esc(x.n || k[2]) + "</b><small>" + k[2] + (x.d ? ", " + +x.d.slice(5, 7) + "/" + +x.d.slice(8) : "") + "</small></div><em>+" + short(x.a) + '원</em><button class="px-x2" data-px="incdel" data-v="' + ym + ":" + j + '" aria-label="지우기">✕</button></div>'; }).join("") : "") +
      '<div class="px-fl" style="margin-top:16px">최근 6달 <small style="font-weight:500">초록 들어온 돈, 회색 쓴 돈</small></div><div class="px-io">' + bars.map(function (k) { var a = inSum(k), b = inOut(k); return '<div class="' + (k === ym ? "on" : "") + '"><p><i class="i" style="height:' + Math.round(a / mx * 64) + 'px"></i><i class="o" style="height:' + Math.round(b / mx * 64) + 'px"></i></p><small>' + +k.slice(5) + "</small></div>"; }).join("") + "</div>" +
      (function () { var y = ym.slice(0, 4), ks = Object.keys(I).filter(function (k) { return k.slice(0, 4) === y && inSum(k) > 0; }), t = ks.reduce(function (a, k) { return a + inSum(k); }, 0), o = ks.reduce(function (a, k) { return a + inOut(k); }, 0); return t ? '<div class="px-xsub">' + y + "년 들어온 돈 " + wonS(t) + "원, 그중 " + (t - o >= 0 ? wonS(t - o) + "원(" + Math.round((t - o) / t * 100) + "%)을 남겼어요" : wonS(o - t) + "원을 더 썼어요") + " (" + ks.length + "달 기준)</div>" : ""; })() +
      '<div class="px-xsub" style="margin-top:8px">적금, 청약, 투자로 나간 고정비는 쓴 돈이 아니라 남긴 돈으로 쳐요</div>' + closeBtn());
  };
  try { var inc5 = document.createElement("style"); inc5.textContent = ".px-wsum div b{white-space:nowrap}.px-x2{border:0;background:var(--fill);color:var(--text2);border-radius:50%;width:32px;height:32px;flex:none;font-size:13px;margin-left:4px}.px-io{display:flex;gap:6px;height:84px;align-items:flex-end;margin:12px 0 4px}.px-io>div{flex:1;min-width:0;display:flex;flex-direction:column;align-items:center}.px-io p{display:flex;gap:2px;align-items:flex-end;margin:0;height:66px}.px-io i{display:block;width:9px;border-radius:3px 3px 0 0;min-height:2px}.px-io i.i{background:#22c55e}.px-io i.o{background:#94a3b8;opacity:.55}.px-io small{font-size:11px;color:var(--text3);margin-top:3px}.px-io .on small{color:var(--text);font-weight:700}"; document.head.appendChild(inc5); } catch (e) {}
  // ⑥ 적기 시트
  RXK.incadd = function (ym) {
    ym = ym || TODAY.slice(0, 7); var dd = ym === TODAY.slice(0, 7) ? TODAY : ym + "-01";
    sheet('<div class="title" style="font-size:20px">＋ ' + +ym.slice(5) + '월에 들어온 돈</div><div class="px-seg2" id="inK" style="flex-wrap:wrap">' + INK.map(function (k, i) { return '<button data-px="ink" data-v="' + k[0] + '"' + (i ? "" : ' class="on"') + ">" + k[1] + " " + k[2] + "</button>"; }).join("") + "</div>" +
      '<div class="px-fl">금액</div><input class="px-in" id="inA" inputmode="numeric" placeholder="예: 2,800,000" value="' + (pdInc() && !(inLoad()[ym] || []).some(function (x) { return x.k === "sal"; }) ? num(pdInc()) : "") + '"><div id="inR" class="px-xsub" style="min-height:18px"></div>' +
      '<div class="px-fl">메모 (선택)</div><input class="px-in" id="inN" maxlength="16" placeholder="예: 12월 월급, 당근 판매">' +
      '<div class="px-fl">날짜</div><input class="px-in" id="inD" type="date" value="' + dd + '">' +
      '<button class="px-primary" data-px="incsave" data-v="' + ym + '" style="margin-top:14px">저장</button>' + rxBtn("inc", ym, "돌아가기", "px-ghost"));
    var A = document.getElementById("inA"), R = document.getElementById("inR"); function rd() { var n = parseWon(A.value); A.value = n ? num(n) : ""; R.textContent = n ? wonS(n) + "원" : ""; } A.addEventListener("input", rd); rd();
  };
  RXK.ink = function (v, b) { document.querySelectorAll("#inK button").forEach(function (e) { e.classList.toggle("on", e === b); }); var A = document.getElementById("inA"); if (A && v !== "sal" && pdInc() && parseWon(A.value) === pdInc()) { A.value = ""; A.dispatchEvent(new Event("input")); } };
  function inPut(ym, o) { var I = inLoad(); (I[ym] = I[ym] || []).push(o); lsSet("pp-inc", I); }
  RXK.incsave = function (ym) {
    var a = parseWon((document.getElementById("inA") || {}).value); if (!(a > 0)) { toast("금액을 적어 주세요"); return; }
    var k = (document.querySelector("#inK .on") || { getAttribute: function () { return "sal"; } }).getAttribute("data-v"), d = (document.getElementById("inD") || {}).value || TODAY, n = ((document.getElementById("inN") || {}).value || "").trim();
    var tym = /^\d{4}-\d\d-\d\d$/.test(d) ? d.slice(0, 7) : ym; inPut(tym, { k: k, a: Math.min(a, 9999999999), d: d, n: n.slice(0, 16) }); RXK.inc(tym); renderApp(); toast("💰 " + inK(k)[2] + " " + wonS(a) + "원 적었어요");
  };
  RXK.incsal = function (ym) { var a = pdInc(); if (!a) return; inPut(ym, { k: "sal", a: a, d: TODAY, n: "" }); RXK.inc(ym); renderApp(); toast("💼 월급 적었어요. 이번 달도 저축부터!"); };
  RXK.incdel = function (v) { var p = String(v).split(":"), I = inLoad(), L = I[p[0]] || [], x = L.splice(+p[1], 1)[0]; if (!x) return; if (!L.length) delete I[p[0]]; lsSet("pp-inc", I); RXK.inc(p[0]); renderApp(); toastAction("🗑️ 지웠어요", "되돌리기", function () { inPut(p[0], x); RXK.inc(p[0]); renderApp(); }); };
  // ⑦ 설정 줄, 검색
  RXS.push(function () { var t = inSum(TODAY.slice(0, 7)); return '<button class="rowbtn" data-px="inc">💰 들어온 돈 (월급, 부수입)' + (t ? " " + wonS(t) + "원" : "") + "</button>"; });
  SG[1][2].splice(2, 0, "px:inc");
  ["수입", "소득", "월급", "부수입", "저축률", "보너스", "성과급", "들어온"].forEach(function (k) { SS_AL[k] = (SS_AL[k] || []).concat(["들어온 돈"]); });
  // ⑧ 홈: 월급날 당일~사흘 동안 아직 이번 달 월급을 안 적었으면 한 번에 적기
  rxAddSec("incup", "💰 월급 적기", "budget", true);
  RXH.incup = function (s) {
    if (!s || !s.isCurrent || BOOT.demo) return ""; var P = pdLoad(), c = pdCycle(); if (!P.day || !c || c.ym !== TODAY.slice(0, 7) || pdDays(c.key, TODAY) > 3) return "";
    if (pdDue() || (inLoad()[TODAY.slice(0, 7)] || []).some(function (x) { return x.k === "sal"; })) return ""; var a = pdInc();
    return '<div class="card px-x"><div class="title">💼 월급 들어왔어요?</div><div class="px-xsub">들어온 돈을 적어 두면 이번 달 진짜 저축률이 나와요' + (a ? ". 평소 월급 " + wonS(a) + "원" : "") + '</div><div class="px-xbtns">' + (a ? rxBtn("incsal", TODAY.slice(0, 7), "✅ 그대로 들어왔어요", "pri") : "") + rxBtn("incadd", TODAY.slice(0, 7), a ? "금액이 달라요" : "＋ 적기") + "</div></div>";
  };
  // ⑨ 분석: 들어온 돈 대비 이번 달 (적어 둔 달만)
  RXA.push(function (s) {
    if (!s) return ""; var ym = dkey(s.y, s.m, 1).slice(0, 7), tin = inSum(ym); if (!tin) return ""; var out = inOut(ym), r = inRate(ym), g = svGoal(), pr = inRate(blShift(ym, -1));
    return '<div class="card px-x"><div class="title">💰 들어온 돈 대비 <small>' + s.m + '월</small></div><div class="px-xbig' + (r < 0 ? " bad" : "") + '">저축률 ' + r + "%</div>" + '<div class="px-bar2"><i style="width:' + Math.min(100, Math.round(out / tin * 100)) + '%;background:#94a3b8"></i><i style="flex:1;background:#22c55e"></i></div><div class="px-xsub">' + wonS(tin) + "원 들어와서 " + wonS(out) + "원 썼어요 (고정비 포함, 적금 빼고)." + (pr != null ? " 지난달은 " + pr + "%." : "") + " 목표 " + g + "%" + (r >= g ? " 달성! 🎉" : "까지 " + (g - r) + "%p 남았어요") + '</div><div class="px-xbtns">' + rxBtn("inc", ym, "들어온 돈 보기") + "</div></div>";
  });
  // ⑩ 자산 장부, 앞으로 나갈 돈에서 들어온 돈으로 바로
  var _nw35 = RXK.nw; RXK.nw = function () { _nw35(); var x = document.querySelector('#sheet [data-px="flow"].px-link'); if (x) x.insertAdjacentHTML("afterend", '<button class="px-link" data-px="inc" style="margin-top:4px;display:block">💰 이번 달 들어온 돈, 저축률 보기</button>'); };
  rxLoop("v482", "💰 들어온 돈과 진짜 저축률", [["💰", "설정 > 들어온 돈: 월급, 부수입, 보너스, 환급, 용돈을 달마다", "inc"], ["🧮", "들어온 돈, 쓴 돈(고정비 포함), 남긴 돈을 한 줄로", "inc"], ["🐷", "진짜 저축률과 목표까지 얼마 덜 쓰면 되는지", "inc"], ["📊", "최근 6달 들어온 돈과 쓴 돈 나란히 막대", "inc"], ["📅", "올해 들어온 돈 중 몇 %를 남겼는지", "inc"], ["💼", "월급은 평소 금액으로 한 번에 적기", "inc"], ["🏠", "홈: 월급날 봉투 나누기를 마친 뒤 월급 적기 알림", "home"], ["📈", "분석: 들어온 돈 대비 저축률, 지난달과 비교", "analysis"], ["🗑️", "지운 기록 되돌리기", "inc"], ["🏦", "적금, 청약, 투자로 나간 고정비는 쓴 돈이 아니라 남긴 돈으로", "inc"], ["🔍", "설정 찾기: 수입, 소득, 월급, 저축률", "inc"]]);
  // ═══ 루프 36 (v483): 💳 빚 졸업 계획 (이자, 끝나는 달, 더 갚으면 얼마나 빨라지는지) + 설정에 "내 자산" 묶음
  // 원리금: 남은 빚 B, 연이율 r%, 매달 p원 → 몇 달, 이자 합계
  function dbSim(B, r, p) { var i = (r || 0) / 1200, n = 0, it = 0; if (!(B > 0) || !(p > 0)) return null; if (B * i >= p) return { n: Infinity, it: Infinity }; while (B > 0.5 && n < 600) { var x = B * i; it += x; B = B + x - p; n++; } return { n: n, it: Math.round(it) }; }
  function dbLoans() { return nwLoad().acc.filter(function (x) { return x.k === "loan" && x.v > 0; }); }
  function dbEnd(n) { var y = +TODAY.slice(0, 4), m = +TODAY.slice(5, 7) + n; y += Math.floor((m - 1) / 12); m = (m - 1) % 12 + 1; return y + "년 " + m + "월"; }
  function dbLen(n) { return n >= 12 ? Math.floor(n / 12) + "년" + (n % 12 ? " " + (n % 12) + "달" : "") : n + "달"; }
  // ① ② ③ ④ ⑤ ⑥ 빚 졸업 시트
  RXK.debt = function (extra) {
    extra = +extra || 0; var L = dbLoans(), inc = pdInc();
    if (!L.length) { sheet('<div class="title" style="font-size:20px">💳 빚 졸업 계획</div><div class="px-empty" style="padding:18px 0;text-align:center"><div style="font-size:40px">🎓</div><b style="display:block;margin:6px 0 4px">적어 둔 빚이 없어요</b><small style="color:var(--text2)">학자금, 신용대출, 마이너스 통장이 있다면 자산 장부에 대출로 적어요</small></div><button class="px-primary" data-px="nwpre" data-v="d">＋ 대출 적기</button>' + closeBtn()); return; }
    var ord = L.slice().sort(function (a, b) { return (b.r || 0) - (a.r || 0); }), pm = L.reduce(function (a, x) { return a + (x.p || 0); }, 0), tot = L.reduce(function (a, x) { return a + x.v; }, 0);
    var miss = L.filter(function (x) { return !(x.r >= 0 && x.p > 0); });
    var rows = ord.map(function (x, j) {
      var s0 = dbSim(x.v, x.r, x.p), s1 = extra && j === 0 ? dbSim(x.v, x.r, (x.p || 0) + extra) : null;
      return '<div class="px-wl nw" data-px="nwed" data-v="' + x.id + '"><span>' + (j === 0 && ord.length > 1 && x.r ? "🎯" : "💳") + "</span><div><b>" + esc(x.n) + "</b><small>" + (x.r != null && x.p ? "연 " + x.r + "%, 매달 " + wonS(x.p) + "원" + (s0 ? s0.n === Infinity ? ", ⚠️ 이자보다 적게 갚고 있어요" : ", " + dbEnd(s0.n) + " 졸업, 이자 " + wonS(s0.it) + "원" : "") : "눌러서 이율과 매달 갚는 돈 적기") + (s1 && s0 && s1.n !== Infinity && s0.n !== Infinity ? '<br><b style="color:#16a34a;display:inline;font-size:12px">+' + wonS(extra) + "원씩이면 " + (s0.n - s1.n) + "달 빨리, 이자 " + wonS(s0.it - s1.it) + "원 아껴요</b>" : "") + '</small></div><em class="neg">-' + wonS(x.v) + "원</em></div>";
    }).join("");
    sheet('<div class="title" style="font-size:20px">💳 빚 졸업 계획</div><p class="px-sub">이율과 매달 갚는 돈을 적으면 언제 끝나는지, 이자가 얼마인지 계산해요</p>' +
      '<div class="px-wsum"><div><small>남은 빚</small><b>' + short(tot) + '원</b></div><div><small>매달 갚는 돈</small><b>' + wonS(pm) + "원</b></div></div>" +
      (inc && pm ? '<div class="px-xsub" style="margin-top:0;' + (pm / inc > 0.4 ? "color:#e11d48" : "") + '">월급의 ' + Math.round(pm / inc * 100) + "%가 빚 갚는 데 나가요. " + (pm / inc > 0.4 ? "40%를 넘으면 새 대출은 멈추고 갚는 데 집중해요" : pm / inc > 0.2 ? "조금 무거워요. 새 할부는 잠시 쉬어요" : "괜찮은 수준이에요") + "</div>" : "") +
      rows +
      (ord.length > 1 && ord[0].r ? '<div class="px-xsub" style="margin-top:10px">🎯 여윳돈이 생기면 <b>이율이 가장 높은 ' + esc(ord[0].n) + "</b>부터 갚아요. 같은 돈으로 이자가 가장 많이 줄어요</div>" : "") +
      (miss.length < L.length ? '<div class="px-fl" style="margin-top:14px">' + esc(ord[0].n) + "에 매달 더 갚으면</div><div class=\"px-seg2\">" + [0, 50000, 100000, 300000].map(function (v) { return '<button data-px="debt" data-v="' + v + '"' + (v === extra ? ' class="on"' : "") + ">" + (v ? "+" + short(v) : "그대로") + "</button>"; }).join("") + "</div>" : "") +
      '<div class="px-xsub" style="margin-top:10px">원리금 균등 상환으로 어림한 값이에요. 정확한 건 대출 앱에서 확인해요</div>' + rxBtn("nw", null, "자산 장부로", "px-ghost") + closeBtn());
  };
  // ⑦ 대출 항목에 이율, 매달 갚는 돈 칸
  var _nf36 = RXK.nwed; RXK.nwed = function (id) { _nf36(id); dbFields(nwLoad().acc.filter(function (a) { return a.id === id; })[0]); };
  var _np36 = RXK.nwpre; RXK.nwpre = function (v) { _np36(v); if (v === "d") dbFields({ k: "loan" }); };
  var _nk36 = RXK.nwk; RXK.nwk = function (v, b) { _nk36(v, b); var e = document.getElementById("dbF"); if (v === "loan" && !e) dbFields({ k: "loan" }); else if (e) e.style.display = v === "loan" ? "" : "none"; };
  var _nad36 = RXK.nwadd; RXK.nwadd = function () { _nad36(); dbFields({ k: "bank" }); var e = document.getElementById("dbF"); if (e) e.style.display = "none"; };
  function dbFields(x) {
    var R = document.getElementById("nwR"); if (!R || document.getElementById("dbF") || !x) return;
    R.insertAdjacentHTML("afterend", '<div id="dbF"' + (x.k === "loan" ? "" : ' style="display:none"') + '><div class="px-fl">연 이율 (%)</div><input class="px-in" id="dbR" inputmode="decimal" value="' + (x.r != null ? x.r : "") + '" placeholder="예: 4.5"><div class="px-fl">매달 갚는 돈</div><input class="px-in" id="dbP" inputmode="numeric" value="' + (x.p ? num(x.p) : "") + '" placeholder="예: 300,000"></div>');
    var P = document.getElementById("dbP"); P.addEventListener("input", function () { var n = parseWon(P.value); P.value = n ? num(n) : ""; });
  }
  var _ns36 = RXK.nwsave; RXK.nwsave = function (id) {
    var k = (document.querySelector("#nwK .on") || { getAttribute: function () { return ""; } }).getAttribute("data-v"), r = parseFloat(((document.getElementById("dbR") || {}).value || "").replace(",", ".")), p = parseWon((document.getElementById("dbP") || {}).value) || 0, before = nwLoad().acc.map(function (a) { return a.id; });
    _ns36(id); if (k !== "loan") return; var o = nwLoad(), x = id ? o.acc.filter(function (a) { return a.id === id; })[0] : o.acc.filter(function (a) { return before.indexOf(a.id) < 0; })[0]; if (!x) return;
    if (r >= 0 && r < 100) x.r = Math.round(r * 100) / 100; else delete x.r; if (p > 0) x.p = p; else delete x.p; nwSave(o); RXK.nw();
  };
  // ⑧ 자산 장부에 빚이 있으면 졸업 계획 줄
  var _nw36 = RXK.nw; RXK.nw = function () { _nw36(); var L = dbLoans(), x = document.querySelector('#sheet [data-px="flow"].px-link'); if (L.length && x) x.insertAdjacentHTML("beforebegin", '<button class="px-link" data-px="debt" style="margin-top:8px;display:block">🎓 빚 졸업 계획 보기 (' + L.length + "개)</button>"); };
  // ⑨ 분석: 빚 졸업까지
  // ⑩ 설정: "내 자산과 현금흐름" 묶음을 따로 (예산과 분석 묶음이 너무 길어서)
  (function () { var mv = ["px:flow", "px:inc", "px:bill", "px:annual", "px:iou"]; SG.forEach(function (g) { g[2] = g[2].filter(function (k) { return mv.indexOf(k) < 0; }); }); SG.splice(1, 0, ["asset", "💸 들어오고 나가는 돈", mv]); })();
  // ⑪ 내 자산 묶음 안은 자산 장부부터 정해진 순서로
  var _sg36 = window.ppxSetGroups; window.ppxSetGroups = function () { var r = _sg36.apply(this, arguments); try { var d = document.querySelector('#sheet details[data-sgk="asset"] .list'), g = SG.filter(function (x) { return x[0] === "asset"; })[0]; if (d && g) [].slice.call(d.children).sort(function (a, b) { return g[2].indexOf(sgKey(a)) - g[2].indexOf(sgKey(b)); }).forEach(function (el) { d.appendChild(el); }); } catch (e) {} return r; };
  // ═══ 루프 37 (v484): 점검 (새 기능 안내, 설정 묶음, 문구)
  // ① 새 기능 안내: 설정 속 기능은 "열기 ›"로 (undefined 대신)
  ["flow", "inc", "mrev", "newf"].forEach(function (k) { TABN[k] = "열기"; });
  // ② 통장 쪼개기, 적금 계산기, 저축률 목표도 내 자산 묶음으로
  (function () { var mv = ["px:svgoal", "px:saving", "px:acct"]; SG.forEach(function (g) { if (g[0] !== "asset") g[2] = g[2].filter(function (k) { return mv.indexOf(k) < 0; }); }); var a = SG.filter(function (g) { return g[0] === "asset"; })[0]; if (a) mv.forEach(function (k) { if (a[2].indexOf(k) < 0) a[2].push(k); }); })();
  // ③ 한 화면에서 모든 잔고 한 번에 고치기 (매달 1분 정리)
  RXK.nwall = function () {
    var o = nwLoad(); if (!o.acc.length) { RXK.nw(); return; }
    sheet('<div class="title" style="font-size:20px">✍️ 잔고 한 번에 고치기</div><p class="px-sub">바뀐 것만 고치고 저장해요. 비워 두면 그대로예요</p><div class="px-bgr">' + o.acc.map(function (x) { var k = nwK(x.k); return "<label>" + k[1] + " " + esc(x.n) + '</label><input class="px-in nwa" data-id="' + x.id + '" inputmode="numeric" placeholder="' + num(x.v || 0) + '" style="margin:0">'; }).join("") + "</div>" +
      '<button class="px-primary" data-px="nwallsave" style="margin-top:14px">저장</button>' + rxBtn("nw", null, "돌아가기", "px-ghost"));
    document.querySelectorAll(".nwa").forEach(function (e) { e.addEventListener("input", function () { var n = parseWon(e.value); e.value = n ? num(n) : ""; }); });
  };
  RXK.nwallsave = function () {
    var o = nwLoad(), t0 = nwSum(o), n = 0; document.querySelectorAll(".nwa").forEach(function (e) { var v = parseWon(e.value); if (!e.value.trim()) return; o.acc.forEach(function (a) { if (a.id === e.getAttribute("data-id")) { a.v = Math.min(v || 0, 99999999999); a.at = TODAY; n++; } }); });
    o.at = TODAY; nwSnap(o); nwSave(o); RXK.nw(); renderApp(); var d = nwSum(o) - t0; toast(n ? "🏦 " + n + "개 고쳤어요. 순자산 " + (d ? nwSgn(d) : "그대로") : "🏦 그대로 두었어요. 이번 달 확인 끝!");
  };
  var _nw37 = RXK.nw; RXK.nw = function () { _nw37(); var o = nwLoad(), x = document.querySelector('#sheet [data-px="nwcopy"]'); if (o.acc.length > 1 && x) { x.insertAdjacentHTML("beforebegin", '<button data-px="nwall">✍️ 한 번에 고치기</button>'); var ad = document.querySelector('#sheet [data-px="nwadd"]'); if (ad) ad.textContent = "＋ 추가"; } };
  rxLoop("v484", "🔧 새 기능 점검", [["🆕", "새 기능 안내에서 설정 속 기능 옆에 열기 표시", "newf"], ["🗂️", "설정에 들어오고 나가는 돈 묶음 (나갈 돈, 들어온 돈, 고지서, 통장 쪼개기, 적금 계산기)", "set"], ["📝", "들어온 돈: 적금, 청약, 투자로 나간 고정비를 남긴 돈으로 친다는 설명을 바로잡았어요", "inc"], ["🌙", "새 시트를 다크 모드, 360px 큰 글씨로 점검", "flow"], ["🆕", "새 기능 안내에 이번 10루프 묶음", "newf"]]);
  // ═══ 루프 38 (v485): 📒 지난달 결산 (들어온 돈, 쓴 돈, 다음 달 한 가지)
  function mrYm() { return blYm(+TODAY.slice(8) <= 10 ? -1 : 0); }
  RXK.mrev = function (ym) {
    ym = ym || mrYm(); var y = +ym.slice(0, 4), m = +ym.slice(5, 7), s = monthStats(ENTRIES, y, m, TODAY, SET, CARDS), pv = monthStats(ENTRIES, m === 1 ? y - 1 : y, m === 1 ? 12 : m - 1, TODAY, SET, CARDS);
    var tinRec = inSum(ym), tin = tinRec || (ym <= TODAY.slice(0, 7) ? pdInc() : 0), out = inOut(ym), r = tin > 0 ? Math.round((tin - out) / tin * 100) : null, g = svGoal(), nw = nwLoad(), h = nw.h || {}, nA = h[ym], nB = h[blShift(ym, -1)], B = blLoad()[ym], cur = ym === TODAY.slice(0, 7);
    var cats = (s.categories || []).filter(function (c) { return c.amount > 0; }).sort(function (a, b) { return b.amount - a.amount; }).slice(0, 3), pc = {}; (pv.categories || []).forEach(function (c) { pc[c.name] = c.amount; });
    var bud = s.budget ? Math.max(0, s.avail != null ? s.avail : s.budget) : 0, live = s.variable || 0, fxL = (s.fixed || []).filter(function (f) { return !f.sav; }), svL = (s.fixed || []).filter(function (f) { return f.sav; }), fxOut = function (f) { return cur ? (f.ok ? f.amount : Math.min(f.amount, f.memo || 0)) : f.paid || 0; }, fxPaid = fxL.reduce(function (a, f) { return a + fxOut(f); }, 0), svPaid = svL.reduce(function (a, f) { return a + fxOut(f); }, 0),   /* 🩹 v509: 이번 달은 실제로 나간 만큼만 */ row = function (ic, t, v, sub) { return '<div class="px-wl"><span>' + ic + "</span><div><b>" + t + "</b>" + (sub ? "<small>" + sub + "</small>" : "") + "</div><em>" + v + "</em></div>"; };
    var acts = [];
    if (bud && live > bud) { var ovr = live - bud, dayB = bud / (s.days || 30), cp = cutPick((s.categories || []).filter(function (c) { return c.amount > 0; }).sort(function (a, b) { return b.amount - a.amount; }).map(function (c) { return c.name; }), ym + "-01", ym + "-31");
      acts.push(["🎯", ovr <= Math.max(dayB, 5000) ? "생활비가 한도보다 " + wonS(ovr) + "원, 조금 넘었어요. " + (cur ? "남은 날 중 하루만 덜 쓰면 메워져요" : "하루 몫도 안 되는 돈이에요") : "생활비가 한도보다 " + wonS(ovr) + "원 넘었어요. " + (cp ? cp + "부터 한 주에 한 번만 줄여 봐요" : "자주 사는 것 중 하나를 한 주에 한 번만 줄여 봐요")]); }
    if (r != null && r < g) acts.push(["🐷", "저축률 " + r + "%, 목표 " + g + "%. 월급날 저축부터 " + wonS(Math.ceil(tin * (g - r) / 100)) + "원 먼저 떼어 둬요"]);
    if (!tin) acts.push(["💰", "들어온 돈을 적으면 진짜 저축률이 보여요"]);
    if (!acts.length) acts.push(["🌱", "잘하고 있어요. 이번 달도 같은 리듬으로!"]);
    sheet('<div class="title" style="font-size:20px">📒 ' + m + "월 결산" + (cur ? " (진행 중)" : "") + '</div><p class="px-sub">한 달에 한 번, 돈이 어디로 갔는지 한 장으로 봐요</p>' +
      '<div class="px-xbtns" style="margin-top:0">' + rxBtn("mrev", blShift(ym, -1), "‹ " + +blShift(ym, -1).slice(5) + "월") + (cur ? "" : rxBtn("mrev", blShift(ym, 1), +blShift(ym, 1).slice(5) + "월 ›")) + "</div>" +
      '<div class="px-wsum" style="margin-top:12px"><div><small>들어온 돈' + (tin && !tinRec ? " (내 정보 실수령)" : "") + '</small><b>' + (tin ? wonS(tin) + "원" : '<button class="px-link" data-px="inc" style="padding:0;font-size:15px">적기 ›</button>') + '</b></div><div><small>쓴 돈</small><b>' + short(out) + '원</b></div><div><small>저축률</small><b>' + (r != null ? r + "%" : '<small style="font-size:12px;color:var(--text3)">들어온 돈을 적으면</small>') + "</b></div></div>" +
      row("💳", "생활비", won(live), bud ? "한도 " + wonS(bud) + "원 (예산에서 고정비 뺀 돈), " + (live <= bud ? wonS(bud - live) + (cur ? "원 남았어요" : "원 남김 👏") : wonS(live - bud) + "원 넘음") : cur ? '예산 없음, <button class="px-link" data-act="settings" style="padding:0">정하기 ›</button>' : "예산 없음") +
      (fxPaid ? row("📌", "고정비", won(fxPaid), fxL.length + "개" + (cur && fxPaid < (s.fixedSpend || 0) ? ", 남은 " + wonS((s.fixedSpend || 0) - fxPaid) + "원 예정" : "")) : "") +
      (svPaid ? row("🐷", "저축 이체", won(svPaid), svL.map(function (f) { return esc(f.name); }).slice(0, 3).join(", ") + ", 쓴 돈이 아니라 모은 돈") : "") +
      (B ? row("🧾", "고지서", won(blTot(B)), "관리비, 전기, 가스, 수도") : "") +
      (nA != null ? row("🏦", "순자산", won(nA), nB != null ? (nA === nB ? "지난달과 같아요" : "지난달보다 " + wonS(Math.abs(nA - nB)) + (nA > nB ? "원 늘었어요" : "원 줄었어요")) : "") : "") +
      row("🌱", "무지출 날", s.noSpend + "일", "") +
      (cats.length ? '<div class="px-fl" style="margin-top:14px">많이 쓴 카테고리</div>' + cats.map(function (c) { var d = pc[c.name] != null ? c.amount - pc[c.name] : null; return row(icon(c.name), esc(c.name), wonS(c.amount) + "원", d == null || /^(선물|경조사|부모님|가족|축의금|조의금|의료|병원|약국|건강)$/.test(c.name) ? "" : d === 0 ? "지난달과 같아요" : "지난달보다 " + wonS(Math.abs(d)) + (d > 0 ? "원 더" : "원 덜")); }).join("") : "") +
      '<div class="px-fl" style="margin-top:14px">' + (cur ? "남은 날 할 일" : "다음 달 한 가지") + "</div>" + acts.slice(0, 2).map(function (a) { return '<div class="px-xsub" style="margin-top:6px;color:var(--text)">' + a[0] + " " + a[1] + "</div>"; }).join("") +
      '<button class="px-link" data-px="mrcopy" data-v="' + ym + '" style="margin-top:12px">📋 결산 복사</button>' + closeBtn());
  };
  RXK.mrcopy = function (ym) { var el = document.getElementById("sheet"); if (!el) return; var t = el.innerText.replace(/‹[^\n]*\n|📋 결산 복사|닫기/g, "").replace(/\n{2,}/g, "\n").trim(); try { navigator.clipboard.writeText(t); toast("📋 복사했어요"); } catch (e) { toast("복사가 안 되는 브라우저예요"); } };
  // 새 달 체크업: "지난달 보기"가 분석 탭 대신 결산 한 장으로, 잔고 옮겨 적기 단계 추가
  RXK.mcgo = function () { RXK.mrev(blYm(-1)); };
  var _mc38 = RXH.mcheck; RXH.mcheck = function (s) { var h = _mc38(s); return h ? h.replace("① 분석 탭에서 지난달 돌아보기", "① 지난달 결산 한 장 보기").replace("지난달 보기", "📒 지난달 결산") : h; };
  // 설정 줄, 분석 탭 맨 아래 바로가기, 검색
  RXS.push(function () { var ym = mrYm(); return '<button class="rowbtn" data-px="mrev">📒 ' + (+ym.slice(5, 7)) + "월 결산" + (ym === TODAY.slice(0, 7) ? " (진행 중)" : "") + "</button>"; });
  (function () { var a = SG.filter(function (g) { return g[0] === "asset"; })[0]; if (a) a[2].unshift("px:mrev"); })();
  ["결산", "리뷰", "돌아보기", "월말", "정산"].forEach(function (k) { SS_AL[k] = (SS_AL[k] || []).concat(["결산"]); });
  RXK.mkprev = function () { if (st.mk > 0) { st.mk--; st.sel = null; renderApp(); scrollTo(0, 0); toast("📅 " + (MK[st.mk] % 12 + 1) + "월로 왔어요"); } };
  RXA.push(function (s) { if (!s || !s.isCurrent) return ""; var ym = mrYm(); return '<button class="px-more" data-px="mrev" data-v="' + ym + '" style="margin-top:4px">📒 ' + +ym.slice(5) + "월 결산 한 장으로 보기</button>"; });
  RXA.push(function () { return st.mk > 0 ? '<button class="px-more" data-px="mkprev" style="margin-top:4px">◀ ' + (MK[st.mk - 1] % 12 + 1) + "월 분석 보기</button>" : ""; });
  rxLoop("v485", "📒 지난달 결산", [["📒", "설정 > 지난달 결산: 들어온 돈, 쓴 돈, 저축률을 한 장으로", "mrev"], ["💳", "생활비가 예산 안이었는지, 얼마 남겼는지", "mrev"], ["🍩", "많이 쓴 카테고리 3개와 지난달 대비", "mrev"], ["🌱", "무지출 날 수, 고지서 합계", "mrev"], ["🎯", "다음 달 할 한 가지를 내 숫자에 맞춰 골라 줘요", "mrev"], ["‹", "달을 앞뒤로 넘겨 보기", "mrev"], ["📋", "결산 복사", "mrev"], ["🗒️", "새 달 체크업의 지난달 보기가 결산 한 장으로", "home"], ["📊", "분석 탭 아래에 결산 바로가기", "analysis"], ["🔍", "설정 찾기: 결산, 리뷰, 돌아보기, 월말", "mrev"]]);
  // ═══ 루프 39 (v486): 🔮 미래 대비 점검 (5가지 신호등, 1년 뒤 내 돈, 월급이 끊기면 몇 달)
  function fuBurn() { var v = []; for (var i = 1; i <= 3; i++) { var o = inOut(blYm(-i)); if (o > 0) v.push(o); } return v.length ? v.reduce(function (a, b) { return a + b; }, 0) / v.length : nwNeed(); }
  function fuRate() { var v = []; for (var i = 1; i <= 3; i++) { var r = inRate(blYm(-i)); if (r != null) v.push(r); } return v.length ? Math.round(v.reduce(function (a, b) { return a + b; }, 0) / v.length) : null; }
  function fuChecks() {
    var nw = nwLoad(), liq = nwLiq(nw), burn = fuBurn(), inc = pdInc() || (function () { var v = []; for (var i = 1; i <= 3; i++) { var t = inSum(blYm(-i)); if (t) v.push(t); } return v.length ? v.reduce(function (a, b) { return a + b; }, 0) / v.length : 0; })();
    var mo = burn > 0 && nw.acc.length ? liq / burn : null, an = anLoad(), pm = dbLoans().reduce(function (a, x) { return a + (x.p || 0); }, 0), r = fuRate(), g = svGoal(), pen = nw.acc.some(function (x) { return x.k === "pen" && x.v > 0; });
    return [
      ["🛟", "비상금", mo == null ? 0 : mo >= 3 ? 2 : mo >= 1 ? 1 : 0, mo == null ? "자산 장부에 통장을 적으면 계산돼요" : "통장과 적금이 쓰는 돈의 " + mo.toFixed(1) + "달치예요. 3달치면 초록", mo == null ? "nw" : "nw"],
      ["🧺", "1년에 한 번 나가는 돈", an.length >= 2 ? 2 : an.length ? 1 : 0, an.length ? an.length + "개 적어 뒀어요. 한 달에 " + wonS(Math.ceil(an.reduce(function (a, x) { return a + x.amt; }, 0) / 12)) + "원씩 모아 두면 돼요" : "명절, 자동차세, 연회비를 적어 두면 그달이 안 무너져요", "annual"],
      ["💳", "빚 부담", !dbLoans().length ? 2 : !inc ? 1 : pm / inc <= 0.2 ? 2 : pm / inc <= 0.4 ? 1 : 0, !dbLoans().length ? "적어 둔 빚이 없어요" : inc && pm ? "월급의 " + Math.round(pm / inc * 100) + "%를 갚는 데 써요. 20% 아래면 초록" : "대출에 매달 갚는 돈을 적어 주세요", "debt"],
      ["🐷", "저축률", r == null ? 0 : r >= g ? 2 : r >= g / 2 ? 1 : 0, r == null ? "들어온 돈을 적으면 계산돼요" : "최근 3달 평균 " + r + "%, 목표 " + g + "%", "inc"],
      ["🧓", "노후, 내 집 준비", pen ? 2 : 0, pen ? "연금이나 청약을 시작했어요" : "청약, 연금저축은 일찍 시작할수록 유리해요. 작게라도 시작해요", pen ? "nw" : "nwadd"]
    ];
  }
  try { var fuc = document.createElement("style"); fuc.textContent = ".px-fu{display:flex;align-items:center;gap:10px;width:100%;text-align:left;font:inherit;color:inherit;background:none;border:0;border-bottom:1px solid var(--line);padding:12px 0}.px-fu>i{width:14px;height:14px;border-radius:7px;flex:none}.px-fu>span{font-size:20px;flex:none}.px-fu>div{flex:1;min-width:0}.px-fu>div b{display:block;font-size:15px}.px-fu>div small{display:block;font-size:12.5px;color:var(--text2);margin-top:2px;line-height:1.4}.px-fu>em{font-style:normal;color:var(--text3);flex:none}.px-fusc{display:flex;align-items:baseline;gap:8px;margin:6px 0 2px}.px-fusc b{font-size:34px;font-weight:800}.px-fusc small{font-size:14px;color:var(--text2)}"; document.head.appendChild(fuc); } catch (e) {}
  var FUC = ["#ef4444", "#f59e0b", "#22c55e"];
  function fuScore(C) { return Math.round(C.reduce(function (a, c) { return a + c[2]; }, 0) / (C.length * 2) * 100); }
  RXK.future = function () {
    var C = fuChecks(), sc = fuScore(C), nw = nwLoad(), t = nwSum(nw), burn = fuBurn(), liq = nwLiq(nw), r = fuRate(), inc = pdInc();
    var save = r != null && inc ? inc * r / 100 : null, an = anLoad().reduce(function (a, x) { return a + x.amt; }, 0);
    sheet('<div class="title" style="font-size:20px">🔮 미래 대비 점검</div><p class="px-sub">지금 쓰는 돈 말고, 앞으로 생길 일에 얼마나 준비됐는지 다섯 가지로 봐요</p>' +
      '<div class="px-fusc"><b>' + sc + '점</b><small>' + (sc >= 80 ? "아주 든든해요 💪" : sc >= 50 ? "기본은 갖췄어요. 노란 불부터 초록으로" : "하나씩 채워 가요. 빨간 불 하나만 고쳐도 크게 달라져요") + "</small></div>" +
      C.map(function (c) { return '<button class="px-fu" data-px="' + c[4] + '"><i style="background:' + FUC[c[2]] + '"></i><span>' + c[0] + "</span><div><b>" + c[1] + "</b><small>" + c[3] + "</small></div><em>›</em></button>"; }).join("") +
      (nw.acc.length && burn ? '<div class="px-fl" style="margin-top:16px">월급이 갑자기 끊기면</div><div class="px-xsub" style="margin-top:4px;color:var(--text)">🧯 지금 통장과 적금(' + wonS(liq) + "원)으로 <b>" + (liq / burn).toFixed(1) + "달</b> 버텨요 (한 달 " + wonS(burn) + "원 쓰는 기준). 고정비만 남기면 더 오래 버틸 수 있어요</div>" : "") +
      (nw.acc.length && save != null ? '<div class="px-fl" style="margin-top:14px">이 속도로 1년 뒤</div><div class="px-xsub" style="margin-top:4px;color:var(--text)">📈 한 달 ' + wonS(save) + "원씩 남기면 1년 뒤 순자산은 <b>" + wonS(t + save * 12 - an) + "원</b>쯤이에요" + (an ? ". 1년에 한 번 나가는 돈 " + wonS(an) + "원을 뺀 숫자예요" : "") + "</div>" : "") +
      '<div class="px-xsub" style="margin-top:12px">어림한 숫자예요. 줄을 누르면 고칠 곳으로 가요</div>' + closeBtn());
  };
  // 설정 줄, 분석 카드, 검색
  // ═══ 루프 40 (v487): 점검 (분석 바로가기, 설정 새 묶음 표시, 결산 위치)
  // ① 분석 위 바로가기 칩에 자산관리 카드들
  JUMPS.push(["💰 수입", "들어온 돈 대비"], ["💳 카드값", "다가오는 카드값"]);
  // ② 설정의 새 묶음에 "새로" 표시 (한 번 열어 보면 사라져요)
  var _sg40 = window.ppxSetGroups; window.ppxSetGroups = function () { var r = _sg40.apply(this, arguments); try { var d = document.querySelector('#sheet details[data-sgk="asset"]'); if (d && LS.get("pp-sg-asset-seen") !== "1") { var s = d.querySelector("summary span"); if (s && !s.querySelector(".px-newb")) s.insertAdjacentHTML("beforeend", ' <i class="px-newb">새로</i>'); d.addEventListener("toggle", function () { if (d.open) { LS.set("pp-sg-asset-seen", "1"); var b = d.querySelector(".px-newb"); if (b) b.remove(); } }); } } catch (e) {} return r; };
  try { var c40 = document.createElement("style"); c40.textContent = ".px-newb{font-style:normal;font-size:11px;font-weight:800;color:#fff;background:#ef4444;border-radius:999px;padding:2px 7px;margin-left:4px;vertical-align:2px}"; document.head.appendChild(c40); } catch (e) {}

  // ═══ 루프 41 (v487): 하단 탭 메뉴가 화면 중간에 떠 있던 것 (iOS 홈 화면 앱)
  // iOS가 키보드를 닫은 뒤 등에 화면 높이를 작게 기억하면 bottom:0 메뉴가 위로 떠요 → 화면 전체 높이(100lvh) 기준으로 위에서부터 자리를 잡아요
  // v488: 100lvh 기준 자리 잡기는 iOS에서 너무 아래로 내려가서 되돌렸어요. 화면 높이를 다시 재게 하는 것만 남겨요
  function navH() { var n = document.getElementById("tabs"); if (n && n.offsetHeight) document.documentElement.style.setProperty("--nav-h", n.offsetHeight + "px"); }
  function vpReset() { setTimeout(function () { navH(); window.scrollTo(window.scrollX, window.scrollY); }, 80); setTimeout(function () { navH(); window.scrollTo(window.scrollX, window.scrollY); }, 450); }
  window.addEventListener("resize", vpReset); window.addEventListener("orientationchange", vpReset); document.addEventListener("focusout", vpReset);
  if (window.visualViewport) visualViewport.addEventListener("resize", vpReset);
  document.addEventListener("visibilitychange", function () { if (!document.hidden) vpReset(); });
  setTimeout(navH, 300);
  rxLoop("v487", "🧹 정리와 하단 메뉴", [["📌", "홈 화면 앱에서 맨 아래로 내리면 하단 메뉴가 중간에 떠 있던 것을 화면 맨 아래에 고정", "home"], ["🧹", "자산 장부, 순자산, 빚 졸업 계획, 미래 대비 점검을 뺐어요", "set"], ["🗂️", "설정 묶음 이름을 들어오고 나가는 돈으로", "set"], ["🏷️", "설정의 새 묶음에 새로 표시, 한 번 열면 사라져요", "set"], ["📊", "분석 위 바로가기에 수입, 카드값", "analysis"]]);

  // ═══ 루프 42 (v488): 하단 메뉴 위치 바로잡기 (원래 자리 그대로, 떠 있을 때만 끌어내려요)
  function navFix() {
    var n = document.getElementById("tabs"), vv = window.visualViewport; if (!n || !vv) return;
    var a = document.activeElement; if (a && /INPUT|TEXTAREA|SELECT/.test(a.tagName)) { n.style.transform = ""; return; }
    n.style.transform = ""; var r = n.getBoundingClientRect(), bp = parseFloat(getComputedStyle(n).bottom) || 0, d = Math.round(vv.height + vv.offsetTop - (r.bottom + bp));
    if (d > 40 && d < 600) n.style.transform = "translateY(" + d + "px)";
  }
  var nfT = 0; function navFixSoon() { clearTimeout(nfT); nfT = setTimeout(navFix, 120); }
  window.addEventListener("scroll", navFixSoon, { passive: true }); window.addEventListener("resize", navFixSoon); document.addEventListener("focusout", function () { setTimeout(navFix, 500); });
  if (window.visualViewport) { visualViewport.addEventListener("resize", navFixSoon); visualViewport.addEventListener("scroll", navFixSoon); }
  rxLoop("v488", "📌 하단 메뉴 위치", [["📌", "하단 메뉴가 너무 아래로 붙던 것을 원래 자리로 되돌렸어요", "home"], ["🧲", "화면 중간에 떠 있을 때만 화면 아래로 끌어내려요", "home"]]);
  rxLoop("v489", "💰 돈 계산 바로잡기", [["🐷", "이름에 적금, 저축, 청약, 투자가 들어간 고정비는 이체 표시가 없어도 저축으로 따로 쳐요", "home"], ["🧮", "홈의 이번 달 지출이 적금 제외라는 설명대로 적금을 빼고 계산", "home"], ["⚖️", "분석 고정비 몫에서 적금을 빼요 (적금은 짐이 아니라 저축)", "analysis"], ["📌", "새로운 발견의 고정비 1년 합계에서도 적금 제외", "analysis"], ["🔢", "문장 속 만원 아래 금액은 2.5천원 대신 2,500원으로", "home"], ["⚠️", "오늘 경고 문구를 쉬운 말로: 오늘까지 쓰기 딱 좋은 만큼보다 얼마 더 썼는지, 100원 단위로", "home"], ["💬", "예산 막대 눈금 설명도 쉬운 말로", "home"], ["📆", "예산 추천의 3달 평균을 천원 단위로 반올림", "analysis"], ["📅", "작년 이맘때와 거의 차이가 없으면 거의 같아요로", "analysis"], ["🧹", "결제수단 카드에서 이번 달 분석과 겹치는 1만원 미만 결제 줄을 뺐어요", "analysis"]]);
  // ═══ 루프 43 (v490): 💼 연봉 실수령 계산기 (4대보험, 소득세 어림)
  // 2026년 어림: 국민연금 4.75% (상한 월 637만), 건강보험 3.595%, 장기요양 = 건보료 × 13.14%, 고용보험 0.9%. 소득세는 연말정산 식을 1인 가구 기준으로 어림
  function nsTax(G, ins) {
    var d = G <= 5e6 ? G * 0.7 : G <= 15e6 ? 3.5e6 + (G - 5e6) * 0.4 : G <= 45e6 ? 7.5e6 + (G - 15e6) * 0.15 : G <= 1e8 ? 12e6 + (G - 45e6) * 0.05 : 14.75e6 + (G - 1e8) * 0.02; d = Math.min(d, 2e7);
    var base = Math.max(0, G - d - 1.5e6 - ins), B = [[14e6, 0.06, 0], [5e7, 0.15, 1.26e6], [8.8e7, 0.24, 5.76e6], [1.5e8, 0.35, 15.44e6], [3e8, 0.38, 19.94e6], [5e8, 0.4, 25.94e6], [1e9, 0.42, 35.94e6], [Infinity, 0.45, 65.94e6]], t = 0;
    for (var i = 0; i < B.length; i++) if (base <= B[i][0]) { t = base * B[i][1] - B[i][2]; break; }
    var cr = t <= 1.3e6 ? t * 0.55 : 715000 + (t - 1.3e6) * 0.3, lim = G <= 33e6 ? 740000 : G <= 7e7 ? Math.max(660000, 740000 - (G - 33e6) * 0.008) : G <= 1.2e8 ? Math.max(500000, 660000 - (G - 7e7) / 2) : Math.max(200000, 500000 - (G - 1.2e8) / 2);
    var tax = Math.max(0, t - Math.min(cr, lim) - 130000); return Math.round(tax * 1.1);
  }
  function nsCalc(year, free) {
    var G = Math.max(0, year - free * 12), m = G / 12, np = Math.round(Math.min(Math.max(m, 400000), 6370000) * 0.0475), hi = Math.round(m * 0.03595), lt = Math.round(hi * 0.1314), ei = Math.round(m * 0.009);
    var tax = Math.round(nsTax(G, (np + hi + lt + ei) * 12) / 120) * 10; lt = Math.round(lt / 10) * 10; hi = Math.round(hi / 10) * 10; var net = Math.round(year / 12) - np - hi - lt - ei - tax;
    return { g: Math.round(year / 12), np: np, hi: hi, lt: lt, ei: ei, tax: tax, net: net };
  }
  RXK.netpay = function () {
    var T = ls("pp-ystax", {}) || {}, y0 = T.gross || 0;
    sheet('<div class="title" style="font-size:20px">💼 연봉 실수령 계산기</div><p class="px-sub">세전 연봉을 넣으면 한 달에 통장에 들어오는 돈을 어림해요</p>' +
      '<div class="px-fl">세전 연봉</div><input class="px-in" id="nsY" inputmode="numeric" placeholder="예: 36,000,000" value="' + (y0 ? num(y0) : "") + '"><div class="px-seg2" id="nsQ">' + [30e6, 36e6, 42e6, 50e6].map(function (v) { return '<button data-px="nsq" data-v="' + v + '">' + num(v / 1e4) + "만</button>"; }).join("") + "</div>" +
      '<label class="px-chk" style="display:flex;align-items:center;gap:8px;margin:10px 0 0;font-size:14px"><input type="checkbox" id="nsF" checked> 식대 비과세 월 20만원 포함</label>' +
      '<div id="nsOut" style="margin-top:12px"></div><div class="px-xsub" style="margin-top:10px">2026년 요율로 1인 가구(부양가족 없음)를 어림했어요. 회사 급여명세서와 몇 만원 다를 수 있어요</div>' + closeBtn());
    var Y = document.getElementById("nsY"), F = document.getElementById("nsF"); Y.addEventListener("input", function () { var n = parseWon(Y.value); Y.value = n ? num(n) : ""; nsPaint(); }); F.addEventListener("change", nsPaint); nsPaint();
  };
  RXK.nsq = function (v) { var Y = document.getElementById("nsY"); if (Y) { Y.value = num(+v); nsPaint(); } };
  function nsPaint() {
    var o = document.getElementById("nsOut"); if (!o) return; var y = parseWon((document.getElementById("nsY") || {}).value), f = (document.getElementById("nsF") || {}).checked ? 200000 : 0;
    if (!(y >= 1e6)) { o.innerHTML = '<div class="px-xsub">연봉을 넣으면 바로 계산해요</div>'; return; }
    var r = nsCalc(y, f), up = nsCalc(y * 1.05, f), row = function (a, b, c) { return '<div class="px-xrow"><span>' + a + (c ? "<small>" + c + "</small>" : "") + "</span><b>" + b + "</b></div>"; }, ded = r.g - r.net;
    o.innerHTML = '<div class="px-wsum"><div><small>한 달 실수령</small><b style="color:var(--accent-ink)">' + won(r.net) + "</b></div><div><small>1년이면</small><b>" + wonS(r.net * 12) + "원</b></div></div>" +
      row("세전 월급", won(r.g)) + row("🧓 국민연금", "-" + won(r.np), "4.75%, 나중에 연금으로 돌아와요") + row("🏥 건강보험", "-" + won(r.hi), "3.595%") + row("🤲 장기요양", "-" + won(r.lt), "건강보험료의 13.14%") + row("💼 고용보험", "-" + won(r.ei), "0.9%") + row("🧾 소득세, 지방세", "-" + won(r.tax), "1인 가구 어림") +
      '<div class="px-xsub" style="margin-top:8px">세전의 ' + Math.round(ded / r.g * 100) + "%(" + wonS(ded) + "원)가 빠져요. 연봉이 5% 오르면 실수령은 한 달 " + wonS(up.net - r.net) + "원 늘어요</div>" +
      '<div class="px-xbtns">' + rxBtn("nsset", r.net, "💸 이 금액을 내 월급으로", "pri") + "</div>";
  }
  RXK.nsset = function (v) { var P = pdLoad(); P.inc = +v; pdSave(P); var T = ls("pp-ystax", {}) || {}, y = parseWon((document.getElementById("nsY") || {}).value); if (y) { T.gross = y; lsSet("pp-ystax", T); } toast("💸 월급을 " + won(+v) + "으로 적었어요"); renderApp(); };
  RXS.push(function () { return '<button class="rowbtn" data-px="netpay">💼 연봉 실수령 계산기</button>'; });
  (function () { var a = SG.filter(function (g) { return g[0] === "asset"; })[0]; if (a) a[2].push("px:netpay"); })();
  ["실수령", "세후", "연봉", "월급 계산", "4대보험", "세금", "국민연금", "건강보험"].forEach(function (k) { SS_AL[k] = (SS_AL[k] || []).concat(["실수령"]); });
  TABN.netpay = "열기";

  rxLoop("v490", "💼 연봉 실수령 계산기", [["💼", "설정 > 연봉 실수령 계산기: 세전 연봉으로 한 달 실수령 어림", "netpay"], ["🧓", "국민연금, 건강보험, 장기요양, 고용보험을 2026년 요율로 하나씩", "netpay"], ["🧾", "소득세, 지방세를 연말정산 식으로 어림 (1인 가구)", "netpay"], ["🍱", "식대 비과세 월 20만원 넣고 빼기", "netpay"], ["📈", "연봉이 5% 오르면 실수령이 한 달 얼마 느는지", "netpay"], ["💸", "계산한 실수령을 버튼 하나로 내 월급으로", "netpay"], ["🚦", "연말정산 신호등에 적은 연봉을 그대로 불러와요", "netpay"], ["🔍", "설정 찾기: 실수령, 세후, 연봉, 4대보험", "netpay"]]);
  // ═══ 루프 44 (v491): 분석 탭을 핵심만 먼저 (나머지는 접어 두기)
  var AN_CORE = ["지출", "이번 달 분석", "이번 달 더 깊이 보기", "누적 지출", "일별 지출", "카테고리", "요일별 평균"];
  function anFold() {
    if (st.tab !== "analysis") return; var pg = document.querySelector("#app .pg"); if (!pg || pg.querySelector("#pxAnMore")) return;
    var kids = [].slice.call(pg.children), lastCore = -1;
    kids.forEach(function (c, i) { var t = (c.innerText || "").split("\n")[0]; if (c.classList.contains("card") && AN_CORE.some(function (k) { return t.indexOf(k) >= 0; })) lastCore = i; });
    if (lastCore < 0) return; var fin = pg.querySelector(".card.px-fin"); if (fin && kids.indexOf(fin) < lastCore) { kids[lastCore].after(fin); kids = [].slice.call(pg.children); lastCore = kids.indexOf(fin); }
    var rest = kids.slice(lastCore + 1).filter(function (c) { return !c.id || c.id !== "pxJump"; }); if (rest.length < 4) return;
    var open = LS.get("pp-anmore") === "1", names = rest.filter(function (c) { return c.classList.contains("card"); }).map(function (c) { return (c.innerText || "").split("\n")[0].replace(/^[^\s가-힣0-9]+\s*/, "").slice(0, 12); }).filter(Boolean);
    rest.forEach(function (c) { c.classList.toggle("px-anh", !open); });
    var b = document.createElement("button"); b.id = "pxAnMore"; b.className = "px-more"; b.setAttribute("data-px", "anmore");
    b.innerHTML = open ? "접기 ▲" : "📂 분석 카드 " + names.length + "개 더 보기<small>" + esc(names.slice(0, 3).join(", ")) + " 외</small>";
    if (open) pg.appendChild(b); else rest[0].before(b);
  }
  RXK.anmore = function () { var open = LS.get("pp-anmore") === "1"; LS.set("pp-anmore", open ? "0" : "1"); var y = window.scrollY; renderApp(); if (open) { var b = document.getElementById("pxAnMore"); if (b) b.scrollIntoView({ block: "center" }); } else window.scrollTo(0, y); };
  var _aj44 = RXK.anjump; RXK.anjump = function (v, b) { if (document.querySelector("#app .px-anh") && LS.get("pp-anmore") !== "1") { LS.set("pp-anmore", "1"); renderApp(); setTimeout(function () { _aj44(v, b); }, 60); return; } return _aj44(v, b); };
  try { var c44 = document.createElement("style"); c44.textContent = ".px-anh{display:none!important}#pxAnMore small{display:block;font-size:12px;font-weight:500;color:var(--text2);margin-top:2px}"; document.head.appendChild(c44); } catch (e) {}
  try { new MutationObserver(function () { try { anFold(); } catch (e) {} }).observe(document.getElementById("app"), { childList: true }); } catch (e) {}
  rxLoop("v491", "📊 분석 탭 핵심만 먼저", [["📊", "분석 탭은 요약, 카테고리, 흐름, 요일처럼 핵심 카드만 먼저 보여요", "analysis"], ["📂", "나머지 20여 개 카드는 분석 카드 더 보기 한 번에 펼쳐요 (어떤 카드가 있는지 미리 보여요)", "analysis"], ["💾", "펼치거나 접은 상태를 기억해요", "analysis"], ["🔖", "위쪽 바로가기 칩을 누르면 접힌 카드도 알아서 펼쳐서 데려가요", "analysis"], ["📘", "오늘의 금융 상식은 핵심 카드 아래로 옮겼어요", "analysis"], ["▲", "다 본 뒤 맨 아래 접기 단추", "analysis"]]);
  // ═══ 루프 45 (v492): 내역 탭 정렬, 필터 요약, 빈 결과 안내
  (function () { var v = LS.get("pp-hsort"); if (v === "amt") st.hsort = "amt"; })();
  RXK.hsort = function (v) { var want = v === "amt" ? "amt" : v === "date" ? "" : st.hsort === "amt" ? "" : "amt"; if (want === (st.hsort || "")) return; st.hsort = want; LS.set("pp-hsort", want || "date"); var y = window.scrollY; renderApp(); var c = document.querySelector("#app .card.hist"); if (c && y > c.getBoundingClientRect().top + window.scrollY - 70) window.scrollTo(0, c.getBoundingClientRect().top + window.scrollY - 70); };
  RXK.hxreset = function () { st.q = ""; st.filter = "all"; st.cat = null; st.sel = null; renderApp(); };
  try { var c45 = document.createElement("style"); c45.textContent = ".hseg{display:flex;gap:2px;padding:3px;margin:2px 0 4px auto;width:max-content;border-radius:10px;background:var(--fill)}.hseg button{border:0;background:transparent;color:var(--text2);font-size:13px;font-weight:600;padding:6px 12px;border-radius:8px}.hseg button.on{background:var(--card);color:var(--text);box-shadow:0 1px 3px rgba(0,0,0,.12)}.hamt .it .a small{display:block;text-align:right;font-size:12px;font-weight:500;color:var(--text3);margin-top:2px}.hamtn{margin:6px 0 4px;padding:9px 12px;border-radius:10px;background:var(--fill);font-size:13px;line-height:1.5;color:var(--text2)}.hamtn b{color:var(--text)}"; document.head.appendChild(c45); } catch (e) {}
  rxLoop("v492", "🧾 내역 탭 정렬과 찾기", [["↕", "내역 목록 위 토글로 날짜순, 금액 큰 순을 바로 바꿔요", "history"], ["💾", "고른 정렬을 기억해요", "history"], ["📅", "금액순에선 줄마다 날짜를 같이 보여요", "history"], ["🎯", "큰 지출 3건이 이번 달의 몇 %인지 알려 줘요", "history"], ["💳", "카드 필터를 고르면 요약 제목도 신용카드로 쓴 돈처럼 바뀌어요", "history"], ["🔍", "검색 중엔 요약이 찾은 결과로 보여요", "history"], ["🙈", "필터나 검색 중엔 의미 없는 하루 평균을 숨겨요", "history"], ["🪙", "하루 평균은 100원 단위 어림으로 깔끔하게", "history"], ["🧹", "결과가 없으면 검색 지우기, 전체 보기 단추", "history"], ["📋", "금액순 목록도 그대로 복사돼요", "history"]]);
  rxLoop("v493", "🏠 홈 숫자 더 또렷하게", [["🪙", "하루에 쓸 수 있는 돈을 100원 단위로 (조금 넉넉히 아끼는 쪽으로 내림)", "home"], ["📉", "예산을 넘게 쓰고 있으면 하루 몫이 처음 얼마에서 얼마로 줄었는지 한 줄로", "home"], ["🗓️", "이번 주 남은 돈, 오늘 마감의 내일 하루 몫도 같은 기준으로", "home"], ["🔁", "매달 나가는 것 같아요 카드가 값이 오른 구독은 최신 금액으로 보여 줘요", "home"], ["😊", "오늘 하루 어땠어요 카드 제목이 두 줄로 깨지지 않게", "home"], ["🆕", "새 기능 안내는 누적 500여 개 대신 이번 업데이트 숫자만", "home"]]);
  // ═══ 루프 46 (v494): 빠른 기록 다듬기
  var _ar46 = amtRead; amtRead = function () {
    _ar46(); var K = document.getElementById("pxAmtK"), A = document.getElementById("pxAmt"), s = window.PP_LAST_S; if (!K || !A || (PXQ.cur && PXQ.cur !== "KRW")) return;
    var v = parseWon(A.value); if (!s || !s.isCurrent || !s.budget || !(s.perDay > 0) || PXQ.day || PXQ.dk || !(v > s.perDay) || v >= 1000000) return;
    var r = Math.round(v / s.perDay * 10) / 10; K.textContent = (K.textContent ? K.textContent + ", " : "") + "하루 몫 " + won(s.perDay) + "의 " + (r >= 10 ? Math.round(r) : r) + "배";
  };
  try { var c46 = document.createElement("style"); c46.textContent = ".px-qrow{border-bottom-color:color-mix(in srgb,var(--accent) 45%,var(--line,#e5e8eb))}.px-qrow:focus-within{border-bottom-color:var(--accent)}#pxAmt:focus,#pxAmt:focus-visible{box-shadow:none!important;background:none!important}.px-qx button.on{background:var(--accent-soft,#e8f3ff);color:var(--accent-ink,#1b64da);box-shadow:inset 0 0 0 1.5px var(--accent)}"; document.head.appendChild(c46); } catch (e) {}
  rxLoop("v494", "⚡ 빠른 기록 덜 막히게", [["🍚", "밥, 장보기, 교통, 병원, 고정비는 3만원이 넘어도 24시간 참아 보기를 묻지 않고 바로 적어요", "home"], ["📅", "어제나 지난 날짜로 적을 땐 참아 보기 없이 바로", "home"], ["🛍️", "쇼핑, 취미처럼 참을 수 있는 지출엔 그대로 물어봐요", "home"], ["📏", "금액을 적으면 하루 몫의 몇 배인지 바로 보여요", "home"], ["🔢", "자주 쓴 금액 칩을 작은 금액부터 순서대로", "home"], ["👆", "고른 금액 칩에 표시가 남아요", "home"], ["🖊️", "금액 칸을 누르면 밑줄만 진해지게 (테두리 두 겹 정리)", "home"]]);
  // ═══ 루프 47 (v495): 챌린지, 오늘은 아직 진행 중
  try { var c47 = document.createElement("style"); c47.textContent = ".chero .cw.zero.today i{background:color-mix(in srgb,var(--accent) 12%,var(--card));color:var(--accent);box-shadow:none;outline:2px dashed var(--accent);outline-offset:-2px}.chero .cw.zero.today span{color:var(--accent)}.chmsg .chtd{display:block;margin-top:4px;font-size:12px;font-weight:500;color:var(--text3)}"; document.head.appendChild(c47); } catch (e) {}
  rxLoop("v495", "🌱 챌린지 오늘은 진행 중", [["⏳", "무지출 동그라미에서 오늘은 점선으로, 오늘 진행 중이라고 보여요", "challenge"], ["🌙", "오늘은 자정까지 0원이면 확정된다는 한 줄", "challenge"], ["📆", "동그라미 아래 날짜를 요일과 날짜로 (12월은 위에 이미 있어서 빼요)", "challenge"]]);
  // ═══ 루프 48 (v496): 위시 탭, 카드 덱 새 옷
  try { var c48 = document.createElement("style"); c48.textContent = ".px-wg .px-h{flex-wrap:wrap;row-gap:2px}.px-wg .px-h small{flex-basis:100%;text-align:left;margin-left:0}"; document.head.appendChild(c48); } catch (e) {}
  rxLoop("v496", "🃏 카드 덱 새 옷, 덜 끼어들게", [["🐷", "저금 카드 덱 이름을 저금통 카드, 운명 카드로 바꿨어요", "home"], ["🎨", "카드 색을 민트와 보라로, 뒷면 그림도 저금통과 별로 새로 그렸어요", "home"], ["✏️", "카드 문구 두 장을 우리 앱 말투로 (주머니 탈탈, 지갑 잠금령)", "home"], ["😴", "무서우니까 나중에를 누르면 6시간 동안 저절로 안 떠요", "home"], ["🏷️", "위시 냉장고 이름표의 D-351이 두 줄로 쪼개지지 않게", "wish"], ["🎯", "워터탱크로 위시 모으기 제목이 옆 글씨에 눌리지 않게", "wish"]]);
  // ═══ 루프 49 (v497): 좁은 화면, 큰 글씨, 다크 모드 점검
  try { var c49 = document.createElement("style"); c49.textContent = ".px-qx{flex-wrap:wrap;overflow:visible;row-gap:6px}#app .card>.title{flex-wrap:wrap;column-gap:8px;row-gap:2px}"; document.head.appendChild(c49); } catch (e) {}
  rxLoop("v497", "🔤 좁은 화면, 큰 글씨, 말투 점검", [["📱", "작은 폰과 큰 글씨에서 자주 쓴 금액 칩이 잘리지 않고 다음 줄로", "home"], ["🏷️", "카드 제목 옆 작은 글씨가 길면 제목을 누르지 않고 아래 줄로 내려가요", "analysis"], ["✏️", "원로를 원으로로 고쳤어요 (소진 예측, 교통비, 중고 가격 제안)", "analysis"], ["🪙", "분석 요약의 하루 평균도 100원 단위로", "analysis"], ["➖", "분석 문장 속 줄표를 쉼표로 바꿔 더 부드럽게", "analysis"]]);
  rxLoop("v498", "💳 카드값 날짜 바로잡기", [["📅", "신용카드 결제일 계산을 실제 카드사 방식으로, 결제일 약 2주 전까지 쓴 돈만 그달에 나가요", "home"], ["🚫", "13일에 긁은 돈이 17일에 빠져나간다던 잘못된 알림이 사라져요 (다음 달 17일로)", "home"], ["⚙️", "설정 > 결제 수단 관리에서 카드값 청구 기준을 14일, 10일, 7일 전, 예전 방식 중에 골라요", "set"], ["⚡", "빠른 기록에서 신용카드를 고르면 이번 지출이 몇 월 며칠 결제일에 나가는지 바로 보여요", "home"], ["🧾", "할부도 같은 기준으로 첫 결제달이 정해져요", "history"]]);
  rxLoop("v499", "👋 처음 쓰는 날 덜 복잡하게", [["🐶", "처음 시작하면 꼬집이 안내만 차례로, 다른 창이 겹쳐 뜨지 않아요", "home"], ["🍽️", "좋아하는 먹거리 질문은 안내가 끝나고 기록이 3건쯤 쌓인 뒤에", "home"], ["🆕", "처음 쓰는 사람에겐 이번 업데이트 배너를 안 보여요", "home"]]);
  rxLoop("v500", "📒 결산 숫자 바로잡기", [["🐷", "결산의 고정비에 섞여 있던 적금을 저축 이체로 따로 보여 줘요 (쓴 돈이 아니라 모은 돈)", "home"], ["🧮", "생활비는 예산이 아니라 고정비를 뺀 한도 기준으로 남은 돈을 계산해요", "home"], ["🧾", "이제 생활비 + 고정비가 쓴 돈과 딱 맞아요", "home"], ["⏳", "진행 중인 달은 남김 대신 남았어요로", "home"]]);
  rxLoop("v501", "🧮 숫자 기준 맞추기", [["🖼️", "월간 리포트 이미지도 생활비를 고정비 뺀 한도와 비교해요", "analysis"], ["🎞️", "올해 돌아보기, 연간 합계의 한 달 평균을 약 몇천 원 단위로 읽기 쉽게", "analysis"], ["🔎", "모든 화면 문구 1,300여 줄에서 깨진 숫자와 어색한 조사를 다시 점검했어요", "home"]]);
  // ═══ 루프 50 (v502): 손가락과 화면 읽기 프로그램을 위해
  try { var c50 = document.createElement("style"); c50.textContent = ".px-seg button,.hseg button,.px-gbtn{position:relative}.px-seg button::before,.hseg button::before{content:\"\";position:absolute;inset:-8px 0}.px-gbtn::before{content:\"\";position:absolute;inset:-7px -2px}"; document.head.appendChild(c50); } catch (e) {}
  function a11y50() {
    document.querySelectorAll("#app .px-seg button[data-px=qday], #app .px-seg button[data-px=qdate]").forEach(function (b) { b.setAttribute("aria-pressed", b.classList.contains("on") ? "true" : "false"); });
    var sh = document.getElementById("sheet"); if (sh) { var t = sh.querySelector(".title"); var nm = t ? (t.innerText || "").replace(/\s+/g, " ").trim().slice(0, 40) : ""; if (nm && sh.getAttribute("aria-label") !== nm) sh.setAttribute("aria-label", nm); }
  }
  try { var mo50 = new MutationObserver(function () { clearTimeout(mo50.t); mo50.t = setTimeout(a11y50, 60); }); ["app", "sheet"].forEach(function (id) { var el = document.getElementById(id); if (el) mo50.observe(el, { childList: true, subtree: id === "sheet" }); }); a11y50(); } catch (e) {}
  rxLoop("v502", "👆 누르기 쉽게, 읽어 주기 쉽게", [["👆", "오늘, 어제, 날짜 고르기 단추와 날짜순, 금액순 토글의 누르는 영역을 넉넉하게", "home"], ["🐷", "저축 목표 세우기 단추도 누르기 쉽게", "home"], ["🔊", "화면 읽기 프로그램이 오늘, 어제 중 무엇이 골라졌는지 알려 줘요", "home"], ["📣", "창이 열리면 그 창 제목을 제대로 읽어 줘요 (예전 창 이름이 남던 것 수리)", "home"]]);
  rxLoop("v503", "🧭 15루프 마무리", [["🆕", "새 기능 안내 제목에서 누적 500여 개 숫자를 빼고 이번 15루프 묶음부터 보여요", "newf"], ["📏", "360px, 390px, 430px 폭에서 다섯 탭 모두 화면 밖으로 삐져나가는 글자가 없는지 다시 확인했어요", "home"]]);
  // ═══ 루프 51 (v504): 내역 상세, 자주 하는 일부터
  if (typeof openDetail === "function") {
    var _od51 = openDetail; openDetail = function (id) {
      _od51(id); var sh = document.getElementById("sheet"); if (!sh) return; var head = sh.querySelector(".dhead"); if (!head) return;
      var ed = sh.querySelector("#edAmt"), edF = ed && ed.closest(".field"), catF = sh.querySelector("[data-c]"); catF = catF && catF.closest(".field");
      var anchor = head; [edF, catF].forEach(function (f) { if (f) { anchor.after(f); anchor = f; } });
      if (edF) { var lb = edF.querySelector("label"); if (lb) lb.textContent = "금액, 날짜, 내용 고치기"; }
      /* 🔁 v527: 같은 내용을 이번 달 몇 번, 얼마나 샀는지 */
      try { var e0 = ENTRIES.filter(function (x) { return x.id === id; })[0]; if (e0 && e0.synth) e0 = ENTRIES.filter(function (x) { return x.id === e0.synth.of; })[0] || e0; var nm0 = e0 && (e0.item || "").trim();
        if (nm0 && !(e0.fx >= 0)) { var same = ENTRIES.filter(function (x) { return !x.synth && x.y === e0.y && x.m === e0.m && (x.item || "").trim() === nm0; }); if (same.length >= 2) { var tt = same.reduce(function (a, x) { return a + x.amount; }, 0), dv = document.createElement("div"); dv.className = "px-dsame"; dv.innerHTML = "🔁 " + e0.m + "월에 <b>" + esc(nm0) + "</b> " + same.length + "번, 합계 <b>" + won(tt) + "</b>" + (same.length >= 4 && !CUT_SKIP.test(e0.cat || "") ? "<small>한 번만 줄여도 " + won(Math.round(tt / same.length / 100) * 100) + " 아껴요</small>" : ""); head.after(dv); } } } catch (er) {}
      var raw = [].slice.call(sh.querySelectorAll(".kv.col")).filter(function (k) { return /원문/.test(k.textContent); })[0];
      if (raw) { var d = document.createElement("details"); d.className = "px-raw"; d.innerHTML = "<summary>📄 장부에 적힌 원래 줄 보기</summary>"; raw.before(d); d.appendChild(raw); }
      var kind = sh.querySelector("#txKind"), apr = sh.querySelector("#txApr"), inst = sh.querySelector("#txInst");
      var info = document.createElement("div"); info.className = "px-instinfo"; var row = inst && inst.closest(".txrow"); if (row) row.after(info);
      var e = ENTRIES.filter(function (x) { return x.id === id; })[0]; if (e && e.synth) e = ENTRIES.filter(function (x) { return x.id === e.synth.of; })[0] || e;
      function paint() {
        if (apr) apr.style.display = kind && kind.value === "int" ? "" : "none";
        if (!inst || !e) return; var n = +inst.value || 1, amt = e.amtOrig != null ? e.amtOrig : e.amount;
        if (n < 2) { info.textContent = ""; return; }
        var P = instPlan(amt, n, kind ? kind.value : "", apr ? parseFloat(apr.value) || 0 : 0), it = P.reduce(function (a, x) { return a + x.int; }, 0);
        info.innerHTML = "매달 약 <b>" + won(Math.round(P[0].amt / 10) * 10) + "</b>씩 " + n + "개월" + (it ? ", 이자 합계 약 <b>" + won(it) + "</b>" : kind && kind.value === "int" ? ", 연 이자율을 적으면 이자도 계산해요" : ", 무이자라 이자는 없어요") + "<small>지출은 산 날 전액 잡혀요. 통장에선 " + n + "개월 동안 나뉘어 나가니 그 달들 잔고를 챙겨요</small>";
      }
      [kind, apr, inst].forEach(function (x) { if (x) { x.addEventListener("change", paint); x.addEventListener("input", paint); } }); paint();
    };
  }
  try { var c51 = document.createElement("style"); c51.textContent = ".px-raw{margin:10px 0 0}.px-raw summary{font-size:13px;color:var(--text2);padding:8px 0;cursor:pointer;list-style:none}.px-raw summary::-webkit-details-marker{display:none}.px-raw .kv{margin-top:0}.px-instinfo{margin-top:8px;font-size:13px;line-height:1.5;color:var(--text)}.px-instinfo:empty{display:none}.px-instinfo small{display:block;color:var(--text3);font-size:12px;margin-top:2px}.dhead+.field{margin-top:10px}"; document.head.appendChild(c51); } catch (e) {}
  // 📆 v517: 추천 금액으로 다음 달 예산을 바로 정해요 (달별 예산에 저장, 이번 달은 그대로)
  RXK.budrecset = function (v, b) { var k = b && b.getAttribute("data-k"), n = +v; if (!k || !(n > 0)) return; var bm = Object.assign({}, SET.budgetMonths || {}); var prev = bm[k]; bm[k] = n; SET = Object.assign({}, SET, { budgetMonths: bm }); send({ type: "settings", settings: SET }); reparse(); renderApp();
    toastAction("📆 " + +k.slice(5) + "월 예산을 " + won(n) + "으로 정했어요", "되돌리기", function () { var b2 = Object.assign({}, SET.budgetMonths || {}); if (prev) b2[k] = prev; else delete b2[k]; SET = Object.assign({}, SET, { budgetMonths: b2 }); send({ type: "settings", settings: SET }); reparse(); renderApp(); }); };
  rxLoop("v504", "✏️ 내역 고치기 먼저", [["✏️", "내역을 누르면 금액, 날짜, 내용 고치기가 맨 위에 와요", "history"], ["🗂️", "카테고리 바꾸기가 바로 아래, 결제 방식과 환급은 그 뒤로", "history"], ["📄", "장부 원래 줄은 접어 두고 필요할 때만 펼쳐요", "history"], ["💳", "할부를 고르면 매달 얼마씩 몇 개월 나가는지 바로 보여요", "history"], ["🧮", "유이자 할부는 연 이자율을 적으면 이자 합계도 계산해요", "history"], ["🙈", "무이자일 땐 이자율 칸을 숨겨요", "history"]]);
  rxLoop("v505", "🎯 예산 정하기", [["🧮", "예산 추천이 예산과 같은 잣대로: 제외한 카테고리와 적금은 빼고 생활비와 고정비만 평균", "home"], ["💡", "설정의 기본 예산 칸 아래에 3달 평균, 실수령 60% 추천 버튼", "home"], ["💼", "월급 기준 추천이 월급날 설정에 적은 실수령도 읽어요", "home"], ["✏️", "비어 있는 기본 예산 칸이 0 대신 아직 없음으로 보여요", "home"]]);
  rxLoop("v506", "🧾 고정비 관리", [["🔒", "지난달 고정비와 똑같으면 가져오기 버튼에 같아요 ✓ 표시하고 잠가요", "home"], ["🏷️", "고정비 버튼 이름을 기록에서 확인, 자동이체로 바꾸고 무슨 뜻인지 설명", "home"], ["📅", "고정비 합계 옆에 1년이면 얼마인지", "home"], ["📐", "지난달 고정비 가져오기 버튼 글자가 좁은 화면에서 겹치지 않게", "home"]]);
  rxLoop("v507", "🍩 카테고리 들여다보기", [["💸", "카테고리 증감을 %가 아니라 금액으로: 작은 돈이 ▲434%로 부풀어 보이지 않게, 1천원 미만 차이는 생략", "analysis"], ["🔎", "카테고리를 눌러 들어가면 한 번에 평균 얼마, 가장 큰 건은 언제 얼마였는지", "history"], ["🧭", "분석 위쪽 바로가기 칩이 접혀 있는 카드에 잘못 불이 켜지던 문제", "analysis"]]);
  rxLoop("v508", "🔎 여러 달 검색", [["📚", "검색 결과 카드에서 다른 달 내역도 월별로 펼쳐 보고, 눌러서 바로 고칠 수 있어요", "history"], ["🧮", "펼친 목록의 달마다 그 달 합계", "history"], ["📅", "전체 기간 시작일을 2025.11.1 대신 2025년 11월 1일부터처럼 읽기 쉽게", "history"]]);
  rxLoop("v509", "💳 할부와 고정비 흐름", [["🩹", "앞으로 나갈 돈에서 이번 달 아직 안 나간 고정비(예: 25일 넷플릭스)가 빠지던 문제", "flow"], ["🩹", "홈의 곧 빠져나갈 돈 알림도 같은 문제를 고쳐서 이번 달 고정비를 미리 알려요", "home"], ["🐷", "적금은 앞으로 나갈 돈에서 고정비 대신 저축 이체로", "flow"], ["💳", "남은 할부 아래에 다음 결제 때 할부로 나갈 금액", "flow"], ["🔢", "월급날이 없을 때 같은 45일 합계가 두 번 보이던 칸을 그중 카드값으로", "flow"], ["📒", "월 결산의 고정비가 이번 달 실제로 나간 만큼과 남은 예정 금액으로 나뉘어요", "analysis"]]);
  rxLoop("v510", "💼 월급날과 실수령", [["🔗", "월급날 설정에 적은 실수령이 내 정보에도 저장돼서 시급, 저축률, 건강검진, 예산 추천이 같은 금액을 써요", "home"], ["📅", "월급날을 고르는 즉시 다음 월급날이 실제로 며칠 무슨 요일인지, 휴일이면 앞당겨진다고 알려줘요", "home"], ["🔢", "실수령 칸에 숫자를 치면 2,950,000처럼 쉼표가 붙어요", "home"], ["✏️", "주말/공휴일 대신 주말이나 공휴일로", "home"]]);
  rxLoop("v511", "🛟 백업 상태", [["🛟", "백업 화면 맨 위에 마지막 백업이 며칠 전인지, 그 뒤로 백업 안 된 기록이 몇 건인지", "set"], ["⚠️", "백업한 적이 없거나 2주 넘게 지나면 노란 경고로 알려요", "set"], ["🔤", "복원 칸과 결제 알림 붙여넣기 칸 글씨가 고정폭 글꼴이라 띄엄띄엄 보이던 문제", "set"], ["✏️", "설명 문장의 장부/설정/위시 같은 빗금을 쉼표로, 더 짧게", "set"]]);
  rxLoop("v512", "📩 결제 문자 읽기", [["💳", "결제 문자 속 03개월, 2개월 같은 할부를 읽어서 달마다 나눠 기록해요 (무이자로 잡고 내역에서 바꿀 수 있어요)", "home"], ["🏦", "NH카드 문자를 농협 카드로 알아봐요", "home"], ["🧹", "토스 알림처럼 | 로 나뉜 문자에서 가게 이름 앞에 | 가 붙던 문제", "home"], ["⏱️", "기록 전에 10초만이라고 하고 5초만 세던 제목을 5초로", "home"]]);
  rxLoop("v513", "📆 달력과 그날 보기", [["⏳", "달력에서 아직 안 끝난 오늘을 무지출 ✓로 미리 찍지 않고 0원으로 보여줘요", "challenge"], ["📊", "달력에서 날짜를 누르면 그날이 이번 달 하루 평균의 몇 배였는지 (고정비 빼고)", "history"], ["🧾", "분석의 매일 막대 그래프에서도 오늘은 아직 0원으로", "analysis"]]);
  rxLoop("v514", "🗓️ 계획 소비와 하루 몫", [["🗓️", "홈 하루에 쓸 수 있는 돈 아래에 이번 달 계획 소비까지 빼면 얼마인지", "home"], ["🔢", "예산을 넘은 날의 내일부터 하루 몫, 계획 소비 카드의 하루 몫을 100원 단위로 (다른 곳과 똑같이)", "home"], ["✏️", "송년회/크리스마스, 적금/저축, 전세/이사, 목표/금액 같은 빗금 문구를 쉼표와 쉬운 말로", "home"], ["🌙", "다크 모드, 360px, 작은 버튼과 이름 없는 버튼 검사를 다시 돌려 이번 루프에서 만든 화면을 확인", "set"]]);
  rxLoop("v515", "🤔 살까 말까 계산기", [["💰", "가격을 넣으면 이번 달 남은 생활비의 몇 %인지, 넘으면 얼마 모자라는지", "wish"], ["🧊", "남은 생활비보다 비싸면 꼬집이 의견이 한 단계 더 신중해져요", "wish"], ["🌱", "안 사고 1년 모으면 금액을 이자 세금 15.4% 뗀 실제 금액으로", "wish"], ["📅", "위시 탭에서 바로 열어도 하루 예산 비교가 빠지지 않게 늘 이번 달 숫자로 계산", "wish"]]);
  rxLoop("v516", "✏️ 조사 다듬기", [["✏️", "카테고리를 바꾸면 ‘간식’으로, ‘카페’로처럼 받침에 맞는 조사로 알려줘요 ((으)로 대신)", "history"], ["✏️", "결제 수단을 지울 때 ‘신한’을, ‘카카오’를처럼 묻기 (을(를) 대신)", "set"], ["✏️", "동네 게임 결전 문구도 와(과) 대신 이름에 맞는 조사로", "challenge"], ["🔎", "이자, 저축 계산이 모두 세금을 뗀 값인지 다시 확인 (적금 계산기, 카페값 저축, 4대보험 요율 모두 맞아요)", "analysis"]]);
  rxLoop("v517", "📆 다음 달 예산 바로 정하기", [["📆", "분석의 다음 달 예산 추천에서 버튼 한 번으로 그 달 예산을 정해요 (이번 달은 그대로, 되돌리기 가능)", "analysis"], ["✅", "이미 정해 둔 다음 달 예산이 있으면 카드에 표시", "analysis"], ["🐷", "지금 예산이 평균보다 30% 넘게 넉넉하면 남는 돈을 월초에 저축으로 먼저 옮기자고 알려줘요", "analysis"]]);
  rxLoop("v518", "🎯 15루프 마무리", [["🆕", "홈의 새 기능 배너가 이번 15루프에서 좋아진 것들을 따로 묶어 보여줘요", "newf"], ["📐", "360px, 430px 화면에서 다섯 탭 모두 가로 넘침 없음 확인", "home"], ["♿", "작은 버튼, 이름 없는 버튼 검사 다시 통과", "home"], ["🔤", "화면 글 1,400여 줄에서 NaN, undefined, 가운뎃점, 줄표가 없는지 다시 확인", "home"]]);
  rxLoop("v519", "✂️ 추천 칩 없애기", [["✂️", "빠른 기록 아래에 뜨던 추천 금액, 추천 내용 칩을 없앴어요", "home"]]);
  rxLoop("v520", "🛟 비상금 카드는 저축", [["🛟", "비상금 카드(타이어, 치과 같은 갑작스러운 일)를 하면 지출이 아니라 저축으로 비상금 워터탱크에 채워요", "home"], ["🩹", "예전에 비상금 카드로 지출에 적힌 기록은 장부에서 빼고 워터탱크로 자동으로 옮겨요", "home"], ["✏️", "카드 문구도 비상 지출 기록에서 비상금 채우기, 저축하기로", "home"]]);
  rxLoop("v521", "🐷 저축 끄면 악마도 쉬어요", [["👹", "저축 기능을 끄면 서성이는 악마가 아예 나타나지 않아요. 켜면 다시 나와요", "set"], ["🧹", "끄는 순간 화면에 있던 악마와 복제 악마도 바로 사라져요", "set"], ["📵", "저축 기능이 꺼져 있으면 악마 출장 폰 알림도 안 가요", "set"]]);
  rxLoop("v522", "긁는 복권 카드", [["🎟️", "6시간 카드가 복권 한 장으로 바뀌었어요. 덱 고르기 없이 바로 긁어요", "home"], ["🪙", "회색 칸을 절반 넘게 긁으면 전체가 스르륵 열려요", "home"]]);
  rxLoop("v523", "워터탱크 기록은 날짜별로", [["📅", "워터탱크에 들어온 물을 날짜마다 한 줄로 묶었어요. 오늘, 어제, 요일과 건수, 합계만 보여요", "home"], ["👇", "줄을 누르면 그날 기록이 펼쳐져요", "home"]]);
  rxLoop("v524", "🔧 15군데 다듬기", [["💡", "설정의 제안 칩 스위치 이름을 실제 하는 일에 맞게 적던 내용 자동 완성으로", "set"], ["📒", "설정의 결산 버튼이 지금 여는 달 이름을 그대로 보여 줘요", "set"], ["👆", "기록에서 확인, 목표 고치기 같은 작은 버튼도 손가락으로 누르기 쉽게", "set"], ["🔁", "같은 구독이 매달 나가요 카드와 올랐어요 카드에 두 번 나오지 않게", "home"], ["📊", "분석 카테고리 줄에서 금액 차이와 건수가 두 줄로 깨지지 않게", "analysis"], ["🎯", "예산 시작 버튼 문구를 짧게, 한 줄에 들어가게", "home"], ["📝", "내역 요약의 건수가 옆 글자에 밀려 찌그러지지 않게", "history"], ["🎟️", "홈 칸, 알림, 미션 칩 말투를 카드에서 복권으로", "home"], ["✏️", "적금과 저축, 통장이나 저금통처럼 빗금 대신 말로", "set"], ["📅", "주차별 막대에서 아직 안 온 주는 빈칸으로", "analysis"], ["🗓️", "워터탱크 기록을 전체 보기 하면 달이 바뀌는 곳에 몇 월인지", "home"], ["👤", "또래 비교 카드의 큰 파란 버튼을 작게, 아직 정보가 없을 때 덜 시끄럽게", "analysis"], ["🤫", "장부에 바로 저장돼요 안내는 기록이 쌓이면 그만 보여요", "home"], ["🎨", "미션 칩 색을 복권과 같게, 저금은 노랑 운명은 무지개", "home"], ["🆕", "새 소식 배너가 이번 개선부터 세요", "newf"]]);
  rxLoop("v525", "📣 도전장 링크", [["📣", "미니 챌린지 도전장을 보내면 링크가 같이 가요", "challenge"], ["👯", "친구가 링크를 누르면 챌린지 탭이 열리고 같은 도전을 바로 받을 수 있어요", "challenge"], ["📩", "홈 화면 앱처럼 링크가 안 닿을 땐 받은 메시지를 붙여 넣어서 받아요", "challenge"]]);
  rxLoop("v526", "🏠 티끌 타운 꾸미기 넓히기", [["🎨", "보드 6가지 더: 바다, 노을, 숲, 사탕, 우주, 네온", "challenge"], ["✨", "말 효과 4가지 더: 하트, 불꽃, 얼음, 무지개 오라", "challenge"], ["🎲", "주사위 4가지: 황금, 네온, 옥, 딸기", "challenge"], ["🌌", "배경 4가지: 반짝이는 별, 흩날리는 꽃잎, 반딧불, 동전 비", "challenge"], ["👀", "안 가진 꾸미기는 눌러서 미리 보고 사요", "challenge"]]);
  rxLoop("v532", "🔟 돈 흐름 또렷하게", [["🔎", "홈에서 지난달보다 더 썼을 때 가장 많이 늘어난 카테고리를 같이 알려 줘요", "home"], ["📈", "예산이 없어도 홈에서 이 속도면 월말 생활비가 얼마인지 보여요", "home"], ["💳", "결제일을 안 적은 신용카드도 앞으로 나갈 돈에 날짜 모름으로 잡혀요 (카드값 0원으로 안 보이게)", "flow"], ["🐷", "앞으로 나갈 돈에서 저축 이체는 모으는 돈이라고 따로 알려 주고, 빼면 얼마인지도", "flow"], ["💰", "결산의 들어온 돈 칸에서 바로 적기", "set"], ["🎯", "결산에 예산이 없으면 정하기 바로가기", "set"], ["🔁", "내역을 열면 같은 내용을 이번 달 몇 번, 얼마나 샀는지", "history"], ["📺", "매달 나가는 것 같아요 카드에 1년이면 얼마인지", "home"], ["🗓️", "워터탱크에 매달 얼마씩이면 몇 달 뒤 가득 차는지", "home"], ["🎨", "미션 칩의 아직과 했어요 버튼이 한 덩어리로 붙어 보이지 않게", "home"]]);
  rxLoop("v538", "✍️ 쓴 뒤에 바로 적기", [["✍️", "3만원이 넘어도, 밤이어도 기록 앞에서 붙잡지 않고 바로 적어요", "home"], ["👼", "큰 지출을 적고 나면 천사가 내일부터 하루 몫이 얼마가 되는지 비춰 줘요. 넘었으면 홈의 둘 수 있는 수로 데려가요", "home"], ["🫶", "경조사, 축의금, 병원, 부모님, 선물엔 아무 말도 하지 않아요", "home"], ["⏳", "24시간 참기와 🌙 아침에 다시 보기는 위시 탭의 살까 말까에서, 사기 전에 써요", "wish"]]);
  rxLoop("v539", "⏳ 참는 중을 위시 탭에도", [["⏳", "살까 말까에서 건 타이머가 위시 탭에도 보여요", "wish"]]);
  rxLoop("v540", "💐 경조사 칩", [["💐", "👥 사람 묶음에 경조사 칩이 늘 있어요", "home"], ["✍️", "내용에 축의금, 조의금, 결혼식, 장례처럼 적으면 경조사로 자동으로 골라요", "home"]]);
  /* v541: 기록 알림 끝 한마디 다듬기
     경조사, 병원, 부모님처럼 꼭 필요한 돈엔 "더 썼어요", "N일치"를 붙이지 않고,
     이미 넘은 날의 작은 기록엔 같은 말을 되풀이하지 않아요 */
  var _lt541 = window.ppxLeftTxt; window.ppxLeftTxt = function (k) {
    var q = window.__QX || {}; window.__QX = null;
    if (/^(경조사|의료|병원|약국|건강|부모님|가족|축의금|조의금)$/.test(q.cat || "") || /축의|조의|부의금|부조|돌잔치|결혼식|장례|조문|병원|약국|진료|치료/.test(q.item || "")) return "";
    var t = _lt541(k), s = window.PP_LAST_S;
    if (q.amt && window.ppAngelWill && ppAngelWill(k, q.amt, q.cat, q.item)) return "";   /* v542: 👼 천사가 곧 숫자를 말하니 기록 알림은 짧게 */
    if (q.amt && s && s.isCurrent && k === TODAY && s.todayLeft < 0 && s.todayLeft + q.amt < 0 && q.amt < 30000) return "";
    return t;
  };
  rxLoop("v541", "🫶 기록 알림 덜 아프게", [["💐", "경조사, 병원, 부모님 돈을 적을 땐 더 썼어요, N일치 같은 말을 붙이지 않아요", "home"], ["🔁", "오늘 이미 넘은 날, 작은 기록마다 같은 말을 되풀이하지 않아요", "home"], ["💌", "경조사 장부 질문이 방금 적은 기록 이름과 함께 바로 다음에 나와요", "home"], ["🎯", "무지출 목표가 지금 속도로 빡빡하면, 이번 달에 닿을 만한 작은 목표를 보여 줘요", "challenge"]]);
  /* v542: 경조사를 처음 남긴 사람에게, 앞으로 갈 날도 미리 적을 수 있다고 한 번만 */
  var _gs542 = RXK.gsave; RXK.gsave = function () {
    var n0 = gLoad().length, r = _gs542.apply(this, arguments);
    try { var L = gLoad(); if (L.length > n0 && !LS.get("pp-gtip") && !L.some(function (g) { return g.io === "out" && g.d > TODAY; })) { LS.set("pp-gtip", "1"); setTimeout(function () { toastAction("💌 앞으로 갈 결혼식도 날짜를 미리 적어 두면, 사흘 전에 홈에서 알려 드려요", "미리 적기", function () { RXK.gadd(""); }, 8000); }, 1600); } } catch (e) {}
    return r;
  };
  rxLoop("v542", "🧭 화면끼리 같은 말", [["🗓️", "분석의 무지출 예측도 챌린지처럼, 빡빡하면 이번 달에 닿을 만한 작은 목표로", "analysis"], ["👼", "큰 지출을 적으면 숫자는 천사가 한 번만 말해요", "home"], ["♟️", "넘은 달엔 분석 첫 줄도 홈의 둘 수 있는 수로 이어 줘요", "analysis"], ["🏙️", "챌린지 탭 티끌 타운 카드에 게임 속 소식이라고 알려 줘요", "challenge"], ["💌", "경조사를 처음 남기면 앞으로 갈 날도 미리 적을 수 있다고 한 번 알려 줘요", "home"]]);
  rxLoop("v543", "빼는 게 더하는 것: 겹치는 카드 15군데 정리", [["🧹", "홈에서 월말 생활비 예상 카드, 오늘 무지출 다짐, 일한 시간으로 보기, 오늘의 고정비 심사를 뺐어요", "home"], ["📊", "분석에서 신용카드 비중, 고정비 몫, 6개월 생활비 흐름, 올해 돌아보기, 소비 배지, 소비 성격, 위험 요일, 오늘의 금융 상식을 뺐어요", "analysis"], ["🗓️", "요일 이야기는 요일별 평균 차트와 패턴 줄 하나로 모았어요", "analysis"], ["🫥", "비어 있는 건강검진, 1년에 한 번 나가는 돈, 왜 썼을까 카드는 내용이 생기기 전까지 숨겨요", "analysis"], ["🌱", "챌린지에서 이번 주 무지출 목표와 내 코인 카드를 빼서 한 달 목표 하나만 남겼어요", "challenge"], ["🔒", "기록은 하나도 안 지워져요. 화면에서만 빠졌어요", "home"]]);
  rxLoop("v544", "남은 돈 옆 금액 가리기 버튼", [["👁️", "12월 남은 돈 바로 옆 눈 버튼을 누르면 금액이 흐려지고, 한 번 더 누르면 다시 보여요", "home"]]);
  rxLoop("v545", "눈 버튼은 큰 금액만", [["👁️", "남은 돈 옆 눈 버튼은 바로 아래 큰 금액 하나만 가려요. 다시 누르면 보여요", "home"]]);
  // ═══ v546: 평가 기준표로 채운 기능 (여러 개 고치기, 자세히 찾기, 자유 태그, 내 카테고리, 분류 규칙, CSV 가져오기, 합치기 복원)
  var TAG_RE = /#([^\s#\/,]{1,20})/g;
  function tagsOf(e) { var o = [], m, t = String(e && e.item || ""); TAG_RE.lastIndex = 0; while ((m = TAG_RE.exec(t))) if (o.indexOf(m[1]) < 0) o.push(m[1]); return o; }
  function tagAll() { var T = {}; ENTRIES.forEach(function (e) { if (!e.synth) tagsOf(e).forEach(function (t) { var r = T[t] || (T[t] = { n: 0, a: 0, last: "" }); r.n++; r.a += e.amount; if (e.key > r.last) r.last = e.key; }); }); return T; }
  function realE() { return ENTRIES.filter(function (e) { return !e.synth; }); }
  function undoTo(prev, msg) { toastAction(msg, "되돌리기", function () { bookCommit(prev); renderApp(); toast("↩️ 되돌렸어요"); }, 8000); }
  function catsUsed() { var C = {}; realE().forEach(function (e) { C[e.cat] = (C[e.cat] || 0) + 1; }); return C; }
  function catsAll() { var L = []; CAT_GROUPS.forEach(function (g) { g[2].forEach(function (k) { if (L.indexOf(k) < 0) L.push(k); }); }); Object.keys(catsUsed()).forEach(function (k) { if (L.indexOf(k) < 0) L.push(k); }); return L; }

  // ── ① 여러 개 골라 한 번에 고치기 ──
  var MS = null;
  function msList() { return MS ? realE().filter(function (e) { return MS[e.id]; }) : []; }
  function msPaint() {
    document.body.classList.toggle("ms-on", !!MS);
    var bar = document.getElementById("msBar");
    if (!MS) { if (bar) bar.remove(); document.querySelectorAll("#app .it.msel").forEach(function (x) { x.classList.remove("msel"); x.removeAttribute("aria-checked"); x.setAttribute("role", "button"); }); return; }
    document.querySelectorAll("#app .hist .it[data-id]").forEach(function (x) { var on = !!MS[x.getAttribute("data-id")]; x.classList.toggle("msel", on); x.setAttribute("role", "checkbox"); x.setAttribute("aria-checked", on ? "true" : "false"); });
    var L = msList(), sum = L.reduce(function (a, e) { return a + (e.amtOrig != null ? e.amtOrig : e.amount); }, 0);
    if (!bar) { bar = document.createElement("div"); bar.id = "msBar"; bar.setAttribute("role", "toolbar"); bar.setAttribute("aria-label", "고른 내역 고치기"); document.body.appendChild(bar); }
    var dis = L.length ? "" : " disabled";
    bar.innerHTML = '<div class="ms-h"><b aria-live="polite">' + (L.length ? L.length + "건, " + won(sum) : "고칠 내역을 눌러요") + '</b><button data-px="msall">모두</button><button data-px="msoff">끝내기</button></div><div class="ms-b">' +
      [["mscat", "🏷️", "분류"], ["msdate", "📅", "날짜"], ["mscard", "💳", "카드"], ["mstag", "#️⃣", "태그"], ["msdel", "🗑️", "삭제"]].map(function (x) { return '<button data-px="' + x[0] + '"' + dis + "><i>" + x[1] + "</i>" + x[2] + "</button>"; }).join("") + "</div>";
  }
  RXK.mson = function () { MS = {}; msPaint(); };
  RXK.msoff = function () { MS = null; msPaint(); };
  RXK.msall = function () { var R = document.querySelectorAll("#app .hist .it[data-id]"), all = true; R.forEach(function (x) { var i = x.getAttribute("data-id"); if (!MS[i] && realE().some(function (e) { return e.id === +i; })) all = false; }); if (all) MS = {}; else R.forEach(function (x) { MS[x.getAttribute("data-id")] = 1; }); msPaint(); };
  function msHit(ev) { return MS && st.tab === "history" && !document.body.classList.contains("sheet-open") && ev.target.closest ? ev.target.closest("#app .hist .it[data-id]") : null; }
  window.addEventListener("click", function (ev) { var r = msHit(ev); if (!r) return; ev.stopPropagation(); ev.preventDefault(); var i = r.getAttribute("data-id"); if (!realE().some(function (e) { return e.id === +i; })) { toast("카드 결제 안내 줄은 고를 수 없어요"); return; } if (MS[i]) delete MS[i]; else MS[i] = 1; msPaint(); }, true);
  ["pointerdown", "touchstart"].forEach(function (t) { window.addEventListener(t, function (ev) { if (msHit(ev)) { PP_TAP = Date.now(); ev.stopPropagation(); } }, { capture: true, passive: true }); });
  var _ra546 = renderApp; renderApp = function () { var r = _ra546.apply(this, arguments); if (MS && st.tab !== "history") MS = null; if (MS || document.getElementById("msBar")) msPaint(); return r; };
  /* 장부 글을 한 번만 고쳐서, 되돌리기도 한 번에 */
  function msApply(fn, msg) {
    var L = msList(), prev = NOTE_RAW, T = bookLines(prev), mv = [], n = 0;
    L.forEach(function (e) { var i = T[e.ln] != null && T[e.ln].trim() === e.raw ? e.ln : -1; if (i < 0) return; var r = fn(e); if (r === undefined) return; n++; if (r === null) T[i] = null; else if (r.k) { T[i] = null; mv.push(r); } else T[i] = r.line; });
    if (!n) { toast("바뀐 게 없어요"); return 0; }
    var tx = T.filter(function (x) { return x !== null; }).join("\n"); mv.forEach(function (r) { tx = bookInsert(tx, r.k, r.line); });
    MS = null; bookCommit(tx); closeSheet(); renderApp(); msPaint(); undoTo(prev, msg(n)); return n;
  }
  RXK.mscat = function () { var n = msList().length; sheet('<div class="title" style="font-size:20px">🏷️ ' + n + '건을 어디로 옮길까요?</div><p class="px-sub">고른 내역의 카테고리가 한 번에 바뀌어요</p>' + catGroupsHTML(catsAll(), null, function (k) { return 'data-px="mscatgo" data-v="' + esc(k) + '"'; }, 0) + closeBtn()); };
  RXK.mscatgo = function (v) { msApply(function (e) { return e.cat === v ? undefined : { line: bookLineOf(e, { cat: v }) }; }, function (n) { return "🏷️ " + n + "건을 " + v + jRo(v) + " 옮겼어요"; }); };
  RXK.msdate = function () { sheet('<div class="title" style="font-size:20px">📅 ' + msList().length + '건을 어느 날로?</div><input class="px-in" id="msD" type="date" value="' + TODAY + '" max="2099-12-31" aria-label="옮길 날짜"><button class="px-primary" data-px="msdatego" style="margin-top:14px">이 날짜로 옮기기</button>' + closeBtn()); };
  RXK.msdatego = function () { var k = (document.getElementById("msD") || {}).value || ""; if (!/^\d{4}-\d{2}-\d{2}$/.test(k)) { toast("날짜를 골라 주세요"); return; } var p = keyParts(k); msApply(function (e) { return e.key === k ? undefined : { k: k, line: bookLineOf(e) }; }, function (n) { return "📅 " + n + "건을 " + p.m + "월 " + p.d + "일로 옮겼어요"; }); };
  RXK.mscard = function () { sheet('<div class="title" style="font-size:20px">💳 ' + msList().length + '건을 무엇으로 냈나요?</div><div class="px-ffc" style="margin-top:12px">' + CARDS.map(function (c) { return rxBtn("mscardgo", c.key, esc(c.label)); }).join("") + rxBtn("mscardgo", "", "적지 않기") + "</div>" + closeBtn()); };
  RXK.mscardgo = function (v) { var lb = v ? cardOf(v, CARDS).label : ""; msApply(function (e) { return (e.card || "") === v ? undefined : { line: bookLineOf(e, { card: lb }) }; }, function (n) { return "💳 " + n + "건의 결제 수단을 " + (lb ? lb + jRo(lb) + " 바꿨어요" : "비웠어요"); }); };
  RXK.mstag = function () { var T = tagAll(), K = Object.keys(T).sort(function (a, b) { return T[a].last < T[b].last ? 1 : -1; }).slice(0, 8); sheet('<div class="title" style="font-size:20px"># ' + msList().length + '건에 태그 달기</div><p class="px-sub">카테고리와 따로, 여행이나 모임처럼 묶어 보고 싶을 때 써요</p><input class="px-in" id="msT" maxlength="20" placeholder="예: 제주여행" aria-label="태그 이름">' + (K.length ? '<div class="px-ffc" style="margin-top:10px">' + K.map(function (t) { return rxBtn("mstaggo", t, "#" + esc(t)); }).join("") + "</div>" : "") + '<button class="px-primary" data-px="mstaggo" style="margin-top:14px">태그 달기</button>' + closeBtn()); };
  RXK.mstaggo = function (v) { var t = String(v || (document.getElementById("msT") || {}).value || "").replace(/[\s#\/,]/g, ""); if (!t) { toast("태그 이름을 적어 주세요"); return; } msApply(function (e) { return tagsOf(e).indexOf(t) >= 0 ? undefined : { line: bookLineOf(e, { item: (e.item ? e.item + " " : "") + "#" + t }) }; }, function (n) { return "# " + n + "건에 #" + t + " 태그를 달았어요"; }); };
  RXK.msdel = function () { var L = msList(); sheet('<div class="title" style="font-size:20px">🗑️ ' + L.length + "건을 지울까요?</div><p class=\"px-sub\">합치면 " + won(L.reduce(function (a, e) { return a + e.amount; }, 0)) + '이에요. 지운 뒤에도 되돌릴 수 있고, 휴지통에 30일 동안 남아요</p><button class="px-primary px-dng" data-px="msdelgo">지우기</button>' + closeBtn()); };
  RXK.msdelgo = function () { var L = msList(), T = trshLoad(), now = Date.now(); msApply(function (e) { T.unshift({ k: e.key, raw: e.raw, a: e.amount || 0, n: dispName(e), at: now++, left: Math.max(0, trCount(e.key, e.raw) - 1) }); return null; }, function (n) { lsSet("pp-trash", T.slice(0, 50)); return "🗑️ " + n + "건을 지웠어요"; }); };
  /* 👉 오른쪽으로 밀면 오늘 또 적기 (왼쪽은 원래대로 삭제) */
  var SR = null;
  document.addEventListener("touchstart", function (ev) { SR = null; if (MS || st.tab !== "history" || document.body.classList.contains("sheet-open")) return; var r = ev.target.closest && ev.target.closest(".hist .it[data-id]"); if (r) SR = { el: r, x: ev.touches[0].clientX, y: ev.touches[0].clientY, dx: 0, on: false }; }, { passive: true });
  document.addEventListener("touchmove", function (ev) { if (!SR) return; var dx = ev.touches[0].clientX - SR.x, dy = ev.touches[0].clientY - SR.y; if (!SR.on) { if (Math.abs(dy) > 10 || dx < -8) { SR = null; return; } if (dx < 14) return; SR.on = true; SW = null; SR.el.classList.add("px-sw"); try { holdCancel(); } catch (e) {} } SR.dx = Math.max(0, dx); SR.el.style.transform = "translateX(" + Math.min(110, SR.dx) + "px)"; SR.el.classList.toggle("ms-cpy", SR.dx > 80); }, { passive: true });
  function srEnd(ev) { var S = SR; SR = null; if (!S || !S.on) return; S.el.classList.remove("px-sw", "ms-cpy"); S.el.style.transform = ""; LP_AT = Date.now(); if (ev.type === "touchcancel" || S.dx < 80) return; var e = realE().filter(function (x) { return x.id === +S.el.getAttribute("data-id"); })[0]; if (e) entDup(e); }
  document.addEventListener("touchend", srEnd, { passive: true }); document.addEventListener("touchcancel", srEnd, { passive: true });
  function entDup(e) { var prev = NOTE_RAW, c = e.card && e.card !== "기타" ? cardOf(e.card, CARDS).label : ""; bookAdd(TODAY, e.cat, e.item, e.amtOrig != null ? e.amtOrig : e.amount, c); renderApp(); undoTo(prev, "📋 " + dispName(e) + " " + won(e.amtOrig != null ? e.amtOrig : e.amount) + ", 오늘 날짜로 또 적었어요"); }

  // ── ② 자세히 찾기: 기간 + 금액 + 카테고리 + 태그 + 결제 수단 ──
  var FF = null;
  function ffNew() { return { per: "month", from: "", to: "", min: 0, max: 0, cats: [], cards: [], tags: [], sort: "date" }; }
  function ffRange() { var p = keyParts(TODAY), ym = curYM(); if (FF.per === "all") return ["0000", "9999"]; if (FF.per === "year") return [p.y + "-01-01", p.y + "-12-31"]; if (FF.per === "m3") { var a = xPrevYM(p.y, p.m, 2); return [dkey(a[0], a[1], 1), dkey(p.y, p.m, 31)]; } if (FF.per === "pay") { var c = pdCycle(); return [c ? c.key : dkey(p.y, p.m, 1), addDays(pdNext(), -1)]; } if (FF.per === "own") return [FF.from || "0000", FF.to || "9999"]; return [dkey(ym.y, ym.m, 1), dkey(ym.y, ym.m, 31)]; }
  function ffList() {
    var R = ffRange(), q = String((document.getElementById("ffQ") || {}).value || "").trim().toLowerCase();
    var L = realE().filter(function (e) { var a = e.amtOrig != null ? e.amtOrig : e.amount; return e.key >= R[0] && e.key <= R[1] && (!FF.min || a >= FF.min) && (!FF.max || a <= FF.max) && (!FF.cats.length || FF.cats.indexOf(e.cat) >= 0) && (!FF.cards.length || FF.cards.indexOf(e.card || "") >= 0) && (!FF.tags.length || tagsOf(e).some(function (t) { return FF.tags.indexOf(t) >= 0; })) && (!q || (e.item + " " + e.cat).toLowerCase().indexOf(q) >= 0); });
    return L.sort(FF.sort === "amt" ? function (a, b) { return b.amount - a.amount; } : function (a, b) { return a.key < b.key ? 1 : a.key > b.key ? -1 : b.id - a.id; });
  }
  function ffPaint() {
    var box = document.getElementById("ffR"); if (!box) return; var L = ffList(), t = L.reduce(function (a, e) { return a + e.amount; }, 0);
    box.innerHTML = '<div class="px-ffs"><div><small aria-live="polite">' + L.length + "건</small><b>" + won(t) + "</b>" + (L.length > 1 ? "<small>한 번에 약 " + won(Math.round(t / L.length / 100) * 100) + "</small>" : "") + "</div>" + (L.length > 1 ? rxBtn("ffsort", "", FF.sort === "amt" ? "금액 큰 순" : "최근 순", "px-mini") : "") + "</div>" +
      (L.length ? '<div class="px-ffl">' + L.slice(0, 100).map(function (e) { return '<button data-px="ffgo" data-v="' + e.id + '"><span aria-hidden="true">' + eIcon(e) + "</span><div><b>" + esc(dispName(e)) + "</b><small>" + (e.y !== +TODAY.slice(0, 4) ? e.y + "년 " : "") + e.m + "월 " + e.d + "일, " + esc(e.cat) + (e.card ? ", " + esc(cardOf(e.card, CARDS).label) : "") + "</small></div><em>" + won(e.amount) + "</em></button>"; }).join("") + "</div>" + (L.length > 100 ? '<div class="px-sub">가까운 100건만 보여요. 조건을 좁히면 나머지도 볼 수 있어요</div>' : "") + rxBtn("ffcsv", "", "📊 이 결과만 CSV로 내보내기", "px-ghost") : '<div class="empty"><div class="e">🔍</div>조건에 맞는 내역이 없어요<br><small>기간을 넓히거나 조건을 하나 빼 보세요</small></div>');
  }
  function ffChips(a, L, on) { return L.map(function (x) { var k = x[0], o = on.indexOf(k) >= 0; return '<button data-px="' + a + '" data-v="' + esc(k) + '" class="' + (o ? "on" : "") + '" aria-pressed="' + o + '">' + x[1] + "</button>"; }).join(""); }
  function ffDraw() {
    var C = catsUsed(), K = Object.keys(C).sort(function (a, b) { return C[b] - C[a]; }), T = tagAll(), TK = Object.keys(T).sort(function (a, b) { return T[a].last < T[b].last ? 1 : -1; }), sh = document.getElementById("sheet"), top = document.getElementById("ffQ") ? sh.scrollTop : 0, q = (document.getElementById("ffQ") || {}).value || FF.q || "", hasP = !!pdLoad().day;
    if (FF.cats.length > 0) K.sort(function (a, b) { return (FF.cats.indexOf(b) >= 0) - (FF.cats.indexOf(a) >= 0) || C[b] - C[a]; });
    var dead = { off: 0 }, ym = curYM();
    sheet('<div class="title" style="font-size:20px">🔎 자세히 찾기</div><input class="px-in" id="ffQ" type="search" placeholder="내용이나 카테고리" aria-label="내용이나 카테고리" value="' + esc(q) + '">' +
      '<div class="px-fl">기간</div><div class="px-ffc">' + ffChips("ffper", [["month", ym.m + "월"], ["m3", "최근 3달"]].concat(hasP ? [["pay", "이번 월급부터"]] : [], [["year", "올해"], ["all", "전체"], ["own", "직접"]]), [FF.per]) + "</div>" +
      (FF.per === "own" ? '<div class="px-ffd"><input class="px-in" type="date" id="ffF" aria-label="시작 날짜" value="' + esc(FF.from) + '"><span>~</span><input class="px-in" type="date" id="ffT" aria-label="끝 날짜" value="' + esc(FF.to) + '"></div>' : FF.per === "pay" ? '<div class="px-sub" style="margin:6px 2px 0">' + ffRange().map(function (k) { var p = keyParts(k); return p.m + "월 " + p.d + "일"; }).join("~") + ", 주말과 공휴일을 피한 실제 월급날 기준이에요</div>" : "") +
      '<div class="px-fl">금액</div><div class="px-ffd"><input class="px-in" id="ffMn" inputmode="numeric" placeholder="최소" aria-label="최소 금액" value="' + (FF.min ? num(FF.min) : "") + '"><span>~</span><input class="px-in" id="ffMx" inputmode="numeric" placeholder="최대" aria-label="최대 금액" value="' + (FF.max ? num(FF.max) : "") + '"></div>' +
      '<div class="px-fl">카테고리</div><div class="px-ffc scr">' + ffChips("ffcat", K.map(function (k) { return [k, icon(k) + " " + esc(k)]; }), FF.cats) + "</div>" +
      '<div class="px-fl">결제 수단</div><div class="px-ffc scr">' + ffChips("ffcard", CARDS.map(function (c) { return [c.key, esc(c.label)]; }), FF.cards) + "</div>" +
      (TK.length ? '<div class="px-fl">태그</div><div class="px-ffc scr">' + ffChips("fftag", TK.slice(0, 30).map(function (t) { return [t, "#" + esc(t)]; }), FF.tags) + "</div>" : "") +
      '<div id="ffR"></div>' + (FF.per !== "month" || FF.min || FF.max || FF.cats.length || FF.cards.length || FF.tags.length ? rxBtn("ffreset", "", "조건 모두 지우기", "px-ghost") : "") + closeBtn());
    ffPaint(); if (top) sh.scrollTop = top; else if (!FF.seen) sh.scrollTop = 0; FF.seen = 1;
  }
  function ffTog(A, v) { var i = A.indexOf(v); if (i < 0) A.push(v); else A.splice(i, 1); }
  RXK.ffopen = function (v) { if (!FF) FF = ffNew(); if (v && v.charAt(0) === "#") { FF = ffNew(); FF.per = "all"; FF.tags = [v.slice(1)]; } else if (st.q) FF.q = st.q; ffDraw(); };
  RXK.ffper = function (v) { FF.per = v; if (v === "own" && !FF.from) { FF.from = TODAY.slice(0, 8) + "01"; FF.to = TODAY; } ffDraw(); };
  RXK.ffcat = function (v) { ffTog(FF.cats, v); ffDraw(); }; RXK.ffcard = function (v) { ffTog(FF.cards, v); ffDraw(); }; RXK.fftag = function (v) { ffTog(FF.tags, v); ffDraw(); };
  RXK.ffsort = function () { FF.sort = FF.sort === "amt" ? "date" : "amt"; ffPaint(); }; RXK.ffreset = function () { FF = ffNew(); var q = document.getElementById("ffQ"); if (q) q.value = ""; ffDraw(); };
  RXK.ffgo = function (v) { openDetail(+v); };
  RXK.ffcsv = function () { csvExport(ffList(), "찾은 내역"); };
  document.addEventListener("input", function (ev) { var i = ev.target && ev.target.id; if (!FF || !i) return; if (i === "ffQ") { FF.q = ev.target.value; ffPaint(); } else if (i === "ffF") { FF.from = ev.target.value; ffPaint(); } else if (i === "ffT") { FF.to = ev.target.value; ffPaint(); } else if (i === "ffMn") { FF.min = parseWon(ev.target.value); ffPaint(); } else if (i === "ffMx") { FF.max = parseWon(ev.target.value); ffPaint(); } });
  document.addEventListener("change", function (ev) { var i = ev.target && ev.target.id; if (i === "ffMn" || i === "ffMx") ev.target.value = parseWon(ev.target.value) ? num(parseWon(ev.target.value)) : ""; });

  // ── ③ 내 카테고리: 만들기, 이름 바꾸기, 안 쓰는 것 숨기기 ──
  function myc() { var o = ls("pp-cats", null); return o && typeof o === "object" ? { add: o.add || [], hide: o.hide || [] } : { add: [], hide: [] }; }
  function mycInit() { myc().add.forEach(function (c) { CAT_ICON_MAP[c.n] = c.i; ICONS[c.n] = c.i; CAT_GROUPS.forEach(function (g) { var i = g[2].indexOf(c.n); if (i >= 0) g[2].splice(i, 1); }); var G = CAT_GROUPS[c.g] || CAT_GROUPS[CAT_GROUPS.length - 1]; G[2].push(c.n); }); }
  mycInit();
  var _cg546 = catGroups; catGroups = function (extra) { var H = myc().hide, G = _cg546(extra); if (!H.length) return G; G = G.map(function (g) { return [g[0], g[1], g[2].filter(function (k) { return H.indexOf(k) < 0; })]; }); var F = G.filter(function (g) { return g[2].length; }); return F.length ? F : _cg546(extra); };
  RXS.push(function () { return appMode() ? '<button class="rowbtn" data-px="cats">🏷️ 카테고리 관리' + (myc().add.length ? " (내가 만든 " + myc().add.length + "개)" : "") + "</button>" : ""; });
  SG.forEach(function (g) { if (g[0] === "rec") g[2].unshift("px:cats", "px:crules"); if (g[0] === "data") g[2].splice(3, 0, "px:csvin"); });
  RXK.cats = function () {
    var M = myc(), U = catsUsed();
    sheet('<div class="title" style="font-size:20px">🏷️ 카테고리 관리</div><p class="px-sub">이름을 누르면 이름과 그림을 바꿔요. 안 쓰는 건 꺼 두면 기록할 때 안 보여요. 지난 기록은 그대로예요</p>' + rxBtn("catnew", "", "＋ 새 카테고리 만들기", "px-primary") +
      CAT_GROUPS.map(function (g) { var extra = g === CAT_GROUPS[CAT_GROUPS.length - 1] ? Object.keys(U).filter(function (k) { return !CAT_GROUPS.some(function (x) { return x[2].indexOf(k) >= 0; }); }) : []; return '<div class="px-fl">' + g[0] + " " + esc(g[1]) + '</div><div class="px-ctl">' + g[2].concat(extra).map(function (k) { var off = M.hide.indexOf(k) >= 0; return '<div class="px-ctr' + (off ? " off" : "") + '"><button data-px="catedit" data-v="' + esc(k) + '"><span aria-hidden="true">' + icon(k) + "</span><b>" + esc(k) + "</b><small>" + (U[k] ? U[k] + "건" : "기록 없음") + '</small></button><label class="px-ctsw"><input type="checkbox" role="switch" data-cathide="' + esc(k) + '" aria-label="' + esc(k) + ' 보이기"' + (off ? "" : " checked") + "></label></div>"; }).join("") + "</div>"; }).join("") + closeBtn());
  };
  document.addEventListener("change", function (ev) { var k = ev.target && ev.target.getAttribute && ev.target.getAttribute("data-cathide"); if (!k) return; var M = myc(), i = M.hide.indexOf(k); if (ev.target.checked) { if (i >= 0) M.hide.splice(i, 1); } else if (i < 0) M.hide.push(k); lsSet("pp-cats", M); ev.target.closest(".px-ctr").classList.toggle("off", !ev.target.checked); CTD = 1; });
  var CTD = 0, _cs546 = closeSheet; closeSheet = function () { var r = _cs546.apply(this, arguments); if (CTD) { CTD = 0; renderApp(); } return r; };
  var CTI = "🍽️ ☕ 🍺 🎮 🎬 🎵 📚 🐶 🐱 🌱 👶 💄 👟 🧺 🪴 💻 🏋️ ⛺ 🎣 ⛳ 🎤 🧘 💐 🙏 🧾 🅿️ 🔧 💡 📦 ⭐".split(" "), CTE = null;
  function catForm() {
    var old = CTE.old;
    sheet('<div class="title" style="font-size:20px">' + (old ? "🏷️ " + esc(old) + " 고치기" : "🏷️ 새 카테고리") + '</div><div class="px-fl">이름</div><input class="px-in" id="ctN" maxlength="10" placeholder="예: 반려동물" value="' + esc(CTE.n) + '">' +
      '<div class="px-fl">그림</div><div class="px-cti" role="group" aria-label="그림 고르기">' + (CTI.indexOf(CTE.i) < 0 && CTE.i ? [CTE.i] : []).concat(CTI).map(function (x) { return '<button data-px="cticon" data-v="' + x + '" class="' + (x === CTE.i ? "on" : "") + '" aria-pressed="' + (x === CTE.i) + '">' + x + "</button>"; }).join("") + "</div>" +
      '<div class="px-fl">묶음</div><div class="px-ffc">' + ffChips("ctgrp", CAT_GROUPS.map(function (g, i) { return [String(i), g[0] + " " + g[1]]; }), [String(CTE.g)]) + "</div>" +
      rxBtn("catsave", "", "저장", "px-primary") + (old && CTE.mine && !catsUsed()[old] ? rxBtn("catdel", "", "이 카테고리 지우기", "px-ghost") : "") + rxBtn("cats", "", "목록으로", "px-ghost"));
  }
  function ctKeep() { var N = document.getElementById("ctN"); if (N) CTE.n = N.value; }
  RXK.catnew = function () { CTE = { old: "", n: "", i: "⭐", g: CAT_GROUPS.length - 1, mine: 1 }; catForm(); };
  RXK.catedit = function (v) { var g = CAT_GROUPS.length - 1; CAT_GROUPS.forEach(function (x, i) { if (x[2].indexOf(v) >= 0) g = i; }); var ic = icon(v); CTE = { old: v, n: v, i: /[<&a-z0-9가-힣]/i.test(ic) ? "⭐" : ic, g: g, mine: myc().add.some(function (x) { return x.n === v; }) }; catForm(); };
  RXK.cticon = function (v) { ctKeep(); CTE.i = v; catForm(); }; RXK.ctgrp = function (v) { ctKeep(); CTE.g = +v; catForm(); };
  RXK.catdel = function () { var M = myc(), o = CTE.old; M.add = M.add.filter(function (x) { return x.n !== o; }); lsSet("pp-cats", M); CAT_GROUPS.forEach(function (g) { var i = g[2].indexOf(o); if (i >= 0) g[2].splice(i, 1); }); delete CAT_ICON_MAP[o]; delete ICONS[o]; CTD = 1; RXK.cats(); toast("🏷️ " + o + " 카테고리를 지웠어요"); };
  RXK.catsave = function () {
    ctKeep(); var n = CTE.n.replace(/[\/#,]/g, " ").replace(/\s+/g, " ").trim(), o = CTE.old; if (!n) { toast("이름을 적어 주세요"); return; } if (n === "자동") { toast("자동은 앱이 쓰는 말이라 다른 이름으로 해 주세요"); return; }
    if (n !== o && catsAll().indexOf(n) >= 0) { if (!o || !confirm(n + " 카테고리가 이미 있어요. " + o + " 기록을 " + n + jRo(n) + " 합칠까요?")) { if (!o) toast(n + " 카테고리가 이미 있어요"); return; } }
    var M = myc(); M.add = M.add.filter(function (x) { return x.n !== n && x.n !== o; }); M.add.push({ n: n, i: CTE.i, g: CTE.g });
    var cnt = 0, prev = NOTE_RAW;
    if (o && o !== n) {
      M.hide = M.hide.filter(function (x) { return x !== n; }); var T = bookLines(prev); realE().forEach(function (e) { if (e.cat === o && T[e.ln] != null && T[e.ln].trim() === e.raw) { T[e.ln] = bookLineOf(e, { cat: n }); cnt++; } });
      ["pp-catbud", "pp-catbudget"].forEach(function (k) { var B = ls(k, null); if (B && typeof B === "object" && B[o] != null && B[n] == null) { B[n] = B[o]; delete B[o]; lsSet(k, B); } });
      if (SET.exclude && SET.exclude.indexOf(o) >= 0) { SET.exclude = SET.exclude.map(function (x) { return x === o ? n : x; }); try { lsSet("pp-settings", Object.assign({}, ls("pp-settings", {}), { exclude: SET.exclude })); } catch (e) {} }
      CAT_GROUPS.forEach(function (g) { var i = g[2].indexOf(o); if (i >= 0) g[2].splice(i, 1); }); var dfl = !CTE.mine; if (dfl && M.hide.indexOf(o) < 0) M.hide.push(o);
      var R = crl(); R.forEach(function (r) { if (r.c === o) r.c = n; }); lsSet("pp-catrules", R); if (PXQ.cat === o) PXQ.cat = n; lsSet("pp-cats", M); mycInit(); if (cnt) { try { snTake("카테고리 이름 바꾸기 전"); } catch (e) {} bookCommit(T.join("\n")); }
    } else { lsSet("pp-cats", M); mycInit(); }
    renderApp(); RXK.cats(); toast(o ? "🏷️ 바꿨어요" + (cnt ? ". 지난 기록 " + cnt + "건도 " + n + jRo(n) + " 옮겼어요" : "") : "🏷️ " + n + " 카테고리를 만들었어요");
  };

  // ── ④ 분류 규칙: "무신사"라고 적으면 늘 쇼핑 ──
  function crl() { return (ls("pp-catrules", []) || []).filter(function (r) { return r && r.k && r.c; }); }
  function crFind(t) { var q = sgNorm(t); if (!q) return ""; var R = crl().filter(function (r) { return q.indexOf(sgNorm(r.k)) >= 0; }).sort(function (a, b) { return b.k.length - a.k.length; }); return R.length ? R[0].c : ""; }
  var _gc546 = guessCat; guessCat = function (cat, item) { var c = String(cat || "").trim(); if (c && c !== "자동") return c; return crFind(item) || _gc546(cat, item); };
  function crPut(k, c) { var R = crl().filter(function (r) { return sgNorm(r.k) !== sgNorm(k); }); R.unshift({ k: k, c: c }); lsSet("pp-catrules", R.slice(0, 200)); }
  RXS.push(function () { return appMode() ? '<button class="rowbtn" data-px="crules">🧲 자동 분류 규칙' + (crl().length ? " " + crl().length + "개" : "") + "</button>" : ""; });
  RXK.crules = function () {
    var R = crl(); sheet('<div class="title" style="font-size:20px">🧲 자동 분류 규칙</div><p class="px-sub">내용에 이 말이 들어가면 카테고리를 알아서 골라요. 빠른 기록, 결제 알림 붙여 넣기, 영수증, CSV 가져오기에 모두 써요</p>' +
      '<div class="px-ffd"><input class="px-in" id="crK" maxlength="20" placeholder="예: 무신사" aria-label="내용에 들어갈 말"><span aria-hidden="true">→</span><select class="px-in" id="crC" aria-label="카테고리">' + catsAll().map(function (k) { return "<option" + (k === "쇼핑" ? " selected" : "") + ">" + esc(k) + "</option>"; }).join("") + "</select></div>" + rxBtn("cradd", "", "규칙 더하기", "px-primary") +
      (R.length ? '<div class="px-ctl" style="margin-top:14px">' + R.map(function (r, i) { return '<div class="px-ctr"><button tabindex="-1" style="pointer-events:none"><span aria-hidden="true">' + icon(r.c) + "</span><b>" + esc(r.k) + "</b><small>" + esc(r.c) + '</small></button><button class="px-mini" data-px="crdel" data-v="' + i + '" aria-label="' + esc(r.k) + ' 규칙 지우기">지우기</button></div>'; }).join("") + "</div>" : '<div class="empty"><small>아직 규칙이 없어요. 내역에서 카테고리를 바꾸면 기억할지 물어볼게요</small></div>') + closeBtn());
  };
  RXK.cradd = function () { var k = ((document.getElementById("crK") || {}).value || "").trim(), c = (document.getElementById("crC") || {}).value; if (sgNorm(k).length < 2) { toast("두 글자 넘게 적어 주세요"); return; } crPut(k, c); RXK.crules(); var n = realE().filter(function (e) { return sgNorm(e.item).indexOf(sgNorm(k)) >= 0 && e.cat !== c; }).length; if (n) toastAction("🧲 정했어요. 지난 기록 " + n + "건도 " + c + jRo(c) + " 바꿀까요?", "바꾸기", function () { crPast(k, c); }, 8000); else toast("🧲 앞으로 " + k + jEul(k) + " 적으면 " + c + jRo(c) + " 골라요"); };
  RXK.crdel = function (v) { var R = crl(), r = R.splice(+v, 1)[0]; lsSet("pp-catrules", R); RXK.crules(); if (r) toast(r.k + " 규칙을 지웠어요"); };
  function crPast(k, c) { var prev = NOTE_RAW, T = bookLines(prev), n = 0; realE().forEach(function (e) { if (sgNorm(e.item).indexOf(sgNorm(k)) >= 0 && e.cat !== c && T[e.ln] != null && T[e.ln].trim() === e.raw) { T[e.ln] = bookLineOf(e, { cat: c }); n++; } }); if (!n) return; bookCommit(T.join("\n")); closeSheet(); renderApp(); undoTo(prev, "🏷️ 지난 기록 " + n + "건을 " + c + jRo(c) + " 바꿨어요"); }
  document.addEventListener("input", function (ev) { if (!ev.target || ev.target.id !== "pxItem") return; var c = crFind(ev.target.value); if (c && c !== PXQ.cat) { var I = ev.target, a = I.selectionStart; qSetCat(c); var J = document.getElementById("pxItem"); if (J && J !== I) { J.focus(); try { J.setSelectionRange(a, a); } catch (e) {} } } });
  var _sc546 = setCat; setCat = function (e, cat) {
    var it = cleanName(e.item), was = e.cat, r = _sc546.apply(this, arguments);
    if (cat && appMode() && it && sgNorm(it).length >= 2 && it !== cat && was !== cat && crFind(it) !== cat) { var n = realE().filter(function (x) { return sgNorm(cleanName(x.item)) === sgNorm(it) && x.cat !== cat; }).length; setTimeout(function () { toastAction("🧲 앞으로 " + it + jEul(it) + " 적으면 " + cat + jRo(cat) + " 할까요?" + (n ? " 지난 " + n + "건도 함께요" : ""), "기억하기", function () { crPut(it, cat); if (n) crPast(it, cat); else toast("🧲 기억했어요"); }, 7000); }, 900); }
    return r;
  };

  // ── ⑤ CSV 가져오기: 열 짝 맞추기, 겹치는 기록 빼기 ──
  var CI = null;
  function csvRows(t) {
    t = String(t || "").replace(/^\uFEFF/, ""); var f = t.split(/\r?\n/).slice(0, 5).join("\n"), d = [",", "\t", ";"].sort(function (a, b) { return f.split(b).length - f.split(a).length; })[0], R = [], r = [], c = "", q = false;
    for (var i = 0; i < t.length; i++) { var x = t[i]; if (q) { if (x === '"') { if (t[i + 1] === '"') { c += '"'; i++; } else q = false; } else c += x; } else if (x === '"' && c === "") q = true; else if (x === d) { r.push(c); c = ""; } else if (x === "\n") { r.push(c); R.push(r); r = []; c = ""; } else if (x !== "\r") c += x; }
    if (c || r.length) { r.push(c); R.push(r); } return R.filter(function (z) { return z.some(function (y) { return y.trim(); }); }).map(function (z) { return z.map(function (y) { return y.trim().replace(/^'(?=[=+@-])/, ""); }); });
  }
  function ciDate(v) { v = String(v || ""); var m = v.match(/(\d{4})\D{1,3}(\d{1,2})\D{1,3}(\d{1,2})/) || v.match(/^(\d{4})(\d{2})(\d{2})/); if (m) { var y = +m[1], a = +m[2], b = +m[3]; return a >= 1 && a <= 12 && b >= 1 && b <= dIn(y, a) ? dkey(y, a, b) : ""; } m = v.match(/^(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{4})/); if (m && +m[1] <= 12 && +m[2] <= dIn(+m[3], +m[1])) return dkey(+m[3], +m[1], +m[2]); return ""; }
  function ciAmt(v) { v = String(v || ""); var neg = /^\s*[-(−]/.test(v), n = Math.round(parseFloat(v.replace(/[^\d.]/g, "")) || 0); return neg ? -n : n; }
  var CIF = [["d", "날짜", /날짜|일자|일시|date|거래일|승인일/i], ["a", "금액", /금액|출금|지출|amount|승인금|이용금|price/i], ["t", "내용", /항목|내용|가맹점|적요|거래처|item|desc|memo|상호|메모/i], ["c", "카테고리", /카테고리|분류|category/i], ["p", "결제 수단", /결제|카드|수단|자산|계좌|card|pay|account/i]];
  function ciGuess(H, body) { var M = {}, used = {}; CIF.forEach(function (f) { var i = -1; H.forEach(function (h, j) { if (i < 0 && !used[j] && f[2].test(h)) i = j; }); M[f[0]] = i; if (i >= 0) used[i] = 1; }); if (M.d < 0) H.forEach(function (h, j) { if (M.d < 0 && body.slice(0, 5).every(function (r) { return ciDate(r[j]); })) M.d = j; }); return M; }
  function ciCalc() {
    var M = CI.map, B = {}, o = { ok: [], dup: 0, bad: 0, inc: 0 }, vals = CI.body.map(function (r) { return ciAmt(r[M.a]); }), neg = vals.filter(function (v) { return v < 0; }).length, pos = vals.filter(function (v) { return v > 0; }).length, mixed = neg > 0 && pos > 0;
    realE().forEach(function (e) { var k = e.key + "|" + (e.amtOrig != null ? e.amtOrig : e.amount); B[k] = (B[k] || 0) + 1; });
    CI.body.forEach(function (r, i) { var k = ciDate(r[M.d]), v = vals[i]; if (!k || !v || Math.abs(v) > 1e8) { o.bad++; return; } if (mixed && v > 0) { o.inc++; return; } v = Math.abs(v); var bk = k + "|" + v; if (CI.skip && B[bk]) { B[bk]--; o.dup++; return; } var it = M.t >= 0 ? r[M.t] : "", cat = M.c >= 0 ? r[M.c] : ""; if (!cat) cat = guessCat("", it); o.ok.push({ k: k, a: v, t: it.slice(0, 60), c: cat.slice(0, 14), p: M.p >= 0 ? r[M.p] : "" }); });
    return o;
  }
  RXS.push(function () { return appMode() ? '<button class="rowbtn" data-px="csvin">📥 엑셀, CSV 가져오기 (다른 가계부, 카드사)</button>' : ""; });
  RXK.csvin = function () { CI = null; sheet('<div class="title" style="font-size:20px">📥 엑셀, CSV 가져오기</div><p class="px-sub">다른 가계부나 카드사에서 받은 파일을 장부에 합쳐요. 엑셀 파일(.xlsx)도 바로 읽어요. 파일은 이 폰에서만 읽어요</p><button class="px-primary" data-px="csvpick">📂 파일 고르기</button><input type="file" id="ciF" accept=".csv,.tsv,.txt,.xlsx,text/csv,text/plain,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" hidden><div class="px-fl">또는 표를 복사해 붙여 넣기</div><textarea class="px-in" id="ciT" rows="4" placeholder="날짜,카테고리,항목,금액,결제수단" aria-label="CSV 글"></textarea>' + rxBtn("csvread", "", "붙여 넣은 표 읽기", "px-ghost") + closeBtn()); };
  RXK.csvpick = function () { var f = document.getElementById("ciF"); if (f) f.click(); };
  document.addEventListener("change", function (ev) { if (!ev.target || ev.target.id !== "ciF" || !ev.target.files[0]) return; var f = ev.target.files[0]; f.arrayBuffer().then(function (b) { var t, h4 = new Uint8Array(b.slice(0, 4)); if (h4[0] === 0x50 && h4[1] === 0x4b) { if (!window.DecompressionStream) { toast("이 폰에서는 엑셀 파일을 못 풀어요. 엑셀에서 CSV로 저장한 뒤 골라 주세요"); return; } return xlRead(b).then(function (R) { ciLoad(rowsCsv(R)); }); } if (h4[0] === 0xd0 && h4[1] === 0xcf) { toast("옛날 엑셀 파일(.xls)이나 암호가 걸린 파일이에요. 엑셀에서 .xlsx나 CSV로 다시 저장해 주세요"); return; } try { t = new TextDecoder("utf-8", { fatal: true }).decode(b); } catch (e) { t = new TextDecoder("euc-kr").decode(b); } ciLoad(t); }).catch(function () { toast("파일을 읽지 못했어요. 다시 골라 주세요"); }); });
  RXK.csvread = function () { ciLoad((document.getElementById("ciT") || {}).value); };
  function ciLoad(t) { var R = csvRows(t); if (R.length < 2) { toast("표를 찾지 못했어요. 첫 줄은 열 이름, 다음 줄부터 내역이어야 해요"); return; } var hi = 0; R.slice(0, 15).some(function (r, i) { var n = CIF.filter(function (f) { return r.some(function (x) { return f[2].test(x); }); }).length; if (n >= 2) { hi = i; return true; } return false; }); var H = R[hi], body = R.slice(hi + 1); if (H.some(function (x) { return ciDate(x); })) { body = R; H = H.map(function (x, i) { return (i + 1) + "번째 열"; }); } CI = { H: H, body: body, skip: true, map: ciGuess(H, body) }; ciDraw(); }
  function ciDraw() {
    var M = CI.map, need = M.d < 0 || M.a < 0, o = need ? null : ciCalc();
    sheet('<div class="title" style="font-size:20px">📥 열 짝 맞추기</div><p class="px-sub">' + CI.body.length + "줄을 읽었어요. 어느 열이 무엇인지 확인해 주세요</p>" + CIF.map(function (f) { return '<label class="px-tg"><span>' + f[1] + (f[0] === "d" || f[0] === "a" ? ' <em class="px-req">꼭</em>' : "") + '</span><select data-cimap="' + f[0] + '"><option value="-1">' + (f[0] === "c" ? "알아서 고르기" : "없음") + "</option>" + CI.H.map(function (h, i) { return '<option value="' + i + '"' + (M[f[0]] === i ? " selected" : "") + ">" + esc(h || (i + 1) + "번째 열") + "</option>"; }).join("") + "</select></label>"; }).join("") +
      '<label class="px-tg"><span>이미 있는 기록은 빼기<small>같은 날, 같은 금액</small></span><input type="checkbox" id="ciS"' + (CI.skip ? " checked" : "") + "></label>" +
      (need ? '<div class="px-bkst warn">날짜와 금액 열을 골라 주세요</div>' : '<div class="px-bkst">' + o.ok.length + "건을 가져와요<small>" + ([o.dup ? "겹쳐서 뺀 것 " + o.dup + "건" : "", o.inc ? "들어온 돈 " + o.inc + "건은 빼요" : "", o.bad ? "날짜나 금액이 없는 " + o.bad + "줄은 건너뛰어요" : ""].filter(Boolean).join(", ") || "모두 새 기록이에요") + "</small></div>" + (o.ok.length ? '<div class="px-ffl">' + o.ok.slice(0, 3).map(function (x) { return "<div><span aria-hidden=\"true\">" + icon(x.c) + "</span><div><b>" + esc(x.t || x.c) + "</b><small>" + x.k.replace(/-/g, ".") + ", " + esc(x.c) + (x.p ? ", " + esc(x.p) : "") + "</small></div><em>" + won(x.a) + "</em></div>"; }).join("") + "</div>" : "") + '<button class="px-primary" data-px="csvgo"' + (o.ok.length ? "" : " disabled") + ">" + (o.ok.length ? o.ok.length + "건 가져오기" : "가져올 새 기록이 없어요") + "</button>") + rxBtn("csvin", "", "다른 파일 고르기", "px-ghost"));
  }
  document.addEventListener("change", function (ev) { var t = ev.target; if (!CI || !t || !t.getAttribute) return; var k = t.getAttribute("data-cimap"); if (k) { CI.map[k] = +t.value; ciDraw(); } else if (t.id === "ciS") { CI.skip = t.checked; ciDraw(); } });
  RXK.csvgo = function () { if (!CI) return; var o = ciCalc(), prev = NOTE_RAW; if (!o.ok.length) return; try { snTake("CSV 가져오기 전"); } catch (e) {} mergeRows(o.ok.map(function (x) { return { k: x.k, line: quickLine({ cat: x.c, item: x.t, amt: x.a, card: x.p.replace(/\//g, " ") }) }; })); CI = null; closeSheet(); renderApp(); undoTo(prev, "📥 " + num(o.ok.length) + "건을 장부에 합쳤어요"); };
  function mergeRows(rows) { /* 날짜별로 묶어 한 번에: 몇 천 줄도 금방 */
    var by = {}, L = bookLines(NOTE_RAW || BOOK_HEAD), at = {}, cur = null; rows.forEach(function (r) { (by[r.k] = by[r.k] || []).push(r.line); });
    L.forEach(function (x, i) { var k = bookKeyOf(x); if (k) { cur = k; at[k] = i; } else if (cur && x.trim()) at[cur] = i; });
    var fresh = [], ins = {}; Object.keys(by).forEach(function (k) { if (at[k] != null) ins[at[k]] = by[k]; else fresh.push(k); });
    var out = []; L.forEach(function (x, i) { out.push(x); if (ins[i]) out = out.concat(ins[i]); }); var tx = out.join("\n"); fresh.sort().forEach(function (k) { by[k].forEach(function (l) { tx = bookInsert(tx, k, l); }); }); bookCommit(tx);
  }
  var _ce546 = csvExport; csvExport = function (list, nm) { if (!list) return _ce546(); var E = ENTRIES; try { ENTRIES = list; _ce546(); } finally { ENTRIES = E; } };

  // ── ⑥ 백업: 파일로 저장, 복원할 때 합치기 ──
  var BKO = null, _ba546 = backupApply;
  backupApply = function (o) {
    if (!o || o.app !== "pinch-pennies" || !o.data || !o.data["pp-note"] || !appMode()) return _ba546(o);
    BKO = o; var inc = parseNote(o.data["pp-note"], CARD_LIST).entries, f = bkFresh(inc);
    sheet('<div class="title" style="font-size:20px">📂 어떻게 복원할까요?</div><p class="px-sub">' + esc((o.at || "").slice(0, 10).replace(/-/g, ".")) + " 백업이에요</p>" + '<div class="px-ctl"><div class="px-ctr"><button tabindex="-1" style="pointer-events:none"><b>백업 안의 기록</b><small>' + num(inc.length) + '건</small></button></div><div class="px-ctr"><button tabindex="-1" style="pointer-events:none"><b>지금 이 폰의 기록</b><small>' + num(realE().length) + '건</small></button></div><div class="px-ctr"><button tabindex="-1" style="pointer-events:none"><b>이 폰에 없는 기록</b><small>' + num(f.length) + "건</small></button></div></div>" +
      '<button class="px-primary" data-px="bkmerge"' + (f.length ? "" : " disabled") + ">" + (f.length ? "＋ 없는 " + num(f.length) + "건만 합치기" : "새로 합칠 기록이 없어요") + '</button><p class="px-hint" style="margin:6px 2px 12px">지금 기록과 설정은 그대로 두고 빠진 내역만 더해요</p>' + rxBtn("bkover", "", "백업으로 통째로 바꾸기", "px-ghost") + closeBtn());
  };
  function bkFresh(inc) { var B = {}; parseNote(NOTE_RAW, CARD_LIST).entries.forEach(function (e) { var k = e.key + "|" + e.amount + "|" + sgNorm(e.item); B[k] = (B[k] || 0) + 1; }); return inc.filter(function (e) { var k = e.key + "|" + e.amount + "|" + sgNorm(e.item); if (B[k]) { B[k]--; return false; } return true; }); }
  RXK.bkover = function () { if (BKO) _ba546(BKO); };
  RXK.bkmerge = function () { if (!BKO) return; var f = bkFresh(parseNote(BKO.data["pp-note"], CARD_LIST).entries), prev = NOTE_RAW; try { snTake("합치기 전"); var X = JSON.parse(BKO.data["pp-txmeta"] || "{}"), T = txmLoad(); f.forEach(function (e) { if (e.tag && X[e.tag] && !T[e.tag]) txmSet(e.tag, X[e.tag]); }); } catch (e) {} mergeRows(f.map(function (e) { return { k: e.key, line: e.raw }; })); BKO = null; closeSheet(); renderApp(); undoTo(prev, "📂 " + num(f.length) + "건을 합쳤어요"); };
  var _bs546 = backupSheet; backupSheet = function () { var r = _bs546.apply(this, arguments), h = document.querySelector('#sheet [data-px="bksave"]'); if (h) { h.insertAdjacentHTML("afterend", '<button class="px-ghost" data-px="bkfile">💾 파일로 저장 (.json)</button>'); var l = document.querySelector('#sheet [data-px="bkload"]'); if (l) l.textContent = "📂 백업 파일(.json) 불러오기"; } return r; }; window.ppxBackup = backupSheet;
  RXK.bkfile = function () { var js = JSON.stringify(backupData()), name = "pinch-pennies-backup-" + TODAY + ".json"; try { var f = new File([js], name, { type: "application/json" }); if (navigator.canShare && navigator.canShare({ files: [f] })) { navigator.share({ files: [f], title: name }).then(function () { backupDone(); toast("💾 백업 파일을 저장했어요"); }).catch(function () {}); return; } } catch (e) {} var a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([js], { type: "application/json" })); a.download = name; document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 2000); backupDone(); toast("💾 백업 파일을 저장했어요"); };

  // ── ⑦ 빠른 기록을 남은 돈 바로 아래로 (쓴 뒤 바로 적는 앱이니까) ──
  (function () { var TOP5 = ["budget", "flowup", "remind", "quick", "recent", "week"]; DEF = TOP5.concat(DEF.filter(function (k) { return TOP5.indexOf(k) < 0; })); /* v549: 적은 내역을 기록 칸 바로 아래에 */ if (LS.get("pp-m546")) return; LS.set("pp-m546", "1"); var P = ls("pp-home", null); if (P && P.order) { var i = P.order.indexOf("quick"); if (i >= 0) P.order.splice(i, 1); P.order.splice(P.order.indexOf("budget") + 1, 0, "quick"); lsSet("pp-home", P); } })();
  try { var c546 = document.createElement("style"); c546.textContent = "#msBar{position:fixed;left:12px;right:12px;bottom:calc(env(safe-area-inset-bottom) + 12px);z-index:60;background:var(--card);border-radius:22px;padding:14px 14px 10px;box-shadow:0 8px 30px rgba(0,0,0,.22);max-width:520px;margin:auto}.ms-h{display:flex;align-items:center;gap:6px}.ms-h b{flex:1;font-size:16px}.ms-h button{border:0;background:var(--fill);color:var(--text);font:inherit;font-size:14px;font-weight:600;min-height:44px;padding:0 14px;border-radius:12px}.ms-b{display:flex;margin-top:8px}.ms-b button{flex:1;border:0;background:none;color:var(--text);font:inherit;font-size:12px;font-weight:600;min-height:56px;border-radius:12px}.ms-b button i{display:block;font-style:normal;font-size:20px;line-height:1.3}.ms-b button:disabled{opacity:.35}.ms-on #tabs,.sheet-open #msBar{visibility:hidden}.ms-on #app{padding-bottom:170px}.ms-on .hist .it{position:relative}.ms-on .hist .it .av{position:relative}.ms-on .hist .it .av::after{content:\"\";position:absolute;right:-4px;bottom:-4px;width:20px;height:20px;border-radius:50%;background:var(--card);border:2px solid var(--text3);box-sizing:border-box}.ms-on .hist .it.msel .av::after{content:\"✓\";background:var(--accent);border-color:var(--accent);color:#fff;font-size:13px;font-weight:800;line-height:16px;text-align:center}.ms-on .hist .it.msel{background:var(--accent-soft);border-radius:14px}.ms-cpy{background:var(--good-soft);border-radius:14px}.ms-sr{display:flex;align-items:center;justify-content:space-between;gap:8px}.ms-sr .hseg{margin:2px 0 4px}.ms-sel{border:0;background:none;color:var(--accent);font:inherit;font-size:14px;font-weight:600;min-height:44px;padding:0 4px}" +
    ".px-ffc{display:flex;flex-wrap:wrap;gap:8px}.px-ffc.scr{flex-wrap:nowrap;overflow-x:auto;margin:0 -20px;padding:0 20px;scrollbar-width:none}.px-ffc.scr::-webkit-scrollbar{display:none}.px-ffc button{flex:none;border:0;background:var(--fill);color:var(--text);font:inherit;font-size:14px;font-weight:600;min-height:44px;padding:0 14px;border-radius:14px}.px-ffc button.on{background:var(--accent);color:#fff}.px-ffd{display:flex;align-items:center;gap:8px}.px-ffd .px-in{flex:1;min-width:0;width:0}.px-ffs{display:flex;align-items:center;justify-content:space-between;margin:20px 0 4px;padding-top:16px;border-top:1px solid var(--line)}.px-ffs b{display:block;font-size:22px}.px-ffs small{color:var(--text2);font-size:13px}.px-ffl>*{display:flex;align-items:center;gap:12px;width:100%;border:0;background:none;color:var(--text);font:inherit;text-align:left;padding:10px 0;min-height:52px}.px-ffl>*>span{font-size:22px;width:28px;text-align:center;flex:none}.px-ffl>*>div{flex:1;min-width:0}.px-ffl b{display:block;font-size:15px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.px-ffl small{font-size:13px;color:var(--text2)}.px-ffl em{font-style:normal;font-weight:700;white-space:nowrap}" +
    ".px-ctr{display:flex;align-items:center;gap:8px;min-height:52px}.px-ctr+.px-ctr{border-top:1px solid var(--line)}.px-ctr>button:first-child{flex:1;min-width:0;display:flex;align-items:center;gap:10px;border:0;background:none;color:var(--text);font:inherit;text-align:left;min-height:52px;padding:0}.px-ctr>button span{font-size:20px;width:26px;text-align:center}.px-ctr b{font-size:15px;font-weight:600}.px-ctr small{font-size:13px;color:var(--text2);margin-left:auto}.px-ctr.off>button:first-child{opacity:.5}.px-ctsw{display:flex;align-items:center;justify-content:center;width:44px;height:44px;flex:none}.px-ctsw input{width:22px;height:22px;accent-color:var(--accent)}.px-cti{display:grid;grid-template-columns:repeat(auto-fill,minmax(46px,1fr));gap:6px}.px-cti button{border:0;background:var(--fill);border-radius:14px;height:46px;font-size:22px}.px-cti button.on{box-shadow:inset 0 0 0 2px var(--accent);background:var(--accent-soft)}.px-dng{background:var(--bad)!important}.px-req{font-style:normal;font-size:12px;color:var(--bad)}.px-tg small{display:block;color:var(--text2);font-size:13px}.px-ffb{flex:none;border:0;background:var(--card);color:var(--text);font:inherit;font-size:14px;font-weight:600;border-radius:16px;padding:0 14px;height:48px}.hsrow{display:flex;gap:8px;align-items:stretch}.hsrow .search{flex:1;min-width:0}.px-tagc{display:inline-flex;align-items:center;border:0;background:var(--accent-soft);color:var(--accent);font:inherit;font-size:14px;font-weight:600;border-radius:12px;min-height:44px;padding:0 12px}"; document.head.appendChild(c546); } catch (e) {}
  SS_AL["태그"] = ["카테고리"]; SS_AL["규칙"] = ["분류 규칙"]; SS_AL["엑셀"] = ["CSV"]; SS_AL["가져오"] = ["CSV", "텍스트"];
  rxLoop("v546", "🧰 장부 다루기가 쉬워졌어요", [["☑️", "내역에서 선택을 누르면 여러 건의 분류, 날짜, 카드, 태그를 한 번에 바꾸거나 지워요", "history"], ["👉", "내역을 오른쪽으로 밀면 같은 걸 오늘 또 적어요", "history"], ["🔎", "자세히 찾기: 기간, 금액, 카테고리, 결제 수단, 태그를 함께 걸어요", "history"], ["#️⃣", "내용에 #제주여행처럼 적으면 태그로 묶여요", "history"], ["🏷️", "카테고리를 직접 만들고, 이름을 바꾸고, 안 쓰는 건 숨겨요", "cats"], ["🧲", "카테고리를 고치면 다음부터 기억해요. 설정에서 규칙을 볼 수 있어요", "crules"], ["📥", "다른 가계부나 카드사 CSV를 열 짝을 맞춰 가져와요", "csvin"], ["📂", "복원할 때 없는 기록만 합칠 수 있어요. 백업을 파일로도 저장해요", "set"], ["⚡", "빠른 기록을 남은 돈 바로 아래로 올렸어요. 홈 화면 편집에서 옮길 수 있어요", "home"]]);
  // ═══ v547: 글자 대비(4.5 넘게), 손가락 크기(44), 11px 글자 올리기
  try { var c547 = document.createElement("style"); c547.textContent = "#sheet .px-in,#app .px-in,#pxItem,#pxBuyN,#ltIn{min-height:48px}.chip,[data-px=anjump],.px-xbtns button,.px-seg2 button,.px-sug button,[data-px=mchgo],[data-px=wex],[data-px=qcard],[data-px=dcstt],[data-px=dctog],[data-px=defcset],[data-px=mtbv],[data-px=fvsug],[data-px=tipok],[data-px=flow],[data-px=yr],[data-px=yrhide],[data-px=sat],.px-mini{min-height:44px}.px-edit{min-height:44px}.trbtn,.fxday,[data-px=skin]{min-height:44px}.more,[data-px=tipnext],.tipline{min-height:44px}[data-px=qplus]{min-width:44px;min-height:44px}.insight .tg{font-size:12px!important}" +
    "#app .px-jump button,#app .px-jump.more button,#app .px-wex button,#app .px-chips button,#app .px-hx button,#app .px-fr button,#app .cgk,#app .px-motto,#app .px-link,#sheet .px-link,#sheet .px-seg button,#sheet .seg2 button,#sheet .px-chip,#sheet .px-mini,#sheet .cgk,#sheet .linkbtn,#sheet .px-xrow,#app .pill.blue,#sheet .pill.blue{min-height:44px!important}#app .px-hx button{padding-top:0;padding-bottom:0}#sheet input:not([type=checkbox]):not([type=radio]):not([type=range]),#sheet select{min-height:44px}#sheet summary,#app summary{min-height:44px;display:flex;align-items:center}" +
    "#app .px-hx small,#app .px-zd small,#app .dot,#app .px-eftank em,#app .px-plq-in em,#app .dp-w b,#app .c.spend small,#app .cw.zero span,#app .badge .bd,#app .px-hl,#app .px-hl span,#sheet .trbtn,#sheet .px-new,#sheet .px-newb,#sheet .px-fl small,#app p small{font-size:12px!important}#tabs button{font-size:11.5px!important}#app .dot{letter-spacing:-.04em}" +
    "@media (prefers-color-scheme:dark){html:not([data-skin=paper]) .px-primary,html:not([data-skin=paper]) button.primary,html:not([data-skin=paper]) .px-ffc button.on,html:not([data-skin=paper]) button.pri,html:not([data-skin=paper]) button.px-efadd,html:not([data-skin=paper]) .px-seg2 button.on,html:not([data-skin=paper]) .pill.blue,html:not([data-skin=paper]) .px-chip.on{background:#2b74de;color:#fff}}"; document.head.appendChild(c547); } catch (e) {}
  function ariaFix() { document.querySelectorAll("#sheet .px-fl + input, #sheet .px-fl + select, #sheet .px-fl + textarea").forEach(function (i) { if (!i.getAttribute("aria-label") && !i.placeholder) i.setAttribute("aria-label", i.previousElementSibling.textContent.trim()); }); }
  try { new MutationObserver(ariaFix).observe(document.getElementById("sheet"), { childList: true }); } catch (e) {}
  // ═══ v548: 기간별 흐름, 고정비 끝나는 달, 알림 고르기
  // ── ① 🗓️ 기간별 지출: 일, 주, 월, 월급 주기, 년을 바꿔 가며 + 카테고리와 결제 수단으로 좁혀 보기 ──
  var PV = { m: LS.get("pp-pv") || "w", cat: "", card: "", i: -1 };
  function pvRange(a, b) { return a.m === b.m ? a.m + "월 " + a.d + "일~" + b.d + "일" : a.m + "월 " + a.d + "일~" + b.m + "월 " + b.d + "일"; }
  function pvPay(n) { var p = keyParts(TODAY), O = []; for (var i = -n; i <= 1; i++) { var d = new Date(p.y, p.m - 1 + i, 1); O.push(pdDateIn(d.getFullYear(), d.getMonth() + 1)); } return O; }
  function pvBuckets(m) {
    var p = keyParts(TODAY), B = [], i, a, d;
    if (m === "d") for (i = 13; i >= 0; i--) { a = addDays(TODAY, -i); d = keyParts(a); B.push([a, a, i ? String(d.d) : "오늘", d.m + "월 " + d.d + "일"]); }
    else if (m === "w") for (i = 7; i >= 0; i--) { a = addDays(mondayOf(TODAY), -7 * i); d = keyParts(a); var z = keyParts(addDays(a, 6)); B.push([a, addDays(a, 6), i ? d.m + "/" + d.d : "이번 주", pvRange(d, z)]); }
    else if (m === "m") for (i = 11; i >= 0; i--) { d = new Date(p.y, p.m - 1 - i, 1); var y = d.getFullYear(), mo = d.getMonth() + 1; B.push([dkey(y, mo, 1), dkey(y, mo, new Date(y, mo, 0).getDate()), mo + "월", (y !== p.y ? y + "년 " : "") + mo + "월"]); }
    else if (m === "p") { var K = pvPay(7); for (i = 0; i < K.length - 1; i++) if (K[i] <= TODAY) { a = keyParts(K[i]); d = keyParts(addDays(K[i + 1], -1)); B.push([K[i], addDays(K[i + 1], -1), a.m + "/" + a.d, pvRange(a, d)]); } }
    else { var y0 = p.y; ENTRIES.forEach(function (e) { if (e.y < y0) y0 = e.y; }); for (i = Math.max(y0, p.y - 5); i <= p.y; i++) B.push([i + "-01-01", i + "-12-31", i + "년", i + "년"]); }
    /* 기록을 시작하기 전의 빈 막대는 안 보여 줘요 */
    var f = ENTRIES.reduce(function (x, e) { return e.key < x ? e.key : x; }, TODAY); B = B.filter(function (b) { return b[1] >= f; });
    return B;
  }
  function pvSum(a, b, all) { var R = { t: 0, f: 0, v: 0, n: 0, c: {} }; nowE().forEach(function (e) { if (e.key < a || e.key > b || e.key > TODAY || !e.amount) return; if (!all && ((PV.cat && e.cat !== PV.cat) || (PV.card && (e.card || "") !== PV.card))) return; var v = e.fx >= 0 ? (e.varAmt || 0) : e.amount; R.t += e.amount; R.v += v; R.f += e.amount - v; R.n++; R.c[e.cat] = (R.c[e.cat] || 0) + e.amount; }); return R; }
  /* 작년 같은 기간, 바로 앞 기간. 아직 안 끝난 기간은 지난 날만큼만 잘라서 견줘요 */
  function pvShift(k, y) { var p = keyParts(k); return dkey(p.y - y, p.m, Math.min(p.d, new Date(p.y - y, p.m, 0).getDate())); }
  function pvDiff(now, was) { var d = now - was; return Math.abs(d) < Math.max(1000, was * 0.02) ? '<b>비슷해요</b>' : '<b class="' + (d > 0 ? "px-up" : "px-dn") + '">' + won(Math.abs(d)) + (d > 0 ? " 더" : " 덜") + "</b>"; }
  function pvHTML() {
    if (ENTRIES.length < 3) return "";
    var hasP = !!pdLoad().day; if (PV.m === "p" && !hasP) PV.m = "w";
    var B = pvBuckets(PV.m), S = B.map(function (b) { return pvSum(b[0], b[1]); }), mx = Math.max.apply(null, S.map(function (x) { return x.t; }).concat([1]));
    if (!B.length) return ""; var i = PV.i >= 0 && PV.i < B.length ? PV.i : B.length - 1, b = B[i], s = S[i], live = b[1] >= TODAY, el = pdDaysX(b[0], live ? TODAY : b[1]);
    var C = {}; nowE().forEach(function (e) { if (e.key >= B[0][0] && e.amount) C[e.cat] = (C[e.cat] || 0) + e.amount; });
    var K = Object.keys(C).sort(function (x, y) { return C[y] - C[x]; }); if (PV.cat && K.indexOf(PV.cat) < 0) PV.cat = "";
    var opt = function (v, t, on) { return '<option value="' + esc(v) + '"' + (v === on ? " selected" : "") + ">" + t + "</option>"; };
    var row = [], q = B[i - 1]; if (q) { var q1 = live ? addDays(q[0], el) : q[1]; if (q1 > q[1]) q1 = q[1]; var qs = pvSum(q[0], q1); if (qs.t || s.t) row.push(["바로 앞" + (live ? " 같은 날까지" : ""), s.t, qs]); }
    if (PV.m !== "y" && PV.m !== "d") { var ya = PV.m === "w" ? addDays(b[0], -364) : pvShift(b[0], 1), yb = live ? addDays(ya, el) : PV.m === "w" ? addDays(b[1], -364) : pvShift(b[1], 1), yr = pvSum(ya, yb); if (yr.n >= 3) row.push(["작년 이맘때", s.t, yr]); }
    var top = Object.keys(s.c).sort(function (x, y) { return s.c[y] - s.c[x]; }), P = row.length ? row[row.length - 1][2] : null, pn = row.length ? row[row.length - 1][0] : "";
    return '<div class="card px-pv" id="pxPv"><div class="title">🗓️ 기간별 지출<small>고정비 포함</small></div><div class="px-seg2 pv-m" role="group" aria-label="묶는 기간">' + [["d", "일"], ["w", "주"], ["m", "월"]].concat(hasP ? [["p", "월급"]] : [], [["y", "년"]]).map(function (x) { return '<button data-px="pvm" data-v="' + x[0] + '" aria-pressed="' + (PV.m === x[0]) + '" class="' + (PV.m === x[0] ? "on" : "") + '">' + x[1] + "</button>"; }).join("") + "</div>" +
      '<div class="pv-f"><select id="pvC" class="px-in" aria-label="카테고리로 좁히기">' + opt("", "모든 카테고리", PV.cat) + K.map(function (k) { return opt(k, icon(k) + " " + esc(k), PV.cat); }).join("") + '</select><select id="pvK" class="px-in" aria-label="결제 수단으로 좁히기">' + opt("", "모든 결제 수단", PV.card) + CARDS.map(function (c) { return opt(c.key, esc(c.label), PV.card); }).join("") + "</select></div>" +
      '<div class="pv-b">' + B.map(function (x, j) { return '<button data-px="pvi" data-v="' + j + '" class="' + (j === i ? "on" : "") + '" aria-pressed="' + (j === i) + '" aria-label="' + x[3] + ", " + won(S[j].t) + '"><em>' + (S[j].t && (B.length <= 8 || j === i) ? short(S[j].t) : "") + '</em><i style="height:' + Math.max(3, Math.round(S[j].t / mx * 92)) + 'px"></i><span>' + x[2] + "</span></button>"; }).join("") + "</div>" +
      '<div class="pv-d"><div class="pv-t"><small>' + b[3] + (live && PV.m !== "d" ? ", 오늘까지" : "") + "</small><b>" + (s.n || s.f ? won(s.t) : "0원") + "</b><small>" + (s.n || s.f ? s.n + "건" : live ? "아직 기록이 없어요" : "기록이 없어요") + (s.f ? ", 생활비 " + won(s.v) + " + 고정비 " + won(s.f) : "") + "</small></div>" +
      row.map(function (r) { return '<div class="px-xrow"><span>' + r[0] + " " + won(r[2].t) + "</span>" + pvDiff(r[1], r[2].t) + "</div>"; }).join("") +
      (!PV.cat && top.length ? '<div class="px-fl" style="margin-top:12px">많이 쓴 순' + (P ? " <small>오른쪽은 " + (/작년/.test(pn) ? "작년 이맘때와" : "바로 앞 기간과") + "의 차이</small>" : "") + "</div>" + top.slice(0, 4).map(function (k) { return '<button class="pv-c" data-px="pvc" data-v="' + esc(k) + '"><span>' + icon(k) + " " + esc(k) + "</span><b>" + won(s.c[k]) + "</b>" + (P ? "<em>" + pvDiff(s.c[k], P.c[k] || 0) + "</em>" : "") + "</button>"; }).join("") : "") +
      (s.n ? rxBtn("pvgo", i, "이 기간 내역 " + s.n + "건 보기", "px-ghost") : "") + "</div></div>";
  }
  function pvDraw() { var c = document.getElementById("pxPv"); if (c) c.outerHTML = pvHTML(); }
  RXK.pvm = function (v) { PV.m = v; PV.i = -1; LS.set("pp-pv", v); pvDraw(); };
  RXK.pvi = function (v) { PV.i = +v; pvDraw(); };
  RXK.pvc = function (v) { PV.cat = v; pvDraw(); };
  RXK.pvgo = function (v) { var b = pvBuckets(PV.m)[+v]; if (!b) return; FF = ffNew(); FF.per = "own"; FF.from = b[0]; FF.to = b[1] > TODAY ? TODAY : b[1]; if (PV.cat) FF.cats = [PV.cat]; if (PV.card) FF.cards = [PV.card]; ffDraw(); };
  document.addEventListener("change", function (ev) { var i = ev.target && ev.target.id; if (i === "pvC") { PV.cat = ev.target.value; pvDraw(); } else if (i === "pvK") { PV.card = ev.target.value; pvDraw(); } });
  window.ppxPeriod = function (s) { return s && s.isCurrent ? pvHTML() : ""; };
  AN_CORE.push("기간별 지출");

  // ── ② 🔔 알림 고르기: 예산 80%, 100%, 내일 나가는 고정비, 지난주 요약을 하나씩 켜고 꺼요 ──
  var AL = [["b80", "🟠 생활비 80%를 썼을 때", "남은 날과 하루에 쓸 돈을 같이 알려 줘요"], ["b100", "🔴 생활비를 다 썼을 때", "한 달에 한 번만 알려 줘요"], ["fix", "💸 곧 빠져나갈 돈", "사흘 안에 나갈 카드값, 고정비"], ["week", "🗓️ 지난주 요약", "월요일에 지난주 생활비와 무지출 날"]];
  function alCfg() { var o = ls("pp-alerts", null) || {}; AL.forEach(function (a) { if (o[a[0]] == null) o[a[0]] = 1; }); return o; }
  function alList(s) {
    var C = alCfg(), X = ls("pp-alert-x", {}) || {}, O = [], ym = TODAY.slice(0, 7), tm = addDays(TODAY, 1); if (!s || !s.isCurrent || BOOT.demo) return O;
    if (s.avail > 0) { var r = s.variable / s.avail;
      if (r >= 1) { if (C.b100) O.push(["b100" + ym, "🔴", "이번 달 생활비를 다 썼어요. 남은 " + s.remainDays + "일은 꼭 필요한 것부터 골라 써요", "", 1]); }
      else if (r >= 0.8 && C.b80 && s.remainDays > 1) O.push(["b80" + ym, "🟠", "생활비의 " + Math.floor(r * 100) + "%를 썼어요. 남은 돈은 " + won(s.left) + "이에요", "", 1]); }
    /* 내일 나가는 돈은 홈의 '곧 빠져나갈 돈' 카드가 이미 알려 줘서, 켜고 끄기만 여기서 해요 */
    if (C.week && dow(TODAY) === 1) { var a = addDays(TODAY, -7), z = addDays(TODAY, -1), W = pvSum(a, z, 1), D = {}; ENTRIES.forEach(function (e) { if (e.key >= a && e.key <= z && (e.fx >= 0 ? e.varAmt : e.amount) > 0) D[e.key] = 1; }); if (W.n) O.push(["week" + a, "🗓️", "지난주 생활비는 " + won(W.v) + "이에요", "무지출 " + (7 - Object.keys(D).length) + "일, 기록 " + W.n + "건"]); }
    return O.filter(function (x) { return !X[x[0]]; });
  }
  var _rh548 = RX.home; RX.home = function (parts, s) { _rh548(parts, s); try { var L = alList(s); /* 예산 알림은 맨 위 카드와 겹치니 한 달에 한 번 짧은 말로만 */ L.filter(function (x) { return x[4]; }).forEach(function (x) { var X = ls("pp-alert-x", {}) || {}; X[x[0]] = 1; if (/^b100/.test(x[0])) X["b80" + x[0].slice(4)] = 1; lsSet("pp-alert-x", X); setTimeout(function () { toast(x[1] + " " + x[2]); }, 1600); }); L = L.filter(function (x) { return !x[4]; }); if (L.length) parts.remind = (parts.remind || "") + '<div class="card px-al">' + L.map(function (x) { return '<div><i aria-hidden="true">' + x[1] + "</i><span><b>" + x[2] + "</b><small>" + x[3] + '</small></span><button data-px="alx" data-v="' + x[0] + '" aria-label="알림 닫기">✕</button></div>'; }).join("") + "</div>"; } catch (e) { console.error(e); } };
  RXK.alx = function (v) { var X = ls("pp-alert-x", {}) || {}, K = Object.keys(X); if (K.length > 60) K.slice(0, 30).forEach(function (k) { delete X[k]; }); X[v] = 1; lsSet("pp-alert-x", X); renderApp(); };
  RXK.alset = function () { var C = alCfg(); sheet('<div class="title" style="font-size:20px">🔔 알림 고르기</div><p class="px-sub">필요한 것만 켜 두세요. 예산 알림은 그 선을 넘은 날 한 번, 나머지는 홈 위쪽에 한 줄로 떠요</p>' + AL.map(function (a) { return '<label class="px-tg"><span>' + a[1] + "<small>" + a[2] + '</small></span><input type="checkbox" data-al="' + a[0] + '"' + (C[a[0]] ? " checked" : "") + "></label>"; }).join("") + '<button class="rowbtn" data-px="remind">🌙 저녁 기록 알림 시간 정하기</button><button class="rowbtn" data-px="ntfy">📣 앱을 닫아도 폰으로 받기</button>' + closeBtn()); };
  document.addEventListener("change", function (ev) { var k = ev.target && ev.target.getAttribute && ev.target.getAttribute("data-al"); if (!k) return; var C = alCfg(); C[k] = ev.target.checked ? 1 : 0; lsSet("pp-alerts", C); renderApp(); });
  RXS.push(function () { var C = alCfg(), n = AL.filter(function (a) { return C[a[0]]; }).length; return '<button class="rowbtn" data-px="alset">🔔 알림 고르기 (' + n + "개 켬)</button>"; });
  try { var c548 = document.createElement("style"); c548.textContent = ".px-tg .nt-tm{border:0;border-radius:10px;background:var(--fill);color:var(--text);font:inherit;font-size:13px;min-height:44px;padding:0 8px;margin-left:auto;flex:none}#app .px-wex{margin-bottom:14px}#toast.on~.px-top,body.ms-on .px-top{opacity:0!important;pointer-events:none!important}#app .px-night .px-h small{color:#b9c4e6!important}#app .insight small,#app .cw small,#app .px-fl small,#sheet .px-cbe small,#sheet .px-ac small,#app .px-wkd small{font-size:12px!important}.px-new,.px-newb{background:#c81e2c!important}#sheet .fixrow{flex-wrap:wrap;gap:8px 10px;padding:12px 0;border-top:1px solid var(--line)}#sheet .fixrow>span{flex:1 1 0;min-width:calc(100% - 160px);order:1;display:flex;flex-wrap:wrap;align-items:center;gap:4px 8px;font-weight:600}#sheet .fixrow>b.num{order:2}#sheet .fixrow>.xbtn{order:3}#sheet .fixrow>.fxday{order:4;flex:1 1 0;min-width:0;margin:0;font-size:13px;padding:0 10px}.pv-m button{flex:1}.pv-t{margin-bottom:8px}.pv-m{margin:4px 0 10px;display:flex}.pv-f{display:flex;gap:8px;margin-bottom:12px}.pv-f select{flex:1;min-width:0;font-size:14px;padding:0 10px}.pv-b{display:flex;gap:3px;align-items:flex-end}.pv-b button{flex:1;min-width:0;border:0;background:none;padding:4px 0 0;font:inherit;color:var(--text2);display:flex;flex-direction:column;align-items:center;justify-content:flex-end;min-height:144px;cursor:pointer}.pv-b i{display:block;width:72%;max-width:30px;border-radius:6px 6px 2px 2px;background:var(--h2)}.pv-b button.on i{background:var(--accent)}.pv-b em{font-style:normal;font-size:12px;font-weight:600;white-space:nowrap;margin-bottom:4px;font-variant-numeric:tabular-nums}.pv-b span{font-size:12px;margin-top:6px;white-space:nowrap;letter-spacing:-.04em}.pv-b button.on em,.pv-b button.on span{color:var(--text);font-weight:700}@media (max-width:374px){.pv-b em{font-size:10.5px;letter-spacing:-.05em}}.px-ef .px-h b{white-space:nowrap}.px-ef .px-h small,.px-ef .px-h .px-link{white-space:nowrap}@media (max-width:374px){.px-ef .px-h small{display:none}}.px-flash{animation:pxFlash 1.8s ease}@keyframes pxFlash{0%,60%{box-shadow:0 0 0 3px var(--accent);border-radius:12px}100%{box-shadow:0 0 0 0 transparent}}" +
    ".pv-d{margin-top:14px;padding-top:14px;border-top:1px solid var(--line)}.pv-t small{display:block;font-size:13px;color:var(--text2)}.pv-t b{display:block;font-size:22px;font-weight:800;margin:2px 0;font-variant-numeric:tabular-nums}.pv-c{display:flex;width:100%;align-items:center;gap:8px;min-height:44px;border:0;background:none;padding:0;font:inherit;font-size:14.5px;color:var(--text);text-align:left}.pv-c span{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.pv-c b{font-variant-numeric:tabular-nums}.pv-c em{font-style:normal;font-size:13px;min-width:78px;text-align:right}.pv-c em b{font-weight:600}" +
    ".px-al{padding:6px 6px 6px 16px!important}.px-al>div{display:flex;align-items:center;gap:10px;min-height:56px}.px-al>div+div{border-top:1px solid var(--line)}.px-al i{font-style:normal;font-size:18px}.px-al span{flex:1;min-width:0}.px-al b{display:block;font-size:15px}.px-al small{display:block;font-size:13px;color:var(--text2);margin-top:1px}.px-al button{width:44px;height:44px;border:0;background:none;color:var(--text2);font-size:15px;flex:none}"; document.head.appendChild(c548); } catch (e) {}
  RXK.firstrec = function () { go("home"); setTimeout(function () { var i = document.getElementById("pxAmt"); if (i) { i.scrollIntoView({ block: "center" }); i.focus(); } }, 120); };
  rxLoop("v549", "🧭 겹치는 건 빼고, 자주 보는 건 위로", [["🧾", "최근 내역이 빠른 기록 바로 아래로 올라왔어요", "home"], ["💳", "내역 위쪽엔 실제로 쓴 카드 단추만 보여요", "history"], ["💰", "이달 큰 지출 TOP 5는 금액 큰 순 단추로 합쳤어요", "history"], ["💼", "월급에서 얼마 남을지가 카드마다 다르게 보이던 걸 같은 계산으로 맞췄어요", "analysis"], ["⏰", "이미 지난 날짜를 예측으로 보여 주던 걸 고쳤어요", "analysis"], ["⬆️", "맨 위로 단추가 알림 말풍선의 단추를 가리지 않아요", "home"], ["📣", "폰 알림마다 받을 시간을 따로 정해요", "ntfy"]]);
  rxLoop("v548", "🗓️ 기간별로 보고, 알림은 골라서", [["🗓️", "분석의 기간별 지출: 일, 주, 월, 월급 주기, 년을 바꿔 보고 막대를 누르면 그 기간 내역으로 이어져요", "analysis"], ["🔍", "카테고리나 결제 수단 하나만 골라 흐름을 봐요", "analysis"], ["📅", "바로 앞 기간, 작년 이맘때의 나와 카테고리별 차이를 봐요", "analysis"], ["🏁", "할부나 구독이 끝나는 달을 고정비에 정해 두면 그다음 달부터 알아서 빠져요", "set"], ["🩹", "설정을 열고 고정비를 고치면 나가는 날짜가 사라지던 문제를 고쳤어요", "set"], ["🔔", "알림 고르기: 생활비 80%, 100%, 곧 빠져나갈 돈, 지난주 요약", "alset"]]);
  // ═══ v550: 엑셀 파일(.xlsx)도 바로 읽기. 라이브러리 없이 zip을 풀어 첫 시트를 표로 바꿔요 (이 폰에서만)
  function xlInflate(u) { return new Response(new Blob([u]).stream().pipeThrough(new DecompressionStream("deflate-raw"))).arrayBuffer().then(function (b) { return new TextDecoder().decode(b); }); }
  function xlUnzip(buf) {
    var d = new DataView(buf), u = new Uint8Array(buf), e = buf.byteLength - 22, F = {}; while (e >= 0 && d.getUint32(e, true) !== 0x06054b50) e--; if (e < 0) throw new Error("zip");
    var n = d.getUint16(e + 10, true), p = d.getUint32(e + 16, true);
    for (var i = 0; i < n; i++) { var m = d.getUint16(p + 10, true), cs = d.getUint32(p + 20, true), nl = d.getUint16(p + 28, true), xl = d.getUint16(p + 30, true), cl = d.getUint16(p + 32, true), lo = d.getUint32(p + 42, true), nm = new TextDecoder().decode(u.subarray(p + 46, p + 46 + nl)), st0 = lo + 30 + d.getUint16(lo + 26, true) + d.getUint16(lo + 28, true); F[nm] = { m: m, b: u.subarray(st0, st0 + cs) }; p += 46 + nl + xl + cl; }
    return { names: Object.keys(F), get: function (k) { var f = F[k]; return !f ? Promise.resolve("") : f.m ? xlInflate(f.b) : Promise.resolve(new TextDecoder().decode(f.b)); } };
  }
  function xlRead(buf) {
    var Z = xlUnzip(buf), sh = Z.names.filter(function (x) { return /^xl\/worksheets\/[^\/]+\.xml$/.test(x); }).sort(function (a, b) { return (parseInt(a.replace(/\D/g, ""), 10) || 0) - (parseInt(b.replace(/\D/g, ""), 10) || 0); })[0]; if (!sh) return Promise.reject(new Error("sheet"));
    return Promise.all([Z.get("xl/sharedStrings.xml"), Z.get("xl/styles.xml"), Z.get(sh)]).then(function (T) {
      var X = function (t) { return new DOMParser().parseFromString(t || "<x/>", "application/xml"); }, all = function (n, t) { return [].slice.call(n.getElementsByTagNameNS("*", t)); }, txt = function (n) { return all(n, "t").filter(function (t) { return t.parentNode.localName !== "rPh"; }).map(function (t) { return t.textContent; }).join(""); };
      var SS = all(X(T[0]), "si").map(txt), S = X(T[1]), NF = {}, XF = all(S, "cellXfs")[0]; all(S, "numFmt").forEach(function (f) { NF[f.getAttribute("numFmtId")] = f.getAttribute("formatCode") || ""; });
      var DT = XF ? all(XF, "xf").map(function (x) { var i = +x.getAttribute("numFmtId"); return (i >= 14 && i <= 17) || i === 22 || (i >= 27 && i <= 36) || (i >= 50 && i <= 58) || /[yd년일]/i.test((NF[i] || "").replace(/"[^"]*"|\[[^\]]*\]/g, "")); }) : [], D = X(T[2]), e1904 = false;
      return all(D, "row").map(function (r) {
        var o = [], nx = 0; all(r, "c").forEach(function (c) { var ref = (c.getAttribute("r") || "").replace(/\d/g, ""), i = nx; if (ref) { i = 0; for (var j = 0; j < ref.length; j++) i = i * 26 + ref.charCodeAt(j) - 64; i--; } nx = i + 1; var t = c.getAttribute("t"), v = all(c, "v")[0], x = v ? v.textContent : "";
          if (t === "s") x = SS[+x] || ""; else if (t === "inlineStr") x = txt(c); else if (t !== "str" && x !== "" && DT[+c.getAttribute("s") || 0] && +x > 20000 && +x < 80000) { var dd = new Date(Date.UTC(1899, 11, 30) + Math.floor(+x) * 864e5); x = dd.getUTCFullYear() + "-" + pad2(dd.getUTCMonth() + 1) + "-" + pad2(dd.getUTCDate()); }
          o[i] = x; }); for (var k = 0; k < o.length; k++) if (o[k] == null) o[k] = ""; return o;
      }).filter(function (r) { return r.some(function (x) { return String(x).trim(); }); });
    });
  }
  function rowsCsv(R) { return R.map(function (r) { return r.map(function (x) { x = String(x); return /[",\n\t;]/.test(x) ? '"' + x.replace(/"/g, '""') + '"' : x; }).join(","); }).join("\n"); }
  rxLoop("v550", "📥 엑셀 파일을 그대로", [["📥", "카드사나 다른 가계부의 엑셀 파일(.xlsx)을 CSV로 바꾸지 않고 바로 가져와요", "csvin"], ["🔒", "파일은 어디에도 안 보내고 이 폰에서만 읽어요", "csvin"]]);
  // ═══ v551: 설정 묶음 다시 나누기 (기록 묶음에 27개가 섞여 있던 걸 하는 일대로)
  (function () {
    var G = {
      rec: ["📝 기록", "px:cats px:crules px:defcard px:sugoff px:whyoff px:cue px:trip px:mart px:fxrate px:favs sh:clip px:scset sh:unhide"],
      asset: ["💸 들어오고 나가는 돈", "px:mrev px:flow px:inc px:bill px:annual px:iou px:gift px:wal px:sell"],
      money: ["🧮 목표와 계산기", "px:cbedit px:svgoal sh:profile px:netpay px:saving px:acct px:bonus px:first px:gguide px:dict"],
      ntf: ["🔔 알림과 꼬집이", "px:alset px:remind px:ntfy px:naglv px:quiet px:off"],
      look: ["🎨 화면 꾸미기", "px:deco px:home px:theme px:bigtxt px:simple px:priv px:prvo skin"],
      data: ["💾 데이터와 도움말", "px:backup px:csvin px:csv px:export px:snap px:dsafe px:dcheck sh:help px:guide px:yr px:newf px:upchk"] };
    SG.forEach(function (g) { var x = G[g[0]]; if (!x) return; g[1] = x[0]; g[2] = x[1].split(" "); });
    NEWK.length = 0;   // NEW 표시는 두 달이 지난 것들이라 뗐어요
    var _sg551 = window.ppxSetGroups; window.ppxSetGroups = function () {
      var c = document.querySelector('#sheet [data-px="chg"]'); if (c) c.remove();   // 새 기능 둘러보기와 겹쳐요
      var r = _sg551.apply(this, arguments);
      SG.forEach(function (g) { var d = document.querySelector('#sheet details[data-sgk="' + g[0] + '"] .list'); if (!d || d.getAttribute("data-o")) return; d.setAttribute("data-o", "1"); var ix = function (e) { var i = g[2].indexOf(sgKey(e)); return i < 0 ? 99 : i; }; [].slice.call(d.children).sort(function (a, b) { return ix(a) - ix(b); }).forEach(function (e) { d.appendChild(e); }); });
      return r;
    };
  })();
  try { var c551 = document.createElement("style"); c551.textContent = ".px-fw>div small{white-space:normal}.px-skn button,[data-px=ansug]{display:inline-flex;align-items:center;justify-content:center}"; document.head.appendChild(c551); } catch (e) {}
  rxLoop("v551", "🗂️ 설정을 하는 일대로 다시 나눴어요", [["📝", "기록 묶음에 27개가 섞여 있던 걸 돈 장부, 목표와 계산기, 알림, 화면, 데이터로 나눴어요", "set"], ["⬆️", "묶음마다 자주 쓰는 게 맨 위로", "set"], ["🔍", "설정 찾기에서 이름으로 바로 찾는 건 그대로예요", "set"]]);
  rxLoop("v552", "⚡ 더 빠르고, 더 다정하게", [["⚡", "기록이 몇천 건 쌓여도 홈과 챌린지가 더 빨리 떠요", "home"], ["✍️", "적고 나면 쓰지 말라는 말 대신 기록을 반기는 말이 떠요", "home"], ["👏", "오늘 하루 몫을 넘긴 날엔 사흘 연속 칭찬이 안 나와요", "home"]]);
  // ═══ v553: 키보드와 화면 읽기로도 내역을 열 수 있게
  document.addEventListener("keydown", function (ev) { var t = ev.target; if ((ev.key !== "Enter" && ev.key !== " ") || !t || t.tagName === "BUTTON" || !t.matches || !t.matches('.it[role="checkbox"][tabindex]')) return; ev.preventDefault(); t.click(); });
  try { var c553 = document.createElement("style"); c553.textContent = ".it[data-id]:focus-visible{outline:2px solid var(--accent);outline-offset:2px;border-radius:12px}"; document.head.appendChild(c553); } catch (e) {}
  rxLoop("v553", "♿ 손이 불편해도, 눈이 불편해도", [["♿", "화면 읽어 주기(VoiceOver)가 내역 한 줄을 단추로 알려 주고, 키보드로도 열려요", "history"], ["📣", "폰 알림 이름을 누르면 켜고 끄기가, 시간을 누르면 시간 고르기가 돼요", "ntfy"]]);
  rxLoop("v554", "🗓️ 달이 바뀌는 날에도 자연스럽게", [["🌙", "달의 마지막 며칠, 하루 몫이 갑자기 커 보이면 다 안 써도 된다고 같이 알려 줘요", "home"], ["🧾", "1일엔 최근 내역에 지난달 마지막 기록이 보여요", "home"], ["🩺", "월급이 얼마나 남을지는 5일은 지나야 어림해요", "analysis"]]);
  // ═══ v555: 페이퍼/글래스 화면에서도 글씨가 또렷하게, 홈 꾸미기 버튼 크게
  try { var c555 = document.createElement("style"); c555.textContent = "html[data-skin=paper]{--text3:#6A6761;--accent:#0069B3}.it .m .cr{color:#a84e00}html[data-skin=paper] .w,html[data-skin=paper] .delta.down{opacity:1}" +
    "[data-px=hup],[data-px=hdn],[data-px=hhide]{min-height:44px!important;min-width:44px!important}.dp-w:not(.now):not(.fut) i{background:#90c2ff!important}#pxGlR{height:44px}.px-glr{padding:0 4px 4px}" +
    "@media (prefers-color-scheme:dark){.dp-w:not(.now):not(.fut) i{background:#1f4b87!important}html[data-skin=paper]{--text3:#A09C93;--accent:#69A9D5}.it .m .cr{color:#ffb066}html[data-skin=paper] .px-primary,html[data-skin=paper] button.primary,html[data-skin=paper] .primary,html[data-skin=paper] .px-ffc button.on,html[data-skin=paper] button.pri,html[data-skin=paper] button.px-efadd,html[data-skin=paper] .px-seg2 button.on,html[data-skin=paper] .pill.blue,html[data-skin=paper] .px-chip.on{color:#101418!important}html[data-skin=paper] .px-primary small,html[data-skin=paper] .primary small{color:#101418!important}}"; document.head.appendChild(c555); } catch (e) {}
  // 💾 v555: 저장 공간이 꽉 찼을 때. 장부가 먼저예요. 지워도 되는 복사본(오래된 스냅샷, 옛 버전 이사용 사본)부터 비워요
  window.ppxFree = function (tryAgain) {
    var S = snLoad();
    if (S.length > 1) { snSave(S.slice(0, 1)); if (tryAgain()) return true; }
    if ((LS.get("pp-premig-v307") || "").length > 5) { LS.set("pp-premig-v307", "1"); if (tryAgain()) return true; }
    if (S.length) { LS.del("ppx-snap"); if (tryAgain()) return true; }
    return false;
  };
  window.ppxUnsaved = function (bad) {
    var b = document.getElementById("pxUnsv");
    if (!bad) { if (b) b.remove(); return; }
    if (b) return;
    b = document.createElement("div"); b.id = "pxUnsv"; b.setAttribute("role", "alert");
    b.innerHTML = '<span>⚠️ 저장 공간이 꽉 차서 방금 기록이 저장되지 않았어요. 앱을 닫기 전에 백업해 주세요</span><button data-px="unsvbk">백업</button>';
    document.body.appendChild(b);
  };
  RXK.unsvbk = function () { backupSheet(); };
  try { var cUn = document.createElement("style"); cUn.textContent = "#pxUnsv{position:fixed;left:12px;right:12px;top:calc(10px + env(safe-area-inset-top,0px));z-index:9400;display:flex;gap:10px;align-items:center;background:#b3261e;color:#fff;border-radius:16px;padding:12px 14px;font-size:14px;font-weight:700;line-height:1.45;box-shadow:0 8px 24px rgba(0,0,0,.25)}#pxUnsv span{flex:1}#pxUnsv button{flex:none;min-height:44px;padding:0 16px;border-radius:12px;background:#fff;color:#b3261e;font-weight:800}.sheet-open #pxUnsv{display:none}"; document.head.appendChild(cUn); } catch (e) {}
  rxLoop("v555", "🛟 기록을 더 안전하게, 글씨는 더 또렷하게", [["💾", "저장 공간이 꽉 차면 오래된 복사본부터 비우고 다시 저장해요. 그래도 안 되면 빨간 안내가 계속 보여요", "set"], ["📄", "페이퍼와 글래스 화면의 흐린 글씨와 버튼이 또렷해졌어요", "set"], ["🏠", "홈 꾸미기 화살표 버튼이 커졌어요", "set"]]);
  rxLoop("v556", "돈 계산 더 정직하게 10군데", [["📈", "월말 예측에서 한 번에 10만원 넘게 쓴 건 매일 쓰는 셈 치지 않아요. 코트 한 벌이 한 달 예측을 부풀리지 않게", "home"], ["🔍", "이거 아꼈으면 카드도 한 번 산 큰 물건은 1년으로 곱하지 않아요", "analysis"], ["👻", "이번 주 기록이 비어 있으면 지난주의 나를 이겼다고 미리 말하지 않아요", "home"], ["🛟", "워터탱크 설명을 한 줄로 줄였어요", "home"], ["🏷️", "가격 변화 카드에서 구독은 빼요. 구독 카드가 따로 알려 줘요", "analysis"], ["🧾", "내역 요약 숫자에 원을 붙였어요", "history"], ["💳", "결제수단의 지난달 비교를 1.9만원 덜처럼 말로 보여 줘요", "analysis"], ["📱", "작은 폰에서도 예산 시작 버튼이 한 줄로 보여요", "home"], ["🗣️", "페이스를 속도로, 같은 기간을 이맘때로 말을 맞췄어요", "analysis"], ["🔢", "홈 맨 위 지난달 비교도 20.2만원처럼 분석과 같은 모양으로", "home"]]);
  rxLoop("v557", "한 번 더 다듬기 10군데", [["📌", "매달 나가는 것 카드에서 고정비로 등록하기를 누르면 설정에 이름과 금액이 미리 채워져요", "home"], ["🏷️", "가격 변화 카드는 값이 바뀐 것만 보여 주고, 그대로인 건 한 줄로 묶어요", "analysis"], ["🌱", "1년 잔디도 통계에서 뺀 카테고리를 챌린지와 똑같이 빼고 세요", "challenge"], ["🧾", "내역 상세의 카드 안내를 두 문장으로 또렷하게", "history"], ["🛟", "작은 폰에서 워터탱크 제목이 두 줄로 꺾이지 않아요", "home"], ["🏙️", "작은 폰에서 티끌 타운 카드의 판 정보가 한 줄로 보여요", "challenge"], ["📊", "작은 폰에서 기간별 지출 막대 위 숫자가 겹치지 않아요", "analysis"], ["💚", "오늘 무지출 카드 문장을 한 줄로", "home"], ["🌱", "챌린지 맨 위 한 줄 요약은 바로 아래 무지출 카드와 같은 말이라 뺐어요", "challenge"], ["📆", "예산 추천 버튼을 55만원으로 정하기처럼 짧게", "analysis"]]);
  // ═══ v559: 🐐 꽁돈 상담소. "적금이 만기됐어요, 어떻게 할까요?" 같은 질문에 마스터마인드 회장이 내 기록을 보고 답해요
  //   답의 뼈대는 김경필 머니 트레이너가 알려 온 원칙: 선저축 후소비, 연간 이벤트 몫 분리, 목적 통장 하나로 덩치 키우기, 결제 3심, 차 허세 지수, 식비 6:2:2
  //   계산은 전부 폰 안에서 해요. 기록은 밖으로 나가지 않아요
  var GG_Q = [
    ["matur", "🏦", "적금 만기", function (a) { return "적금이 만기가 되어서 " + a + " 정도의 돈이 생겼어요. 어떻게 하는 게 좋을까요?"; }, "만기를 맞으셨군요, 진심으로 축하드립니다. 다만 만기일은 돈이 가장 쉽게 새는 날이기도 하지요. 이 돈은 상금이 아니라 다음 목돈의 씨앗으로 대해 주십시오."],
    ["parent", "👪", "부모님 용돈", function (a) { return "부모님이 " + a + "을 용돈으로 주셨어요. 어떻게 할까요?"; }, "부모님께 감사 인사부터 올리시지요. 마음이 담긴 돈은 오래 남는 곳에 두는 것이 도리입니다. 먼저 떼어 두시고 남은 몫으로 즐거움을 누리십시오."],
    ["bonus", "💼", "보너스, 성과급", function (a) { return "보너스로 " + a + "을 받았어요. 어떻게 쓰는 게 좋을까요?"; }, "노고에 대한 보답이군요, 수고 많으셨습니다. 원칙은 같습니다, 먼저 저축하고 나중에 쓰는 것이지요. 저축할 몫부터 떼어 두시지요."],
    ["refund", "🧾", "연말정산 환급", function (a) { return "연말정산 환급으로 " + a + "이 들어왔어요. 어떻게 할까요?"; }, "환급금은 본디 월급이었던 돈입니다. 공돈처럼 쓰시면 한 해 동안 아낀 것을 하루에 쓰시는 셈이지요. 없던 돈인 듯 저축으로 옮기시지요."],
    ["sell", "📦", "중고 판매", function (a) { return "안 쓰는 물건을 팔아서 " + a + "이 생겼어요. 어디에 두면 좋을까요?"; }, "잠들어 있던 물건이 돈이 되었군요. 이 돈으로 다시 물건을 들이시면 제자리입니다. 그대로 저축으로 옮기시면 집도 통장도 가벼워지지요."],
    ["luck", "🍀", "당첨, 행운", function (a) { return "운 좋게 " + a + "이 생겼어요. 어떻게 하면 좋을까요?"; }, "운으로 온 돈은 운처럼 사라지기 쉽습니다. 들뜬 날에는 결정을 미루시지요. 순서대로 자리를 잡아 두면 행운이 실력이 됩니다."],
    ["etc", "✨", "그냥 생긴 돈", function (a) { return a + " 정도 여윳돈이 생겼어요. 어떻게 하는 게 좋을까요?"; }, "어디서 왔든 돈은 돈입니다. 빚, 바닥, 곧 나갈 돈, 목표 순으로 자리를 잡아 드리지요."]
  ];
  var GG_W = [["none", "🙂", "딱히 없어요", ""], ["trip", "✈️", "여행", " 여행도 가고 싶어요."], ["shop", "🛍️", "사고 싶은 것", " 사고 싶은 것도 있어요."], ["car", "🚗", "차", " 차를 살까 고민 중이에요."], ["invest", "📈", "투자", " 투자를 해 볼까 싶기도 해요."]];
  function ggLoad() { var d = { a: 0, src: "matur", want: "none", debt: 0, joy: 10 }, o = ls("pp-ggong", d); return o && typeof o === "object" ? o : d; }
  function ggRevol() { var from = addDays(TODAY, -60), R = /리볼빙|현금\s*서비스|카드\s*론|단기\s*카드\s*대출|장기\s*카드\s*대출/; return nowE().filter(function (e) { return e.key >= from && R.test((e.item || "") + " " + (e.cat || "")); }); }
  function ggFood() { var from = addDays(TODAY, -29), R = /데이트|식사|식비|외식|카페|커피|술자리|술집|회식|배달|간식|음식|점심|저녁|아침|밥|치킨|맥주|베이커리|빵|마트|장보기|식료품/; return nowE().filter(function (e) { return e.key >= from && e.key <= TODAY && !e.fut && R.test((e.cat || "") + " " + (e.item || "")); }).reduce(function (a, e) { return a + (e.fx >= 0 ? e.varAmt : e.amount); }, 0); }
  function ggPlan(X, debt, joyR, src) {
    var s = window.PP_LAST_S || LAST_S || {}, rows = [], left = X, r1k = function (v) { return Math.round(v / 1000) * 1000; };
    var joy = Math.min(X, r1k(X * joyR / 100)), jw = joy; if (debt > 0) joy = Math.max(0, Math.min(joy, Math.floor((X - debt) / 1000) * 1000)); var rem = (X - joy) % 1000; if (joy) { joy += rem; rem = 0; } left -= joy;   // v569: 천 원 아래 자투리는 나를 위한 몫에 얹어서 나눔은 천 원 단위로
    var take = function (k, ic, t, need, why) { var a = Math.min(left, Math.max(0, r1k(need))); if (a < 1000) return 0; left -= a; rows.push({ k: k, ic: ic, t: t, a: a, why: why, sav: /^(ef|goal|long|soon)/.test(k) }); return a; };
    if (debt > 0) { var dA = take("debt", "💳", "이자 비싼 빚 먼저 갚기", debt, "리볼빙, 현금서비스, 카드론은 이자가 연 15%를 훌쩍 넘습니다. 갚는 순간 그 이자만큼 확실히 버시는 셈입니다"); if (dA && debt - dA >= 1000) rows[rows.length - 1].why += ". 남은 빚 " + won(debt - dA) + "은 다음 월급에서 가장 먼저 갚으시지요"; if (dA && joy < jw) rows[rows.length - 1].why += joy ? ". 마음 편히 쓸 몫은 빚을 갚고 남은 만큼만 두었습니다" : ". 마음 편히 쓸 몫은 빚을 다 갚으신 다음부터 챙기시지요"; }
    var iou = 0; try { iou = iouLoad().filter(function (x) { return !x.done && x.dir === "in"; }).reduce(function (a, x) { return a + (+x.amt || 0); }, 0); } catch (e) {}
    if (iou) take("iou", "🤝", "빌린 돈 갚기", iou, "돈도 사람도 잃지 않도록, 받은 마음부터 돌려드리시지요");
    if (s.isCurrent && s.budget && s.left < 0) take("over", "🩹", "이번 달 넘은 예산 메우기", -s.left, "넘은 만큼 메워 두시면 다음 달을 넘은 돈 없이 새로 시작하실 수 있습니다");
    var on = saveOn(), F = { T: 0, ef: 0 }, base = 0; try { F = saveFlow(); base = efBase(); } catch (e) {}
    var ef1 = on && F.ef < base ? take("ef1", "🛟", "워터탱크 1개월치까지", base - F.ef, "급할 때 적금을 깨거나 빚을 내지 않도록, 한 달 생활비는 바로 꺼낼 수 있어야 합니다") : 0;
    var soon = [], sum = 0; try { fwList(60).forEach(function (x) { if (x.t === "an") { soon.push(x.n); sum += x.a; } }); } catch (e) {}
    try { gLoad().forEach(function (g) { if (g.io === "out" && g.d > TODAY && g.d <= addDays(TODAY, 60) && g.a > 0) { soon.push((g.p || "") + " 경조사"); sum += g.a; } }); } catch (e) {}
    if (sum) take("soon", "🗓️", "연간 이벤트 몫 떼어 두기", sum, esc(soon.slice(0, 3).join(", ")) + (soon.length > 3 ? " 외" : "") + "가 두 달 안에 나갑니다. 저축이 무너지는 가장 큰 이유가 바로 이런 비정기 지출이지요");
    if (on && F.T > F.ef + ef1) take("ef", "🛟", "워터탱크 가득 채우기", F.T - F.ef - ef1, "생활비 " + ((efLoad() || {}).months || 3) + "개월치가 차면 웬만한 일에는 흔들리지 않으십니다");
    var G = null; try { G = goalLoad(); } catch (e) {}
    if (G && G.amount) { var gl = 0; try { gl = goalSaved(G); } catch (e) {} if (G.amount > gl) take("goal", "🎯", esc(G.what || "내 목표") + " 목표에 보태기", G.amount - gl, "목적이 있는 돈은 좀처럼 새지 않습니다. 꽁돈이 목표로 가는 지름길이 되지요"); }
    if (left >= 1000) { var a = r1k(left); rows.push({ k: "long", ic: "🌱", t: "목적 저축통장으로", a: a, why: src === "matur" ? "만기일에 곧바로 다음 목돈 통장으로 옮기시지요. 자잘하게 나누지 마시고 하나로 모아 월급 3배를 넘는 덩치로 키우십시오" : "쓸 곳이 정해지지 않은 돈은 곧장 종잣돈 통장으로 보내시지요. 작은 통장 여럿보다 큰 통장 하나가 깨지지 않습니다", sav: true }); left -= a; }
    if (joy) rows.push({ k: "joy", ic: "🎁", t: "나를 위한 몫", a: joy, why: "이 안에서는 마음 편히 쓰십시오. 전부 묶어 두면 오래 가지 못합니다" });
    return rows;
  }
  // v575: 브라우저 기본 확인창 대신 앱 안 확인창 (지우기 같은 되돌리기 어려운 일)
  window.ppAsk = function (msg, yes, fn, danger) {
    var o = document.createElement("div"); o.className = "pp-ask"; o.setAttribute("role", "alertdialog"); o.setAttribute("aria-modal", "true");
    o.innerHTML = '<div class="pp-ab"><p>' + esc(msg).replace(/\n/g, "<br>") + '</p><div class="pp-ar"><button class="pp-an">취소</button><button class="pp-ay' + (danger === false ? "" : " d") + '">' + esc(yes || "지우기") + "</button></div></div>";
    var bye = function () { o.classList.remove("on"); document.removeEventListener("keydown", key, true); setTimeout(function () { o.remove(); }, 200); }, key = function (e) { if (e.key === "Escape") { e.stopImmediatePropagation(); e.preventDefault(); bye(); } };
    o.addEventListener("click", function (e) { if (e.target === o || e.target.closest(".pp-an")) bye(); else if (e.target.closest(".pp-ay")) { bye(); try { fn(); } catch (er) {} } });
    document.addEventListener("keydown", key, true); document.body.appendChild(o); requestAnimationFrame(function () { o.classList.add("on"); var y = o.querySelector(".pp-an"); if (y) y.focus({ preventScroll: true }); });
  };
  try { var ak = document.createElement("style"); ak.textContent = ".pp-ask{position:fixed;inset:0;z-index:9600;background:rgba(0,0,0,.38);display:flex;align-items:center;justify-content:center;padding:24px;opacity:0;transition:opacity .2s}.pp-ask.on{opacity:1}" +
    ".pp-ab{width:100%;max-width:340px;background:var(--card);color:var(--text);border-radius:22px;padding:22px 18px 16px;box-shadow:0 20px 60px rgba(0,0,0,.3);transform:scale(.94);transition:transform .25s cubic-bezier(.3,1.3,.5,1)}.pp-ask.on .pp-ab{transform:none}" +
    ".pp-ab p{margin:0 0 18px;font-size:16px;font-weight:600;line-height:1.5;text-align:center;word-break:keep-all}.pp-ar{display:flex;gap:8px}.pp-ar button{flex:1;min-height:48px;border:0;border-radius:14px;font:inherit;font-size:15.5px;font-weight:700;background:var(--fill);color:var(--text)}.pp-ar .pp-ay{background:var(--accent,#3182f6);color:#fff}.pp-ar .pp-ay.d{background:#e5484d}.pp-ar button:focus:not(:focus-visible),.gs-next:focus:not(:focus-visible){outline:none}"; document.head.appendChild(ak); } catch (e) {}
  // v573: 회장님 버블이 입력칸 위에 겹치면 왼쪽으로 살짝 비켜서 반만 보이기 (누르면 그대로 열려요)
  (function () { var tk = 0, chk = function () { tk = 0; var f = document.getElementById("ggFab"); if (!f) return; var r = f.getBoundingClientRect(), hit = false; if (!r.width) return;
      document.querySelectorAll("#app input:not([type=hidden]),#app textarea,#app select").forEach(function (el) { if (hit) return; var q = el.getBoundingClientRect(); if (q.width && q.bottom > r.top - 4 && q.top < r.bottom + 4 && q.right > r.left - 4 && q.left < r.right + 4) hit = true; });
      f.classList.toggle("dodge", hit || down); var t = document.querySelector(".gf-tip"); if (t) t.classList.toggle("dodge", hit || down); };
    // v575: 아래로 내리는 동안은 비켜 있다가, 위로 올리거나 멈추면 돌아와요
    var lastY = window.scrollY, down = false, rest = 0;
    var ask = function () { var y = window.scrollY; if (Math.abs(y - lastY) > 6) { down = y > lastY && y > 120; lastY = y; } clearTimeout(rest); rest = setTimeout(function () { down = false; chk(); }, 1400); if (!tk) tk = setTimeout(chk, 90); };
    window.addEventListener("scroll", ask, { passive: true }); window.addEventListener("resize", ask); setInterval(function () { if (!document.hidden) chk(); }, 1200); setTimeout(chk, 600);
    try { var dc = document.createElement("style"); dc.textContent = "#ggFab{transition:transform .32s cubic-bezier(.3,.7,.3,1),opacity .25s}#ggFab.dodge{transform:translateX(calc(-100% + 18px));opacity:.6}.gf-tip.dodge{opacity:0;pointer-events:none}"; document.head.appendChild(dc); } catch (e) {} })();
  // v583: 이름표 없는 입력칸에 바로 위 제목을 이름으로 (화면 읽기, 아이폰 키보드 위 이전 다음 이동)
  (function () { var nm = function () { var sh = document.getElementById("sheet"); if (!sh) return; sh.querySelectorAll("input:not([type=hidden]):not([aria-label]),select:not([aria-label]),textarea:not([aria-label])").forEach(function (el) { if (el.id && sh.querySelector('label[for="' + el.id + '"]')) return; if (el.closest("label")) return; var t = "", n = el; for (var k = 0; k < 4 && n && !t; k++) { var pr = n.previousElementSibling; while (pr && !t) { if (/px-fl|label|field/.test(pr.className || "") || pr.tagName === "LABEL") t = (pr.textContent || "").trim(); pr = pr.previousElementSibling; } n = n.parentElement; if (n && n.id === "sheet") break; } if (!t) t = el.placeholder || ""; if (t) el.setAttribute("aria-label", t.replace(/\s+/g, " ").slice(0, 40)); }); };
    try { new MutationObserver(function () { setTimeout(nm, 0); }).observe(document.getElementById("sheet") || document.body, { childList: true }); } catch (e) {} })();
  // v583: 마트 예산 칸에서 키보드 완료를 누르면 바로 장보기 시작
  document.addEventListener("keydown", function (e) { if (e.key === "Enter" && e.target && e.target.id === "mtB") { e.preventDefault(); var g = document.querySelector('#sheet [data-px="mtgo"]'); if (g) g.click(); } }, true);
  try { var v583 = document.createElement("style"); v583.textContent = ".px-fvi{display:inline-flex;align-items:center;justify-content:center;width:22px;height:22px;border-radius:50%;background:var(--fill);color:var(--text3);font-size:12px;font-weight:700;font-style:normal}" +
    ".fixrow .xbtn{position:relative}.fixrow .xbtn::after{content:\"\";position:absolute;inset:-7px}.gg-chips button{min-height:38px}"; document.head.appendChild(v583); } catch (e) {}
  RXK.glav = function (v) { var A = document.getElementById("glAmt"); if (A) { A.value = String(+v); A.dispatchEvent(new Event("input", { bubbles: true })); } };
  // v585: 내역 고치기 금액 칸은 누르면 전체 선택 (지우지 않고 바로 새 금액)
  document.addEventListener("focusin", function (e) { if (e.target && e.target.id === "edAmt") setTimeout(function () { try { e.target.select(); } catch (er) {} }, 0); }, true);
  try { var v585 = document.createElement("style"); v585.textContent = "#sheet .fixrow:has(>.fxday)::after{content:\"\";order:3;flex-basis:100%;height:0}.edrow #edDate{flex:0 0 auto;width:150px;padding:10px 8px}.px-wsum small{white-space:nowrap}body.sheet-open .frpuff{display:none}"; document.head.appendChild(v585); } catch (e) {}
  // v573: 누르기 쉬운 크기 (작은 단추 넓히기)
  try { var v573 = document.createElement("style"); v573.textContent =
    ".eyebtn{position:relative}.eyebtn::after{content:\"\";position:absolute;inset:-7px}" +
    ".px-seg button[data-px=qday],.px-seg button[data-px=qdate]{min-height:38px}.hseg button{min-height:38px}" +
    ".px-gbtn{min-height:40px}.px-xrow button{min-height:40px}.foldhd{min-height:44px}" +
    "#app button.x,#app .dismiss,#app button[aria-label=\"닫기\"]{min-width:40px;min-height:40px}";
    document.head.appendChild(v573); } catch (e) {}
  // v568: 회장님 한마디 50가지. 내 상황에 꼭 맞는 말을 먼저, 나머지는 그때그때 다르게 (직전에 본 말은 쉬어 가요)
  var GG_TIPS = [
    ["zero", "💸", "월급날 0원 세팅", function (c) { return "월급이 들어온 날 자동이체로 월급통장을 0원으로 맞추십시오. 쓰고 남은 돈은 좀처럼 모이지 않습니다." + (c.I > 0 ? " 지금 월급이라면 " + c.R(c.I * 0.5) + "을 먼저 떼어 두시지요." : ""); }, ""],
    ["annual", "🗓️", "연간 이벤트 통장", function () { return "경조사, 세금, 자동차보험, 계절 옷, 여행처럼 1년에 몇 번 나가는 돈을 모두 더해 12로 나눈 만큼 매달 떼어 두시지요. 연 500만 원이면 한 달 약 42만 원입니다."; }, ""],
    ["onegoal", "🎯", "목적 통장 하나", function (c) { return "목표는 월급 3배를 넘는 천만 원 단위로 세우시지요." + (c.I > 0 ? " 지금 월급이라면 " + c.R(Math.max(10000000, Math.ceil(c.I * 3 / 10000000) * 10000000)) + "부터입니다." : "") + " 그 덩치가 되어야 쉽게 깨지지 않습니다."; }, "matur"],
    ["first1", "🏁", "첫 1억의 의미", function () { return "1억은 본격적인 자산 증식의 출발선이자 절제 습관의 증명서입니다. 사회초년생이라면 5년에서 7년 안을 목표로 삼으시지요."; }, "matur"],
    ["rate1", "📈", "1억 전까진 저축률", function () { return "종잣돈 1억 전까지는 수익률보다 모으는 금액이 자산을 키웁니다. 한 방을 노리기보다 꾸준히 넣을 수 있는 만큼만 하시지요."; }, ""],
    ["three", "⚖️", "결제 3심 제도", function () { return "1심은 장바구니에 담고 사흘 기다리기, 2심은 가진 것으로 대신할 수 있는지 살피기, 3심은 연간 예산이 남았는지 보기입니다. 셋 다 통과하면 그때 사셔도 늦지 않습니다."; }, "luck"],
    ["food", "🍽️", "식비 6:2:2", function () { return "식비는 월급의 20~30% 안에서 다스리시지요. 그 안을 장보기 60, 외식 20, 배달 20으로 나누시면 새는 곳이 보입니다."; }, ""],
    ["small", "☕", "작은 고정 소비", function () { return "점심은 구내식당을, 식후 커피는 사내 머신이나 저가 브랜드를 활용하시지요. 매일의 작은 지출이 한 달이면 큰돈입니다."; }, ""],
    ["lux", "🧺", "사치재는 20% 안에서", function () { return "지출을 꼭 필요한 것, 있으면 좋은 것, 사치재로 나누어 보시지요. 20대라면 사치재는 20% 안에서 다스리셔야 종잣돈이 모입니다."; }, "bonus"],
    ["week", "📒", "일주일에 한 번 점검", function () { return "적어 두기만 하지 마시고 일주일에 한 번 손수 내역과 결제 건수를 살피십시오. 예산을 넘었는지 그때 바로 보입니다."; }, ""],
    ["check", "💳", "체크카드 한 장", function () { return "생활비 통장에는 체크카드 한 장만 연결하시지요. 신용카드 할부가 끼어들 틈을 주지 않는 것이 비결입니다."; }, ""],
    ["hub", "🏧", "급여통장은 들어오는 문", function () { return "급여통장에는 카드도 현금 인출도 연결하지 마십시오. 들어온 날 각 통장으로 나누어 보내는 문 역할이면 충분합니다."; }, ""],
    ["tiny", "🧱", "자잘한 적금 경계", function () { return "5만 원, 10만 원짜리 목적 없는 적금은 만기 날 여행비가 되기 쉽습니다. 하나로 합쳐 덩치를 키우시지요."; }, "matur"],
    ["car6", "🚗", "차는 월급 6개월치", function (c) { return "차 값은 월급 6개월치까지가 적정이고, 9개월치를 넘으면 유지비와 감가가 자산을 막습니다." + (c.I > 0 ? " 지금 월급이라면 " + c.R(c.I * 6) + "까지입니다." : ""); }, "car"],
    ["bus", "🚌", "450만 원 전엔 대중교통", function () { return "대중교통이 잘 닿는 곳이라면 월 소득 450만 원이 되기 전까지 차는 미루시는 편이 이득입니다."; }, "car"],
    ["fence", "🏢", "월급이라는 울타리", function () { return "큰 한 방이나 성급한 창업보다, 직장이라는 울타리 안에서 꾸준한 현금흐름을 만드는 것이 먼저입니다. 그 안에서 제2의 업을 준비하시지요."; }, ""],
    ["health", "💪", "건강도 자산", function () { return "노후에는 돈만큼 건강이 중요합니다. 몸을 돌보는 일이 곧 병원비를 아끼는 저축이지요."; }, ""],
    ["life", "🧭", "생활력과 생존력", function () { return "스스로 생활을 꾸리는 힘과 변화에 적응하는 힘이 있어야 노후 자금이 오래 갑니다. 돈과 함께 그 힘도 길러 두시지요."; }, ""],
    ["slow", "🐢", "천천히 은퇴하기", function () { return "은퇴를 서두르기보다 월 100만 원이라도 꾸준히 버는 일을 이어 가는 편이 자산이 바닥나는 때를 늦춥니다."; }, ""],
    ["old15", "👴", "노후 생활비는 1.5배", function () { return "은퇴 후에도 병원비와 경조사비, 사회 활동비는 이어집니다. 노후 생활비는 지금 생활비의 1.5배로 잡아 두시지요."; }, ""],
    ["pension", "🧮", "개인연금은 적당히", function () { return "개인연금은 긴 세월의 물가와 수수료를 견뎌야 합니다. 저축 가운데 15%를 크게 넘지 않도록 조절하시지요."; }, ""],
    ["ef3", "🛟", "비상금 석 달 치", function () { return "생활비 석 달 치는 바로 꺼낼 수 있는 곳에 두셔야 합니다. 그래야 급한 일에 적금을 깨지 않지요."; }, "luck"],
    ["debt", "🔥", "비싼 빚부터", function () { return "리볼빙과 현금서비스의 이자는 저축 이자를 훌쩍 넘습니다. 갚는 것이 가장 확실한 투자이지요."; }, ""],
    ["freeze", "📉", "생활 수준 동결", function () { return "소득이 오를 때 생활 수준을 그대로 두시면 오른 만큼이 고스란히 저축이 됩니다."; }, "bonus"],
    ["name", "🏷️", "통장에 이름 붙이기", function () { return "통장마다 목적의 이름을 붙여 두시지요. 이름이 붙은 돈은 함부로 꺼내기 어렵습니다."; }, "parent"],
    ["wait3", "⏳", "사흘의 법칙", function () { return "사고 싶은 것이 생기면 장바구니에 담고 사흘을 기다려 보시지요. 대개는 그 사이에 마음이 식습니다."; }, ""],
    ["subs", "🔁", "구독 점검", function () { return "매달 빠져나가는 구독을 한 번 훑어보시지요. 쓰지 않는 구독 하나가 1년이면 꽤 큰돈입니다."; }, ""],
    ["fridge", "🧊", "위시 냉장고", function () { return "갖고 싶은 것은 위시 냉장고에 넣어 숙성시키시지요. 숙성이 끝나도 원하신다면 그때는 즐겁게 사셔도 됩니다."; }, ""],
    ["event", "💐", "경조사 예비비", function () { return "경조사비는 갑자기 찾아옵니다. 매달 조금씩 예비비로 떼어 두시면 마음까지 넉넉해지지요."; }, "parent"],
    ["refund", "🧾", "환급은 미리 낸 월급", function () { return "환급금은 한 해 동안 미리 낸 내 월급입니다. 들어오는 날 그대로 저축으로 보내시지요."; }, "refund"],
    ["half", "🎁", "보너스는 절반 이상", function () { return "보너스와 성과급은 절반 이상을 저축으로 돌리시지요. 남은 몫은 기분 좋게 쓰셔도 됩니다."; }, "bonus"],
    ["auto", "🌱", "의지보다 자동이체", function () { return "의지보다 자동이체가 강합니다. 월급날 다음 날로 저축 이체를 걸어 두시지요."; }, "parent"],
    ["rate", "📊", "저축률 목표", function (c) { return "소득이 생긴 지 5년까지는 50%, 10년까지는 40%를 모으시지요. 시간이 갈수록 고정비가 늘어 저축률은 떨어지기 마련입니다." + (c.I > 0 ? " 지금 월급의 절반은 " + c.R(c.I * 0.5) + "입니다." : ""); }, "bonus"],
    ["swap", "🔄", "있는 것으로 대신하기", function () { return "새로 사기 전에 집에 있는 것으로 대신할 수 있는지 먼저 살피십시오. 생각보다 많은 것이 이미 있습니다."; }, "sell"],
    ["lunch", "🍱", "도시락 하루", function () { return "일주일에 하루만 도시락을 싸셔도 한 달 외식비가 눈에 띄게 줄어듭니다."; }, ""],
    ["deliv", "🛵", "배달 상한", function () { return "배달은 식비의 20%를 넘지 않게 상한을 정해 두시지요. 배달비와 최소 주문 금액이 생각보다 큽니다."; }, ""],
    ["resell", "📦", "중고로 비우기", function () { return "쓰지 않는 물건은 중고로 내놓으시지요. 집도 가벼워지고 종잣돈도 생깁니다."; }, "sell"],
    ["number", "🔢", "목표는 숫자로", function () { return "목표는 금액과 날짜로 적어 두셔야 합니다. 막연한 목표는 막연하게 사라지지요."; }, "etc"],
    ["year", "📅", "1년 예산", function () { return "한 해의 저축과 소비 예산을 미리 세워 두시지요. 그 안에서만 쓰시면 큰 지출도 흔들리지 않습니다."; }, "etc"],
    ["compare", "🪞", "비교는 작년의 나와", function () { return "남의 소비와 견주시면 끝이 없습니다. 비교는 작년의 자신과 하시지요."; }, ""],
    ["reward", "🎉", "보상 소비 경계", function () { return "힘든 날의 보상 소비는 습관이 되기 쉽습니다. 보상은 돈이 들지 않는 것으로 고르시지요."; }, "bonus"],
    ["night", "🌙", "밤에는 담기만", function () { return "늦은 밤의 결제는 다음 날 아침 후회가 되기 쉽습니다. 밤에는 장바구니에만 담아 두시지요."; }, ""],
    ["fixed", "💡", "고정비부터 손보기", function () { return "아끼기 시작하신다면 고정비부터 손보시지요. 한 번 줄이면 매달 저절로 아껴집니다."; }, ""],
    ["phone", "📱", "통신비 점검", function () { return "통신 요금제를 쓰는 만큼에 맞추시지요. 알뜰 요금제로 바꾸시면 매달 몇만 원이 남습니다."; }, ""],
    ["house", "🏠", "주거비는 30% 안으로", function () { return "주거비가 소득의 30%를 넘으면 저축이 버거워집니다. 다음 이사 때 이 선을 기억해 두시지요."; }, ""],
    ["lend", "🤝", "빌려줄 때의 원칙", function () { return "돈을 빌려줄 때는 돌려받지 못해도 괜찮은 만큼만 빌려주시지요. 돈과 사람을 함께 지키는 방법입니다."; }, ""],
    ["base", "🔐", "투자 전에 바닥부터", function () { return "투자는 비상금과 빚 정리가 끝난 뒤의 이야기입니다. 바닥이 단단해야 흔들려도 버팁니다."; }, "luck"],
    ["coin", "🪙", "잔돈의 힘", function () { return "결제하고 남는 잔돈을 모아 보시지요. 작은 습관이 1년이면 제법 묵직해집니다."; }, ""],
    ["record", "📝", "기록의 힘", function () { return "적는 것만으로도 지출은 줄어듭니다. 지금처럼 꾸준히 적어 주시지요."; }, "etc"],
    ["second", "🧓", "제2의 업", function () { return "월급이 있을 때 제2의 업을 천천히 준비하시지요. 은퇴 후의 현금흐름이 가장 든든한 연금입니다."; }, ""]
  ];
  function ggTips(P, X, rows) {
    var I = pdInc(), out = [], R = function (v) { return wonS(Math.round(v / 10000) * 10000) + "원"; }, has = function (k) { return rows.some(function (r) { return r.k === k; }); }, joy = rows.filter(function (r) { return r.k === "joy"; })[0], skip = {};
    if (P.want === "trip" || P.want === "shop") { skip.three = skip.wait3 = 1; out.push(["⚖️", "결제 3심부터", (joy ? "쓰시는 것은 스스로를 위한 몫 " + won(joy.a) + " 안에서만 하시지요. " : "마음 편히 쓸 몫을 0으로 고르셨으니, 쓰고 싶으시면 10%만 열어 두시지요. ") + "1심은 장바구니에 담고 사흘 기다리기, 2심은 가진 것으로 대신할 수 있는지 살피기, 3심은 연간 이벤트 예산이 남았는지 보기입니다."]); }
    if (P.want === "car") { skip.car6 = 1; out.push(["🚗", "차 허세 지수", I > 0 ? "차 값을 월급 6개월치로 나눈 값입니다. 1.0 이하가 적정이니 " + R(I * 6) + "까지가 품위 있는 선이지요. 1.5를 넘는 " + R(I * 9) + " 위로는 유지비와 감가가 자산을 막습니다. 2.0인 " + R(I * 12) + "이면 1년 치 월급을 고스란히 차에 넣으시는 셈입니다." : "차 값은 월급 6개월치까지가 적정, 9개월치를 넘으면 위험합니다. 설정의 내 정보에 실수령을 적어 주시면 금액으로 셈해 드리지요."]); }
    if (P.want === "invest") { skip.rate1 = skip.base = 1; out.push(["📈", "1억 전까진 저축률", "종잣돈 1억 전까지는 수익률보다 모으는 금액이 자산을 키웁니다. 빚과 바닥을 먼저 채우시고, 한 방을 노리기보다 꾸준히 넣을 수 있는 만큼만 하시지요."]); }
    var f = I > 0 ? ggFood() : 0; if (I > 0 && f > I * 0.3) { skip.food = 1; out.push(["🍽️", "식비 6:2:2", "최근 30일 식비가 " + R(f) + ", 월급의 " + Math.round(f / I * 100) + "%입니다. 식비는 월급의 20~30% 안에서 다스리시지요. 그 안을 장보기 60, 외식 20, 배달 20으로 나누시면 새는 곳이 보입니다."]); }
    if (has("soon")) skip.annual = 1; if (has("debt")) skip.debt = 1;
    var G = null; try { G = goalLoad(); } catch (e) {} if (G && G.amount) skip.onegoal = 1;
    var last = ls("pp-ggtipl", []); if (!Array.isArray(last)) last = [];
    var age = 0; try { age = SET.profile && SET.profile.by ? +TODAY.slice(0, 4) - SET.profile.by : 0; } catch (e) {}
    if (age && age < 40) ["health", "life", "slow", "old15", "pension", "second"].forEach(function (k) { skip[k] = 1; });
    if ((P.a || 0) < 3000000) skip.first1 = skip.rate1 = 1;
    var C = { I: I, R: R }, pool = GG_TIPS.filter(function (t) { return !skip[t[0]] && last.indexOf(t[0]) < 0 && (t[4] !== "car" || P.want === "car") && (["matur", "bonus", "refund", "sell"].indexOf(t[4]) < 0 || t[4] === P.src); });
    if (pool.length < 3 - out.length) pool = GG_TIPS.filter(function (t) { return !skip[t[0]] && (t[4] !== "car" || P.want === "car") && (["matur", "bonus", "refund", "sell"].indexOf(t[4]) < 0 || t[4] === P.src); });
    pool.forEach(function (t) { t.sc = Math.random() + (t[4] === P.src ? 0.7 : 0); }); pool.sort(function (a, b) { return b.sc - a.sc; });
    var shown = []; pool.slice(0, Math.max(0, 3 - out.length)).forEach(function (t) { shown.push(t[0]); out.push([t[1], t[2], t[3](C)]); });
    lsSet("pp-ggtipl", shown.concat(last).slice(0, 9));
    return out.slice(0, 3);
  }
  // v577: 금액 칩은 돈의 종류에 맞게 (용돈은 작게, 만기는 크게), 지금 금액과 같은 칩은 켜진 모양
  var GG_AMC = { matur: [1000000, 3000000, 5000000, 10000000, 20000000], parent: [50000, 100000, 300000, 500000, 1000000], bonus: [500000, 1000000, 3000000, 5000000, 10000000], refund: [100000, 300000, 500000, 1000000, 2000000], sell: [30000, 50000, 100000, 300000, 500000], luck: [10000, 50000, 100000, 500000, 1000000] };
  function ggChips(P) { return (GG_AMC[P.src] || [100000, 300000, 500000, 1000000, 3000000]).map(function (v) { return '<button data-px="ggset" data-v="' + v + '"' + (P.a === v ? ' class="on"' : "") + ">" + wonS(v) + "원</button>"; }).join(""); }
  var GG_PH = { matur: "예: 3,000,000", parent: "예: 100,000", bonus: "예: 1,000,000", refund: "예: 300,000", sell: "예: 50,000", luck: "예: 50,000" };
  function ggChipsPaint() { var P = ggRead(), c = document.querySelector("#sheet .gg-amc"), a = document.getElementById("ggA"); if (c) c.innerHTML = ggChips(P); if (a) a.placeholder = GG_PH[P.src] || "0"; }
  document.addEventListener("input", function (e) { if (e.target && e.target.id === "ggA") { var c = document.querySelector("#sheet .gg-amc"), v = parseInt(String(e.target.value).replace(/[^0-9]/g, ""), 10) || 0; if (c) [].forEach.call(c.children, function (b) { b.classList.toggle("on", +b.getAttribute("data-v") === v); }); } }, true);
  function ggForm() {
    var P = ggLoad(), rv = ggRevol();
    sheet('<div class="gg-hero"><span>🐐</span><div><b>꽁돈 상담소</b><small>마스터마인드 회장이 내 기록을 보고 답해 줘요</small></div></div>' +
      '<div class="px-fl">무슨 돈이 생겼어요?</div><div class="gg-chips gg-src">' + GG_Q.map(function (x) { return '<button data-px="ggsrc" data-v="' + x[0] + '" class="' + (P.src === x[0] ? "on" : "") + '">' + x[1] + " " + x[2] + "</button>"; }).join("") + "</div>" +
      '<div class="px-fl">얼마예요?</div><div class="gg-amt"><input id="ggA" inputmode="numeric" enterkeyhint="go" autocomplete="off" placeholder="' + (GG_PH[P.src] || "0") + '" value="' + (P.a ? num(P.a) : "") + '"><span>원</span></div><div class="gg-read" id="ggAr"></div>' +
      '<div class="gg-chips gg-amc">' + ggChips(P) + "</div>" +
      '<div class="px-fl">쓰고 싶은 곳이 있어요?</div><div class="gg-chips gg-want">' + GG_W.map(function (x) { return '<button data-px="ggwant" data-v="' + x[0] + '" class="' + (P.want === x[0] ? "on" : "") + '">' + x[1] + " " + x[2] + "</button>"; }).join("") + "</div>" +
      '<div class="px-fl">이자 비싼 빚이 남았어요? <em>선택</em></div><div class="gg-amt sm"><input id="ggD" inputmode="numeric" autocomplete="off" placeholder="없으면 비워 둬요" value="' + (P.debt ? num(P.debt) : "") + '"><span>원</span></div>' +
      '<p class="gg-note">' + (rv.length ? "🚨 최근 " + esc(rv[rv.length - 1].item || rv[rv.length - 1].cat) + " 기록이 보여요. 아직 남은 돈이 있다면 적어 주세요" : "리볼빙, 현금서비스, 카드론처럼 이자가 붙는 빚의 남은 돈이에요") + "</p>" +
      '<div class="px-fl">마음 편히 쓸 몫</div><div class="px-seg gg-joy">' + [0, 10, 20].map(function (v) { return '<button data-px="ggjoy" data-v="' + v + '" class="' + (+P.joy === v ? "on" : "") + '">' + (v ? v + '%<small class="gg-jv" data-p="' + v + '"></small>' : "안 쓸래요") + "</button>"; }).join("") + "</div>" + '<p class="gg-jn" id="ggJn"' + (P.debt > 0 ? "" : " hidden") + ">💳 빚이 남아 있으면 빚부터 채우고, 남는 만큼만 쓸 몫으로 둬요</p>" + ggHistHTML() +
      '<button class="px-primary" data-px="ggrun" style="margin-top:16px">🐐 회장님께 물어보기</button>' +
      '<button class="gg-fx" data-px="ggfx">🎭 커튼 연출 ' + (LS.get("pp-ggfx") === "off" ? "꺼짐" : "켜짐") + "</button>" + closeBtn());
    var a = document.getElementById("ggA"), d = document.getElementById("ggD");
    [a, d].forEach(function (el) { if (el) el.addEventListener("input", function () { var v = Math.min(9999999999, parseInt(el.value.replace(/[^0-9]/g, ""), 10) || 0); el.value = v ? num(v) : ""; if (el === a) ggLive(); else { var jn = document.getElementById("ggJn"); if (jn) jn.hidden = !(v > 0); } }); if (el) el.addEventListener("keydown", function (e) { if (e.key === "Enter") { e.preventDefault(); el.blur(); RXK.ggrun(); } }); }); ggLive();
  }
  function ggRead() { var P = ggLoad(), a = document.getElementById("ggA"), d = document.getElementById("ggD"); if (a) P.a = parseInt(a.value.replace(/[^0-9]/g, ""), 10) || 0; if (d) P.debt = parseInt(d.value.replace(/[^0-9]/g, ""), 10) || 0; lsSet("pp-ggong", P); return P; }
  var GG_LAST = null;
  function ggTipsHTML(tips) { return tips.map(function (t) { return '<div class="gg-tip"><span>' + t[0] + "</span><div><b>" + t[1] + "</b><small>" + t[2] + "</small></div></div>"; }).join(""); }
  RXK.ggtips = function () { var L = GG_LAST, box = document.querySelector("#sheet .gg-tips"); if (!L || !L.rows || !box) return; box.classList.add("swap"); setTimeout(function () { box.innerHTML = ggTipsHTML(ggTips(L.P, L.X, L.rows)); box.classList.remove("swap"); }, 160); ggBuzz(8); };
  // v572: 사고 싶은 것이 있다면 위시 냉장고로 (바로 사지 않고 숙성)
  RXK.ggwish = function () { closeSheet(); go("wish"); setTimeout(function () { var b = document.querySelector('#app [data-act="wishadd"]'); if (b) b.click(); }, 380); };
  function ggResult() {
    var P = ggLoad(), X = P.a, Q = GG_Q.filter(function (x) { return x[0] === P.src; })[0] || GG_Q[6], W = GG_W.filter(function (x) { return x[0] === P.want; })[0] || GG_W[0];
    var rows = ggPlan(X, P.debt || 0, +P.joy || 0, P.src), tips = ggTips(P, X, rows), mx = Math.max.apply(null, rows.map(function (r) { return r.a; }).concat([1]));
    var savA = saveOn() ? rows.filter(function (r) { return r.sav; }).reduce(function (a, r) { return a + r.a; }, 0) : 0; var OP = ggAny(GG_OPEN[P.src] || [Q[4]], "op-" + P.src); GG_LAST = { sav: savA, src: Q[2], lines: ggLines(Q, rows, OP), P: P, X: X, rows: rows };
    sheet('<div class="gg-q">' + esc((function (t) { var i = t.lastIndexOf(". "); return i < 0 ? t + W[3] : t.slice(0, i + 1) + W[3] + t.slice(i + 1); })(Q[3](wonS(X) + "원"))) + "</div>" +
      '<div class="gg-a"><span>🐐</span><div><b>마스터마인드 회장</b><p>' + OP + "</p></div></div>" +
      '<div class="gg-h">이렇게 나누어 보시지요</div>' +
      rows.map(function (r, i) { return '<div class="gg-row"><i>' + (i + 1) + '</i><span class="gg-ic">' + r.ic + '</span><div><div class="gg-t"><b>' + r.t + "</b><em>" + won(r.a) + '<span class="gg-pc">' + (X ? Math.max(1, Math.round(r.a / X * 100)) : 0) + "%</span>" + '</em></div><div class="gg-bar"><s style="width:' + Math.max(4, Math.round(r.a / mx * 100)) + '%"></s></div><small>' + r.why + "</small></div></div>"; }).join("") +
      (tips.length ? '<div class="gg-h gg-hx">회장님 한마디<button class="gg-more" data-px="ggtips">🔄 다른 말씀</button></div><div class="gg-tips">' + ggTipsHTML(tips) + "</div>" : "") +
      '<p class="gg-note">회장님은 계산만 해요. 실제로 옮기는 건 내 통장에서 직접 해요. 답의 뼈대는 김경필 머니 트레이너가 알려 온 돈 관리 원칙이에요</p>' +
      (savA >= 1000 ? '<button class="px-primary" data-px="ggsave">🐷 저축 몫 ' + won(savA) + " 저금 기록하기</button>" : "") +
      (rows.some(function (r) { return r.k === "long"; }) && !(function () { try { var G = goalLoad(); return G && G.amount; } catch (e) { return false; } })() ? '<button class="px-ghost" data-px="goalset">🎯 목적 저축통장의 목표 세우기</button>' : "") + (P.want === "shop" ? '<button class="px-ghost" data-px="ggwish">🧊 사고 싶은 것은 위시 냉장고에 먼저</button>' : "") + '<button class="px-ghost" data-px="ggcopy">📋 처방전 보내기</button><button class="px-ghost" data-px="ggreplay">🎭 회장님 말씀 다시 듣기</button><button class="px-ghost" data-px="ggback">✏️ 다시 물어보기</button>' + closeBtn());
  }
  function ggPick(cls, v, b, key) { var P = ggRead(); P[key] = v; lsSet("pp-ggong", P); document.querySelectorAll(cls + " button").forEach(function (x) { x.classList.toggle("on", x === b); }); }
  // v563: 🎭 회장님 등장 연출. 커튼이 닫히고 "회장님 모시는 중", 1.9초 뒤 촤라락 열리며 한 문장씩 (최대 5문장), 다음을 누르면 전체 처방전
  var GG_SAY = ["복리는 일찍 시작한 사람의 편입니다", "꽁돈은 계획이 생기는 순간 진짜 돈이 되지요", "빚을 먼저, 바닥을 다음으로, 꿈은 그 위에", "다 쓰지도, 다 묶지도 마십시오", "쓰고 남은 돈은 모이지 않습니다. 먼저 떼어 두시지요", "작은 통장 열 개보다 큰 통장 하나입니다", "이름 없는 돈은 금세 사라집니다", "기분 좋은 날의 결정은 하루 미루시지요", "월급날에는 통장을 0원으로 맞추십시오", "버는 것보다 지키는 것이 어렵습니다", "급할 때 깨지 않아도 되는 것이 참된 저축이지요", "1억 전까지는 수익률보다 저축률입니다", "한 방보다 꾸준함이 이깁니다", "사고 싶으시면 사흘만 기다려 보시지요", "가진 것으로 대신할 수 있는지 먼저 살피십시오", "1년에 한 번 나가는 돈은 매달 모아 두시지요", "차는 월급 6개월치까지가 품격입니다", "식비는 월급의 30% 안에서 다스리시지요", "일주일에 한 번은 내역을 손수 살피십시오", "고정비는 한 번 줄이면 매달 보답합니다", "미래의 자신에게 먼저 송금하십시오", "통장에 이름을 붙이면 돈이 덜 샙니다", "적금은 깨는 순간 소비가 되지요", "목적 없는 저축은 목적 있는 소비에 집니다", "생활 수준은 올리기 쉽고 내리기 어렵습니다", "모이는 속도보다 새는 속도를 먼저 보시지요", "할부는 미래의 월급을 당겨 쓰는 일입니다", "신용카드 여러 장보다 체크카드 한 장이 품위 있지요", "기록하는 사람이 결국 모읍니다", "숫자를 마주하면 마음이 평온해집니다", "급한 돈은 빚이 아니라 비상금으로 해결하십시오", "비상금은 생활비 석 달 치부터입니다", "남의 소비를 따라가면 내 통장이 웁니다", "절약은 참는 것이 아니라 고르는 것이지요", "좋은 소비는 오래 기억에 남습니다", "순서만 지켜도 절반은 이룬 것입니다", "오늘 아낀 만 원이 내일의 여유가 됩니다", "빚을 갚는 것만큼 확실한 수익은 없지요", "목돈은 덩치가 커야 깨지지 않습니다", "월급은 울타리입니다. 그 안에서 모으시지요", "모은 돈은 곧 자신감이 됩니다", "꾸준히 버는 힘이 가장 큰 자산이지요", "비교는 남의 통장이 아니라 작년의 자신과 하십시오", "쓸 때는 시원하게, 모을 때는 단단하게", "꽁돈일수록 진지하게 대하십시오", "통장은 정직합니다. 넣은 만큼만 돌려주지요", "세 번 생각하면 한 번은 사지 않게 됩니다", "남는 돈을 모으지 마시고, 모으고 남는 돈을 쓰십시오", "작게 새는 구멍이 큰 배를 가라앉힙니다", "부는 큰돈보다 작은 습관에서 시작됩니다"];
  var GG_WAIT = ["식사를 마무리하시는 중", "남은 커피를 음미하시는 중", "통화를 정중히 마치시는 중", "넥타이를 고쳐 매시는 중", "금고를 잠그시는 중", "주판을 꺼내시는 중", "수염을 다듬으시는 중", "안경을 닦으시는 중", "회의를 마무리하시는 중", "커프스 단추를 채우시는 중", "구두를 닦으시는 중", "서류에 서명하시는 중", "만년필 뚜껑을 닫으시는 중", "회장실 문을 나서시는 중", "엘리베이터를 기다리시는 중", "비서와 일정을 확인하시는 중", "가계부를 덮으시는 중", "돋보기를 찾으시는 중", "홍차를 식히시는 중", "목을 가다듬으시는 중", "명함을 챙기시는 중", "의자에서 천천히 일어나시는 중", "중절모를 고쳐 쓰시는 중", "지팡이를 챙기시는 중", "계산기를 두드리시는 중", "장부를 넘기시는 중", "적금 통장을 살피시는 중", "클래식 음악을 끄시는 중", "오늘의 차를 고르시는 중", "디저트를 정중히 사양하시는 중", "잔돈을 헤아리시는 중", "동전 저금통을 흔들어 보시는 중", "주식 창을 닫으시는 중", "조간신문을 접으시는 중", "회중시계를 확인하시는 중", "넥타이핀을 꽂으시는 중", "거울 앞에서 매무새를 다듬으시는 중", "회의실 불을 끄시는 중", "결재 서류를 넘기시는 중", "영수증을 가지런히 정리하시는 중", "만년필에 잉크를 채우시는 중", "믹스커피 한 잔으로 검소함을 실천하시는 중", "정수기 물을 받으시는 중", "건강을 위해 계단으로 내려오시는 중", "대중교통으로 오시는 중", "현관에서 실내화로 갈아 신으시는 중", "수첩에 메모하시는 중", "가죽 다이어리를 펼치시는 중", "연필을 깎으시는 중", "도장에 인주를 묻히시는 중", "명패를 닦으시는 중", "창밖을 보며 사색하시는 중", "젊은 날의 가계부를 꺼내 보시는 중", "첫 적금 통장을 추억하시는 중", "손주 사진을 보시는 중", "난초에 물을 주시는 중", "서재의 불을 켜시는 중", "낮잠에서 깨어나시는 중", "가볍게 기지개를 켜시는 중", "체조로 몸을 푸시는 중", "헛기침을 하시는 중", "물 한 모금 드시는 중", "목소리를 가다듬으시는 중", "하실 말씀을 정리하시는 중", "메모를 다시 읽으시는 중", "숫자를 두 번 확인하시는 중", "계산을 다시 해 보시는 중", "그래프를 그리시는 중", "통장을 나누시는 중", "저금통 자물쇠를 여시는 중", "비상금 봉투를 확인하시는 중", "금괴를 닦으시는 중", "돼지 저금통을 쓰다듬으시는 중", "지갑을 정돈하시는 중", "포인트를 적립하시는 중", "쿠폰을 오려 두시는 중", "할인 문자를 지우시는 중", "장바구니를 비우시는 중", "택배 상자를 접으시는 중", "중고 거래에 답장하시는 중", "쓰지 않는 전기 코드를 뽑으시는 중", "불필요한 구독을 해지하시는 중", "이면지에 계산하시는 중", "엘리베이터 버튼을 누르시는 중", "복도를 걸어오시는 중", "문 앞에서 숨을 고르시는 중", "정중히 노크하시는 중", "무대 뒤에서 대기하시는 중", "조명 아래 설 준비를 하시는 중", "붉은 카펫을 밟고 오시는 중"];
  var GG_OPEN = {"matur": ["만기를 맞으셨군요, 진심으로 축하드립니다. 다만 만기일은 돈이 가장 쉽게 새는 날이기도 하지요. 이 돈은 상금이 아니라 다음 목돈의 씨앗으로 대해 주십시오.", "끝까지 지켜 내셨으니 참으로 훌륭하십니다. 이제부터가 진짜 시험이지요. 깨진 적금은 여행으로 끝나지만, 옮겨 심은 적금은 종잣돈이 됩니다.", "약속을 끝까지 지키셨군요. 만기된 돈은 하루만 머물러도 쓸 곳이 생기는 법입니다. 오늘 안에 자리를 정해 드리지요.", "만기 통장이로군요, 반갑습니다. 쓰면 몇 달이 사라지고, 굴리면 몇 년이 생깁니다. 다음 목돈 통장으로 고스란히 옮기시지요.", "한 번 끝까지 모아 보셨으니 다음은 한결 수월하실 겁니다. 다만 이번에는 덩치를 키우셔야 합니다. 작은 통장 여럿보다 큰 통장 하나가 든든하지요.", "축하드립니다. 많은 분이 이 순간 보상 소비를 하시지요. 우리는 그 반대로 가 보시지요. 이 돈이 다음 만기의 출발선입니다.", "고생하신 만큼 귀한 돈입니다. 그래서 더욱 함부로 쓸 수 없지요. 목적 하나를 정해 한 통장에 모아 두시지요.", "만기는 끝이 아니라 갈림길입니다. 쓰는 길은 제자리, 옮기는 길은 한 계단 위이지요. 계단 쪽으로 모시겠습니다.", "참으로 잘하셨습니다. 이제 이 돈에 새 이름을 붙여 주시지요. 이름 없는 돈은 금세 자취를 감춥니다.", "만기일에는 마음이 넉넉해지기 마련이지요. 그럴수록 순서를 먼저 세워야 합니다. 빚, 바닥, 곧 나갈 돈, 그리고 목돈 순입니다."], "parent": ["부모님께 감사 인사부터 올리시지요. 마음이 담긴 돈은 오래 남는 곳에 두는 것이 도리입니다. 먼저 떼어 두시고 남은 몫으로 즐거움을 누리십시오.", "좋은 부모님을 두셨군요. 이 돈은 금액보다 마음이 큰 돈입니다. 그 마음이 오래 가도록 자리부터 잡아 드리지요.", "용돈은 받는 순간이 가장 달콤한 법이지요. 그래서 가장 빨리 녹기도 합니다. 저축할 몫부터 떼어 두시지요.", "오늘 안에 연락 한 통 올리시지요. 그리고 이 돈은 훗날 부모님께 자랑할 수 있는 곳에 두십시오. 쌓인 숫자만큼 좋은 감사 인사도 없습니다.", "부모님의 돈은 그저 공돈이 아닙니다. 응원이 담긴 돈이지요. 그 응원을 종잣돈으로 바꾸시면 두 배로 갚으시는 셈입니다.", "참 고마운 돈입니다. 쓰고 남기려 하면 하나도 남지 않지요. 남길 것을 먼저 정하고, 그다음에 쓰시지요.", "부모님께서는 잘 쓰시기를 바라실 겁니다. 잘 쓴다는 것은 오래 남긴다는 뜻이기도 하지요. 일부는 꼭 묶어 두십시오.", "따뜻한 돈이 들어왔군요. 이런 돈일수록 흐지부지 사라지면 아쉽지요. 어디에 두었는지 기억나도록 정리해 드리겠습니다.", "감사 인사는 오늘 안에 올리시고, 돈은 천천히 쓰셔도 됩니다. 먼저 바닥부터 다져 두시지요. 남는 것은 마음껏 누리십시오.", "부모님의 용돈은 작은 장학금과 같습니다. 장학금은 본디 미래를 위해 쓰는 것이지요. 순서대로 나누어 드리겠습니다."], "bonus": ["노고에 대한 보답이군요, 수고 많으셨습니다. 원칙은 같습니다, 먼저 저축하고 나중에 쓰는 것이지요. 저축할 몫부터 떼어 두시지요.", "보너스, 축하드립니다. 여기서 생활 수준을 올리시면 다음 달부터 고정비가 되어 돌아옵니다. 기분은 내시되 지갑은 그대로 두시지요.", "땀 흘려 얻으신 돈이군요. 그 노력이 흩어지지 않도록 절반 이상은 남겨 두시지요. 일은 다시 해야 하지만 모은 돈은 쉬지 않고 일합니다.", "보너스는 월급이 아닙니다. 매달 들어올 돈처럼 쓰시면 곤란하지요. 한 번 들어온 돈은 한 번에 굵게 묻어 두십시오.", "회사가 노고를 인정했군요. 이제 스스로를 인정해 드릴 차례입니다. 미래의 자신에게 먼저 보내 드리지요.", "성과급은 통장에 오래 머무르지 않는 법입니다. 들어온 날 곧바로 옮기셔야 하지요. 순서를 정해 드리겠습니다.", "보너스 날은 장바구니가 무거워지는 날이지요. 오늘만큼은 저축 통장을 먼저 챙기십시오. 남은 것으로 넉넉히 웃으시면 됩니다.", "노고의 열매로군요. 열매는 다 드시지 말고 씨앗을 남겨 두셔야 합니다. 씨앗 몫부터 떼어 두시지요.", "축하드립니다. 보너스는 작은 월급을 하나 더 받으신 셈입니다. 그 월급은 통째로 미래의 몫으로 돌리시지요.", "애써 얻으신 돈이라 더욱 소중합니다. 쉽게 쓰면 쉽게 잊히는 법이지요. 오래 기억되도록 자리를 정해 드리겠습니다."], "refund": ["환급금은 본디 월급이었던 돈입니다. 공돈처럼 쓰시면 한 해 동안 아낀 것을 하루에 쓰시는 셈이지요. 없던 돈인 듯 저축으로 옮기시지요.", "제 주인에게 돌아온 돈이로군요. 한 해 내내 미리 내신 돈이니 한 해의 계획으로 쓰셔야 합니다. 하루의 기분으로 쓰기엔 아깝지요.", "환급, 축하드립니다. 이 돈은 원래 없는 셈 치고 지내 오셨지요. 그러니 계속 없는 셈 치시는 것이 가장 쉽습니다.", "연말정산을 잘 챙기셨군요. 이 돈은 보너스가 아니라 돌려받은 돈입니다. 돌려받은 돈은 제자리, 저축으로 돌려놓으시지요.", "세금이 손을 들어 준 날이군요. 그 기쁨이 오래 가도록 해 보시지요. 먼저 바닥부터 채우고 남는 것을 나누겠습니다.", "환급금은 작아 보여도 한 해의 성적표입니다. 잘 받은 성적표는 잘 보관해야지요. 저축 통장에 고이 꽂아 두시지요.", "기다리던 돈이라도 막상 들어오면 반갑지요. 반가운 돈일수록 순서를 지키셔야 합니다. 하나씩 나누어 드리겠습니다.", "환급은 미리 부어 둔 적금이 만기된 것과 같습니다. 만기된 돈은 다음 목돈으로 가는 것이 순리이지요. 쓰는 것은 그다음입니다.", "돌려받은 돈으로 소비를 늘리시면 내년에도 그대로입니다. 저축으로 돌리시면 내년엔 한 계단 위에 서 계시지요. 계단 쪽으로 모시겠습니다.", "꼼꼼히 챙기셨군요, 훌륭합니다. 이제 이 돈도 꼼꼼히 챙겨 보시지요. 빚, 바닥, 곧 나갈 돈 순입니다."], "sell": ["잠들어 있던 물건이 돈이 되었군요. 이 돈으로 다시 물건을 들이시면 제자리입니다. 그대로 저축으로 옮기시면 집도 통장도 가벼워지지요.", "정리도 하시고 돈도 버셨으니 일석이조입니다. 비운 자리를 다시 채우지만 않으시면 진정한 이득이지요. 이 돈은 통장으로 보내 드리겠습니다.", "중고로 판 돈은 지난날 치르신 물건값이지요. 그때의 실수를 오늘 되찾으신 셈입니다. 이번에는 고이 남겨 두시지요.", "물건이 나가고 돈이 들어왔군요. 이 돈이 다시 물건이 되면 달라지는 것이 없습니다. 숫자로 남겨 두시지요.", "잘 파셨습니다. 판 돈은 작아 보여도 모이면 커지지요. 작은 돈일수록 곧바로 옮기는 습관이 중요합니다.", "집은 넓어지고 통장은 두꺼워질 기회입니다. 둘 다 잡으시지요. 저축 쪽으로 안내해 드리겠습니다.", "팔아 보시니 산 값보다 싸지요. 그것이 소비의 진짜 가격입니다. 그 교훈까지 함께 저축해 두십시오.", "중고 판매는 훌륭한 부업이지요. 번 돈은 곧장 종잣돈 통장으로 보내십시오. 다음 판매도 같은 통장으로 모으시지요.", "쓰지 않던 물건이 일을 했군요. 이제 그 돈도 일하게 해 주시지요. 쉬는 돈보다 일하는 돈이 낫습니다.", "비우고 버셨으니 이제 지키기만 하시면 됩니다. 이 돈으로 새 물건을 들이면 다시 쌓이지요. 순서대로 나누어 드리겠습니다."], "luck": ["운으로 온 돈은 운처럼 사라지기 쉽습니다. 들뜬 날에는 결정을 미루시지요. 순서대로 자리를 잡아 두면 행운이 실력이 됩니다.", "축하드립니다, 운이 좋은 날이군요. 다만 운은 다시 오지 않을 수도 있지요. 그러니 이 돈은 오래 남는 곳에 두십시오.", "행운의 돈은 가볍게 들어와 가볍게 나갑니다. 무게를 달아 드리지요. 저축 통장에 넣으면 묵직해집니다.", "기분 좋은 날이시겠지요. 기분 좋은 날의 큰 결정은 위험합니다. 하룻밤 주무시고 쓰시고, 오늘은 나누기만 하시지요.", "당첨금은 공짜 같아서 공짜처럼 쓰게 되지요. 하지만 돈은 어디서 왔든 똑같이 일합니다. 일을 시켜 보시지요.", "운이 따라 주었으니 이제 실력으로 지키실 차례입니다. 지키는 실력은 곧 순서이지요. 하나씩 일러 드리겠습니다.", "행운은 한 번이지만 습관은 평생입니다. 이 돈으로 좋은 습관 하나를 시작해 보시지요. 먼저 떼어 두는 습관 말입니다.", "축하드립니다. 주변에 자랑하시기 전에 통장부터 옮기시지요. 소문은 돈보다 빠른 법입니다.", "뜻밖의 돈이로군요. 뜻밖의 돈은 뜻밖의 일에 대비하는 데 쓰면 제격이지요. 바닥부터 채워 두십시오.", "오늘은 운이 일을 했습니다. 내일부터는 이 돈이 일할 차례이지요. 일할 자리를 정해 드리겠습니다."], "etc": ["어디서 왔든 돈은 돈입니다. 빚, 바닥, 곧 나갈 돈, 목표 순으로 자리를 잡아 드리지요.", "여윳돈이 생기셨군요. 여윳돈은 여유롭게 사라지는 법이지요. 이름표를 붙여 붙잡아 두시지요.", "좋습니다, 차분히 정리해 보시지요. 돈은 자리가 정해지면 새지 않습니다. 하나씩 자리를 정해 드리겠습니다.", "생각지 못한 돈은 생각 없이 쓰기 쉽습니다. 그러니 생각을 먼저 하시지요. 순서는 제가 짜 드리겠습니다.", "작든 크든 지금 정하시는 것이 중요합니다. 미루시면 쓸 곳이 먼저 찾아오지요. 오늘 나누어 두시지요.", "돈이 들어왔을 때 할 일은 하나입니다. 먼저 떼고 나중에 쓰는 것이지요. 뗄 곳부터 일러 드리겠습니다.", "꽁돈은 계획이 생기는 순간 진짜 돈이 됩니다. 계획 없는 돈은 그저 숫자일 뿐이지요. 계획을 세워 드리겠습니다.", "이 돈을 어디에 둘지 물으신 것부터 훌륭합니다. 대개는 묻기 전에 써 버리시지요. 순서대로 가 보시지요.", "통장에 그냥 두시면 생활비와 섞여 사라집니다. 섞이기 전에 떼어 내시지요. 어디로 보낼지 정해 드리겠습니다.", "돈은 이름을 붙여 주어야 오래 삽니다. 이 돈에도 이름을 하나씩 붙여 보시지요. 빚부터 차례로 가겠습니다."]};
  var GG_ROWT = ["{o}, {t}. {a}을 권해 드립니다.", "{o}, {t}. {a}이면 충분합니다.", "{o}, {t}. {a}을 떼어 두시지요.", "{o}, {t}. 여기에 {a}을 두시지요.", "{o}, {t}. 금액은 {a}입니다.", "{o}, {t}. {a}이 적당하겠습니다.", "{o}, {t}. {a}만큼 넣어 두시지요.", "{o}, {t}. 이 자리에 {a}입니다.", "{o}, {t}. {a}을 맡겨 두시지요.", "{o}, {t}. 딱 {a}이면 됩니다."], GG_ORD = [["첫째로", "둘째로"], ["우선", "다음으로"], ["첫 번째로", "두 번째로"], ["무엇보다", "그다음으로"]], GG_JOY = ["그리고 {a}은 마음 편히 누리십시오.", "남은 {a}은 스스로를 위한 몫입니다.", "{a}은 눈치 보지 마시고 즐기시지요.", "마지막 {a}은 기분 좋게 쓰셔도 좋습니다.", "{a}은 수고하신 자신께 드리지요.", "그리고 {a}으로는 맛있는 식사를 한 끼 하시지요.", "{a}은 미소를 위해 남겨 둔 몫입니다.", "남는 {a}은 죄책감 없이 쓰십시오.", "{a}은 오늘의 자신을 위한 것입니다.", "그리고 {a}은 아끼지 마시고 쓰십시오. 그래야 오래 갑니다."];
  function ggAny(a, key) { var n = a.length, last = +(ls("pp-gglast", {}) || {})[key], i = Math.floor(Math.random() * n); if (n > 1 && i === last) i = (i + 1 + Math.floor(Math.random() * (n - 1))) % n; var L = ls("pp-gglast", {}) || {}; L[key] = i; lsSet("pp-gglast", L); return a[i]; }
  function ggTxt(h) { var d = document.createElement("textarea"); d.innerHTML = h; return d.value; }
  function ggLines(Q, rows, OP) {
    var op = (OP || Q[4]).replace(/([.!?])\s+/g, "$1\u0001").split("\u0001"), L = op.slice(0, 2), N = ggAny(GG_ORD, "ord"), k = 0, rk = Math.floor(Math.random() * GG_ROWT.length);
    rows.filter(function (r) { return r.k !== "joy"; }).slice(0, 2).forEach(function (r) { var tp = GG_ROWT[(rk + k * 3) % GG_ROWT.length]; L.push(tp.replace("{o}", N[k++]).replace("{t}", ggTxt(r.t)).replace("{a}", wonS(r.a) + "원")); });
    var jy = rows.filter(function (r) { return r.k === "joy"; })[0]; if (L.length < 4 && jy) L.push(ggAny(GG_JOY, "joy").replace("{a}", wonS(jy.a) + "원"));
    if (L.length < 5) L.push("“" + ggAny(GG_SAY, "say") + "”");
    return L.slice(0, 5);
  }
  var GG_TM = [];
  function ggClear() { GG_TM.forEach(function (t) { clearTimeout(t); clearInterval(t); }); GG_TM = []; }
  function ggBuzz(n) { try { if (navigator.vibrate) navigator.vibrate(n); } catch (e) {} }
  function ggShow(lines, quick) {
    ggClear(); var old = document.getElementById("ggStage"); if (old) old.remove();
    var red = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
    var w = GG_WAIT.slice().sort(function () { return Math.random() - .5; }).slice(0, 3);
    var o = document.createElement("div"); o.id = "ggStage"; o.setAttribute("role", "dialog"); o.setAttribute("aria-modal", "true"); o.setAttribute("aria-label", "마스터마인드 회장의 답");
    o.innerHTML = '<div class="gs-room"><div class="gs-spot"></div><div class="gs-who"><span>🐐</span><b>마스터마인드 회장</b></div><div class="gs-lines" aria-live="polite"></div><div class="gs-dots" aria-hidden="true">' + lines.map(function () { return "<i></i>"; }).join("") + '</div><div class="gs-hint">화면을 누르면 바로 모두 보여요</div><button class="gs-next" type="button">다음 ›</button></div>' +
      '<div class="gs-cur l"></div><div class="gs-cur r"></div><div class="gs-val"></div>' +
      '<div class="gs-wait"><b>회장님 모시는 중</b><small>(' + w[0] + ')</small><em class="gs-tap">누르시면 바로 모셔요</em></div>';
    document.body.appendChild(o); document.body.classList.add("gg-stage");
    var sm = o.querySelector(".gs-wait small"), box = o.querySelector(".gs-lines"), nx = o.querySelector(".gs-next"), done = false, li = 0;
    requestAnimationFrame(function () { requestAnimationFrame(function () { o.classList.add("shut"); }); });
    GG_TM.push(setTimeout(function () { sm.textContent = "(" + w[1] + ")"; }, 650), setTimeout(function () { sm.textContent = "(" + w[2] + ")"; }, 1300));
    var finish = function () { if (done) return; done = true; ggClear(); o.classList.remove("talk"); o.classList.add("done"); [].forEach.call(o.querySelectorAll(".gs-dots i"), function (x) { x.className = "on"; }); box.innerHTML = lines.map(function (t) { return '<p class="in">' + esc(t) + "</p>"; }).join(""); nx.classList.add("on"); try { nx.focus({ preventScroll: true }); } catch (e) {} };
    var say = function () {
      if (done) return; if (li >= lines.length) { done = true; o.classList.remove("talk"); o.classList.add("done"); nx.classList.add("on"); try { nx.focus({ preventScroll: true }); } catch (e) {} return; } o.classList.add("talk");
      var dt = o.querySelectorAll(".gs-dots i")[li]; if (dt) dt.className = "on";
      var t = lines[li++], p = document.createElement("p"); box.appendChild(p); void p.offsetWidth; p.classList.add("in");
      if (red) { p.textContent = t; GG_TM.push(setTimeout(say, 500)); return; }
      var c = 0, iv = setInterval(function () { c += 1; p.textContent = t.slice(0, c); box.scrollTop = box.scrollHeight; if (c >= t.length) { clearInterval(iv); GG_TM.push(setTimeout(say, 520)); } }, 34); GG_TM.push(iv);
    };
    var opened = false, openNow = function () { if (opened) return; opened = true; o.classList.add("open"); ggBuzz(18); GG_TM.push(setTimeout(say, red ? 100 : 750)); };
    GG_TM.push(setTimeout(openNow, quick || red ? 700 : 1900));
    var key = function (e) { if (e.key === "Escape") { finish(); nx.click(); } }, vis = function () { if (document.hidden && o.classList.contains("open")) finish(); };
    document.addEventListener("keydown", key); document.addEventListener("visibilitychange", vis);
    nx.addEventListener("click", function () { document.removeEventListener("keydown", key); document.removeEventListener("visibilitychange", vis); });
    o.addEventListener("click", function (e) {
      if (e.target.closest(".gs-next")) { ggClear(); o.classList.add("bye"); document.body.classList.remove("gg-stage"); setTimeout(function () { o.remove(); }, 320); return; }
      if (o.classList.contains("open")) finish(); else if (o.classList.contains("shut") && !opened) { GG_TM.forEach(function (t) { clearTimeout(t); clearInterval(t); }); GG_TM = []; openNow(); }
    });
  }
  try { var gscss = document.createElement("style"); gscss.textContent =
    "#ggStage{position:fixed;inset:0;z-index:9400;overflow:hidden;transition:opacity .3s}#ggStage.bye{opacity:0}" +
    ".gs-tap{display:block;margin-top:14px;font-style:normal;font-size:12.5px;color:rgba(255,228,180,.82);opacity:0;animation:gsTap .4s .9s forwards}@keyframes gsTap{to{opacity:1}}" +
    ".gs-dots{display:flex;gap:7px;justify-content:center;margin-top:14px;opacity:0;transition:opacity .3s}#ggStage.open .gs-dots{opacity:1}.gs-dots i{width:7px;height:7px;border-radius:50%;background:rgba(246,234,208,.22);transition:background .3s,transform .3s}.gs-dots i.on{background:#e8c25a;transform:scale(1.15)}" +
    ".gg-pc{display:block;font-size:11.5px;font-weight:600;color:var(--text3);text-align:right;margin-top:1px}" +
    ".gs-room{position:absolute;inset:0;background:radial-gradient(70% 55% at 50% 22%,#3a2a12 0%,#17110a 60%,#0b0806 100%);display:flex;flex-direction:column;align-items:center;padding:calc(env(safe-area-inset-top,0px) + 56px) 30px calc(env(safe-area-inset-bottom,0px) + 28px);color:#f6ead0;opacity:0;transition:opacity .01s .56s}#ggStage.shut .gs-room{opacity:1}" +
    ".gs-spot{position:absolute;left:50%;top:-10%;width:150%;height:75%;transform:translateX(-50%);background:radial-gradient(closest-side,rgba(255,226,150,.22),rgba(255,226,150,0));pointer-events:none}" +
    ".gs-who{position:relative;display:flex;flex-direction:column;align-items:center;gap:10px;opacity:0;transform:translateY(14px) scale(.92);transition:opacity .5s .35s,transform .6s .35s cubic-bezier(.3,1.5,.5,1)}#ggStage.open .gs-who{opacity:1;transform:none}" +
    ".gs-who span{font-size:58px;width:104px;height:104px;border-radius:50%;display:flex;align-items:center;justify-content:center;background:radial-gradient(circle at 35% 30%,#fff3c4,#e8b93c 60%,#b8860b);box-shadow:0 0 0 4px rgba(255,214,120,.25),0 14px 40px rgba(232,185,60,.35)}.gs-who b{font-size:15px;letter-spacing:1px;color:#f3c867}" +
    ".gs-lines{position:relative;width:100%;max-width:460px;margin-top:22px;flex:1;overflow:auto;display:flex;flex-direction:column;gap:10px}" +
    ".gs-lines p{margin:0;background:rgba(255,245,220,.09);border:1px solid rgba(255,220,150,.16);border-radius:4px 18px 18px 18px;padding:11px 15px;font-size:16px;line-height:1.55;opacity:0;transform:translateY(8px);transition:opacity .3s,transform .35s;min-height:1.55em;word-break:keep-all}.gs-lines p.in{opacity:1;transform:none}" +
    ".gs-next{position:relative;width:100%;max-width:460px;min-height:54px;border:0;border-radius:16px;background:#f3c867;color:#2a1c05;font:inherit;font-size:17px;font-weight:800;margin-top:14px;opacity:0;transform:translateY(10px);pointer-events:none;transition:opacity .3s,transform .35s}.gs-next.on{opacity:1;transform:none;pointer-events:auto}" +
    ".gs-cur{position:absolute;top:0;bottom:0;width:51%;z-index:2;background:linear-gradient(180deg,rgba(0,0,0,.25),rgba(0,0,0,0) 18%,rgba(0,0,0,0) 80%,rgba(0,0,0,.45)),repeating-linear-gradient(90deg,#5e0a16 0,#a3182b 9px,#c42a3d 14px,#8d1324 22px,#5e0a16 30px);box-shadow:0 0 30px rgba(0,0,0,.6);transition:transform .55s cubic-bezier(.55,0,.25,1)}" +
    ".gs-cur.l{left:0;transform:translateX(-101%)}.gs-cur.r{right:0;transform:translateX(101%)}#ggStage.shut .gs-cur{transform:none}#ggStage.open .gs-cur{transition:transform .75s cubic-bezier(.7,0,.2,1)}#ggStage.open .gs-cur.l{transform:translateX(-93%)}#ggStage.open .gs-cur.r{transform:translateX(93%)}" +
    ".gs-val{position:absolute;left:0;right:0;top:0;height:calc(env(safe-area-inset-top,0px) + 34px);z-index:3;background:repeating-linear-gradient(90deg,#7a0f1d 0,#b3192c 14px,#7a0f1d 28px);border-bottom:4px solid #d4a017;box-shadow:0 6px 14px rgba(0,0,0,.45)}.gs-val::after{content:\"\";position:absolute;left:0;right:0;bottom:-11px;height:8px;background:radial-gradient(circle at 7px 0,#d4a017 3px,transparent 3.5px) 0 0/14px 8px repeat-x}" +
    ".gs-wait{position:absolute;left:0;right:0;top:44%;z-index:4;text-align:center;color:#f8e2a8;opacity:0;transition:opacity .3s .25s;text-shadow:0 2px 8px rgba(0,0,0,.6)}#ggStage.shut .gs-wait{opacity:1}#ggStage.open .gs-wait{opacity:0;transition-delay:0s}.gs-wait b{display:block;font-size:22px;letter-spacing:2px}.gs-wait small{display:block;margin-top:8px;font-size:14.5px;opacity:.85}" +
    ".gs-hint{position:relative;margin-top:10px;font-size:12.5px;color:rgba(246,234,208,.5);transition:opacity .3s;opacity:0}#ggStage.open:not(.done) .gs-hint{opacity:1}#ggStage.done .gs-hint{display:none}" +
    "#ggStage.talk .gs-who span{animation:gsTalk .42s ease-in-out infinite alternate}@keyframes gsTalk{from{transform:translateY(0) rotate(-2deg)}to{transform:translateY(-4px) rotate(2deg)}}" +
    "body.town-open #ggFab,body.town-open .gf-tip{display:none!important}" +
    "body:has(#ggFab) #app{padding-bottom:calc(176px + env(safe-area-inset-bottom))!important}body:has(#app input:focus,#app textarea:focus,#app select:focus) #ggFab,body:has(#app input:focus) .gf-tip{opacity:0;pointer-events:none;transform:scale(.85)}" +
    ".gg-hx{display:flex;align-items:center;justify-content:space-between}.gg-more{border:0;background:none;color:var(--accent,#3182f6);font:inherit;font-size:13px;font-weight:700;min-height:36px;padding:0 2px}.gg-tips{transition:opacity .16s}.gg-tips.swap{opacity:0}.gg-jn{margin:8px 2px 0;font-size:12.5px;color:var(--text3);line-height:1.45}" +
    "body:has(.onb) #ggFab{display:none}body.gg-stage #ggFab{opacity:0;pointer-events:none}body:has(#toast.on) #ggFab,body:has(#toast.on) .gf-tip{opacity:0;pointer-events:none;transform:scale(.85)}" +
    ".gg-fx{display:block;margin:10px auto 0;border:0;background:none;color:var(--text3);font:inherit;font-size:13px;font-weight:600;min-height:40px;padding:0 12px}.gg-hclr{border:0;background:none;color:var(--text3);font:inherit;font-size:12px;font-weight:600;padding:0 0 0 6px;text-decoration:underline}" +
    "@media (prefers-reduced-motion:reduce){.gs-cur,.gs-who,.gs-lines p{transition-duration:.01s!important}}";
    document.head.appendChild(gscss); } catch (e) {}
  RXK.ggong = function () { ggForm(); };
  RXK.ggset = function (v) { var a = document.getElementById("ggA"); if (a) a.value = num(+v); ggLive(); ggChipsPaint(); };
  // v567: 금액을 한글로 읽어 주고, 마음 편히 쓸 몫도 금액으로 보여요
  function ggLive() { var a = document.getElementById("ggA"), r = document.getElementById("ggAr"); if (!a) return; var X = parseInt(a.value.replace(/[^0-9]/g, ""), 10) || 0; if (r) r.textContent = X >= 10000 ? wonS(X) + "원" : ""; document.querySelectorAll(".gg-jv").forEach(function (s) { var v = Math.round(X * +s.getAttribute("data-p") / 100 / 1000) * 1000; s.textContent = X >= 10000 && v >= 1000 ? " " + wonS(v) + "원" : ""; }); }
  // v567: 지난 상담 (최근 5번), 누르면 같은 조건으로 회장님을 다시 모셔요
  function ggHist() { var h = ls("pp-gghist", []); return Array.isArray(h) ? h : []; }
  function ggHistHTML() { var h = ggHist(); if (!h.length) return ""; return '<div class="px-fl">지난 상담 <button class="gg-hclr" data-px="gghclr">지우기</button></div><div class="gg-chips gg-hist">' + h.map(function (x, i) { var q = GG_Q.filter(function (y) { return y[0] === x.src; })[0] || GG_Q[6]; return '<button data-px="gghist" data-v="' + i + '">' + q[1] + " " + (function (d) { var n = Math.round((new Date(TODAY) - new Date(d)) / 864e5); return n === 0 ? "오늘" : n === 1 ? "어제" : n > 1 && n < 7 ? n + "일 전" : esc(String(d || "").slice(5).replace("-", ".")); })(x.d) + " " + wonS(x.a) + "원" + (function (w) { return w && w[0] !== "none" ? " " + w[1] : ""; })(GG_W.filter(function (y) { return y[0] === x.want; })[0]) + "</button>"; }).join("") + "</div>"; }
  // v575: 회장님 버블을 길게 누르면 지난 상담 결과로 바로
  setTimeout(function () { var f = document.getElementById("ggFab"); if (!f || f._lp) return; f._lp = 1; var tm = 0, fired = false;
    f.addEventListener("pointerdown", function () { fired = false; clearTimeout(tm); tm = setTimeout(function () { if (!ggHist().length) return; fired = true; ggBuzz(20); RXK.gghist(0); }, 550); });
    ["pointerup", "pointerleave", "pointercancel"].forEach(function (k) { f.addEventListener(k, function () { clearTimeout(tm); }); });
    f.addEventListener("click", function (e) { if (fired) { fired = false; e.stopPropagation(); e.preventDefault(); } }, true);
    f.addEventListener("contextmenu", function (e) { e.preventDefault(); }); }, 900);
  RXK.gghist = function (v) { var x = ggHist()[+v]; if (!x) return; var P = ggLoad(); P.a = x.a; P.src = x.src; P.want = x.want || "none"; P.debt = x.debt || 0; P.joy = x.joy != null ? x.joy : P.joy; lsSet("pp-ggong", P); ggResult(); if (GG_LAST && GG_LAST.lines && LS.get("pp-ggfx") !== "off") ggShow(GG_LAST.lines); };
  RXK.gapq = function () { go("home"); setTimeout(function () { try { PXQ.day = 0; keepQuick(); } catch (e) {} var A = document.getElementById("pxAmt"); if (A) { A.scrollIntoView({ block: "center", behavior: "smooth" }); A.focus({ preventScroll: true }); } }, 150); };
  RXK.ggfx = function (v, b) { var off = LS.get("pp-ggfx") !== "off"; LS.set("pp-ggfx", off ? "off" : "on"); if (b) b.textContent = "🎭 커튼 연출 " + (off ? "꺼짐" : "켜짐"); toast(off ? "🎭 이제 회장님 답이 바로 나와요" : "🎭 다시 커튼을 열고 회장님을 모셔요"); };
  RXK.gghclr = function () { lsSet("pp-gghist", []); var h = document.querySelector(".gg-hist"); if (h) { var l = h.previousElementSibling; h.remove(); if (l) l.remove(); } toast("🗂️ 지난 상담을 지웠어요"); };
  // v569: 처방전을 글로 복사 (메모나 가족에게 보내기)
  RXK.ggcopy = function () {
    var sh = document.getElementById("sheet"); if (!sh) return; var q = sh.querySelector(".gg-q"), rw = sh.querySelectorAll(".gg-row"), tp = sh.querySelectorAll(".gg-tip");
    var kp = keyParts(TODAY), t = "🐐 꽁돈 처방전, " + kp.m + "월 " + kp.d + "일\n" + (q ? q.textContent + "\n\n" : "") + [].map.call(rw, function (r, i) { return (i + 1) + ". " + r.querySelector(".gg-t b").textContent + " " + r.querySelector(".gg-t em").firstChild.textContent; }).join("\n") + (tp.length ? "\n\n회장님 한마디\n" + [].map.call(tp, function (x) { return "• " + x.querySelector("b").textContent + ": " + x.querySelector("small").textContent; }).join("\n") : "") + "\n\nPinch Pennies";
    var ok = function () { toast("📋 처방전을 복사했어요"); };
    try { if (navigator.share && /iPhone|Android/i.test(navigator.userAgent)) { navigator.share({ text: t }).catch(function () {}); return; } } catch (e) {}
    try { navigator.clipboard.writeText(t).then(ok, function () { toast("복사하지 못했어요"); }); } catch (e) { toast("복사하지 못했어요"); }
  };
  RXK.ggreplay = function () { if (GG_LAST && GG_LAST.lines) ggShow(GG_LAST.lines, true); };
  RXK.ggsrc = function (v, b) { ggPick(".gg-src", v, b, "src"); ggChipsPaint(); };
  RXK.ggwant = function (v, b) { ggPick(".gg-want", v, b, "want"); };
  RXK.ggjoy = function (v, b) { ggPick(".gg-joy", +v, b, "joy"); };
  RXK.ggrun = function () { var P = ggRead(); if (!(P.a >= 1000)) { toast(P.a > 0 ? "천 원부터 셈해 드릴 수 있어요" : "얼마 생겼는지 적어 주세요"); var a = document.getElementById("ggA"); if (a) a.focus(); return; }
    var H = ggHist().filter(function (x) { return !(x.a === P.a && x.src === P.src); }); H.unshift({ d: TODAY, a: P.a, src: P.src, want: P.want, debt: P.debt, joy: P.joy }); lsSet("pp-gghist", H.slice(0, 5)); ggResult(); if (GG_LAST && GG_LAST.lines && LS.get("pp-ggfx") !== "off") ggShow(GG_LAST.lines); };
  RXK.ggback = function () { ggForm(); };
  RXK.ggsave = function () {
    if (!GG_LAST || !(GG_LAST.sav >= 1000)) return;
    var amt = GG_LAST.sav, r = ledgerAdd({ src: "ggong", amt: amt, desc: "꽁돈 저금 (" + GG_LAST.src + ")", key: "ggong-" + Date.now().toString(36) });
    if (!r) return; GG_LAST.sav = 0; var rid = r.id; ggBuzz(15); var P = ggLoad(); P.a = 0; P.debt = 0; lsSet("pp-ggong", P); closeSheet(); renderApp();
    setTimeout(function () { if (typeof wishBurst === "function") wishBurst(["🐐", "💧", "✨"]); toastAction("🐐 " + won(amt) + " 저금 기록 완료", "되돌리기", function () { if (rid) { ledgerRemove(rid); renderApp(); toast("저금 기록을 되돌렸어요"); } }, 5000); }, 300);
  };
  try { LEDGER_SRC.ggong = "🐐 꽁돈 저금"; } catch (e) {}
  // v560: 홈 카드 대신 왼쪽 아래 떠 있는 회장님 버블 (모든 탭에서 그대로)
  (function () { try { if (document.getElementById("ggFab")) return; var b = document.createElement("button"); b.id = "ggFab"; b.setAttribute("data-px", "ggong"); b.setAttribute("aria-label", "꽁돈 상담소 열기, 길게 누르면 지난 상담"); b.title = "꽁돈 상담소 (길게 누르면 지난 상담)"; b.innerHTML = '<span class="gf-b"></span><span class="gf-g"><svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-linecap="round"><path d="M6.4 6.4C6.6 4.3 8.6 3.4 10.2 4.6" stroke-width="1.7"/><path d="M8 10.6l2.2 2.4" stroke-width="3.6"/><path d="M10.6 16.4v3.6M13 16.8v3.2M16.4 16.8v3.2M18.6 16.4v3.6" stroke-width="2.1"/><path d="M20.2 11.6c.6-.5 1-1.2 1.1-2" stroke-width="1.6"/></g><ellipse cx="14.6" cy="13.6" rx="6.4" ry="4.4"/><path fill-rule="evenodd" d="M6.6 5.6a3.5 3.5 0 1 1 0 7a3.5 3.5 0 1 1 0-7zM5.4 8.5a.75 .75 0 1 0 1.5 0a.75 .75 0 1 0-1.5 0z"/><ellipse cx="3.9" cy="10.4" rx="2.2" ry="1.75"/><ellipse cx="9.6" cy="8.3" rx="2" ry=".95" transform="rotate(28 9.6 8.3)"/><path d="M3.6 11.6c.1 1.6.6 2.6 1.2 3c.5-.7.8-1.8.7-3z"/></svg><b>꽁돈</b></span>'; document.body.appendChild(b); } catch (e) {} })();
  RXS.push(function () { return '<button class="rowbtn" data-px="ggong">🐐 꽁돈 상담소</button>'; });
  // v567: 처음 한 번만 회장님 버블 옆에 말풍선 인사
  setTimeout(function () { try { if (LS.get("pp-ggtip") || BOOT.demo || document.querySelector(".onb")) return; var f = document.getElementById("ggFab"); if (!f || f.classList.contains("dodge") || document.body.classList.contains("sheet-open") || document.body.classList.contains("town-open")) return; LS.set("pp-ggtip", "1"); var t = document.createElement("div"); t.className = "gf-tip"; t.textContent = "꽁돈이 생기면 저를 불러 주시지요"; document.body.appendChild(t); var bye = function () { t.classList.add("out"); setTimeout(function () { t.remove(); }, 300); }; t.addEventListener("click", bye); f.addEventListener("click", bye, { once: true }); setTimeout(bye, 6500); } catch (e) {} }, 2500);
  try { var ggcss = document.createElement("style"); ggcss.textContent =
    ".gg-card{display:flex;align-items:center;gap:12px;width:100%;text-align:left;border:0;font:inherit;color:var(--text);cursor:pointer;padding:14px 18px}.gg-card>span{font-size:30px;flex:none}.gg-card div{flex:1;min-width:0}.gg-card b{display:block;font-size:15.5px}.gg-card small{display:block;font-size:12.5px;color:var(--text2);margin-top:2px;line-height:1.4}.gg-card>i{font-style:normal;font-size:22px;color:var(--text3)}" +
    ".gg-hero{display:flex;align-items:center;gap:12px;margin:4px 0 10px}.gg-hero>span,.gg-a>span{font-size:34px;line-height:1;width:52px;height:52px;border-radius:16px;display:flex;align-items:center;justify-content:center;background:linear-gradient(135deg,#f7e3a1,#d4a017);flex:none}.gg-hero b{display:block;font-size:20px;letter-spacing:-.3px}.gg-hero small{display:block;font-size:13px;color:var(--text2);margin-top:2px;line-height:1.4}" +
    ".gg-amt{display:flex;align-items:center;gap:6px;background:var(--fill);border-radius:14px;padding:2px 14px}.gg-amt input{flex:1;min-width:0;border:0;background:none;font:inherit;font-size:24px;font-weight:800;color:var(--text);padding:8px 0;text-align:right;font-variant-numeric:tabular-nums}.gg-amt.sm input{font-size:17px;font-weight:700}.gg-amt input:focus{outline:none}.gg-amt span{font-size:15px;color:var(--text2)}" +
    ".gg-chips{display:flex;flex-wrap:wrap;gap:6px;margin:6px 0 4px}.gg-chips button{border:0;border-radius:999px;padding:8px 12px;background:var(--fill);color:var(--text);font:inherit;font-size:13.5px;font-weight:600;white-space:nowrap}.gg-chips button.on{background:var(--accent);color:#fff}" +
    ".gg-note{font-size:12.5px;color:var(--text2);line-height:1.5;margin:8px 2px 6px}" +
    ".gg-q{margin:6px 0 12px auto;max-width:86%;background:var(--accent);color:#fff;border-radius:18px 18px 4px 18px;padding:11px 14px;font-size:14.5px;line-height:1.5;width:fit-content}" +
    ".gg-a{display:flex;gap:10px;align-items:flex-start}.gg-a>span{width:42px;height:42px;font-size:26px;border-radius:14px}.gg-a>div{flex:1;min-width:0;background:var(--fill);border-radius:4px 18px 18px 18px;padding:10px 14px}.gg-a b{font-size:12.5px;color:#b8860b}.gg-a p{margin:3px 0 0;font-size:14.5px;line-height:1.55}" +
    ".gg-h{font-size:13px;font-weight:800;color:var(--text2);margin:18px 2px 2px}" +
    ".gg-row{display:flex;gap:10px;align-items:flex-start;padding:12px 0;border-bottom:1px solid var(--line)}.gg-row>i{font-style:normal;font-size:11px;font-weight:800;color:#fff;background:#d4a017;border-radius:50%;width:20px;height:20px;display:flex;align-items:center;justify-content:center;flex:none;margin-top:3px}.gg-ic{font-size:22px;flex:none;line-height:1.1}.gg-row>div{flex:1;min-width:0}.gg-t{display:flex;justify-content:space-between;gap:8px;align-items:baseline}.gg-t b{font-size:15px}.gg-t em{font-style:normal;font-weight:800;font-size:15.5px;white-space:nowrap;font-variant-numeric:tabular-nums}.gg-bar{height:6px;border-radius:3px;background:var(--fill);margin:6px 0 5px;overflow:hidden}.gg-bar s{display:block;height:100%;background:linear-gradient(90deg,#f2c94c,#d4a017);border-radius:3px}.gg-row small,.gg-tip small{display:block;font-size:12.5px;color:var(--text2);line-height:1.5}" +
    "#ggFab{position:fixed;left:max(20px,calc(50% - 258px));bottom:calc(var(--nav-b,12px) + 78px);z-index:40;width:66px;height:66px;border:0;padding:0;border-radius:50%;color:var(--accent);background-color:var(--lg-bg);-webkit-backdrop-filter:blur(var(--lg-blur)) saturate(var(--lg-sat));backdrop-filter:blur(var(--lg-blur)) saturate(var(--lg-sat));box-shadow:var(--lg-shadow),inset 0 0 0 .5px var(--lg-stroke),inset 0 1px 0 var(--lg-rim);-webkit-tap-highlight-color:transparent;cursor:pointer;transition:opacity .2s,transform .2s}#ggFab:active{transform:scale(.94)}" +
    "#ggFab .gf-b{position:absolute;inset:6px;border-radius:50%;background:var(--lg-tint);box-shadow:inset 0 1px 0 rgba(255,255,255,.7),inset 0 0 0 .5px color-mix(in srgb,var(--accent) 22%,transparent),0 2px 8px -2px color-mix(in srgb,var(--accent) 30%,transparent)}@media (prefers-color-scheme: dark){#ggFab .gf-b{box-shadow:inset 0 1px 0 rgba(255,255,255,.16),inset 0 0 0 .5px color-mix(in srgb,var(--accent) 40%,transparent)}}" +
    "#ggFab .gf-g{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:1px;padding-top:1px}#ggFab .gf-g svg{width:27px;height:27px}#ggFab .gf-g b{font-size:10.5px;font-weight:700;letter-spacing:-.1px;line-height:1.1}" +
    "body.sheet-open #ggFab,body.ms-on #ggFab,body.has-msn #ggFab,body.cd-open #ggFab,body.town-open #ggFab,body.guide-on #ggFab{opacity:0;pointer-events:none;transform:scale(.8)}" +
    ".gg-read{text-align:right;font-size:13px;font-weight:700;color:var(--accent);min-height:18px;margin:4px 6px 0}.gg-jv{font-size:11.5px;font-weight:600;opacity:.75}" +
    ".gf-tip{position:fixed;left:calc(max(20px,calc(50% - 258px)) + 76px);bottom:calc(var(--nav-b,12px) + 92px);z-index:41;max-width:calc(100vw - 120px);background:var(--card);color:var(--text);font-size:13.5px;font-weight:600;padding:10px 14px;border-radius:16px 16px 16px 4px;box-shadow:0 8px 24px rgba(0,0,0,.16);animation:gfIn .4s cubic-bezier(.3,1.5,.5,1) both;transition:opacity .3s}.gf-tip.out{opacity:0}@keyframes gfIn{from{opacity:0;transform:translateX(-8px) scale(.9)}to{opacity:1;transform:none}}body.sheet-open .gf-tip{display:none}" +
    ".gg-tip{display:flex;gap:10px;align-items:flex-start;background:var(--fill);border-radius:14px;padding:11px 13px;margin-top:8px}.gg-tip>span{font-size:20px;flex:none;line-height:1.2}.gg-tip b{display:block;font-size:14px;margin-bottom:2px}";
    document.head.appendChild(ggcss); } catch (e) {}
  rxLoop("v558", "악마 102명, 저마다 이름과 말버릇", [["😈", "악마가 17명에서 102명이 됐어요. 성격 17가지마다 6명씩, 이름과 말버릇 네 마디가 저마다 달라요", "challenge"], ["🏙️", "티끌 타운 판에 나오는 악마도, 화면을 서성이는 악마도 102명 중에서 나와요", "challenge"], ["🐐", "레어 회장님도 여섯 분이 됐어요. 복리마법 회장, 비상금 회장 등", "challenge"], ["📖", "도감에 악마 명부가 생겼어요. 만난 악마는 이름과 말버릇이 적혀요", "challenge"]]);
  rxLoop("v559", "🐐 꽁돈 상담소 오픈", [["🐐", "적금 만기, 부모님 용돈, 보너스처럼 꽁돈이 생기면 마스터마인드 회장에게 물어봐요", "home"], ["📋", "빚, 워터탱크, 연간 이벤트 몫, 목표, 목적 통장 순서로 얼마씩 둘지 나눠 줘요", "home"], ["⚖️", "여행, 차, 투자 고민엔 결제 3심, 차 허세 지수 같은 원칙으로 답해요", "home"]]);
  rxLoop("v560", "회장님 버블과 명언 고정", [["🐐", "꽁돈 상담소가 왼쪽 아래 떠 있는 회장님 버블로 옮겼어요. 어느 탭에서든 바로 눌러요", "home"], ["📌", "기록의 힘 명언 오른쪽 위 핀을 누르면 그 명언이 계속 남아요. 다시 누르면 풀려요", "home"]]);
  rxLoop("v561", "회장님 버블 새 옷", [["🐐", "꽁돈 버블이 홈 버튼과 같은 유리 캡슐, 같은 파란색으로 바뀌었어요. 회장님은 염소 아이콘으로", "home"]]);
  rxLoop("v562", "동글동글 회장님", [["🐐", "꽁돈 버블의 염소가 둥근 몸통, 짧은 뿔, 처진 귀의 귀여운 만화풍으로 바뀌었어요", "home"]]);
  rxLoop("v563", "회장님 등장", [["🎭", "회장님께 물어보면 커튼이 닫히고 회장님을 모셔 와요. 1.9초 뒤 커튼이 열리며 한 문장씩 답해요", "home"], ["👆", "말하는 중에 화면을 누르면 바로 다 보여요. 다음을 누르면 전체 처방전이 나와요", "home"]]);
  rxLoop("v564", "회장님 말버릇 10배", [["🐐", "같은 질문에도 회장님이 매번 조금씩 다르게 말해요. 첫마디 70가지, 한마디 명언 50가지", "home"], ["🎭", "회장님 모시는 중 멘트도 90가지로 늘었어요", "home"]]);
  rxLoop("v565", "회장님의 품격", [["🎩", "회장님이 고상한 존댓말로 말해요. 첫마디, 나눔, 명언, 한마디까지 전부 새로 썼어요", "home"], ["🎭", "모시는 중 멘트도 품위 있게. (커프스 단추를 채우시는 중), (홍차를 식히시는 중)", "home"]]);
  rxLoop("v566", "황동 압정", [["📌", "기록의 힘 명판의 고정 핀이 금빛 황동 압정으로 바뀌었어요. 고정하면 반짝이며 꽂혀요", "home"]]);
  rxLoop("v567", "회장님 상담 10가지 다듬기", [["🔢", "적은 금액을 123만원처럼 바로 읽어 주고, 마음 편히 쓸 몫도 금액으로 보여요", "home"], ["🗂️", "지난 상담 5번이 남아서 누르면 같은 조건으로 회장님을 다시 모셔요", "home"], ["🎭", "처방전에서 회장님 말씀을 다시 들을 수 있어요", "home"], ["🐐", "말하는 동안 회장님이 들썩이고, 긴 답은 저절로 따라 내려가요", "home"], ["📳", "커튼이 열릴 때, 저금할 때, 명언을 고정할 때 살짝 진동해요", "home"]]);
  rxLoop("v568", "회장님 한마디 50가지", [["🎩", "처방전의 회장님 한마디가 50가지로 늘었어요. 내 상황에 맞는 말을 먼저, 나머지는 매번 다르게 골라요", "home"]]);
  rxLoop("v569", "10가지 더 다듬기", [["🐐", "토스트 알림이 뜨면 회장님 버블이 잠깐 비켜 줘요", "home"], ["📋", "꽁돈 처방전을 글로 보내거나 복사할 수 있어요", "home"], ["🎭", "꽁돈 상담소 아래에서 커튼 연출을 끄면 답이 바로 나와요", "home"], ["🔢", "꽁돈 나눔은 이제 천 원 단위로 깔끔하게, 자투리는 나를 위한 몫에", "home"], ["📺", "구독 카드의 1년 금액을 따로 한 줄로", "analysis"], ["🏅", "배지, 팁, 미니 챌린지 숫자를 100개 중 32개처럼 읽기 쉽게", "challenge"]]);
  rxLoop("v570", "배지 진도 표기", [["🏅", "다음 배지 진도를 13, 목표 14처럼 읽기 쉽게", "challenge"]]);
  rxLoop("v571", "10가지 더 다듬기", [["💳", "갚을 빚이 남으면 회장님이 빚부터, 남은 빚은 다음 월급에서 먼저 갚도록 안내해요", "home"], ["📊", "꽁돈 나눔마다 전체의 몇 %인지 보여요", "home"], ["🎭", "회장님 무대에 몇 번째 말씀인지 점으로 보여요", "home"], ["↩️", "꽁돈 저금 기록을 바로 되돌릴 수 있어요", "home"], ["⌨️", "금액을 적고 키보드에서 바로 회장님께 물어볼 수 있어요", "home"], ["📝", "기록이 며칠 없을 때 빠진 기록 지금 적기 버튼", "home"], ["📅", "기간별 지출의 날짜를 12월 21일~27일처럼", "analysis"]]);
  rxLoop("v572", "10가지 더 다듬기", [["🐐", "화면 맨 아래 단추를 회장님 버블이 가리지 않게", "home"], ["⌨️", "글자를 입력하는 동안 회장님 버블이 비켜 줘요", "home"], ["🔄", "회장님 한마디를 다른 말씀으로 바꿔 들을 수 있어요", "home"], ["🧊", "사고 싶은 것이 있으면 위시 냉장고로 바로", "home"], ["◀️", "내역과 분석 맨 아래에서 지난달로 바로", "history"]]);
  rxLoop("v573", "누르기 쉽고 읽기 쉽게", [["🐐", "회장님 버블이 입력칸을 가리면 옆으로 살짝 비켜요", "home"], ["👆", "작던 단추들을 누르기 쉬운 크기로", "home"], ["✏️", "빗금 표기를 쉼표와 말로 풀어 쓰기", "analysis"]]);
  rxLoop("v574", "날짜와 비교를 말로", [["💱", "환율 화면이 1달러는 몇 원? 처럼 묻고, 예시 금액을 바로 계산해요", "set"], ["📅", "12/25 같은 날짜를 문장 속에서는 12월 25일로", "home"], ["📒", "결산의 -2.3만원을 2.3만원 덜처럼", "analysis"], ["🎯", "챌린지 목표 달성 문구 줄 맞춤", "challenge"]]);
  rxLoop("v575", "앱다운 확인창과 비켜 주는 버블", [["🗑️", "지우기 전 확인이 앱 안의 깔끔한 창으로", "home"], ["🐐", "아래로 내리는 동안 회장님 버블이 비켜 줘요", "home"], ["👆", "회장님 버블을 길게 누르면 지난 상담 결과로 바로", "home"], ["🕒", "최근 내역 날짜를 오늘, 어제, 3일 전처럼", "home"]]);
  rxLoop("v576", "티끌 타운과 진도 표기", [["🏙️", "티끌 타운 게임 중에는 회장님 버블이 숨어요", "challenge"], ["📜", "티끌 타운 규칙 문장을 빗금 없이", "challenge"], ["🔢", "업적, 뉴스 도감, 예산, 체크리스트 숫자를 35개 중 3개처럼", "challenge"]]);
  rxLoop("v577", "회장님 무대와 손맛 다듬기", [["🎭", "커튼이 닫혀 있을 때 누르면 회장님을 바로 모셔요", "home"], ["💵", "꽁돈 금액 칩이 돈 종류에 맞게 (용돈은 5만원부터, 만기는 100만원부터)", "home"], ["🎯", "처방전에서 목적 저축통장 목표를 바로 세우기", "home"], ["📋", "명언 판을 길게 누르면 문장 복사", "home"], ["↩️", "새로운 발견 숨기기도 되돌리기", "analysis"]]);
  rxLoop("v578", "🧪 베타 5명 피드백 반영", [["🪶", "예산을 하루 몫보다 조금 넘었으면 큰 판 대신 한 줄로", "home"], ["🏠", "고정비가 예산의 70%를 넘으면 예산부터 보자고 알려요", "analysis"], ["💐", "선물, 집들이도 집중도와 비중에서 빼요", "analysis"], ["🐐", "회장님 한마디는 돈 종류, 금액, 나이에 맞는 말만", "home"], ["🧊", "위시 숙성 기간은 3일에서 3개월로", "wish"], ["🔕", "오늘 몫을 넘었다는 말은 하루 한 번만", "home"]]);
  rxLoop("v579", "🧪 베타 5명 2차 피드백 반영", [["📆", "다음 달 예산 추천에 이번 달 고정비를 꼭 넣어요", "analysis"], ["♟️", "넘은 달엔 둘 수 있는 수 한 곳만, 숫자도 분석과 같게", "home"], ["🛟", "저축 목표가 비상금이면 워터탱크와 따로 센다고 알려요", "home"], ["🔍", "이거 아꼈으면에서 선물, 경조사, 출퇴근 비용은 빼요", "analysis"], ["🌙", "밤 무지출 카드에서 결제 앱 닫기 문구를 뺐어요", "home"]]);
  // ═══ v580: 🎂 꽁돈 상담소 두 번째 칸, 나이대별 저축 목표 (30대, 40대, 50대)
  /* 회장님의 지식: 김경필 머니 트레이너 가이드의 원칙(선저축 후지출, 1억 전에는 저축률, 저축률 38% 바닥선, 해마다 월 10만원 올리기,
     5년 안에 1억은 월 약 150만원, 생활 수준 동결, 통장 4개, 노후 한 달 최소 생활비 거꾸로 계산, 원금 지키기, 남과 비교 금지)을
     나이대에 맞춰 내 실수령과 내 장부 숫자로 계산해요. 가이드에 나이대별 숫자는 없어서, 숫자는 모두 내 기록에서 나와요 */
  function agAge() { try { var by = SET.profile && +SET.profile.by; return by ? +TODAY.slice(0, 4) - by : 0; } catch (e) { return 0; } }
  function agLiving() {
    var t = xT(), vs = [], i; for (i = 1; i <= 3; i++) { var ym = xPrevYM(t.y, t.m, i), s = xMS(ym[0], ym[1]); if (s && s.count >= 10) vs.push(Math.max(0, s.variable)); }
    var cur = xMS(t.y, t.m), fx = Math.max(0, cur && cur.fixedSpend || 0);
    /* 기록을 자주 빼먹으면 생활비가 작게 잡혀요. 예산보다 작으면 예산을 한 달 생활비로 봐요 */
    var avg = vs.length ? vs.reduce(function (a, b) { return a + b; }, 0) / vs.length + fx : 0;
    return Math.round(Math.max(avg, SET.budget > 0 ? SET.budget : 0) / 10000) * 10000;
  }
  function agR(v) { return wonS(Math.round(v / 10000) * 10000) + "원"; }
  function agYears(m0) { if (!(m0 > 0)) return ""; var sum = 0, mo = 0, s = m0; while (sum < 1e8 && mo < 600) { sum += s; mo++; if (mo % 12 === 0) s += 100000; } return mo >= 600 ? "" : (Math.floor(mo / 12) ? Math.floor(mo / 12) + "년 " : "") + (mo % 12 ? (mo % 12) + "개월" : ""); }
  var AG_OPEN = {
    20: ["20대는 저축 근력을 기르는 시기입니다. 금액보다 순서가 먼저이지요.", "월급이 적다고 미루지 마십시오. 지금 38%를 못 모으면 월급이 두 배가 되어도 못 모읍니다."],
    30: ["30대는 첫 1억을 만드는 시기입니다. 1억 전까지는 수익률보다 저축률이 자산을 키우지요.", "쓰고 남은 돈을 모으지 마시고, 먼저 떼어 두고 남은 돈으로 사시지요. 그것이 저축 근력입니다."],
    40: ["40대는 모은 돈을 지키고, 노후를 거꾸로 계산해 보는 시기입니다.", "소득이 가장 높을 때 생활 수준을 묶어 두시면, 오른 만큼이 고스란히 저축이 됩니다."],
    50: ["50대는 남은 일하는 해 동안 노후 한 달 최소 생활비를 확보하는 시기입니다.", "이제는 크게 버는 것보다 잃지 않는 것이 먼저이지요."]
  };
  function agRows(dec, I, X) {
    var S38 = I > 0 ? Math.round(I * 0.38 / 10000) * 10000 : 0, free = I > 0 && X > 0 ? Math.min(Math.max(0, I - X), Math.round(I * 0.667 / 10000) * 10000) : 0, R = [];
    if (dec === 20) {
      R.push(["🛟", "비상금부터", X ? "약 " + agR(X * 3) : "생활비 3개월치", (X ? "한 달 생활비 " + agR(X) + "의 3개월치입니다. " : "") + "카드를 연결하지 않은 통장에 두시면 급할 때 적금을 깨지 않아도 되지요"]);
      R.push(["🧱", "월 저축 바닥선", S38 ? agR(S38) : "월급의 38%", S38 ? "월급날 가장 먼저 떼어 두시지요. 금액이 작아도 순서를 지키는 것이 근력입니다" : "실수령을 알려 주시면 금액으로 말씀드리지요"]);
      if (S38) R.push(["🪜", "첫 1천만원", Math.ceil(1e7 / S38) + "개월", "바닥선 그대로면 첫 1천만원까지 걸리는 시간입니다. 1억으로 가는 첫 계단이지요"]);
      if (S38) R.push(["📈", "해마다 월 10만원씩 올리기", agYears(S38) || "-", "월급이 오를 때마다 저축을 먼저 올리면, 원금만으로 1억까지 이만큼 걸립니다"]);
      R.push(["🔒", "월급이 오를 때", "생활비는 그대로", "오른 만큼은 저축으로 보내시지요. 소득이 오르면 지출도 슬그머니 따라 오르기 마련입니다"]);
    } else if (dec === 30) {
      R.push(["🧱", "월 저축 바닥선", S38 ? agR(S38) : "월급의 38%", S38 ? "월급의 38%를 월급날 가장 먼저 떼어 두시지요. 이 선을 못 지키면 월급이 두 배가 되어도 못 지킵니다" : "실수령을 알려 주시면 금액으로 말씀드리지요"]);
      if (S38) R.push(["📈", "해마다 월 10만원씩 올리기", agYears(S38) || "-", "첫해 " + agR(S38) + "에서 해마다 10만원씩 올리면 원금만으로 1억까지 걸리는 시간입니다"]);
      R.push(["⚡", "5년 안에 1억", "월 약 150만원", "예금, 적금 이자를 합쳐 이 정도가 필요합니다." + (S38 && S38 < 1500000 ? " 바닥선과의 차이 " + agR(1500000 - S38) + "은 새는 돈 줄이기와 보너스, 환급 전부 저축으로 메우시지요" : "")]);
      R.push(["🏦", "통장 4개", "급여 → 저축 → 생활비 → 비상금", "월급날 급여 통장을 0원으로 비우십시오. 저축 통장이 첫 번째 순서입니다"]);
    } else if (dec === 40) {
      R.push(["🧮", "노후 한 달 최소 생활비", X ? agR(X) : "먼저 적어 보기", X ? "지금 한 달 생활에 드는 돈입니다. 노후 최소 생활비를 정할 출발점으로 삼으시지요" : "장부가 쌓이면 지금 한 달 생활비로 계산해 드리지요"]);
      if (free) R.push(["🔒", "생활 수준 묶기", "월 " + agR(free), "생활비를 지금 " + agR(X) + "에 묶으면 저축할 수 있는 돈입니다. 저축률 " + Math.round(free / I * 100) + "%이지요." + (free >= Math.round(I * 0.667 / 10000) * 10000 ? " 높게 잡아도 월급의 3분의 2까지만 셈했습니다." : "") + " 높게 모으면서도 품위 있게 사는 길입니다"]);
      else if (S38) R.push(["🧱", "월 저축 바닥선", agR(S38), "월급의 38%는 지키시지요"]);
      R.push(["💰", "1억의 힘", "연 5%면 한 달 약 42만원", "1천만원의 5%는 한 해 50만원이지만, 1억의 5%는 500만원입니다. 아직 첫 1억 전이라면 그것부터 마무리하시지요"]);
      R.push(["📉", "투자는 내 현금흐름에 맞게", "남과 비교 금지", "남이 번 소식에 비중을 흔들지 마십시오. 꾸준한 월급과 저축으로 쌓은 여윳돈이 가장 든든한 방패입니다"]);
    } else {
      var need = X ? Math.round(X * 12 / 0.05 / 1e6) * 1e6 : 0;
      R.push(["🧮", "노후 한 달 최소 생활비", X ? agR(X) : "먼저 적어 보기", X ? "지금 한 달 생활에 드는 돈입니다. 이 금액부터 거꾸로 계산하시지요" : "장부가 쌓이면 지금 한 달 생활비로 계산해 드리지요"]);
      if (need) R.push(["🏛️", "이자로만 버티려면", "원금 약 " + agR(need), "연 5%로 가정하면 이자만으로 한 달 " + agR(X) + "을 받는 원금입니다. 지금 모으는 속도와 복리로 닿을 수 있는지 지금 확인하시지요"]);
      if (free) R.push(["🔒", "남은 해 동안 저축", "월 " + agR(free), "생활비를 지금에 묶고 남는 돈입니다. 일하는 해가 한 해 늘면 한 해 " + agR(free * 12) + "씩 더 쌓입니다"]);
      R.push(["🛡️", "원금 지키기", "빚 투자, 유행 자산 피하기", "검증 안 된 단일 종목, 빌린 돈으로 하는 투자, 유행 따라 오른 자산은 멀리하십시오. 할부와 리볼빙도 새로 만들지 마시고요"]);
      R.push(["🛟", "비상금은 따로", "카드 연결 없는 통장", "병원비, 경조사는 비상금 통장이 받아 냅니다. 만기 적금은 깨지 말고 바로 예금으로 다시 묶으시지요"]);
    }
    return R;
  }
  function agYear(dec, I, X) { var S38 = I > 0 ? Math.round(I * 0.38 / 10000) * 10000 : 0, free = I > 0 && X > 0 ? Math.min(Math.max(0, I - X), Math.round(I * 0.667 / 10000) * 10000) : 0, m = dec <= 30 ? S38 : Math.max(S38, Math.round(free / 10000) * 10000); return m; }
  function agHTML(dec) {
    var I = pdInc(), X = agLiving(), m = agYear(dec, I, X), O = AG_OPEN[dec], rows = agRows(dec, I, X), age = agAge();
    return '<div class="gg-chips gg-agec">' + [20, 30, 40, 50].map(function (d) { return '<button data-px="ggagev" data-v="' + d + '" class="' + (d === dec ? "on" : "") + '">' + (d === 20 ? "🌱" : d === 30 ? "🌿" : d === 40 ? "🌳" : "🍂") + " " + d + "대" + ((d === 20 ? age > 0 && age < 30 : age >= d && age < d + 10) ? " (나)" : "") + "</button>"; }).join("") + "</div>" +
      '<div class="gg-a"><span>🐐</span><div><b>마스터마인드 회장</b><p>' + O.map(esc).join("<br>") + "</p></div></div>" +
      (m ? '<div class="gg-agy"><small>' + (+TODAY.slice(0, 4) + (+TODAY.slice(5, 7) >= 12 ? 1 : 0)) + "년 저축 목표</small><b>" + agR(m * 12) + "</b><span>12로 나누면 월 " + agR(m) + ", 월급날 자동이체로 먼저 떼어 두시지요</span></div>" :
        '<div class="gg-agy"><small>저축 목표</small><b>실수령을 알려 주세요</b><span>설정의 내 정보에 실수령을 적으면 금액으로 말씀드려요</span></div>') +
      '<div class="gg-h">' + dec + "대의 저축 목표, 이렇게 세워 보시지요</div>" +
      rows.map(function (r, i) { return '<div class="gg-row"><i>' + (i + 1) + '</i><span class="gg-ic">' + r[0] + '</span><div><div class="gg-t"><b>' + r[1] + "</b><em>" + esc(r[2]) + "</em></div><small>" + r[3] + "</small></div></div>"; }).join("") +
      '<p class="gg-note">숫자는 내 실수령' + (I ? " " + agR(I) : "") + "과 한 달 생활비" + (X ? " " + agR(X) : "") + "(장부 평균과 예산 중 큰 쪽)으로 계산했어요. 원칙은 김경필 머니 트레이너가 알려 온 돈 관리 원칙(먼저 저축, 1억 전엔 저축률, 저축률 38%, 해마다 10만원 올리기, 생활 수준 묶기, 노후 생활비 거꾸로 계산)이고, 나이대에 맞춰 고른 건 회장님이에요</p>";
  }
  function agSeg(on) { return '<div class="px-seg gg-seg"><button data-px="ggseg" data-v="gg" class="' + (on === "gg" ? "on" : "") + '">💰 꽁돈 나누기</button><button data-px="ggseg" data-v="age" class="' + (on === "age" ? "on" : "") + '">🎂 나이대별 저축 목표</button></div>'; }
  var _ggForm580 = ggForm;
  ggForm = function () { _ggForm580(); var sh = document.getElementById("sheet"), hero = sh && sh.querySelector(".gg-hero"); if (hero) hero.insertAdjacentHTML("afterend", agSeg("gg")); };
  function agOpen(dec) {
    var a = agAge(); dec = dec || +LS.get("pp-ggage") || (a > 0 && a < 30 ? 20 : a >= 30 && a < 60 ? Math.floor(a / 10) * 10 : 30);
    sheet('<div class="gg-hero"><span>🐐</span><div><b>꽁돈 상담소</b><small>나이대마다 저축 목표가 달라요. 회장님이 내 숫자로 답해 줘요</small></div></div>' + agSeg("age") + '<div id="ggAgeBox">' + agHTML(dec) + "</div>" + '<button class="px-ghost" data-px="ggagecp">📋 목표 보내기</button>' + closeBtn());
  }
  RXK.ggseg = function (v) { if (v === "age") agOpen(); else ggForm(); };
  RXK.ggagev = function (v) { LS.set("pp-ggage", String(+v)); var b = document.getElementById("ggAgeBox"); if (b) b.innerHTML = agHTML(+v); };
  RXK.ggagecp = function () { var b = document.getElementById("ggAgeBox"); if (!b) return; var t = "🐐 꽁돈 상담소, 나이대별 저축 목표\n" + b.innerText.replace(/\n{2,}/g, "\n").trim(); try { if (navigator.share) navigator.share({ text: t }).catch(function () {}); else navigator.clipboard.writeText(t).then(function () { toast("📋 복사했어요"); }); } catch (e) {} };
  try { var c580 = document.createElement("style"); c580.textContent = ".gg-seg{margin:6px 0 14px}.gg-seg button{min-height:44px;font-weight:700}.gg-agy{margin:12px 0 4px;padding:14px 16px;border-radius:16px;background:var(--fill)}.gg-agy small{display:block;font-size:13px;color:var(--text2);font-weight:700}.gg-agy b{display:block;font-size:26px;margin:2px 0;letter-spacing:-.5px}.gg-agy span{display:block;font-size:13px;color:var(--text2);line-height:1.5}.gg-agec{margin-top:2px}"; document.head.appendChild(c580); } catch (e) {}
  rxLoop("v580", "🎂 꽁돈 상담소에 나이대별 저축 목표", [["🌱", "30대: 첫 1억까지 저축 바닥선과 걸리는 시간", "home"], ["🌳", "40대: 생활 수준 묶기와 노후 생활비 거꾸로 계산", "home"], ["🍂", "50대: 노후 한 달 생활비를 버틸 원금과 원금 지키기", "home"]]);
  rxLoop("v581", "🧪 베타 5명 3차 피드백 반영", [["🌱", "나이대별 저축 목표에 20대 칸: 비상금, 첫 1천만원부터", "home"], ["📅", "처음 쓴 달이 짧으면 알뜰한 달과 평균에서 빼요", "home"], ["🔎", "한두 번 산 물건은 1년 환산을 안 해요. 못 찾으면 카테고리를 알려 줘요", "history"], ["🧭", "내년 생활비 제안은 고정비를 뺀 생활비 몫과 나란히", "home"]]);
  rxLoop("v582", "📩 결제 알림은 바로 기록", [["📩", "결제 알림을 붙여 넣으면 5초 기다림과 질문 없이 바로 기록해요", "home"], ["🏷️", "배달앱은 배달, 이마트24, CU는 편의점, 축의는 경조사로 알아서 골라요", "home"], ["✂️", "가게 이름 끝의 승인, 일시불은 빼고 읽어요", "home"], ["📦", "카테고리를 못 읽어도 기타로 적을 수 있어요", "home"]]);
  rxLoop("v583", "입력과 날짜 다듬기", [["🍽️", "먹거리 빈칸에 1에서 5 번호", "home"], ["💱", "환율 저장하면 바로 값을 알려 줘요", "home"], ["🛟", "워터탱크 남은 기간을 1년 2개월처럼", "home"], ["📅", "최근 내역의 지난 날짜를 12월 13일처럼", "home"], ["⌨️", "마트 예산과 빚 칸에서 키보드 완료로 바로 시작", "home"]]);
  rxLoop("v584", "비교 문장과 작은 화면 다듬기", [["📊", "더 쓰고 덜 쓴 비교를 +, − 대신 말로", "analysis"], ["🏅", "다음 배지 진행을 지금 13, 목표 14처럼", "challenge"], ["🛟", "워터탱크 목표를 150만원 중 0% 채움으로", "home"], ["🧾", "내역 요약의 건수를 오른쪽 위로", "history"]]);
  rxLoop("v585", "좁은 화면과 금액 버튼 다듬기", [["🧳", "여행 모드에 2박 3일 표시와 예산 버튼", "home"], ["🎯", "저축 목표 금액 버튼 (100만원부터 1000만원)", "home"], ["📅", "고정비 나가는 날이 작은 화면에서도 보여요", "home"], ["✏️", "내역 고치기 날짜가 잘리지 않아요", "history"]]);
  rxLoop("v586", "💸 워터탱크 꺼내 쓰기", [["💸", "워터탱크에서 꺼내 쓰기 (이유와 금액, 되돌리기)", "home"], ["💧", "꺼낸 뒤엔 다시 채울 물이 얼마인지 보여요", "home"], ["🛟", "내역에서 비상금으로 쓴 지출을 표시하면 생활비 통계에서 빠져요", "history"], ["🔗", "표시하면 탱크에서도 뺄지 물어보고, 끄면 다시 넣어요", "history"]]);
  rxLoop("v587", "키보드가 입력칸을 가리지 않게", [["⌨️", "키보드가 올라오면 시트도 키보드 위로 올라와요", "home"], ["👀", "누른 입력칸이 키보드에 가려지지 않게 맞춰요", "home"]]);
  rxLoop("v588", "미니 챌린지 성공 보너스", [["🧩", "7일 미니 챌린지를 하루도 안 놓치면 티끌 타운 첫 5판, 내 시작 돈 +5만 원", "challenge"], ["😱", "악마들이 그걸 알아채고 비명을 질러요 (10가지)", "challenge"]]);
  RXK.fwdue = function (lbl) {
    var days = [1, 5, 7, 10, 12, 13, 14, 15, 17, 18, 20, 21, 22, 23, 25, 26, 27];
    sheet('<div class="title" style="font-size:20px">💳 ' + esc(lbl) + ' 결제일</div><p class="px-sub">카드값이 빠져나가는 날을 고르면 앞으로 나갈 돈에 날짜가 잡혀요. 카드 앱이나 명세서에서 볼 수 있어요</p><div class="px-xbtns">' +
      days.map(function (d) { return '<button data-px="fwdueset" data-v="' + esc(lbl) + "|" + d + '">' + d + "일</button>"; }).join("") + "</div>" + rxBtn("flow", null, "돌아가기", "px-ghost"));
  };
  RXK.fwdueset = function (v) {
    var p = String(v).split("|"), lbl = p[0], d = +p[1], L = pmLoad(), n = 0;
    L.forEach(function (c) { if (c.label === lbl) { c.dueDay = d; n++; } }); if (!n) { toast("카드를 못 찾았어요. 설정 > 결제 수단에서 정해 주세요"); return; }
    pmSave(L); renderApp(); RXK.flow(); toast("💳 " + lbl + " 결제일 매달 " + d + "일로 정했어요");
  };
  rxLoop("v589", "🧪 베타 5명 5차 피드백", [["📒", "결산 저축률은 수입을 안 적었으면 내 정보의 실수령으로 계산해요", "mrev"], ["🍚", "결산과 주간 회고는 밥, 장보기, 교통, 선물을 줄이라고 하지 않아요. 자주 산 것만 골라요", "analysis"], ["🪶", "한도를 조금 넘었으면 한 줄로만 알려요", "mrev"], ["🎁", "선물, 경조사, 병원은 지난달과 비교하지 않아요", "mrev"], ["💳", "앞으로 나갈 돈에서 결제일 모르는 카드는 그 자리에서 결제일을 골라요", "flow"]]);
  RXK.efmatch = function (v) {
    var E = efLoad(), old = { man: E.man, from: E.from }, gs = Math.min(+v || 0, 9999999999); if (!(gs > 0)) return;
    E.man = gs; E.from = Date.now(); delete E.fullAt; lsSet("pp-efund", E); renderApp();
    toastAction("🛟 워터탱크를 " + won(gs) + "으로 맞췄어요. 앞으로 채운 물은 여기에 더해져요", "되돌리기", function () { var E2 = efLoad(); if (old.man == null) delete E2.man; else E2.man = old.man; if (old.from == null) delete E2.from; else E2.from = old.from; lsSet("pp-efund", E2); renderApp(); }, 6000);
  };
  window.ppDuePick = function (lbl) { closeSheet(); setTimeout(function () { RXK.fwdue(lbl); }, 250); };
  rxLoop("v590", "🧪 베타 5명 6차 피드백", [["✏️", "기록을 고칠 때 밥, 장보기, 교통, 병원, 선물엔 줄이자는 말을 안 해요", "history"], ["💳", "기록 고치기에서 결제일 없는 카드는 바로 결제일을 골라요", "history"], ["💸", "워터탱크보다 많이 꺼내려 하면 있는 만큼 꺼낼지 물어요", "home"], ["🔗", "비상금 저축 목표와 워터탱크를 한 번에 맞춰요", "home"], ["🎒", "무지출 팁이 회사원만이 아니라 학생에게도 맞게", "challenge"]]);
  rxLoop("v591", "🔧 개선 루프 1: 15가지", [["🌱", "처음 쓰는 날: 최근 내역, 요약, 배지 진열장, 워터탱크 목표를 처음 사용자에 맞게", "home"], ["📅", "월초 이틀은 지난달과 비교하지 않아요", "home"], ["📆", "월초 일주일은 이번 달 예산을 추천해요", "analysis"], ["🏷️", "가격 변화는 5만원 넘는 물건을 빼요", "analysis"], ["❄️", "위시 냉장고 닫힘은 10분에 한 번만", "wish"]]);
  window.ppSvGoal = svGoal;
  rxLoop("v592", "🔧 개선 루프 2: 15가지", [["👼", "한 달 예산보다 큰 한 번은 통계에서 빼는 길을 알려 줘요", "home"], ["🔕", "토스트가 줄줄이 뜨지 않게", "home"], ["✂️", "분석 문장 속 긴 이름은 줄여서", "analysis"], ["📅", "말일엔 월말 예측을 쉬어요", "analysis"], ["🧮", "예산 제안은 중간에 시작한 첫 달을 빼고, 실수령 기준은 저축률 목표를 따라요", "set"], ["🏦", "통장 쪼개기의 생활비 통장은 고정비를 뺀 생활비 몫", "set"]]);
  rxLoop("v593", "🔧 개선 루프 3", [["🧊", "위시 넣을 때 목적은 선택, 이유는 하나면 충분", "wish"], ["⏳", "24시간 참는 중에도 바로 냉장고로 옮길 수 있어요", "wish"], ["✈️", "여행 중엔 오늘 남은 돈을 보여 주고, 지난주의 나와 대결에서 빼요", "home"], ["🤔", "왜 썼어요는 카테고리에 맞게, 병원, 경조사, 교통엔 묻지 않아요", "home"]]);
  rxLoop("v594", "🔧 개선 루프 4", [["💾", "마지막 백업 며칠 전이 화면마다 다르던 것을 맞췄어요", "set"], ["💥", "가장 큰 날에 같은 이름이 여러 번이면 묶어서", "analysis"], ["🎯", "무지출 목표가 빡빡할 때 몇 일 더 하면 되는지로", "challenge"]]);
  rxLoop("v595", "🔧 개선 루프 5", [["🎯", "무지출 남은 날에서 오늘을 두 번 세던 것을 고쳤어요", "challenge"], ["📌", "고정비 1년 합계에 자동이체(월세 등)도 넣어요", "analysis"], ["🍩", "카테고리가 6개면 기타로 묶지 않고 이름 그대로", "analysis"]]);
  rxLoop("v596", "🔧 개선 루프 6", [["🤔", "살까 말까: 아주 큰 금액은 일한 날, 버틸 기간을 년, 개월로", "wish"], ["🔎", "자세히 찾기 날짜를 읽기 쉽게", "history"]]);
  rxLoop("v597", "🔧 개선 루프 7", [["♟️", "큰 한 번 때문에 넘었을 땐 고정비 대신 통계에서 빼는 길을", "home"], ["🧊", "위시 입력 칸 안내를 바뀐 규칙에 맞게", "wish"]]);
  rxLoop("v598", "🔧 개선 루프 8", [["📈", "한 번 크게 쓴 돈은 월말 예상과 주말, 평일 패턴에서 따로 둬요", "analysis"], ["🌱", "무지출이 아직 없는 달엔 내역 위 0일 표시를 빼요", "history"]]);
  rxLoop("v599", "🔧 개선 루프 9", [["👋", "첫 화면 안내를 쓴 뒤 기록 기준으로, 시작 전엔 꽁돈 염소가 쉬어요", "home"]]);
  rxLoop("v600", "빠른 기록 결제 수단 바로잡기", [["💳", "설정에서 추가한 결제 수단이 빠른 기록에 바로 보여요", "home"], ["🙈", "숨긴 결제 수단은 빠른 기록에서 빠져요", "home"]]);
  // ═══ ROUNDS END

  // ───────── 연결 ─────────
  window.ppxHome = function (h, SEG, s) {
    var head = h.slice(0, SEG[0][1]), parts = {};
    SEG.forEach(function (sg, i) { parts[sg[0]] = h.slice(sg[1], i + 1 < SEG.length ? SEG[i + 1][1] : h.length); });
    var isCur = s.isCurrent; if (isCur) { LAST_S = s; window.PP_LAST_S = s; }
    parts.quote = quoteHTML(); setTimeout(qtWrap, 0); parts.week = isCur ? weekHTML(s) : ""; parts.dup = isCur ? dupHTML() : ""; parts.recur = isCur ? recurHTML() : ""; parts.work = workHTML(s); if (isCur) setTimeout(streakNag, 0); parts.ntfybox = ntboxHTML(); parts.remind = isCur ? remindHTML() : ""; if (ntOn()) ntSoon(); parts.quick = isCur ? quickHTML() : ""; parts.plan = isCur ? planHTML(s) : ""; parts.fxr = isCur ? fxrHTML(s) : ""; parts.payday = isCur ? paydayHTML(s) : ""; parts.efund = isCur ? efundHTML() : ""; if (parts.efund) parts.ledger = ""; parts.ystax = isCur ? ystaxHTML() : "";
    if (planLoad().some(function (x) { return x.k < TODAY; })) setTimeout(planPostDue, 1800); parts.forecast = forecastHTML(s); parts.retro = isCur ? retroHTML() : "";
    parts.catbud = isCur ? catBudHTML() : ""; parts.cool = coolHTML(); parts.upcoming = isCur ? upcomingHTML() : "";
    try { RX.home(parts, s); } catch (e) { console.error(e); }
    ["work", "fxr", "pledge"].forEach(function (k) { delete parts[k]; }); /* v543: 겹치는 홈 카드 뺌 */
    var P = homePref();
    if (QUICK_SYNCED) { var n0 = QUICK_SYNCED; QUICK_SYNCED = 0; setTimeout(function () { toast(scOn() ? "✅ 메모에 저장됐어요 (" + n0 + "건)" : "✅ 앱에서 적은 기록 " + n0 + "건이 메모에 반영돼서 정리했어요"); }, 800); }
    // 지금 해야 하는 카드(월급날 의식)는 더 보기에 있어도 위로 올려요
    var urgent = function (k) { return k === "payday" && /px-pd due/.test(parts.payday || "") || RX.urgent(k, parts); };
    var main = [], more = [];
    if (LS.get("pp-simple") === "1") {
      var nAll = P.order.filter(function (k) { return P.where[k] !== "hide" && parts[k] && SIMPLE_K.indexOf(k) < 0; }).length;
      return head + SIMPLE_K.filter(function (k) { return parts[k] && (k !== "payday" || urgent(k)); }).map(function (k) { return parts[k]; }).join("") +
        '<button class="px-more" data-px="simple">🧘 심플 모드 끄기 <small>(숨긴 카드 ' + nAll + "개)</small></button>";
    }
    var mainK = [], moreK = []; P.order.forEach(function (k) { var w = P.where[k], html = parts[k] || ""; if (w === "hide" || !html) return; if (w === "main" || urgent(k)) { main.push(hkTag(html, k)); if (w === "main" && !urgent(k)) mainK.push(k); } else { more.push(hkTag(html, k)); moreK.push(k); } });
    if (isCur) main.push(hkRestHTML(mainK));
    return head + main.join("") +
      (more.length ? '<button class="px-more" data-px="hmore" aria-expanded="' + HOME_MORE + '">' + (HOME_MORE ? "접기" : "📂 카드 " + more.length + "개 더 보기" + '<small class="px-mnames">' + esc(moreK.slice(0, 3).map(function (k) { return String(SEC[k] || "").replace(/^\S+\s/, ""); }).filter(Boolean).join(", ")) + (moreK.length > 3 ? " 외" : "") + "</small>") + "</button>" + (HOME_MORE ? more.join("") : "") : "") +
      '<div class="px-editrow"><button class="px-edit" data-px="simple">🧘 심플 모드</button><button class="px-edit" data-px="home">🧩 홈 화면 편집</button></div>';
  };
  window.ppxScText = scText;
  window.ppxChallenge = function () { var r = ""; try { r = RX.ch(); } catch (e) { console.error(e); } return heatHTML() + r; };
  window.ppxWish = function () { var r = ""; try { r = RX.wish(); } catch (e) { console.error(e); } return wishGoalHTML() + r; };
  window.ppxFin = function () { return ""; }; /* v543: 챌린지의 팁, 퀴즈와 겹쳐서 뺌 */
  // 🧹 v363: 접어 두는 카드. 닫혀 있으면 제목 한 줄, 열면 원래 카드 + 접기
  function pxFold(key, title, right, html) { if (!html) return ""; if (!OPEN[key]) return '<div class="card fold">' + foldHead(key, title, "", right) + "</div>"; return html.replace(/<\/div>\s*$/, '<button class="px-refold" data-toggle="' + key + '" aria-expanded="true">접기</button></div>'); }
  window.ppxAnalysis = function (s) { return (s && s.isCurrent ? pxFold("anyear", "🗓️ " + xT().y + "년 결산", "달마다 쓴 돈", yearHTML()) + budRecHTML(s) : "") + '<button class="px-retrobtn" data-px="retro">🧠 주간 돈 회고 보기</button>' + convHTML(s) + (function () { try { return RX.an(s); } catch (e) { console.error(e); return ""; } })(); };
  window.ppxBackup = backupSheet; window.ppxSettingsRows = function () {
    return '' + (appMode() ? '<button class="rowbtn" data-px="export">📤 텍스트로 내보내기, 가져오기</button>' : IS_AND ? "" : '<button class="rowbtn" data-px="scset">🔗 빠른 기록 → 메모 자동 저장</button>') + '<button class="rowbtn" data-px="naglv">' + nagLabel() + '</button><button class="rowbtn" data-px="simple">🧘 홈 심플 모드 ' + (LS.get("pp-simple") === "1" ? "(켜짐)" : "(꺼짐)") + '</button><button class="rowbtn" data-px="priv">🙈 금액 가리기 모드 ' + (privOn() ? "(켜짐)" : "(꺼짐)") + '</button><button class="rowbtn" data-px="csv">📊 CSV로 내보내기 (엑셀, 구글 시트)</button><button class="rowbtn" data-px="cbedit">🚦 카테고리별 예산</button><button class="rowbtn" data-px="remind">🔔 저녁 기록 알림</button><button class="rowbtn" data-px="ntfy">📣 폰 알림 (ntfy)</button><button class="rowbtn" data-px="guide">🧭 처음 사용 가이드</button><button class="rowbtn" data-px="home">🧩 홈 화면 순서와 숨기기</button><button class="rowbtn" data-px="backup">💾 백업, 복원</button>' + (function () { try { return RX.set(); } catch (e) { return ""; } })();
  };

  document.addEventListener("click", function (ev) {
    var b = ev.target.closest && ev.target.closest("[data-px]"); if (!b) return;
    var a = b.getAttribute("data-px"), v = b.getAttribute("data-v"), id = b.getAttribute("data-id");
    ev.stopPropagation();
    if (a === "close") { closeSheet(); return; }
    if (/^nt(fy|copy|save|test|new|rec|drop)$/.test(a)) { ntAction(a, v); return; }
    if (/^gd(off|go|ok)$/.test(a)) { gdAction(a); return; }
    if (a === "qtpin") {
      if (qtPinIdx() >= 0) { LS.set("pp-qt-pin", ""); toast("📌 고정을 풀었어요. 홈에 올 때마다 새 명언이 나와요"); }
      else { var qq = QT[(QT_IDX % QT.length + QT.length) % QT.length]; LS.set("pp-qt-pin", qq[0]); toast("📌 이 명언을 고정했어요. 다시 누르면 풀려요"); }
      try { if (navigator.vibrate) navigator.vibrate(12); } catch (e) {}
      qtRefresh(); return;
    }
    if (a === "qtflip") {
      QT_FLIP = !QT_FLIP; b.classList.remove("press", "go-on", "go-off"); void b.offsetWidth;
      b.classList.toggle("on", QT_FLIP); b.classList.add(QT_FLIP ? "go-on" : "go-off"); b.setAttribute("aria-label", QT_FLIP ? "명언 보기" : "뒤집어서 나의 저축 목표 보기");
      var sv = b.querySelector(".px-plq.silver"); if (sv) { sv.classList.remove("shine"); if (QT_FLIP) { void sv.offsetWidth; sv.classList.add("shine"); } }
      return;
    }
    if (a === "goalset" || a === "goalyes") { goalSheet(); return; }
    if (a === "goalupd") { goalUpdSheet(); return; }
    if (a === "gumode") { GU_MODE = v === "set" ? "set" : "add"; goalUpdSheet(); return; }
    if (a === "guadd") { var ga = document.getElementById("guAmt"); if (ga) { ga.value = (glNum("guAmt") + +v).toLocaleString("ko-KR"); guPreview(); } return; }
    if (a === "gusave") {
      var g0 = goalLoad(); if (!g0) return; var before = goalSaved(g0), tot = guTotal();
      if (GU_MODE === "add" && !glNum("guAmt")) { toast("💰 이번에 모은 금액을 적어 주세요"); return; }
      if (tot === before) { closeSheet(); return; }
      var G1 = Object.assign({}, g0, { start: Math.max(0, Math.min(tot, 99999999999)), at: Date.now() }); G1.log = (g0.log || []).concat([{ t: Date.now(), total: G1.start }]).slice(-60);
      lsSet("pp-goal", G1); closeSheet(); QT_FLIP = true; renderApp();
      if (tot > before && typeof window.angelCheer === "function") setTimeout(function () { window.angelCheer(tot - before, "goal", g0.what); }, 420);   /* 👼 명판에 저금이 새겨지면 천사들이 축하해요 */
      setTimeout(function () { var s2 = document.querySelector(".px-flip .px-plq.silver"); if (s2) { s2.classList.remove("shine"); void s2.offsetWidth; s2.classList.add("shine"); } var fl = document.querySelector(".px-flip"); if (fl) fl.scrollIntoView({ block: "center", behavior: "smooth" }); }, 120);
      var pc = Math.floor(Math.min(100, tot / g0.amount * 100));
      if (tot >= g0.amount && before < g0.amount) { if (typeof wishBurst === "function") wishBurst(["🎯", "🏆", "✨"]); toast("🏆 " + g0.what + " 목표 달성! 정말 해냈어요"); if (!g0.locked) setTimeout(function () { goalEnoughAsk(); }, 3500); }
      else toast("🎯 " + g0.what + " " + pc + "%, " + (tot > before ? "+" + wonS(tot - before) + "원 반영했어요" : "총액을 " + wonS(tot) + "원으로 맞췄어요"));
      return;
    }
    if (a === "goallater") { LS.set("pp-goal-asked", "1"); closeSheet(); toast("🙂 괜찮아요. 금색 명판을 누르면 뒷면에서 언제든 목표를 세울 수 있어요"); return; }
    if (a === "glchip") { var gw = document.getElementById("glWhat"); if (gw) gw.value = v; return; }
    if (a === "glfix") { var gd = document.getElementById("glDue"); if (gd) { gd.value = v; goalCheck(); } return; }
    if (a === "goaldel") {
      if (!b.dataset.sure) { b.dataset.sure = "1"; b.textContent = "한 번 더 누르면 지워요"; return; }
      var gold = ls("pp-goal", null); LS.set("pp-goal", "null"); closeSheet(); renderApp();
      toastAction("목표를 지웠어요", "되돌리기", function () { lsSet("pp-goal", gold); renderApp(); }); return;
    }
    if (a === "motto") { mottoSheet(); return; }
    if (a === "mtchip") { var mi = document.getElementById("mtIn"); if (mi) { mi.value = v; mi.dispatchEvent(new Event("input")); } return; }
    if (a === "mottosave") {
      var mv = String((document.getElementById("mtIn") || {}).value || "").replace(/\s+/g, " ").trim().slice(0, 28);
      if (!mv) { toast("✒️ 새길 한 줄을 적어 주세요"); return; }
      LS.set("pp-motto", mv); closeSheet(); QT_FLIP = true; renderApp(); mottoCarve();
      toast("✒️ 은색 명판 맨 아래에 새겼어요"); return;
    }
    if (a === "mottodel") {
      var mold = mottoLoad(); LS.set("pp-motto", ""); closeSheet(); renderApp();
      toastAction("모토를 지웠어요", "되돌리기", function () { LS.set("pp-motto", mold); renderApp(); }); return;
    }
    if (a === "goalsave") {
      var what = String((document.getElementById("glWhat") || {}).value || "").trim(), amt = glNum("glAmt"), due = (document.getElementById("glDue") || {}).value || "";
      if (!what) { toast("🎯 S, 무엇을 위해 모을지 적어 주세요"); return; }
      if (!amt) { toast("🎯 M, 목표 금액을 적어 주세요"); return; }
      if (!/^\d{4}-\d{2}$/.test(due) || monthsTo(due) < 1) { toast("🎯 T, 다음 달 이후로 기한을 정해 주세요"); return; }
      var old = goalLoad(), G = { what: what.slice(0, 24), amount: Math.min(amt, 99999999999), start: glNum("glStart"), monthly: glNum("glMon"), why: String((document.getElementById("glWhy") || {}).value || "").trim().slice(0, 40), due: due, at: old && old.amount === amt && old.start === glNum("glStart") ? old.at : Date.now() };
      /* 🥅 잠긴 기준선을 올리려 하면: 사실(소득, 고정비, 가족)이 바뀌었는지, 비교에서 온 마음인지 한 번만 물어요. 막지는 않아요 */
      if (old && old.locked && G.amount > old.amount) { window.__GPEND = G;
        sheet('<div class="title" style="font-size:20px">🥅 골대를 옮기기 전에</div><p class="px-sub">기준선 <b>' + wonS(old.amount) + '원</b>을 잠가 뒀어요. ' + wonS(G.amount) + '원으로 올리는 건 언제든 괜찮아요. 한 번만 살펴봐요.</p>' +
          '<div class="px-xsub" style="margin:0 0 14px">• 소득, 고정비, 가족 상황이 실제로 바뀌었나요?<br>• 아니면 누군가와 견주다 생긴 마음인가요?</div>' +
          '<button class="px-primary" data-px="gfact" data-v="1">📋 네, 상황이 바뀌었어요</button><button class="px-ghost" data-px="gfact" data-v="0">💭 견주다 생긴 마음이에요, 그대로 둘게요</button>');
        return; }
      if (old && old.locked) { G.locked = old.locked; G.dlog = old.dlog; }
      lsSet("pp-goal", G); LS.set("pp-goal-asked", "1"); closeSheet(); QT_FLIP = true; renderApp();
      setTimeout(function () { var s2 = document.querySelector(".px-flip .px-plq.silver"); if (s2) s2.classList.add("shine"); var fl = document.querySelector(".px-flip"); if (fl) fl.scrollIntoView({ block: "center", behavior: "smooth" }); }, 120);
      toast("🎯 명판 뒷면에 새겼어요. " + ymLabel(due) + "까지 " + wonS(amt) + "원"); return;
    }
    if (a === "goallock") { var gk = goalLoad(); if (gk) { gk.locked = Date.now(); lsSet("pp-goal", gk); } closeSheet(); renderApp(); toast("🔒 기준선 " + wonS(gk ? gk.amount : 0) + "원을 잠갔어요. 골대는 여기 그대로예요"); return; }
    if (a === "goalkeep") { closeSheet(); return; }
    if (a === "gfact") { var yes = b.getAttribute("data-v") === "1", P0 = window.__GPEND, O0 = goalLoad(); window.__GPEND = null; if (!P0) { closeSheet(); return; }
      var ent = { t: Date.now(), from: O0 ? O0.amount : 0, to: P0.amount, fact_changed: yes, thesis: P0.why || "" };   /* 결정 기록: 사실이 바뀌었는지 + 그때의 이유 */
      if (yes) { P0.locked = Date.now(); P0.dlog = ((O0 && O0.dlog) || []).concat([ent]).slice(-20); lsSet("pp-goal", P0); closeSheet(); QT_FLIP = true; renderApp(); toast("📋 상황이 바뀌었으니 기준선을 " + wonS(P0.amount) + "원으로 다시 잠갔어요"); }
      else { if (O0) { O0.dlog = (O0.dlog || []).concat([ent]).slice(-20); lsSet("pp-goal", O0); } closeSheet(); renderApp(); toast("🔒 골대는 " + wonS(O0 ? O0.amount : 0) + "원 그대로예요. 잘 지켰어요"); }
      return; }
    if (a === "finread") { finRead(); return; }
    if (a === "priv") { privSet(!privOn()); b.textContent = "🙈 금액 가리기 모드 " + (privOn() ? "(켜짐)" : "(꺼짐)"); return; }
    if (a === "csv") { csvExport(); return; }
    if (a === "dupok" || a === "recok") { var dk = a === "dupok" ? "pp-dupok" : "pp-recok", dm = ls(dk, {}); dm[v] = TODAY; lsSet(dk, dm); renderApp(); toast(a === "dupok" ? "알겠어요, 둘 다 맞는 기록으로 둘게요" : "알겠어요, 다시 안 물어볼게요"); return; }
    if (a === "dupgo") { go("history"); return; }
    if (a === "guide") { closeSheet(); go("home"); setTimeout(function () { gdStart(0); }, 300); return; }
    if (a === "qcat" || a === "qcard" || a === "qday") {
      if (a === "qcat") { PXQ.cat = v; document.querySelectorAll('[data-px="qcat"]').forEach(function (x) { x.classList.toggle("on", x.getAttribute("data-v") === v); }); return; }
      if (a === "qcard") PXQ.card = v; else { PXQ.day = +v; PXQ.dk = 0; var qdb = document.querySelector('[data-px="qdate"]'); if (qdb) qdb.textContent = "📅"; }
      Array.prototype.forEach.call(b.parentNode.children, function (x) { x.classList.toggle("on", x === b); }); return;
    }
    if (a === "qadd") { quickAdd(false); return; }
    if (a === "qplus") { var qa = document.getElementById("pxAmt"), qv = qa ? parseWon(qa.value) : 0; if (!(qv > 0)) { toast("먼저 금액을 적고 ＋를 눌러요"); if (qa) qa.focus(); return; } PXQ.acc += qv; PXQ.accL.push(qv); keepQuick(); var qa2 = document.getElementById("pxAmt"); if (qa2) { qa2.value = ""; qa2.placeholder = "더할 금액 (지금 합계 " + num(PXQ.acc) + "원)"; qa2.focus(); } return; }
    if (a === "qaccx") { PXQ.acc = 0; PXQ.accL = []; keepQuick(); return; }
    if (a === "naglv") { var nl = nagLv() % 3 + 1; LS.set("pp-naglv", String(nl)); b.textContent = nagLabel(); toast(["", "🌱 순한 맛: 꼬집이가 2시간에 한 번만, 말풍선도 덜 해요", "🌶️ 보통 맛: 꼬집이가 1시간에 한 번 정도 말 걸어요", "🔥 매운 맛: 30분마다 꼬집어요 (원래 설정)"][nl]); if (ntOn()) ntSoon(); return; }
    if (a === "simple") { LS.set("pp-simple", LS.get("pp-simple") === "1" ? "0" : "1"); if (document.body.classList.contains("sheet-open")) closeSheet(); renderApp(); window.scrollTo(0, 0); toast(LS.get("pp-simple") === "1" ? "🧘 심플 모드: 꼭 필요한 카드만 보여요" : "🏠 모든 카드를 다시 보여요"); return; }
    if (a === "paynew") { payPrompt(); return; }
    if (a === "fxr") { fxrAnswer(id, v); return; }
    if (a === "payread") { var pt = (document.getElementById("payTxt") || {}).value || ""; if (!pt.trim()) { toast("알림 내용을 붙여 넣어 주세요"); return; } payOpen(pt); return; }
    if (a === "paycat") { if (PAY) PAY.cat = v; document.querySelectorAll('[data-px="paycat"]').forEach(function (x) { x.classList.toggle("on", x.getAttribute("data-v") === v); }); return; }
    if (a === "paysave") { paySave(); return; }
    if (a === "payskip") { clearInterval(PAY_T); if (PQ && PQ.length) pqNext(); else pqDone(); return; }
    if (a === "paystop") { clearInterval(PAY_T); PQ = []; pqDone(); return; }
    if (a === "pladd") { planSheet(""); return; }
    if (a === "pledit") { planSheet(id); return; }
    if (a === "plcat") { if (PLD) PLD.cat = v; document.querySelectorAll('[data-px="plcat"]').forEach(function (x) { x.classList.toggle("on", x.getAttribute("data-v") === v); }); return; }
    if (a === "plsave") { planCommit(); return; }
    if (a === "pldel") { if (!PLD) return; var pd = PLD; ppAsk("이 계획을 지울까요?", "지우기", function () { planSave(planLoad().filter(function (y) { return y.id !== pd.id; })); closeSheet(); renderApp(); toast("🗑 계획을 지웠어요"); }); return; }
    if (a === "qmore") { PXQ.more = PXQ.more ? 0 : 1; keepQuick(); return; }
    if (a === "qcopy") { quickCopy(); return; }
    if (a === "export") { openExport(); return; }
    if (a === "qlist") { quickListSheet(); return; }
    if (a === "qdel") { quickDel(id); return; }
    if (a === "qclear") { ppAsk("메모에 없는 기록 " + quickLoad().length + "건을 모두 지울까요?", "모두 지우기", function () { quickSave([]); rebuildNote(); closeSheet(); renderApp(); toast("🗑 모두 지웠어요"); }); return; }
    if (a === "qsend") { scSend(quickLoad()); return; }
    if (a === "scset") { scSheet(); return; }
    if (a === "scsave") { var nm = ((document.getElementById("pxScN") || {}).value || "").trim() || "Pinch Pennies 기록", on = (document.getElementById("pxScOn") || {}).checked; lsSet("pp-qsc", { on: on ? 1 : 0, name: nm }); closeSheet(); renderApp(); toast(on ? "🔗 이제 기록하면 메모에도 자동으로 적어요" : "메모 자동 저장을 껐어요"); return; }
    if (a === "shotsave") { shotSave(); return; }
    if (a === "qcam") { var ci = document.getElementById("pxCamIn"); if (ci) { ci.onchange = function () { receiptRun(ci.files && ci.files[0]); ci.value = ""; }; ci.click(); } return; }
    if (a === "coolfridge") { if (WISH.filter(function (w) { return !wishState(w).done; }).length >= 9) { toast("🧊 냉장고가 꽉 찼어요 (9칸), 위시에서 하나를 결정하면 자리가 생겨요"); return; } var fa = +b.getAttribute("data-a"), fn = b.getAttribute("data-n"); WISH.push({ id: Date.now(), name: fn, price: fa, purpose: "", reasons: [], date: TODAY, status: "wait", img: "" }); saveWish(); var ea = document.getElementById("pxAmt"); if (ea) ea.value = ""; closeSheet(); renderApp(); toast("🧊 위시 냉장고에 넣었어요. " + wishTier(fa).wl + " 뒤에 꺼내 봐요"); return; }
    if (a === "coolstart") { coolStart(+b.getAttribute("data-a"), b.getAttribute("data-n")); return; }
    if (a === "coolnight") { coolStart(+b.getAttribute("data-a"), b.getAttribute("data-n"), true); return; }
    if (a === "coolbought") { closeSheet(); quickAdd(true); return; }
    if (a === "coolno") { coolDone(id, "no"); return; }
    if (a === "coolwish") { coolDone(id, "wish"); return; }
    if (a === "coolbuy") { coolDone(id, "buy"); return; }
    if (a === "cbedit") { catBudSheet(); return; }
    if (a === "cbsave") { catBudSave(); return; }
    if (a === "retro") { retroSheet(); return; }
    if (a === "pdset") { pdSetSheet(); return; }
    if (a === "pdsave") { var P0 = pdLoad(); P0.day = +document.getElementById("pdDay").value || 25; if (document.getElementById("pdShift").checked) delete P0.shift; else P0.shift = false; var iv = Number(String(document.getElementById("pdInc").value).replace(/[^0-9]/g, "")) || 0; if (iv) { P0.inc = iv; if (!(SET.profile && +SET.profile.income === iv)) { SET = Object.assign({}, SET, { profile: Object.assign({}, SET.profile || {}, { income: iv }) }); send({ type: "settings", settings: SET }); } } pdSave(P0); closeSheet();   /* v510: 실수령은 내 정보와 한 곳으로 (시급, 저축률, 건강검진도 같이 써요) */ renderApp(); var NX0 = pdNextC(); toast("💸 매달 " + P0.day + "일이 월급날이에요" + (NX0 && NX0.key !== NX0.raw ? ", 다음엔 휴일이라 " + (+NX0.key.slice(5, 7)) + "/" + (+NX0.key.slice(8)) + "에 미리" : "") + (pdDue() ? ", 오늘 봉투를 나눠요!" : "")); return; }
    if (a === "pdgo") { pdRitual(); return; }
    if (a === "pdpeek") { b.classList.toggle("open"); b.setAttribute("aria-label", PDE.filter(function (e) { return b.classList.contains(e[0]); }).map(function (e) { return e[2]; })[0] + (b.classList.contains("open") ? " 봉투 닫기" : " 봉투 열기")); try { navigator.vibrate && navigator.vibrate(8); } catch (e) {} return; }
    if (a === "pdsnooze") { var P1 = pdLoad(); P1.snooze = TODAY; pdSave(P1); renderApp(); toast("🐶 내일 또 올게요. 진짜로요."); return; }
    if (a === "pdadd" || a === "pdset1") { if (!PDR) return; var key = PDE[PDR.step][0], nv = a === "pdadd" ? Math.max(0, (PDR[key] || 0) + +v) : +v; if (nv > (PDR[key] || 0)) pdFly(key); PDR[key] = nv; setTimeout(pdDraw, nv > 0 ? 260 : 0); return; }
    if (a === "pdstep") { if (!PDR) return; if (+v > 0 && PDR.step === 0 && !PDR.sav) { toast("🐶 저축 봉투가 비었어요. 선저축이 이 의식의 핵심이에요!"); return; } PDR.step = Math.max(0, Math.min(3, PDR.step + +v)); if (PDR.step === 3) { var cb = document.getElementById("pdBud"); } pdDraw(); return; }
    if (a === "pdseal") { pdSeal(); return; }
    if (a === "efset") { efSetSheet(v === "man"); return; }
    if (a === "efreset") {
      var rb = document.getElementById("efRst");
      if (rb && !rb.dataset.sure) { rb.dataset.sure = "1"; rb.textContent = "🐶 진짜요? 한 번 더 누르면 비워요"; rb.classList.add("warn"); setTimeout(function () { if (rb.isConnected) { delete rb.dataset.sure; rb.textContent = "워터탱크 0원으로 초기화"; rb.classList.remove("warn"); } }, 4000); return; }
      var E2 = efLoad(), old = { from: E2.from, fullAt: E2.fullAt, man: E2.man }; E2.from = Date.now(); delete E2.fullAt; delete E2.man; lsSet("pp-efund", E2); closeSheet(); renderApp();
      toastAction("🫗 워터탱크를 비웠어요. 오늘부터 다시 채워요", "되돌리기", function () { var E3 = efLoad(); if (old.from) E3.from = old.from; else delete E3.from; if (old.fullAt) E3.fullAt = old.fullAt; if (old.man != null) E3.man = old.man; lsSet("pp-efund", E3); renderApp(); toast("🛟 워터탱크 물을 다시 채워 뒀어요"); });
      return;
    }
    if (a === "efm") { var E0 = efLoad(); E0.months = +v; lsSet("pp-efund", E0); efSetSheet(); return; }
    if (a === "efsave") {
      var E1 = efLoad(), before = efBal(), mi = document.getElementById("efMan"), ms = mi ? String(mi.value).replace(/[^0-9]/g, "") : "", mv = Number(ms) || 0, manCh = mi && ms !== "" && mv !== before;
      E1.base = Number(String(document.getElementById("efBase").value).replace(/[^0-9]/g, "")) || 0; if (!E1.base) delete E1.base; delete E1.fullAt;
      if (manCh) { E1.man = Math.min(mv, 9999999999); E1.from = Date.now(); }
      lsSet("pp-efund", E1); closeSheet(); renderApp(); toast(manCh ? "🛟 비상금 " + won(efBal()) + "으로 맞췄어요. 앞으로 채운 물은 여기에 더해져요" : "🛟 비상금 목표 " + won(efTarget()) + "으로 정했어요"); return;
    }
    if (a === "txset") { txSetSheet(); return; }
    if (a === "txsave") { var g0 = Number(String(document.getElementById("txG").value).replace(/[^0-9]/g, "")) || 0; var T0 = txLoad(); if (g0) T0.gross = g0; else delete T0.gross; lsSet("pp-ystax", T0); closeSheet(); renderApp(); toast("🚦 연봉을 저장했어요"); return; }
    if (a === "svgo") { svOpen(v || retroWeek()); return; }
    if (a === "svv") { svVote(v); return; }
    if (a === "retrox") { LS.set("pp-retro-seen", v); renderApp(); return; }
    if (a === "retroshare") { share(retroText(v || retroWeek())); return; }
    if (a === "backup") { backupSheet(); return; }
    if (a === "bksave") { backupSave(); return; }
    if (a === "bkpaste") { var tx = document.getElementById("pxBkTxt"), val = tx && tx.value; if (val && val.trim()) { backupFromText(val); return; } if (navigator.clipboard && navigator.clipboard.readText) navigator.clipboard.readText().then(function (c) { if (tx) tx.value = c; backupFromText(c); }).catch(function () { toast("백업 메모 전체를 복사해서 칸에 붙여 넣어 주세요"); }); else toast("백업 메모 전체를 복사해서 칸에 붙여 넣어 주세요"); return; }
    if (a === "bkload") { var bi = document.getElementById("pxBkIn"); if (bi) { bi.onchange = function () { backupLoad(bi.files && bi.files[0]); bi.value = ""; }; bi.click(); } return; }
    if (a === "remind") { remindSheet(); return; }
    if (a === "rmsave") { remindSave(); return; }
    if (a === "rmics") { remindIcs(); return; }
    if (a === "rmperm") { try { Notification.requestPermission().then(function (p) { toast(p === "granted" ? "🔔 알림을 허용했어요" : "알림이 꺼져 있어요. 설정에서 허용해 주세요"); }); } catch (e) {} return; }
    if (a === "rmquick") { var el = document.getElementById("pxAmt"); if (el) { el.scrollIntoView({ block: "center", behavior: "smooth" }); el.focus(); } return; }
    if (a === "rmzero") { LS.set("pp-remind-x", TODAY); zeroConfirm([TODAY]); renderApp(); toast("🌱 좋아요! 오늘은 무지출로 마무리"); return; }
    if (a === "zerogap") { var gg = gapDays(addDays(TODAY, -1)); zeroConfirm(gg); renderApp(); toast("🌱 " + gg.length + "일을 무지출로 기록했어요"); return; }
    if (a === "home") { homeSheet(); return; }
    if (a === "hup" || a === "hdn" || a === "hhide") { homeEdit(a.slice(1), v); return; }
    if (a === "hreset") { homeEdit("reset"); return; }
    if (a === "hkmove") { hkMove(); return; }
    if (a === "hkkeep") { hkKeep(); return; }
    if (a === "hmore") { HOME_MORE = !HOME_MORE; var y0 = b.getBoundingClientRect().top; renderApp(); var b2 = document.querySelector("[data-px=hmore]"); if (b2) window.scrollBy(0, b2.getBoundingClientRect().top - y0); return; }
  });
  // ⌨️ 엔터: 한글을 조합하는 중에 오는 엔터는 건너뛰어요 (두 번 눌린 것처럼 되는 걸 막아요). 다음 달 편지 칸도 엔터로 저장
  document.addEventListener("keydown", function (ev) { if (ev.key !== "Enter" || ev.isComposing || !ev.target) return; if (ev.target.id === "pxAmt" || ev.target.id === "pxItem") { ev.preventDefault(); quickAdd(false); } else if (ev.target.id === "ltIn" && RXK.ltsave) { ev.preventDefault(); RXK.ltsave(); } });
  // 금액 칸: 입력하면서 쉼표
  document.addEventListener("input", function (ev) { var t = ev.target; if (t && (t.id === "pxAmt" && !(PXQ.cur && PXQ.cur !== "KRW") || t.hasAttribute && t.hasAttribute("data-cb"))) { var n = +String(t.value).replace(/[^\d]/g, ""); t.value = n ? n.toLocaleString("ko-KR") : ""; } });

  // 바로가기 (?quick=1): 홈의 빠른 기록으로
  if (/[?&]quick=1/.test(location.search) && LS.get("pp-favs-ask") !== "1") setTimeout(function () { try { if (st.tab !== "home") go("home"); } catch (e) {} setTimeout(function () { var el = document.getElementById("pxAmt"); if (el) { el.scrollIntoView({ block: "center" }); el.focus(); } }, 400); }, 600);
  // 요일 패턴 → 위험 요일엔 텅장 악마가 더 자주
  try { var RD = riskDow(); if (RD && RD.d === dow(TODAY)) { window.PP_RISKY = DOW[RD.d]; setTimeout(function () { toast("⚠️ 오늘은 " + DOW[RD.d] + "요일, 평소 돈을 제일 많이 쓰는 요일이에요"); }, 2500); } } catch (e) {}
  // 알림: 앱을 열거나 돌아올 때
  setTimeout(remindNotify, 1500);
  document.addEventListener("visibilitychange", function () { if (!document.hidden) { remindNotify(); var R = remind(); if (R.on && st.tab === "home") renderApp(); } });
  // 쿨다운 시간 갱신 (홈에 있을 때 1분마다)
  setInterval(function () { if (coolList().length && st.tab === "home" && !document.body.classList.contains("sheet-open") && !document.activeElement.matches("input,select,textarea")) renderApp(); }, 60000);

  // ───────── 스타일 ─────────
  var css = document.createElement("style"); css.id = "pxcss";
  css.textContent = [
    ".px-h{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:10px}.px-h b{font-size:16px}.px-h small{font-size:12px;color:var(--text2);text-align:right}",
    ".px-seg{display:flex;background:var(--bg);border-radius:10px;padding:2px}.px-seg button{border:0;background:none;padding:6px 12px;border-radius:8px;font-weight:700;font-size:13px;color:var(--text2)}.px-seg button.on{background:var(--card);color:var(--text);box-shadow:0 1px 2px rgba(0,0,0,.08)}",
    ".px-qrow{display:flex;align-items:center;gap:8px;border-bottom:2px solid var(--accent);padding-bottom:4px;margin-bottom:10px}.px-qrow input{flex:1;min-width:0;border:0;background:none;font-size:28px;font-weight:800;color:var(--text);outline:none;font-variant-numeric:tabular-nums}.px-won{font-size:20px;font-weight:700;color:var(--text2)}.px-cam{border:0;background:var(--bg);border-radius:12px;width:44px;height:44px;font-size:20px}",
    ".px-chips{display:flex;flex-wrap:wrap;gap:6px;margin-bottom:8px}.px-chips button{border:1.5px solid var(--line, #e5e8eb);background:var(--card);color:var(--text);border-radius:999px;padding:7px 11px;font-size:13.5px;font-weight:600;min-height:36px}.px-chips button.on{border-color:var(--accent);background:var(--accent-soft);color:var(--accent);font-weight:800}.px-chips.sm button{font-size:12.5px;padding:5px 10px;min-height:32px}",
    ".px-more{border-style:dashed!important;color:var(--text2)!important}.px-cg{display:block;background:var(--bg);border-radius:14px;padding:10px 10px 4px;margin-bottom:8px}.px-cg .cgw{gap:8px}.px-cg .cgc{gap:5px}.px-cg .cgc button{border:1.5px solid var(--line, #e5e8eb);background:var(--card);color:var(--text);border-radius:999px;padding:6px 10px;font-size:13px;font-weight:600;min-height:34px}.px-cg .cgc button.on{border-color:var(--accent);background:var(--accent-soft);color:var(--accent);font-weight:800}",
    ".px-in{width:100%;box-sizing:border-box;border:1.5px solid var(--line, #e5e8eb);background:var(--bg);color:var(--text);border-radius:12px;padding:10px 12px;font-size:15px;margin-bottom:8px}",
    ".px-primary{display:block;width:100%;border:0;border-radius:14px;background:var(--accent);color:#fff;font-weight:800;font-size:16px;min-height:50px;margin-top:6px}.px-ghost{display:block;width:100%;border:0;border-radius:14px;background:var(--bg);color:var(--text);font-weight:700;font-size:15px;min-height:46px;margin-top:8px}.px-ghost.sm{min-height:40px;font-size:13.5px}",
    ".px-hint{font-size:12px;color:var(--text2);margin-top:8px;line-height:1.5}.px-link{border:0;background:none;color:var(--accent);font-weight:700;font-size:12.5px;padding:2px 4px}.px-sub{font-size:13.5px;color:var(--text2);line-height:1.55;margin:0 0 12px}",
    ".px-row{display:flex;justify-content:space-between;align-items:center;gap:10px;padding:8px 0;border-top:1px solid var(--line, #f0f1f3)}.px-row span{font-weight:700;font-size:14px}.px-row small{display:block;font-weight:500;font-size:12px;color:var(--text2)}.px-row b{font-size:14px;white-space:nowrap}.px-row em{font-style:normal;font-size:12px;color:var(--text2);text-align:right;max-width:52%}",
    ".px-cbr{margin:8px 0}.px-cbr>div{display:flex;justify-content:space-between;font-size:13.5px;margin-bottom:4px}.px-cbr>div span{font-weight:700}.px-cbr>i{display:block;height:8px;border-radius:6px;background:var(--bg);overflow:hidden}.px-cbr>i s{display:block;height:100%;background:var(--accent);border-radius:6px}.px-cbr.warn>i s{background:#ff9a3c}.px-cbr.warn b{color:#e8740c}.px-cbr.over>i s{background:var(--bad, #f04452)}.px-cbr.over b{color:var(--bad, #f04452)}.px-cbr.done>i s{background:var(--good)}",
    ".px-cbe{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:8px 0;border-bottom:1px solid var(--line, #f0f1f3)}.px-cbe span{font-weight:700;font-size:14px}.px-cbe small{display:block;font-weight:500;font-size:11.5px;color:var(--text2)}.px-cbe input{width:110px;border:1.5px solid var(--line, #e5e8eb);border-radius:10px;padding:8px 10px;font-size:15px;text-align:right;background:var(--bg);color:var(--text)}",
    ".px-fc{display:flex;flex-direction:column;gap:4px;padding:16px 18px}.px-fc b{font-size:15.5px}.px-fc em{font-style:normal}.px-fc.good em{color:var(--good-ink,var(--good))}.px-fc.bad em{color:var(--bad, #f04452)}.px-fc small{font-size:12.5px;color:var(--text2);line-height:1.5}.px-fc small b{font-size:12.5px;color:var(--text)}",
    ".px-cr{display:flex;justify-content:space-between;align-items:center;gap:8px;padding:8px 0;border-top:1px solid var(--line, #f0f1f3);font-size:14px}.px-cr small{display:block;font-size:12px;color:var(--text2)}.px-cbtn{display:flex;gap:6px;flex-wrap:wrap;justify-content:flex-end}.px-mini{border:0;border-radius:10px;background:var(--bg);color:var(--text);font-weight:700;font-size:12.5px;padding:7px 10px;min-height:34px}.px-mini.good{background:var(--good-soft);color:var(--good-ink,var(--good))}",
    ".px-hw{overflow-x:auto;direction:rtl}.px-hg{display:flex;gap:3px;direction:ltr;width:max-content}.px-hg>div{display:flex;flex-direction:column;gap:3px}.px-hg i,.px-hl i{display:block;width:11px;height:11px;border-radius:3px;background:var(--bg)}.px-hg i.z,.px-hl i.z{background:var(--good)}.px-hg i.sg,.px-hl i.sg{background:var(--good);opacity:.4}.px-hg i.s1,.px-hl i.s1{background:var(--h1)}.px-hg i.s2,.px-hl i.s2{background:var(--h3)}.px-hg i.s3,.px-hl i.s3{background:var(--h5)}.px-hl{display:flex;align-items:center;gap:4px;font-size:11px;color:var(--text2);margin-top:8px}.px-hl{justify-content:flex-end}.px-hl span{margin-left:8px}",
    ".px-retro small{color:var(--text2);font-size:12px}.px-rbig{font-size:28px;font-weight:800;margin:2px 0}.px-rsub{font-size:13.5px;color:var(--text2)}.px-rsub b.up{color:var(--bad, #f04452)}.px-rsub b.down{color:var(--good-ink,var(--good))}.px-rtop{margin:10px 0;display:flex;flex-direction:column;gap:4px}.px-rtop div{display:flex;justify-content:space-between;font-size:14px}.px-rq{background:var(--accent-soft);color:var(--accent);border-radius:12px;padding:10px 12px;font-size:13.5px;font-weight:700}",
    ".px-bg{display:grid;grid-template-columns:repeat(2,1fr);gap:8px}.px-bg div{background:var(--bg);border-radius:14px;padding:10px;display:flex;flex-direction:column;gap:2px}.px-bg i{font-style:normal;font-size:24px}.px-bg b{font-size:14px}.px-bg small{font-size:11.5px;color:var(--text2)}",
    ".px-dw{display:flex;gap:6px;height:80px;align-items:flex-end;margin-top:10px}.px-dw div{flex:1;height:100%;display:flex;flex-direction:column;justify-content:flex-end;align-items:center;gap:4px}.px-dw i{display:block;width:100%;background:var(--fixed-soft, #d1d6db);border-radius:6px 6px 2px 2px;min-height:2px}.px-dw .hot i{background:var(--bad, #f04452)}.px-dw span{font-size:11px;color:var(--text2)}",
    ".px-rm{display:flex;flex-direction:column;gap:4px;background:var(--accent-soft)!important}.px-rm b{font-size:15.5px}.px-rm small{font-size:12.5px;color:var(--text2)}.px-rm .px-cbtn{justify-content:flex-start;margin-top:6px}",
    ".px-plq{position:relative;isolation:isolate;margin:2px 0 14px;padding:7px;border-radius:13px;cursor:pointer;-webkit-tap-highlight-color:transparent;overflow:hidden;background:linear-gradient(145deg,#4e3308 0%,#8f6a24 12%,#d9bd78 27%,#b38c3e 41%,#ecdba4 55%,#a37c30 70%,#d4b46a 84%,#5a3c0b 100%);box-shadow:0 1px 1px rgba(0,0,0,.18),0 12px 26px -8px rgba(74,48,6,.5),0 26px 44px -22px rgba(0,0,0,.4),inset 0 1px 0 rgba(255,248,222,.75),inset 0 -1px 0 rgba(52,33,3,.55),inset 1px 0 0 rgba(255,240,200,.25),inset -1px 0 0 rgba(52,33,3,.3);transition:transform .25s cubic-bezier(.2,.8,.2,1)}",
    ".px-plq:active{transform:scale(.99)}",
    ".px-flip{position:relative;margin:2px 0 14px;perspective:1600px;-webkit-perspective:1600px;perspective-origin:50% 50%;cursor:pointer;-webkit-tap-highlight-color:transparent;-webkit-touch-callout:none;-webkit-user-select:none;user-select:none;touch-action:manipulation}",
    ".px-flipin{position:relative;transform-style:preserve-3d;-webkit-transform-style:preserve-3d;transform:rotateY(0deg);transform-origin:50% 50%;transition:transform .45s cubic-bezier(.25,.9,.3,1)}.px-flip.on .px-flipin{transform:rotateY(180deg)}",
    ".px-flip.press .px-flipin{transform:rotateX(3.5deg) scale(.985)}.px-flip.on.press .px-flipin{transform:rotateY(180deg) rotateX(3.5deg) scale(.985)}",
    ".px-flip.go-on .px-flipin{animation:pfOn 1.15s linear both}.px-flip.go-off .px-flipin{animation:pfOff 1.15s linear both}",
    "@keyframes pfOn{0%{transform:translateZ(0.00px) rotateY(0.00deg)}2.5%{transform:translateZ(2.74px) rotateY(0.29deg)}5%{transform:translateZ(5.46px) rotateY(1.25deg)}7.5%{transform:translateZ(8.13px) rotateY(3.04deg)}10%{transform:translateZ(10.72px) rotateY(5.85deg)}12.5%{transform:translateZ(13.20px) rotateY(9.96deg)}15%{transform:translateZ(15.56px) rotateY(15.78deg)}17.5%{transform:translateZ(17.76px) rotateY(23.82deg)}20%{transform:translateZ(19.80px) rotateY(34.67deg)}22.5%{transform:translateZ(21.64px) rotateY(48.69deg)}25%{transform:translateZ(23.28px) rotateY(65.20deg)}27.5%{transform:translateZ(24.69px) rotateY(82.25deg)}30%{transform:translateZ(25.87px) rotateY(97.86deg)}32.5%{transform:translateZ(26.79px) rotateY(111.23deg)}35%{transform:translateZ(27.46px) rotateY(122.42deg)}37.5%{transform:translateZ(27.87px) rotateY(131.77deg)}40%{transform:translateZ(28.00px) rotateY(139.63deg)}42.5%{transform:translateZ(27.87px) rotateY(146.28deg)}45%{transform:translateZ(27.46px) rotateY(151.93deg)}47.5%{transform:translateZ(26.79px) rotateY(156.76deg)}50%{transform:translateZ(25.87px) rotateY(160.90deg)}52.5%{transform:translateZ(24.69px) rotateY(164.45deg)}55%{transform:translateZ(23.28px) rotateY(167.49deg)}57.5%{transform:translateZ(21.64px) rotateY(170.08deg)}60%{transform:translateZ(19.80px) rotateY(172.28deg)}62.5%{transform:translateZ(17.76px) rotateY(174.75deg)}65%{transform:translateZ(15.56px) rotateY(176.86deg)}67.5%{transform:translateZ(13.20px) rotateY(178.62deg)}70%{transform:translateZ(10.72px) rotateY(180.04deg)}72.5%{transform:translateZ(8.13px) rotateY(181.14deg)}75%{transform:translateZ(5.46px) rotateY(181.92deg)}77.5%{transform:translateZ(2.74px) rotateY(182.40deg)}80%{transform:translateZ(0.00px) rotateY(182.59deg)}82.5%{transform:translateZ(0.00px) rotateY(182.52deg)}85%{transform:translateZ(0.00px) rotateY(182.31deg)}87.5%{transform:translateZ(0.00px) rotateY(182.02deg)}90%{transform:translateZ(0.00px) rotateY(181.67deg)}92.5%{transform:translateZ(0.00px) rotateY(181.27deg)}95%{transform:translateZ(0.00px) rotateY(180.85deg)}97.5%{transform:translateZ(0.00px) rotateY(180.42deg)}100%{transform:translateZ(0.00px) rotateY(180.00deg)}}",
    "@keyframes pfOff{0%{transform:translateZ(0.00px) rotateY(180.00deg)}2.5%{transform:translateZ(2.74px) rotateY(179.71deg)}5%{transform:translateZ(5.46px) rotateY(178.75deg)}7.5%{transform:translateZ(8.13px) rotateY(176.96deg)}10%{transform:translateZ(10.72px) rotateY(174.15deg)}12.5%{transform:translateZ(13.20px) rotateY(170.04deg)}15%{transform:translateZ(15.56px) rotateY(164.22deg)}17.5%{transform:translateZ(17.76px) rotateY(156.18deg)}20%{transform:translateZ(19.80px) rotateY(145.33deg)}22.5%{transform:translateZ(21.64px) rotateY(131.31deg)}25%{transform:translateZ(23.28px) rotateY(114.80deg)}27.5%{transform:translateZ(24.69px) rotateY(97.75deg)}30%{transform:translateZ(25.87px) rotateY(82.14deg)}32.5%{transform:translateZ(26.79px) rotateY(68.77deg)}35%{transform:translateZ(27.46px) rotateY(57.58deg)}37.5%{transform:translateZ(27.87px) rotateY(48.23deg)}40%{transform:translateZ(28.00px) rotateY(40.37deg)}42.5%{transform:translateZ(27.87px) rotateY(33.72deg)}45%{transform:translateZ(27.46px) rotateY(28.07deg)}47.5%{transform:translateZ(26.79px) rotateY(23.24deg)}50%{transform:translateZ(25.87px) rotateY(19.10deg)}52.5%{transform:translateZ(24.69px) rotateY(15.55deg)}55%{transform:translateZ(23.28px) rotateY(12.51deg)}57.5%{transform:translateZ(21.64px) rotateY(9.92deg)}60%{transform:translateZ(19.80px) rotateY(7.72deg)}62.5%{transform:translateZ(17.76px) rotateY(5.25deg)}65%{transform:translateZ(15.56px) rotateY(3.14deg)}67.5%{transform:translateZ(13.20px) rotateY(1.38deg)}70%{transform:translateZ(10.72px) rotateY(-0.04deg)}72.5%{transform:translateZ(8.13px) rotateY(-1.14deg)}75%{transform:translateZ(5.46px) rotateY(-1.92deg)}77.5%{transform:translateZ(2.74px) rotateY(-2.40deg)}80%{transform:translateZ(0.00px) rotateY(-2.59deg)}82.5%{transform:translateZ(0.00px) rotateY(-2.52deg)}85%{transform:translateZ(0.00px) rotateY(-2.31deg)}87.5%{transform:translateZ(0.00px) rotateY(-2.02deg)}90%{transform:translateZ(0.00px) rotateY(-1.67deg)}92.5%{transform:translateZ(0.00px) rotateY(-1.27deg)}95%{transform:translateZ(0.00px) rotateY(-0.85deg)}97.5%{transform:translateZ(0.00px) rotateY(-0.42deg)}100%{transform:translateZ(0.00px) rotateY(0.00deg)}}",
    ".px-flip .px-plq{margin:0;backface-visibility:hidden;-webkit-backface-visibility:hidden}.px-flip .px-plq.gold,.px-flip .px-plq.gold:active{transform:rotateY(0deg)}",
    ".px-plq.silver,.px-flip .px-plq.silver:active{position:absolute;inset:0;transform:rotateY(180deg)}",
    ".px-flip .px-flipin{display:grid}.px-flip .px-flipin>.px-plq{grid-area:1/1;display:flex;flex-direction:column}.px-flip .px-flipin>.px-plq.silver,.px-flip .px-flipin>.px-plq.silver:active{position:relative;inset:auto}.px-flip .px-plq>.px-plq-in,.px-flip .px-plq>.px-svin{flex:1}.px-flip .px-plq-in{display:flex;flex-direction:column;justify-content:center}",
    ".px-motto{position:relative;display:block;width:100%;margin:12px 0 -3px;padding:9px 6px 0;border:0;background:none;cursor:pointer;font-family:inherit;-webkit-tap-highlight-color:transparent}",
    ".px-motto::before{content:'';position:absolute;left:8%;right:8%;top:0;height:1px;background:linear-gradient(90deg,transparent,rgba(40,48,56,.42) 18%,rgba(40,48,56,.42) 82%,transparent)}",
    ".px-motto::after{content:'';position:absolute;left:8%;right:8%;top:1px;height:1px;background:linear-gradient(90deg,transparent,rgba(255,255,255,.95) 18%,rgba(255,255,255,.95) 82%,transparent)}",
    ".px-motto span{display:inline-block;max-width:100%;font-size:13.5px;font-weight:800;letter-spacing:2.4px;line-height:1.45;word-break:keep-all;color:rgba(52,60,68,.72);text-shadow:0 1px 0 rgba(255,255,255,.95),0 -1px 0 rgba(10,14,18,.32)}",
    ".px-motto.empty span{font-size:12px;font-weight:700;letter-spacing:1.2px;color:rgba(52,60,68,.42);text-shadow:0 1px 0 rgba(255,255,255,.9)}",
    ".px-motto.carve span{animation:mtcv 1.1s cubic-bezier(.5,0,.3,1) .5s both}",
    "@keyframes mtcv{0%{clip-path:inset(0 100% 0 0);-webkit-clip-path:inset(0 100% 0 0)}100%{clip-path:inset(0 0 0 0);-webkit-clip-path:inset(0 0 0 0)}}",
    ".px-mtprev{margin:14px 0 4px;padding:16px 14px;border-radius:12px;text-align:center;background:linear-gradient(158deg,#c9cfd5 0%,#ffffff 30%,#dde2e6 60%,#f4f6f8 100%);box-shadow:inset 0 0 0 1px rgba(40,48,56,.18)}.px-mtprev span{font-family:'AppleMyungjo','Nanum Myeongjo','Noto Serif KR','Batang',serif;font-size:15px;font-weight:800;letter-spacing:2.4px;color:rgba(52,60,68,.72);text-shadow:0 1px 0 #fff,0 -1px 0 rgba(10,14,18,.3);word-break:keep-all}",
    "@media (prefers-reduced-motion: reduce){.px-motto.carve span{animation:none!important}}",
    ".px-plq.silver{background:linear-gradient(158deg,#5d666f 0%,#c9cfd5 7%,#ffffff 12.5%,#eef1f4 15%,#9ea7b0 24%,#dde2e6 36%,#ffffff 44%,#8a949e 52%,#c2c9cf 63%,#ffffff 74%,#e6eaee 80%,#7b858f 92%,#4f5861 100%);box-shadow:0 1px 1px rgba(0,0,0,.2),0 14px 28px -10px rgba(30,38,48,.5),0 30px 50px -26px rgba(0,0,0,.38),inset 0 1px 0 #fff,inset 0 -1px 0 rgba(25,30,38,.55),inset 1px 0 0 rgba(255,255,255,.6),inset -1px 0 0 rgba(25,30,38,.3)}",
    ".px-plq.silver .sc{background:radial-gradient(circle at 34% 28%,#fff 0,#f1f4f6 22%,#a9b2bb 58%,#4c555e 100%);box-shadow:0 1px 1.5px rgba(15,20,25,.5),0 0 0 .5px rgba(15,20,25,.4),inset 0 -.5px 0 rgba(0,0,0,.25)}",
    ".px-svin{position:relative;z-index:1;height:100%;box-sizing:border-box;border-radius:7px;padding:17px 22px 15px;text-align:center;color:#1f252b;display:flex;flex-direction:column;align-items:center;font-family:'AppleMyungjo','Nanum Myeongjo','Noto Serif KR','Batang',serif;background:linear-gradient(180deg,rgba(255,255,255,.75) 0%,rgba(255,255,255,0) 34%,rgba(255,255,255,0) 66%,rgba(255,255,255,.45) 100%),repeating-linear-gradient(90deg,rgba(255,255,255,.5) 0 1px,rgba(120,130,140,.07) 1px 2px,rgba(255,255,255,0) 2px 3px),linear-gradient(172deg,#fbfcfd 0%,#eceff2 26%,#dfe3e7 48%,#e9ecef 62%,#f6f7f9 84%,#e2e6e9 100%);box-shadow:inset 0 0 0 1px rgba(55,64,74,.55),inset 0 0 0 3px rgba(255,255,255,.75),inset 0 0 0 4px rgba(55,64,74,.22),inset 0 4px 9px rgba(40,48,58,.14),inset 0 -2px 5px rgba(255,255,255,.7)}",
    ".px-svin small{display:flex;align-items:center;justify-content:center;gap:10px;font-size:14px;letter-spacing:5px;font-weight:800;color:#2a3138;opacity:.9;margin-bottom:12px;text-shadow:0 1px 0 #fff,0 -.5px 0 rgba(0,0,0,.12)}.px-svin small::before,.px-svin small::after{content:'';width:34px;height:1px;background:linear-gradient(90deg,transparent,rgba(30,38,46,.6))}.px-svin small::after{transform:scaleX(-1)}",
    ".px-svin .svb{flex:1;width:100%;display:flex;flex-direction:column;align-items:center;justify-content:center}",
    ".px-svin .gw{margin:0;font-size:20px;font-weight:800;letter-spacing:-.2px;line-height:1.3;word-break:keep-all;text-shadow:0 1px 0 #fff,0 -.5px 0 rgba(0,0,0,.15)}.px-svin .gd{display:block;font-size:12.5px;font-weight:700;letter-spacing:.6px;color:#434c56;margin-top:4px;text-shadow:0 1px 0 #fff}",
    ".px-svin .gbar{position:relative;width:100%;height:6px;border-radius:3px;margin:12px 0 8px;background:linear-gradient(180deg,#bfc6cd,#e6e9ec);box-shadow:inset 0 1px 1.5px rgba(20,26,32,.4),0 1px 0 #fff;overflow:hidden}.px-svin .gbar i{position:relative;display:block;height:100%;border-radius:3px;background:linear-gradient(180deg,#6c7681 0%,#3a424b 45%,#1e242a 55%,#3d454e 100%);box-shadow:inset 0 .5px 0 rgba(255,255,255,.55)}",
    ".px-svin .gs{display:block;font-size:12px;font-weight:700;color:#2f363e;letter-spacing:.2px;text-shadow:0 1px 0 rgba(255,255,255,.9)}.px-svin .gy{display:block;margin-top:6px;font-size:12.5px;font-style:normal;color:#4e5862;max-width:100%;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;text-shadow:0 1px 0 #fff}",
    ".px-svin .gl0{margin:0 0 5px;font-size:18px;font-weight:800;text-shadow:0 1px 0 #fff,0 -.5px 0 rgba(0,0,0,.15)}.px-svin .gl0s{font-size:12px;line-height:1.6;color:#46505a;text-shadow:0 1px 0 #fff}",
    ".px-gbtn{margin-top:11px;padding:9px 18px;border:0;border-radius:999px;font:700 13px/1 -apple-system,BlinkMacSystemFont,'Pretendard',sans-serif;letter-spacing:.2px;color:#fff;background:linear-gradient(180deg,#5b6570 0%,#2a3138 52%,#1b2026 100%);box-shadow:inset 0 1px 0 rgba(255,255,255,.35),inset 0 0 0 1px rgba(0,0,0,.35),0 3px 8px -2px rgba(15,20,25,.45);cursor:pointer}",
    ".px-svedit{position:absolute;right:12px;top:14px;z-index:4;padding:3px 9px;border:0;border-radius:999px;background:linear-gradient(180deg,#ffffff,#e4e8ec);box-shadow:inset 0 0 0 1px rgba(55,64,74,.35),0 1px 1px rgba(0,0,0,.08);font:700 11px/1.4 -apple-system,BlinkMacSystemFont,sans-serif;color:#2f363e;cursor:pointer}",
    ".px-plq.silver .sv1{position:absolute;top:-30%;bottom:-30%;left:0;width:13%;z-index:3;pointer-events:none;opacity:0;transform:translateX(-120%) skewX(-20deg);will-change:transform;background:linear-gradient(90deg,rgba(255,255,255,0) 0%,rgba(255,255,255,.18) 25%,rgba(255,255,255,.85) 44%,#fff 50%,rgba(255,255,255,.85) 56%,rgba(255,255,255,.18) 75%,rgba(255,255,255,0) 100%)}",
    ".px-plq.silver.shine .sv1{animation:svsh 1.05s cubic-bezier(.7,0,.9,.4) 1.05s both}",
    "@keyframes svsh{0%{transform:translateX(-120%) skewX(-20deg);opacity:0}6%{opacity:1}100%{transform:translateX(900%) skewX(-20deg);opacity:1}}",
    ".px-sm{display:flex;gap:10px;align-items:center;margin:16px 0 7px}.px-sm b{flex:none;width:30px;height:30px;border-radius:9px;display:flex;align-items:center;justify-content:center;font-size:15px;font-weight:900;color:#fff;background:linear-gradient(180deg,#6b7580,#2f363e)}.px-sm span{display:block;font-size:11px;font-weight:700;letter-spacing:.3px;color:var(--text3)}.px-sm label{display:block;font-size:15px;font-weight:700;color:var(--text)}",
    ".px-glchips{display:flex;flex-wrap:wrap;gap:6px;margin-top:8px}.px-glchips button{border:0;border-radius:999px;padding:6px 11px;font:600 12.5px/1.2 inherit;background:var(--fill);color:var(--text2);cursor:pointer}",
    ".px-glchk{margin:16px 0 4px;padding:12px 14px;border-radius:12px;background:var(--fill);font-size:13.5px;line-height:1.6;color:var(--text2);word-break:keep-all}.px-glchk b{color:var(--text)}.px-glchk .ok{color:var(--good,#18a058);font-weight:700}.px-glchk .wn{color:#d97706;font-weight:700}.px-glchk .mut{color:var(--text3)}",
    "#glAmt,#glStart,#glMon,#guAmt{font-size:22px!important}",
    ".px-svedit{width:28px;height:28px;padding:0!important;top:12px!important;right:13px!important;border-radius:50%!important;display:flex;align-items:center;justify-content:center;font-size:14px!important;line-height:1!important}.px-svedit.px-svupd{right:auto!important;left:13px;font-size:17px!important;font-weight:600!important}",
    ".px-glfix{display:block;margin-top:8px;border:0;border-radius:10px;padding:8px 12px;font:700 13px/1.2 inherit;background:var(--accent-soft);color:var(--accent-ink);cursor:pointer}",
    "@media (prefers-reduced-motion: reduce){.px-flip .px-flipin{animation:none!important;transition:none}.px-plq.silver .sv1{animation:none!important;opacity:0}}",
    ".qt-pin{position:absolute;top:2px;right:2px;z-index:2;width:44px;height:44px;border:0;background:none;padding:0;display:flex;align-items:center;justify-content:center;-webkit-tap-highlight-color:transparent;cursor:pointer}.qt-pin svg{width:28px;height:28px;opacity:.42;filter:saturate(.55) drop-shadow(1px 2px 1px rgba(70,45,5,.25));transform:rotate(58deg) translate(2px,1px);transition:opacity .2s,filter .2s,transform .3s cubic-bezier(.3,1.6,.5,1)}.qt-pin.on svg{opacity:1;filter:drop-shadow(2px 3px 2px rgba(70,45,5,.45));transform:rotate(-18deg) translateY(-1px)}" +
    ".px-plq-in{position:relative;z-index:1;border-radius:7px;padding:17px 22px 15px;text-align:center;color:#3d2905;font-family:'AppleMyungjo','Nanum Myeongjo','Noto Serif KR','Batang',serif;background:repeating-linear-gradient(90deg,rgba(255,255,255,.045) 0 1px,rgba(70,45,5,.035) 1px 2px,transparent 2px 3px),linear-gradient(178deg,#e9d08f 0%,#d8b66b 40%,#e6ca86 62%,#c9a456 100%);box-shadow:inset 0 0 0 1px rgba(78,51,8,.62),inset 0 0 0 3px rgba(255,242,204,.42),inset 0 0 0 4px rgba(78,51,8,.32),inset 0 4px 9px rgba(62,40,4,.26),inset 0 -2px 5px rgba(255,246,214,.38)}",
    ".px-plq-in small{display:flex;align-items:center;justify-content:center;gap:10px;font-size:14px;letter-spacing:5px;font-weight:800;opacity:.85;margin-bottom:12px;text-shadow:0 1px 0 rgba(255,244,206,.65)}",
    ".px-plq-in small::before,.px-plq-in small::after{content:'';width:34px;height:1px;background:linear-gradient(90deg,transparent,rgba(61,41,5,.6))}.px-plq-in small::after{transform:scaleX(-1)}",
    ".px-plq-in p{margin:0;height:80px;overflow:hidden;display:flex;align-items:center;justify-content:center;font-size:16px;line-height:1.65;font-weight:700;letter-spacing:-.2px;word-break:keep-all;text-shadow:0 1px 0 rgba(255,246,216,.7),0 -.5px 0 rgba(58,37,3,.3)}.px-plq-in p .qt{display:block;width:100%;text-align:center;text-wrap:balance}.px-plq-in p .qc{display:inline-block;text-wrap:balance}",
    ".px-plq-in .orn{display:block;width:7px;height:7px;margin:11px auto 8px;transform:rotate(45deg);background:linear-gradient(135deg,#f4e2a6,#9b7428);box-shadow:0 0 0 1px rgba(78,51,8,.45),-16px 16px 0 -2.5px rgba(78,51,8,.35),16px -16px 0 -2.5px rgba(78,51,8,.35)}",
    ".px-plq-in b{display:block;font-size:13px;letter-spacing:1.5px;text-shadow:0 1px 0 rgba(255,244,206,.65)}.px-plq-in em{display:block;height:15px;line-height:15px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-style:normal;font-size:11px;opacity:.68;margin-top:2px;letter-spacing:.3px}",
    ".px-plq .sc{position:absolute;z-index:2;width:8px;height:8px;border-radius:50%;background:radial-gradient(circle at 34% 30%,#fff7d6 0,#e2c37a 30%,#9a7228 66%,#4f3507 100%);box-shadow:0 1px 1.5px rgba(40,25,2,.45),0 0 0 .5px rgba(40,25,2,.35)}",
    ".px-plq .sc:nth-child(1){left:6px;top:6px}.px-plq .sc:nth-child(2){right:6px;top:6px}.px-plq .sc:nth-child(3){left:6px;bottom:6px}.px-plq .sc:nth-child(4){right:6px;bottom:6px}",
    ".px-plq .gl,.px-plq .sw{position:absolute;top:0;bottom:0;left:0;z-index:3;pointer-events:none;will-change:transform}",
    ".px-plq .gl{width:300%;background:linear-gradient(105deg,transparent 38%,rgba(255,250,228,.10) 45%,rgba(255,252,236,.22) 50%,rgba(255,250,228,.10) 55%,transparent 62%);mix-blend-mode:soft-light;animation:plqidle 11s ease-in-out infinite alternate}",
    "@keyframes plqidle{from{transform:translateX(-62%)}to{transform:translateX(-4%)}}",
    ".px-plq .sw{width:220%;opacity:0;background:linear-gradient(108deg,transparent 30%,rgba(255,249,226,.0) 37%,rgba(255,250,232,.42) 46%,rgba(255,252,240,.6) 50%,rgba(255,250,232,.42) 54%,rgba(255,249,226,0) 63%,transparent 70%);mix-blend-mode:overlay;filter:blur(6px);transform:translateX(-75%)}",
    ".px-plq.shine .sw{animation:plqsw 2.3s cubic-bezier(.35,0,.15,1) both}@keyframes plqsw{0%{opacity:0;transform:translateX(-75%)}22%{opacity:1}78%{opacity:1}100%{opacity:0;transform:translateX(30%)}}",
    ".px-plq.shine .px-plq-in{animation:plqlift 2.3s ease-in-out both}@keyframes plqlift{0%,100%{filter:none}50%{filter:brightness(1.035)}}",
    ".px-plq.shine .px-plq-in>p,.px-plq.shine .px-plq-in>.orn,.px-plq.shine .px-plq-in>b,.px-plq.shine .px-plq-in>em{animation:plqtx .9s cubic-bezier(.25,.8,.25,1) both}.px-plq.shine .px-plq-in>.orn{animation-name:plqorn;animation-delay:.08s}.px-plq.shine .px-plq-in>b{animation-delay:.14s}.px-plq.shine .px-plq-in>em{animation-delay:.2s}",
    "@keyframes plqtx{from{opacity:0;transform:translateY(3px)}to{opacity:1;transform:none}}@keyframes plqorn{from{opacity:0;transform:translateY(3px) rotate(45deg)}to{opacity:1;transform:rotate(45deg)}}",
    "@media (prefers-reduced-motion: reduce){.px-plq .gl,.px-plq.shine .sw,.px-plq.shine .px-plq-in,.px-plq.shine .px-plq-in>*{animation:none!important}}",
    "#ppguide{position:fixed;left:10px;right:10px;bottom:var(--gdb,96px);z-index:40;display:flex;align-items:flex-end;gap:6px;max-width:500px;margin:0 auto;animation:gdin .35s cubic-bezier(.2,.8,.2,1) backwards;transition:opacity .2s,visibility .2s}#ppguide.hide{opacity:0;visibility:hidden;pointer-events:none}",
    "@keyframes gdin{from{opacity:0;transform:translateY(12px)}to{opacity:1;transform:none}}",
    ".gd-dog{font-size:34px;line-height:1;filter:drop-shadow(0 3px 4px rgba(0,0,0,.2));animation:gddog 2.4s ease-in-out infinite}@keyframes gddog{0%,100%{transform:rotate(-6deg)}50%{transform:rotate(6deg) translateY(-2px)}}",
    ".gd-box{flex:1;min-width:0;background:var(--card);color:var(--text);border-radius:18px 18px 18px 6px;padding:11px 14px 12px;box-shadow:0 10px 30px rgba(0,0,0,.18),0 0 0 1px var(--line, rgba(0,0,0,.06))}",
    ".gd-top{display:flex;justify-content:space-between;align-items:center;margin:-2px -6px 2px 0}.gd-top small{font-size:11.5px;font-weight:700;color:var(--accent)}.gd-x{border:0;background:none;color:var(--text2);font-size:15px;min-width:32px;min-height:28px}",
    ".gd-box b{display:block;font-size:15.5px;line-height:1.35}.gd-box p{margin:4px 0 0;font-size:13.5px;line-height:1.5;color:var(--text2)}.gd-box em{font-style:normal;font-weight:700;color:var(--accent)}",
    ".gd-btns{display:flex;gap:8px;justify-content:flex-end;margin-top:8px}.gd-btns button{border:0;border-radius:12px;font-weight:700;font-size:13.5px;min-height:36px;padding:0 14px}.gd-go{background:var(--accent);color:#fff}.gd-skip{background:none;color:var(--text2);padding:0 4px!important;font-weight:600!important}",
    "#ppguide.cheer .gd-box{background:var(--accent);color:#fff}#ppguide.cheer .gd-top small,#ppguide.cheer .gd-x{color:rgba(255,255,255,.8)}#ppguide.cheer .gd-dog{animation:gdhop .5s ease 2}@keyframes gdhop{50%{transform:translateY(-10px) rotate(-8deg)}}",
    ".gd-spot{outline:3px solid var(--accent)!important;outline-offset:3px;animation:gdpulse 1.3s ease-in-out infinite;position:relative;z-index:2}@keyframes gdpulse{0%,100%{outline-color:var(--accent)}50%{outline-color:transparent}}",
    "nav#tabs .gd-spot{outline-offset:-2px;border-radius:999px}",
    "@media (prefers-reduced-motion: reduce){#ppguide,.gd-dog,.gd-spot{animation:none!important}}",
    ".px-ntb .px-h{flex-wrap:wrap}.px-ntb .px-h small{flex-basis:100%;font-size:12.5px;color:var(--text2)}.px-ntrow{display:flex;align-items:center;gap:8px;padding:9px 0;border-top:1px solid var(--line, #f0f1f3)}.px-ntrow>span{flex:1;min-width:0;display:flex;flex-direction:column}.px-ntrow>span small{font-size:12px;color:var(--text2);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.px-ntrow .px-ntx{background:none!important;color:var(--text2)!important;min-width:36px}.px-ntk{display:flex;gap:8px;align-items:center;background:var(--bg);border-radius:12px;padding:8px 8px 8px 12px;margin:6px 0}.px-ntk code{flex:1;min-width:0;font-size:13px;word-break:break-all;user-select:all}.px-tg span small{display:block;font-weight:500;font-size:12px;color:var(--text2);margin-top:2px}.px-ntd{margin:12px 0;border-radius:12px;background:var(--bg);padding:10px 12px}.px-ntd summary{font-weight:700;font-size:14px;cursor:pointer}.px-ntd ol{margin:8px 0 4px 18px;padding:0;font-size:13px;line-height:1.6}.px-ntd .px-in{margin-top:8px;width:100%;box-sizing:border-box}",
    ".px-tg{display:flex;justify-content:space-between;align-items:center;padding:12px 0;border-bottom:1px solid var(--line, #f0f1f3);font-weight:700}.px-tg input[type=checkbox]{width:22px;height:22px}.px-tg select{font-size:15px;padding:6px 8px;border-radius:10px;border:1.5px solid var(--line, #e5e8eb);background:var(--bg);color:var(--text)}",
    ".px-smrow{display:flex;align-items:center;gap:12px;width:100%;padding:10px 0;border:0;background:none;color:inherit;font:inherit;text-align:left}.px-smrow .ic{font-size:24px;width:40px;height:40px;border-radius:12px;background:var(--fill,#f2f4f6);display:grid;place-items:center;flex:none}.px-smrow .nm{flex:1;min-width:0}.px-smrow .nm b{display:block;font-size:15px;font-weight:800}.px-smrow .nm small{display:block;font-size:12.5px;color:var(--text3);margin-top:1px}.px-smrow .am{font-size:15px;font-weight:800;font-variant-numeric:tabular-nums}",
    ".px-smbar{display:block;height:6px;border-radius:3px;background:var(--fill,#f2f4f6);margin-top:6px;overflow:hidden}.px-smbar i{display:block;height:100%;border-radius:3px;background:var(--accent,#3182f6)}",
    ".px-smarr{margin:0 0 0 19px;padding:2px 0 2px 21px;border-left:2px dashed var(--line2,#d1d6db);font-size:12px;font-weight:700;color:var(--text3)}.px-smside{margin-top:10px;padding:10px 12px;border-radius:12px;background:var(--fill,#f2f4f6);font-size:13px;color:var(--text2)}",
    ".px-more{display:block;width:100%;margin:4px 0 12px;padding:14px;border:0;border-radius:16px;background:var(--card,#fff);color:var(--text2);font-weight:800;font-size:15px;box-shadow:0 1px 2px rgba(0,0,0,.04)}.px-hs>div.more span{opacity:.7}",
    ".px-hs>div{display:flex;align-items:center;gap:6px;padding:7px 0;border-bottom:1px solid var(--line, #f0f1f3)}.px-hs>div span{flex:1;font-weight:700;font-size:14px}.px-hs>div.off span{opacity:.4}.px-hs button{border:0;background:var(--bg);color:var(--text);border-radius:8px;min-width:36px;min-height:34px;font-size:12.5px;font-weight:700}.px-hs button[disabled]{opacity:.3}",
    ".px-steps{background:var(--bg);border-radius:14px;padding:12px 14px;font-size:13.5px;line-height:1.55;margin-bottom:8px}.px-steps ol{margin:6px 0;padding-left:20px}.px-steps li{margin:3px 0}.px-steps code{background:var(--card);border-radius:6px;padding:1px 5px;font-size:12.5px;word-break:break-all}.px-steps small{color:var(--text2)}",
    ".px-pl{display:flex;align-items:center;gap:10px;width:100%;border:0;border-top:1px solid var(--line, #f0f1f3);background:none;color:var(--text);padding:10px 0;text-align:left;font:inherit}.px-pl .d{flex:none;width:72px;font-size:13px;font-weight:700;color:var(--accent)}.px-pl .t{flex:1;min-width:0;font-size:14px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.px-pl b{font-size:14px;font-variant-numeric:tabular-nums}",
    ".px-paybtn{margin-top:8px}.px-pause{margin:14px 0 12px;padding:12px 14px;border-radius:14px;background:var(--fill, #f2f4f6);font-size:14px;line-height:1.6;color:var(--text)}.px-pause b{color:var(--text-strong, var(--text))}.px-pause small{color:var(--text3)}.px-pause p{margin:6px 0 0;font-weight:700;color:var(--accent)}#paySave:disabled{opacity:.55}",
    ".px-fxq{display:flex;gap:12px;align-items:center}.px-fxq .i{flex:none;width:44px;height:44px;border-radius:50%;background:var(--fill, #f2f4f6);display:grid;place-items:center;font-size:22px}.px-fxq b{font-size:16px}.px-fxq small{display:block;margin-top:2px;font-size:12.5px;color:var(--text2);line-height:1.45}.px-fxp{margin:12px 0 10px;font-size:13.5px;font-weight:600;color:var(--accent)}",
    ".px-fxb{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px}.px-fxb button{border:0;border-radius:12px;background:var(--fill, #f2f4f6);color:var(--text-strong, var(--text));font:inherit;font-size:14px;font-weight:700;padding:10px 4px}.px-fxb small{display:block;font-size:11px;font-weight:500;color:var(--text3);margin-top:2px}.px-fxr.done .px-h{margin:0}",
    ".px-pladd{margin-top:8px}.px-fl{font-size:13px;font-weight:700;color:var(--text2);margin:12px 0 6px}.px-fl em{font-style:normal;color:var(--accent);margin-left:6px}.px-plan .px-hint b{color:var(--text-strong, var(--text))}",
    ".px-edit{display:block;margin:4px auto 16px;border:0;background:none;color:var(--text2);font-size:13px;font-weight:700;padding:8px 12px}.px-retrobtn{display:block;width:100%;border:0;border-radius:16px;background:var(--accent-soft);color:var(--accent);font-weight:800;font-size:15px;min-height:50px;margin-bottom:12px}"
  ].join("\n");
  document.head.appendChild(css);
  try { clearTimeout(window.PP_BOOT_T); renderApp(); } catch (e) {}
})();

// 🦮 꼬집이(강아지): 이 앱의 마음. 장난스럽고, 얄밉고, 가끔은 아주아주 귀찮게 짖고 꼬집지만 —
// 속은 다정하고, 돈 앞에서는 신중해요. 큰돈/예산 초과/후회 같은 순간엔 농담을 접고 다정하게 말해요.
(function () {
  function gL(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function sL(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
  function pick(a) { return a[Math.floor(Math.random() * a.length)]; }
  function fill(t, d) { return String(t).replace(/\{(\w+)\}/g, function (_, k) { return d[k] != null ? d[k] : ""; }); }
  function w(n) { return Number(n || 0).toLocaleString("ko-KR") + "원"; }
  var L = {
    spend: [
      "적었어요. 근데 그거… 꼭 필요했어요? 🤨 (대답 안 해도 돼요, 다 알아요)",
      "기록 완료! 물까 말까 고민했는데… 앙! 🐶",
      "{amt} 슝~ 날아갔어요. 잘 가라 내 돈 👋",
      "솔직하게 적은 건 칭찬해요. 쓴 건… 칭찬 못 해요 😏",
      "장부는 거짓말을 안 해요. 저도요 🐶",
      "오늘의 지갑: 살짝 아파요. 많이는 아니고요 🩹",
      "적는 습관은 최고예요. 쓰는 습관은… 같이 고쳐 봐요 🐶"
    ],
    tiny: [
      "{amt}? 티끌인 척하는 거 다 알아요 🐶 티끌 모아 태산이에요",
      "작은 돈도 꼬박꼬박 적는 거, 진짜 부자 습관이에요. (그래도 꼬집 🐶)",
      "{amt}… 귀엽네요. 근데 이런 게 모이면 안 귀여워요 😏"
    ],
    night: ["새벽 {h}시 소비 감지 🦉 내일 아침의 당신이 이 기록을 보게 될 거예요…", "이 시간에 결제라니… 혹시 야식? 🍗 꼬집! 그래도 적은 건 잘했어요"],
    repeatCat: ["오늘 {cat}만 {n}번째예요. 혹시 {cat} 주주세요? 📈", "{cat} {n}번째… 왈! 왈! 왈!! 🐶", "{cat}, 오늘 {n}번 만났네요. 사귀는 사이예요? 😏"],
    many: ["오늘 벌써 {n}번째 기록… 지갑이 숨 좀 쉬고 싶대요 😮‍💨", "{n}번째요?! 오늘 지갑 문 닫습니다 🚪🐶", "저 오늘 목 쉬었어요. {n}번째 짖는 중이에요 🐶"],
    big: ["{amt}, 큰돈이네요. 필요한 곳에 쓴 거라면 잘한 거예요. 이번 주는 제가 옆에서 조금 더 챙길게요 🐶", "큰 결제는 마음도 무거워요. 괜찮아요, 남은 날은 같이 가볍게 가요."],
    over: ["이번 달 생활비 한도를 넘었어요. 혼내려는 거 아니에요 🐶 남은 {d}일, 꼭 필요한 것만 같이 골라 봐요.", "한도는 넘었지만 기록을 멈추지 않은 게 제일 중요해요. 오늘부터 다시 조금씩 줄여 봐요."],
    save: ["오~ {amt} 저금! 캡처해 뒀어요 📸 (진짜 칭찬이에요)", "저금했어요?! 짖으려고 왔는데 꼬리가 먼저 흔들려요 🐶💕", "{amt} 저축 완료. 미래의 당신이 고맙대요 🙇", "이 맛에 꼬집이 해요. 잘했어요 진짜로 🐾"],
    wishadd: ["냉장고에 넣었어요. 근데 진짜 필요해요? 🤨 숙성되면 다시 물어볼 거예요. 끈질기게요.", "넣긴 넣었는데… 제가 냉장고 앞에서 지키고 있을게요 🐕🧊", "좋아요, 일단 식혀요. 뜨거울 때 사면 대부분 후회해요 🧊"],
    ping: ["또 생각났어요? {n}번째… 이 정도면 짝사랑이에요 💭", "{n}번째 ‘갖고 싶어요’ 접수. 꼬집이는 아직 의심 중이에요 🤨", "진심인가 봐요. 숙성 끝나면 제가 제일 먼저 알려 줄게요 🔔"],
    gaveup: ["놓아줬어요. 쉽지 않았을 텐데, 진짜 멋져요 🍃", "지갑을 지켰어요. 오늘은 짖는 대신 쓰담쓰담 받을게요 🐶✋"],
    del: ["증거 인멸 시도 감지 🕵️ …농담이에요. 틀린 기록은 지우는 게 맞아요.", "지웠어요. 장부는 정확해야 하니까요. (아깝게 쓴 걸 지운 건 아니죠? 😏)"],
    hi: ["또 왔네요? 오늘은 돈 안 쓴 거죠? 🐶", "출석 체크! 지갑 상태 점검하러 왔어요 🐶", "왔어요? 오늘도 옆에서 꼬집을게요. 애정이에요 🐶", "안녕하세요, 당신의 얄미운 가계부 강아지 꼬집이예요 🐶"],
    hiZero: ["어제 무지출! 짖을 일이 없어서 심심했어요 🐶", "어제 0원… 저 할 일이 없었어요. 계속 심심하게 해 주세요 😌"],
    payday: ["월급의 {pct}%를 먼저 떼어 뒀어요. 이게 부자들이 하는 순서예요 🐾", "선저축 완료! 남은 돈은 마음 편히 써요. 자유 봉투만큼은 안 짖을게요 🐶"],
    payday0: ["저축 봉투가 좀 얇긴 한데… 0원보단 훨씬 나아요. 다음 달엔 1만 원만 더 🐶"],
    memBad: ["지난 일요일에 {cat} 아까웠다고 했잖아요 🐶 기억력 좋은 강아지예요", "{cat}… 지난주 심사에서 😣 받았던 그거 맞죠? 왈!"],
    memDow: ["{d}요일마다 지갑이 열리는 거 알아요? 오늘이 그 {d}요일이에요 🐶 조심!", "데이터가 말해요: {d}요일이 제일 위험해요. 오늘은 제가 옆에 붙어 있을게요 🐾"],
    memDown: ["요즘 {cat}{ga} 확 줄었어요(주 {a}번 → {b}번). 진짜 칭찬이에요 🐾", "{cat} 줄인 거 다 봤어요. 꼬리 흔드는 중 🐶💕"],
    // 💕 사람/마음에 쓰는 돈은 줄었다고 마냥 칭찬하지 않아요
    memDownLove: ["{cat} 금액이 줄어든 건 좋은데, 사랑은 중요하죠! 멍멍! 🐶💕", "{cat}{ga} 줄었네요. 돈은 아끼되 마음은 아끼지 마요! 멍멍! 💕", "{cat} 비용 다이어트 성공! 근데 사랑까지 다이어트하면 안 돼요, 멍! 🐾"],
    memDownCare: ["{cat}{ga} 줄었어요. 근데 몸은 하나뿐이에요! 필요할 땐 꼭 써요, 멍! 🐶", "{cat} 아낀 건 좋은데, 아플 때 참는 건 절약이 아니에요. 멍멍! 🐾"],
    memBadLove: ["{cat}{ga} 아까웠다고요? 🐶 사랑은 그대로, 가격만 살짝 다듬어 봐요. 멍!", "지난주에 {cat} 아깝다고 했죠? 비싼 곳 말고 좋은 사람한테 집중해요 💕 멍멍!"],
    nag: ["왈! 나 아직 할 말 남았는데? 🐶", "어딜! (바짓가랑이 물기) 끝까지 들어요 🐶", "흥, 무시하기예요? 😤 …알았어요 갈게요"]
  };
  var ESC = function (t) { return String(t).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); };
  var cur = null, T = 0;
  function say(text, o) {
    o = o || {};
    if (!o.kind && !o._w && nagLv() < 3 && Math.random() < (nagLv() === 1 ? 0.6 : 0.3)) return;   // 🌶️ 순한 맛, 보통 맛은 말풍선을 덜 띄워요
    var wq = (window.PP_BOOT || 0) + 5000 - Date.now(), tb = document.getElementById("toast");
    if (wq > 0 || (tb && tb.classList.contains("on"))) { o._w = (o._w || 0) + 1; if (o._w <= 8) setTimeout(function () { say(text, o); }, Math.max(wq, 900)); return; }
    if (document.body.classList.contains("town-open") || document.getElementById("wdcurse") || document.getElementById("paidov") || document.getElementById("frov")) return;
    if (cur) cur.remove(); clearTimeout(T);
    var el = document.createElement("div"); el.className = "kkj" + (o.kind ? " kind" : "") + (o.pinch ? " pinch" : "");
    el.setAttribute("role", "status"); el.setAttribute("aria-live", "polite");
    el.innerHTML = '<span class="kkj-crab">🦮</span><div class="kkj-b"><b>꼬집이</b>' + ESC(text) + "</div>";
    document.body.appendChild(el); cur = el;
    var nagged = false, life = o.kind ? 6500 : 4600;
    var bye = function () { el.classList.add("bye"); setTimeout(function () { el.remove(); if (cur === el) cur = null; }, 280); };
    el.onclick = function () {
      // 가끔은 아주아주 귀찮게: 닫으려 하면 한 번 더 버텨요 (다정 모드에선 절대 안 그래요)
      if (!o.kind && !nagged && Math.random() < 0.35) { nagged = true; el.querySelector(".kkj-b").lastChild.textContent = pick(L.nag); el.classList.remove("hop"); void el.offsetWidth; el.classList.add("hop"); clearTimeout(T); T = setTimeout(bye, 2200); return; }
      bye();
    };
    if (o.pinch) { var ap = document.getElementById("app"); if (ap) { ap.classList.remove("kkj-shake"); void ap.offsetWidth; ap.classList.add("kkj-shake"); setTimeout(function () { ap.classList.remove("kkj-shake"); }, 500); } try { navigator.vibrate && navigator.vibrate([12, 30, 12]); } catch (e) {} }
    T = setTimeout(bye, life);
  }
  function todayList() { try { return (typeof ENTRIES !== "undefined" ? ENTRIES : []).filter(function (e) { return e.key === TODAY && !e.fixed && !e.isFixed && e.cat !== "고정"; }); } catch (e) { return []; } }
  function overBudget() { var s = window.PP_LAST_S; return s && s.budget && s.avail > 0 && s.variable > s.avail ? s : null; }
  function onceDay(k) { var d = typeof TODAY !== "undefined" ? TODAY : ""; if (gL("pp-kkj-" + k) === d) return false; sL("pp-kkj-" + k, d); return true; }
  var LOVE_CAT = /데이트|연애|애인|커플|선물|사람|경조사|가족|부모|효도|친구|모임|축의|조의|기념일/, CARE_CAT = /건강|병원|의료|약국|약|치과|운동|헬스|필라테스|요가/;
  function ga(w) { var c = String(w).charCodeAt(String(w).length - 1) - 0xac00; return c >= 0 && c <= 11171 && c % 28 ? "이" : "가"; }
  function mem() { try { return window.ppMemory ? ppMemory() : null; } catch (e) { return null; } }
  function spend(d) {
    var amt = Number(d.amt) || 0, cat = d.cat || "기타", h = new Date().getHours(), T0 = todayList(), n = T0.length, nc = T0.filter(function (e) { return e.cat === cat; }).length, s = overBudget(), dd = { amt: w(amt), cat: cat, n: n, h: h };
    if (s && onceDay("over")) return say(fill(pick(L.over), { d: Math.max(1, s.remainDays || 1) }), { kind: true });
    if (amt >= 100000) return say(fill(pick(L.big), dd), { kind: true });
    var M = mem(); if (M && M.badCats.indexOf(cat) >= 0 && onceDay("mb-" + cat)) return LOVE_CAT.test(cat) ? say(fill(pick(L.memBadLove), Object.assign({ ga: ga(cat) }, dd)), { kind: true }) : say(fill(pick(L.memBad), dd), { pinch: true });
    if (h < 5) return say(fill(pick(L.night), dd), { pinch: true });
    if (nc >= 3) return say(fill(pick(L.repeatCat), { cat: cat, n: nc }), { pinch: true });
    if (n >= 5) return say(fill(pick(L.many), dd), { pinch: n % 2 === 1 });
    if (amt < 2000) return Math.random() < 0.7 ? say(fill(pick(L.tiny), dd)) : null;
    if (Math.random() < 0.55) say(fill(pick(L.spend), dd), { pinch: Math.random() < 0.25 });
  }
  window.pinchSay = function (ctx, d) {
    d = d || {};
    if (window.ppOff && window.ppOff() && !/^(save|payday|gaveup)$/.test(ctx)) return;   // 😴 꼬집이 휴무일
    setTimeout(function () {
      try {
        if (ctx === "text") return say(d.text, { pinch: true });
        if (ctx === "spend") return spend(d);
        if (ctx === "payday") return say(fill(pick(d.pct >= 10 ? L.payday : L.payday0), { pct: d.pct }), { kind: true });
        if (ctx === "save") return say(fill(pick(L.save), { amt: w(d.amt) }), { kind: true });
        if (ctx === "ping") return say(fill(pick(L.ping), { n: d.n || 1 }), { pinch: (d.n || 1) >= 3 });
        if (L[ctx]) return say(fill(pick(L[ctx]), d), { kind: ctx === "gaveup" });
      } catch (e) {}
    }, d.delay != null ? d.delay : 900);
  };
  // 🤝 신중함: 큰 금액은 한 번 더 확인해요 (0 하나 더 붙는 실수 방지)
  window.pinchCareful = function (amt) {
    if (!(amt >= 500000)) return true;
    return confirm(w(amt) + " 맞아요?\n0이 하나 더 붙진 않았나요? 🐶\n\n돈은 소중하니까 한 번만 더 확인할게요.");
  };
  // 👋 하루 한 번 인사 (홈에서만, 다른 안내와 겹치지 않게 늦게)
  setTimeout(function () {
    try {
      if (typeof st === "undefined" || st.tab !== "home" || document.body.classList.contains("sheet-open") || !onceDay("hi")) return;
      var y = typeof addDays === "function" ? addDays(TODAY, -1) : "", E = typeof ENTRIES !== "undefined" ? ENTRIES : [];
      var yN = E.filter(function (e) { return e.key === y && !e.fixed && !e.isFixed; }).length, s = overBudget();
      var M = mem();
      if (s) say(fill(pick(L.over), { d: Math.max(1, s.remainDays || 1) }), { kind: true });
      else if (M && M.dowHot && Math.random() < 0.7) say(fill(pick(L.memDow), { d: M.dowHot }), { pinch: true });
      else if (M && M.down && Math.random() < 0.6) say(fill(pick(LOVE_CAT.test(M.down[0]) ? L.memDownLove : CARE_CAT.test(M.down[0]) ? L.memDownCare : L.memDown), { cat: M.down[0], ga: ga(M.down[0]), a: M.down[2], b: M.down[3] }), { kind: true });
      else if (E.length && E.some(function (e) { return e.key < TODAY; }) && yN === 0) say(pick(L.hiZero));
      else say(pick(L.hi));
    } catch (e) {}
  }, 5200);
  var css = document.createElement("style");
  css.textContent = [
    ".kkj{position:fixed;left:12px;right:12px;top:calc(env(safe-area-inset-top) + 66px);z-index:60;display:flex;align-items:flex-start;gap:8px;max-width:420px;margin:0 auto;cursor:pointer;animation:kkjin .45s cubic-bezier(.2,1.5,.4,1) both;-webkit-tap-highlight-color:transparent}",
    ".kkj-crab{flex:none;font-size:34px;line-height:1;filter:drop-shadow(0 4px 6px rgba(0,0,0,.2));animation:kkjclaw .5s ease-in-out 3 alternate;transform-origin:50% 80%}",
    ".kkj-b{position:relative;flex:1;min-width:0;background:#fff4e6;color:#4a2a12;border-radius:16px;border-top-left-radius:4px;padding:9px 12px 10px;font-size:14px;font-weight:600;line-height:1.5;word-break:keep-all;box-shadow:0 8px 22px rgba(0,0,0,.16),inset 0 0 0 1.5px #ffd2a8}",
    ".kkj-b b{display:block;font-size:11px;font-weight:900;color:#e0582b;letter-spacing:.5px;margin-bottom:1px}",
    ".kkj.kind .kkj-b{background:#eef6ff;color:#1f3550;box-shadow:0 8px 22px rgba(0,0,0,.14),inset 0 0 0 1.5px #c6defc}.kkj.kind .kkj-b b{color:#3182f6}.kkj.kind .kkj-crab{animation:kkjsoft 1.6s ease-in-out infinite alternate}",
    ".kkj.pinch .kkj-crab{animation:kkjsnap .18s ease-in-out 6 alternate}",
    ".kkj.hop{animation:kkjhop .35s ease}.kkj.bye{animation:kkjout .28s ease forwards}",
    "@keyframes kkjin{from{opacity:0;transform:translateY(-16px) scale(.9)}}@keyframes kkjout{to{opacity:0;transform:translateY(-12px)}}",
    "@keyframes kkjclaw{from{rotate:-6deg;translate:0 0}to{rotate:6deg;translate:0 -4px}}@keyframes kkjsnap{from{rotate:-18deg;scale:1}to{rotate:18deg;scale:1.2}}@keyframes kkjsoft{from{translate:0 0}to{translate:0 -3px}}",
    "@keyframes kkjhop{30%{transform:translateX(-8px)}60%{transform:translateX(8px)}}",
    "#app.kkj-shake{animation:kkjshake .4s ease}@keyframes kkjshake{20%{transform:translateX(-4px) rotate(-.4deg)}40%{transform:translateX(4px) rotate(.4deg)}60%{transform:translateX(-2px)}80%{transform:translateX(2px)}}",
    "@media (prefers-reduced-motion: reduce){.kkj,.kkj-crab,#app.kkj-shake{animation:none!important}}"
  ].join("\n");
  document.head.appendChild(css);
})();
(function () {
  var c = document.createElement("style");
  c.textContent = [
    ".px-pd .px-pdp,.px-tx .px-pdp{font-size:14px;line-height:1.6;color:var(--text2);margin:6px 0 10px;word-break:keep-all}.px-pdp b{color:var(--text)}",
    ".px-pd.due{position:relative;overflow:hidden;background:linear-gradient(160deg,#fff8e1,#ffe9b3);box-shadow:0 0 0 2px #ffd36b inset}.px-pd.due .px-pdp{color:#6b4a00}.px-pd.due b{color:#3d2a00}",
    ".px-pdcoin{position:absolute;right:14px;top:10px;font-size:34px;animation:pdcoin 1.4s ease-in-out infinite alternate}@keyframes pdcoin{to{transform:translateY(-6px) rotate(8deg)}}",
    ".px-pdenv{display:grid;grid-template-columns:repeat(4,1fr);gap:6px;margin:10px 0}.px-pdenv>div{position:relative;border-radius:10px 10px 14px 14px;padding:16px 4px 8px;text-align:center;background:var(--fill);transition:transform .2s,box-shadow .2s}",
    ".px-pdenv>div::before{content:'';position:absolute;left:0;right:0;top:0;height:14px;background:linear-gradient(160deg,transparent 48%,rgba(0,0,0,.08) 50%,transparent 52%),linear-gradient(200deg,transparent 48%,rgba(0,0,0,.08) 50%,transparent 52%);border-radius:10px 10px 0 0}",
    ".px-pdenv i{display:block;font-style:normal;font-size:22px}.px-pdenv small{display:block;font-size:11.5px;color:var(--text2);font-weight:700}.px-pdenv b{display:block;font-size:13.5px;margin-top:2px;font-variant-numeric:tabular-nums}",
    ".px-pdenv>div.on{background:var(--accent-soft);box-shadow:0 0 0 2px var(--accent) inset;transform:translateY(-3px)}.px-pdenv>div.done{opacity:.85}.px-pdenv>div.done::after{content:'✓';position:absolute;right:6px;top:2px;font-size:12px;color:var(--good);font-weight:900}",
    ".px-pdenv.sm>div{padding:12px 2px 6px}.px-pdenv.sm i{font-size:18px}",
    ".px-pdpile{text-align:center;margin:4px 0 6px}.px-pdpile small{display:block;font-size:12px;color:var(--text3)}.px-pdpile b{display:block;font-size:28px;font-weight:900;letter-spacing:-1px;font-variant-numeric:tabular-nums}.px-pdpile b.neg{color:var(--bad)}.px-pdpile span{font-size:12px;color:var(--text3)}",
    ".px-pdmsg{font-size:14px;line-height:1.6;color:var(--text2);background:var(--fill);border-radius:12px;padding:10px 12px;margin:8px 0;word-break:keep-all}.px-pdmsg b{color:var(--text)}",
    ".px-pdamt{display:flex;gap:8px;align-items:center;margin:10px 0 6px}.px-pdamt input{flex:1;min-width:0;height:50px;border:0;border-radius:14px;background:var(--fill);color:var(--text);text-align:center;font-size:20px;font-weight:800;font-family:inherit}.px-pdamt button{flex:none;height:50px;padding:0 14px;border:0;border-radius:14px;background:var(--fill);color:var(--text);font-weight:800;font-family:inherit}",
    ".px-pdchips{display:flex;flex-wrap:wrap;gap:6px;margin:6px 0}.px-pdchips button{border:0;border-radius:999px;padding:8px 12px;background:var(--accent-soft);color:var(--accent);font-weight:800;font-size:13px;font-family:inherit}.px-pdchips button.on{background:var(--accent);color:#fff}",
    ".px-pdwarn{font-size:13px;color:var(--bad);font-weight:700;margin:4px 0}.px-pdprev{font-size:14px;color:var(--text);background:var(--accent-soft,var(--fill));border-radius:12px;padding:10px 12px;margin:-4px 0 6px}.px-pdprev:empty{display:none}.px-pdprev small{display:block;font-size:12.5px;color:var(--text2);margin-top:2px}.px-pdchk{display:flex;gap:8px;align-items:flex-start;font-size:13.5px;line-height:1.5;margin:8px 0;color:var(--text2)}.px-pdchk input{margin-top:3px;flex:none;width:18px;height:18px}",
    ".px-pdnav{display:flex;gap:8px;margin-top:10px}.px-pdnav>*{flex:1}.px-pdnav .px-ghost{flex:0 0 32%}",
    ".px-pdfly{position:fixed;z-index:9300;font-style:normal;font-size:22px;pointer-events:none;animation:pdfly .65s cubic-bezier(.5,0,.6,1) forwards}@keyframes pdfly{to{transform:translate(var(--dx),var(--dy)) scale(.5);opacity:.2}}",
    ".px-efrow{display:flex;gap:14px;align-items:stretch;margin-top:8px}.px-eftank{position:relative;flex:none;width:86px;height:112px;border-radius:10px 10px 16px 16px;background:linear-gradient(90deg,rgba(255,255,255,.5),rgba(255,255,255,.1) 30%,rgba(255,255,255,.35));box-shadow:inset 0 0 0 2.5px #9fc3e0,inset 0 -6px 0 rgba(90,140,190,.12);overflow:hidden;background-color:#eef6fc}",
    ".px-efw{position:absolute;left:0;right:0;bottom:0;background:linear-gradient(180deg,#7cc4f5,#3b8fd9);transition:height 1.2s cubic-bezier(.2,.8,.2,1)}.px-efw .wvb{position:absolute;left:0;right:0;top:-9px;height:11px;overflow:hidden;animation:efbob 3.4s ease-in-out infinite alternate}.px-efw .wvb svg{display:block;width:200%;height:100%;animation:efwave 3.6s linear infinite}.px-efw .w1 path{fill:#7cc4f5}.px-efw .w2{top:-11px;height:13px;animation-duration:4.6s;animation-delay:-1.7s}.px-efw .w2 path{fill:#b4e0fb;opacity:.75}.px-efw .w2 svg{animation-duration:6.2s;animation-direction:reverse}",
    "@keyframes efwave{from{transform:translateX(0)}to{transform:translateX(-50%)}}@keyframes efbob{0%{transform:translateY(0)}100%{transform:translateY(1.6px)}}.px-effish{position:absolute;left:30%;bottom:12%;font-size:16px;animation:effish 5s ease-in-out infinite}@keyframes effish{50%{transform:translateX(26px) scaleX(-1)}}",
    ".px-eftank em{position:absolute;left:0;right:0;border-top:1.5px dashed rgba(60,110,160,.45);font-style:normal;font-size:11px;color:#3e6b92;text-align:right;padding-right:3px;line-height:1.2;font-weight:700}",
    ".px-efio{display:flex;gap:8px;margin-top:14px}.px-efadd{flex:1;padding:13px 10px;border:0;border-radius:14px;background:var(--accent,#3182f6);color:#fff;font:inherit;font-weight:800;font-size:15px}.px-efadd small{font-weight:600;opacity:.8;font-size:12px;margin-left:4px}.px-eflog{padding:13px 14px;border:0;border-radius:14px;background:var(--fill,#f2f4f6);color:var(--text2);font:inherit;font-weight:700;font-size:14px}.px-eflist{margin-top:12px}",
    ".px-efinfo{flex:1;min-width:0}.px-effish{display:none}.px-efinfo>b{display:block;font-size:22px;font-weight:900;letter-spacing:-.5px}.px-efinfo>small{display:block;font-size:12px;color:var(--text3)}.px-efinfo p{font-size:13px;line-height:1.55;color:var(--text2);margin:6px 0 0;word-break:keep-all}.px-efinfo p b{color:var(--text)}",
    ".px-efreset{margin-top:18px;padding-top:14px;border-top:1px solid var(--line)}.px-efreset b{font-size:14.5px}.px-efreset p{font-size:12.5px;line-height:1.5;color:var(--text2);margin:4px 0 8px;word-break:keep-all}.px-efreset .px-ghost{color:var(--bad)}.px-efreset .px-ghost.warn{background:var(--bad);color:#fff}",
    ".px-ef.full .px-eftank{box-shadow:inset 0 0 0 2.5px #3b8fd9,0 0 16px rgba(59,143,217,.45)}",
    ".px-eftw{position:relative;flex:none;width:96px;padding:12px 5px 14px}.px-eftw .px-eftank{width:86px;height:118px;border-radius:12px 12px 14px 14px;box-shadow:inset 0 0 0 3px #8fb3d1,inset 6px 0 0 rgba(255,255,255,.35),inset -8px 0 0 rgba(60,110,160,.10)}",
    ".px-efcap{position:absolute;left:12px;right:12px;top:0;height:16px;border-radius:40px 40px 4px 4px;background:linear-gradient(180deg,#d6e6f3,#9fbdd6);box-shadow:inset 0 0 0 2px #8fb3d1;z-index:1}.px-efcap::after{content:'';position:absolute;left:50%;top:-5px;width:14px;height:6px;margin-left:-7px;border-radius:3px 3px 0 0;background:#8fb3d1}",
    ".px-efband{position:absolute;left:0;right:0;height:5px;background:linear-gradient(180deg,rgba(143,179,209,.95),rgba(110,150,185,.8));z-index:2;pointer-events:none}.px-efband::before,.px-efband::after{content:'';position:absolute;top:1px;width:3px;height:3px;border-radius:50%;background:#e9f2fa}.px-efband::before{left:6px}.px-efband::after{right:6px}",
    ".px-eftap{position:absolute;right:-3px;bottom:26px;width:10px;height:6px;border-radius:0 3px 3px 0;background:#8fb3d1;text-decoration:none}.px-eftap::after{content:'';position:absolute;right:0;top:4px;width:4px;height:6px;border-radius:0 0 2px 2px;background:#8fb3d1}",
    ".px-efleg{position:absolute;bottom:0;width:7px;height:16px;background:#8fb3d1;border-radius:0 0 2px 2px}.px-efleg.l{left:16px}.px-efleg.r{right:16px}",
    ".px-efrow .px-eftw{position:relative;flex:none;align-self:flex-start;width:108px;height:172px;padding:0}",
    ".px-eftw .px-eftank{position:absolute;left:10px;top:14px;width:86px;height:112px;border-radius:14px 14px 10px 10px;background-color:#eef6fc;box-shadow:inset 0 0 0 3px #7fa6c6,inset 7px 0 0 rgba(255,255,255,.45),inset -9px 0 0 rgba(60,110,160,.12);z-index:2}",
    ".px-eftw .px-efcap{left:14px;right:auto;width:78px;top:2px;height:17px;border-radius:40px 40px 6px 6px;background:linear-gradient(180deg,#e3eef7,#a9c5dc);box-shadow:inset 0 0 0 2.5px #7fa6c6;z-index:3}.px-eftw .px-efcap::after{top:-5px;width:16px;margin-left:-8px;height:7px;background:#7fa6c6}",
    ".px-eftw .px-efband{height:5px;background:linear-gradient(180deg,#9dbbd4,#7fa6c6)}",
    ".px-eftw .px-efbase{position:absolute;left:5px;top:122px;width:96px;height:8px;border-radius:4px;background:linear-gradient(180deg,#9dbbd4,#6f95b5);z-index:3}",
    ".px-eftw .px-eftap{position:absolute;left:94px;right:auto;top:98px;bottom:auto;width:13px;height:7px;border-radius:0 3px 3px 0;background:linear-gradient(180deg,#a9c5dc,#7fa6c6);z-index:1}.px-eftw .px-eftap::after{display:none}",
    ".px-eftw .px-eftap .vk{position:absolute;left:3px;top:-6px;width:7px;height:4px;border-radius:2px;background:#5f87a8}.px-eftw .px-eftap .vk::after{content:'';position:absolute;left:3px;top:3px;width:2px;height:3px;background:#5f87a8}",
    ".px-eftw .px-eftap .sp{position:absolute;right:0;top:5px;width:6px;height:8px;border-radius:0 0 3px 3px;background:linear-gradient(90deg,#a9c5dc,#7fa6c6)}",
    ".px-eftw .px-efleg{top:128px;bottom:auto;width:7px;height:36px;border-radius:0 0 3px 3px;background:linear-gradient(90deg,#8fb0cb,#6f95b5);z-index:1}.px-eftw .px-efleg.l{left:16px;transform:skewX(4deg)}.px-eftw .px-efleg.r{left:auto;right:18px;transform:skewX(-4deg)}",
    ".px-eftw .px-efbrace{position:absolute;left:20px;right:22px;top:146px;height:4px;border-radius:2px;background:#8fb0cb;z-index:0}",
    ".px-eftw .px-efshadow{position:absolute;left:6px;right:8px;top:162px;height:9px;border-radius:50%;background:radial-gradient(closest-side,rgba(40,70,100,.22),transparent);z-index:0}",
    ".px-ef.full .px-eftw .px-eftank{box-shadow:inset 0 0 0 3px #3b8fd9,0 0 16px rgba(59,143,217,.45)}",
    ".px-eftw .px-eftank em{z-index:3}.px-efman{display:block;margin:2px 0 4px;padding:0;font-size:12.5px}",
    ".px-txrow{display:flex;gap:12px;align-items:center;margin-top:8px}.px-txrow>div:last-child{flex:1;min-width:0}.px-txrow small{display:block;font-size:12px;color:var(--text3);margin-top:5px}",
    ".px-txl{flex:none;display:flex;flex-direction:column;gap:4px;padding:6px 5px;border-radius:12px;background:#232a33}.px-txl i{width:16px;height:16px;border-radius:50%;background:#3a424c}.px-txl.r .r{background:#ff4d4d;box-shadow:0 0 10px #ff4d4d}.px-txl.y .y{background:#ffc93c;box-shadow:0 0 10px #ffc93c}.px-txl.g .g{background:#2ecc71;box-shadow:0 0 10px #2ecc71}",
    ".px-txbar{height:10px;border-radius:6px;background:var(--fill);overflow:hidden}.px-txbar i{display:block;height:100%;border-radius:6px;background:linear-gradient(90deg,#ffc93c,#2ecc71)}",
    ".px-txded{font-size:13.5px;margin:-4px 0 6px;color:var(--text2)}.px-txded b{color:var(--good-ink,var(--good))}.px-txnote{display:block;font-size:11px;line-height:1.5;color:var(--text3)}",
    ".px-svstage{position:relative;height:250px;display:grid;place-items:center;margin:6px 0}.px-svcard{position:relative;width:min(280px,82vw);padding:22px 16px 18px;border-radius:22px;background:var(--card);box-shadow:0 10px 30px rgba(0,0,0,.15),inset 0 0 0 1px var(--line);text-align:center;touch-action:none;user-select:none;-webkit-user-select:none;transition:transform .25s}",
    ".px-svcard i{display:block;font-style:normal;font-size:44px;line-height:1.2}.px-svcard b{display:block;font-size:28px;font-weight:900;margin-top:4px}.px-svcard small{display:block;font-size:14px;color:var(--text2);margin-top:2px;word-break:keep-all}.px-svcard em{display:block;font-style:normal;font-size:12px;color:var(--text3);margin-top:6px}",
    ".px-svrank{position:absolute;left:12px;top:10px;font-size:22px}.px-svcard u{position:absolute;top:14px;text-decoration:none;font-weight:900;font-size:13px;padding:3px 8px;border-radius:8px;opacity:0;transition:opacity .15s}.px-svcard u.l{right:12px;color:#e5484d;border:2px solid #e5484d;rotate:12deg}.px-svcard u.r{left:44px;color:#15b36b;border:2px solid #15b36b;rotate:-12deg}.px-svcard.gl u.l,.px-svcard.gr u.r{opacity:1}",
    ".px-svbtn{display:flex;gap:8px}.px-svbtn button{flex:1;height:52px;border:0;border-radius:14px;font-size:15px;font-weight:800;font-family:inherit;background:var(--fill);color:var(--text)}.px-svbtn button:last-child{background:var(--accent);color:#fff}",
    ".px-svsum>div{display:flex;justify-content:space-between;gap:8px;padding:9px 0;border-bottom:1px solid var(--line);font-size:14.5px}.px-svline{font-size:14.5px;line-height:1.6;background:#fff4e6;color:#4a2a12;border-radius:14px;padding:12px;margin:12px 0;word-break:keep-all}",
    ".px-svdone{font-size:13px;color:var(--text2);text-align:center;margin-top:10px;font-weight:700}.px-primary.sm{margin-top:10px;height:46px;font-size:14.5px}"
  ].join("\n");
  document.head.appendChild(c);
})();

// 🫧 시트 안 내용이 바뀔 때(다음 단계/탭 전환) 높이는 부드럽게, 내용은 살짝 떠오르며
(function () {
  var sh = document.getElementById("sheet"); if (!sh || !window.MutationObserver || !sh.animate) return;
  var calm = false; try { calm = matchMedia("(prefers-reduced-motion: reduce)").matches; } catch (e) {}
  if (calm) return;
  var lastH = 0, wasOpen = false, lastAt = 0, anim = null;
  function measure() { wasOpen = document.body.classList.contains("sheet-open"); lastH = wasOpen ? sh.getBoundingClientRect().height : 0; }
  new MutationObserver(function (ms) {
    var swap = ms.some(function (m) { return m.target === sh && m.type === "childList" && m.addedNodes.length > 1; });
    var open = document.body.classList.contains("sheet-open"), now = Date.now();
    if (swap && open && wasOpen && lastH && now - lastAt > 250 && !sh.classList.contains("drag")) {
      lastAt = now;
      var newH = sh.getBoundingClientRect().height;
      if (anim) try { anim.cancel(); } catch (e) {}
      if (Math.abs(newH - lastH) > 4) {
        sh.style.overflow = "hidden";
        anim = sh.animate([{ height: lastH + "px" }, { height: newH + "px" }], { duration: 380, easing: "cubic-bezier(.32,.72,0,1)" });
        anim.onfinish = anim.oncancel = function () { sh.style.overflow = ""; anim = null; };
      }
      var kids = [].slice.call(sh.children).filter(function (c) { return !c.classList.contains("grab"); }).slice(0, 8);
      kids.forEach(function (c, i) { try { c.animate([{ opacity: 0, transform: "translateY(8px)" }, { opacity: 1, transform: "none" }], { duration: 300, delay: i * 25, easing: "cubic-bezier(.2,.8,.2,1)", fill: "backwards" }); } catch (e) {} });
    }
    requestAnimationFrame(measure);
  }).observe(sh, { childList: true });
  new MutationObserver(function () { requestAnimationFrame(measure); }).observe(document.body, { attributes: true, attributeFilter: ["class"] });
  if (window.ResizeObserver) new ResizeObserver(function () { if (!anim) measure(); }).observe(sh);
})();

// 💧 Liquid Glass 상호작용: 누른 자리에 빛이 맺혀요
(function () {
  var calm = false; try { calm = matchMedia("(prefers-reduced-motion: reduce)").matches; } catch (e) {}
  document.addEventListener("pointerdown", function (ev) {
    var b = ev.target.closest && ev.target.closest(".primary,.px-primary"); if (!b || b.disabled) return;
    var r = b.getBoundingClientRect(); b.style.setProperty("--lx", (ev.clientX - r.left) + "px"); b.style.setProperty("--ly", (ev.clientY - r.top) + "px"); b.classList.add("lit");
    var off = function () { setTimeout(function () { b.classList.remove("lit"); }, 160); document.removeEventListener("pointerup", off, true); document.removeEventListener("pointercancel", off, true); };
    document.addEventListener("pointerup", off, true); document.addEventListener("pointercancel", off, true);
  }, { passive: true, capture: true });
})();
// ✉️ 봉투 디자인
(function () {
  var c = document.createElement("style");
  c.textContent = [
    ".px-pdv-row{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px;margin:6px 0 2px;padding-top:24px}",
    ".pdv{border:0;background:none;padding:0;margin:0;font:inherit;color:inherit;display:flex;flex-direction:column;align-items:center;gap:7px;min-width:0;-webkit-tap-highlight-color:transparent;cursor:pointer}",
    "div.pdv{cursor:default}",
    ".pdv-env{position:relative;display:block;width:100%;aspect-ratio:1.45;perspective:340px;--paper:#f1e3c4;--paper2:#e7d2a8;--paper3:#d9be8c;--seal:#c63d3d;transition:transform .3s cubic-bezier(.2,.8,.2,1)}",
    ".pdv.sav .pdv-env{--seal:#2f6fd6}.pdv.fix .pdv-env{--seal:#6b5b4b}.pdv.live .pdv-env{--seal:#2e9e5b}.pdv.free .pdv-env{--seal:#d94f8a}",
    "@media (prefers-color-scheme: dark){.pdv-env{--paper:#d8c7a3;--paper2:#cbb58b;--paper3:#b59b6c}}",
    ".pdv-back{position:absolute;inset:0;border-radius:5px;background:var(--paper3);box-shadow:0 1px 1.5px rgba(70,45,10,.22),0 8px 14px -8px rgba(70,45,10,.45)}",
    ".pdv-letter{position:absolute;left:9%;right:9%;top:7%;height:86%;z-index:1;border-radius:3px;background:#fffdf6;box-shadow:0 1px 2px rgba(0,0,0,.14);display:flex;justify-content:center;padding-top:4px;",
    "  background-image:repeating-linear-gradient(to bottom,transparent 0 22px,rgba(140,150,170,.22) 22px 23px,transparent 23px 29px);transition:transform .4s cubic-bezier(.2,.8,.2,1)}",
    ".pdv-letter b{font-size:12.5px;font-weight:800;letter-spacing:-.4px;color:#2a2620;white-space:nowrap;font-variant-numeric:tabular-nums;opacity:0;transition:opacity .2s}",
    ".pdv-front{position:absolute;inset:0;z-index:2;border-radius:5px;background:var(--paper2);clip-path:polygon(0 0,50% 54%,100% 0,100% 100%,0 100%)}",
    ".pdv-front::after{content:'';position:absolute;inset:0;border-radius:0 0 5px 5px;background:linear-gradient(to bottom,var(--paper),color-mix(in srgb,var(--paper) 85%,#fff));clip-path:polygon(0 100%,50% 46%,100% 100%)}",
    ".pdv-flap{position:absolute;left:0;right:0;top:0;height:60%;z-index:3;transform-origin:50% 0;border-radius:5px 5px 0 0;background:linear-gradient(to bottom,var(--paper2),var(--paper3));clip-path:polygon(0 0,100% 0,50% 100%);",
    "  transition:transform .4s cubic-bezier(.2,.8,.2,1),z-index 0s .2s}",
    ".pdv-seal{position:absolute;left:50%;top:58%;z-index:4;width:26px;height:26px;margin:-13px 0 0 -13px;border-radius:50%;display:grid;place-items:center;font-style:normal;font-size:12.5px;line-height:1;",
    "  background:radial-gradient(circle at 34% 30%,color-mix(in srgb,var(--seal) 55%,#fff),var(--seal) 58%,color-mix(in srgb,var(--seal) 70%,#000));",
    "  box-shadow:0 1px 2px rgba(0,0,0,.35),inset 0 0 0 2px color-mix(in srgb,var(--seal) 75%,#000),inset 0 0 0 3.5px color-mix(in srgb,var(--seal) 85%,#fff);transition:opacity .2s,transform .3s cubic-bezier(.2,.8,.2,1)}",
    ".pdv.open .pdv-flap{transform:rotateX(180deg);z-index:0}",
    ".pdv.open .pdv-seal{opacity:0;transform:scale(.5)}",
    ".pdv.open .pdv-letter{transform:translateY(-46%)}.pdv.open .pdv-letter b{opacity:1;transition-delay:.12s}",
    "button.pdv:active .pdv-env{transform:scale(.95)}",
    ".pdv-lbl{font-size:12px;font-weight:700;color:var(--text2);text-align:center;line-height:1.3}.pdv-lbl b{display:block;font-size:13.5px;font-weight:800;color:var(--text);font-variant-numeric:tabular-nums}",
    ".px-pdvhint{font-size:12px;color:var(--text3);text-align:center;margin:8px 0 0}",
    ".rit .pdv.on .pdv-env{transform:translateY(-2px)}.rit .pdv.on .pdv-lbl{color:var(--accent)}.rit .pdv.done .pdv-lbl b::after{content:' ✓';color:var(--good);font-size:12px}",
    ".rit .pdv:not(.on) .pdv-env{opacity:.92}",
    "@media (prefers-reduced-motion: reduce){.pdv-flap,.pdv-letter,.pdv-seal,.pdv-env{transition:none}}"
  ].join("\n");
  document.head.appendChild(c);
})();
(function () {
  if (!document.getAnimations) return;
  var MAX = 2, q = 0, GEN = 0, REST = 20000;
  function run() {
    q = 0;
    var vh = window.innerHeight || 800, groups = [];
    document.getAnimations().forEach(function (a) {
      var ef = a.effect, t = ef && ef.target; if (!t || !ef.getTiming || ef.getTiming().iterations !== Infinity) return;
      var g = (t.closest && t.closest(".kkj,.wander,.card,.sheet,.px-flip")) || t, G = null;
      for (var i = 0; i < groups.length; i++) if (groups[i].g === g) { G = groups[i]; break; }
      // 꼬집이와 악마는 먼저, 나머지는 화면 가운데에 가까운 것부터
      if (!G) { var r = g.getBoundingClientRect(); G = { g: g, vis: r.bottom > 0 && r.top < vh && r.width > 0, top: /\b(kkj|wander)\b/.test(g.className) ? -1e6 : Math.abs((r.top + r.bottom) / 2 - vh / 2), a: [] }; groups.push(G); }
      G.a.push(a);
    });
    groups.sort(function (x, y) { return x.top - y.top; });
    var n = 0;
    groups.forEach(function (G) {
      var g = G.g, live = /\b(kkj|wander)\b/.test(g.className || "");
      if (G.vis) { if (g._mvGen !== GEN) { g._mvGen = GEN; g._mvAt = Date.now(); } } else g._mvGen = -1;
      var go = G.vis && n < MAX && (live || Date.now() - (g._mvAt || 0) < REST); if (go) n++;
      G.a.forEach(function (a) { try { if (go && a.playState === "paused") a.play(); else if (!go && a.playState === "running") a.pause(); } catch (e) {} });
    });
  }
  function soon(ms) { if (q) return; q = setTimeout(function () { if (window.requestIdleCallback) requestIdleCallback(run, { timeout: 1200 }); else run(); }, ms || 250); } /* 탭 그린 직후 레이아웃 강제 계산을 쉬는 틈으로 */
  window.addEventListener("scroll", function () { GEN++; soon(200); }, { passive: true });
  document.addEventListener("visibilitychange", function () { GEN++; soon(100); });
  try { new MutationObserver(function () { soon(350); }).observe(document.body, { childList: true, subtree: true }); } catch (e) {}
  setInterval(function () { soon(10); }, 2000);
  soon(800);
  window.ppMotion = run;
})();

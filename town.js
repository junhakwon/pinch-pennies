// 티끌 타운 — Pinch Pennies 미니게임 (부동산 보드게임)
// 길거리마다 땅을 사고 → 같은 색 지역을 모두 모으면 호텔을 세워서, 악마들을 모두 파산시키면 이겨요.
// , 플레이어: 나 🐷 + 악마 AI 2명 또는 3명 (판마다 3인전 / 4인전 선택)
// , 내 자금   = 시작 25만 + 실제로 아낀 돈 (위시에서 놓아준 물건 + 카드 미션으로 모은 돈)
// , 악마 자금 = 시작 25만 + 내가 실제로 쓴 생활비의 10% (살아 있는 악마끼리 나눠 가짐)
// , 주사위   = 무제한 (주사위 벌기 개념은 v186에서 없어졌어요)
// 게임 상태는 이 기기(localStorage "pp-town")에만 저장돼요.
(function () {
  "use strict";
  var APP_VER = "v557"; try { window.PP_VER = APP_VER; } catch (e) {}   // 배포할 때 sw.js 캐시 이름과 같이 올려요
  var KEY = "pp-town", VER = 4, START_CASH = 250000, PAYDAY = 20000, STARTER_ROLLS = 50, FOE_SHARE = 0.1;

  // ── 보드: 7×10 직사각형 둘레 30칸, 0번(왼쪽 위)부터 시계 방향. 모서리 0/6/15/21 ──
  // 땅값 = 아파트 평당 시세(만 원)의 1/1000 (예: 평당 1억 4천 → 14만 원). 2024~2025년 보도 기준 대략값이에요.
  var GROUPS = {
    A: { name: "골목 상권", c: "#a0703f", build: 30000 },
    B: { name: "한옥 마을", c: "#6bb7d6", build: 30000 },
    C: { name: "망원/연남 라인", c: "#d9609e", build: 40000 },
    D: { name: "경기 신도시", c: "#ef8f1f", build: 50000 },
    E: { name: "업무 지구", c: "#d0362b", build: 60000 },
    F: { name: "학군지", c: "#e6b800", build: 70000 },
    G: { name: "핫플 대장", c: "#2e9e6a", build: 80000 },
    H: { name: "한강 부촌", c: "#3f4bb8", build: 100000 }
  };
  var TILES = [
    { t: "go", n: "월급날", e: "💵" },
    { t: "p", n: "문래동", g: "A", py: 3600 },
    { t: "chance", n: "행운 카드", s: "행운", e: "🍀" },
    { t: "p", n: "을지로", g: "A", py: 4200 },
    { t: "bill", n: "카드값 청구서", s: "청구서", e: "🧾" },
    { t: "p", n: "서촌", g: "B", py: 4600 },
    { t: "rest", n: "한강공원", e: "🌳" },
    { t: "p", n: "익선동", g: "B", py: 4900 },
    { t: "p", n: "북촌", g: "B", py: 5000 },
    { t: "chance", n: "행운 카드", s: "행운", e: "🍀" },
    { t: "p", n: "망원동", g: "C", py: 5000 },
    { t: "p", n: "연남동", g: "C", py: 5400 },
    { t: "p", n: "합정동", g: "C", py: 5900 },
    { t: "night", n: "새벽 쇼핑", s: "새벽쇼핑", e: "🌙" },
    { t: "p", n: "광교", g: "D", py: 5600 },
    { t: "jail", n: "장바구니 감옥", s: "감옥", e: "🛒" },
    { t: "p", n: "분당", g: "D", py: 6800 },
    { t: "p", n: "판교", g: "D", py: 7200 },
    { t: "chance", n: "행운 카드", s: "행운", e: "🍀" },
    { t: "p", n: "여의도", g: "E", py: 7600 },
    { t: "p", n: "잠실", g: "E", py: 8200 },
    { t: "bank", n: "적금 은행", s: "은행", e: "🏦" },
    { t: "p", n: "목동", g: "F", py: 6300 },
    { t: "p", n: "도곡동", g: "F", py: 9000 },
    { t: "bill", n: "카드값 청구서", s: "청구서", e: "🧾" },
    { t: "p", n: "대치동", g: "F", py: 9800 },
    { t: "p", n: "성수동", g: "G", py: 8000 },
    { t: "p", n: "한남동", g: "G", py: 11000 },
    { t: "p", n: "반포", g: "H", py: 13000 },
    { t: "p", n: "압구정", g: "H", py: 14000 }
  ];
  TILES.forEach(function (t) { if (t.py) t.p = t.py * 10; });
  // 🗺️ 보드 지도: 칸 배치/땅값/밸런스는 같고 동네 이름/쉼터/뉴스만 바뀌어요
  var BOARDS = {
    seoul: { n: "서울", e: "🏙️", rest: ["한강공원", "🌳"],
      groups: { A: "골목 상권", B: "한옥 마을", C: "망원/연남 라인", D: "경기 신도시", E: "업무 지구", F: "학군지", G: "핫플 대장", H: "한강 부촌" },
      names: ["문래동", "을지로", "서촌", "익선동", "북촌", "망원동", "연남동", "합정동", "광교", "분당", "판교", "여의도", "잠실", "목동", "도곡동", "대치동", "성수동", "한남동", "반포", "압구정"] },
    busan: { n: "부산", e: "🌊", rest: ["태종대", "🌊"],
      groups: { A: "원도심 골목", B: "산복도로 마을", C: "서면 라인", D: "부산 신도시", E: "금융 지구", F: "학군지", G: "바다 핫플", H: "해운대 부촌" },
      names: ["초량동", "영도", "감천마을", "보수동", "남포동", "부산대", "전포동", "서면", "정관", "명지", "기장", "문현동", "센텀시티", "연산동", "동래", "남천동", "송정", "광안리", "해운대", "마린시티"] }
  };
  var CUR_BOARD = "seoul";
  function applyBoard(id) {
    var B = BOARDS[id] || BOARDS.seoul, k = 0; CUR_BOARD = BOARDS[id] ? id : "seoul";
    TILES.forEach(function (t) { if (t.t === "p") t.n = B.names[k++]; else if (t.t === "rest") { t.n = B.rest[0]; t.e = B.rest[1]; } });
    Object.keys(B.groups).forEach(function (g) { GROUPS[g].name = B.groups[g]; });
    try { DEVIL_CARDS.forEach(function (c) { if (c[2] === "apgu") c[1] = TILES[29].n + (/[가-힣]/.test(TILES[29].n.slice(-1)) && (TILES[29].n.slice(-1).charCodeAt(0) - 0xac00) % 28 ? "으로" : "로") + " 출동"; }); } catch (e) {}
    try { EVENTS.forEach(function (ev) { var m = ev.rentMul || ev.priceMul, ks = m ? Object.keys(m) : []; if (ks.length !== 1) return; ev.d = GROUPS[ks[0]].name + (ev.rentMul ? " 이용료 " + m[ks[0]] + "배" : " 땅값 " + Math.round((1 - m[ks[0]]) * 100) + "% 할인"); }); } catch (e) {}
  }
  function restN() { return TILES[6].n; }
  var N = TILES.length, JAIL = 15, BANK = 21, CORNERS = [0, 6, 15, 21];
  // 개발 단계: 0 땅, 1 호텔 (같은 색 지역을 모두 사야 호텔을 지을 수 있어요)
  var LV_NAME = ["땅", "호텔"], HOTEL_COST = 2, HOTEL_RENT = 1.2, MONO_MUL = 1.2, MAINT_FEE = 5000;

  // ── 악마들 (AI 성격) ──
  // ── 악마들 (AI 성격), 판마다 성격을 골라요 ──
  //  calm: 침착함(빚에 덜 흔들림), buyRes/buildRes: 남겨 두는 돈, prefer: 비싼 땅만/싼 땅만, sellAdd: 팔고 싶은 마음, auc: 경매 배짱, leak: 매 턴 새는 돈
  var DEVILS = [
    { legacy: 1, id: "jir", n: "지름신", c: "#e0453a", calm: 0.3, buyRes: 30000, buildRes: 50000, tag: "🛍️ 충동구매형", talk: ["이건 내 거야 😈", "세일이잖아? 사야지!", "통장은 쓰라고 있는 거야", "딱 하나만 더~"] },
    { legacy: 1, id: "hal", n: "할부귀신", c: "#8e44ad", calm: 0, buyRes: 0, buildRes: 20000, sellAdd: 0.1, auc: 1.15, mortRate: 0.05, tag: "💳 빚부터 쓰는 형", talk: ["무이자 12개월이면 공짜지", "일단 사고 나중에 갚자", "한도는 아직 남았어", "카드 긁는 소리 좋다~"] },
    { legacy: 1, id: "bae", n: "배달마왕", c: "#ef8f1f", calm: 0.85, buyRes: 100000, buildRes: 80000, fav: ["B", "C"], mortRate: 0.15, tag: "🛵 티끌 새는 형", talk: ["배달비? 그 정도야 뭐", "야식은 못 참지", "최소 주문 금액 맞추자", "리뷰 이벤트 가즈아"] },
    { legacy: 1, id: "flex", n: "허세백작", c: "#c2185b", calm: 0.4, buyRes: 20000, buildRes: 0, prefer: "pricey", auc: 1.2, tag: "💎 허세형", talk: ["싼 건 안 사", "인증샷 각이다", "호텔은 무조건 5성급", "남들 보기엔 부자야"] },
    { legacy: 1, id: "fomo", n: "포모귀신", c: "#00897b", calm: 0.1, buyRes: 60000, buildRes: 40000, boom: true, auc: 1.1, tag: "📈 FOMO형", talk: ["지금 안 사면 늦어!", "다들 산대!", "떡상 간다 가즈아", "물렸다… 물타기 간다"] },
    { legacy: 1, id: "yolo", n: "욜로신", c: "#f4511e", calm: 0.2, buyRes: 50000, buildRes: 30000, yolo: true, tag: "🎰 욜로형", talk: ["인생은 한 방", "내일은 없다!", "올인이다!!", "오늘만 산다"] },
    { legacy: 1, id: "sub", n: "구독귀신", c: "#5c6bc0", calm: 0.6, buyRes: 40000, buildRes: 50000, leak: 3000, tag: "📺 구독 중독형", talk: ["구독은 생활이야", "첫 달 무료잖아", "해지 버튼이 어디더라", "자동결제 완료 🎵"] },
    { legacy: 1, id: "cheap", n: "가성비왕", c: "#7cb342", calm: 0.5, buyRes: 10000, buildRes: 60000, prefer: "cheap", tag: "🧾 가성비 착각형", talk: ["싸니까 일단 사!", "쿠폰 먹이면 공짜지", "1+1이면 이득이야", "떨이는 못 참지"] },
    // ══ 🏛️ 악마 등급 (v227) ══ 최상위: 🐐 마스터마인드, 상위 3, 중위 4대 천왕, 하위 9
    //  grade: A 상위, B 중위, C 하위 (난이도가 오를수록 높은 등급이 자주 나와요)
    { id: "carpoor", grade: "A", n: "원룸카푸어", e: "🚗", c: "#37474f", calm: 0.55, buyRes: 20000, buildRes: 0, auc: 1.15, leak: 4000, leakMsg: "🚗 외제차 할부", tag: "🚗 카푸어형", talk: ["원룸이지만 차는 외제차야", "할부는 인생의 동반자", "주차비가 월세보다 비싸", "시동 소리 들었어?"] },
    { id: "luxe", grade: "A", n: "명품호소인", e: "👜", c: "#8d6e63", calm: 0.6, buyRes: 30000, buildRes: 20000, prefer: "pricey", auc: 1.25, sellAdd: -0.2, tag: "👜 명품 호소형", talk: ["이거 한정판인 거 알지?", "대기만 3년 걸렸어", "가격표는 안 보는 편", "질감부터 다르잖아"] },
    { id: "doen", grade: "A", n: "된장찌개남", e: "🍲", c: "#a1887f", calm: 0.95, buyRes: 90000, buildRes: 60000, auc: 1.1, sellAdd: -0.1, mortRate: 0.06, hawkish: true, tag: "🍲 짠돌이 실속형", talk: ["점심은 된장찌개면 충분해", "아낀 돈은 전부 땅으로", "외식비 아껴서 한 칸 더", "커피는 믹스가 진리"] },
    { id: "kjir", grade: "B", n: "지름천왕", e: "🛍️", c: "#e0453a", calm: 0.3, buyRes: 25000, buildRes: 40000, auc: 1.05, tag: "🛍️ 4대 천왕, 충동구매", talk: ["이건 내 거야 😈", "세일이잖아? 사야지!", "장바구니 다 결제!", "딱 하나만 더~"] },
    { id: "ktang", grade: "B", n: "탕진천왕", e: "🎰", c: "#f4511e", calm: 0.2, buyRes: 40000, buildRes: 20000, yolo: true, auc: 1.1, tag: "🎰 4대 천왕, 탕진", talk: ["인생은 한 방", "통장은 비우라고 있는 거야", "올인이다!!", "오늘만 산다"] },
    { id: "kloan", grade: "B", n: "대출천왕", e: "💳", c: "#8e44ad", calm: 0, buyRes: 0, buildRes: 10000, sellAdd: 0.1, auc: 1.2, mortRate: 0.05, tag: "💳 4대 천왕, 빚부터", talk: ["영끌은 기본이지", "일단 빌리고 보자", "한도는 아직 남았어", "이자? 나중의 내가 내"] },
    { id: "kcred", grade: "B", n: "신용천왕", e: "💎", c: "#3949ab", calm: 0.8, buyRes: 50000, buildRes: 40000, auc: 1.05, mortRate: 0.04, tag: "💎 4대 천왕, 신용 관리", talk: ["신용 점수 950점이야", "연체는 한 번도 없어", "좋은 빚, 나쁜 빚이 있지", "한도 올려 달라고 안 해도 올려 줘"] },
    { id: "byeorak", grade: "C", n: "벼락부자", e: "⚡", c: "#00897b", calm: 0.1, buyRes: 50000, buildRes: 30000, boom: true, auc: 1.1, tag: "⚡ 벼락부자형", talk: ["코인으로 벼락 맞았지", "떡상 간다 가즈아", "지금 안 사면 늦어!", "물렸다… 물타기 간다"] },
    { id: "sellsuc", grade: "C", n: "성공팔이", e: "📢", c: "#ff7043", calm: 0.5, buyRes: 40000, buildRes: 40000, earn: 3000, sellAdd: 0.1, tag: "📢 성공팔이형", talk: ["월 천 버는 법 알려 줄까?", "강의 링크는 프로필에", "마인드셋이 전부야", "나도 처음엔 0원이었어"] },
    { id: "spoon", grade: "C", n: "자칭금수저", e: "🥄", c: "#c2185b", calm: 0.4, buyRes: 20000, buildRes: 0, prefer: "pricey", auc: 1.2, tag: "🥄 자칭 금수저형", talk: ["싼 건 안 사", "우리 집안이 원래 그래", "호텔은 무조건 5성급", "남들 보기엔 부자야"] },
    { id: "jeonse", grade: "C", n: "전세사기범", e: "🏚️", c: "#6d4c41", calm: 0.3, buyRes: 10000, buildRes: 50000, sellAdd: 0.2, mortRate: 0.2, tag: "🏚️ 깡통 전세형", talk: ["보증금은 걱정 마~", "등기부는 안 봐도 돼", "이 집 시세 곧 올라", "계약서 여기 사인만"] },
    { id: "banji", grade: "C", n: "반지하도굴꾼", e: "⛏️", c: "#7cb342", calm: 0.5, buyRes: 10000, buildRes: 60000, prefer: "cheap", tag: "⛏️ 헐값 도굴형", talk: ["싸니까 일단 판다!", "반지하에도 보물은 있어", "떨이는 못 참지", "1층 아래가 진짜야"] },
    { id: "freeride", grade: "C", n: "무임승차러버", e: "🚌", c: "#5c6bc0", calm: 0.7, buyRes: 80000, buildRes: 80000, auc: 0.85, tag: "🚌 무임승차형", talk: ["이번 것도 n분의 1이지?", "내 몫은 다음에 낼게", "공짜면 양잿물도", "카풀 되나?"] },
    { id: "benz", grade: "C", n: "벤츠타고무상급식", e: "🚘", c: "#455a64", calm: 0.6, buyRes: 70000, buildRes: 50000, prefer: "cheap", auc: 0.9, tag: "🚘 있는 척 공짜 좋아형", talk: ["무료 시식 어디야?", "주차는 공짜인 데만", "사은품 두 개 주세요", "세금은 아깝잖아"] },
    { id: "danso", grade: "C", n: "단소살인마", e: "🎋", c: "#558b2f", calm: 0.5, buyRes: 30000, buildRes: 40000, auc: 1.1, tag: "🎋 단소 공포형", talk: ["삑사리 나면 다시!", "박자 틀렸어, 처음부터", "한 번 더 불어 봐", "손바닥 내밀어"] },
    { id: "airport", grade: "C", n: "공항도둑", e: "✈️", c: "#0288d1", calm: 0.3, buyRes: 40000, buildRes: 30000, leak: 4000, leakMsg: "✈️ 면세점 털이", tag: "✈️ 면세 털이형", talk: ["면세 한도? 그게 뭐야", "출국 전 면세점 오픈런", "마일리지로 땅 살 수 있나?", "다음 주엔 오사카"] },
    // 🐐 레어: 돈관리계의 GOAT. 침착하고, 독점을 노리고, 빚을 안 지고, 매 턴 복리 이자를 받아요
    { id: "mm", n: "마스터마인드 회장", e: "🐐", c: "#d4a017", calm: 1, buyRes: 60000, buildRes: 30000, sellAdd: -0.3, auc: 0.95, mortRate: 0.08, smart: true, rare: true, grade: "S", tag: "🐐 돈관리계의 GOAT", talk: ["복리는 세계 8대 불가사의", "예산 없는 소비는 없다", "남들이 탐욕스러울 때 두려워하라", "현금 흐름이 왕이야"] }
  ];
  // 😈 판마다 악마 이름을 새로 지어요: 성격에 맞는 짧은 금융 폐습 이름 (조사 '이/을'이 자연스럽게 받침 있는 이름만)
  var DEVIL_NAMES = {
    jir: ["지름신", "장바구니왕", "오픈런족", "한정판왕", "1+1사냥꾼", "새벽배송왕", "언박싱귀신", "세일노예단", "품절공포증", "적립금광", "라방폭주족", "택배탑왕"],
    hal: ["할부귀신", "리볼빙신", "마통백작", "영끌도사님", "돌려막기왕", "카드론왕", "한도초과령", "빚투족", "최소결제신", "연체남작", "현금서비스왕", "다음달의신"],
    bae: ["배달마왕", "배달팁왕", "커피흡혈귀님", "야식대장", "택시남작", "편의점족", "밀키트왕", "티끌증발신", "사이즈업왕", "디저트순례단", "편의점왕", "최소주문왕"],
    flex: ["허세백작", "명품중독왕", "오마카세족", "플렉스신", "인증샷왕", "호캉스귀신", "골프채왕", "샴페인왕", "외제차할부왕", "풀옵션왕"],
    fomo: ["포모귀신", "코인존버족", "떡상기원단", "단타왕", "테마주왕", "물타기왕", "손절불가왕", "추격매수단", "리딩방회원", "불장 막차족"],
    yolo: ["욜로신", "탕진왕", "한방왕", "로또신", "인생한방족", "카지노남작", "가챠왕", "복권왕", "오늘만산다족", "내일은없다단"],
    sub: ["구독귀신", "OTT왕", "자동결제령", "체험망각왕", "멤버십왕", "헬스장기부왕", "정기배송왕", "구독부자족", "앱결제왕", "유료회원님"],
    cheap: ["가성비왕", "다이소순례단", "쿠폰집착왕", "떨이사냥꾼", "묶음할인왕", "최저가탐정", "공짜중독왕", "사은품광", "1원딜헌터님", "대용량왕"]
  };
  var DEVIL_TAG = {}; DEVILS.forEach(function (d) { DEVIL_TAG[d.id] = d.tag; });
  var GRADE_N = { S: "👑 최상위", A: "🥇 상위", B: "🥈 중위", C: "🥉 하위" }, GRADE_CASH = { S: 1, A: 1.2, B: 1.1, C: 1 };
  function gradeOf(P) { var d = DEVILS.filter(function (x) { return x.id === (P && P.id); })[0]; return P && P.mm ? "S" : (d && d.grade) || "C"; }
  // 🎚️ 난이도별 등급 비율 (하위 C, 중위 B, 상위 A)
  var GRADE_W = [{ C: 1 }, { C: 0.75, B: 0.25 }, { C: 0.5, B: 0.5 }, { C: 0.3, B: 0.55, A: 0.15 }, { C: 0.15, B: 0.5, A: 0.35 }, { B: 0.5, A: 0.5 }, { B: 0.35, A: 0.65 }, { B: 0.2, A: 0.8 }];
  function pickDevils(nd, tier) {
    var w = GRADE_W[Math.min(7, tier || 0)], out = [];
    var pool = DEVILS.filter(function (d) { return !d.rare && !d.legacy; });
    for (var n = 0; n < nd; n++) {
      var r = Math.random(), g = "C", acc = 0, ks = ["C", "B", "A"];
      for (var q = 0; q < ks.length; q++) { if (!w[ks[q]]) continue; acc += w[ks[q]]; if (r < acc) { g = ks[q]; break; } }
      var cand = pool.filter(function (d) { return d.grade === g && out.indexOf(d) < 0; });
      if (!cand.length) cand = pool.filter(function (d) { return out.indexOf(d) < 0; });
      out.push(cand[Math.floor(Math.random() * cand.length)]);
    }
    return out;
  }
  // 🕵️ 악마 성격은 처음엔 몰라요 (마스터마인드만 티가 나요), 🐹 두더지에게 돈을 내면 알려 줘요
  function tell(P, w) {
    if (!P || P.mm || knownType(P)) return;
    G.tells = G.tells || {}; var before = G.tells[P.n] || 0; G.tells[P.n] = before + (w || 1);
    if (before < 2 && G.tells[P.n] >= 2) { var tg = DEVIL_TAG[P.id] || ""; log("🕵️", nm(P) + "… 하는 짓을 보니 " + tg + " 같아요 (추측, 두더지에게 확인 가능)"); toast("🕵️ 단서 포착! " + P.n + "은 " + tg + " 같아요"); }
  }
  function guessTag(P) { return !knownType(P) && G.tells && (G.tells[P.n] || 0) >= 2 ? DEVIL_TAG[P.id] || "" : ""; }
  // 🧩 간단 모드 (기본 켜짐): 땅 사기 → 이용료 → 호텔, 핵심만 남기고 곁가지 규칙은 꺼요
  function SIMPLE() { try { return LS.get("pp-town-simple") !== "0"; } catch (e) { return true; } }
  function knownType(P) { if (P && SIMPLE()) return true; return !!(P && (P.mm || (G.known && G.known[P.n]))); }
  function shownTag(P) { return (P && P.id !== "me" ? GRADE_N[gradeOf(P)] + ", " : "") + shownTag0(P); }
  function shownTag0(P) { return knownType(P) ? (DEVIL_TAG[P.id] || "") : guessTag(P) ? "🤔 " + guessTag(P) + " 같아요 (추측)" : "❓ 성격 모름"; }
  var MM_CHANCE = 0.08;   // 🐐 마스터마인드 등장 확률 (판마다)
  var MM_GONE_N = 10, MM_GONE_P = 0.05;   // 🐐 우승 뒤 은둔: 다음 10판은 5% 확률로만 재참가
  function devilName(id, used) {
    var pool = (DEVIL_NAMES[id] || []).filter(function (n) { return used.indexOf(n) < 0; });
    return pool.length ? pool[Math.floor(Math.random() * pool.length)] : (DEVILS.filter(function (d) { return d.id === id; })[0] || {}).n;
  }
  var ME_COLOR = "#18a058";
  // 내 말: 짠테크 소품 중에서 골라요
  var TOKENS = [["🐷", "돼지저금통"], ["🪙", "동전"], ["🧦", "비상금 양말"], ["🍱", "도시락"], ["🚲", "자전거"], ["🦔", "짠돌이 고슴도치"], ["🐢", "느림보 거북이"], ["🧮", "주판"]];
  // 🌊 부산 보드에선 부산 바닷가 말로 바뀌어요 (같은 자리끼리 짝: 보드를 바꾸면 말도 같이 바뀌어요)
  var TOKENS_BS = [["🐟", "고등어"], ["🦀", "꽃게"], ["🐙", "문어"], ["🍢", "어묵"], ["🚢", "여객선"], ["🦭", "물개"], ["⚓", "닻"], ["⚾", "야구공"]];
  function tokBase() { return isBusan() ? TOKENS_BS : TOKENS; }
  function tokAll() { return TOKENS.concat(TOKENS_BS, XTOK); }
  function tokSwap(to) { var from = to === "busan" ? TOKENS : TOKENS_BS, dest = to === "busan" ? TOKENS_BS : TOKENS, k = from.map(function (x) { return x[0]; }).indexOf(G.tok || "🐷"); if (k >= 0) G.tok = dest[k][0]; }

  // 🐷 해금 말: 하면서 모으는 특별한 말 (조건, 설명)
  var XTOK = [
    ["🦄", "유니콘", function () { return (G.wins || 0) >= 3; }, "3승 하면 열려요"],
    ["🔥", "불꽃", function () { return Number(LS.get("pp-town-beststreak") || 0) >= 3; }, "3연승 하면 열려요"],
    ["🐉", "용", function () { return tierOf(G) >= 2; }, "🔨 숙련 단계가 되면 열려요"],
    ["🎰", "슬롯머신", function () { return LS.get("pp-town-jp") === "1"; }, "저금통 잭팟을 받으면 열려요"],
    ["🚀", "로켓", function () { return Object.keys(G.ach || {}).length >= 10; }, "업적 10개를 모으면 열려요"],
    ["💎", "다이아몬드", function () { return LS.get("pp-town-nw5m") === "1"; }, "순자산 500만을 넘기면 열려요"],
    ["🐐", "황금 염소", function () { return !!(G.ach || {}).goat; }, "🐐 마스터마인드를 이기면 열려요"],
    ["👑", "왕관", function () { return (G.wins || 0) >= 10; }, "10승 하면 열려요"]
  ];
  function tokLocked(x) { return XTOK.indexOf(x) >= 0 && !x[2](); }
  function tokCheck() {   // 새로 열린 말이 있으면 축하
    var got = JSON.parse(LS.get("pp-town-xtok") || "[]");
    XTOK.forEach(function (x) { if (x[2]() && got.indexOf(x[0]) < 0) { got.push(x[0]); setTimeout(function () { arcade("새 말 해금!", x[0] + " " + x[1] + ", 새 판에서 골라요", "#c9a6ff"); burst([x[0], "✨", "🎉"]); }, 2200); log("🔓", "새 말 해금! " + x[0] + " " + x[1]); } });
    LS.set("pp-town-xtok", JSON.stringify(got));
  }
  // 👑 라이벌: 나를 이긴 악마가 다음 판에 복수전으로 돌아와요
  function rivalGet() { try { return JSON.parse(LS.get("pp-town-rival") || "null"); } catch (e) { return null; } }
  function applyRival() {
    var R = rivalGet(); if (!R || G.pl.length < 2) return;
    var d = DEVILS.filter(function (x) { return x.id === R.id; })[0]; if (!d) return;
    var mm0 = G.pl.filter(function (p, k) { return k > 0 && p.mm; })[0], slot;
    if (R.id === "mm" && !mm0) return;                                       // 🐐 우승한 회장님은 라이벌로 돌아오지 않아요 (유유히 사라짐)
    if (R.id === "mm" && mm0) slot = mm0;                                   // 🐐 회장님은 단 한 명: 이미 있으면 그 회장님이 챔피언
    else { slot = G.pl.filter(function (p, k) { return k > 0 && !p.mm; }).pop(); if (!slot) return; }
    slot.id = R.id; slot.n = R.n; slot.e = R.e; slot.c = d.c; slot.rival = R.w || 1;
    if (R.id === "mm") { slot.mm = 1; slot.e = d.e; slot.n = d.n; }   // 챔피언으로 돌아온 회장님은 진짜 회장님 (능력 그대로)
    setTimeout(function () { log("👑", "라이벌 등장! 지난 판 챔피언 " + R.e + " " + R.n + (R.w > 1 ? " (" + R.w + "연속 챔피언)" : "") + ", 쓰러뜨리면 복수 성공 보너스"); }, 300);
  }
  function rivalOut(P) {
    if (!P.rival || me().out) return;
    LS.set("pp-town-rival", "null"); me().cash += 30000; notify(30000, "라이벌 복수 보너스"); P.rival = 0; G.revenge = 1;
    log("⚔️", "복수 성공! 라이벌 " + nm(P) + " 파산, 보너스 +3만 원"); unlock("revenge");
    setTimeout(function () { arcade("REVENGE!", "👑 라이벌 " + P.n + " 격파, +3만 원", "#ff6b6b"); burst(["⚔️", "👑", "💥"]); }, 900);
  }
  function rivalSet() {   // 내가 졌을 때: 가장 부자인 악마가 다음 판 라이벌
    var al = G.pl.filter(function (p, k) { return k > 0 && !p.out; }).sort(function (a, b) { return netWorth(b) - netWorth(a); })[0]; if (!al) return;
    if (al.mm) {   // 🐐 회장님은 한 번 우승하면 유유히 모습을 감춰요. 다음 10판은 5% 확률로만 다시 나타나요
      LS.set("pp-town-rival", "null"); LS.set("pp-town-mmgone", String(MM_GONE_N)); G.mmGone = 1; G.rivalNext = "";
      log("🐐", "회장님은 우승 트로피를 챙겨 유유히 모습을 감췄어요…"); return;
    }
    var old = rivalGet(), w = old && old.n === al.n ? (old.w || 1) + 1 : 1;
    LS.set("pp-town-rival", JSON.stringify({ id: al.id, n: al.n, e: al.e, w: w }));
    G.rivalNext = al.e + " " + al.n + (w > 1 ? " (" + w + "연속)" : "");
  }
  // 🎡 판이 끝나면 행운 룰렛 한 번 (이기면 좋은 칸이 더 넓어요)
  var WHEEL = [["🎲", "주사위 10", 10], ["🎲", "주사위 20", 20], ["💰", "다음 판 +5만", "cash"], ["🎲", "주사위 30", 30], ["😅", "꽝", 0], ["🎲", "주사위 50", 50]];
  async function spinWheel() {
    if (G.spun || !G.over) return; G.spun = 1; save();
    var win = G.over === "win", w = win ? [12, 20, 22, 22, 6, 18] : [26, 24, 14, 14, 14, 8], tot = w.reduce(function (a, b) { return a + b; }, 0), r = Math.random() * tot, k = 0;
    while (r > w[k]) { r -= w[k]; k++; }
    var seg = 360 / WHEEL.length, cols = ["#ffd54a", "#5cf09a", "#ff9ec4", "#7fd0ff", "#c8d0e4", "#ff8a65"];
    var grad = WHEEL.map(function (x, j) { return cols[j] + " " + (j * seg) + "deg " + ((j + 1) * seg) + "deg"; }).join(",");
    var labels = WHEEL.map(function (x, j) { return '<i style="transform:rotate(' + (j * seg + seg / 2) + 'deg)"><span>' + x[0] + "<small>" + x[1] + "</small></span></i>"; }).join("");
    fsShow("wheel", '<div class="fs-top wheel-top"><b>🎡 행운 룰렛</b><span>' + (win ? "승리 보너스, 좋은 칸 확률 UP" : "다음 판을 위한 선물") + '</span></div><div class="fs-body"><div class="whl-wrap"><div class="whl-ptr">▼</div><div class="whl" id="whl" style="background:conic-gradient(' + grad + ')">' + labels + '</div></div><h2 id="whlres" style="text-align:center;min-height:32px"></h2><div class="fs-btns" id="whlbtn" style="visibility:hidden"><button class="primary" data-town="pk_ok">받기</button></div></div>');
    var el = document.getElementById("whl"), target = 360 * 5 + (360 - (k * seg + seg / 2));
    if (el) { el.style.transition = reduced() ? "none" : "transform 3.2s cubic-bezier(.12,.8,.18,1)"; void el.offsetWidth; el.style.transform = "rotate(" + target + "deg)"; }
    if (SND && !reduced()) for (var t = 0; t < 24; t++) tone(900, 0.02, "square", 0.04, Math.pow(t / 24, 1.8) * 3);
    await sleepReal(reduced() ? 200 : 3300);
    var P = WHEEL[k], res = document.getElementById("whlres");
    if (P[2] === "cash") { LS.set("pp-town-nextcash", "50000"); if (res) res.textContent = "💰 다음 판 시작 돈 +5만 원!"; }
    else if (P[2]) { G.extra = (G.extra || 0) + P[2]; if (res) res.textContent = "🎲 주사위 " + P[2] + "개 당첨!"; }
    else if (res) res.textContent = "😅 꽝! 다음 판엔 꼭…";
    if (P[2]) { sfx("win"); burst([P[0], "🎉", "✨"]); }
    log("🎡", "행운 룰렛, " + P[1]); save();
    var bt = document.getElementById("whlbtn"); if (bt) bt.style.visibility = "visible";
    await waitPick(); fsHide(); showResult();
  }
  var ME_CARDS = [
    ["☕", "텀블러 할인 받았어요", 5000], ["📺", "안 쓰는 구독 해지 성공", 14900], ["📦", "중고로 팔았어요", 50000],
    ["🚶", "택시 대신 걸었어요", 12000], ["🍱", "도시락 싸 왔어요", 9000], ["💳", "포인트가 쌓였어요", 8000],
    ["↩️", "충동구매 반품 성공", 60000], ["📱", "세일 문자에 넘어갔어요", -30000], ["🛵", "배달비가 더 나왔어요", -6000],
    ["🏦", "적금 은행으로 이동", "bank"], ["💵", "월급날로 바로 이동", "go"], ["🛒", "장바구니 감옥으로", "jail"],
    ["🏗️", "공사 지원금", 50000], ["🌱", "오늘 무지출이면 보너스!", "today"],
    ["😇", "악마들이 서로 싸웠어요. 모든 악마 -3만", "fight"],
    ["🚀", "더 큰 기업으로 이직했어요! 현재 월급 대비 +150% 인상", "job"], ["📈", "연봉 협상 성공! 월급 +30%", "raise"],
    ["🏅", "올해의 사원 선정! 월급 2번치 성과급", "bonus"], ["🏢", "회사가 어려워요… 월급 −20%", "cut"],
    // 🤪 괴짜 행운 카드
    ["💵", "길에서 만 원 주웠어요 (주인 찾다 포기)", 10000], ["📦", "택배 오배송 돌려주고 사례금 받았어요", 20000],
    ["🧥", "작년 겨울 패딩 주머니에서 3만 원 발견!", 30000], ["🛡️", "중고거래 사기꾼을 눈치채고 피했어요", 25000],
    ["🐈", "고양이가 노트북을 밟아 주식이 매수됐어요… 근데 올랐다!", 40000], ["📞", "보이스피싱범을 역으로 설교했어요 (뿌듯함 +2만)", 20000],
    ["🧾", "연말정산 환급 폭탄!", 60000], ["🎁", "잊고 있던 생일 쿠폰 대방출", 15000],
    ["🌙", "새벽 2시 알고리즘에 끌려 '혹시 몰라' 쇼핑", -40000], ["🥤", "편의점 1+1에 홀려 2+2+2까지", -12000],
    ["📱", "무료 체험 해지 깜빡… 연간 구독 자동결제", -35000], ["🐕", "강아지가 에어팟 한쪽을 삼켰어요 (무사함)", -25000],
    ["🍗", "다이어트 결심 기념 치킨 (논리 실종)", -18000], ["🎰", "인형뽑기 '한 판만 더'를 23번", -23000],
    ["🛋️", "당근에서 소파를 공짜로 받았어요. 1만 원 아꼈어요", 10000],
    ["🛡️", "이용료 면제권을 얻었어요! (큰 이용료 1번 자동 면제)", "item:shield"], ["🚀", "순간이동권을 얻었어요! (원하는 칸으로 한 번)", "item:tele"],
    ["💵", "월급 가불권을 얻었어요! (아무 때나 월급 한 번)", "item:pay"], ["🤝", "친구가 예전에 빌려 간 돈을 갑자기 갚았어요!", 50000]
  ];
  var DEVIL_CARDS = [
    ["💸", "한정판에 홀림", -50000], ["📺", "새벽 라이브 방송 정주행", -20000], ["🚫", "카드 한도 초과, 감옥행", "jail"],
    ["🎟️", "쿠폰 대박", 30000], ["📦", "무료배송 이벤트", 15000], ["💎", "압구정으로 출동", "apgu"],
    ["🧸", "팝업스토어 굿즈 싹쓸이", -35000], ["🛒", "장바구니 '전체 선택' 결제 사고", -45000], ["📺", "OTT 여섯 개 동시 구독 중", -18000],
    ["🍕", "새벽 야식 3차 주문", -15000], ["🎲", "복권 2등 당첨?! (대부분 다시 복권으로)", 40000], ["🧙", "리딩방에서 '확실한 종목' 받음 (확실히 물림)", -40000],
    ["💳", "카드사 '이번 달만 한도 상향' 문자에 넘어감, 감옥행", "jail"], ["🚕", "택시 할증 시간에 3번 연속 탑승", -20000]
  ];

  // 📰 오늘의 동네 소식: 날마다 규칙 하나가 바뀌어요
  var EVENTS = [
    { e: "☕", n: "핫플 축제", d: "핫플 거리 이용료 2배", rentMul: { C: 2 } },
    { e: "🍢", n: "골목 야시장", d: "골목 상권 이용료 2배", rentMul: { A: 2 } },
    { e: "🚇", n: "출근길 대란", d: "업무 지구 이용료 1.5배", rentMul: { D: 1.5 } },
    { e: "🏡", n: "부동산 침체", d: "모든 땅값 20% 할인", priceAll: 0.8 },
    { e: "💎", n: "학군지 급매", d: "학군지 땅값 30% 할인", priceMul: { F: 0.7 } },
    { e: "💵", n: "보너스 달", d: "월급날 +4만 원", payday: 40000 },
    { e: "🏦", n: "적금 특판", d: "적금 은행 이자 10%", bankRate: 0.1 },
    { e: "🧾", n: "연말정산 폭탄", d: "카드값 청구서 2배", billMul: 2 },
    { e: "😴", n: "악마들 늦잠", d: "악마 주사위 -2 (최소 2)", devilDice: -2 },
    { e: "🏗️", n: "건축 지원금", d: "호텔 건설비 반값", buildMul: 0.5 },
    { e: "🍀", n: "운 좋은 날", d: "행운 카드에서 받는 돈 +1만", cardBonus: 10000 }
  ];

  // 🏅 업적 (게임을 새로 해도 남아요)
  var ACH = [
    ["first", "📜", "첫 땅", "땅 하나 사기"],
    ["mono", "🎨", "거리 독점", "같은 색 거리 모두 갖기"],
    ["build", "🏨", "첫 호텔", "호텔 짓기"],
    ["hotel", "🌃", "호텔 거리", "한 지역을 모두 호텔로"],
    ["bigrent", "💰", "호텔 대박", "이용료 한 번에 10만 원 이상 받기"],
    ["kill", "💀", "악마 사냥", "악마 하나 파산시키기"],
    ["win", "🏆", "첫 승리", "악마를 모두 파산시키기"],
    ["win4", "👑", "4인전 승리", "악마 3명을 모두 이기기"],
    ["fast", "⚡", "번개 승리", "주사위 60번 안에 이기기"],
    ["lv5", "🛡️", "악마 Lv.5 격파", "Lv.5 이상 악마들 이기기"],
    ["bank", "🏦", "적금 마니아", "한 판에 적금 은행 3번"],
    ["lucky", "🍀", "행운아", "행운 카드 10번 뽑기"],
    ["deal", "🤝", "협상의 달인", "악마에게서 땅 사들이기"],
    ["loan", "🦈", "상어를 이긴 자", "샤크캐피탈 대출 다 갚기"],
    ["heir", "🧓", "뜻밖의 유산", "먼 친척의 유산 상속"],
    ["haggle", "🤏", "흥정왕", "흥정으로 15% 이상 이득 보기"],
    ["bonk", "🔨", "상어 사냥꾼", "뿅망치로 상어 쫓아내기"],
    ["goat", "🐐", "GOAT 격파", "레어 악마 마스터마인드 회장 파산시키기"],
    ["news20", "📰", "뉴스 수집가", "뉴스 도감 20개 모으기"],
    ["newsall", "🗞️", "전설의 기자", "뉴스 도감 전부 모으기"],
    ["mortwin", "🏦", "저당 고수", "빌려준 악마가 파산해서 저당 땅 인수하기"],
    ["swapmono", "🔄", "맞교환의 신", "맞교환으로 독점 완성하기"],
    ["career", "🚀", "커리어 점프", "이직/연봉 카드로 월급 3배 넘기기"],
    ["night", "🌙", "야간 영업", "밤에 호텔 이용료 받기"],
    ["angelwin", "😇", "역전의 주인공", "엔젤 투자를 받고 그 판에서 이기기"],
    ["leadoff", "🥇", "1번 타자", "출발 순서 정하기에서 1번 출발"],
    ["bag", "🎒", "만석 보관함", "아이템 3개를 한꺼번에 보관하기"],
    ["zero25", "🔥", "불타는 무지출", "무지출 버프 +25%로 이용료 받기"],
    ["revenge", "⚔️", "복수의 화신", "라이벌 챔피언을 파산시키기"],
    ["cbwin", "🔥", "대역전극", "역전 찬스를 받은 판에서 이기기"],
    ["timewin", "⏰", "시간의 승자", "시간 종료 때 순자산 1등"],
    ["dailywin", "🗓️", "오늘의 챔피언", "오늘의 도전에서 이기기"],
    ["strat5", "🃏", "전략가", "전략 카드 5번 쓰기"],
    ["dexall", "📖", "악마 박사", "도감의 악마를 모두 만나기"],
    ["league1", "🏟️", "리그 1위", "주간 리그 1위 찍기"]
  ];

  // ── 실제 데이터 연결 ──
  function realSaved() {
    var w = typeof WISH !== "undefined" && Array.isArray(WISH) ? WISH : [];
    var gave = w.filter(function (x) { return x.status === "gaveup"; }).reduce(function (a, x) { return a + (x.price || 0); }, 0);
    var card = 0;
    try { card = typeof ledgerTotal === "function" ? ledgerTotal("card") : (cdLoad() || {}).saved || 0; } catch (e) {}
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
  // 달마다 하루 예산(생활비 한도 ÷ 그 달 일수). 예산을 안 정했으면 0
  var ALLOW = {};
  function allowFor(k) {
    var ym = k.slice(0, 7);
    if (ALLOW[ym] != null) return ALLOW[ym];
    var a = 0;
    try {
      if (SET.budget) { var p = keyParts(k), ms = monthStats(ENTRIES, p.y, p.m, TODAY, SET, CARD_LIST); a = ms.avail > 0 ? ms.avail / ms.days : 0; }
    } catch (e) { a = 0; }
    return (ALLOW[ym] = a);
  }
  function rollStats() {
    var by = varByDay(), start = startKey(ENTRIES), zero = 0, small = 0, kept = 0;
    if (start) for (var k = start; k < TODAY; k = addDays(k, 1)) {
      var v = by[k] || 0;
      if (!v) zero++; else if (v <= 10000) small++;
      else { var al = allowFor(k); if (al && v <= al) kept++; }
    }
    return { zero: zero, small: small, kept: kept, earned: STARTER_ROLLS + (zero * 2 + small + kept) * BOOST };
  }

  // 🔋 자동 충전: 1시간마다 🎲10, 최대 50개
  var CHARGE_MS = 3600000, BOOST = 10, CHARGE_PER = 1 * BOOST, CHARGE_MAX = 5 * BOOST;
  function chargeTick() {
    G.cg = G.cg || { n: 0, last: Date.now() };
    var now = Date.now(), h = Math.floor((now - G.cg.last) / CHARGE_MS);
    if (h > 0) { G.cg.n = Math.min(CHARGE_MAX, G.cg.n + h * CHARGE_PER); G.cg.last += h * CHARGE_MS; }
    if (G.cg.n >= CHARGE_MAX) G.cg.last = now;
    return G.cg;
  }
  function chargeLeftMin() { var c = chargeTick(); return c.n >= CHARGE_MAX ? 0 : Math.max(1, Math.ceil((c.last + CHARGE_MS - Date.now()) / 60000)); }

  // ── 상태 ──
  var FAST = false, AUTO = false, V3D = true;
  try { V3D = LS.get("pp-town-3d2") === "1"; } catch (e) {}   // 기본은 평평한 보드 (화면 꽉 채우기)
  try { FAST = LS.get("pp-town-fast") === "1"; } catch (e) {}
  var G = null, busy = false, pendingResolve = null, open = false, dice = [0, 0], building = false;
  function levelBonus(wins) { return 0; }   // Major Patch 1.0: 시작 자금은 모두 같아요 (악마 레벨은 칭호만)
  function devilLevel() { return 1 + Math.min(10, G.wins || 0); }
  // 🪜 난이도 단계: 이기면 오르고 지면 조금 내려가요 (점수 = 승 − 패×0.5)
  // v221 난이도 상향: 새싹부터 악마가 영리하고, 단계가 빨리 오르고, 악마 땅 이용료/시작 자금/땅/연합이 앞당겨졌어요
  var TIERS = [
    { n: "🌱 새싹", r: 0, d: "악마 실력 55%, 악마 땅 이용료 +5%" },
    { n: "🐣 견습", r: 1, d: "악마 실력 70%, 이용료 +10%, 🐐 20%" },
    { n: "🔨 숙련", r: 3, d: "악마 실력 85%, 이용료 +15%, 🐐 35%" },
    { n: "⚔️ 고수", r: 5, d: "악마 실력 100%, 이용료 +20%, 🐐 50%" },
    { n: "👑 달인", r: 8, d: "이용료 +25%, 처음부터 연합, 🐐 반드시" },
    { n: "🐉 전설", r: 11, d: "이용료 +30%, 처음부터 연합, 🐐 반드시" },
    { n: "🌋 신화", r: 15, d: "이용료 +35%, 처음부터 연합, 🐐 반드시" },
    { n: "🌌 초월", r: 20, d: "이용료 +40%, 처음부터 연합, 🐐 반드시" }
  ];
  var DEVIL_CASH = [1.1, 1.15, 1.2, 1.25, 1.3, 1.35, 1.4, 1.5], DEVIL_RENT = [1.05, 1.1, 1.15, 1.2, 1.25, 1.3, 1.35, 1.4];
  function ratingOf(o) { return Math.max(0, (o && o.wins || 0) - 0.5 * (o && o.losses || 0)); }
  function tierOf(o) { var r = ratingOf(o), t = 0; TIERS.forEach(function (x, k) { if (r >= x.r) t = k; }); return t; }
  function skillFor(wins, losses) { return Math.min(1, Math.max(0, ratingOf({ wins: wins, losses: losses }) / 5)); }   // 5점이면 악마 실력 100%
  var TIER_SKILL_MIN = [0.55, 0.7, 0.85, 1, 1, 1, 1, 1];   // 단계별 악마 실력 하한선
  function skill() { var b = G && G.skill != null ? G.skill : skillFor(G && G.wins); return Math.max(b, TIER_SKILL_MIN[Math.min(7, (G && G.tier) || 0)] || 0); }
  var LV_TITLES = ["텅장 수습생", "할부 인턴", "리볼빙 마스터", "영끌 대마왕", "무이자의 노예", "포인트 거지", "월급 로그아웃", "적금 깨기 장인", "카드 한도 탐험가", "현금서비스 VIP",
    "마이너스 통장 귀족", "존버 실패러", "떡상 망상가", "택배 상자 수집가", "배달비 기부천사", "스벅 도장깨기", "구독료 수집가", "통장 스쳐 가는 자", "물타기 장인", "신용점수 파괴자", "한정판 노예", "코인 물린 자"];
  function lvTitle() { return G && G.lvT ? G.lvT : ""; }
  var DEVIL_FACES = ["👹", "😈", "👺", "👿", "👻", "🤡", "👽", "🧛", "🧟", "🦹", "🐍", "🦂", "🦇", "💀", "🦖", "🐊"];
  function fresh(prev, devils, mode) {
    var wins = prev ? prev.wins || 0 : 0, tier = tierOf(prev), nd = devils || (prev && prev.nd) || 2, md = mode || (prev && prev.mode) || "normal", sc = START_CASH;   // ⚖️ 모두 25만 원 동일 출발 (지난 판 승자만 +3만)
    var tok = (prev && prev.tok) || (prev && prev.board === "busan" ? "🐟" : "🐷");
    var pl = [{ id: "me", n: "나", e: tok, c: ME_COLOR, cash: sc, pos: 0, jail: 0, out: false }];
    var lvT = LV_TITLES[Math.floor(Math.random() * LV_TITLES.length)];
    var face = DEVIL_FACES.slice().sort(function () { return Math.random() - 0.5; });
    var usedN = [], picks = pickDevils(nd, tier);
    var mmP = [MM_CHANCE, 0.2, 0.35, 0.5, 1, 1, 1, 1][Math.min(7, tier)];
    if (Number(LS.get("pp-town-mmgone") || 0) > 0) mmP = MM_GONE_P;
    if (Math.random() < mmP) picks[picks.length - 1] = DEVILS.filter(function (d) { return d.id === "mm"; })[0];
    picks.forEach(function (d, k) {
      var n = d.rare ? d.n : devilName(d.id, usedN); usedN.push(n);
      pl.push({ id: d.id, n: n, e: d.e || face[k], c: d.c, cash: sc, pos: 0, jail: 0, out: false, mm: d.rare ? 1 : 0 });
    });
    return {
      gid: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), tx: [], txk: {}, skill: skillFor(wins, prev ? prev.losses || 0 : 0), tier: tier,
      v: VER, lvT: lvT, start: TODAY, nd: nd, mode: md, board: (prev && prev.board) || "seoul", tok: tok, pl: pl, own: {}, log: [], over: null, pending: null,
      used: prev ? prev.used || 0 : 0, dep: prev ? realSaved() : 0, fed: spendSince(TODAY),
      wins: wins, losses: prev ? prev.losses || 0 : 0, games: (prev ? prev.games || 0 : 0) + 1,
      seen: prev ? prev.seen : null, rec: prev ? prev.rec || {} : {}, ach: prev ? prev.ach || {} : {}, cnt: {},
      base: { zero: rollStats().zero, saved: realSaved(), used: prev ? prev.used || 0 : 0, played: prev ? prev.played || 0 : 0 }, newsDay: null, setup: true,
      extra: prev ? prev.extra || 0 : 0, played: prev ? prev.played || 0 : 0, cg: prev && prev.cg ? prev.cg : null, att: prev ? prev.att : null, resist: prev ? prev.resist || {} : {}
    };
  }
  // 🐐 저장된 판에 회장님이 둘 이상이면 하나만 남기고 나머지는 평범한 악마로 바꿔요 (챔피언 표시는 남은 회장님에게)
  function mmDedupe() {
    var mms = (G.pl || []).filter(function (p, k) { return k > 0 && (p.mm || p.id === "mm"); });
    if (mms.length < 2) { if (mms[0] && !mms[0].mm) { mms[0].mm = 1; } return; }
    var keep = mms.filter(function (p) { return p.mm; })[0] || mms[0], riv = mms.some(function (p) { return p.rival; }) ? Math.max.apply(null, mms.map(function (p) { return p.rival || 0; })) : 0;
    keep.mm = 1; if (riv) keep.rival = riv;
    var used = G.pl.map(function (p) { return p.id; }), pool = DEVILS.filter(function (d) { return !d.rare && !d.legacy && used.indexOf(d.id) < 0; });
    mms.forEach(function (p) {
      if (p === keep) return;
      var d = pool.shift() || DEVILS.filter(function (x) { return !x.rare && !x.legacy; })[0];
      p.id = d.id; p.n = devilName(d.id, G.pl.map(function (x) { return x.n; })); p.e = d.e || DEVIL_FACES[0]; p.c = d.c; p.mm = 0; p.rival = 0;
    });
  }
  function load() {
    if (G) return G;
    var o = null;
    if (!BOOT.demo) { try { o = JSON.parse(String(LS.get(KEY) || "null").replace(/ \u00B7 /g, ", ").replace(/\u00B7/g, "/")); } catch (e) { o = null; } }   // 예전 기록의 가운뎃점도 바꿔서 보여 줘요
    if (o && o.v === VER) { G = o; mmDedupe(); try { applyBoard(G.board); } catch (e) {} }
    else {
      // 처음이거나 이전 버전(가게 게임)이면: 기록/업적/주사위 사용량은 이어받고 새 판을 준비해요
      G = fresh(o && o.v ? { wins: o.wins, losses: o.losses, games: 0, used: o.used, seen: o.seen, rec: o.rec, ach: o.ach, tok: o.tok, extra: o.extra, played: o.played, cg: o.cg, att: o.att, resist: o.resist } : null);
      G.games = 0;
      if (o && o.v) { G.dep = o.dep || 0; G.fed = o.fed || 0; G.board = o.board || "seoul"; }
      try { applyBoard(G.board); } catch (e) {}
    }
    return G;
  }
  function save() { if (!BOOT.demo) LS.set(KEY, JSON.stringify(G)); }
  // 🔤 받침 없는 악마 이름(원룸카푸어/성공팔이…) 뒤 조사를 자연스럽게: 이→가, 은→는, 을→를, 이에요→예요
  function josa(str) {
    if (typeof str !== "string" || !G || !G.pl) return str;
    G.pl.forEach(function (P) {
      var n = P && P.n; if (!n) return;
      var c = n.charCodeAt(n.length - 1); if (c < 0xac00 || c > 0xd7a3 || (c - 0xac00) % 28) return;   // 받침 있으면 그대로
      str = str.split(n + "이에요").join(n + "예요").split(n + "이 ").join(n + "가 ").split(n + "은 ").join(n + "는 ").split(n + "을 ").join(n + "를 ").split(n + "이랑").join(n + "랑").split(n + "과 ").join(n + "와 ").split(n + "이었").join(n + "였");
    });
    return str;
  }
  function log(e, msg) {
    msg = josa(msg);
    if (typeof isBusan === "function" && isBusan() && msg.indexOf("“") >= 0 && !/” —/.test(msg)) msg = msg.replace(/“([^”]*)”/g, function (m, a) { return "“" + bsn(a) + "”"; });   // 🌊 부산 보드: 악마 대사도 사투리로
    G.log.unshift([e, msg]); if (G.log.length > 50) G.log.length = 50; G.logN = (G.logN || 0) + 1;
    // 📰 신문감이 될 만한 사건은 따로 모아 둬요 (티끌 일보 호외)
    if (/파산|뿅망치|한 방|올인|헐값|낙찰|독점|완공|긴급 속보|호재 특보|빌렸어요|유산|흥정|압류|급매/.test(msg)) { G.hl = G.hl || []; G.hl.push([e, msg, G.played || 0]); if (G.hl.length > 60) G.hl.shift(); }
  }
  function baseLeft() { return Math.max(0, rollStats().earned - load().used); }
  function rollsLeft() { return 9999; }   // 🎲 주사위 벌기 개념은 없어졌어요. 언제든 무제한으로 굴려요
  // 주사위 하나 쓰기: 기록으로 번 것 → 보너스 → 충전 순서
  function spendRoll() {
    G.played = (G.played || 0) + 1;
  }
  function me() { return G.pl[0]; }
  function devilsAlive() { return G.pl.filter(function (p, i) { return i > 0 && !p.out; }); }
  function pi(p) { return G.pl.indexOf(p); }
  function nm(p) { return p.e + " " + p.n; }
  function devilDef(p) { return DEVILS.filter(function (d) { return d.id === p.id; })[0]; }

  function syncReal() {
    load();
    if (G.over || G.setup) return;
    var s = realSaved(), d = s - (G.dep || 0);
    if (d > 0) { me().cash += d; log("💰", "실제로 아낀 돈 " + won(d) + "이 내 자금으로 들어왔어요"); G.pendNoti = (G.pendNoti || 0) + d; }
    G.dep = Math.max(G.dep || 0, s);
    var sp = spendSince(G.start), f = sp - (G.fed || 0), live = devilsAlive();
    var share = live.length ? Math.round(f * FOE_SHARE / live.length / 100) * 100 : 0;
    if (share > 0) { live.forEach(function (p) { p.cash += share; }); log("👹", "내가 쓴 " + won(f) + "의 10%를 악마들이 나눠 가졌어요 (각 " + won(share) + ")"); }
    G.fed = Math.max(G.fed || 0, sp);
    save();
  }

  // ── 규칙 ──
  function todayEvent() {
    var k = String(TODAY), h = 0;
    for (var i = 0; i < k.length; i++) h = (h * 31 + k.charCodeAt(i)) % 100003;
    return EVENTS[h % EVENTS.length];
  }
  // 🚨 천재지변: 판이 길어질수록 잘 일어나요. 해당 지역은 2~5라운드 동안 복구 중
  var DISASTERS = [
    { id: "flood", e: "🌊", t: "강남 일대 기록적 폭우… 도심 침수", region: "강남", groups: ["F", "H"], body: "물난리로 도심 중앙 및 아파트/호텔 모두 피해 극심. 지하 전기실 침수로 복구에 시간이 걸릴 전망. 땅값 하락 추세", cost: "침수 복구비" },
    { id: "fire", e: "🔥", t: "을지로/문래 노후 상가 대형 화재", region: "을지로/문래", groups: ["A"], body: "오래된 공장/상가 밀집 지역에 불이 번져 일대 영업 중단. 전기 설비 전면 교체 필요", cost: "화재 복구비" },
    { id: "typhoon", e: "🌀", t: "초강력 태풍 상륙… 마포 강변 강타", region: "망원/연남/합정", groups: ["C"], body: "강풍에 간판/외벽 파손 속출, 한강변 상권 줄줄이 휴업. 땅값 하락 우려", cost: "태풍 수리비" },
    { id: "sink", e: "🕳️", t: "여의도/잠실 대형 싱크홀 잇따라", region: "여의도/잠실", groups: ["E"], body: "도로가 꺼지며 건물 안전 진단 돌입. 업무 지구 출입 통제로 상권 마비", cost: "지반 보강비" },
    { id: "power", e: "⚡", t: "경기 남부 신도시 대규모 정전", region: "광교/분당/판교", groups: ["D"], body: "변전소 고장으로 아파트/상가 전기 끊겨… 엘리베이터 멈추고 영업 중단", cost: "전기 복구비" },
    { id: "quake", e: "🫨", t: "서울 도심 규모 4.8 지진", region: "서촌/익선동/북촌", groups: ["B"], body: "한옥 마을 지붕/담장 붕괴 피해 집중. 문화재 보수까지 겹쳐 복구 장기화", cost: "지진 보수비" },
    { id: "hot", e: "🌡️", t: "기록적 폭염에 성수/한남 전력 과부하", region: "성수/한남", groups: ["G"], body: "냉방 수요 폭증으로 정전 반복, 핫플 매장 줄줄이 문 닫아. 땅값 약세", cost: "설비 수리비" },
    // 🤪 괴짜 사건 사고 (모두 가상의 이야기예요)
    { id: "rat", e: "🐀", t: "문래동 철공소 골목에 '고양이만 한 쥐' 출몰", region: "문래/을지로", groups: ["A"], body: "목격담이 쏟아지며 상인들 단체 휴업. 구청은 고양이 특공대 30마리를 긴급 투입했다", cost: "방역비" },
    { id: "goose", e: "🪿", t: "을지로 노가리 골목, 거위 떼에게 점령당해", region: "문래/을지로", groups: ["A"], body: "어디서 왔는지 모를 거위 40마리가 골목을 접수. 손님들 '꽥' 소리에 맥주잔 내려놓고 줄행랑", cost: "거위 이주비" },
    { id: "mosq", e: "🦟", t: "한옥 마을 모기 대습격… \"헌혈하러 왔냐\"", region: "서촌/익선동/북촌", groups: ["B"], body: "이례적 장마 뒤 모기떼 폭증. 관광객들 반바지 금지령까지 등장", cost: "방충망 교체비" },
    { id: "bee", e: "🐝", t: "북촌 지붕 위에 꿀벌 왕국 건국 선포", region: "서촌/익선동/북촌", groups: ["B"], body: "수만 마리 꿀벌이 기와 지붕을 점령하고 '자치'를 선언. 양봉 전문가도 손사래", cost: "양봉 철거비" },
    { id: "bubble", e: "🫧", t: "망원 한강공원 거품 대폭발… 누가 세제 풀었나", region: "망원/연남/합정", groups: ["C"], body: "하천이 거품으로 뒤덮여 산책로 전면 통제. 강아지들만 신났다", cost: "하천 정화비" },
    { id: "bread", e: "🥖", t: "연남동 '소금빵 원조' 법정 다툼 장기화", region: "망원/연남/합정", groups: ["C"], body: "빵집 세 곳이 서로 원조라며 소송전. 손님들은 질려서 떠나는 중", cost: "소송비" },
    { id: "wifi", e: "📶", t: "판교 와이파이 전면 먹통… 개발자들 단체로 멍때림", region: "광교/분당/판교", groups: ["D"], body: "통신 장비 고장으로 반나절 인터넷 단절. 회사들 '오늘은 일 못 함' 공지 후 조기 퇴근", cost: "장비 교체비" },
    { id: "deploy", e: "🐛", t: "판교 \"금요일 오후 배포\" 대참사", region: "광교/분당/판교", groups: ["D"], body: "누군가 금요일 6시에 배포를 눌러 서비스 줄줄이 마비. 전 직원 주말 출근, 상권은 썰렁", cost: "장애 복구비" },
    { id: "deer", e: "🦌", t: "광교 호수공원 고라니 떼 출근길 습격", region: "광교/분당/판교", groups: ["D"], body: "고라니 20여 마리가 도로를 활보하며 출근 대란. 왜 하필 월요일이냐는 원성", cost: "울타리 설치비" },
    { id: "bear", e: "🐻", t: "여의도 증권가 '역대급 곰 시장'… 넥타이 부대 집단 한숨", region: "여의도/잠실", groups: ["E"], body: "지수가 하루 만에 곤두박질. 식당가 점심 매출도 반 토막", cost: "상권 손실" },
    { id: "mascot", e: "🎢", t: "잠실 놀이공원 인형탈 단체 파업", region: "여의도/잠실", groups: ["E"], body: "\"탈 속은 너무 덥다\" 인형탈 직원들 파업 돌입. 아이들 눈물바다에 가족 손님 급감", cost: "운영 손실" },
    { id: "shuttle", e: "🚌", t: "대치동 학원 셔틀 대정체… 학원가 교통 마비", region: "목동/도곡/대치", groups: ["F"], body: "셔틀버스 수백 대가 동시에 몰려 도로가 주차장으로. 학부모 민원 폭주", cost: "교통 정비비" },
    { id: "rink", e: "🧊", t: "목동 아이스링크 냉동기 고장… 단지가 물바다", region: "목동/도곡/대치", groups: ["F"], body: "얼음이 한꺼번에 녹아 지하 주차장까지 침수. 스케이트 대신 수영", cost: "침수 복구비" },
    { id: "popup", e: "🧸", t: "성수동 팝업 오픈런 인파 폭주… 골목 마비", region: "성수/한남", groups: ["G"], body: "한정판 인형 팝업에 새벽부터 수천 명 몰려 일대 통제. 정작 동네 가게는 문 못 열어", cost: "질서 유지비" },
    { id: "dogrun", e: "🐕", t: "한남동 강아지 유치원 대탈주 사건", region: "성수/한남", groups: ["G"], body: "문이 열린 틈에 강아지 60마리가 동네로 뛰쳐나가 반나절 추격전. 카페 테라스 초토화", cost: "배상비" },
    { id: "swan", e: "🦢", t: "반포 한강 백조 떼 분노… 자전거 도로 점거", region: "반포/압구정", groups: ["H"], body: "산책객이 준 빵에 불만을 품은(?) 백조들이 도로를 막고 시위 중", cost: "통행 손실" },
    { id: "fake", e: "🧳", t: "압구정 로데오 짝퉁 명품 대거 적발", region: "반포/압구정", groups: ["H"], body: "진품인 줄 알았던 매장 물건이 대거 가품으로 드러나 상권 신뢰도 급락", cost: "신뢰 회복비" },
    { id: "ufo", e: "🛸", t: "강남 상공 UFO 목격담 폭주… '외계인 리스크'", region: "목동/도곡/대치 / 반포/압구정", groups: ["F", "H"], body: "밤하늘에 수상한 빛이 떠다닌다는 제보 수백 건. 부동산 카페엔 '외계인 오면 집값 어떡하냐' 글 폭주", cost: "불안 할인" },
    { id: "card", e: "💳", t: "카드 결제망 3시간 먹통… 현금 없는 사회의 역습", region: "망원/연남/합정 / 성수/한남", groups: ["C", "G"], body: "결제가 안 되자 핫플 가게마다 '계좌이체만 가능' 종이 부착. 손님들 그냥 집에 감", cost: "영업 손실" },
    { id: "dust", e: "🌫️", t: "초미세먼지 '최악' 단계… 여의도 야외 행사 전면 취소", region: "여의도/잠실", groups: ["E"], body: "한 치 앞도 안 보이는 뿌연 하늘. 공원 피크닉/축제 모두 취소", cost: "행사 취소 손실" }
  ];
  // 🌊 부산 보드 사건 사고 (모두 가상의 이야기예요)
  DISASTERS.push(
    { id: "bs_bridge", bd: "busan", e: "🌉", t: "영도다리 도개 장치 고장… 하루 종일 들린 채 멈춤", region: "초량동/영도", groups: ["A"], body: "다리가 하늘을 향한 채 멈추자 섬 주민들 발 동동. 통통배 택시만 대박", cost: "교통 마비 손실" },
    { id: "bs_gull", bd: "busan", e: "🕊️", t: "초량 이바구길 계단, 갈매기 떼가 점령", region: "초량동/영도", groups: ["A"], body: "새우깡을 노린 갈매기 수백 마리가 168계단에 진을 쳤다. 관광객 발길 뚝", cost: "청소비" },
    { id: "bs_tank", bd: "busan", e: "💧", t: "감천마을 옥상 물탱크 줄줄이 터져… 골목 물바다", region: "감천마을/보수동/남포동", groups: ["B"], body: "알록달록 지붕 위 물탱크가 동시에 터지는 기현상. 계단 골목이 폭포로", cost: "배관 수리비" },
    { id: "bs_maze", bd: "busan", e: "🌀", t: "서면 지하상가 정전… 미로에서 길 잃은 인파", region: "부산대/전포동/서면", groups: ["C"], body: "불이 꺼지자 출구를 못 찾은 쇼핑객 수천 명이 3시간 동안 빙글빙글", cost: "영업 손실" },
    { id: "bs_fog", bd: "busan", e: "🌫️", t: "명지 갯벌 짙은 안개 사흘째… 신도시 출퇴근 대란", region: "정관/명지/기장", groups: ["D"], body: "한 치 앞도 안 보이는 안개에 버스가 거북이 운행. 재택근무 신청 폭주", cost: "교통 손실" },
    { id: "bs_esc", bd: "busan", e: "🛗", t: "센텀 백화점 에스컬레이터 일제히 멈춤", region: "문현동/센텀시티", groups: ["E"], body: "세계 최대 백화점의 에스컬레이터가 한꺼번에 서자 '계단 쇼핑' 체험 강제 실시", cost: "운영 손실" },
    { id: "bs_cold", bd: "busan", e: "🥶", t: "동래 온천수가 갑자기 냉수로… 목욕탕 비상", region: "연산동/동래/남천동", groups: ["F"], body: "뜨끈한 온천 대신 얼음물. 손님들 '냉탕 체험'에 비명. 원인은 아직 미궁", cost: "보일러 비용" },
    { id: "bs_jelly", bd: "busan", e: "🪼", t: "광안리/송정 해변 해파리 대습격", region: "송정/광안리", groups: ["G"], body: "수천 마리 해파리가 몰려와 입수 금지. 파라솔 가게마다 한숨", cost: "피서객 감소" },
    { id: "bs_wave", bd: "busan", e: "🌊", t: "마린시티 월파… 큰 파도가 해안 도로 덮쳐", region: "해운대/마린시티", groups: ["H"], body: "방파제를 넘은 파도에 1층 상가 침수. 고층 아파트 주민들 '바다 뷰가 너무 가까워'", cost: "침수 복구비" }
  );
  DISASTERS.forEach(function (d) { d.kind = "bad"; });
  // 📈 호재 속보 (가상의 인물/회사예요)
  var BOOMS = [
    { id: "mega", e: "🏙️", t: "\"남부 메가시티로 혁신\" 깜짝 발표", region: "광교/분당/판교", groups: ["D"], body: "한 유력 정치인이 경기 남부를 메가시티로 키우겠다고 발표. 기대감에 매물이 사라지며 호가가 치솟는 중", gain: "개발 기대 수익" },
    { id: "tech", e: "🚀", t: "판교 '티끌테크' 주가 폭등… 성과급 잔치", region: "광교/분당/판교", groups: ["D"], body: "AI 서비스 대박으로 시가총액 급등. 직원 가처분소득이 크게 늘며 주변 상권과 땅값까지 덩달아 들썩", gain: "상권 호황 수익" },
    { id: "drama", e: "🎬", t: "K-드라마 촬영지 열풍… 한옥 마을에 관광객 몰려", region: "서촌/익선동/북촌", groups: ["B"], body: "글로벌 흥행작 촬영지로 알려지며 하루 수만 명 방문. 골목마다 대기 줄", gain: "관광 특수 수익" },
    { id: "brand", e: "🛍️", t: "글로벌 브랜드 플래그십 줄줄이 오픈", region: "성수/한남", groups: ["G"], body: "해외 명품/스포츠 브랜드가 첫 매장을 잇달아 열며 '서울 쇼핑 1번지'로 급부상", gain: "임대 수익 급증" },
    { id: "expo", e: "🏟️", t: "국제 박람회 유치 확정… 여의도/잠실 들썩", region: "여의도/잠실", groups: ["E"], body: "대규모 국제 행사 개최지로 확정. 호텔/업무 시설 수요 폭증 전망", gain: "행사 특수 수익" },
    { id: "subway", e: "🚇", t: "망원~합정 새 지하철 노선 확정", region: "망원/연남/합정", groups: ["C"], body: "역세권 개발 기대감에 문의 전화 폭주. 상권 유동 인구 두 배 예상", gain: "역세권 기대 수익" },
    { id: "edu", e: "🏫", t: "명문 학원가 대확장… 학군지 이사 수요 폭발", region: "목동/도곡/대치", groups: ["F"], body: "대형 학원들이 잇달아 확장 이전하며 전세/매매 수요 급증", gain: "학군 프리미엄 수익" },
    // 🤩 괴짜 호재 (모두 가상의 이야기예요)
    { id: "unicorn", e: "🦄", t: "문래동 철공소에서 유니콘 스타트업 탄생", region: "문래/을지로", groups: ["A"], body: "용접 공방에서 시작한 로봇 회사가 기업 가치 1조 돌파. 철공소 골목이 '실리콘 문래'로", gain: "스타트업 특수" },
    { id: "beer", e: "🍺", t: "을지로 노가리 골목, 세계 맥주 축제 성지로", region: "문래/을지로", groups: ["A"], body: "해외 관광객이 몰려 플라스틱 의자가 품절. 노가리 한 마리에 줄 30분", gain: "축제 특수" },
    { id: "timeslip", e: "👘", t: "북촌 '한복 입으면 무료' 타임슬립 축제 대박", region: "서촌/익선동/북촌", groups: ["B"], body: "조선시대 콘셉트 축제가 SNS에서 폭발. 한복 대여점 예약 6개월 대기", gain: "관광 특수" },
    { id: "cat", e: "🐈", t: "서촌 고양이 '명예 동네 이장' 임명", region: "서촌/익선동/북촌", groups: ["B"], body: "골목 고양이가 명예 이장이 되자 팔로워 300만. 고양이 굿즈 가게마다 완판", gain: "굿즈 특수" },
    { id: "croissant", e: "🥐", t: "연남동 크루아상 줄 300m… 빵지순례 1번지", region: "망원/연남/합정", groups: ["C"], body: "해외 미식 매체가 '세계 최고 크루아상'으로 선정. 오픈 전부터 줄이 골목을 감쌌다", gain: "미식 특수" },
    { id: "indie", e: "🎸", t: "합정 인디밴드 빌보드 깜짝 1위", region: "망원/연남/합정", groups: ["C"], body: "지하 연습실 밴드가 세계 차트 정상에. 성지순례 팬들로 라이브 클럽 매진 행렬", gain: "공연 특수" },
    { id: "robot", e: "🤖", t: "판교 '티끌봇' 출시 첫날 완판", region: "광교/분당/판교", groups: ["D"], body: "집안일 대신 해 주는 로봇이 첫날 100만 대 판매. 직원들 성과급에 주변 식당가 함박웃음", gain: "성과급 특수" },
    { id: "golf", e: "⛳", t: "분당에 세계 최대 실내 스크린 골프장 개장", region: "광교/분당/판교", groups: ["D"], body: "주말마다 예약 전쟁. 골프 웨어 매장까지 덩달아 매출 폭발", gain: "레저 특수" },
    { id: "bull", e: "🐂", t: "여의도 '황소장' 시작… 너도나도 주식 계좌 개설", region: "여의도/잠실", groups: ["E"], body: "지수가 연일 신고가. 증권가 식당이 점심마다 만석", gain: "황소장 특수" },
    { id: "fireworks", e: "🎆", t: "잠실 불꽃축제 역대급 규모 확정", region: "여의도/잠실", groups: ["E"], body: "3시간 연속 불꽃쇼 발표에 호텔/전망 좋은 집 예약 폭주", gain: "축제 특수" },
    { id: "perfect", e: "💯", t: "대치동 학원에서 '수능 만점자 7명' 전설 탄생", region: "목동/도곡/대치", groups: ["F"], body: "한 학원에서 만점자가 무더기로 나오자 전국에서 상담 문의 폭주", gain: "학군 프리미엄" },
    { id: "skate", e: "⛸️", t: "목동 피겨 신동 올림픽 금메달… 스케이트 붐", region: "목동/도곡/대치", groups: ["F"], body: "동네 아이스링크 출신 선수가 금메달. 스케이트 교실 대기만 2천 명", gain: "스포츠 특수" },
    { id: "drink", e: "🧃", t: "성수동 '이상한 맛 음료' 팝업 전 세계 바이럴", region: "성수/한남", groups: ["G"], body: "오이/민트/초코를 섞은 음료가 해외 챌린지로 번지며 관광객 폭증", gain: "바이럴 특수" },
    { id: "dogfashion", e: "🐶", t: "한남동 '강아지 패션위크' 개최", region: "성수/한남", groups: ["G"], body: "해외 인플루언서와 강아지 모델들이 몰려와 거리 전체가 런웨이로", gain: "패션 특수" },
    { id: "watertaxi", e: "🛥️", t: "반포 한강에 수상 택시 정류장 신설", region: "반포/압구정", groups: ["H"], body: "출퇴근길 30분 단축 소식에 문의 폭주. 한강뷰 프리미엄 재조명", gain: "교통 프리미엄" },
    { id: "royal", e: "👑", t: "\"압구정에 해외 왕족이 이사 왔다\"는 소문", region: "반포/압구정", groups: ["H"], body: "확인되지 않은 소문만으로 고급 매장 예약이 꽉 찼다. 왕족은 아직 아무도 못 봤다", gain: "소문 프리미엄" },
    { id: "dragon", e: "🐉", t: "'용 꿈 꾼 동네 1위' 설문 발표", region: "문래/을지로 / 서촌/익선동/북촌", groups: ["A", "B"], body: "왜인지 모를 설문 결과에 '기운 좋은 동네'로 입소문. 로또 명당 줄도 길어졌다", gain: "기운 프리미엄" },
    { id: "alien", e: "👽", t: "외계인 관광단 첫 방문지로 성수 선정(설)", region: "성수/한남", groups: ["G"], body: "미확인 비행물체 동호회가 성수를 '외계인 핫플'로 지정. 은박지 모자 팝업까지 등장", gain: "관광 특수" }
  ];
  // 🌊 부산 보드 호재 (모두 가상의 이야기예요)
  BOOMS.push(
    { id: "bs_art", bd: "busan", e: "🎨", t: "영도 깡깡이 마을 예술 축제 대박", region: "초량동/영도", groups: ["A"], body: "조선소 골목 벽화 축제가 해외 SNS에서 폭발. 카페 줄이 다리까지", gain: "관광 특수" },
    { id: "bs_film", bd: "busan", e: "🎬", t: "남포동 영화제 레드카펫에 할리우드 스타 총출동", region: "감천마을/보수동/남포동", groups: ["B"], body: "씨앗호떡 들고 찍은 셀카 한 장에 남포동이 세계 검색어 1위", gain: "영화제 특수" },
    { id: "bs_coffee", bd: "busan", e: "☕", t: "전포 카페거리 '세계 커피 성지' 선정", region: "부산대/전포동/서면", groups: ["C"], body: "해외 여행 잡지가 선정한 '꼭 가 볼 카페 거리' 1위. 원두 냄새에 길이 막힌다", gain: "카페 특수" },
    { id: "bs_park", bd: "busan", e: "🎡", t: "기장 해안 대형 테마파크 개장 확정", region: "정관/명지/기장", groups: ["D"], body: "바다 위 관람차와 롤러코스터 계획 발표에 신도시 문의 폭주", gain: "개발 호재" },
    { id: "bs_bank", bd: "busan", e: "🏦", t: "문현 금융단지에 글로벌 은행 본사 이전", region: "문현동/센텀시티", groups: ["E"], body: "해외 금융사 세 곳이 동시에 본사를 옮긴다는 발표. 오피스 품귀", gain: "업무 수요" },
    { id: "bs_school", bd: "busan", e: "🏫", t: "남천동 학원가 '전국 1등 학군' 소문", region: "연산동/동래/남천동", groups: ["F"], body: "수학 올림피아드 금메달이 한 동네에서 셋. 이사 문의가 끊이지 않는다", gain: "학군 프리미엄" },
    { id: "bs_drone", bd: "busan", e: "🛸", t: "광안리 드론쇼 세계 기록 경신", region: "송정/광안리", groups: ["G"], body: "드론 1만 대가 광안대교 위에 고래를 그렸다. 숙소 예약 1년 치 마감", gain: "축제 특수" },
    { id: "bs_beach", bd: "busan", e: "🏖️", t: "해운대 개장 첫날 인파 100만", region: "해운대/마린시티", groups: ["H"], body: "파라솔이 모래보다 많다는 농담까지. 호텔/식당 모두 만석", gain: "피서 특수" }
  );
  BOOMS.forEach(function (d) { d.kind = "good"; });
  var SEOUL_RE = /문래|을지로|서촌|익선|북촌|망원|연남|합정|광교|분당|판교|여의도|잠실|목동|도곡|대치|성수|한남|반포|압구정|한강|강남|서울|마포|한옥/;
  DISASTERS.concat(BOOMS).forEach(function (d) { if (!d.bd && SEOUL_RE.test(d.t + d.region + d.body)) d.bd = "seoul"; });
  function bdOK(d) { return !d.bd || d.bd === CUR_BOARD; }
  function disOn(g) { return (G.dis || []).filter(function (d) { return d.groups.indexOf(g) >= 0; })[0] || null; }
  function disChance() { var n = G.myRolls || 0; if (SIMPLE() && (G.dis || []).length) return 0; var c = n < 6 ? 0 : Math.min(0.22, 0.04 + n * 0.004); return SIMPLE() ? c * 0.5 : c; }

  function newsMul(g, bad, good) { var d = disOn(g); return d ? (d.kind === "good" ? good : bad) : 1; }
  // 📊 공시지가: 8번 굴릴 때마다 동네별 땅 시세가 오르내려요 (빈 땅 값과 이용료에 반영, 0.7~1.4배)
  function mkt(g) { return (G.mkt && G.mkt[g]) || 1; }
  function marketTick() {
    var n = G.myRolls || 0;
    if (n < 8 || n % 8 !== 0 || G.mktAt === n) return;
    G.mktAt = n; G.mkt = G.mkt || {};
    var lines = [], mine0 = Object.keys(G.own).filter(function (i) { return G.own[i].by === 0; }).reduce(function (a, i) { return a + TILES[i].p * mkt(TILES[i].g); }, 0);
    Object.keys(GROUPS).forEach(function (g) {
      var ch = Math.round((Math.random() * 0.27 - 0.12) * 100) / 100;
      if (disOn(g)) ch += disOn(g).kind === "good" ? 0.06 : -0.06;      // 호재/재난이 있는 동네는 더 크게 움직여요
      var v = Math.max(0.7, Math.min(1.4, Math.round(mkt(g) * (1 + ch) * 100) / 100));
      var d = Math.round((v / mkt(g) - 1) * 100); G.mkt[g] = v;
      if (Math.abs(d) >= 1) lines.push({ g: g, d: d });
    });
    lines.sort(function (a, b) { return b.d - a.d; });
    // 📈 내 땅 평가이익: 시세가 바뀐 만큼 내 땅 가치가 얼마나 변했는지
    var mine1 = Object.keys(G.own).filter(function (i) { return G.own[i].by === 0; }).reduce(function (a, i) { return a + TILES[i].p * mkt(TILES[i].g); }, 0), gain = Math.round((mine1 - mine0) / 100) * 100;
    if (Math.abs(gain) >= 1000) {
      log(gain > 0 ? "📈" : "📉", "공시지가 반영, 내 땅 평가" + (gain > 0 ? "이익 +" : "손실 −") + won(Math.abs(gain)));
      setTimeout(function () {
        if (gain > 0) { arcade("평가이익 +" + short(gain), "📈 내 땅 값이 올랐어요. 이용료도 같이 올라요", "#5cf09a"); if (SND && !reduced()) [659, 784, 988].forEach(function (f, j) { tone(f, 0.1, "triangle", 0.1, j * 0.07); }); }
        else toast("📉 내 땅 평가손실 −" + won(-gain) + ", 시세가 내려간 동네예요");
      }, 900);
    }
    if (!lines.length) return;
    var top = lines[0], bot = lines[lines.length - 1];
    log("📊", "공시지가 발표, " + lines.map(function (x) { return GROUPS[x.g].name + " " + (x.d > 0 ? "▲" : "▼") + Math.abs(x.d) + "%"; }).join(", "));
    toast("📊 공시지가 발표, " + GROUPS[top.g].name + " ▲" + top.d + "%" + (bot.d < 0 ? ", " + GROUPS[bot.g].name + " ▼" + Math.abs(bot.d) + "%" : ""));
  }
  // 🃏 판 규칙 카드: 판마다 하나, 판 전체를 바꾸는 큰 규칙
  var RULES = [
    { id: "pay2", e: "💵", n: "월급 두 배", d: "모두 월급날 2배" },
    { id: "build50", e: "🏗️", n: "건설 붐", d: "호텔 건설비 반값" },
    { id: "rent15", e: "🔥", n: "화끈한 판", d: "모든 이용료 1.5배" },
    { id: "sale30", e: "🏷️", n: "땅 바겐세일", d: "빈 땅 30% 할인" },
    { id: "dbl5", e: "🎲", n: "더블 잭팟", d: "내가 더블 굴리면 +5만" },
    { id: "myrent", e: "🐷", n: "내 땅 프리미엄", d: "내 땅 이용료 +30%" },
    { id: "rich", e: "💰", n: "넉넉한 출발", d: "모두 시작 돈 +10만" },
    { id: "poor", e: "🥶", n: "악마 보릿고개", d: "악마 시작 돈 −5만" },
    { id: "hotelfast", e: "⚡", n: "번개 호텔", d: "같은 색 2곳만 있어도 호텔 가능" }
  ];
  function rule(id) { return G && G.rule === id; }
  async function rulePick() {
    var pool = RULES.slice().sort(function () { return Math.random() - 0.5; }).slice(0, 3), w0 = AUTO; AUTO = false;
    function cards(open, pick) { return '<div class="rcards">' + pool.map(function (r, k) { return '<button class="rcd' + (open ? " open" : "") + (pick === k ? " pick" : "") + '" data-town="pk_r' + k + '"' + (open ? " disabled" : "") + '><div class="rcd-in"><div class="rcd-b">🃏</div><div class="rcd-f"><span>' + r.e + "</span><b>" + r.n + "</b><small>" + r.d + "</small></div></div></button>"; }).join("") + "</div>"; }
    fsShow("rule", '<div class="fs-top rule-top"><b>🃏 이번 판 규칙 뽑기</b><span>카드 한 장을 골라요</span></div><div class="fs-body"><p class="fs-p">뒤집은 카드의 규칙이 <b>이번 판 내내</b> 적용돼요</p>' + cards(false) + "</div>");
    var pk = await waitPick(), k = /^r\d$/.test(pk || "") ? +pk.slice(1) : 0, R = pool[k];
    G.rule = R.id; sfx("dbl");
    if (R.id === "rich") G.pl.forEach(function (P) { P.cash += 100000; });
    if (R.id === "poor") G.pl.forEach(function (P, j) { if (j) P.cash -= 50000; });
    var body = document.querySelector("#twfs .fs-body");
    if (body) body.innerHTML = '<p class="fs-p">' + R.e + " <b>" + R.n + "</b>, " + R.d + "</p>" + cards(true, k) + '<p class="fs-p" style="opacity:.7;font-size:12.5px">다른 카드엔 이런 규칙이 있었어요</p><div class="fs-btns"><button class="primary" data-town="pk_ok">이 규칙으로 시작!</button></div>';
    log("🃏", "이번 판 규칙, " + R.e + " " + R.n + " (" + R.d + ")");
    await waitPick(); fsHide(); AUTO = w0;
  }
  function price(i) { var t = TILES[i], ev = todayEvent(); return Math.round(t.p * (rule("sale30") ? 0.7 : 1) * mkt(t.g) * ((ev.priceMul || {})[t.g] || 1) * (ev.priceAll || 1) * newsMul(t.g, 0.7, 1.4) / 1000) * 1000; }
  // 📈 물가 상승: 이번 판에서 주사위를 굴릴 때마다 이용료/청구서가 4%씩 올라요 (판이 꼭 끝나도록)
  function infl() { var n = Math.max(0, (G.played || 0) - ((G.base || {}).played || 0)); return 1 + n * 0.04; }
  // 💵 월급: 이직/승진 카드로 내 월급 배율(sal)이 오를 수 있어요
  function payday(p) { return Math.round((todayEvent().payday || PAYDAY) * ((p && p.sal) || 1) * (rule("pay2") ? 2 : 1) / 100) * 100; }
  // 호텔 건설비 = 땅값의 2배 (만만치 않아요)
  function buildCost(i) { return Math.round(TILES[i].p * HOTEL_COST * (todayEvent().buildMul || 1) * (rule("build50") ? 0.5 : 1) / 1000) * 1000; }
  function groupTiles(g) { var r = []; TILES.forEach(function (t, i) { if (t.g === g) r.push(i); }); return r; }
  function groupFull(g, owner) { return groupTiles(g).every(function (i) { return G.own[i] && G.own[i].by === owner; }); }
  function rent(i) {
    var o = G.own[i], t = TILES[i];
    if (!o) return 0;
    // 계산 순서: ① 기본(땅 15% / 호텔 1.2배) → ② 거리 독점 ×1.2 (땅만, 한 번) → ③ 물가 → ④ 동네 소식/빠른 판 → ⑤ 밤 호텔 할증 → 100원 반올림
    var r = (o.lv ? t.p * HOTEL_RENT : t.p * 0.15 * (groupFull(t.g, o.by) ? MONO_MUL : 1)) * infl();
    r *= ((todayEvent().rentMul || {})[t.g] || 1) * (G.mode === "quick" ? 1.5 : 1) * mkt(t.g);
    if (o.lv && tod() === "night") r *= 1.1;
    if (o.by > 0) r *= DEVIL_RENT[Math.min(7, G.tier || 0)];
    if (o.by === 0 && G.halfR && G.halfR[i] > (G.played || 0)) r *= 0.5;   // 🏚️ 악마들의 재건축 민원
    if (G.vary === "hot" && t.g === G.hotG) r *= 2;                       // 🌀 변형 규칙: 이 동네 이용료 2배
    if (rule("rent15")) r *= 1.5; if (rule("myrent") && o.by === 0) r *= 1.3;   // 👑 달인부터: 악마 땅 이용료 +10%   // 🌙 밤엔 호텔 야간 할증 10%
    return Math.round(r / 100) * 100;
  }
  // 🌗 실제 시간에 따라 보드가 새벽/낮/노을/밤으로 바뀌어요
  // 🏮 가로등: 저녁 5:30부터 7시까지 보드 테두리 가로등이 월급날 칸부터 시계 방향으로 하나씩 켜지고, 새벽 5:30~6:30에 차례로 꺼져요
  // 보드 = 700×1000 좌표, 테두리 길(3.4%) 위에 전봇대 30개: 위 6, 오른쪽 9, 아래 6, 왼쪽 9 (시계 방향)
  var LAMP_P = 24, LAMP_POS = (function () { var P = [], i, cw = (700 - 2 * LAMP_P) / 7, rh = (1000 - 2 * LAMP_P) / 10;
    for (i = 1; i < 7; i++) P.push([LAMP_P + i * cw, LAMP_P, 0]); for (i = 1; i < 10; i++) P.push([700 - LAMP_P, LAMP_P + i * rh, 90]);
    for (i = 6; i > 0; i--) P.push([LAMP_P + i * cw, 1000 - LAMP_P, 180]); for (i = 9; i > 0; i--) P.push([LAMP_P, LAMP_P + i * rh, 270]); return P; })(), LAMP_N = LAMP_POS.length;
  var LAMP_SEEN = 0, LAMP_T = 0;
  function lampOn() { var d = new Date(), m = d.getHours() * 60 + d.getMinutes() + d.getSeconds() / 60, f = m >= 1140 || m < 330 ? 1 : m >= 1050 ? (m - 1050) / 90 : m < 390 ? 1 - (m - 330) / 60 : 0, n = Math.round(f * LAMP_N);
    return function (i) { return m < 390 && m >= 330 ? i >= LAMP_N - n : i < n; }; }
  function lampsHTML() {
    var on = lampOn(), first = !LAMP_SEEN, L = LAMP_P - 3; LAMP_SEEN = 1;
    // 전선: 같은 변의 이웃 전봇대 가로대 끝끼리 처지게 이어요
    var wire = "", side = function (a, b) { return LAMP_POS[a][2] === LAMP_POS[b][2]; };
    var tip = function (p, dx, up) { var r = p[2] * Math.PI / 180, lx = dx, ly = -up; return [p[0] + lx * Math.cos(r) - ly * Math.sin(r), p[1] + lx * Math.sin(r) + ly * Math.cos(r)]; };
    for (var i = 0; i + 1 < LAMP_N; i++) if (side(i, i + 1)) [[L - 4, 0], [L - 8, 1]].forEach(function (w) {
      var a = tip(LAMP_POS[i], 0, w[0]), b = tip(LAMP_POS[i + 1], 0, w[0]), r = LAMP_POS[i][2] * Math.PI / 180, sg = 7 + w[1] * 2, mx = (a[0] + b[0]) / 2 - Math.sin(r) * sg, my = (a[1] + b[1]) / 2 + Math.cos(r) * sg;
      wire += "M" + a[0].toFixed(1) + " " + a[1].toFixed(1) + "Q" + mx.toFixed(1) + " " + my.toFixed(1) + " " + b[0].toFixed(1) + " " + b[1].toFixed(1);
    });
    var pole = '<path class="lp-cone" d="M9 ' + (-L + 9) + 'L-7 16L25 16Z"/><circle class="lp-halo" cx="9" cy="' + (-L + 8) + '" r="30"/>' +
      '<path class="lp-pole" d="M0 0V' + (-L) + 'M-6 ' + (-L + 4) + 'H6M0 ' + (-L + 2) + 'Q0 ' + (-L - 1) + ' 8 ' + (-L + 4) + '"/><ellipse class="lp-head" cx="9" cy="' + (-L + 6) + '" rx="4.4" ry="2.9"/>';
    return '<svg class="tw-lamps" viewBox="0 0 700 1000" preserveAspectRatio="none" aria-hidden="true"><defs><radialGradient id="lpG"><stop offset="0" stop-color="#ffe9a8" stop-opacity=".95"/><stop offset=".35" stop-color="#ffc85a" stop-opacity=".45"/><stop offset="1" stop-color="#ffb040" stop-opacity="0"/></radialGradient>' +
      '<linearGradient id="lpC" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffe08a" stop-opacity=".75"/><stop offset="1" stop-color="#ffcf6a" stop-opacity="0"/></linearGradient></defs>' +
      '<path class="lp-wire" d="' + wire + '"/>' + LAMP_POS.map(function (p, i) { var o = on(i);
        return '<g class="lp' + (o ? " on" + (first ? " ig" : "") : "") + '" style="--d:' + i + '" transform="translate(' + p[0].toFixed(1) + " " + p[1].toFixed(1) + ") rotate(" + p[2] + ')">' + pole + "</g>"; }).join("") + "</svg>";
  }
  function lampTick() { var L = document.querySelector("#town .tw-lamps"); if (!L) return; var on = lampOn();
    Array.prototype.forEach.call(L.querySelectorAll("g.lp"), function (x, i) { var o = on(i), was = x.classList.contains("on"); if (o && !was) { x.style.setProperty("--d", 0); x.setAttribute("class", "lp on ig"); } else if (!o && was) x.setAttribute("class", "lp"); }); }
  function tod() { var h = new Date().getHours(); return h >= 22 || h < 5 ? "night" : h < 7 ? "dawn" : h < 17 ? "day" : h < 19 ? "sunset" : "night"; }
  var TOD_NAME = { night: "🌙 밤, 호텔에 불이 켜졌어요 (야간 할증 +10%)", dawn: "🌅 새벽, 동네가 깨어나요", day: "☀️ 낮", sunset: "🌇 노을, 퇴근길 동네" };
  // 호텔을 지을 수 있는 땅: 같은 색 지역을 모두 가졌고 아직 호텔이 없는 땅
  function buildable(owner) {
    var res = [];
    Object.keys(GROUPS).forEach(function (g) {
      var mineG = groupTiles(g).filter(function (i) { return G.own[i] && G.own[i].by === owner; });
      if (!groupFull(g, owner) && !(rule("hotelfast") && mineG.length >= 2)) return;
      mineG.forEach(function (i) { if (!G.own[i].lv && !mortOf(i)) res.push(i); });
    });
    return res;
  }

  function unlock(id) {
    G.ach = G.ach || {};
    if (G.ach[id]) return;
    G.ach[id] = TODAY;
    var a = ACH.filter(function (x) { return x[0] === id; })[0];
    if (!a) return;
    log("🏅", "업적 달성, " + a[1] + " " + a[2]);
    setTimeout(function () { toast("🏅 업적 달성! " + a[1] + " " + a[2]); burst([a[1], "🏅", "✨"]); }, 300);
  }
  function gs(k, v) { G.gs = G.gs || {}; G.gs[k] = (G.gs[k] || 0) + v; }
  function rec(k, v, mode) {
    G.rec = G.rec || {};
    if (mode === "max") G.rec[k] = Math.max(G.rec[k] || 0, v);
    else if (mode === "min") G.rec[k] = G.rec[k] ? Math.min(G.rec[k], v) : v;
    else G.rec[k] = (G.rec[k] || 0) + v;
  }

  // 돈 내기: 모자라면 건물부터 반값에 팔고, 그다음 땅을 반값에 팔고, 그래도 모자라면 파산
  // 🧾 거래 기록: 모든 큰 돈의 움직임을 한 줄씩 (id/판/라운드/시각/누가/종류/금액/상대/땅/이유/남은 돈)
  function tx(P, amt, type, why, cp, prop, key) {
    if (!P || !amt) return null;
    G.tx = G.tx || []; G.txk = G.txk || {};
    if (key) { if (G.txk[key]) return null; G.txk[key] = 1; }
    var e = { id: (G.gid || "g") + "-" + (G.txn = (G.txn || 0) + 1), g: G.gid || "", r: G.played || 0, t: Date.now(), p: pi(P), type: type, amt: Math.round(amt), cp: cp == null ? null : pi(cp), prop: prop == null ? null : prop, why: why || "", bal: Math.round(P.cash) };
    G.tx.push(e); if (G.tx.length > 600) G.tx.splice(0, G.tx.length - 600);
    return e;
  }
  // 💎 순자산 = 현금 + 땅값(기본가) + 호텔(건설비) + 받을 저당 − 갚을 저당 − 샤크 대출 원금
  function netWorth(P) {
    if (P.out) return 0;
    var k = pi(P), w = P.cash;
    Object.keys(G.own).forEach(function (i) { var o = G.own[i]; if (o.by !== k) return; var t = TILES[i]; if (!t || !t.p) return; w += t.p + (o.lv ? t.p * HOTEL_COST : 0); });
    Object.keys(G.mort || {}).forEach(function (i) { var m = G.mort[i]; if (!m) return; if (m.l === k) w += m.rep || 0; if (m.b === k) w -= m.rep || 0; });
    var L = P === me() ? G.loan : P.loan; if (L && L.p) w -= L.p;
    if (P === me() && G.tdep && G.tdep.amt) w += G.tdep.amt;
    return Math.round(w) || 0;
  }
  // 🧾 유지비: 호텔 한 채마다 라운드에 한 번 (라운드 번호로 중복 방지)
  async function maintRound() {
    var r = G.played || 0; if (G.maintAt === r) return; G.maintAt = r;
    G.pl.forEach(function (P, k) {
      if (P.out) return;
      var n = Object.keys(G.own).filter(function (i) { return G.own[i].by === k && G.own[i].lv; }).length; if (!n) return;
      var amt = n * MAINT_FEE, key = "maint-" + r + "-" + k; if (G.txk && G.txk[key]) return;
      pay(P, null, amt, nm(P) + " 호텔 " + n + "채 유지비 " + won(amt) + " (채당 " + won(MAINT_FEE) + ")", "maint", key);
      if (P === me()) notify(-amt, "호텔 유지비 " + n + "채");
    });
    draw();
  }
  function pay(from, to, amt, why, type, key) {
    if (why) log(from === me() ? "💸" : to === me() ? "🤑" : from.e, why);
    tx(from, -amt, type || "pay", why, to, null, key); if (to) tx(to, amt, (type || "pay") + "-in", why, from, null, key ? key + "-in" : null);
    from.cash -= amt;
    var paid = amt;
    if (from === me() && from.cash < 0 && !G.over && G.debtMode) { if (to) to.cash += amt; return; }   // 차례가 끝나기 전에 대출/경매/정리 중에서 골라요
    if (from.cash < 0) liquidate(from);
    if (from.cash < 0) { paid = amt + from.cash; bankrupt(from, to); }
    if (to && paid > 0) to.cash += paid;
  }
  function liquidate(p) {
    var k = pi(p);
    while (p.cash < 0) {
      var mine = Object.keys(G.own).filter(function (i) { return G.own[i].by === k && !mortOf(i); });   // 저당 잡힌 땅은 팔 수 없어요
      if (!mine.length) break;
      var withB = mine.filter(function (i) { return G.own[i].lv; }).sort(function (a, b) { return G.own[b].lv - G.own[a].lv; });
      if (withB.length) {
        var bi = withB[0], back = Math.round(TILES[bi].p * HOTEL_COST / 2);
        G.own[bi].lv--; p.cash += back; if (p === me()) notify(back, TILES[bi].n + " - 호텔 매각");
        log("🏚️", nm(p) + " " + TILES[bi].n + " 호텔을 " + won(back) + "에 팔았어요");
      } else {
        var li = mine.sort(function (a, b) { return TILES[a].p - TILES[b].p; })[0], lb = Math.round(TILES[li].p / 2);
        delete G.own[li]; p.cash += lb; if (p === me()) notify(lb, TILES[li].n + " - 땅 매각"); else { G.liqQ = G.liqQ || {}; G.liqQ[li] = p.n; }
        log("🏚️", nm(p) + " " + TILES[li].n + " 땅을 " + won(lb) + "에 팔았어요");
      }
    }
  }
  function bankrupt(p, creditor) {
    var k = pi(p);
    if (p.mm && !me().out) { unlock("goat"); setTimeout(function () { arcade("GOAT DOWN!", "🐐 마스터마인드 회장 파산", "#d4a017"); burst(["🐐", "🏆", "✨"]); }, 600); }
    p.out = true; p.cash = 0;
    rivalOut(p);
    mortOnBankrupt(p);
    // 🏷️ 부도 매물: 땅과 호텔이 그대로 헐값(원래 가치의 40%)에 시장에 나와요
    G.sale = G.sale || {};
    var nSale = 0;
    Object.keys(G.own).forEach(function (i) {
      if (G.own[i].by !== k) return;
      var lv = G.own[i].lv || 0, t = TILES[i];
      G.sale[i] = { lv: lv, price: Math.round(t.p * (1 + lv * HOTEL_COST) * 0.4 / 1000) * 1000, from: p.n };
      delete G.own[i]; nSale++;
    });
    if (p !== me()) {
      var cand = Object.keys(G.sale).filter(function (i) { return G.sale[i].from === p.n; }).concat(Object.keys(G.liqQ || {}).filter(function (i) { return G.liqQ[i] === p.n && !G.own[i]; }));
      G.estQ = cand.map(Number).filter(function (i, n, a) { return a.indexOf(i) === n; }).sort(function (a, b) { return TILES[b].p - TILES[a].p; }).slice(0, 2); G.estFrom = p.n; G.liqQ = {};
    }
    if (nSale && p !== me()) log("🏷️", nm(p) + "의 땅 " + nSale + "곳이 헐값 매물로 나왔어요. 착지하면 건물째 인수!");
    if (p === me()) {
      G.over = "lose"; G.losses = (G.losses || 0) + 1; sfx("lose"); setTimeout(showResult, 1600);
      log("😵", "내가 파산했어요. 악마들이 동네를 차지했어요");
      return;
    }
    log("💀", nm(p) + " 파산! 땅이 모두 시장에 나왔어요");
    try { cdexAdd("ko", p.mm ? "mm" : p.id); } catch (e) {}
    if (creditor === me()) { unlock("kill"); gs("kills", 1); (function (kk, P) { setTimeout(function () { flyCoins(chipOf(kk), chipOf(0), 10, "💰"); arcade("KO!", "💀 " + P.n + " 파산, 남은 돈 회수", "#ffd54a"); burst(["💀", "💰", "🏆"]); if (SND && !reduced()) [392, 523, 659, 784, 1047].forEach(function (f, j) { tone(f, 0.12, "square", 0.08, j * 0.06); }); buzz([40, 30, 60]); }, 500); })(k, p); }
    burst([p.e, "💥", "✨"]);
    if (devilsAlive().length >= 2) formAlliance(!G.ally);
    if (!devilsAlive().length) {
      var nUsed = (G.played || 0) - ((G.base || {}).played || 0);
      G.over = "win"; G.wins = (G.wins || 0) + 1; if (G.angel) unlock("angelwin"); setTimeout(function () { sfx("win"); }, 300); setTimeout(showResult, 1600);
      unlock("win"); if (G.nd >= 3) unlock("win4"); if (nUsed <= 60) unlock("fast"); if (G.wins - 1 >= 4) unlock("lv5");
      rec("fastest", nUsed, "min");
      log("🏆", "악마를 모두 파산시켰어요! 티끌 타운을 지켜냈어요");
    }
  }

  // 👿 악마 연합: 악마 하나가 파산하면 남은 악마들이 가장 부자인 악마(대장)에게 몰아줘요
  var ALLY_TALK = ["형님 받으세요!", "인간만 잡으면 돼", "우리끼리 싸우지 말자", "대장 몰아주기 가즈아", "이 땅 형님 거예요", "인간 파산시키자 😈"];
  function devWorth(p) { var k = pi(p), w = p.cash; Object.keys(G.own).forEach(function (i) { if (G.own[i].by === k) w += TILES[i].p * (G.own[i].lv ? 1 + HOTEL_COST : 1); }); return w; }
  function formAlliance(first) {
    var live = devilsAlive();
    if (live.length < 2) { G.ally = null; return; }
    var lead = live.filter(function (x) { return x.mm; })[0] || live.slice().sort(function (a, b) { return devWorth(b) - devWorth(a); })[0];   // 🐐 회장님이 있으면 언제나 회장님이 대장
    G.ally = { leader: pi(lead) };
    var others = live.filter(function (x) { return x !== lead; }).map(function (x) { return x.e + " " + x.n; }).join(", ");
    log("👿", (first ? "악마 연합 결성! " : "새 대장 선출! ") + others + " → 👑 " + nm(lead) + "에게 몰아줘요");
    setTimeout(function () { sayText(lead, lead.mm ? "질서 있게 가세. 시장은 혼란을 벌하지." : first ? "👿 악마 연합 결성! 인간을 막아라" : "👑 내가 새 대장이다"); }, 700);
    toast("👿 악마 연합 " + (first ? "결성" : "재편") + ", 대장은 " + nm(lead));
  }
  function allyLeader() { var a = G.ally; return a && G.pl[a.leader] && !G.pl[a.leader].out ? G.pl[a.leader] : null; }
  function isAlly(a, b) { var L = allyLeader(); return !!L && a !== me() && b !== me() && a !== b; }
  // 부하 악마의 몰아주기: 돈 15% 바치기 + 대장이 가진 지역의 땅 넘기기
  function tribute(P) {
    var L = allyLeader();
    if (!L || P === L || P.out) return false;
    var did = false, kP = pi(P), kL = pi(L), gave = [];
    Object.keys(G.own).forEach(function (i) {
      var o = G.own[i], g = TILES[i].g;
      if (o.by !== kP || o.lv) return;
      if (groupTiles(g).some(function (x) { return G.own[x] && G.own[x].by === kL; })) { o.by = kL; gave.push(TILES[i].n); deedFly(i, kP, kL); }
    });
    if (gave.length) { did = true; log("🤝", nm(P) + " → 👑 " + nm(L) + "에게 " + gave.join(", ") + " 땅을 넘겼어요"); }
    if (P.cash > 30000) {
      var amt = Math.round(P.cash * 0.15 / 1000) * 1000;
      P.cash -= amt; L.cash += amt; did = true;
      log("💸", nm(P) + " → 👑 " + nm(L) + " 몰아주기 " + won(amt));
    }
    if (did && Math.random() < 0.6) sayText(P, ALLY_TALK[Math.floor(Math.random() * ALLY_TALK.length)]);
    return did;
  }

  // 📉 악마 공매도: 내 땅 동네에 재해가 터지면 악마들이 돈을 벌어요
  function shortSell(ev) {
    if (ev.kind === "good" || skill() < 0.6) return;
    var n = 0; ev.groups.forEach(function (g) { groupTiles(g).forEach(function (x) { if (G.own[x] && G.own[x].by === 0) n += G.own[x].lv ? 3 : 1; }); });
    if (!n) return;
    var gain = 4000 * n; devilsAlive().forEach(function (D) { if (!D.mm) D.cash += gain; });   // 🐐 회장님은 남의 재난에 베팅하지 않아요
    log("📉", "악마들이 내 땅 동네에 공매도를 걸어 두었어요. 재해로 악마마다 +" + won(gain));
  }
  // 매 라운드: 복구 중인 지역 땅 주인은 수리비를 내고, 새 천재지변이 터질 수 있어요
  async function disasterRound() {
    G.dis = G.dis || [];
    G.dis.forEach(function (d) {
      var by = {};
      d.groups.forEach(function (g) {
        groupTiles(g).forEach(function (i) {
          var o = G.own[i]; if (!o) return;
          var c = Math.round(TILES[i].p * (d.kind === "good" ? (o.lv ? 0.12 : 0.05) : (o.lv ? 0.2 : 0.08)) / 100) * 100;
          (by[o.by] = by[o.by] || []).push([i, c]);
        });
      });
      Object.keys(by).forEach(function (k) {
        var P = G.pl[k]; if (!P || P.out) return;
        by[k].forEach(function (x) {
          var t = TILES[x[0]];
          if (d.kind === "good") {
            P.cash += x[1]; log("📈", nm(P) + " " + t.n + " " + d.gain + " +" + won(x[1]));
            if (P === me()) notify(x[1], t.n + " - " + d.gain + (G.own[x[0]] && G.own[x[0]].lv ? " (호텔)" : ""));
            return;
          }
          pay(P, null, x[1], nm(P) + " " + t.n + " " + d.cost + " " + won(x[1]));
          if (P === me()) notify(-x[1], t.n + " - " + d.cost + (G.own[x[0]] && G.own[x[0]].lv ? " (호텔)" : ""));
        });
      });
      d.left--;
    });
    var done = G.dis.filter(function (d) { return d.left <= 0; });
    done.forEach(function (d) {
      if (d.kind === "good") { log("📉", d.region + " 호재 열기가 식었어요. 땅값이 원래대로"); toast("📉 " + d.region + " 호재 끝"); }
      else { log("✅", d.region + " 복구 완료, 땅값이 정상으로 돌아왔어요"); toast("✅ " + d.region + " 복구 완료"); }
    });
    G.dis = G.dis.filter(function (d) { return d.left > 0; });
    draw();
    if (G.over) return;
    var bt = G.bait && !disOn(G.bait.g) ? G.bait : null;
    if (bt) {   // 🪤 미끼 매물: 급매로 넘긴 동네에 재해가 터져요
      G.bait = null;
      var bpool = DISASTERS.filter(function (d) { return d.groups.indexOf(bt.g) >= 0 && bdOK(d); });
      if (bpool.length && G.dis.length < 3) {
        var BD = bpool[Math.floor(Math.random() * bpool.length)], br = 2 + Math.floor(Math.random() * 3);
        var bev = { id: BD.id, kind: BD.kind, e: BD.e, t: BD.t, region: BD.region, groups: BD.groups, body: BD.body, cost: BD.cost, gain: BD.gain, left: br, total: br };
        G.dis.push(bev); dexAdd(bev.id);
        log("🪤", "미끼 매물이었어요! " + nm(G.pl[bt.by]) + "이 넘긴 " + TILES[bt.i].n + " 동네에 재해가 터졌어요");
        log("🚨", "긴급 속보: " + BD.t + " (" + br + "라운드)"); shortSell(bev); save(); draw(); await breaking(bev); return;
      }
    }
    if (G.dis.length < 2 && Math.random() < disChance()) {
      var used = {}; G.dis.forEach(function (d) { d.groups.forEach(function (g) { used[g] = 1; }); });
      var src = Math.random() < 0.45 ? BOOMS : DISASTERS;
      var pool = src.filter(function (d) { return bdOK(d) && d.groups.every(function (g) { return !used[g]; }); });
      if (pool.length) {
        var D = pool[Math.floor(Math.random() * pool.length)], rounds = 2 + Math.floor(Math.random() * 4);
        var ev = { id: D.id, kind: D.kind, e: D.e, t: D.t, region: D.region, groups: D.groups, body: D.body, cost: D.cost, gain: D.gain, left: rounds, total: rounds };
        G.dis.push(ev); dexAdd(ev.id); shortSell(ev);
        log(D.kind === "good" ? "📈" : "🚨", (D.kind === "good" ? "호재 특보: " : "긴급 속보: ") + D.t + " (" + rounds + "라운드)");
        save(); draw();
        await breaking(ev);
      }
    }
  }
  // 📺 8비트 앵커 (원고를 탁탁 치며 입을 뻐끔뻐끔)
  function anchorSVG() {
    function R(x, y, w, h, c) { return '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" fill="' + c + '"/>'; }
    var body = R(9, 3, 14, 2, "#2b1b14") + R(8, 5, 16, 3, "#2b1b14") +            // 머리카락
      R(9, 7, 14, 9, "#f2c9a0") + R(8, 8, 1, 5, "#f2c9a0") + R(23, 8, 1, 5, "#f2c9a0") + R(9, 7, 3, 2, "#2b1b14") + // 얼굴
      R(12, 10, 2, 2, "#1b1b2b") + R(18, 10, 2, 2, "#1b1b2b") + R(12, 10, 1, 1, "#fff") + R(18, 10, 1, 1, "#fff") + // 눈
      R(10, 13, 2, 1, "#f0a3a3") + R(20, 13, 2, 1, "#f0a3a3") +                     // 볼
      '<g class="mclose">' + R(14, 14, 4, 1, "#7a2b2b") + "</g>" +
      '<g class="mopen">' + R(14, 13, 4, 3, "#5a1717") + R(15, 13, 2, 1, "#fff") + "</g>" +
      R(14, 16, 4, 2, "#e8b88c") +                                                    // 목
      R(5, 18, 22, 10, "#23305e") + R(13, 18, 6, 5, "#fff") + R(15, 18, 2, 7, "#d0021b") + R(4, 20, 2, 8, "#23305e") + R(26, 20, 2, 8, "#23305e") + // 정장/넥타이
      '<g class="arms">' + R(7, 22, 18, 5, "#f7f4ea") + R(9, 23, 12, 1, "#c9c3b1") + R(9, 25, 9, 1, "#c9c3b1") + R(5, 25, 3, 3, "#f2c9a0") + R(24, 25, 3, 3, "#f2c9a0") + "</g>" + // 원고와 손
      R(0, 28, 32, 6, "#7a4b2a") + R(0, 28, 32, 1, "#a8703f") + R(11, 30, 10, 3, "#d0021b") + R(12, 31, 8, 1, "#ffd34d");  // 책상과 명패
    return '<svg class="anchor" viewBox="0 0 32 34" shape-rendering="crispEdges" aria-hidden="true">' + body + "</svg>";
  }

  // 🚨 화면을 가득 채우는 긴급 속보
  function breaking(ev) {
    return new Promise(function (resolve) {
      var box = document.getElementById("twnews");
      if (!box || !open) { resolve(); return; }
      var mine = 0;
      ev.groups.forEach(function (g) { groupTiles(g).forEach(function (i) { if (G.own[i] && G.own[i].by === 0) mine++; }); });
      var tiles = []; ev.groups.forEach(function (g) { groupTiles(g).forEach(function (i) { tiles.push(TILES[i].n); }); });
      var good = ev.kind === "good";
      if (good) sfx("hotel"); else sfx("lose");
      buzz(good ? [40, 40, 40] : [60, 60, 120]);
      clearTimeout(breaking._t); box.className = good ? "good" : "bad";
      box.innerHTML = '<div class="bn-top"><span class="bn-live">● LIVE</span><b>' + (good ? "호재 특보" : "긴급 속보") + '</b><span class="bn-ch">TTN 티끌 뉴스</span></div>' +
        '<div class="bn-body"><div class="bn-studio">' + anchorSVG() + '<div class="bn-e">' + ev.e + "</div></div><h1>" + esc(ev.t) + "</h1><p>" + esc(ev.body) + "</p>" +
        '<div class="bn-fx"><div><span>' + (good ? "수혜 지역" : "피해 지역") + "</span><b>" + tiles.join(", ") + '</b></div><div><span>빈 땅 시세</span><b class="' + (good ? "up" : "dn") + '">' + (good ? "+40%" : "−30%") + "</b></div>" +
        '<div><span>' + (good ? "호재 기간" : "복구 기간") + "</span><b>" + ev.total + ' 라운드</b></div><div><span>땅 주인</span><b>' + (good ? "매 라운드 " + esc(ev.gain) : "매 라운드 " + esc(ev.cost)) + "</b></div></div>" +
        (mine ? '<div class="bn-mine">' + (good ? "🎉 내 땅 " + mine + "곳이 수혜 지역이에요! 호재 동안 매 라운드 수익이 들어와요" : "⚠️ 내 땅 " + mine + "곳이 피해 지역이에요! 복구가 끝날 때까지 매 라운드 수리비가 나가요") + "</div>" : "") +
        '<div class="bn-tip">' + (good ? "호재 지역에 걸리면 이용료가 <b>1.5배</b>, 악마들은 이 지역 땅을 비싸게 불러요" : "복구 중인 땅에 걸리면 이용료가 <b>굴린 수 × 5%</b> 할인돼요. 피해 지역 악마 땅은 싸게 살 수 있어요") + "</div>" +
        '<button class="primary" data-town="newsok">확인했어요</button></div>' +
        '<div class="bn-ticker"><span>' + ((good ? "📈 " + ev.region + " " + ev.gain + " 기대, 땅값 급등, 호재 " : "🚨 " + ev.region + " " + ev.cost + " 발생, 땅값 하락 추세, 복구 ") + ev.total + "라운드 예상, ").repeat(4) + "</span></div>";
      box.classList.add("on");
      var wasAuto = AUTO; AUTO = false;
      breaking._done = function () { breaking._done = null; AUTO = wasAuto; if (reduced()) box.classList.remove("on"); else { box.classList.add("out"); breaking._t = setTimeout(function () { box.classList.remove("on", "out"); }, 280); } resolve(); };
    });
  }

  // ── 전체 화면 창 (경매장, 대부업체) ──
  // 아이폰처럼: 열 때는 살짝 아래에서 떠오르고(스프링 곡선), 닫을 때는 흐려지며 살짝 가라앉아요
  var FS_T = 0;
  function fsShow(cls, html) {
    html = josa(html);
    holdView(); try { if (typeof hideTip === "function") hideTip(); } catch (e) {}
    try { if (document.body.classList.contains("sheet-open") && !(offerSheet && offerSheet._done) && !FEE_NEXT) document.body.classList.remove("sheet-open"); } catch (e) {}
    var b = document.getElementById("twfs"); if (!b) return null;
    clearTimeout(FS_T);
    var was = b.classList.contains("on"), same = was && b.classList.contains("fs-" + cls);
    b.className = "on fs-" + cls + (was ? (same ? " still" : " swap") : ""); b.innerHTML = html; return b;
  }
  function fsHide() {
    var b = document.getElementById("twfs"); if (!b) return;
    clearTimeout(FS_T);
    if (!b.classList.contains("on") || reduced()) { b.className = ""; b.innerHTML = ""; return; }
    b.classList.remove("on", "swap", "still"); b.classList.add("out");
    FS_T = setTimeout(function () { if (b.classList.contains("out")) { b.className = ""; b.innerHTML = ""; } }, 280);
  }
  function fadeOut(el, ms) { if (!el) return; if (reduced()) { el.remove(); return; } el.classList.add("iosout"); el.style.pointerEvents = "none"; setTimeout(function () { el.remove(); }, ms || 280); }
  function waitPick() { return new Promise(function (r) { waitPick._r = r; }); }

  // 🦈 8비트 대부업체 상어 (턱시도)
  function sharkSVG(cry) {
    function R(x, y, w, h, c) { return '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" fill="' + c + '"/>'; }
    var g = R(14, 0, 4, 2, "#5f7fa6") + R(13, 2, 6, 3, "#5f7fa6") +                                  // 등지느러미
      R(7, 5, 18, 11, "#6f8fb3") + R(6, 7, 1, 7, "#6f8fb3") + R(25, 7, 2, 7, "#6f8fb3") +             // 머리
      R(9, 11, 16, 5, "#e8eef5") +                                                                     // 하얀 턱
      R(9, 7, 15, 3, "#111") + R(10, 8, 4, 1, "#3a4a66") + R(19, 8, 4, 1, "#3a4a66") +                // 선글라스
      '<g class="jaw">' + R(10, 13, 14, 2, "#5a1717") + R(10, 13, 2, 1, "#fff") + R(13, 13, 2, 1, "#fff") + R(16, 13, 2, 1, "#fff") + R(19, 13, 2, 1, "#fff") + R(22, 13, 2, 1, "#fff") + "</g>" +
      R(13, 16, 6, 2, "#e8eef5") +                                                                     // 목
      R(5, 18, 22, 12, "#15151d") + R(13, 18, 6, 6, "#fff") + R(14, 18, 4, 2, "#d0021b") + R(15, 20, 2, 1, "#d0021b") + // 턱시도/나비넥타이
      R(3, 20, 3, 9, "#15151d") + R(26, 20, 3, 9, "#15151d") + R(25, 27, 6, 6, "#e0b030") + R(27, 25, 2, 2, "#e0b030") + R(26, 29, 4, 1, "#8a6a10") + // 돈주머니
      R(0, 33, 32, 1, "#000");
    if (cry) g += R(9, 6, 15, 1, "#6f8fb3") + R(10, 10, 5, 2, "#111") + R(19, 6, 5, 2, "#111") +            // 선글라스가 삐뚤어져요
      R(15, 1, 3, 2, "#e0453a") + R(14, 0, 5, 1, "#ff6b6b") +                                                 // 혹
      '<g class="tears">' + R(11, 12, 1, 2, "#7fd0ff") + R(22, 9, 1, 2, "#7fd0ff") + R(10, 15, 1, 2, "#7fd0ff") + R(23, 12, 1, 2, "#7fd0ff") + "</g>" +
      R(12, 14, 10, 1, "#5a1717");                                                                            // 삐죽 입
    return '<svg class="shark' + (cry ? " cry" : "") + '" viewBox="0 0 32 34" shape-rendering="crispEdges" aria-hidden="true">' + g + "</svg>";
  }
  var LOAN_RATE = 0.1, LOAN_TERM = 8, LATE_FEE = 0.3;   // 🦈 한 판에 한 번만, 못 갚으면 전 재산 강제 매각 + 연체료 30%
  // 🦈 거절할수록 상어가 경쟁 업체(🐙 문어캐피탈)를 의식해서 이자를 깎아 와요 (최저 4%)
  function sharkRate() { return Math.max(0.04, LOAN_RATE - 0.015 * (G.sharkNo || 0)) + 0.02 * (G.credit || 0); }   // 💳 신용 등급이 떨어지면 이자가 올라요
  var RIVAL_LINES = ["옆 동네 🐙 문어캐피탈이 더 싸게 부른다고요? 저희가 맞춰 드리죠.", "지난번엔 서운했어요. 이번엔 특가로 모십니다.", "🐙 문어 놈들보다 무조건 싸게! 최저 금리 보장!", "사장님이 직접 결재했어요. 이건 진짜 마지막 특가!"];
  function loanOfferHTML(amt, why) {
    var r = sharkRate(), n = G.sharkNo || 0;
    return '<div class="fs-top shark-top"><b>🦈 샤크캐피탈</b><span>' + (n ? "재방문 특가, " + n + "번째" : "당일 입금, 심사 없음") + '</span></div><div class="fs-body">' +
      '<button class="sharkhit" data-town="pk_bonk" aria-label="상어 뿅망치로 때리기">' + sharkSVG() + '<i class="hammer-hint">🔨 톡</i></button>' +
      '<h2>"고객님, ' + esc(why) + ' 저희가 도와드리죠."</h2>' +
      (n ? '<p class="fs-p rival">' + RIVAL_LINES[Math.min(n, RIVAL_LINES.length) - 1] + "</p>" : "") +
      '<div class="loan-card"><div><span>대출 금액</span><b>' + won(amt) + '</b></div><div><span>이자</span><b class="dn">' + (n ? "<s>" + Math.round(LOAN_RATE * 100) + "%</s> " : "") + "매 턴 원금의 " + +(r * 100).toFixed(1) + '%</b></div>' +
      '<div><span>상환</span><b>' + LOAN_TERM + '턴 뒤 원금 한 번에</b></div><div><span>기회</span><b class="dn">이 판에서 딱 한 번, 돌려막기 불가</b></div></div>' +
      '<p class="fs-warn">⚠️ 만기에 원금을 못 갚으면 <b>내 땅과 호텔을 전부</b> 반값에 강제 매각하고, 연체료 ' + Math.round(LATE_FEE * 100) + '%까지 떼어 가요. 그래도 모자라면 <b>파산</b>. 이자만 ' + LOAN_TERM + '턴에 ' + won(amt * r * LOAN_TERM) + '!</p>' +
      '<div class="fs-btns"><button class="primary" data-town="pk_loan">🦈 빌릴게요</button><button class="ghost" data-town="pk_no">괜찮아요</button></div>' +
      '<p class="fs-tip">상어가 꼴 보기 싫으면 상어를 눌러 보세요</p></div>';
  }
  // 상어 제안에 대한 내 답: 빌리기, 거절(다음엔 더 싸게 옴), 🔨 뿅망치(다시는 안 옴)
  async function sharkAnswer(amt) {
    var pk = await waitPick();
    if (pk === "loan") { takeLoan(amt); return "loan"; }
    if (pk === "bonk") { await bonkShark(); return "bonk"; }
    G.sharkNo = (G.sharkNo || 0) + 1; G.sharkNext = (G.myRolls || 0) + 6; log("🙅", "샤크캐피탈 대출을 거절했어요. 다음엔 이자를 " + +(sharkRate() * 100).toFixed(1) + "%로 깎아 온대요");
    return "no";
  }
  function bonkSVG() {
    function R(x, y, w, h, c) { return '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" fill="' + c + '"/>'; }
    return '<svg class="hammer" viewBox="0 0 20 22" shape-rendering="crispEdges" aria-hidden="true">' +
      R(1, 1, 18, 8, "#e0453a") + R(1, 1, 18, 2, "#ff7a6e") + R(0, 2, 1, 6, "#b52a20") + R(19, 2, 1, 6, "#b52a20") + R(5, 1, 2, 8, "#ffd54a") + R(13, 1, 2, 8, "#ffd54a") +
      R(9, 9, 2, 12, "#ffd54a") + R(9, 9, 1, 12, "#e0a820") + "</svg>";
  }
  async function bonkShark() {
    G.sharkBan = true; G.sharkNo = 0; unlock("bonk");
    sfx("bonk"); buzz(40);
    fsShow("shark", '<div class="fs-top shark-top"><b>🦈 샤크캐피탈</b><span>뿅!</span></div><div class="fs-body"><div class="bonk-stage">' + bonkSVG() +
      '<div class="pow">뿅!</div>' + sharkSVG(true) + "</div>" +
      '<h2>"흐어엉… 때리는 건 반칙이잖아요 ㅠㅠ"</h2><p class="fs-p">"알겠어요… 다시는… 다시는 고객님한테 안 올게요… 🦈💧"</p>' +
      '<div class="fs-btns"><button class="primary" data-town="pk_ok">잘 가!</button></div></div>');
    log("🔨", "상어를 뿅망치로 때렸어요. 샤크캐피탈은 이번 판에서 다시는 대출을 권하지 않아요");
    await waitPick(); fsHide();
  }
  function takeLoan(amt) {
    var M = me(), r = sharkRate();
    G.loan = { p: amt, left: LOAN_TERM, r: r }; G.sharkNo = 0; G.sharkUsed = 1; G.credit = (G.credit || 0) + 1;   // 🚫 돌려막기 금지: 이 판에서 상어 대출은 이번이 마지막
    M.cash += amt; notify(amt, "샤크캐피탈 - 대출 입금");
    log("🦈", "샤크캐피탈에서 " + won(amt) + "을 빌렸어요. 매 턴 이자 " + won(amt * r) + ", " + LOAN_TERM + "턴 뒤 상환");
    gs("loans", 1);
  }
  function repayLoan(auto) {
    var M = me(), L = G.loan; if (!L) return;
    M.cash -= L.p; notify(-L.p, "샤크캐피탈 - 원금 상환");
    G.loan = null;
    log("🦈", "대출 " + won(L.p) + "을 " + (auto ? "만기에 " : "미리 ") + "다 갚았어요");
    fsShow("shark", '<div class="fs-top shark-top"><b>🦈 샤크캐피탈</b><span>상환 완료</span></div><div class="fs-body">' + sharkSVG() +
      '<h2>"쳇… 다 갚으셨네요 🦈"</h2><p class="fs-p">원금 ' + won(L.p) + ' 상환 완료. 이 판에서 샤크캐피탈은 더 이상 빌려주지 않아요.</p>' +
      '<div class="fs-btns"><button class="primary" data-town="pk_ok">빚 끝!</button></div></div>');
    unlock("loan");
  }
  async function loanTick() {
    var L = G.loan; if (!L) return;
    var it = Math.round(L.p * (L.r || LOAN_RATE) / 100) * 100;
    pay(me(), null, it, "🦈 샤크캐피탈 이자 " + won(it)); notify(-it, "샤크캐피탈 - 이자 (" + (LOAN_TERM - L.left + 1) + "/" + LOAN_TERM + ")");
    L.left--;
    // ⏰ 만기가 다가오면 상어가 독촉해요 (쫓기는 삶)
    if (L.left > 0 && L.left <= 3) {
      var short0 = Math.max(0, L.p - me().cash);
      sayText({ e: "🦈" }, ["고객님~ 만기 " + L.left + "턴 남았습니다 🦈", "원금 " + wonS(L.p) + "원, 잊지 않으셨죠?", "D-" + L.left + "… 저희는 기다리는 걸 싫어해요"][3 - L.left]);
      toast("⏰ 대출 만기 " + L.left + "턴 전" + (short0 ? ", 원금까지 " + won(short0) + " 부족" : ", 원금 준비 완료"));
      buzz(30);
    }
    if (L.left <= 0) {
      if (me().cash >= L.p) { repayLoan(true); await waitPick(); fsHide(); }
      else {
        await sharkForeclose(L);
      }
    }
  }

  // 🦈 연체: 원금 + 연체료 30%를 받으려고 내 땅/호텔을 "전부" 반값에 강제 매각해요. 남는 돈은 돌려주고, 모자라면 파산
  async function sharkForeclose(L) {
    var M = me(), owe = Math.round(L.p * (1 + LATE_FEE) / 100) * 100, w0 = AUTO; AUTO = false;
    var mine = Object.keys(G.own).filter(function (i) { return G.own[i].by === 0; }).map(Number).sort(function (a, b) { return TILES[b].p - TILES[a].p; });
    var rows = [], got = 0;
    mine.forEach(function (i) {
      var o = G.own[i], v = Math.round(TILES[i].p * (1 + (o.lv ? HOTEL_COST : 0)) * 0.5 / 100) * 100;
      if (typeof mortOf === "function" && mortOf(i)) { var mo = mortOf(i); if (G.mort) delete G.mort[i]; }
      delete G.own[i]; got += v; rows.push([i, v, o.lv]);
      log("🦈", "샤크캐피탈 강제 매각, " + TILES[i].n + (o.lv ? " 호텔" : "") + " " + won(v));
    });
    var have = M.cash + got, left = have - owe;
    M.cash = left; notify(-(owe), "샤크캐피탈 - 연체 회수 (원금+연체료)");
    G.loan = null; gs("foreclosed", 1);
    log("🦈", "만기 연체! 원금 " + won(L.p) + " + 연체료 " + won(owe - L.p) + ", 땅 " + rows.length + "곳 전부 강제 매각" + (left < 0 ? ", 그래도 " + won(-left) + " 부족" : ", 남은 돈 " + won(left)));
    sfx("pay"); buzz([60, 40, 60]);
    fsShow("shark", '<div class="fs-top shark-top"><b>🦈 샤크캐피탈, 강제 집행</b><span>만기 연체</span></div><div class="fs-body">' + sharkSVG() +
      '<h2>"약속은 약속입니다, 고객님. 전부 정리하겠습니다."</h2>' +
      '<div class="loan-card"><div><span>갚을 돈 (원금 + 연체료 ' + Math.round(LATE_FEE * 100) + '%)</span><b class="dn">' + won(owe) + '</b></div><div><span>내 현금</span><b>' + won(have - got) + "</b></div>" +
      rows.map(function (r) { return "<div><span>🏚️ " + TILES[r[0]].n + (r[2] ? " 🏨" : "") + " 강제 매각 (반값)</span><b>" + won(r[1]) + "</b></div>"; }).join("") +
      '<div><span>' + (left >= 0 ? "남은 돈" : "모자란 돈") + '</span><b class="' + (left >= 0 ? "up" : "dn") + '">' + won(Math.abs(left)) + "</b></div></div>" +
      '<p class="fs-warn">' + (rows.length ? "땅 " + rows.length + "곳이 모두 넘어갔어요. 빈 땅이 됐으니 누구든 다시 살 수 있어요." : "압류할 땅도 없어요.") + (left < 0 ? " 빚을 다 못 갚아 파산이에요." : "") + "</p>" +
      '<div class="fs-btns"><button class="primary" data-town="pk_ok">' + (left < 0 ? "파산…" : "알겠어요…") + "</button></div></div>");
    await waitPick(); fsHide(); AUTO = w0;
    if (left < 0) bankrupt(M, null);
    save(); draw();
  }
  // 😈 악마도 돈이 바닥나면 상어한테 빌려요. 빚이 있으면 쫓기듯 절박해지지만, 침착한 악마는 덜 흔들려요
  function devilLoanCheck(P) {
    if (P.out || P.loan || P.cash >= 30000 || G.over || P.mm) return;
    var dd = devilDef(P), calm = dd ? dd.calm : 0.3;
    if (Math.random() > 0.95 - calm * 0.6 || Math.random() < skill() * 0.6) { log(P.e, nm(P) + "은 상어 대출을 침착하게 거절했어요"); return; }
    // ⚖️ 밸런스: 악마 대출은 12만 원, 매 턴 이자 5% (예전 20만 원/10%는 8턴 이자만 16만 원이라 악마가 줄줄이 파산했어요)
    var amt = 120000; P.loan = { p: amt, left: LOAN_TERM, r: 0.05 }; P.cash += amt; if (calm <= 0.3) tell(P);
    log("🦈", nm(P) + "이 샤크캐피탈에서 " + won(amt) + "을 빌렸어요. 매 턴 이자 " + won(amt * 0.05));
    sayText(P, calm > 0.6 ? "계획대로 갚으면 돼. 침착하게." : ["일단 빌리고 보자!!", "이번 한 번만…", "상어 형님 감사합니다 ㅠ"][Math.floor(Math.random() * 3)]);
  }
  function devilLoanTick(P) {
    var L = P.loan; if (!L || P.out) return;
    var it = Math.round(L.p * (L.r || LOAN_RATE) / 100) * 100;
    pay(P, null, it, nm(P) + " 🦈 이자 " + won(it)); if (P.out) return;
    L.left--;
    if (L.left <= 0) {
      if (P.cash >= L.p) { P.loan = null; P.cash -= L.p; log("🦈", nm(P) + "이 대출 " + won(L.p) + "을 다 갚았어요"); }
      else if (!L.roll) {
        // 🔁 만기 연장 한 번: 원금 20% 가산, 4턴 더 (악마도 숨 쉴 구멍)
        var paid = Math.max(0, Math.min(P.cash - 10000, L.p)); P.cash -= paid;
        L.p = Math.round((L.p - paid) * 1.2 / 1000) * 1000; L.left = 4; L.roll = 1;
        if (L.p <= 0) { P.loan = null; log("🦈", nm(P) + "이 대출을 다 갚았어요"); }
        else { log("🦈", nm(P) + "이 " + won(paid) + "만 갚고 만기를 연장했어요. 남은 원금 " + won(L.p) + " (20% 가산), 4턴 뒤"); sayText(P, ["한 번만 봐 주세요 ㅠ", "다음엔 꼭 갚을게!", "상어 형님 제발…"][Math.floor(Math.random() * 3)]); }
      }
      else { P.loan = null; log("🦈", nm(P) + "이 대출을 못 갚아 상어가 땅을 압류해요"); pay(P, null, L.p); }
    }
  }
  // 절박함 0~1: 빚이 많고 만기가 가까울수록 커져요. 침착한 성격은 덜 흔들려요
  function desperation(P) {
    var L = P.loan; if (!L || P.out) return 0;
    var dd = devilDef(P), calm = dd ? dd.calm : 0.3;
    return Math.min(1, (0.35 + 0.55 * (1 - L.left / LOAN_TERM)) * (1 - calm * 0.8));
  }

  // 🏦 플레이어끼리 저당 대출: 땅을 담보로 다른 플레이어에게 돈을 빌려요
  // , 빌리는 돈 = 취득가의 50%, 갚을 땐 빌려준 사람 성격에 따른 이자를 한 번에
  // , 저당 잡힌 땅에 착지하면 이용료가 없어요. 저당 땅은 호텔 건설/거래/경매/헐값 정리가 안 돼요
  // , 빌린 사람이 파산하면 땅은 빌려준 사람에게: 인수 수수료(취득가의 25%)를 내고 가져가요. 돈이 없으면 나중에 내고 인수해도 돼요
  var MORT_LTV = 0.5, MORT_FEE = 0.25;
  function mortOf(i) { return (G.mort || {})[i] || null; }
  function claimOf(i) { return (G.claim || {})[i] || null; }
  function acqOf(i) { var o = G.own[i]; return (o && o.pay) || TILES[i].p; }
  function mortRate(L) { var d = devilDef(L); return !d ? 0.08 : d.mortRate || 0.1; }
  function freeLand(k) { return Object.keys(G.own).map(Number).filter(function (i) { return G.own[i].by === k && !mortOf(i); }); }
  function makeMort(i, B, L, amt, rate) {
    G.mort = G.mort || {};
    B.cash += amt; L.cash -= amt;
    G.mort[i] = { b: pi(B), l: pi(L), amt: amt, rep: Math.round(amt * (1 + rate) / 100) * 100, acq: acqOf(i) };
    if (B === me()) notify(amt, TILES[i].n + " - 저당 대출 (" + L.n + ")");
    if (L === me()) notify(-amt, TILES[i].n + " - 저당 대출 해 줌 (" + B.n + ")");
    log("🏦", nm(B) + "이 " + TILES[i].n + "을 저당 잡히고 " + nm(L) + "에게 " + won(amt) + "을 빌렸어요. 갚을 돈 " + won(G.mort[i].rep));
  }
  function repayMort(i) {
    var m = mortOf(i); if (!m) return false;
    var B = G.pl[m.b], L = G.pl[m.l]; if (B.cash < m.rep) return false;
    B.cash -= m.rep; if (L && !L.out) L.cash += m.rep;
    if (B === me()) notify(-m.rep, TILES[i].n + " - 저당 상환");
    if (L === me()) { notify(m.rep, TILES[i].n + " - 저당 상환 받음 (" + B.n + ")"); }
    delete G.mort[i];
    log("🔓", nm(B) + "이 " + TILES[i].n + " 저당을 풀었어요. " + won(m.rep) + " 상환");
    return true;
  }
  // 파산한 사람의 저당 땅은 빌려준 사람에게, 빌려준 사람이 파산하면 저당은 사라져요
  function mortOnBankrupt(p) {
    var k = pi(p), M = G.mort || {};
    Object.keys(M).forEach(function (i) {
      var m = M[i]; i = +i;
      if (m.l === k) { delete M[i]; log("🧾", nm(p) + "이 파산해서 " + TILES[i].n + " 저당이 사라졌어요"); return; }
      if (m.b !== k) return;
      var L = G.pl[m.l], o = G.own[i], lv = (o && o.lv) || 0, fee = Math.round(m.acq * MORT_FEE / 100) * 100;
      delete M[i];
      if (!L || L.out) return;
      delete G.own[i];
      if (L.cash >= fee + (L === me() ? 0 : 20000)) {
        L.cash -= fee; G.own[i] = { by: m.l, lv: lv, pay: m.acq };
        if (L === me()) { unlock("mortwin"); notify(-fee, TILES[i].n + " - 저당 땅 인수 수수료"); setTimeout(function () { deedPop(i); }, 400); }
        log("🏦", (L === me() ? me().e + " 내가" : nm(L) + "이") + " 저당 잡은 " + TILES[i].n + "을 인수했어요. 수수료 " + won(fee));
      } else {
        G.claim = G.claim || {}; G.claim[i] = { by: m.l, fee: fee, lv: lv, acq: m.acq };
        log("⏳", TILES[i].n + "은 " + nm(L) + "의 인수 대기 땅이 됐어요. 수수료 " + won(fee) + "을 내면 가져가요");
      }
    });
  }
  function payClaim(i) {
    var c = claimOf(i); if (!c) return false;
    var P = G.pl[c.by]; if (!P || P.out || P.cash < c.fee) return false;
    P.cash -= c.fee; G.own[i] = { by: c.by, lv: c.lv, pay: c.acq }; delete G.claim[i];
    if (P === me()) { unlock("mortwin"); notify(-c.fee, TILES[i].n + " - 저당 땅 인수"); deedPop(i); if (groupFull(TILES[i].g, 0)) unlock("mono"); }
    log("🏦", nm(P) + "이 " + TILES[i].n + "을 수수료 " + won(c.fee) + "에 인수했어요");
    return true;
  }
  // 악마 차례 시작: 여유가 생기면 저당을 갚고, 인수 대기 땅을 가져가요
  function devilMortSettle(P) {
    var k = pi(P);
    Object.keys(G.mort || {}).forEach(function (i) { var m = G.mort[i]; if (m && m.b === k && P.cash >= m.rep + 80000) repayMort(+i); });
    Object.keys(G.claim || {}).forEach(function (i) { var c = G.claim[i]; if (c && c.by === k && P.cash >= c.fee + 20000) payClaim(+i); });
  }
  // 악마가 돈이 궁하면 땅을 저당 잡히고 빌리러 와요 (먼저 나에게, 거절하면 다른 악마에게)
  async function devilMortgage(P) {
    if (P.out || G.over || P.cash >= 40000 || P.mm) return;
    var lands = freeLand(pi(P)).sort(function (a, b) { return TILES[b].p - TILES[a].p; }); if (!lands.length) return;
    if (Math.random() > 0.55) return;
    var i = lands[0], amt = Math.round(acqOf(i) * MORT_LTV / 1000) * 1000, M = me(), t = TILES[i];
    var myRate = 0.1, rep = Math.round(amt * (1 + myRate) / 100) * 100, fee = Math.round(acqOf(i) * MORT_FEE / 100) * 100;
    if (!M.out && !offerCool() && M.cash >= amt + 10000 && !(G.ban && G.ban[pi(P)] > (G.played || 0))) {
      sayText(P, ["땅 맡길 테니 돈 좀 빌려줘…", "급해서 그래, 저당 잡혀 줄게", "이자 쳐서 꼭 갚을게!"][Math.floor(Math.random() * 3)]);
      var yes = await offerSheet('<div class="grab"></div><div class="title" style="font-size:20px">🏦 ' + nm(P) + "의 저당 대출 요청</div>" +
        '<div class="trade-deed">' + deedHTML(i) + "</div>" +
        '<div class="sub" style="text-align:center;margin:6px 0 4px">' + P.n + "이 " + t.n + "을 담보로 맡기고 돈을 빌려 달래요</div>" +
        '<div class="mortinfo"><div><span>빌려줄 돈</span><b>' + won(amt) + '</b></div><div><span>돌려받을 돈</span><b class="up">' + won(rep) + " (+10%)</b></div>" +
        '<div><span>저당 중 이용료</span><b class="dn">없음</b></div><div><span>' + P.n + " 파산하면</span><b>땅이 내 것, 수수료 " + won(fee) + "</b></div></div>" +
        '<div class="tw-btns"><button class="primary" data-town="pofy">빌려줄게요</button><button class="ghost" data-town="pofn">안 돼요</button></div>');
      if (yes === true && G.own[i] && G.own[i].by === pi(P) && !mortOf(i) && M.cash >= amt) { makeMort(i, P, M, amt, myRate); save(); draw(); return; }
      log("🙅", nm(P) + "의 저당 대출 요청을 거절했어요");
    }
    var lenders = G.pl.filter(function (x, k) { return k > 0 && x !== P && !x.out && x.cash >= amt + (x.mm ? 40000 : 120000); }).sort(function (a, b) { return (b.mm ? 1 : 0) - (a.mm ? 1 : 0) || b.cash - a.cash; });
    if (lenders.length) { makeMort(i, P, lenders[0], amt, lenders[0].mm ? 0.02 : mortRate(lenders[0])); if (lenders[0].mm) log("🐐", "회장님이 " + P.n + "의 저당을 이자 2%로 받아 줬어요. 악마 자금 관리엔 협조적이에요"); draw(); }
  }
  // 내가 내 땅을 저당 잡히고 악마에게 빌리기
  async function myMortgage() {
    var M = me(), mine = freeLand(0);
    if (!mine.length) { toast("저당 잡힐 수 있는 내 땅이 없어요"); return; }
    var i = await pickMyLand("저당 잡힐 땅을 골라요", mine); if (i == null) { fsHide(); return; }
    var amt = Math.round(acqOf(i) * MORT_LTV / 1000) * 1000, fee = Math.round(acqOf(i) * MORT_FEE / 100) * 100;
    var lenders = G.pl.filter(function (x, k) { return k > 0 && !x.out; });
    fsShow("debt", '<div class="fs-top debt-top mort-top"><b>🏦 누구에게 빌릴까요?</b><span>' + esc(TILES[i].n) + " 담보, " + won(amt) + '</span></div><div class="fs-body">' +
      '<p class="fs-p">저당 잡힌 동안 이 땅에 누가 서도 <b>이용료를 못 받아요</b>. 내가 파산하면 빌려준 악마가 수수료 ' + won(fee) + "을 내고 가져가요.</p>" +
      lenders.map(function (L) {
        var cr = G.credit || 0, ok = !L.mm && cr < 3 && L.cash >= amt + 30000 && (L.irr || 0) < 70 && !(G.ban && G.ban[pi(L)] > (G.played || 0)), r = mortRate(L) + 0.03 * cr;
        return '<button class="opt"' + (ok ? ' data-town="pk_l' + pi(L) + '"' : " disabled") + "><span>" + L.e + "</span><b>" + esc(L.n) + "</b><small>" +
          (ok ? "갚을 때 " + won(Math.round(amt * (1 + r) / 100) * 100) + ", 이자 " + Math.round(r * 100) + "%" : (L.mm ? "🐐 “인간에게 빌려줄 돈은 없네”" : (G.credit || 0) >= 3 ? "💳 신용 등급이 낮아서 거절" : (L.irr || 0) >= 70 ? "😡 짜증 나서 안 빌려준대요" : "빌려줄 돈이 없어요")) + "</small></button>";
      }).join("") +
      '<div class="fs-btns"><button class="ghost" data-town="pk_no">취소</button></div></div>');
    var pk = await waitPick(); fsHide();
    if (!/^l\d+$/.test(pk || "")) return;
    var L = G.pl[+pk.slice(1)];
    if (!L || L.out || L.cash < amt || !G.own[i] || G.own[i].by !== 0 || mortOf(i)) return;
    makeMort(i, M, L, amt, mortRate(L) + 0.03 * (G.credit || 0)); G.credit = (G.credit || 0) + 1;
    log("💳", "신용 등급 " + ["A", "B", "C", "D"][Math.min(3, G.credit)] + ", 빚을 질수록 이자가 오르고, D 등급이면 악마들이 안 빌려줘요");
    sayText(L, ["이자 꼭 쳐서 갚아라 ㅎㅎ", "파산하면 그 땅 내 거다~", "좋은 거래야, 좋은 거래"][Math.floor(Math.random() * 3)]);
  }
  function mortBarHTML() {
    var rows = [];
    Object.keys(G.mort || {}).forEach(function (i) {
      var m = G.mort[i], B = G.pl[m.b], L = G.pl[m.l];
      if (m.b === 0) rows.push('<div class="mortbar"><span>🔒 ' + TILES[i].n + " 저당, " + L.e + " " + L.n + "에게 " + short(m.rep) + '원</span><button data-town="mrep' + i + '"' + (me().cash < m.rep ? " disabled" : "") + ">갚기</button></div>");
      else if (m.l === 0) rows.push('<div class="mortbar lend"><span>🏦 ' + B.e + " " + B.n + "의 " + TILES[i].n + " 담보, 받을 돈 " + wonS(m.rep) + "원</span></div>");
    });
    Object.keys(G.claim || {}).forEach(function (i) {
      var c = G.claim[i]; if (c.by !== 0) return;
      rows.push('<div class="mortbar claim"><span>⏳ ' + TILES[i].n + " 인수 대기, 수수료 " + short(c.fee) + '원</span><button data-town="mclm' + i + '"' + (me().cash < c.fee ? " disabled" : "") + ">인수하기</button></div>");
    });
    return rows.join("");
  }

  var AUC_MIN = 1000, AUC_FEE = 3000;   // 🎟️ 경매 참가비: 봉투를 내는 사람마다 3,000원 (돌려받지 못해요. 🐷 티끌 저금통으로)
  // 🔨 경매: 가장 큰 금액을 부른 사람이 권리증을 가져가요
  // 🦅 경매 사냥꾼 경계: 사람이 돈을 아껴 두었다가 남들이 쪼들릴 때 경매에서 헐값에 낚아채는 수법을 악마들이 기억해요
  // , 판을 넘어 쌓이는 헐값 낙찰 기록(pp-town-hawk) + 연승 기록 + 이번 판 헐값 낙찰로 경계 수준(0~1)을 정해요
  function hawk() {
    var h = 0, st = 0;
    try { h = Number(LS.get("pp-town-hawk") || 0); st = Number(LS.get("pp-town-streak") || 0); } catch (e) {}
    var hl = []; try { hl = hallGet().slice(0, 10); } catch (e) {}
    var wr = hl.length >= 5 ? hl.filter(function (x) { return x.w; }).length / hl.length : 0;   // 📊 최근 10판 승률 70% 넘으면 경계 최대
    return (wr >= 0.7 ? 1 : Math.min(1, h / 4 + st / 8 + (G.hawkG || 0) * 0.3 + (G.spy === "auc" ? 0.3 : 0))) * Math.min(1, skill() + 0.15);
  }
  var AUC_FLOOR = 0.6, AUC_CAP = 3, AUC_NEED = 0;   // 📉 최저 낙찰가: 가치의 60%, (AUC_CAP은 옛 규칙, 지금은 안 써요)
  function aucCapped(P) { return false; }   // 🔓 경매 낙찰 횟수 제한 없음 (누구나 언제든 참여)
  function bankHeld(i) { return G.bankHold && G.bankHold[i] != null && G.bankHold[i] > (G.played || 0); }
  // 🧱 악마 최소 현금선: 땅값 평균의 1.5배
  function cashFloor() { var ps = TILES.filter(function (t) { return t.t === "p" && t.p; }); var a = ps.reduce(function (x, t) { return x + t.p; }, 0) / (ps.length || 1); return Math.round(a * 1.5 / 1000) * 1000; }
  // 🤝 악마끼리 무이자 대출 + 🏦 땅 저당으로 비상금 마련: 경매 때 빈털터리가 되지 않게 현금선을 지켜요
  function devilCashKeep(P) {
    if (P.out || G.over || skill() < 0.7) return;
    var k = pi(P), fl = cashFloor();
    G.dloan = (G.dloan || []).filter(function (L) { return !G.pl[L.f].out && !G.pl[L.t].out; });
    G.dloan = G.dloan.filter(function (L) {   // 여유가 생기면 갚아요
      if (L.t !== k || P.cash < L.a + fl + 20000) return true;
      P.cash -= L.a; G.pl[L.f].cash += L.a; log("🤝", nm(P) + "이 " + G.pl[L.f].n + "에게 빌린 " + won(L.a) + "을 갚았어요"); return false;
    });
    if (P.cash >= fl || P.mm) return;   // 🐐 회장님은 남에게 빌리지 않아요 (빌려줄 뿐)
    var need = Math.round((fl - P.cash) / 1000) * 1000;
    // 🐐 회장님은 악마들의 자금 관리에 아주 협조적이에요: 여유만 있으면 먼저 빌려줘요
    var Lr = devilsAlive().filter(function (x) { return x !== P && (x.mm ? x.cash >= need + 60000 : x.cash >= fl + need + 30000); }).sort(function (a, b) { return (b.mm ? 1 : 0) - (a.mm ? 1 : 0) || b.cash - a.cash; })[0];
    if (Lr && need > 0) {
      Lr.cash -= need; P.cash += need; G.dloan.push({ f: pi(Lr), t: k, a: need });
      log("🤝", nm(Lr) + "이 " + P.n + "에게 무이자로 " + won(need) + "을 빌려줬어요. 경매 때 빈털터리가 되지 않으려고요"); return;
    }
    var lands = freeLand(k).filter(function (i) { return !G.own[i].lv; }).sort(function (a, b) { return TILES[a].p - TILES[b].p; });
    for (var n = 0; n < lands.length && P.cash < fl; n++) {
      var i = lands[n], amt = Math.round(acqOf(i) * MORT_LTV / 1000) * 1000;
      var L2 = devilsAlive().filter(function (x) { return x !== P && x.cash >= amt + (x.mm ? 40000 : 60000); }).sort(function (a, b) { return (b.mm ? 1 : 0) - (a.mm ? 1 : 0) || b.cash - a.cash; })[0];
      if (!L2 || amt < 1000) break;
      makeMort(i, P, L2, amt, L2.mm ? 0.02 : mortRate(L2)); log("🏦", nm(P) + "은 경매 비상금을 마련하려고 일부러 땅을 저당 잡혔어요");
    }
  }
  // 🕵️ 내 전략 기록 (판마다 한 줄): 경매형, 독점형, 현금형, 땅형
  function styleRec() { try { return JSON.parse(LS.get("pp-town-style") || "[]") || []; } catch (e) { return []; } }
  function myStyle() {
    var c = { auc: 0, mono: 0, cash: 0 }, best = null;
    styleRec().slice(0, 5).forEach(function (x) { if (c[x] != null) c[x]++; });
    Object.keys(c).forEach(function (k) { if (c[k] >= 2 && (!best || c[k] > c[best])) best = k; });
    return best;
  }
  var STYLE_N = { auc: "🔨 경매 사냥형", mono: "🏨 독점형", cash: "💰 현금 쌓기형" };
  // 🧠 판 사이 학습: 내가 자주 가졌던 동네 TOP 2
  function favG() {
    var m = {}; try { m = JSON.parse(LS.get("pp-town-mygroups") || "{}") || {}; } catch (e) {}
    return Object.keys(m).filter(function (g) { return m[g] >= 2; }).sort(function (a, b) { return m[b] - m[a]; }).slice(0, 2);
  }
  function styleSave() {
    try {
      var mono = Object.keys(GROUPS).some(function (g) { return groupFull(g, 0); });
      var st = ((G.aucW || {})[0] || 0) >= 1 ? "auc" : mono ? "mono" : (G.hoardN || 0) >= 3 ? "cash" : "land";
      var r = styleRec(); r.unshift(st); LS.set("pp-town-style", JSON.stringify(r.slice(0, 10)));
      var m = {}; try { m = JSON.parse(LS.get("pp-town-mygroups") || "{}") || {}; } catch (e) {}
      Object.keys(m).forEach(function (g) { m[g] = Math.round(m[g] * 0.8 * 10) / 10; });
      var mine = {}; Object.keys(G.own).forEach(function (i) { if (G.own[i].by === 0) mine[TILES[i].g] = 1; });
      Object.keys(mine).forEach(function (g) { m[g] = (m[g] || 0) + 1; });
      LS.set("pp-town-mygroups", JSON.stringify(m));
    } catch (e) {}
  }
  // 🏛️ 은행 땅은 그 동네에 땅이 있는 사람만 정가에 살 수 있어요
  function bankOk(i, k) { return !bankHeld(i) || groupTiles(TILES[i].g).some(function (x) { return G.own[x] && G.own[x].by === k; }); }
  // 🧲 이 칸만 사면 내가 독점인가요?
  function blocksMe(i) { var gt = groupTiles(TILES[i].g); return gt.length > 1 && gt.every(function (x) { return x === i || (G.own[x] && G.own[x].by === 0); }); }
  // 🎲 악마 연합 몰이: 한 칸만 남은 동네를 악마끼리 넘겨 독점을 만들어요
  function devilConsolidate() {
    if (G.over) return;
    // 🐐 악마들의 행동 강령: 회장님께 몰아드린다. 회장님 지역의 마지막 한 칸을 가진 악마는 땅값 30%에 회장님께 바쳐요
    var MM = devilsAlive().filter(function (x) { return x.mm; })[0];
    if (MM) {
      var kM = pi(MM), cand = [];
      devilsAlive().forEach(function (D) { if (D === MM) return; freeLand(pi(D)).forEach(function (xi) { if (!G.own[xi].lv) cand.push([D, xi]); }); });
      for (var q = 0; q < cand.length; q++) {
        var D0 = cand[q][0], xi = cand[q][1], oth = groupTiles(TILES[xi].g).filter(function (y) { return y !== xi; });
        if (!oth.length || !oth.every(function (y) { return G.own[y] && G.own[y].by === kM; })) continue;
        var pr0 = Math.round(TILES[xi].p * 0.3 / 1000) * 1000;
        if (MM.cash < pr0 + 10000) continue;
        MM.cash -= pr0; D0.cash += pr0; G.own[xi] = { by: kM, lv: 0, pay: pr0 }; deedFly(xi, pi(D0), kM);
        log("🐐", nm(D0) + "이 " + TILES[xi].n + "을 회장님께 " + won(pr0) + "(땅값 30%)에 바쳤어요. " + GROUPS[TILES[xi].g].name + " 회장님 독점!");
        sayText(D0, ["회장님 뜻대로! 🙇", "충성! 이 땅은 회장님 것", "회장님께 몰아드립니다~"][Math.floor(Math.random() * 3)]);
        setTimeout(function () { sayText(MM, "질서 있게 가세. 시장은 혼란을 벌하지."); }, 900); return;
      }
    }
    if (skill() < 0.7) return;
    var gs0 = Object.keys(GROUPS);
    for (var n = 0; n < gs0.length; n++) {
      var gt = groupTiles(gs0[n]); if (gt.length < 2) continue;
      var by = {}; gt.forEach(function (x) { var o = G.own[x]; if (o && o.by > 0) (by[o.by] = by[o.by] || []).push(x); });
      var ks = Object.keys(by); if (ks.length !== 2) continue;
      if (gt.some(function (x) { return !G.own[x] || G.own[x].by === 0; })) continue;
      var a = +(by[ks[0]].length >= by[ks[1]].length ? ks[0] : ks[1]), b = a === +ks[0] ? +ks[1] : +ks[0];
      if (by[b].length !== 1 || G.pl[b].mm) continue;   // 회장님 땅은 아무도 못 가져가요
      var x = by[b][0], A = G.pl[a], B = G.pl[b], t = TILES[x];
      if (A.out || B.out || mortOf(x) || G.own[x].lv || A.cash < t.p + 20000) continue;
      A.cash -= t.p; B.cash += t.p; G.own[x] = { by: a, lv: 0, pay: t.p }; deedFly(x, b, a);
      log("🎲", nm(B) + "이 " + t.n + "을 " + nm(A) + "에게 " + won(t.p) + "에 몰아줬어요. " + GROUPS[t.g].name + " 악마 독점!");
      sayText(A, ["고마워 동료~ 독점 완성 😈", "이제 호텔 올린다!", "연합의 힘이지"][Math.floor(Math.random() * 3)]);
      return;
    }
  }
  // 🎭 역경매 함정: 싼 땅 경매로 돈을 쓰게 한 뒤, 바로 비싼 땅 경매를 열어요 (판마다 한 번)
  async function trapAuction() {
    if (skill() < 0.7 || G.trapDone || G.over || me().out || me().cash < 150000 || G.vary === "noAuc") return;
    if (Math.random() > 0.25) return;
    var cands = [];
    devilsAlive().forEach(function (D) { freeLand(pi(D)).forEach(function (i) { if (!G.own[i].lv && !blocksMe(i)) cands.push({ D: D, i: i }); }); });
    var ex = TILES.map(function (t, i) { return i; }).filter(function (i) { return TILES[i].t === "p" && !G.own[i] && !bankHeld(i) && !(G.sale && G.sale[i]) && !claimOf(i); }).sort(function (a, b) { return TILES[b].p - TILES[a].p; })[0];
    if (!cands.length || ex == null) return;
    var c = cands.sort(function (a, b) { return TILES[a.i].p - TILES[b.i].p; })[0];
    G.trapDone = 1;
    log("🎭", nm(c.D) + "이 " + TILES[c.i].n + "을 급매 경매에 내놓았어요");
    await auction(c.i, c.D, "🎭 " + esc(c.D.n) + "의 급매 경매");
    if (G.own[c.i] && G.own[c.i].by === 0 && !G.own[ex] && !G.over) {
      log("🎭", "함정이었어요! 돈을 쓴 틈을 노려 바로 " + TILES[ex].n + " 경매가 열려요");
      await auction(ex, null, "🎭 연속 경매, 방금 돈을 쓴 틈을 노려요");
    }
  }
  // 🌀 판 시작: 정보전, 현상금, 변형 규칙
  function gameStartTricks() {
    var sk = skill();
    var sty = myStyle();
    if (sk >= 0.6 && sty) { G.spy = sty; log("🕵️", "악마들이 두더지에게 내 전략을 샀어요: " + STYLE_N[sty] + ", 맞춤 대응을 준비했대요"); }
    var fg = favG(); if (sk >= 0.6 && fg.length) log("🧠", "악마들이 내가 좋아하는 동네(" + fg.map(function (g) { return GROUPS[g].name; }).join("/") + ")를 기억해요. 먼저 사들일 거래요");
    var st = 0; try { st = Number(LS.get("pp-town-streak") || 0); } catch (e) {}
    if (st >= 3) { G.bounty = Math.min(300000, 50000 * (st - 2)); log("🎯", st + "연승 현상금 " + won(G.bounty) + "이 내 목에 걸렸어요. 현상금 사냥 중인 악마 땅 이용료 +10%"); }
    var V = ["noAuc", "sub2", "hot"], v = V[Math.floor(Math.random() * V.length)]; G.vary = v;
    if (v === "hot") { var gk = Object.keys(GROUPS); G.hotG = gk[Math.floor(Math.random() * gk.length)]; }
    log("🌀", "이번 판 변형 규칙, " + (v === "noAuc" ? "🚫 경매 없음 (안 산 빈 땅은 그냥 넘어가요)" : v === "sub2" ? "🏗️ 청약 자주 (2라운드마다)" : "🔥 " + GROUPS[G.hotG].name + " 이용료 2배"));
  }
  // 💼 현금 보유세: 사람이 땅은 안 사고 현금만 쌓으면 악마들이 구청에 민원을 넣어요
  function cashTax() {
    var M = me(); if (!M.out && hoarding() >= 0.5) G.hoardN = (G.hoardN || 0) + 1;
    if (M.out || G.over || skill() < 0.6 || hoarding() < 0.5) return;
    if ((G.played || 0) - (G.taxAt == null ? -99 : G.taxAt) < 6) return;
    var ds = devilsAlive(); if (!ds.length) return;
    var avg = ds.reduce(function (a, p) { return a + Math.max(0, p.cash); }, 0) / ds.length;
    var tax = Math.max(5000, Math.round((M.cash - avg) * 0.08 / 1000) * 1000); if (M.cash < tax + 20000) return;
    G.taxAt = G.played || 0; M.cash -= tax; G.pot = (G.pot || 0) + tax; notify(-tax, "현금 보유세");
    log("💼", "악마들이 구청에 민원을 넣어 현금 보유세 " + won(tax) + "이 나왔어요. 땅은 안 사고 현금만 쌓았대요 (🐷 저금통으로)");
    toast("💼 현금 보유세 −" + won(tax) + ", 악마들의 민원");
  }
  // 💰 사람이 땅은 안 사고 현금만 쌓고 있나요? (악마 평균보다 훨씬 많은 현금, 땅은 적게)
  function hoarding() {
    var M = me(), ds = devilsAlive(); if (!M || M.out || !ds.length) return 0;
    var avg = ds.reduce(function (a, p) { return a + Math.max(0, p.cash); }, 0) / ds.length || 1;
    var lands = Object.keys(G.own).filter(function (i) { return G.own[i].by === 0; }).length;
    var th = G.spy === "cash" ? 1.1 : 1.25, r = M.cash / avg; return r > th && lands <= 4 ? Math.min(1, (r - th) / 1.25 + 0.35) : 0;
  }
  // ⚠️ 곧 경매가 터질 판인가요? (누군가 돈이 바닥이거나 빚에 쫓겨요)
  function aucRisk() { return G.pl.filter(function (p) { return !p.out && (p.cash < 80000 || p.loan); }).length ? 1 : 0; }
  // 🏦 경매용 비상금: 실력 있는 악마는 경매에서 밀리지 않으려고 일부러 현금을 남겨 둬요
  function aucReserve(P) {
    var s = skill(); if (s < 0.6 || P === me()) return 0;
    var base = 25000 + 110000 * hawk() + 70000 * hoarding() + 50000 * aucRisk();
    var rich = devilsAlive().slice().sort(function (a, b) { return b.cash - a.cash; })[0] === P;   // 👀 가장 부자인 악마가 '경매 담당'으로 더 많이 쥐고 있어요
    var dg = devilDef(P) || {};
    return Math.round(base * s * (rich ? 1.3 : 1) * (dg.hawkish ? 1.4 : dg.grade === "A" ? 1.2 : 1) / 1000) * 1000;
  }
  function bidValue(P, i, lv) {
    var t = TILES[i], d = devilDef(P), v = t.p * (1 + (lv || 0) * HOTEL_COST);
    var gain = groupTiles(t.g).filter(function (x) { return G.own[x] && G.own[x].by === pi(P); }).length;
    var nw = disOn(t.g), f = (0.65 + Math.random() * 0.6) * (gain ? 1.35 : 1) * (nw ? (nw.kind === "good" ? 1.3 : 0.7) : 1) * ((d && d.auc) || 1) * (1 + 0.2 * skill() + (gain ? 0.25 * skill() : 0));
    var hk = hawk(), hd = hoarding(), sk = skill(), meBid = !me().out && auction._seller !== me();
    f *= ({ A: 1.1, B: 1.04 })[d && d.grade] || 1;   // 🏛️ 등급이 높을수록 경매 판단이 날카로워요
    if (P.mm) f = (gain ? 1.25 : 1) * (nw ? (nw.kind === "good" ? 1.2 : 0.75) : 1);   // 🐐 감정 없이 계산된 값만 불러요
    var wy = P.mm ? 0 : (P.wary || 0) * (meBid ? 1 - 0.7 * hk : 1);   // 😰 비싸게 산 기억: 단계마다 12% 낮게, 사냥꾼이 노리는 경매에선 겁을 덜 내요
    if (sk >= 0.6 && blocksMe(i) && P !== me()) f *= 1.5;   // 🧲 내 독점을 막는 칸은 비싸게라도
    if (meBid && sk >= 0.6) {
      // 🛡️ 헐값 낙찰 막기: 사람이 노리는 경매면 땅값 근처 아래로는 안 적어요. 현금을 쌓아 둔 사람이면 더 높게
      var floor = (0.8 + 0.25 * hk + 0.15 * hd) * sk;
      if (f < floor) f = floor + Math.random() * 0.08;
    }
    return Math.min(P.cash - 20000 - wy * 20000, wy >= 2 ? Math.round(v / 1000) * 1000 : Infinity, Math.round(v * f * (1 - 0.12 * wy) / 1000) * 1000);
  }
  async function auction(i, seller, why) {
    // ✉️ 비공개 봉투 입찰: 모두 한 번만 적어 내고, 남이 얼마를 썼는지는 끝까지 몰라요
    if (G.vary === "noAuc" && !seller) { log("🌀", TILES[i].n + ", 이번 판은 경매 없음 규칙, 그냥 넘어가요"); return; }
    var t = TILES[i], lv = G.own[i] ? G.own[i].lv || 0 : 0;
    var ps = G.pl.filter(function (p) { return !p.out && p !== seller; }), wasAuto = AUTO, meIn = seller !== me() && !me().out, bids = [];   // 자동 굴리기 중엔 경매에 끼어들지 않아요
    AUTO = false; auction._seller = seller;
    function env(list, msg, open2) {
      return '<div class="envs">' + list.map(function (P) { return '<div class="env' + (open2 ? " opened" : "") + '"><span>✉️</span><small>' + P.e + " " + P.n + "</small></div>"; }).join("") + "</div>" + (msg ? '<div class="auc-msg">' + msg + "</div>" : "");
    }
    function screen(body) {
      fsShow("auc", '<div class="fs-top auc-top"><b>🔨 티끌 경매장, 비공개 입찰</b><span>' + esc(why) + '</span></div><div class="fs-body">' +
        '<div class="trade-deed">' + deedHTML(i) + "</div>" + (lv ? '<div class="sub" style="text-align:center">🏨 호텔 포함</div>' : "") + body + "</div>");
    }
    sfx("buy");
    // 악마들은 몰래 봉투를 써요
    var fairA = t.p * (1 + lv * HOTEL_COST), minP = Math.round(fairA * AUC_FLOOR / 1000) * 1000, passed = G.passed === i, hogUsed = false;
    AUC_NEED = passed ? Math.ceil(minP * 1.2 / 1000) * 1000 : minP;
    G.aucW = G.aucW || {};
    ps.forEach(function (P) { if (P === me() || aucCapped(P)) return; var v = bidValue(P, i, lv); if (v >= 1000 && P.cash >= v + AUC_FEE) bids.push({ P: P, v: v }); });
    // 🤝 악마 공동 입찰: 사람이 헐값을 노리는 경매면 악마들이 돈을 모아 대표 한 명에게 몰아줘요
    var pool = null, hk0 = hawk(), hd0 = hoarding();
    if (meIn && skill() >= 0.6 && hk0 + hd0 > 0.2) {
      var dv = ps.filter(function (P) { return P !== me(); }).sort(function (a, b) { return b.cash - a.cash; });
      if (dv.length) {
        dv = dv.filter(function (P) { return !aucCapped(P); });
      var lead = dv[0] || { cash: 0 }, fairV = t.p * (1 + lv * HOTEL_COST), target = Math.round(fairV * (0.85 + 0.25 * hk0 + 0.1 * hd0) * skill() / 1000) * 1000;
        var give = lead.mm ? [] : dv.slice(1).map(function (P) { return { P: P, g: Math.max(0, Math.round((P.cash - 30000 - AUC_FEE) * 0.6 / 1000) * 1000) }; }).filter(function (x) { return x.g > 0; });
        var room = lead.cash - 15000 - AUC_FEE + give.reduce(function (a, x) { return a + x.g; }, 0);
        var cur = bids.filter(function (b) { return b.P === lead; })[0];
        if (dv.length && target >= 1000 && room >= target && (!cur || cur.v < target)) {
          var need = Math.max(0, target + AUC_FEE + 15000 - lead.cash), moved = 0;
          give.forEach(function (x) { if (moved >= need) return; var m = Math.min(x.g, need - moved); x.P.cash -= m; lead.cash += m; moved += m; x.m = m; });
          if (cur) cur.v = target; else bids.push({ P: lead, v: target });
          pool = { lead: lead, give: give.filter(function (x) { return x.m; }) };
          if (pool.give.length) log("🤝", "악마들이 " + t.n + " 경매에 돈을 모아 " + nm(lead) + "에게 몰아줬어요 (" + pool.give.map(function (x) { return x.P.n + " " + short(x.m); }).join(", ") + ")");
        }
      }
    }
    // 😈 악마의 말: 수법을 안다고 비웃거나(🦅), 관심 없는 척 블러핑해요(실제론 높게 써냈어요)
    // 📉 악마도 최저 낙찰가를 알아요: 미달 봉투는 안 내요 (참가비만 날리니까), 값어치가 있으면 최저가에 맞춰 써요
    bids = bids.filter(function (b) {
      if (b.P === me() || b.v >= minP) return true;
      var room = b.P.cash - AUC_FEE - (b.P.mm ? 15000 : 8000), smart = b.P.mm || skill() >= 0.5 || b.v >= minP * 0.75;
      if (smart && room >= minP) { b.v = minP + (b.P.mm ? 0 : 1000 * Math.floor(Math.random() * 3)); return true; }
      return false;
    });
    var talk = "", bluffP = null;
    if (meIn && skill() >= 0.6 && bids.length) {
      var hiB = bids.slice().sort(function (a, b) { return b.v - a.v; })[0], dvs = ps.filter(function (P) { return P !== me(); });
      var say1 = function (P, line) { if (P.mm) line = mmVoice(line); talk = P.e + " " + P.n + ": “" + bsn(line, P) + "”"; sayText(P, line); };
      if (hawk() > 0.3 && Math.random() < 0.6) say1(dvs[Math.floor(Math.random() * dvs.length)] || hiB.P, ["또 헐값 노리지? 이번엔 안 돼 😈", "돈 아껴 둔 거 다 알아 ㅋㅋ", "경매만 기다렸지? 우리도 기다렸어", "연승 행진은 오늘 끝이야"][Math.floor(Math.random() * 4)]);
      else if (hiB.v >= fairA * 0.9 && Math.random() < 0.6 && !hiB.P.mm && (bluffP = hiB.P)) say1(hiB.P, ["이 땅 별로 관심 없어~", "난 패스할까 봐", "이 동네는 별로더라"][Math.floor(Math.random() * 3)]);
    }
    // 👀 악마 표정: 봉투 금액이 은근히 드러나요 (블러핑한 악마는 반대로, 실력 있는 악마는 가끔 포커페이스)
    var faces = ps.filter(function (P) { return P !== me(); }).map(function (P) {
      var b = bids.filter(function (x) { return x.P === P; })[0], r = b ? b.v / fairA : 0, f = r >= 0.9 ? "😏" : r >= 0.6 ? "😐" : "😰";
      if (bluffP === P) f = "😰"; else if (Math.random() < skill() * 0.3) f = ["😏", "😐", "😰"][Math.floor(Math.random() * 3)];
      return P.e + f;
    }).join(" ");
    if (meIn && aucCapped(me())) {   // 🔒 조용히 빠지지 않고, 왜 못 들어가는지 화면으로 알려 줘요
      log("🔒", "이번 판 경매 낙찰 " + AUC_CAP + "번을 채워서 " + t.n + " 경매엔 봉투를 낼 수 없어요"); meIn = false;
      await dfWait();
      screen('<div class="aucpoor">🔒 이번 판에 경매로 땅을 ' + AUC_CAP + '번 낙찰받아서 이번 경매엔 봉투를 낼 수 없어요 (경매 사냥 방지, 모든 플레이어 동일)</div>' + env(ps.filter(function (P) { return P !== me(); }), "악마들끼리 봉투를 내요…"));
      await sleepReal(2200);
    }
    if (meIn) {
      AUC_MIN = 1000;
      var hogCost = 501 + Math.floor(Math.random() * 4501), hogInfo = "", hogAsk = false;
      var bidScreen = function () {
        var keep = (document.getElementById("aucv") || {}).value || "", poor = me().cash < AUC_MIN + AUC_FEE, hogPoor = me().cash < hogCost + AUC_MIN + AUC_FEE;
      screen('<p class="fs-p">봉투에 금액을 <b>한 번만</b> 적어 내요. 다른 사람이 얼마를 냈는지는 <b>끝까지 알 수 없어요</b>.</p>' +
        '<div class="aucfee">🎟️ 참가비 <b>' + won(AUC_FEE) + '</b>, 봉투를 내면 낙찰 여부와 상관없이 내요 (🐷 티끌 저금통으로)</div>' +
        env(ps, "") + (talk ? '<div class="auc-msg">💬 ' + esc(talk) + "</div>" : "") +
        '<div class="aucfee">👀 표정 ' + faces + ' <span id="auctm" style="float:right;font-weight:700"></span></div>' +
        '<div class="aucfee">📉 최저 낙찰가 <button class="aucfloor" data-town="aucf' + (passed ? Math.ceil(minP * 1.2 / 1000) * 1000 : minP) + '">' + won(minP) + (passed ? " → 페널티 포함 " + won(Math.ceil(minP * 1.2 / 1000) * 1000) : "") + " 넣기</button>, 최고 봉투가 이보다 낮으면 유찰</div>" +
        (passed ? '<div class="aucpoor">⚠️ 살 수 있었는데 패스한 땅, 내 봉투는 금액의 83%만 인정돼요 (고의 유찰 페널티)</div>' : "") +
        '<div class="aucin"><input id="aucv" inputmode="numeric" placeholder="입찰 금액 (최저 ' + won(Math.max(AUC_MIN, AUC_NEED)) + ')"' + (poor ? " disabled" : "") + '><button class="primary" data-town="aucbid"' + (poor ? " disabled" : "") + '>봉투 내기</button></div>' +
        '<div class="aucq"><button data-town="aucm5"' + (poor ? " disabled" : "") + '>−5,000</button><button data-town="aucp5"' + (poor ? " disabled" : "") + '>+5,000</button><button data-town="aucall" class="allin"' + (poor ? " disabled" : "") + ">💥 올인 " + short(Math.max(0, me().cash - AUC_FEE)) + "</button></div>" +
        (poor ? '<div class="aucpoor">"💸 잔액 부족, 참가비 포함 최소 ' + won(AUC_MIN + AUC_FEE) + "이 있어야 봉투를 낼 수 있어요</div>" : "") +
        '<div class="fs-btns"><button class="ghost" data-town="pk_no">입찰 안 할래요</button></div>' +
        '<div class="auc-cash">내 돈 ' + won(me().cash) + ", 땅값 " + won(t.p) + (lv ? ", 호텔 포함" : "") + "</div>" +
        (hogInfo || (hogAsk ? '<div class="hogbox hogask"><div class="hogh">🦔 고슴도치: “남들이 지금 얼마 갖고 있는지 알려줄게. 정보값은 <b>' + won(hogCost) + '</b>이야.”</div><div class="hogt">봉투에 쓴 금액은 고슴도치도 몰라요' + (hogPoor ? ", <b>잔액 부족</b>: 정보값을 내면 참가비와 입찰할 돈(" + won(AUC_MIN + AUC_FEE) + ")이 안 남아요" : "") + '</div><div class="hogbtns"><button class="primary" data-town="hogyes"' + (hogPoor ? " disabled" : "") + ">" + won(hogCost) + ' 낼게요</button><button class="ghost" data-town="hogno">됐어요</button></div></div>'
          : '<button class="ghost hogbtn" data-town="hog">🦔 고슴도치에게 묻기<small>남들이 지금 얼마 갖고 있는지, 정보값은 물어봐야 알아요</small></button>')));
        var iv = document.getElementById("aucv"); if (iv && keep) iv.value = keep;
      };
      auction._hog = function (step) {
        if (hogInfo) return;
        if (step === "ask") { hogAsk = true; sfx("tick"); bidScreen(); return; }
        if (step === "no") { hogAsk = false; bidScreen(); toast("🦔 다음에 또 불러 줘"); return; }
        if (me().cash < hogCost + AUC_MIN + AUC_FEE) { toast("🦔 정보값 " + won(hogCost) + "을 내면 입찰할 돈이 모자라요"); return; }
        me().cash -= hogCost; notify(-hogCost, "고슴도치 정보값"); hogUsed = true; log("🦔", "고슴도치에게 정보값 " + won(hogCost) + "을 냈어요"); sfx("coin");
        var others = G.pl.filter(function (P) { return P !== me() && !P.out; }).sort(function (a, b) { return b.cash - a.cash; });
        hogInfo = '<div class="hogbox"><div class="hogh">🦔 고슴도치의 귓속말 <small>정보값 ' + won(hogCost) + "</small></div>" +
          others.map(function (P, k) { return "<div>" + P.e + " " + esc(P.n) + (P === seller ? " <small>(파는 사람)</small>" : "") + ", <b>" + won(P.cash) + "</b>" + (k === 0 && others.length > 1 ? " 👑" : "") + "</div>"; }).join("") +
          '<div class="hogt">자기 돈보다 많이 쓸 수는 없어요. 그 아래에서 눌러 보세요 😏</div></div>';
        bidScreen();
      };
      await dfWait();   // 권리증 연출이 끝난 뒤에 경매 화면을 띄워요 (가려진 채로 시간이 흐르지 않게)
      bidScreen();
      // ⏳ 시간 압박: 실력 있는 악마들 앞에선 12초, 아니면 18초 안에 봉투를 내야 해요 (적어 둔 금액이 있으면 그대로 내요)
      var aucEnd = Date.now() + (skill() >= 0.6 ? 12000 : 18000);
      var aucIv = setInterval(function () {
        var left = Math.ceil((aucEnd - Date.now()) / 1000), te = document.getElementById("auctm");
        if (te) { te.textContent = "⏳ " + Math.max(0, left) + "초"; te.style.color = left <= 2 ? "#e0453a" : ""; }
        if (left > 0) return;
        clearInterval(aucIv); if (!waitPick._r) return;
        var bv0 = parseInt(String((document.getElementById("aucv") || {}).value || "").replace(/[^0-9]/g, ""), 10) || 0, rs = waitPick._r, okv = bv0 >= AUC_MIN && bv0 <= me().cash - AUC_FEE;
        waitPick._r = null; toast(okv ? "⏳ 시간 끝! 적어 둔 " + won(bv0) + "으로 냈어요" : "⏳ 시간 끝! 봉투를 못 냈어요"); rs(okv ? "v" + bv0 : "no");
      }, 250);
      var pick = await waitPick(); clearInterval(aucIv); auction._hog = null;
      if (/^v\d+$/.test(pick)) { var mv = +pick.slice(1); bids.push({ P: me(), v: mv, eff: passed ? Math.round(mv / 1.2) : mv }); me().cash -= AUC_FEE; notify(-AUC_FEE, "경매 참가비, " + t.n); }
    }
    if (hogUsed && skill() >= 0.5) {   // 🦔 고슴도치에게 물은 걸 악마들이 눈치채고 봉투 금액을 올려요
      bids.forEach(function (b) { if (b.P !== me()) b.v = Math.max(b.v, Math.min(Math.round(b.v * 1.12 / 1000) * 1000, b.P.cash - AUC_FEE)); });
      log("🦔", "악마들이 고슴도치 귓속말을 눈치채고 봉투 금액을 올렸어요");
    }
    bids.forEach(function (b) { if (b.eff == null) b.eff = b.v; });
    bids.forEach(function (b) { if (b.P !== me()) b.P.cash -= AUC_FEE; });
    if (pool && pool.give.length) {   // 🤝 공동 입찰에서 지면 모은 돈은 돌려줘요 (이기면 공동 투자, 땅은 대표가 가져요)
      var aucLost = function () { pool.give.forEach(function (x) { var back = Math.min(x.m, Math.max(0, pool.lead.cash - 5000)); pool.lead.cash -= back; x.P.cash += back; }); };
    }
    if (bids.length) { G.pot = (G.pot || 0) + AUC_FEE * bids.length; log("🎟️", t.n + " 경매 참가비 " + won(AUC_FEE) + " × " + bids.length + "명 → 🐷 티끌 저금통"); }
    screen('<p class="fs-p">봉투를 모으는 중…</p>' + env(ps, "📮 " + bids.length + "명이 봉투를 냈어요"));
    await sleep(FAST ? 300 : 650);
    // ✂️ 마감 뒤 봉투를 높은 금액부터 줄 세워 한 번에 열어요
    // 🎲 같은 금액이 최고가면 동점자끼리 동시에 주사위를 굴려 큰 숫자가 가져가요 (또 같으면 그 사람들만 다시)
    async function tieDice(cands, amt) {
      var F = ["", "⚀", "⚁", "⚂", "⚃", "⚄", "⚅"], c = cands.slice(), round = 0, hist = [];
      while (c.length > 1 && round < 8) {
        round++;
        var rs = c.map(function (b) { return { b: b, d: 1 + Math.floor(Math.random() * 6) }; });
        var row = function (spin) {
          return '<div class="envs envs-rank">' + rs.map(function (x) { return '<div class="env opened"><span>' + (x.b.P === me() ? "🙋" : "🎲") + "</span><small>" + x.b.P.e + " " + esc(x.b.P.n) + '</small><b style="font-size:30px">' + (spin ? F[1 + Math.floor(Math.random() * 6)] : F[x.d] + " " + x.d) + "</b></div>"; }).join("") + "</div>";
        };
        var head = '<div class="auc-msg">🎲 <b>동점!</b> ' + c.length + "명이 똑같이 " + won(amt) + ", " + (round > 1 ? "또 같아서 다시 굴려요" : "동시에 주사위를 굴려 큰 숫자가 가져가요") + "</div>";
        for (var sp = 0; sp < (FAST ? 4 : 9); sp++) { screen(head + row(true)); sfx("tick"); await sleepReal(70 + sp * 15); }
        sfx("roll"); screen(head + row(false)); await sleep(FAST ? 700 : 1400);
        var hi = Math.max.apply(null, rs.map(function (x) { return x.d; }));
        hist.push(rs.map(function (x) { return x.b.P.n + " " + x.d; }).join(", "));
        c = rs.filter(function (x) { return x.d === hi; }).map(function (x) { return x.b; });
      }
      var w = c[Math.floor(Math.random() * c.length)];
      log("🎲", "경매 동점 " + won(amt) + ", 주사위 승부 (" + hist.join(" → ") + ") → " + nm(w.P) + " 낙찰");
      return w;
    }
    var win = null, okB = bids.filter(function (b) { return b.eff >= minP; }), floorFail = bids.length && !okB.length;
    if (okB.length) {
      var top = Math.max.apply(null, okB.map(function (b) { return b.eff; }));
      var tops = okB.filter(function (b) { return b.eff === top; });
      win = tops.length > 1 ? await tieDice(tops, top) : tops[0];
    }
    if (pool && pool.give.length && (!win || win.P !== pool.lead)) aucLost();
    var order = bids.slice().sort(function (a, b) { return b.eff - a.eff || (a === win ? -1 : b === win ? 1 : 0); });
    function opened() {
      var rows = order.map(function (b, k) { return { P: b.P, v: b.v, top: k === 0 }; });
      ps.forEach(function (P) { if (!bids.some(function (b) { return b.P === P; })) rows.push({ P: P, none: 1 }); });
      return '<div class="envs envs-rank">' + rows.map(function (o, k) {
        return '<div class="env opened' + (o.top ? " rk1" : "") + '" style="animation-delay:' + k * 70 + 'ms"><span>' + (o.none ? "🚫" : o.top ? "👑" : "📄") + "</span><small>" + (o.none ? "" : k + 1 + "위, ") + o.P.e + " " + o.P.n + "</small><b>" + (o.none ? "안 냄" : won(o.v)) + "</b></div>";
      }).join("") + "</div>";
    }
    if (order.length) {
      screen(opened() + '<div class="auc-msg">✂️ 봉투 ' + order.length + "장을 한꺼번에 열었어요. 높은 금액부터</div>");
      sfx("coin"); buzz(15);
      await sleep(FAST ? 1200 : 2200);
    }
    if (!win) {
      screen(floorFail ? opened() + '<div class="auc-msg">📉 최저 낙찰가 ' + won(minP) + " 미달, 유찰</div>" : env(ps, "🙅 아무도 봉투를 내지 않았어요. 유찰", true));
      log("🔨", t.n + " 경매 유찰" + (floorFail ? ", 최저 낙찰가 " + won(minP) + " 미달" : ""));
      if (!seller && !G.own[i]) { G.bankHold = G.bankHold || {}; G.bankHold[i] = (G.played || 0) + 6; log("🏦", t.n + "은 은행이 가져갔어요. 한동안 정가로만 팔고 경매는 없어요"); }
    } else {
      var W = win.P, price = win.v;
      G.aucW[pi(W)] = (G.aucW[pi(W)] || 0) + 1;
      if (G.aucW[pi(W)] >= 2) {   // 🧾 세무조사: 이번 판 두 번째 낙찰부터 낙찰가의 10% 추징 (모두에게)
        var tax2 = Math.round(price * 0.1 / 1000) * 1000;
        if (tax2 > 0) { W.cash -= tax2; G.pot = (G.pot || 0) + tax2; if (W === me()) notify(-tax2, "세무조사 추징, " + t.n); log("🧾", nm(W) + " 경매 " + G.aucW[pi(W)] + "번째 낙찰, 세무조사로 " + won(tax2) + " 추징 (🐷 저금통으로)"); }
      }
      W.cash -= price; if (seller) seller.cash += price; tx(W, -price, "auction", t.n + " 경매 낙찰", seller, i); if (seller) tx(seller, price, "auction-in", t.n + " 경매 매각", W, i);
      G.own[i] = { by: pi(W), lv: lv }; if (seller) deedFly(i, pi(seller), pi(W));
      if (G.sale) delete G.sale[i];
      var fair0 = t.p * (1 + lv * HOTEL_COST);
      if (W === me() && price < fair0 * 0.8) {   // 🦅 헐값 낙찰은 악마들이 기억해요 (다음 판까지)
        G.hawkG = (G.hawkG || 0) + 1;
        try { LS.set("pp-town-hawk", String(Math.min(8, Number(LS.get("pp-town-hawk") || 0) + 1))); } catch (e) {}
        log("🦅", "악마들이 헐값 낙찰을 눈여겨봤어요. 다음 경매부터 더 세게 불러요");
      } else if (W !== me() && meIn && bids.some(function (b) { return b.P === me(); })) {
        try { var hv = Number(LS.get("pp-town-hawk") || 0); if (hv > 0) LS.set("pp-town-hawk", String(Math.max(0, hv - 0.25))); } catch (e) {}
      }
      if (W === me()) { arcade("SOLD!", t.n + " 낙찰", "#ffd45c"); notify(-price, t.n + " - 경매 낙찰"); unlock("first"); if (groupFull(t.g, 0)) unlock("mono"); }
      if (seller === me()) notify(price, t.n + " - 경매 매각");
      log("🔨", t.n + " 경매 낙찰, " + nm(W) + " " + won(price));
      var fair = Math.round(t.p * (1 + lv * HOTEL_COST) / 1000) * 1000;
      if (price > fair) {
        if (W === me()) log("😅", "땅값(" + won(fair) + ")보다 " + won(price - fair) + " 더 냈어요");
        else { W.wary = Math.min(3, (W.wary || 0) + 1); log("😰", nm(W) + " 땅값보다 " + won(price - fair) + " 더 냈어요. 이제 돈 쓰는 게 조심스러워요 (조심 " + W.wary + "단계)"); }
      }
      screen(opened() + '<div class="auc-msg">🔨 <b>낙찰!</b> ' + W.e + " " + W.n + ", " + won(price) + (W === me() ? ", 권리증을 받았어요" : seller === me() ? "에 팔렸어요" : "") + "</div>");
      sfx(W === me() ? "coin" : "buy");
    }
    var fsb = document.querySelector("#twfs .fs-body");
    if ((meIn || seller === me()) && fsb) {
      fsb.insertAdjacentHTML("beforeend", '<div class="fs-btns"><button class="primary" data-town="pk_ok">확인했어요</button></div>');
      await waitPick();
    } else await sleep(FAST ? 1500 : 3000);
    if (G.passed === i) G.passed = null;
    fsHide(); await dfWait(); AUTO = wasAuto; save(); draw();
  }

  // 💸 돈이 모자랄 때: 대출, 경매, 헐값 정리 중에서 골라요
  async function settleMe() {
    var M = me();
    for (var guard = 0; guard < 6 && M.cash < 0 && !G.over; guard++) {
      var mine = Object.keys(G.own).filter(function (i) { return G.own[i].by === 0; }).map(Number);
      var need = -M.cash, amt = Math.max(300000, Math.ceil((need + 200000) / 100000) * 100000), wasAuto = AUTO; AUTO = false;
      fsShow("debt", '<div class="fs-top debt-top"><b>💸 돈이 부족해요</b><span>' + won(need) + ' 모자라요</span></div><div class="fs-body">' +
        '<div class="debt-big">−' + won(need) + "</div><p class=\"fs-p\">어떻게 해결할까요?</p>" +
        (!G.loan && G.sharkBan ? '<div class="opt off"><span>🦈</span><b>샤크캐피탈</b><small>뿅망치 맞고 울면서 떠났어요</small></div>' : "") +
        (!G.loan && !G.sharkBan && G.sharkUsed ? '<div class="opt off"><span>🦈</span><b>샤크캐피탈</b><small>🚫 이 판에선 더 못 빌려요. 돌려막기 불가</small></div>' : "") +
        (G.loan ? '<div class="opt off"><span>🦈</span><b>샤크캐피탈</b><small>🚫 이미 빚이 있어요. 추가 대출 불가</small></div>' : "") +
        (!G.loan && !G.sharkBan && !G.sharkUsed ? '<button class="opt" data-town="pk_loanask"><span>🦈</span><b>샤크캐피탈 대출</b><small>' + won(amt) + ", 매 턴 이자 " + +(sharkRate() * 100).toFixed(1) + "%</small></button>" : "") +
        (mine.length ? '<button class="opt" data-town="pk_auc"><span>🔨</span><b>내 땅 경매에 붙이기</b><small>가장 큰 금액을 부른 사람에게 팔아요</small></button>' : "") +
        '<button class="opt" data-town="pk_dump"><span>🏚️</span><b>헐값에 정리</b><small>호텔/땅을 반값에 팔고, 그래도 모자라면 파산</small></button></div>');
      var pick = await waitPick();
      if (pick === "loanask") {
        fsShow("shark", loanOfferHTML(amt, "급하시죠?"));
        await sharkAnswer(amt);
      } else if (pick === "auc") {
        var pickT = await pickMyLand("경매에 붙일 땅을 골라요");
        if (pickT != null) { fsHide(); await auction(pickT, M, "급매 경매, 내 땅"); }
      } else if (pick === "dump") {
        fsHide(); G.debtMode = false; liquidate(M); if (M.cash < 0) bankrupt(M, null); G.debtMode = true;
      }
      AUTO = wasAuto; fsHide(); draw();
    }
  }
  function pickMyLand(title, list) {
    var mine = list || freeLand(0);
    fsShow("debt", '<div class="fs-top debt-top"><b>🔨 ' + esc(title) + '</b></div><div class="fs-body"><div class="deeds pick">' +
      mine.map(function (i) { return '<button class="deedbtn" data-town="pk_t' + i + '">' + deedHTML(i) + "</button>"; }).join("") +
      '</div><div class="fs-btns"><button class="ghost" data-town="pk_no">취소</button></div></div>');
    return waitPick().then(function (v) { return /^t\d+$/.test(v) ? +v.slice(1) : null; });
  }

  // 🏁 판 결과 화면
  var RICH_Q = [
    ["쓰고 남은 돈을 저축하지 말고, 저축하고 남은 돈을 쓰세요.", "워런 버핏"],
    ["오늘 누군가 그늘에 앉아 쉴 수 있는 건, 오래전 누군가 나무를 심었기 때문입니다.", "워런 버핏"],
    ["가격은 당신이 내는 것이고, 가치는 당신이 얻는 것입니다.", "워런 버핏"],
    ["남들이 탐욕스러울 때 두려워하고, 남들이 두려워할 때 탐욕스러워지세요.", "워런 버핏"],
    ["우리가 가장 좋아하는 보유 기간은 ‘영원히’입니다.", "워런 버핏"],
    ["위험은 자신이 무엇을 하는지 모르는 데서 옵니다.", "워런 버핏"],
    ["가장 좋은 투자는 자기 자신에게 하는 투자입니다.", "워런 버핏"],
    ["괜찮은 회사를 훌륭한 가격에 사는 것보다, 훌륭한 회사를 괜찮은 가격에 사는 편이 훨씬 낫습니다.", "워런 버핏"],
    ["이해할 수 없는 사업에는 절대 투자하지 마세요.", "워런 버핏"],
    ["큰돈은 사고파는 데 있지 않고, 기다림에 있습니다.", "찰리 멍거"],
    ["복리의 첫 번째 규칙: 쓸데없이 끊지 마세요.", "찰리 멍거"],
    ["매일, 아침에 일어났을 때보다 조금 더 현명해지려고 애쓰세요.", "찰리 멍거"],
    ["빨리 부자가 되고 싶은 마음은 꽤 위험합니다.", "찰리 멍거"],
    ["단순한 생각 하나를 골라, 진지하게 받아들이세요.", "찰리 멍거"],
    ["부는 보이지 않는 것입니다. 쓰지 않은 돈이 곧 부입니다.", "모건 하우절"],
    ["돈이 주는 가장 큰 배당은, 내 시간을 내 뜻대로 쓰는 힘입니다.", "모건 하우절"],
    ["저축은 자존심과 소득 사이의 간격입니다.", "모건 하우절"],
    ["복리는 자산에 아주 오랜 시간을 줄 때만 작동합니다.", "모건 하우절"],
    ["가장 어려운 재무 기술은 골대가 계속 움직이지 않게 하는 것입니다.", "모건 하우절"],
    ["돈이 얼마나 많은지 보여 주려고 돈을 쓰는 건, 돈이 줄어드는 가장 빠른 길입니다.", "모건 하우절"],
    ["시간은 당신의 친구이고, 충동은 당신의 적입니다.", "존 보글"],
    ["건초 더미에서 바늘을 찾지 말고, 건초 더미를 통째로 사세요.", "존 보글"],
    ["계획을 세웠다면 끝까지 지키세요.", "존 보글"],
    ["복리 수익의 기적은 복리 비용의 횡포에 압도됩니다.", "존 보글"],
    ["투자자의 가장 큰 적은, 아마도 자기 자신일 것입니다.", "벤저민 그레이엄"],
    ["현명한 투자자는 낙관론자에게 팔고 비관론자에게서 사는 현실주의자입니다.", "벤저민 그레이엄"],
    ["무엇을 가지고 있는지, 왜 가지고 있는지 아세요.", "피터 린치"],
    ["주식으로 돈을 버는 진짜 비결은 겁먹고 도망치지 않는 것입니다.", "피터 린치"],
    ["바라는 것과 실제로 사실인 것을 헷갈리지 마세요.", "레이 달리오"],
    ["공짜 점심 같은 건 없습니다.", "밀턴 프리드먼"]
  ];
  var LOSE_Q = [
    ["첫째 규칙, 돈을 잃지 마세요. 둘째 규칙, 첫째 규칙을 잊지 마세요.", "워런 버핏"],
    ["물이 빠져야 누가 벌거벗고 헤엄쳤는지 알 수 있습니다.", "워런 버핏"],
    ["위기 속에서 현금과 용기가 함께 있다면, 그 가치는 값을 매길 수 없습니다.", "워런 버핏"],
    ["인생에서 몇 가지만 제대로 하면 됩니다. 너무 많은 걸 틀리지만 않는다면.", "워런 버핏"],
    ["계속 물이 새는 배라면, 구멍을 막기보다 배를 바꾸는 데 힘을 쓰는 편이 낫습니다.", "워런 버핏"],
    ["고통 + 성찰 = 성장.", "레이 달리오"],
    ["수정 구슬에 기대어 사는 사람은 깨진 유리를 먹게 됩니다.", "레이 달리오"],
    ["잘 분산하는 것이 잘 투자하기 위해 해야 할 가장 중요한 일입니다.", "레이 달리오"],
    ["모든 계획에서 가장 중요한 부분은, 계획대로 되지 않을 것을 계획하는 것입니다.", "모건 하우절"],
    ["부자가 되는 길은 백만 가지지만, 부자로 남는 길은 하나뿐입니다. 검소함과 약간의 걱정.", "모건 하우절"],
    ["안전 마진은, 확실성이 아니라 확률이 지배하는 세상을 건너는 유일한 방법입니다.", "모건 하우절"],
    ["저축은 인생이 가장 나쁜 순간에 나를 놀라게 할 때를 대비한 보험입니다.", "모건 하우절"],
    ["투자의 본질은 수익이 아니라 위험을 관리하는 것입니다.", "벤저민 그레이엄"],
    ["감정을 다스리지 못하는 사람은 투자로 이익을 얻기 어렵습니다.", "벤저민 그레이엄"],
    ["건전한 투자의 비밀을 세 단어로 줄이면, ‘안전 마진’입니다.", "벤저민 그레이엄"],
    ["모르는 것을 아는 게 똑똑한 것보다 더 쓸모 있습니다.", "찰리 멍거"],
    ["이 일에서는 잘하는 사람도 열 번 중 여섯 번 맞힙니다.", "피터 린치"],
    ["누구나 돈을 벌 머리는 있지만, 누구나 버틸 배짱이 있는 건 아닙니다.", "피터 린치"],
    ["주식 시장은 투자라는 일에서 정신을 빼놓는 거대한 방해물입니다.", "존 보글"],
    ["20% 손실을 상상하기 어렵다면, 주식은 하지 않는 게 좋습니다.", "존 보글"]
  ];
  var RAINY = [
    "☂️ 비상금은 생활비 3~6개월치부터. 투자보다 먼저예요.",
    "🚶 진 날엔 지갑을 닫고 산책 한 바퀴. 기분 소비는 내일로 미뤄요.",
    "✂️ 고정비 하나만 줄여도, 비 오는 날 우산이 하나 생겨요.",
    "🛡️ 오늘 잃은 건 게임 속 돈이에요. 진짜 통장은 그대로 지켜졌어요.",
    "😴 잘 자는 것도 자산이에요. 오늘은 일찍 쉬어요.",
    "🧾 지난주 지출을 한 번만 훑어봐요. 새는 구멍은 늘 작게 시작해요."
  ];
  function pickQ(list) {
    var nm0 = list === RICH_Q ? "rich" : list === LOSE_Q ? "lose" : list === RAINY ? "rainy" : "", key = "pp-town-qq-" + nm0, q = [];
    if (!nm0) return list[Math.floor(Math.random() * list.length)];
    try { q = JSON.parse(LS.get(key) || "[]") || []; } catch (e) { q = []; }
    q = q.filter(function (n) { return n >= 0 && n < list.length; });
    if (!q.length) { for (var n = 0; n < list.length; n++) q.push(n); for (var j = q.length - 1; j > 0; j--) { var r = Math.floor(Math.random() * (j + 1)), t = q[j]; q[j] = q[r]; q[r] = t; } }
    var pick = q.shift(); try { LS.set(key, JSON.stringify(q)); } catch (e) {}
    return list[pick];
  }
  function quoteHTML(q, cls) { return '<div class="zq ' + (cls || "") + '"><p>“' + esc(q[0]) + '”</p><small>— ' + esc(q[1]) + "</small></div>"; }
  function showQuote() {
    var root = document.getElementById("town"); if (!root || !open) return;
    var q = pickQ(RICH_Q), old = document.getElementById("twq"); if (old) old.remove();
    var d = document.createElement("div"); d.id = "twq"; d.setAttribute("role", "dialog"); d.setAttribute("aria-label", "이번 판의 한 줄");
    d.innerHTML = '<div class="twq-in"><div class="twq-h">🍃 이번 판의 한 줄</div>' + quoteHTML(q) + '<div class="twq-vs">' + G.pl.slice(1).map(function (P) { return '<span' + (P.mm ? ' class="rare"' : P.rival ? ' class="rare rv"' : "") + ">" + (P.mm && P.rival ? '<i class="rare-tag">👑 챔피언 회장 귀환</i>' : P.mm ? '<i class="rare-tag">⚠️ 레어 등장</i>' : P.rival ? '<i class="rare-tag riv">👑 지난 판 챔피언</i>' : "") + P.e + "<small>" + esc(P.n) + "</small><em>" + shownTag(P) + "</em></span>"; }).join("") + '</div><div class="twq-lv">' + TIERS[G.tier || 0].n + ", Lv." + devilLevel() + " 「" + esc(G.lvT || "") + "」, 실력 " + Math.round(skill() * 100) + '%</div><div class="twq-s" style="margin:4px 0 8px">' + TIERS[G.tier || 0].d + '</div><div class="twq-s">이번 판의 악마들이에요. 하나도 남김없이 파산시켜요.</div><button class="primary" data-town="qclose">마음에 새기고 시작</button>' + (G.pl.some(function (p, k) { return k > 0 && !knownType(p); }) ? '<button class="ghost twq-mole" data-town="qmole">🐹 두더지한테 악마 성격 물어보기</button>' : "") + "</div>";
    root.appendChild(d); log("🍃", "“" + q[0] + "” — " + q[1]); draw();
  }
  var WIN_DICE = 30;
  // 💥 큰 이용료: 화면이 흔들리고 금액이 쾅 찍혀요
  function impact(v, label) {
    var tw = document.getElementById("town"); if (!tw || !open) return;
    var el = document.createElement("div"); el.className = "impact " + (v > 0 ? "gain" : "loss");
    el.innerHTML = "<b>" + (v > 0 ? "+" : "−") + num(Math.abs(v)) + "원</b><small>" + esc(label) + (v > 0 ? ", 대박!" : ", 아야!") + "</small>";
    tw.appendChild(el); holdView(); setTimeout(function () { el.remove(); }, 1700);
    if (!reduced()) { tw.classList.remove("shake"); void tw.offsetWidth; tw.classList.add("shake"); setTimeout(function () { tw.classList.remove("shake"); }, 600); }
    buzz(v > 0 ? [30, 40, 30] : 120); sfx(v > 0 ? "hotel" : "lose");
    if (Math.abs(v) >= 100000) slowmo(v);
  }
  // 🗣️ 악마가 내 진짜 지출 내역을 보고 놀려요 (하루 한 번, 기기 안에서만)
  function roast() {
    if (BOOT.demo || G.setup || G.over || LS.get("pp-town-roast") === TODAY) return;
    var live = G.pl.filter(function (p, k) { return k > 0 && !p.out; }); if (!live.length) return;
    var P = live[Math.floor(Math.random() * live.length)], E = (typeof ENTRIES !== "undefined" && Array.isArray(ENTRIES)) ? ENTRIES : [];
    var yd = (function () { var d = new Date(); d.setDate(d.getDate() - 1); return d.getFullYear() + "-" + ("0" + (d.getMonth() + 1)).slice(-2) + "-" + ("0" + d.getDate()).slice(-2); })();
    function top(k) { return E.filter(function (e) { return e.key === k && e.amount > 0 && !e.hidden; }).sort(function (a, b) { return b.amount - a.amount; })[0]; }
    var tE = top(TODAY), yE = top(yd), msg;
    function nm2(e) { return (e.item || e.cat || "어딘가").split(" / ")[0].slice(0, 14); }
    if (tE) msg = ["오늘 " + nm2(tE) + "에 " + won(tE.amount) + " 썼더라? ㅋㅋ 그 돈이면 땅 샀지~", "방금 " + nm2(tE) + " " + won(tE.amount) + "… 우리 편 다 됐네 😈", "오늘 " + nm2(tE) + " 결제 소리 들었다! " + won(tE.amount) + " 잘 받았어~"][Math.floor(Math.random() * 3)];
    else if (yE) msg = ["어제 " + nm2(yE) + "에 " + won(yE.amount) + "… 다 봤다 ㅋㅋ", "어제 " + nm2(yE) + " " + won(yE.amount) + " 맛있었어? 😏"][Math.floor(Math.random() * 2)];
    else msg = ["오늘 아직 한 푼도 안 썼다고?! 무서운 놈… 😨", "무지출이라니… 우리 악마들 굶겠다 ㅠ"][Math.floor(Math.random() * 2)];
    LS.set("pp-town-roast", TODAY);
    var box = document.getElementById("twsay"); if (!box) return;
    sfx("say"); box.innerHTML = '<div class="sy roast"><span>' + P.e + "</span><b>" + esc(msg) + "</b></div>";
    var el = box.firstChild; setTimeout(function () { if (el && el.parentNode) el.remove(); }, 5200);
  }
  // 🎆 승리 불꽃놀이
  function fireworks() {
    if (reduced()) return;
    var c = document.createElement("canvas"), W = c.width = innerWidth * 2, H = c.height = innerHeight * 2, x = c.getContext("2d"), ps = [], t0 = performance.now();
    c.className = "fwk"; document.body.appendChild(c);
    var cols = ["#ffd54a", "#ff6b6b", "#5cf09a", "#7fd0ff", "#ff9ec4", "#fff"];
    function boom() {
      var cx = W * (0.15 + Math.random() * 0.7), cy = H * (0.12 + Math.random() * 0.4), col = cols[Math.floor(Math.random() * cols.length)];
      for (var k = 0; k < 70; k++) { var a = Math.PI * 2 * k / 70, v = 4 + Math.random() * 7; ps.push({ x: cx, y: cy, vx: Math.cos(a) * v, vy: Math.sin(a) * v, l: 1, c: col }); }
      sfx("dbl");
    }
    var nb = 0;
    (function f(now) {
      var el = now - t0;
      if (nb < 9 && el > nb * 420) { boom(); nb++; }
      x.globalCompositeOperation = "destination-out"; x.fillStyle = "rgba(0,0,0,.22)"; x.fillRect(0, 0, W, H); x.globalCompositeOperation = "lighter";
      ps.forEach(function (p) { p.x += p.vx; p.y += p.vy; p.vy += 0.12; p.vx *= 0.985; p.l -= 0.012; if (p.l > 0) { x.globalAlpha = p.l; x.fillStyle = p.c; x.fillRect(p.x, p.y, 5, 5); } });
      ps = ps.filter(function (p) { return p.l > 0; });
      if (el < 5500) requestAnimationFrame(f); else c.remove();
    })(t0);
  }
  // 📈 티끌 증시: 판 동안 모두의 돈 흐름 (나는 굵은 파랑, 악마는 빨강/주황/보라로 확실히 구분)
  var STOCK_C = ["#1565c0", "#e53935", "#f59f00", "#8e24aa"];
  function stockSVG() {
    var h = G.hist || []; if (h.length < 3) return "";
    var Wd = 300, Ht = 160, mx = 1, mn = Infinity;
    h.forEach(function (r) { r.forEach(function (v) { if (v > mx) mx = v; if (v > 0 && v < mn) mn = v; }); });
    var gh = G.daily && G.ghost ? G.ghost.slice(0, h.length) : null; if (gh) gh.forEach(function (v) { if (v > mx) mx = v; if (v > 0 && v < mn) mn = v; });
    if (!isFinite(mn)) mn = 0; var pad = (mx - mn) * 0.08 || mx * 0.1; mn = Math.max(0, mn - pad); mx += pad;   // 0부터가 아니라 실제 범위로, 오르내림이 크게 보여요
    function Y(v) { return (Ht - 4 - (Math.max(v, mn) - mn) / Math.max(1, mx - mn) * (Ht - 8)).toFixed(1); }
    function X(j) { return (j / (h.length - 1) * Wd).toFixed(1); }
    var grid = [0.25, 0.5, 0.75].map(function (f) { var v = mn + (mx - mn) * f; return '<line x1="0" y1="' + Y(v) + '" x2="' + Wd + '" y2="' + Y(v) + '" stroke="#8a8170" stroke-width=".5" stroke-dasharray="2 3" vector-effect="non-scaling-stroke"/>'; }).join("");
    var lines = grid + G.pl.map(function (p, k) {
      var pts = h.map(function (r, j) { return X(j) + "," + Y(r[k] || 0); }).join(" "), col = STOCK_C[k % STOCK_C.length];
      return '<polyline points="' + pts + '" fill="none" stroke="' + col + '" stroke-width="' + (k ? 1.8 : 2.8) + '" stroke-linejoin="miter" stroke-miterlimit="10"' + (k === 2 ? ' stroke-dasharray="6 3"' : k === 3 ? ' stroke-dasharray="2 3"' : "") + ' vector-effect="non-scaling-stroke"/>';
    }).join("") + (gh && gh.length > 1 ? '<polyline points="' + gh.map(function (v, j) { return X(j) + "," + Y(v); }).join(" ") + '" fill="none" stroke="#9e9e9e" stroke-width="2" stroke-dasharray="1 4" stroke-linecap="round" vector-effect="non-scaling-stroke"/>' : "") +
      '<line class="stkcur" x1="0" y1="0" x2="0" y2="' + Ht + '" stroke="#1d1a14" stroke-width="1" stroke-dasharray="3 3" vector-effect="non-scaling-stroke" style="display:none"/>';
    var lg = G.pl.map(function (p, k) { var last = h[h.length - 1][k] || 0; return '<span' + (k ? "" : ' class="me"') + '><i style="background:' + STOCK_C[k % STOCK_C.length] + '"></i>' + (k ? p.e + " " + p.n : "나") + " " + (p.out ? "💀" : wonS(last) + "원") + "</span>"; }).join("") + (gh && gh.length > 1 ? '<span><i style="background:#9e9e9e"></i>👻 ' + esc(G.ghostT || "어제의 나") + "</span>" : "");
    return '<div class="pp-stock"><b>📈 티끌 증시, 판 동안 순자산 흐름</b><small class="pp-nwnote">순자산 = 현금 + 땅값 + 호텔 − 빚, 그래프를 누르면 그 라운드 상세</small><svg data-n="' + h.length + '" viewBox="0 0 ' + Wd + " " + Ht + '" preserveAspectRatio="none" role="img" aria-label="플레이어별 돈의 흐름">' +
      '<line x1="0" y1="' + (Ht - 3) + '" x2="' + Wd + '" y2="' + (Ht - 3) + '" stroke="#8a8170" stroke-width=".6"/>' + lines + '</svg><div class="pp-ax"><span>▼ ' + short(Math.round(mn)) + '원</span><span>▲ ' + short(Math.round(mx)) + '원</span></div><div class="pp-lg">' + lg + "</div></div>";
  }
  // 신문 글꼴: 처음 신문을 펼칠 때만 불러와요
  function paperFonts() {
    if (document.getElementById("ppfont")) return;
    var l = document.createElement("link"); l.id = "ppfont"; l.rel = "stylesheet";
    l.href = "https://fonts.googleapis.com/css2?family=Noto+Serif+KR:wght@500;700;900&family=Nanum+Myeongjo:wght@400;700;800&display=swap";
    document.head.appendChild(l);
  }
  // 📰 티끌 일보 호외: 판이 끝나면 이번 판 사건으로 신문 1면을 만들어요
  function paperData() {
    var g = G.gs || {}, hl = G.hl || [], win = G.over === "win", tok = G.tok || "🐷";
    var tname = (tokAll().filter(function (x) { return x[0] === tok; })[0] || TOKENS[0])[1];
    function find(re) { for (var k = hl.length - 1; k >= 0; k--) if (re.test(hl[k][1])) return hl[k][1]; return null; }
    function who(m) { var P = G.pl.slice(1).filter(function (p) { return m.indexOf(p.n) >= 0; })[0]; return P ? P.e + " " + P.n : "악마"; }
    var H = [], L = allyLeader(), dead = G.pl.slice(1).filter(function (p) { return p.out; });
    if (G.sharkBan) H.push(["[단독] " + tname + ", 대부업 상어에 뿅망치… 샤크캐피탈 “다신 안 간다” 눈물", "업계 관계자 “턱시도까지 빼입고 갔는데 혹만 달고 돌아와”… 동네 금리 일제히 하락"]);
    var MMp = G.pl.filter(function (x) { return x.mm; })[0];
    if (MMp && MMp.out) H.push(["[특종] 돈관리계 GOAT " + MMp.n + ", " + tname + " 앞에 무릎", "“복리도 짠돌이 앞에선 무력했다”… 재테크 업계 발칵"]);
    else if (MMp && !win) H.push(["GOAT는 역시 GOAT… " + MMp.n + ", 동네 접수", "“예산 없는 소비는 없다” 명언 남기고 유유히 퇴장"]);
    if (G.revenge) H.push(["⚔️ 복수 성공! 지난 판 챔피언 끝내 무너져", "“이번엔 내 차례였다”, 동네가 들썩였다"]);
    if (win && G.finale) H.push(["⚔️ 최종 결전 승리! 마지막 악마까지 쓰러뜨려", "마지막 발악도 소용없었다… 동네에 평화가 찾아왔다"]);
    if (win) H.push(["티끌 모아 태산… " + tok + " " + tname + ", 악마 " + dead.length + "명 모두 파산시켜", "“숨만 쉬어도 돈 나가는 세상, 버티는 게 이기는 것” 소감 밝혀"]);
    else H.push([(L ? L.e + " " + L.n + " 연합" : "악마들") + ", 짠돌이 " + tname + " 꺾었다", tname + " “다음 판에 복수전… 오늘부터 도시락 싼다” 각오"]);
    var m;
    if ((m = find(/한 방|올인|역전/))) H.push([who(m) + ", 빚더미 속 ‘한 방’ 올인… 전문가 “전형적인 패턴”", "“이거 하나면 역전이다” 외치며 땅 매입… 이자는 여전히 매 턴 빠져나가"]);
    if ((m = find(/헐값/))) H.push(["빚 독촉에 쫓긴 " + tname + ", 땅 헐값 매각", "악마들 “급한 사정 다 보인다”… 쫓기는 삶의 씁쓸한 단면"]);
    if (g.haggle) H.push(["‘흥정의 신’ 등장? 악마들 “짜증 나서 못 해 먹겠다”", "흥정으로만 " + won(g.haggle) + " 이득… 동네 부동산 “깎는 손님 무서워”"]);
    if ((m = find(/긴급 속보|호재 특보/))) H.push([m.replace(/^(긴급 속보|호재 특보)(?: \u00B7 |: |, )/, "") + "", m.indexOf("호재") >= 0 ? "땅 주인들 표정 관리 중… “팔 생각 없다”" : "피해 지역 주민들 복구에 구슬땀… 땅값은 일시 하락"]);
    dead.forEach(function (p) { H.push(["【부고】 " + p.e + " " + p.n + " 파산", "생전에 “" + ((devilDef(p) || {}).talk || ["딱 하나만 더~"])[0] + "”라는 말을 남겨… 부도 매물은 헐값 시장으로"]); });
    var tinK = Object.keys(G.tin || {}).map(Number).sort(function (a, b) { return roiOf(b) - roiOf(a); })[0];
    if (tinK != null && roiOf(tinK) >= 100) H.push(["수익률 " + roiOf(tinK) + "%… " + TILES[tinK].n + " 투자 대박", tname + "의 " + TILES[tinK].n + "에서만 이용료 " + won(G.tin[tinK]) + ", 전문가 “입지가 다 했다”"]);
    if ((g.hotels || 0) >= 2) H.push(["큰손 등장… 호텔 " + g.hotels + "채 올린 " + tname, "받은 이용료만 " + won(g.rin || 0) + "… 동네 스카이라인 바뀐다"]);
    if ((m = find(/낙찰/))) H.push(["봉투 경매 열기… " + m.replace(/^.*?(?:\u00B7|, )\s*/, ""), "“남이 얼마 썼는지 몰라서 더 떨려”… 봉투 개봉 순간 탄성"]);
    var inf = 1 + 0.04 * ((G.played || 0) - ((G.base || {}).played || 0));
    H.push(["물가 " + inf.toFixed(2) + "배… 서민들 “숨만 쉬어도 돈 나가”", "청구서/이용료 일제히 인상… 짠테크 열풍 계속"]);
    var b = G.base || {}, rs = rollStats(), z = rs.zero - (b.zero || 0), sv = Math.max(0, realSaved() - (b.saved || 0)), fee = feeTotal();
    return { H: H, win: win, tok: tok, tname: tname, z: z, sv: sv, fee: fee, no: (G.games || 1), rolls: (G.played || 0) - (b.played || 0) };
  }
  function paperHTML() {
    var d = paperData(), H = d.H, top = H[0], subs = H.slice(1, 4), devs = G.pl.slice(1).map(function (p) { return p.out ? "💀" : p.e; }).join(" ");
    var real = [d.z > 0 ? "무지출 " + d.z + "일" : "", d.sv > 0 ? "아낀 돈 " + won(d.sv) : ""].filter(Boolean);
    return '<div class="paper"><div class="pp-mast"><small>제 ' + d.no + "호, " + esc(TODAY) + ', 정가 0원(아껴요)</small><b>티끌 일보</b><span class="pp-ex">호외</span></div>' +
      '<h1 class="pp-h1">' + esc(top[0]) + '</h1><p class="pp-dek">' + esc(top[1]) + "</p>" +
      '<div class="pp-photo"><div class="pp-pic">' + (d.win ? d.tok + " 🏆" : devs + " 🎉") + '</div><small>' + (d.win ? "▲ 시상대에 선 " + esc(d.tname) + ". 악마들은 끝내 모습을 드러내지 않았다." : "▲ 축배를 드는 악마들. " + esc(d.tname) + "은 조용히 도시락을 쌌다.") + " (사진 = 티끌 일보 8비트 사진부)</small></div>" +
      '<div class="pp-cols">' + subs.map(function (x) { return '<div class="pp-art"><b>' + esc(x[0]) + "</b><p>" + esc(x[1]) + "</p></div>"; }).join("") + "</div>" +
      standingsHTML() + paperRevHTML() +
      stockSVG() +
      (real.length || d.fee ? '<div class="pp-real"><b>✉️ 독자 투고</b> 게임만 한 게 아니었다. ' + (real.length ? "이번 판 동안 진짜로 " + real.join(", ") + ". " : "") + (d.fee ? "게임비로 저금한 돈은 지금까지 " + won(d.fee) + ". " : "") + "진짜 티끌이 쌓이고 있다.</div>" : "") +
      '<div class="pp-ad"><b>🦈 샤크캐피탈</b> 당일 입금, 심사 없음 ' + (G.sharkBan ? "<s>방문 상담</s> (뿅망치 사절)" : "- 지금 전화 주세요!") + '</div>' +
      '<div class="pp-btns"><button class="primary" data-town="papershare">📤 친구에게 신문 보내기</button><button class="ghost" data-town="paperclose">닫기</button></div></div>';
  }
  function standingsHTML() {
    var rows = G.pl.map(function (P, k) { return { P: P, k: k, nw: P.out ? -1 : netWorth(P) }; }).sort(function (a, b) { return b.nw - a.nw; });
    var R = G.rule ? RULES.filter(function (r) { return r.id === G.rule; })[0] : null;
    return '<div class="pp-rank"><b>🏁 최종 순위' + (R ? ' <small>- 이번 판 규칙 ' + R.e + " " + R.n + "</small>" : "") + "</b>" + rows.map(function (r, n) {
      return '<div class="' + (r.k === 0 ? "me" : "") + '"><span>' + (r.P.out ? "💀" : ["🥇", "🥈", "🥉", "4️⃣"][n] || "") + " " + r.P.e + " " + esc(r.k ? r.P.n : "나") + "</span><em>" + (r.P.out ? "파산" : "순자산 " + won(r.nw)) + "</em></div>";
    }).join("") + "</div>";
  }
  function showLastPaper() {
    var h = LS.get("pp-town-lastpaper"); if (!h) { toast("아직 지난 신문이 없어요"); return; }
    paperFonts(); fsShow("paper", '<div class="pp-wrap">' + h + "</div>"); sfx("say");
  }
  function showPaper() {
    paperFonts();
    var html = paperHTML();
    var b = fsShow("paper", '<div class="pp-wrap">' + html + "</div>"); if (!b) return;
    try { LS.set("pp-town-lastpaper", html.replace(/<button class="primary" data-town="papershare">[^<]*<\/button>/, "")); } catch (e) {}
    sfx("say"); buzz(20); G.paperSeen = 1; save();
  }
  function sharePaper() {
    var d = paperData(), txt = "📰 티끌 일보 호외 (제 " + d.no + "호)\n\n■ " + d.H[0][0] + "\n" + d.H.slice(1, 4).map(function (x) { return "- " + x[0]; }).join("\n") + "\n\n" + location.origin + location.pathname;
    function copyIt() {
      function manual() {
        var sh = document.getElementById("sheet"); if (!sh) { toast("공유를 할 수 없는 브라우저예요"); return; }
        sh.onclick = null;
        sh.innerHTML = '<div class="grab"></div><div class="title" style="font-size:20px">📰 기사 복사하기</div><p class="sub" style="margin:0 0 8px">아래 글을 길게 눌러 복사한 뒤 친구에게 보내요</p><textarea class="papertxt" readonly rows="8">' + esc(txt) + '</textarea><button class="ghost" data-town="moreclose" style="width:100%;margin-top:10px">닫기</button>';
        document.body.classList.add("sheet-open");
        try { var ta = sh.querySelector("textarea"); ta.focus(); ta.select(); } catch (e) {}
      }
      try { navigator.clipboard.writeText(txt).then(function () { toast("📋 신문 기사를 복사했어요. 친구에게 붙여 넣어 보내요"); }, manual); } catch (e) { manual(); }
    }
    try {
      if (navigator.share) {
        navigator.share({ title: "티끌 일보 호외", text: txt }).then(function () { toast("📤 신문을 보냈어요"); }, function (e) { if (e && e.name === "AbortError") toast("공유를 취소했어요"); else copyIt(); });
        return;
      }
    } catch (e) {}
    copyIt();
  }
  // 🔁 복기: 이번 판에 내가 내린 결정마다 돈으로 얼마였는지 (산 땅/지은 호텔/샤크 대출)
  function reviewData() {
    var T = (G.tx || []).filter(function (e) { return e.g === G.gid && e.p === 0; }), tl = {}, out = [];
    T.forEach(function (e) {
      if (e.prop == null) return; var r = tl[e.prop] = tl[e.prop] || { cost: 0, sold: 0, bought: 0, built: 0 };
      if (e.type === "buy" || e.type === "auction") { r.cost -= e.amt; r.bought = 1; } else if (e.type === "build") { r.cost -= e.amt; r.built = 1; } else if (e.amt > 0) r.sold += e.amt;
    });
    Object.keys(tl).forEach(function (k) {
      var i = +k, r = tl[k], o = G.own[i], mine = !!(o && o.by === 0), rent = (G.tin || {})[i] || 0, t = TILES[i];
      if (!t || !t.p || (!r.bought && !r.built) || !(mine || r.sold > 0)) return;   // 판 돈을 모르는 땅은 빼요 (추측 안 해요)
      var val = mine ? t.p + (o.lv ? t.p * HOTEL_COST : 0) : 0, v = Math.round((rent + r.sold + val - r.cost) / 100) * 100;
      out.push({ n: t.n + (r.built ? " 호텔" : r.bought ? " 매입" : ""), v: v, d: "받은 이용료 " + wonS(rent) + "원" + (r.sold ? " + 판 돈 " + wonS(r.sold) + "원" : "") + (mine ? " + 지금 가치 " + wonS(val) + "원" : "") + " − 들인 돈 " + wonS(r.cost) + "원" });
    });
    var si = T.filter(function (e) { return /샤크캐피탈 이자/.test(e.why || ""); }).reduce(function (a, e) { return a - e.amt; }, 0);
    if (si > 0) out.push({ n: "🦈 샤크 대출", v: -si, d: "이자로만 " + wonS(si) + "원" + ((G.gs || {}).foreclosed ? ", 강제 매각까지 당했어요" : "") });
    out.sort(function (a, b) { return b.v - a.v; });
    var best = out[0] && out[0].v > 0 ? out[0] : null, worst = out.length && out[out.length - 1].v < 0 ? out[out.length - 1] : null;
    return { best: best, worst: worst, n: out.length };
  }
  function reviewHTML() {
    var R = reviewData(); if (!R.best && !R.worst) return "";
    function row(x, good) { return '<div class="' + (good ? "g" : "b") + '"><span>' + (good ? "👍 최고의 한 수" : "👎 아쉬운 한 수") + ", <b>" + esc(x.n) + "</b></span><em>" + (x.v > 0 ? "+" : "−") + won(Math.abs(x.v)) + "</em><small>" + esc(x.d) + "</small></div>"; }
    return '<div class="rev"><b>🔁 이번 판 복기</b>' + (R.best ? row(R.best, true) : "") + (R.worst ? row(R.worst, false) : "") + "</div>";
  }
  function paperRevHTML() {
    var R = reviewData(); if (!R.best && !R.worst) return "";
    function row(x, good) { return "<div><span>" + (good ? "👍 " : "👎 ") + esc(x.n) + "</span><em>" + (x.v > 0 ? "+" : "−") + won(Math.abs(x.v)) + "</em></div>"; }
    return '<div class="pp-rank pp-rev"><b>🔁 이번 판 복기 <small>- 결정마다 남긴 돈</small></b>' + (R.best ? row(R.best, true) : "") + (R.worst ? row(R.worst, false) : "") + "</div>";
  }
  // ═ #7 이긴 기념 진짜 저금 (🛟 워터탱크로)
  function winSaved() { try { return typeof ledgerLoad === "function" ? ledgerLoad().entries.filter(function (x) { return x.key === "win-" + G.gid; })[0] || null : null; } catch (e) { return null; } }
  function winSaveHTML() {
    if (G.over !== "win" || BOOT.demo || typeof ledgerAdd !== "function") return "";
    var s = winSaved();
    if (s) return '<div class="rsave done"><b>🐷 승리 기념으로 진짜 ' + won(s.amt) + " 저금했어요</b><small>🛟 워터탱크에 들어갔어요. 게임 돈은 가짜지만 이건 진짜!</small></div>";
    return '<div class="rsave"><b>🐷 이긴 기념, 진짜로도 조금 모아 볼까요?</b><small>누르면 🛟 워터탱크에 바로 적혀요 (통장으로 옮기는 건 직접)</small><div class="rsv">' +
      [1000, 3000, 5000, 10000].map(function (v) { return '<button data-town="winsav' + v + '">' + won(v) + "</button>"; }).join("") + "</div></div>";
  }
  function winSave(v) {
    if (!(v > 0) || winSaved() || typeof ledgerAdd !== "function") return;
    try { ledgerAdd({ src: "win", amt: v, desc: "티끌 타운 승리 기념 저금", gid: G.gid, key: "win-" + G.gid }); } catch (e) { return; }
    var el = document.querySelector(".rsave"); if (el) el.outerHTML = winSaveHTML();
    try { coinAdd(Math.max(1, Math.round(v / 1000)), "진짜 저금 보너스"); } catch (e) {}
    sfx("coin"); toast("🐷 워터탱크에 " + won(v) + " 적었어요. 잘했어요!");
  }
  // 💹 수익률: 땅마다 받은 이용료 ÷ 들인 돈(땅값 + 호텔 건설비)
  function roiOf(i) { var o = G.own[i], cost = TILES[i].p + (o && o.lv ? Math.round(TILES[i].p * HOTEL_COST) : 0); return cost ? Math.round(((G.tin || {})[i] || 0) / cost * 100) : 0; }
  function roiHTML() {
    var t = G.tin || {}, ks = Object.keys(t).map(Number).filter(function (i) { return t[i] > 0; }).sort(function (a, b) { return roiOf(b) - roiOf(a); }).slice(0, 3);
    if (!ks.length) return "";
    return '<div class="roi"><b>💹 내 부동산 수익률 TOP ' + ks.length + "</b>" + ks.map(function (i, n) {
      return '<div><span>' + ["🥇", "🥈", "🥉"][n] + " " + TILES[i].n + "</span><em>임대 " + wonS(t[i]) + "원</em><b>" + roiOf(i) + "%</b></div>";
    }).join("") + "<small>수익률 = 받은 이용료 ÷ (땅값 + 호텔 건설비)</small></div>";
  }
  function showResult() {
    var box = document.getElementById("twres");
    if (!box || !open || !G.over) return;
    var win = G.over === "win", g = G.gs || {}, b = G.base || {}, rs = rollStats();
    var n = (G.played || 0) - (b.played || 0), z = rs.zero - (b.zero || 0), sv = Math.max(0, realSaved() - (b.saved || 0));
    var L = allyLeader();
    if (!G.resDone) {
      G.resDone = 1;
      try { coinAdd(win ? 30 : 10, win ? "승리 보상" : "참가 보상"); spAdd(20 + (win ? 20 : 0) + (G.daily ? 15 : 0)); } catch (e) {}
      try { dexTick(); leagueRecord(); dailyRecord(); if (win && G.cbUsed) unlock("cbwin"); if (win && G.daily) unlock("dailywin"); } catch (e) {}
      var st0 = Number(LS.get("pp-town-streak") || 0), best0 = Number(LS.get("pp-town-beststreak") || 0);
      st0 = win ? st0 + 1 : 0; LS.set("pp-town-streak", String(st0)); if (st0 > best0) LS.set("pp-town-beststreak", String(st0));
      var ls0 = Number(LS.get("pp-town-lstreak") || 0); LS.set("pp-town-lstreak", String(win ? 0 : ls0 + 1));
      if (win) setTimeout(fireworks, 300);
      G.resQ = win ? pickQ(RICH_Q) : pickQ(LOSE_Q); G.resTip = win ? "" : pickQ(RAINY);
      var tNew = tierOf(G); G.tierMsg = tNew > (G.tier || 0) ? "⬆️ 난이도 승급! " + TIERS[G.tier || 0].n + " → " + TIERS[tNew].n : tNew < (G.tier || 0) ? "⬇️ 난이도 조정 " + TIERS[G.tier || 0].n + " → " + TIERS[tNew].n + ", 다음 판은 조금 쉬워요" : "🪜 난이도 " + TIERS[tNew].n + (tNew < TIERS.length - 1 ? ", 다음 단계까지 승 " + Math.max(1, Math.ceil(TIERS[tNew + 1].r - ratingOf(G))) + "번" : ", 최고 단계!");
      if (!win) rivalSet(); else if (G.pl.some(function (p) { return p.rival; })) LS.set("pp-town-rival", "null");
      if (G.bounty && !win) log("🎯", "현상금 " + won(G.bounty) + "은 악마들이 나눠 가졌어요");
      styleSave(); hallAdd(win, n); save(); tokCheck();
    }
    var st = Number(LS.get("pp-town-streak") || 0), best = Number(LS.get("pp-town-beststreak") || 0), mot;
    if (win) mot = ["🏆 <b>" + st + "연승</b> 중" + (best > st ? ", 최고 " + best + "연승" : st > 1 ? ", 최고 기록!" : ""), "👹 이번 판 「" + esc(G.lvT || "") + "」 격파! 다음 판 악마들은 <b>Lv." + devilLevel() + "</b>, 새 칭호를 달고 더 세져서 돌아와요. " + (st + 1) + "연승, 가 볼까요?"];
    else {
      var tip = (g.rout || 0) > (g.rin || 0) ? "이용료로 <b>" + won((g.rout || 0) - (g.rin || 0)) + "</b> 더 나갔어요 → 다음엔 한 동네를 독점하고 호텔부터"
        : (g.bought || 0) < 3 ? "땅을 <b>" + (g.bought || 0) + "곳</b>만 샀어요 → 초반 세 바퀴는 보이는 대로 사요"
        : !(g.hotels) ? "호텔이 <b>0채</b>였어요 → 독점하면 바로 호텔, 이용료가 확 뛰어요"
        : "거의 다 왔어요 → 경매에선 🦔 고슴도치로 남의 지갑을 보고 딱 한 발 위로";
      mot = ["💪 " + tip, "🏆 이기면 다음 판 악마가 더 세져요" + (best ? ", 최고 기록 " + best + "연승" : ""), "🐷 통산 " + (G.wins || 0) + "승 " + (G.losses || 0) + "패, 다음 판이 " + ((G.wins || 0) + 1) + "번째 승리예요"];
    }
    var zen = quoteHTML(G.resQ || pickQ(win ? RICH_Q : LOSE_Q), win ? "" : "rain") + (G.resTip ? '<div class="rtip">' + G.resTip + "</div>" : "") +
      '<div class="rmot">' + mot.map(function (x) { return "<div>" + x + "</div>"; }).join("") + "</div>";
    function row(e, k, v) { return '<div class="rrow"><span>' + e + " " + k + "</span><b>" + v + "</b></div>"; }
    box.innerHTML = '<div class="rcard ' + (win ? "win" : "lose") + '"><button class="rclose" data-town="resclose" aria-label="닫기">✕</button><div class="rbig">' + (win ? "🏆" : "😵") + "</div>" +
      "<h2>" + (G.timeUp ? (win ? "⏰ 시간 종료, 순자산 1등!" : "⏰ 시간 종료, 순자산 " + G.timeUp.rank + "등") : win ? "악마들을 모두 파산시켰어요!" : "이번엔 악마들이 이겼어요") + "</h2>" +
      (G.tierMsg ? '<div class="tiermsg' + (/승급/.test(G.tierMsg) ? " up" : "") + '">' + G.tierMsg + "</div>" : "") +
      (G.mmGone ? '<div class="tiermsg">🐐 회장님은 우승 트로피를 챙겨 유유히 모습을 감췄어요. 다음 10판은 아주 가끔(5%)만 나타나요</div>' : "") +
      (G.rivalNext ? '<div class="tiermsg">👑 다음 판에 ' + esc(G.rivalNext) + "이 챔피언으로 돌아와요. 복수하세요!</div>" : G.revenge ? '<div class="tiermsg up">⚔️ 복수 성공! 라이벌을 쓰러뜨렸어요</div>' : "") +
      ((g.rin || 0) > 0 ? '<div class="rtot"><small>🪙 이번 판 총 임대 수입</small><b id="rtotv" data-v="' + (g.rin || 0) + '">0원</b></div>' : "") +
      "<p>" + (win ? "티끌 모아 태산, 통산 " + G.wins + "승" : (L ? "👑 " + nm(L) + "의 연합에게 졌어요" : "다음 판엔 대장부터 노려 봐요")) + "</p>" +
      '<div class="rstats">' + row("🎲", "굴린 주사위", n + "번") + row("📜", "산 땅", (g.bought || 0) + "곳") + row("🏨", "지은 호텔", (g.hotels || 0) + "채") +
      row("💰", "받은 이용료", won(g.rin || 0)) + row("💸", "낸 이용료", won(g.rout || 0)) + row("💀", "파산한 악마", G.pl.filter(function (p, k) { return k > 0 && p.out; }).length + "명" + (g.kills ? " (내 땅에서 " + g.kills + "명)" : "")) + (g.haggle ? row("🤏", "흥정으로 번 돈", won(g.haggle)) : "") + (G.sharkBan ? row("🔨", "상어", "뿅망치로 쫓아냄") : "") + "</div>" +
      winSaveHTML() + finalBarsHTML() + bestHitHTML() + reviewHTML() + roiHTML() + dailyHTML(true) + leagueHTML(true) +
      (z > 0 || sv > 0 ? '<div class="rreal">이번 판 동안 진짜로, ' + [z > 0 ? "무지출 " + z + "일" : "", sv > 0 ? "아낀 돈 " + won(sv) : ""].filter(Boolean).join(", ") + "</div>" : "") +
      zen + '<button class="hlbtn" data-town="hlsheet">🎥 이번 판 하이라이트 보기</button><button class="paperbtn" data-town="paper">📰 티끌 일보 호외가 나왔어요. 1면 보기</button><div class="rbtns"><button class="primary" data-town="resnew">' + (win ? "한 판 더 이기러 가기" : "복수전 하러 가기") + '</button><button class="ghost" data-town="resclose">판 다시 보기</button></div></div>';
    box.classList.add("on");
    (function () { var el = document.getElementById("rtotv"); if (!el) return; var to = +el.dataset.v, t0 = performance.now(), dur = reduced() ? 1 : 1600, tk = 0;
      (function f(now) { var k = Math.min(1, (now - t0) / dur), v = Math.round(to * (1 - Math.pow(1 - k, 3))); el.textContent = num(v) + "원";
        if (SND && !reduced() && k < 1 && ++tk % 4 === 0) tone(700 + 900 * k, 0.03, "square", 0.04);
        if (k < 1) requestAnimationFrame(f); else { el.classList.add("done"); if (SND && !reduced()) { tone(1568, 0.08, "triangle", 0.12); tone(2093, 0.25, "triangle", 0.12, 0.08); } } })(t0); })();
    if (!G.paperSeen) setTimeout(function () { if (open && G.over && !G.paperSeen) showPaper(); }, reduced() ? 100 : 450);   // 📰 판이 끝나면 신문이 먼저 (닫으면 결과 화면)
  }

  // 화면에 뭔가 뜨면 최소 1.4초는 보여 주고 다음으로 넘어가요 (빨리 감기여도)
  var HOLD_UNTIL = 0, HOLD_MS = 1400;
  function holdView(ms) { HOLD_UNTIL = Math.max(HOLD_UNTIL, Date.now() + (ms || HOLD_MS)); }
  function holdLeft() { return Math.max(0, HOLD_UNTIL - Date.now()); }
  function sleep(ms) { return new Promise(function (r) { var d = reduced() ? Math.min(ms, 40) : FAST ? Math.max(15, ms * 0.3) : ms; setTimeout(r, Math.max(d, holdLeft())); }); }
  function reduced() { try { return matchMedia("(prefers-reduced-motion: reduce)").matches; } catch (e) { return false; } }
  function buzz(n) { try { navigator.vibrate && navigator.vibrate(n || 10); } catch (e) {} }
  var BURST_AT = 0;
  function burst(list) { if (Date.now() - BURST_AT < 900) return; BURST_AT = Date.now(); try { var nw = document.getElementById("twnews"); if (nw && nw.classList.contains("on")) return; if (typeof wishBurst === "function" && !reduced()) wishBurst(list); } catch (e) {} }
  // 💳 입출금 알림: 내 돈이 움직일 때마다 위에서 내려와요
  var NOTI = [];
  // 🔊 효과음 (파일 없이 브라우저에서 합성)
  var SND = true, ACX = null;
  try { SND = LS.get("pp-town-sound") !== "0"; } catch (e) {}
  function acx() {
    if (!ACX) { try { ACX = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { ACX = null; } }
    if (ACX && ACX.state === "suspended") { try { ACX.resume(); } catch (e) {} }
    return ACX;
  }
  function tone(f, dur, type, vol, at, f2) {
    var c = acx(); if (!c) return;
    var t0 = c.currentTime + (at || 0), o = c.createOscillator(), g = c.createGain();
    o.type = type || "sine"; o.frequency.setValueAtTime(f, t0);
    if (f2) o.frequency.exponentialRampToValueAtTime(f2, t0 + dur);
    g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(vol || 0.12, t0 + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g); g.connect(c.destination); o.start(t0); o.stop(t0 + dur + 0.02);
  }
  function sfx(name) {
    if (!SND || reduced()) return;
    try {
      if (name === "roll") for (var k = 0; k < 9; k++) tone(260 + Math.random() * 500, 0.035, "square", 0.05, k * 0.09 + Math.random() * 0.03);
      else if (name === "tick") tone(980, 0.035, "triangle", 0.045);
      else if (name === "coin") { tone(988, 0.09, "sine", 0.13); tone(1319, 0.22, "sine", 0.13, 0.08); }
      else if (name === "pay") tone(330, 0.28, "sawtooth", 0.06, 0, 196);
      else if (name === "buy") { tone(1568, 0.07, "triangle", 0.12); tone(2093, 0.18, "triangle", 0.12, 0.07); tone(120, 0.12, "square", 0.04, 0.02); }
      else if (name === "hotel") [523, 659, 784, 1047].forEach(function (f, k) { tone(f, 0.16, "triangle", 0.11, k * 0.09); });
      else if (name === "win") [523, 659, 784, 1047, 784, 1047, 1319].forEach(function (f, k) { tone(f, 0.2, "triangle", 0.12, k * 0.11); });
      else if (name === "lose") [440, 392, 349, 262].forEach(function (f, k) { tone(f, 0.3, "sawtooth", 0.05, k * 0.18); });
      else if (name === "say") tone(240, 0.45, "sawtooth", 0.045, 0, 120);
      else if (name === "bonk") { tone(1400, 0.06, "square", 0.1, 0, 700); tone(500, 0.12, "triangle", 0.12, 0.05, 1800); tone(1800, 0.1, "sine", 0.08, 0.14, 2600); }
      else if (name === "dbl") { tone(1175, 0.08, "square", 0.06); tone(1568, 0.14, "square", 0.06, 0.08); }
    } catch (e) {}
  }

  function notify(delta, label) {
    if (delta) sfx(/부지 구입|땅 거래/.test(label) ? "buy" : /호텔 건설/.test(label) ? "hotel" : delta > 0 ? "coin" : "pay");
    if (!delta || !open) return;
    // 🧾 1.5초 안에 같은 방향(들어옴/나감) 알림이 또 오면 한 장으로 합쳐요
    var last = LAST_NT;
    if (last && last.el.parentNode && !last.el.classList.contains("bye") && Date.now() - last.t < 1500 && (last.v > 0) === (delta > 0)) {
      last.v += delta; last.n++; last.t = Date.now();
      last.el.querySelector("b").textContent = (last.v > 0 ? "+ " : "- ") + num(Math.abs(last.v)) + "원";
      last.el.querySelector("small").textContent = last.first + " 외 " + (last.n - 1) + "건";
      last.el.classList.remove("bump"); void last.el.offsetWidth; last.el.classList.add("bump");
      clearTimeout(last.k); last.k = setTimeout(function () { ntBye(last.el); }, 2400);
      return;
    }
    NOTI.push([delta, label]);
    if (NOTI.length === 1) showNoti();
  }
  function showNoti() {
    var box = document.getElementById("twnoti");
    if (!box || !NOTI.length) return;
    var n = NOTI[0], el = document.createElement("div");
    el.className = "nt " + (n[0] > 0 ? "in" : "out");
    el.innerHTML = '<span class="ni">' + (n[0] > 0 ? "💰" : "💸") + '</span><span class="nb2"><b>' + (n[0] > 0 ? "+ " : "- ") + num(Math.abs(n[0])) + "원</b><small>" + esc(n[1]) + "</small></span>";
    box.appendChild(el);
    while (box.children.length > 1) box.removeChild(box.firstChild);   // 한 장만 (위쪽 정보를 가리지 않게)
    LAST_NT = { el: el, v: n[0], n: 1, first: n[1], t: Date.now() };
    LAST_NT.k = setTimeout(function () { ntBye(el); }, 2400);
    setTimeout(function () { NOTI.shift(); showNoti(); }, reduced() ? 400 : 600);
  }
  var LAST_NT = null;
  function ntBye(el) { el.classList.add("bye"); setTimeout(function () { el.remove(); }, 400); }
  function useName(lv) { return lv ? "호텔 이용" : "땅 이용"; }

  // 😭 내 땅에 걸린 악마의 한마디 (100개를 한 바퀴씩 돌려 써요)
  var SAYS = ["안돼 ㅠㅠ", "하필 여기야?", "내 지갑…", "이용료 실화냐", "아 망했다", "이건 사기야!", "왜 하필 나야", "눈물이 앞을 가린다", "다음엔 안 밟는다", "통장이 텅장 됐다",
    "아까운 내 돈…", "이 동네 너무 비싸", "발을 잘못 디뎠어", "주사위가 날 배신했어", "이번 한 번만 봐줘", "할인은 안 돼?", "카드 되죠? 할부로…", "아니 이게 얼마야", "집주인 너무해", "월세 깎아줘요",
    "으악 돈 나간다", "지갑이 운다", "오늘 운세 최악", "다시 굴리면 안 돼?", "내 땅이었어야 했는데", "괜히 왔다", "여기 함정이었어", "숨만 쉬어도 돈 나가네", "이 동네 물가 무엇", "영수증 주세요… ㅠ",
    "현금이 없는데", "나 오늘 굶어야 해", "배달 시킬 돈인데", "커피 열 잔 값이다", "이건 반칙이야", "기억해 둘 거야", "복수할 거야 😤", "잠깐, 다시 계산해 봐", "이 정도면 도둑이야", "어쩐지 불길하더라",
    "조용히 지나가고 싶었는데", "발밑을 봤어야 했어", "건물주 부럽다", "나도 땅 살 걸", "돈이 녹는다", "내 적금 깨야 하나", "지름신도 울고 간다", "오늘은 여기까지…", "머리가 하얘졌어", "피 같은 내 돈",
    "이건 너무 아파", "할부 되나요?", "외상은 안 돼?", "다음 달에 낼게", "영혼까지 털렸다", "텅장 인증", "잔고야 미안해", "그냥 지나가게 해줘", "문 좀 열어줘 ㅠ", "입장료가 이 가격?",
    "호텔은 너무하잖아", "호텔 왜 이렇게 비싸", "이 동네 다신 안 와", "길을 잘못 들었어", "내비가 여길 왜…", "운이 없어도 너무 없어", "하늘도 무심하시지", "망했어요", "돈이 사라졌어요", "내 돈 돌려내",
    "이건 꿈이야", "주사위 바꿔줘", "다음엔 꼭 피한다", "오늘 지출 폭발", "가계부 찢고 싶다", "무지출은 글렀다", "차라리 감옥이 낫겠다", "은행 어디 있어 ㅠ", "월급날 언제야", "손이 떨린다",
    "지갑 다이어트 강제 시작", "이 집 맛집이었나", "비싸도 너무 비싸", "이게 부동산의 힘…", "졌다, 이번엔", "잊지 않겠다", "두고 보자", "너 땅 언제 샀어?", "몰래 산 거 아니야?", "나도 독점할 거야",
    "가슴이 아프다", "이 맛에 땅 사는구나", "잠깐만, 화장실 좀…", "오늘따라 왜 이래", "계산이 안 맞아", "내 카드 정지될 듯", "엄마한테 혼나겠다", "이건 진짜 아니야", "숨 좀 쉬자", "ㅠㅠㅠㅠ"];
  var SAY_Q = [];
  try { SAY_Q = JSON.parse(LS.get("pp-town-sayq") || "[]") || []; } catch (e) { SAY_Q = []; }
  function nextSay() {
    if (!SAY_Q.length) {
      SAY_Q = SAYS.map(function (x, k) { return k; });
      for (var k = SAY_Q.length - 1; k > 0; k--) { var j = Math.floor(Math.random() * (k + 1)), tmp = SAY_Q[k]; SAY_Q[k] = SAY_Q[j]; SAY_Q[j] = tmp; }
    }
    var idx = SAY_Q.shift();
    LS.set("pp-town-sayq", JSON.stringify(SAY_Q));
    return SAYS[idx] || SAYS[0];
  }
  // 💬 악마 말풍선: 악마 색 테두리의 하얀 말풍선에 또렷한 글씨로 보여줘요
  var SAY_AT = 0;
  // 🐐 마스터마인드의 품격: 반말/ㅋㅋ 없이, 상황에 맞는 격언으로만 말해요
  var MM_VOICE = {
    acq: ["나는 싸게 사지 않네. 옳게 살 뿐이지.", "가격은 지불하는 것이고, 가치는 얻는 것일세.", "기회는 준비된 현금을 좋아하지.", "서두른 쪽이 값을 치르는 법이네."],
    mono: ["한 동네를 온전히 갖는 것, 그게 복리의 시작일세.", "자네의 독점은 여기까지일세. 실례하겠네.", "체스에서도 마지막 한 칸이 가장 비싸지."],
    taunt: ["자네의 수는 이미 읽었네.", "기다리는 법은 나도 알지. 다만 더 오래 기다릴 뿐.", "헐값을 노리는 자는 결국 헐값이 되지.", "연승은 실력일까, 운일까. 오늘 확인해 보세."],
    ally: ["동료의 몫은 반드시 셈해 두게.", "질서 있게 가세. 시장은 혼란을 벌하지.", "좋은 거래였네. 기록해 두지."],
    win: ["복리는 세계 8대 불가사의일세.", "예산 없는 소비는 없네.", "감정으로 사고팔면 시장이 자네를 가르치지.", "현금은 기회의 다른 이름일세."]
  };
  function mmVoice(text) {
    var t = String(text || ""), k = /독점|마지막 한 칸|어림없/.test(t) ? "mono" : /헐값|경매|노리|다 알아|연승|기다렸|안 돼/.test(t) ? "taunt" : /산다|선매수|사 줄|득템|당첨|살게|내 거/.test(t) ? "acq" : /동료|연합|고마워|좋은 거래/.test(t) ? "ally" : "win";
    var L = MM_VOICE[k]; return L[Math.floor(Math.random() * L.length)];
  }
  // 🌊 부산 보드에선 악마들이 부산 사투리를 써요 (회장님은 점잖은 부산 어르신 말투)
  function isBusan() { return CUR_BOARD === "busan" || (G && G.board === "busan"); }
  function bsn(text, P) {
    var t = String(text == null ? "" : text); if (!t || !isBusan()) return t;
    var E = "(?=[^가-힣]|$)", R = function (re, to) { t = t.replace(re, to); };
    if (P && P.mm) {
      R(new RegExp("일세" + E, "g"), "인기라"); R(new RegExp("이지" + E, "g"), "이제"); R(new RegExp("하지" + E, "g"), "하제");
      R(new RegExp("보세" + E, "g"), "보재이"); R(new RegExp("가세" + E, "g"), "가재이"); R(new RegExp("두게" + E, "g"), "두거래이");
      R(new RegExp("([가-힣])네" + E, "g"), "$1네이"); R(new RegExp("습니다" + E, "g"), "습니더"); R(new RegExp("입니다" + E, "g"), "입니더");
      return t;
    }
    R(/진짜로?|정말로?/g, "참말로"); R(/(^|\s)(엄청|완전|되게|아주)(?=\s)/g, "$1억수로"); R(/빨리/g, "퍼뜩"); R(/제대로/g, "단디");
    R(/어떡해|어떡하지/g, "우짜노"); R(/어떻게/g, "우째"); R(/(^|\s)뭐(?=[\s?!.~]|$)/g, "$1머"); R(/(^|\s)왜(?=[\s?!.~]|$)/g, "$1와");
    R(/(^|\s)너(?=\s|는|도|를|가|한테)/g, "$1니"); R(/(^|\s)이거(?=[\s?!.~]|$|는|도)/g, "$1이기"); R(/(^|\s)그거(?=[\s?!.~]|$|는|도)/g, "$1그기");
    R(/안 ?돼/g, "안 된다 카이"); R(/얼마야/g, "얼마고"); R(/몰라/g, "모르겠다");
    R(new RegExp("니다" + E, "g"), "니더"); R(new RegExp("요" + E, "g"), "예"); R(new RegExp("(^|\\s)알아" + E, "g"), "$1안다");
    R(new RegExp("잖아" + E, "g"), "다 아이가"); R(new RegExp(" 거야" + E, "g"), " 끼다"); R(new RegExp(" 거지\\?", "g"), " 끼제?");
    R(/할게|할께/g, "할끼다"); R(/살게|살께/g, "살끼다"); R(/갈게|갈께/g, "갈끼다"); R(/줄게|줄께/g, "주꾸마"); R(/볼게|볼께/g, "볼끼다");
    R(new RegExp("하자" + E, "g"), "하재이"); R(new RegExp("가자" + E, "g"), "가재이"); R(new RegExp("냐" + E, "g"), "나"); R(/지\?/g, "제?");
    R(new RegExp("좋아" + E, "g"), "좋다"); R(new RegExp("싫어" + E, "g"), "싫다"); R(new RegExp("있어" + E, "g"), "있다"); R(new RegExp("없어" + E, "g"), "없다");
    R(new RegExp("([가-힣])야" + E, "g"), "$1다");
    var PX = ["마! ", "아이고~ ", "어이 ", "와 쎄리 ", "", "", ""], h = 0;
    for (var q = 0; q < t.length; q++) h = (h * 31 + t.charCodeAt(q)) % 997;
    var px = PX[h % PX.length]; if (px && !/^(마!|아이고|어이|와 쎄리)/.test(t)) t = px + t;
    return t;
  }
  function sayText(p, text) {
    if (p && p.mm && !Object.keys(MM_VOICE).some(function (k) { return MM_VOICE[k].indexOf(text) >= 0; })) text = mmVoice(text);
    if (p && p.id !== "me" && isBusan()) text = bsn(text, p);
    if (SIMPLE() && Date.now() - SAY_AT < 2500) return;   // 간단 모드: 말풍선은 2.5초에 하나만
    SAY_AT = Date.now();
    sfx("say");
    var box = document.getElementById("twsay");
    if (!box || !open) return;
    var col = p.c || "#1b2a44";
    box.innerHTML = '<div class="sy talk' + (p.mm ? " mm" : "") + '" style="--pc:' + col + '"><span class="sy-e">' + p.e + "</span><div class=\"sy-bb\">" + (p.n ? '<i class="sy-n">' + esc(p.n) + "</i>" : "") + "<b>" + esc(text) + "</b></div></div>";
    var el = box.firstChild;
    setTimeout(function () { if (el.parentNode) el.remove(); }, reduced() ? 2400 : 2700);
  }
  function say(p) { sayText(p, nextSay()); }

  function fx(pos, label, delta) {
    if (!delta || !open) return;
    var tile = document.querySelector('[data-town-tile="' + pos + '"]');
    if (!tile) return;
    var r = tile.getBoundingClientRect(), el = document.createElement("div");
    el.className = "tw-fx " + (delta > 0 ? "up" : "down");
    el.textContent = label + (delta > 0 ? "+" : "−") + short(Math.abs(delta));
    el.style.left = (r.left + r.width / 2) + "px"; el.style.top = (r.top + 2) + "px";
    document.body.appendChild(el);
    setTimeout(function () { el.remove(); }, HOLD_MS);
  }

  // 남은 칸 카운트다운 (내 말이 움직일 때)
  function stepShow(n, first) {
    var el = document.getElementById("twstep");
    if (!el || !open) return;
    el.innerHTML = '<div class="stn' + (first ? " first" : "") + '"><b>' + n + "</b><small>" + (n ? "칸 남았어요" : "도착!") + "</small></div>";
    if (first) { var y = centerLowY(84); el.style.top = y || ""; }
    el.classList.add("on");
  }
  // 📍 보드 가운데 아래쪽 빈 자리 (차례 배너/남은 칸 알약이 4명 현황을 가리지 않게)
  function centerLowY(off) {
    var c = document.querySelector(".tw-center"); if (!c) return null;
    var r = c.getBoundingClientRect(); if (r.bottom < 60 || r.top > innerHeight) return null;
    return Math.min(innerHeight - 40, r.bottom - (off || 36)) + "px";
  }
  function turnBanner(p) {
    var el = document.getElementById("twturn");
    if (!el || !open) return;
    var y = centerLowY(34); el.style.top = y || "";
    el.innerHTML = '<div class="tb2" style="--pc:' + p.c + '">' + p.e + " " + p.n + " 차례" + (allyLeader() === p ? " 👑" : "") + "</div>";
    holdView(); clearTimeout(turnBanner._t); turnBanner._t = setTimeout(function () { el.innerHTML = ""; }, HOLD_MS);
  }
  function stepHide() { var el = document.getElementById("twstep"); if (el) { el.classList.remove("on"); setTimeout(function () { if (!el.classList.contains("on")) el.innerHTML = ""; }, 300); } }

  // 🐾 말이 칸 사이를 미끄러지듯 이동해요 (매 칸마다 보드 전체를 다시 그리지 않아요)
  function tileC(i) { var t = document.querySelector('[data-town-tile="' + i + '"]'); if (!t) return null; var r = t.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width }; }
  function glideStart(p) {
    if (reduced() || !open) return null;
    var c = tileC(p.pos); if (!c) return null;
    var g = document.createElement("div"); g.className = "glide" + (p === me() ? " me" : ""); g.style.setProperty("--pc", p.c);
    g.innerHTML = "<i>" + p.e + "</i>"; g.style.left = c.x + "px"; g.style.top = c.y + "px";
    document.body.appendChild(g);
    // 원래 자리의 말은 잠시 숨겨요
    if (p === me()) { var mk = document.querySelector(".memk"); if (mk) mk.style.visibility = "hidden"; }
    else document.querySelectorAll(".tw-t .tok").forEach(function (t) { if (t.textContent === p.e) t.style.visibility = "hidden"; });
    g._x0 = c.x; g._y0 = c.y; return g;
  }
  function glideTo(g, i, dur) {
    if (!g) return; var c = tileC(i); if (!c) return;
    g.style.transition = "transform " + dur + "ms cubic-bezier(.45,.05,.35,1)";
    g.style.transform = "translate(" + (c.x - g._x0) + "px," + (c.y - g._y0) + "px)";
    var ii = g.firstChild; ii.style.animationDuration = dur + "ms"; ii.classList.remove("hop"); void ii.offsetWidth; ii.classList.add("hop");
  }
  async function move(p, steps, fast) {
    var isMe = p === me();
    if (isMe) { stepShow(steps, true); await sleep(650); }
    var g = glideStart(p);
    for (var s = 0; s < steps; s++) {
      p.pos = (p.pos + 1) % N;
      var stepMs = fast ? 90 : isMe ? 240 : 150;
      if (g) glideTo(g, p.pos, Math.max(80, (FAST ? stepMs * 0.3 : stepMs) - 10)); else draw();
      if (isMe) stepShow(steps - s - 1);
      if (p.pos === 0) { p.cash += payday(p); tx(p, payday(p), "payday", "월급날"); if (p === me()) { notify(payday(p), "월급날"); arcade("PAYDAY!", "월급날 +" + wonS(payday(p)) + "원", "#5cf09a"); paydayFx(); setTimeout(paydayReceipt, 900); } else fx(0, p.e, payday(p)); log(p === me() ? "💵" : p.e, nm(p) + " 월급날 +" + wonS(payday(p)) + "원"); }
      stepFx(p, s, steps);
      if (p === me()) { buzz(6); if (SND) tone(392 + s * 55, 0.06, "square", 0.05); else sfx("tick"); }
      await sleep(stepMs);
    }
    if (g) { await sleep(40); g.remove(); }
    draw();
    if (isMe) { await sleep(350); stepHide(); }
  }
  function stepFx(p, s, steps) {
    if (reduced()) return;
    try {
      var tile = document.querySelector('[data-town-tile="' + p.pos + '"]'); if (!tile) return;
      tile.classList.add("stepon");
      var el = p === me() ? document.querySelector(".memk") : null;
      if (!el) { var tk = tile.querySelectorAll(".tok"); for (var q = 0; q < tk.length; q++) if (tk[q].textContent === p.e) el = tk[q]; }
      if (el) el.classList.add(s === steps - 1 ? "land" : "hop");
      if (p === me()) {
        var r = tile.getBoundingClientRect();
        for (var k = 0; k < 5; k++) {
          var d = document.createElement("i"); d.className = "pxdust";
          d.style.left = (r.left + r.width / 2) + "px"; d.style.top = (r.top + r.height * 0.8) + "px";
          d.style.setProperty("--dx", (Math.random() * 36 - 18).toFixed(0) + "px"); d.style.setProperty("--dy", (-8 - Math.random() * 16).toFixed(0) + "px");
          d.style.background = k % 2 ? me().c : "#ffd45c";
          document.body.appendChild(d); setTimeout(function (x) { return function () { x.remove(); }; }(d), 500);
        }
      }
    } catch (e) {}
  }
  // 👾 새 재미 3: 8비트 아케이드 배너 (월급날, 더블, 체포, 낙찰, 건설)
  // 🎬 큰 글씨 연출은 겹치지 않게 순서대로 (밀리면 최대 3개까지만, 같은 글씨는 한 번만)
  var ARC_Q = [], ARC_ON = false;
  function arcade(big, sub, color) {
    if (!open) return;
    if (ARC_Q.some(function (x) { return x[0] === big; })) return;
    if (ARC_Q.length >= 3) ARC_Q.shift();
    ARC_Q.push([big, sub, color]);
    if (!ARC_ON) arcNext();
  }
  function arcNext() {
    var it = ARC_Q.shift(); if (!it || !open) { ARC_ON = false; return; }
    ARC_ON = true;
    var root = document.getElementById("town"); if (!root) { ARC_ON = false; ARC_Q = []; return; }
    var old = document.getElementById("twarc"); if (old) old.remove();
    var d = document.createElement("div"); d.id = "twarc"; d.setAttribute("aria-hidden", "true"); d.style.setProperty("--ac", it[2] || "#ffd45c");
    d.innerHTML = "<b>" + it[0] + "</b>" + (it[1] ? "<small>" + esc(it[1]) + "</small>" : "");
    var ay = centerLowY(130); if (ay) d.style.top = ay;   // 4명 현황을 가리지 않게 가운데 아래쪽에
    root.appendChild(d);
    if (SND) { tone(523, 0.08, "square", 0.05); tone(659, 0.08, "square", 0.05, 0.08); tone(784, 0.14, "square", 0.05, 0.16); }
    var dur = HOLD_MS;   // 최소 1.4초는 보여요
    setTimeout(function () { if (d.parentNode) d.remove(); arcNext(); }, dur);
  }
  async function jumpTo(p, idx) {
    if (idx < p.pos) { p.cash += payday(p); if (p === me()) notify(payday(p), "월급날"); log("💵", nm(p) + " 월급날 +" + wonS(payday(p)) + "원"); }
    p.pos = idx; draw(); await sleep(250);
    await landInner(p);
  }
  // ✊ 내 선매수 도전: 악마가 안 산 땅은 가위바위보로 이기면 경매 전에 정가로 먼저 살 수 있어요 (비기면 다시, 지면 경매로)
  var RPS = { r: ["✊", "바위"], s: ["✌️", "가위"], p: ["🖐️", "보"] };
  async function rpsPreBuy(i, dv) {
    var m = me(), t = TILES[i], pr = price(i);
    if (AUTO || !m || m.out || m.cash < pr || !bankOk(i, 0)) return false;
    var tie = 0;
    while (true) {
      var pick = await ask("rps", i); G.rpsDv = null; G.rpsNote = null;
      if (!pick || !RPS[pick]) { log("🔨", "선매수 도전 안 하고 " + t.n + " 경매로 가요"); return false; }
      var dp = ["r", "s", "p"][Math.floor(Math.random() * 3)], win = (pick === "r" && dp === "s") || (pick === "s" && dp === "p") || (pick === "p" && dp === "r");
      var line = "🙋 " + RPS[pick][0] + " vs " + RPS[dp][0] + " " + dv.e;
      if (pick === dp) {
        tie++; arcade(line, "비겼어요! 한 번 더", "#9ecbff"); if (SND) tone(440, 0.08, "square", 0.04);
        if (tie >= 3) { log("🤝", t.n + " 가위바위보 세 번 연속 무승부, 경매로 가요"); toast("🤝 세 번 비겨서 경매로 가요"); await sleep(900); return false; }
        G.rpsDv = pi(dv); G.rpsNote = "비겼어요! 한 번 더 (" + RPS[pick][0] + " vs " + RPS[dp][0] + ")"; await sleep(700); continue;
      }
      if (!win) {
        arcade(line, "졌어요… " + t.n + "은 경매로 가요", "#ff8a65"); log("✊", "가위바위보 " + RPS[pick][1] + " vs " + RPS[dp][1] + ", " + nm(dv) + "에게 져서 " + t.n + " 선매수 실패");
        sayText(dv, ["가위바위보도 내가 위지 ㅋㅋ", "어림없지 😈", "다음엔 보를 내 봐 ㅋ"][Math.floor(Math.random() * 3)]); await sleep(900); return false;
      }
      m.cash -= pr; G.own[i] = { by: 0, lv: 0, pay: pr }; tx(m, -pr, "buy", t.n + " 선매수", null, i); unlock("first"); gs("bought", 1); notify(-pr, t.n + " - 가위바위보 선매수");
      arcade(line, "이겼어요! " + t.n + " 정가 " + won(pr) + "에 선매수", "#ffd45c");
      log("⚡", "가위바위보 " + RPS[pick][1] + "로 " + nm(dv) + "을 이기고 " + t.n + "을 정가 " + won(pr) + "에 선매수했어요" + (groupFull(t.g, 0) ? ", " + GROUPS[t.g].name + " 독점!" : ""));
      if (groupFull(t.g, 0)) unlock("mono");
      sayText(dv, ["아 그걸 내네…", "다시 해! 다시!", "운 좋은 줄 알아 😤"][Math.floor(Math.random() * 3)]);
      buzz(25); burst(["✊", "📜", "✨"]); draw(); await sleep(900); return true;
    }
  }
  function ask(kind, i) {
    G.pending = { kind: kind, i: i }; draw();
    return new Promise(function (r) { pendingResolve = r; });
  }

  async function land(p) {
    var c0 = G.pl.map(function (x) { return x.cash; }), owned0 = Object.keys(G.own).length;
    await landInner(p);
    draw();
    G.pl.forEach(function (x, k) { if (k && !x.out) fx(x.pos, x.e, x.cash - c0[k]); });
    if (p === me() && Object.keys(G.own).length > owned0) burst(["📜", "✨", "🔑"]);
  }

  async function landInner(p) {
    var i = p.pos, t = TILES[i], isMe = p === me(), k = pi(p);
    if (t.t === "p") {
      var o = G.own[i], fs = G.sale && G.sale[i];
      if (!o && claimOf(i)) {
        var cl = claimOf(i), cP = G.pl[cl.by];
        if (p === cP && p.cash >= cl.fee + (isMe ? 0 : 20000)) payClaim(i);
        else log("⏳", t.n + "은 " + nm(cP) + "의 인수 대기 땅, 아무도 이용료를 받지 않아요");
        draw(); return;
      }
      if (!o && fs) {
        if (isMe) {
          if (p.cash >= fs.price && await ask("sale", i)) {
            p.cash -= fs.price; G.own[i] = { by: 0, lv: fs.lv }; delete G.sale[i]; unlock("first"); gs("bought", 1);
            notify(-fs.price, t.n + " - 부도 매물 인수" + (fs.lv ? " (호텔 포함)" : ""));
            log("🏷️", fs.from + "의 부도 매물 " + t.n + (fs.lv ? " 호텔" : "") + "을 " + won(fs.price) + "에 인수했어요" + (groupFull(t.g, 0) ? ", 독점!" : ""));
            if (groupFull(t.g, 0)) unlock("mono");
            deedPop(i); buzz(25);
          } else if (p.cash < fs.price) log("😢", t.n + " 부도 매물 살 돈이 부족해요");
        } else if (p.cash >= fs.price + 20000) {
          p.cash -= fs.price; G.own[i] = { by: k, lv: fs.lv }; delete G.sale[i];
          log("🏷️", nm(p) + " " + fs.from + "의 부도 매물 " + t.n + (fs.lv ? " 호텔" : "") + "을 " + won(fs.price) + "에 주워 갔어요");
          sayText(p, ["헐값 득템!", "부도 매물은 못 참지", "호텔째 공짜나 다름없네"][Math.floor(Math.random() * 3)]);
        }
        draw(); return;
      }
      if (!o) {
        var pr = price(i);
        if (isMe) {
          var autoBuy = AUTO && LS.get("pp-town-autobuy") === "1" && p.cash >= pr + 50000;
          if (autoBuy) toast("🛒 자동 구매, " + t.n + " " + won(pr));
          var bOk = bankOk(i, 0);
          if (!bOk) log("🏛️", t.n + "은 은행 땅, 이 동네에 내 땅이 있어야 정가로 살 수 있어요");
          if (bOk && p.cash >= pr && (autoBuy || await ask("buy", i))) {
            p.cash -= pr; G.own[i] = { by: 0, lv: 0, pay: pr }; tx(p, -pr, "buy", t.n + " 부지 구입", null, i); (function (ti) { setTimeout(function () { flyCoins(chipOf(0), document.querySelector('[data-town-tile="' + ti + '"]'), 4, "🪙"); }, 80); })(i); unlock("first"); gs("bought", 1); notify(-pr, t.n + " - 부지 구입"); deedPop(i);
            log("📜", t.n + " 땅을 " + won(pr) + "에 샀어요" + (groupFull(t.g, 0) ? ", " + GROUPS[t.g].name + " 독점! 이제 🏨 호텔을 지을 수 있어요" : ""));
            if (groupFull(t.g, 0)) unlock("mono");
            buzz(20);
          } else {
            var poor = bOk && p.cash < pr;
            if (!bOk) G.passed = null; else if (poor) { log("😢", t.n + " 살 돈이 " + won(pr - p.cash) + " 모자라요"); arcade("💸 " + wonS(pr - p.cash) + "원 모자라요", t.n + " " + won(pr) + ", 경매로 넘어가요", "#ff8a65"); toast("💸 " + t.n + "을 사기엔 " + won(pr - p.cash) + " 모자라요. 경매가 열려요"); await sleep(900); } else G.passed = i;
            if (bankHeld(i)) { if (bOk) log("🏦", t.n + "은 은행 보유 땅, 정가로만 팔아서 경매가 없어요"); G.passed = null; }
            else if (poor) await auction(i, null, "주인 없는 땅, 🐷 내가 살 돈이 모자라서 경매가 열렸어요");   // 💸 돈이 모자라 못 산 건 일부러 넘긴 게 아니라서 선매수 없이 경매로
            else {
              // ⚡ 악마 선매수: 내가 안 산 땅은 실력 있는 악마가 경매 전에 정가로 먼저 사들여요
              var mmP0 = devilsAlive().filter(function (P) { return P.mm && P.cash >= pr + 30000; })[0];   // 🐐 기회가 보이면 회장님은 반드시 파고들어요
              var pre = mmP0 || (skill() >= 0.6 && Math.random() < 0.5 + 0.4 * hawk() ? devilsAlive().filter(function (P) { return P.cash >= pr + 30000; }).sort(function (a, b) { return b.cash - a.cash; })[0] : null);
              if (pre) {
                pre.cash -= pr; G.own[i] = { by: pi(pre), lv: 0, pay: pr }; tx(pre, -pr, "buy", t.n + " 선매수", null, i); G.passed = null;
                log("⚡", nm(pre) + "이 경매가 열리기 전에 " + t.n + "을 정가 " + won(pr) + "에 선매수했어요. 헐값 경매는 없어요");
                arcade("⚡ " + pre.e + " " + pre.n + " 선매수!", "내가 패스한 " + t.n + "을 정가 " + won(pr) + "에", "#ffd45c"); toast("⚡ " + pre.n + "이 " + t.n + "을 정가로 먼저 사 갔어요");
                sayText(pre, ["경매까지 기다릴 줄 알았지? ㅋㅋ", "안 살 거면 내가 산다", "헐값은 없어 😈"][Math.floor(Math.random() * 3)]);
              } else await auction(i, null, "주인 없는 땅, 🐷 내가 안 사서 경매가 열렸어요");
            }
          }
        } else {
          var d = devilDef(p), fav = d.fav && d.fav.indexOf(t.g) >= 0;
          // 🎰 빚에 쫓기는 조급한 악마는 한 방을 노려 여윳돈 없이 질러요. 침착한 악마는 빚이 있으면 더 아껴요
          var ds = desperation(p), gamble = ds > 0.5 + 0.35 * skill(), frugal = p.loan && d.calm > 0.6;
          var resv = gamble ? 0 : (fav ? 0 : d.buyRes) + (p.wary || 0) * 30000 + (frugal ? 50000 : 0);
          var mineInG = groupTiles(t.g).some(function (x) { return G.own[x] && G.own[x].by === k; });
          if (d.prefer === "pricey" && t.p < 70000) { resv = Infinity; tell(p, 0.7); }       // 💎 허세형: 싼 땅은 안 사요
          if (d.prefer === "cheap" && t.p > 60000) { resv = Infinity; tell(p, 0.7); }        // 🧾 가성비형: 비싼 땅은 안 사요
          if (d.boom && disOn(t.g) && disOn(t.g).kind === "good") resv = 0;                // 📈 FOMO형: 호재엔 올인
          if (d.yolo && Math.random() < 0.5) resv = 0;                                      // 🎰 욜로형: 반은 그냥 질러요
          if (d.smart) resv = mineInG ? 10000 : d.buyRes;                                   // 🐐 GOAT: 독점이 보이면 과감하게
          var sk = skill();
          if (resv === Infinity && Math.random() < sk * 0.7) resv = d.buyRes;               // 🧠 실력이 오르면 성격 고집이 줄어요
          if (resv !== Infinity) resv = Math.round(resv * (1 - 0.9 * sk) * (mineInG ? 1 - 0.3 * sk : 1));
          if (resv !== Infinity && !gamble && !(d.smart && mineInG)) resv += aucReserve(p);   // 🏦 경매용 비상금은 따로 남겨요
          var blk = sk >= 0.6 && blocksMe(i), force = false;
          if (blk || (sk >= 0.6 && (favG().indexOf(t.g) >= 0 || (G.spy === "mono" && groupTiles(t.g).some(function (x) { return G.own[x] && G.own[x].by === 0; }))))) { resv = 0; force = true; }
          if (!bankOk(i, k)) resv = Infinity;
          if (p.cash >= pr + resv && (force || gamble || !d.fav || fav || p.cash >= pr + 150000)) {
            if (blk) { log("🧲", nm(p) + "이 내 " + GROUPS[t.g].name + " 독점을 막으려고 " + t.n + "을 사들였어요"); sayText(p, ["독점은 못 하지 ㅋㅋ", "마지막 한 칸은 내 거야", "어림없지 😈"][Math.floor(Math.random() * 3)]); }
            else if (force) log("🧠", nm(p) + "은 내가 좋아하는 동네를 기억하고 " + t.n + "을 먼저 샀어요");
            p.cash -= pr; G.own[i] = { by: k, lv: 0, pay: pr };
            log(p.e, nm(p) + " " + t.n + " 땅을 샀어요. “" + (gamble ? ["빚 갚으려면 한 방이야!", "이거 하나면 역전이다!!", "에라 모르겠다, 올인!"][Math.floor(Math.random() * 3)] : d.talk[Math.floor(Math.random() * d.talk.length)]) + "”");
            if (gamble) sayText(p, "🎰 한 방이다!!");
            // 🕵️ 성격 단서: 성격다운 행동이 쌓이면 짐작할 수 있어요
            if ((d.prefer === "pricey" && t.p >= 70000) || (d.prefer === "cheap" && t.p <= 60000) || (d.boom && disOn(t.g) && disOn(t.g).kind === "good") || (d.yolo && resv === 0) || (d.fav && fav) || (d.id === "hal" && p.cash < 40000) || d.id === "jir") tell(p);
          } else {   // 🔨 악마가 안 사면 항상 경매
            if (frugal) log(p.e, nm(p) + "은 빚이 있어서 " + t.n + "을 침착하게 넘겼어요");
            if (bankHeld(i)) log("🏦", t.n + "은 은행 보유 땅, 경매 없이 넘어가요");
            else if (!(await rpsPreBuy(i, p))) await auction(i, null, "주인 없는 땅, " + p.e + " " + p.n + "이 안 사서 경매가 열렸어요");
          }
        }
      } else if (o.by !== k && G.pl[o.by] && !G.pl[o.by].out && isAlly(p, G.pl[o.by])) {
        log("🤝", nm(p) + "은 연합 악마 " + G.pl[o.by].n + "의 " + t.n + "에서 공짜로 쉬어요");
      } else if (o.by !== k && mortOf(i)) {
        var mo = mortOf(i);
        log("🔒", t.n + "은 " + G.pl[mo.b].n + "이 " + G.pl[mo.l].n + "에게 저당 잡힌 땅, 이용료 없이 지나가요");
        if (isMe) toast("🔒 저당 잡힌 땅이라 이용료가 없어요");
      } else if (o.by !== k && G.pl[o.by] && !G.pl[o.by].out) {
        var owner = G.pl[o.by], r = rent(i), dz = disOn(t.g);
        if (dz && dz.kind === "good") { r = Math.round(r * 1.5 / 100) * 100; log("📈", t.n + " 호재, 이용료 1.5배"); }
        else if (dz) { var disc = Math.min(0.6, (p.lastRoll || 2) * 0.05); r = Math.round(r * (1 - disc) / 100) * 100; log("🚧", t.n + " 복구 중, 주사위 " + (p.lastRoll || 2) + " × 5% = " + Math.round(disc * 100) + "% 할인"); }
        if (owner === me()) { gs("rin", r); G.tin = G.tin || {}; G.tin[i] = (G.tin[i] || 0) + r; } else if (isMe) gs("rout", r);
        if (owner === me()) { rec("rentIn", r); rec("bestRent", r, "max"); if (r >= 100000) unlock("bigrent"); if (o.lv && tod() === "night") unlock("night"); }
        if (isMe && r >= 20000 && (G.items || []).indexOf("shield") >= 0) { G.items.splice(G.items.indexOf("shield"), 1); log("🛡️", "이용료 면제권 발동! " + t.n + " 이용료 " + won(r) + " 면제"); toast("🛡️ 면제권 발동! " + won(r) + " 아꼈어요"); r = 0; }
        if (isMe && owner.mm) { r = Math.round(r * 1.15 / 100) * 100; }   // 🐐 인간에겐 혹독하게: 회장님 땅 이용료 +15%
        if (isMe && owner !== me() && G.bounty) { r = Math.round(r * 1.1 / 100) * 100; }   // 🎯 현상금 사냥: 악마 땅 이용료 +10%
        if (isMe && G.buff && G.buff.left > 0) { var bc = Math.round(r * 0.25 / 100) * 100; r -= bc; log("🍀", "연패 위로 버프, 이용료 " + won(bc) + " 할인"); }
        if (owner === me() && r > 0 && G.goldR != null && G.goldR === (G.myRolls || 0)) { var gx = Math.round(r * 0.5 / 100) * 100; r += gx; log("🌟", "황금 주사위 보너스 +" + won(gx)); }
        if (owner === me() && r > 0) { var zb = zeroBuff(); if (zb) { var zx = Math.round(r * zb / 100 / 100) * 100; if (zx) { r += zx; if (zb >= 25) unlock("zero25"); log("🔥", "무지출 연속 버프 +" + zb + "%, 이용료 " + won(zx) + " 더 받았어요"); } } }
        if (r > 0 && redevOn(t.g)) { r *= 2; log("🏙️", t.n + " 재개발 효과, 이용료 2배 → " + won(r)); }
        if (r > 0) r = wxRent(r, o, owner);
        if (r > 0 && rushOn()) { r = Math.round(r * 1.5 / 100) * 100; log("🏃", "막판 러시, 이용료 1.5배 → " + won(r)); }
        if (owner === me() && r > 0 && G.cb && G.cb.left > 0) { r *= 2; log("🔥", "역전 찬스, 이용료 2배 → " + won(r)); }
        if (owner === me() && r > 0 && G.strat === "atk") { G.strat = null; r *= 2; log("⚔️", "공격 카드 발동, 이용료 2배 → " + won(r)); toast("⚔️ 공격 카드, 이용료 2배!"); }
        if (isMe && r > 0 && G.strat === "def") { G.strat = null; var dh = Math.round(r / 2 / 100) * 100; r -= dh; log("🛡️", "방어 카드 발동, 이용료 " + won(dh) + " 할인"); toast("🛡️ 방어 카드, 이용료 반값!"); }
        var angelCut = 0;
        if (owner === me() && G.angel && G.angel.left > 0) { angelCut = Math.round(r * G.angel.share / 100) * 100; }
        if (r > 0) pay(p, owner, r, nm(p) + " → " + nm(owner) + " " + t.n + " " + LV_NAME[o.lv || 0] + " 이용료 " + won(r));
        if (owner === me() && r > 0) { G.mvpR = G.mvpR || {}; G.mvpR[i] = (G.mvpR[i] || 0) + r; G.gs = G.gs || {}; if (!G.gs.hit || r > G.gs.hit.r) G.gs.hit = { r: r, i: i, by: p.e + " " + p.n, rd: roundsUsed() + 1 }; }
        if (angelCut) { me().cash -= angelCut; G.angel.paid = (G.angel.paid || 0) + angelCut; log("😇", "엔젤 투자자 지분 " + Math.round(G.angel.share * 100) + "%, " + won(angelCut) + " 정산"); }
        if ((owner === me() || isMe) && r >= 50000) impact(owner === me() ? r : -r, t.n + " " + useName(o.lv || 0));
        if (owner === me() && r > 0) { notify(r, t.n + " - " + useName(o.lv || 0)); say(p); setTimeout(function () { rentIn(r, i, pi(p)); }, 120); }
        else if (isMe && r > 0) { notify(-r, t.n + " - " + useName(o.lv || 0)); setTimeout(function () { rentOut(r, o.by); }, 120); }
        if (owner === me()) { buzz(30); burst(["🪙", "💰"]); }
      }
    } else if (t.t === "chance") {
      await chance(p);
    } else if (t.t === "bill") {
      var amt = Math.round(Math.max(10000, Math.round(p.cash * 0.1 / 1000) * 1000) * (todayEvent().billMul || 1) * infl() / 100) * 100;
      pay(p, null, amt, nm(p) + " 카드값 청구서 " + won(amt)); if (isMe) notify(-amt, "카드값 청구서");
      G.pot = (G.pot || 0) + amt; log("🐷", "티끌 저금통 " + won(G.pot) + ", " + restN() + "에 서면 전부 가져가요");
    } else if (t.t === "night") {
      var ns = Math.round(20000 * infl() / 100) * 100;
      pay(p, null, ns, nm(p) + " 새벽 쇼핑으로 " + won(ns)); if (isMe) notify(-ns, "새벽 쇼핑");
      G.pot = (G.pot || 0) + ns;
    } else if (t.t === "jail") {
      p.jail = 1; log("🛒", nm(p) + " 장바구니 감옥에 갇혔어요. 더블이 나와야 나가요");
    } else if (t.t === "bank") {
      if (isMe) {
        G.cnt = G.cnt || {}; G.cnt.bank = (G.cnt.bank || 0) + 1; if (G.cnt.bank >= 3) unlock("bank");
        var rate = todayEvent().bankRate || 0.05, it = Math.min(rate > 0.05 ? 60000 : 30000, Math.max(2000, Math.round(p.cash * rate / 100) * 100));
        p.cash += it; log("🏦", "적금 이자 " + won(it) + "을 받았어요"); notify(it, "적금 은행 - 이자");
        // 💰 정기예금: 현금 일부를 6라운드 묶어 두면 12% 이자 (묶인 돈은 급할 때도 못 꺼내요)
        if (!G.tdep && p.cash >= 80000 && !AUTO && !SIMPLE()) {
          var opts = [0.2, 0.4].map(function (f) { return Math.round(p.cash * f / 10000) * 10000; }), w0 = AUTO; AUTO = false;
          fsShow("bankd", '<div class="fs-top bankd-top"><b>🏦 정기예금 상품</b><span>6라운드, 이자 12% 확정</span></div><div class="fs-body"><div class="angel-e">🏦</div>' +
            '<h2>"묶어 둘수록 불어나요"</h2><p class="fs-p">넣은 돈은 6라운드 동안 꺼낼 수 없어요. 대신 만기에 <b>12% 이자</b>를 붙여 돌려줘요.<br>💡 급한 돈(비상금)은 남겨 두고 넣는 게 정석!</p>' +
            opts.map(function (v) { return '<button class="opt" data-town="pk_d' + v + '"><span>💰</span><b>' + won(v) + " 넣기</b><small>만기에 " + won(Math.round(v * 1.12 / 100) * 100) + ", 남는 현금 " + won(p.cash - v) + "</small></button>"; }).join("") +
            '<div class="fs-btns"><button class="ghost" data-town="pk_no">현금으로 둘게요</button></div></div>');
          var dk = await waitPick(); fsHide(); AUTO = w0;
          if (/^d\d+$/.test(dk || "")) { var dv = +dk.slice(1); if (dv > 0 && p.cash >= dv) { p.cash -= dv; G.tdep = { amt: dv, left: 6 }; notify(-dv, "정기예금 가입"); log("🏦", "정기예금 " + won(dv) + " 가입, 6라운드 뒤 " + won(Math.round(dv * 1.12 / 100) * 100)); gs("dep", 1); } }
        }
      } else log(p.e, nm(p) + "은 은행이 무서워서 그냥 지나가요");
    } else if (t.t === "rest") {
      var pot = G.pot || 0;
      if (pot >= 5000 && isMe && !me().out) {
        var w0r = AUTO; AUTO = false;
        fsShow("rule", '<div class="fs-top rule-top"><b>🎰 저금통 룰렛</b><span>🐷 ' + won(pot) + '</span></div><div class="fs-body"><p class="fs-p">저금통에 <b>' + won(pot) + '</b>이 모였어요. 어떻게 할까요?</p><div class="rcards">' +
          '<button class="rcd open live" data-town="pk_half"><div class="rcd-in"><div class="rcd-b">🃏</div><div class="rcd-f"><span>🐷</span><b>반만 받기</b><small>' + won(Math.round(pot / 2 / 100) * 100) + ' 받고 나머지는 저금통에</small></div></div></button>' +
          '<button class="rcd open live" data-town="pk_allin"><div class="rcd-in"><div class="rcd-b">🃏</div><div class="rcd-f"><span>🎰</span><b>전부 걸기</b><small>50% 확률로 ' + won(pot * 2) + ', 실패하면 0원</small></div></div></button></div></div>');
        var potPk = await waitPick(); fsHide(); AUTO = w0r;
        if (potPk === "allin") {
          G.pot = 0;
          if (Math.random() < 0.5) { p.cash += pot * 2; tx(p, pot * 2, "pot", "저금통 룰렛 2배"); log("🎰", "저금통 룰렛 대성공! " + won(pot * 2)); notify(pot * 2, "저금통 룰렛 2배!"); jackpotFx(pot * 2); arcade("JACKPOT x2!", "🎰 " + won(pot * 2), "#ffd54a"); }
          else { log("🎰", "저금통 룰렛 꽝… " + won(pot) + "이 날아갔어요"); arcade("꽝…", "🎰 " + won(pot) + " 날아감", "#ff6b6b"); sfx("lose"); buzz(120); }
        } else {
          var potHalf = Math.round(pot / 2 / 100) * 100; p.cash += potHalf; G.pot = pot - potHalf; tx(p, potHalf, "pot", "저금통 반 받기");
          log("🐷", "저금통 반 받기, " + won(potHalf) + " (남은 " + won(G.pot) + "은 저금통에)"); notify(potHalf, "티끌 저금통 반"); jackpotFx(potHalf);
        }
      } else if (pot > 0) {
        p.cash += pot; G.pot = 0; log("🐷", nm(p) + " " + restN() + "에서 티끌 저금통 잭팟 " + won(pot) + "!");
        if (isMe) { LS.set("pp-town-jp", "1"); notify(pot, "티끌 저금통 잭팟"); jackpotFx(pot); } else { say(p); toast("😱 " + p.n + "이 저금통 " + won(pot) + "을 털어 갔어요!"); }
      } else log(TILES[6].e, nm(p) + " " + restN() + "에서 쉬어요");
    }
    draw();
  }

  async function chance(p) {
    var isMe = p === me(), deck = isMe || Math.random() < 0.6 * skill() ? ME_CARDS : DEVIL_CARDS, c = deck[Math.floor(Math.random() * deck.length)], v = c[2];
    if (isMe && Math.random() < 0.03) { c = ["🧓", "처음 보는 먼 친척의 유산을 상속받았어요!", Math.round((300000 + Math.random() * 500000) / 10000) * 10000]; v = c[2]; setTimeout(function () { sfx("win"); burst(["🧓", "💰", "💎", "✨"]); }, 400); unlock("heir"); }
    var title = (isMe ? "" : p.n + ", ") + c[1];
    G.card = { e: c[0], n: title, who: isMe ? "🍀 행운 카드" : p.e + " " + p.n + "의 카드" }; draw(); await sleep(900);
    if (isMe) { rec("cards", 1); if ((G.rec.cards || 0) >= 10) unlock("lucky"); }
    if (typeof v === "number") {
      if (v >= 0) { if (isMe) { v += todayEvent().cardBonus || 0; notify(v, "행운 카드 - " + c[1]); } p.cash += v; log(c[0], title + " +" + num(v)); }
      else { pay(p, null, -v, title + " " + num(v)); if (isMe) notify(v, "행운 카드 - " + c[1]); }
    } else if (v === "apgu") { log(c[0], title); G.card = null; await jumpTo(p, 29); }
    else if (v === "bank") { log(c[0], title); G.card = null; await jumpTo(p, BANK); }
    else if (v === "go") { log(c[0], title); p.pos = 0; p.cash += payday(p); notify(payday(p), "월급날"); log("💵", nm(p) + " 월급날 +" + wonS(payday(p)) + "원"); }
    else if (v === "jail") { log(c[0], title); p.pos = JAIL; p.jail = 1; }
    else if (v === "job" || v === "raise" || v === "cut") {
      var before = payday(p), mul = v === "job" ? 2.5 : v === "raise" ? 1.3 : 0.8;
      p.sal = Math.max(0.5, Math.min(8, (p.sal || 1) * mul));
      var after = payday(p);
      if (isMe && p.sal >= 3) unlock("career");
      log(c[0], title + ", 월급 " + wonS(before) + "원 → " + wonS(after) + "원");
      if (isMe) {
        if (v === "cut") { arcade("PAY CUT", "월급 " + short(before) + " → " + wonS(after) + "원", "#ff6b6b"); sfx("lose"); }
        else { arcade(v === "job" ? "NEW JOB!" : "RAISE!", "월급 " + short(before) + " → " + wonS(after) + "원", "#ffd54a"); sfx("win"); burst(["🚀", "💼", "💵", "✨"]); buzz([30, 40, 30]); }
      }
    }
    else if (typeof v === "string" && v.indexOf("item:") === 0) {
      var it = v.slice(5); G.items = G.items || [];
      if (isMe && SIMPLE()) { p.cash += 10000; notify(10000, "행운 카드 - 보너스"); log(c[0], "보너스 +1만 원"); }
      else if (isMe && G.items.length < 3) { G.items.push(it); if (G.items.length >= 3) unlock("bag"); log(c[0], title); toast("🎒 아이템 보관함에 넣었어요. " + ITEM[it].e + " " + ITEM[it].n); burst([ITEM[it].e, "🎒", "✨"]); }
      else if (isMe) { p.cash += 10000; log(c[0], "보관함이 가득 차서 대신 1만 원을 받았어요"); notify(10000, "행운 카드 - 보관함 가득"); }
    }
    else if (v === "bonus") { var bn = payday(p) * 2; p.cash += bn; log(c[0], title + " +" + num(bn)); if (isMe) { notify(bn, "행운 카드 - 성과급"); burst(["🏅", "💵"]); } }
    else if (v === "fight") { log(c[0], title); devilsAlive().forEach(function (d) { pay(d, null, 30000, null); }); }
    else if (v === "freebuild") {
      var mine = Object.keys(G.own).filter(function (i) { return G.own[i].by === 0 && (G.own[i].lv || 0) < 4; });
      if (mine.length) {
        var bi = mine.sort(function (a, b) { return TILES[b].p - TILES[a].p; })[0];
        G.own[bi].lv = 1; unlock("build");
        log(c[0], TILES[bi].n + "에 " + LV_NAME[G.own[bi].lv] + " 공짜로 완공!");
      } else { p.cash += 20000; notify(20000, "행운 카드 - 공사 지원금"); log(c[0], "아직 땅이 없어서 대신 2만 원을 받았어요"); }
    } else if (v === "today") {
      var z = false;
      try { z = challenge(ENTRIES, TODAY, SET.exclude).todayZero; } catch (e) {}
      var b = z ? 30000 : 5000; p.cash += b; notify(b, "행운 카드 - 무지출 보너스"); log(c[0], (z ? "오늘 아직 무지출! " : "무지출은 아니지만 ") + "+" + num(b));
    }
    G.card = null;
  }

  // AI: 독점한 거리에 여유 자금만큼 건물 올리기
  function devilBuild(p) {
    var d = devilDef(p), k = pi(p), n = 0;
    for (var guard = 0; guard < 8; guard++) {
      var res = (allyLeader() === p ? Math.round(d.buildRes / 2) : d.buildRes) + (p.wary || 0) * 30000;
      if (desperation(p) > 0.5) res = 0;                 // 🎰 빚에 쫓기면 호텔로 한 방 역전을 노려요
      else if (p.loan && d.calm > 0.6) res += 60000;     // 침착한 악마는 빚이 있으면 아껴요
      res = Math.round(res * (1 - 0.9 * skill()));
      if (desperation(p) <= 0.5) res += Math.round(aucReserve(p) * 0.8);   // 🏦 호텔을 올려도 경매용 비상금은 남겨요
      var can = buildable(k).filter(function (i) { return p.cash - buildCost(i) >= res; });
      if (!can.length) break;
      var i = can[0]; p.cash -= buildCost(i); G.own[i].lv = 1; n++;
      log(p.e, nm(p) + " " + TILES[i].n + "에 " + bldName(TILES[i].g) + " 완공, “" + d.talk[Math.floor(Math.random() * d.talk.length)] + "”");
    }
    return n;
  }

  // 🎲 3D 주사위: 정육면체 두 개가 화면 가운데서 굴러가요
  var PIPS = { 1: [5], 2: [1, 9], 3: [1, 5, 9], 4: [1, 3, 7, 9], 5: [1, 3, 5, 7, 9], 6: [1, 3, 4, 6, 7, 9] };
  var FACE_ROT = { 1: [0, 0], 6: [0, 180], 2: [0, -90], 5: [0, 90], 3: [-90, 0], 4: [90, 0] };
  function faceHTML(v, cls) {
    var h = '<div class="face ' + cls + '">';
    for (var k = 1; k <= 9; k++) h += PIPS[v].indexOf(k) >= 0 ? '<i class="pip"></i>' : "<i></i>";
    return h + "</div>";
  }
  var XSVG = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';
  function dieSVG(n) {
    var P = { 1: [[12, 12]], 2: [[7, 7], [17, 17]], 3: [[7, 7], [12, 12], [17, 17]], 4: [[7, 7], [17, 7], [7, 17], [17, 17]], 5: [[7, 7], [17, 7], [12, 12], [7, 17], [17, 17]], 6: [[7, 6], [17, 6], [7, 12], [17, 12], [7, 18], [17, 18]] }[n] || [];
    return '<svg class="dsvg" width="26" height="26" viewBox="0 0 24 24" aria-label="주사위 ' + n + '"><rect x="1.5" y="1.5" width="21" height="21" rx="5" fill="#fff" stroke="#1d2b22" stroke-width="1.8"/>' + P.map(function (p) { return '<circle cx="' + p[0] + '" cy="' + p[1] + '" r="2.1" fill="' + (n === 1 ? "#e0453a" : "#1d2b22") + '"/>'; }).join("") + "</svg>";
  }
  function diePair(a, b) { return dieSVG(a) + dieSVG(b); }
  function cubeHTML() {
    return '<div class="cube">' + faceHTML(1, "f1") + faceHTML(6, "f6") + faceHTML(2, "f2") + faceHTML(5, "f5") + faceHTML(3, "f3") + faceHTML(4, "f4") + "</div>";
  }
  async function dice3d(v) {
    var box = document.getElementById("twdice");
    if (!box || reduced()) return;
    var cubes = box.querySelectorAll(".cube");
    box.classList.remove("hide"); box.classList.add("show", "bounce");
    cubes.forEach(function (c) { c.style.transition = "none"; c.style.transform = "rotateX(" + (Math.random() * 360) + "deg) rotateY(" + (Math.random() * 360) + "deg)"; });
    void box.offsetWidth;
    cubes.forEach(function (c, n) {
      var r = FACE_ROT[v[n]], sx = 720 + 360 * Math.floor(Math.random() * 2), sy = 720 + 360 * Math.floor(Math.random() * 2);
      c.style.transition = "transform " + (0.95 + n * 0.15) + "s cubic-bezier(.2,.75,.25,1)";
      c.style.transform = "rotateX(-24deg) rotateY(" + (n ? -30 : 30) + "deg) rotateX(" + (r[0] + sx) + "deg) rotateY(" + (r[1] + sy) + "deg)";
    });
    holdView(1250); await sleep(1250);
    holdView(); buzz(20);
    await sleep(450);
    box.classList.add("hide");
    setTimeout(function () { box.classList.remove("show", "bounce", "hide"); }, 350);
  }

  function rollTwo() { return [1 + Math.floor(Math.random() * 6), 1 + Math.floor(Math.random() * 6)]; }
  var JAIL_FEE = 50001;
  // 🎲 굴리고 이동: 더블이면 한 번 더, 두 번 연속 더블이면 과속 소비 단속으로 감옥
  async function rollMove(p, isMe) {
    for (var n = 1; n <= 2 && !p.out && !G.over; n++) {
      var dd = isMe ? (dice = await rollAnim()) : rollTwo(), dbl = dd[0] === dd[1];
      if (isMe && n === 1 && Math.random() < 0.04) { G.goldR = G.myRolls || 0; arcade("GOLDEN DICE!", "🌟 이번 라운드 받는 이용료 1.5배", "#ffd54a"); log("🌟", "황금 주사위! 이번 라운드 동안 받는 이용료 1.5배"); buzz([20, 40, 20, 40]); if (SND && !reduced()) [784, 988, 1175, 1568].forEach(function (f, j) { tone(f, 0.12, "triangle", 0.11, j * 0.07); }); var dEl = document.getElementById("twdie"); if (dEl) dEl.classList.add("golden"); }
      var sum = isMe ? dd[0] + dd[1] : Math.max(2, dd[0] + dd[1] + (todayEvent().devilDice || 0));
      if (dbl && n >= 2) {
        p.pos = JAIL; p.jail = 1;
        log("🚨", nm(p) + " 주사위 " + dd[0] + " + " + dd[1] + ", 또 더블! 과속 소비 단속, 장바구니 감옥행");
        if (isMe) { buzz([40, 60, 40]); arcade("BUSTED!", "더블 두 번 연속, 감옥행", "#ff6b6b"); }
        draw(); await sleep(isMe ? 700 : 300); return;
      }
      if (isMe) {
        log("🎲", "주사위 " + dd[0] + " + " + dd[1] + " = " + sum + (dbl ? ", 더블! 보너스 +1만, 한 번 더 굴려요" : ""));
        if (dbl) { var db = rule("dbl5") ? 50000 : 10000; p.cash += db; notify(db, "더블 보너스"); arcade("DOUBLE!", "한 번 더 굴려요", "#ffd45c"); }
      } else log(p.e, nm(p) + " 주사위 " + sum + (dbl ? ", 더블! 한 번 더" : ""));
      p.lastRoll = sum;
      await move(p, sum, !isMe); await land(p);
      if (isMe) await settleMe(); else { if (!SIMPLE()) await devilMortgage(p); devilLoanCheck(p); }
      if (!dbl || p.jail || p.out || G.over) return;
      if (isMe) { toast("🎲 더블! 한 번 더 굴려요"); await sleep(600); } else await sleep(300);
    }
  }

  async function turn() {
    if (busy || G.over || G.setup) return;
    if (G.needOrder) { await orderCeremony(); autoNext(); return; }
    var opening = !!G.openSeq;
    if (!opening && rollsLeft() <= 0) { toast("주사위가 없어요. 1시간마다 🎲 10개씩 충전돼요"); return; }
    var tw = document.getElementById("town"); if (tw && tw.scrollTop > 60) tw.scrollTo({ top: 0, behavior: reduced() ? "auto" : "smooth" });
    busy = true; building = false; trading = false; if (!opening) { spendRoll(); G.myRolls = (G.myRolls || 0) + 1; COMBO = 0; ROUND_IN = []; } G.turnMark = G.logN || 0; G.pending = null; G.lastSum = null;
    var snap0 = G.pl.map(function (x, k) { return { c: x.cash, l: Object.keys(G.own).filter(function (i) { return G.own[i].by === k; }).length, h: Object.keys(G.own).filter(function (i) { return G.own[i].by === k && G.own[i].lv; }).length, out: x.out }; }); if (!buildable(0).length) G.autoBuildSeen = false; draw();
    try {
      var M = me();
      G.debtMode = true;
      if (!opening) {
      await disasterRound();
      if (!SIMPLE()) marketTick();
      await subscriptionDraw();   // 📌 청약은 간단 모드에서도 3라운드마다
      if (!SIMPLE()) await propertyTax();
      if (G.tdep && typeof G.tdep === "object") { G.tdep.left--; if (G.tdep.left <= 0) { var back = Math.round(G.tdep.amt * 1.12 / 100) * 100; M.cash += back; notify(back, "정기예금 만기"); log("🏦", "정기예금 만기! 원금 " + won(G.tdep.amt) + " + 이자 " + won(back - G.tdep.amt)); toast("🏦 정기예금 만기, " + won(back) + " 입금"); sfx("coin"); G.tdep = null; } }
      if (G.buff && G.buff.left > 0) { G.buff.left--; if (!G.buff.left) log("🍀", "연패 위로 버프가 끝났어요. 이제 실력으로!"); }
      if (G.angel && G.angel.left > 0) { G.angel.left--; if (!G.angel.left) log("😇", "엔젤 투자 계약 종료, 지분 정산 총 " + won(G.angel.paid || 0)); }
      if (!SIMPLE()) await angelOffer();
      if (skill() >= 0.5 && !G.ally && devilsAlive().length >= 2) {
        var topD = Math.max.apply(null, devilsAlive().map(function (x) { return netWorth(x); }));
        if (netWorth(M) > topD * (1.6 - 0.4 * skill())) { formAlliance(true); log("🧠", "악마들이 당신의 기세를 눈치채고 일찍 손을 잡았어요"); }
      }
      if (!SIMPLE()) await maintRound();
      await loanTick();
      await settleMe();
      if (G.over) return;
      // 🦈 돈이 바닥이면 상어가 먼저 찾아와요
      if (!G.loan && !G.sharkBan && !G.sharkUsed && M.cash < 40000 && (G.myRolls || 0) >= (G.sharkNext || 0) && Math.random() < 0.45) {
        var amt0 = 300000, w0 = AUTO; AUTO = false;
        fsShow("shark", loanOfferHTML(amt0, (G.sharkNo ? "또 왔습니다! " : "") + "요즘 지갑이 가벼우시죠?"));
        await sharkAnswer(amt0);
        fsHide(); AUTO = w0; draw();
      }
      var goOn = true;
      if (M.jail) {
        var wj = AUTO, canPay = M.cash >= JAIL_FEE; AUTO = false;
        if (!wj) fsShow("jail", '<div class="fs-top jail-top"><b>🛒 장바구니 감옥</b><span>' + (M.jail > 1 ? "마지막 턴, " : "1번째 턴, ") + "더블이 나오면 탈출</span></div>" +
          '<div class="fs-body"><div class="jail-art">🛒</div><p class="fs-p">주사위를 굴려 <b>더블</b>이 나오면 탈출하고, <b>다음 턴부터</b> 움직여요. ' + (M.jail > 1 ? "이번에 더블이 안 나와도 <b>무료로 풀려나요</b> (감옥은 최대 두 턴)." : "더블이 안 나오면 한 턴 더 갇혀요. 두 번째 턴이 지나면 무료로 풀려나요.") + '</p>' +
          '<p class="fs-p">아니면 보석금 <b>' + won(JAIL_FEE) + "</b>을 내고 바로 나가서 이번 턴에 굴려요. 보석금은 🐷 티끌 저금통에 쌓여요.</p>" +
          '<div class="fs-btns jail-btns"><button class="primary" data-town="pk_jroll">🎲 더블 노리기</button><button class="ghost" data-town="pk_jpay"' + (canPay ? "" : " disabled") + ">💸 " + won(JAIL_FEE) + " 내고 나가기</button></div>" +
          '<div class="auc-cash">내 돈 ' + won(M.cash) + (canPay ? "" : ", 보석금이 모자라요") + "</div></div>");
        var jp = wj ? "jroll" : await waitPick(); fsHide(); AUTO = wj;   // 자동 굴리기 중엔 멈추지 않고 더블을 노려요
        if (jp === "jpay" && M.cash >= JAIL_FEE) {
          M.cash -= JAIL_FEE; G.pot = (G.pot || 0) + JAIL_FEE; M.jail = 0; notify(-JAIL_FEE, "감옥 보석금");
          log("💸", "보석금 " + won(JAIL_FEE) + "을 내고 감옥에서 나왔어요. 저금통 " + wonS(G.pot) + "원"); draw();
        } else {
          dice = await rollAnim(); goOn = false;
          if (dice[0] === dice[1]) { M.jail = 0; log("🔓", "주사위 " + dice[0] + " + " + dice[1] + ", 더블! 감옥 탈출, 다음 턴부터 움직여요"); buzz([20, 40, 20]); burst(["🔓", "🎉"]); }
          else if (M.jail >= 2) { M.jail = 0; log("🔓", "주사위 " + dice[0] + " + " + dice[1] + ", 감옥 두 턴을 채워서 무료 석방, 다음 턴부터 움직여요"); burst(["🔓"]); }
          else { M.jail++; log("🛒", "주사위 " + dice[0] + " + " + dice[1] + ", 더블 실패, 한 턴 더 갇혀요 (다음 턴엔 무조건 석방)"); }
          draw(); await sleep(400);
        }
      }
      if (goOn && !G.over) await rollMove(M, true);
      }
      // 🎲 출발 순서대로: 첫 바퀴엔 나보다 먼저인 악마만, 그 뒤엔 내 다음 사람부터 한 바퀴
      var seq = opening ? G.openSeq : cycleSeq(); G.openSeq = null;
      for (var si = 0; si < seq.length && !G.over; si++) {
        var k = seq[si], P = G.pl[k];
        if (P.out) continue;
        G.turnOf = k; draw(); turnBanner(P);
        await sleep(300);
        P.irr = Math.max(0, (P.irr || 0) - 10);
        devilLoanTick(P); if (P.out || G.over) { draw(); continue; }
        devilMortSettle(P); devilCashKeep(P);
        var pdef = devilDef(P) || {};
        if (pdef.leak) tell(P, 0.5);
        if (pdef.earn) { P.cash += pdef.earn; if (Math.random() < 0.3) log(P.e, nm(P) + " 📢 성공 강의 판매 수익 +" + won(pdef.earn)); }
        if (pdef.leak && Math.random() > 0.8 * skill()) { pay(P, null, pdef.leak, nm(P) + " " + (pdef.leakMsg || "📺 구독료") + " " + won(pdef.leak) + " 자동결제"); if (P.out) { draw(); continue; } }
        if (pdef.smart && P.cash > 0) { var ci = Math.min(6000, Math.round(P.cash * 0.02 / 100) * 100); if (ci) { P.cash += ci; log("🐐", nm(P) + " 복리 이자 +" + won(ci)); } }
        if (P.jail) {
          if (P.cash >= JAIL_FEE + 150000 + (P.wary || 0) * 50000) {
            P.cash -= JAIL_FEE; G.pot = (G.pot || 0) + JAIL_FEE; P.jail = 0; log(P.e, nm(P) + " 보석금 " + won(JAIL_FEE) + "을 내고 나왔어요. 저금통 " + wonS(G.pot) + "원");
          } else {
            var jd = rollTwo();
            if (jd[0] === jd[1]) { P.jail = 0; log("🔓", nm(P) + " " + jd[0] + " + " + jd[1] + " 더블, 감옥 탈출! 다음 턴부터 움직여요"); }
            else if (P.jail >= 2) { P.jail = 0; log("🔓", nm(P) + " 감옥 두 턴을 채워서 무료 석방, 다음 턴부터 움직여요"); }
            else { P.jail++; log(P.e, nm(P) + " 더블 실패 (" + jd[0] + " + " + jd[1] + "), 한 턴 더 감옥"); }
            draw(); continue;
          }
        }
        await rollMove(P, false);
        if (!P.out && !G.over && tribute(P)) { draw(); await sleep(350); }
        await dfWait();
        var L0 = allyLeader();
        if (L0 && !L0.out && !G.over && devilBuild(L0)) { draw(); await sleep(250); }
        if (!P.out && !G.over && P !== L0 && devilBuild(P)) { draw(); await sleep(250); }
      }
      if (!G.over) await proactiveOffer();
      cashTax(); devilConsolidate(); await dfWait();
      if (!G.over) await trapAuction();
      if (!G.over && G.estQ && G.estQ.length) await estateShow();
      if (!G.over) await stratPick();
      await settleMe();
    } finally {
      G.debtMode = false; if (me().cash < 0 && !G.over) { liquidate(me()); if (me().cash < 0) bankrupt(me(), null); }
      G.turnOf = 0; busy = false;
      mvpPick();
      if (!SIMPLE()) missionTick();
      finaleCheck();
      if (G.cb && G.cb.left > 0) G.cb.left--;
      timeCheck();
      if (!G.over) { comebackCheck(); devilFeud(); roundExtras(); }
      try { dexTick(); } catch (e) {}
      if (ROUND_IN.length && !SIMPLE()) receiptFx(ROUND_IN.slice());
      inStreakTick(ROUND_IN.length > 0);
      // 🧾 라운드 요약: 이번 한 바퀴 동안 누가 얼마나 벌고 잃었는지
      G.lastSum = G.pl.map(function (x, k) { var o = snap0[k] || { c: x.cash, l: 0, h: 0 }; return { k: k, dc: x.cash - o.c, dl: Object.keys(G.own).filter(function (i) { return G.own[i].by === k; }).length - o.l, dh: Object.keys(G.own).filter(function (i) { return G.own[i].by === k && G.own[i].lv; }).length - o.h, bust: x.out && !o.out }; });
      G.hist = G.hist || []; G.hist.push(G.pl.map(function (x) { return x.out ? 0 : Math.max(0, netWorth(x)); })); if (G.hist.length > 160) G.hist = G.hist.filter(function (x, k) { return k % 2 === 0; });
      save(); draw();
      if (G.over === "win") burst(["🏆", "🎉", "🐷", "✨"]);
      autoNext();
    }
  }
  // 🔁 자동 굴리기: 땅을 살지 묻는 순간이나 호텔을 지을 수 있게 되면 잠깐 멈춰요
  function autoNext() {
    if (!AUTO) return;
    if (!open || G.over || G.setup || rollsLeft() <= 0) { setAuto(false); return; }
    if (buildable(0).length && !G.autoBuildSeen) { G.autoBuildSeen = true; setAuto(false); toast("🏨 호텔을 지을 수 있어요! 자동 굴리기를 멈췄어요"); return; }
    setTimeout(function () { if (AUTO && !busy) turn(); }, Math.max(FAST ? 150 : 450, holdLeft()));
  }
  function setAuto(on) { AUTO = on; draw(); }
  // 🐕 자동 굴리기 감시견: 자동이 켜져 있는데 아무 창도 없이 멈춰 있으면 다시 굴려요 (어떤 경로로 멈춰도 복구)
  var AUTO_IDLE = 0;
  setInterval(function () {
    if (!open || !AUTO || busy || !G || G.over || G.setup || document.hidden) { AUTO_IDLE = 0; return; }
    var fsx = (document.getElementById("twfs") || {}).className, blocked = fsx || document.body.classList.contains("sheet-open") || document.getElementById("twq") || document.querySelector("#twnews.on") || waitPick._r;
    if (blocked) { AUTO_IDLE = 0; return; }
    if (++AUTO_IDLE >= 3) { AUTO_IDLE = 0; turn(); }
  }, 1000);

  async function rollAnim() {
    var F = "⚀⚁⚂⚃⚄⚅", v = rollTwo(), el;
    sfx("roll"); if (v[0] === v[1]) setTimeout(function () { sfx("dbl"); }, 1300);
    if (!reduced() && document.getElementById("twdice")) {
      await dice3d(v);
      el = document.getElementById("twdie");
      if (el) { el.innerHTML = diePair(v[0], v[1]); el.classList.add("pop"); }
      return v;
    }
    for (var k = 0; k < 8; k++) {
      el = document.getElementById("twdie");
      if (el) { el.innerHTML = diePair(1 + Math.floor(Math.random() * 6), 1 + Math.floor(Math.random() * 6)); el.classList.add("spin"); }
      await sleep(70);
    }
    el = document.getElementById("twdie");
    if (el) { el.innerHTML = diePair(v[0], v[1]); el.classList.remove("spin"); el.classList.add("pop"); }
    buzz(15);
    return v;
  }

  // 내가 호텔 짓기 (주사위 굴리기 전 언제든)
  function doBuild(i) {
    var M = me(), c = buildCost(i), r0 = rent(i);
    if (busy || G.over || buildable(0).indexOf(i) < 0) return;
    if (M.cash < c) { toast("건설비 " + won(c) + "이 부족해요"); return; }
    M.cash -= c; G.own[i].lv = 1; tx(M, -c, "build", TILES[i].n + " 호텔 건설", null, i);
    if (skill() >= 0.6) { G.halfR = G.halfR || {}; G.halfR[i] = (G.played || 0) + 8; setTimeout(function () { log("🏚️", "악마들이 " + TILES[i].n + " 호텔에 재건축 민원을 넣었어요. 주사위 8번 동안 이용료 반값"); toast("🏚️ 악마들의 민원, " + TILES[i].n + " 이용료 한동안 반값"); }, 900); } gs("hotels", 1); notify(-c, TILES[i].n + " - 호텔 건설");
    unlock("build"); if (groupTiles(TILES[i].g).every(function (x) { return G.own[x] && G.own[x].lv; })) { unlock("hotel"); log("🏙️", GROUPS[TILES[i].g].name + " 랜드마크 완성!"); setTimeout(function () { landmark(TILES[i].g); }, 300); }
    var r1 = rent(i), payback = Math.ceil(c / Math.max(1, r1));
    log("🏨", TILES[i].n + "에 " + bldName(TILES[i].g) + " 완공, 이용료 " + won(r0) + " → " + won(r1) + ", " + payback + "번 받으면 본전"); arcade("BUILD!", "⚡ 이용료 " + short(r0) + " → " + short(r1) + " (×" + (r1 / Math.max(1, r0)).toFixed(1) + ")", "#5fe3c8");
    setTimeout(function () { flyCoins(chipOf(0), document.querySelector('[data-town-tile="' + i + '"]'), 6, "🪙"); }, 60);
    toast("🏨 " + TILES[i].n + " 호텔 완공! 손님 " + payback + "명이면 건설비 " + wonS(c) + "원 회수");
    buzz(25); burst(["🏨", "✨", "🎉"]);
    if (!buildable(0).length) building = false;
    save(); draw();

  }

  // ── 화면 ──
  function rc(i) { // 가로 7 × 세로 10 둘레
    if (i <= 6) return [1, i + 1];
    if (i <= 15) return [i - 5, 7];
    if (i <= 21) return [10, 7 - (i - 15)];
    return [10 - (i - 21), 1];
  }
  function pyLabel(py) { return py >= 10000 ? (Math.round(py / 1000) / 10) + "억" : num(py) + "만"; }
  var BLD = {
    A: { n: "캡슐 호텔", x: -3, wall: "#ebe4d6", side: "#bcae95", roof: "#707070", glass: "#ffd166", sign: "C" },
    B: { n: "한옥 스테이", x: -4, wall: "#f4ead6", side: "#c9b38c", roof: "#3c3f4a", glass: "#c98a4b", sign: "한", eave: 1 },
    C: { n: "부티크 호텔", x: 0, wall: "#f8dbe5", side: "#d59bad", roof: "#d9609e", glass: "#6fc3df", sign: "B" },
    D: { n: "레지던스", x: 3, wall: "#fff2df", side: "#d8c3a0", roof: "#ef8f1f", glass: "#5aa7ea", sign: "R" },
    E: { n: "비즈니스 호텔", x: 6, wall: "#a9cbe9", side: "#7097bd", roof: "#2c3e50", glass: "#e6f4ff", sign: "★" },
    F: { n: "스터디 스테이", x: 2, wall: "#fff6cf", side: "#d6c47a", roof: "#e6b800", glass: "#4f9fe3", sign: "S" },
    G: { n: "루프탑 호텔", x: 5, wall: "#d8f1e4", side: "#9ccab2", roof: "#2e9e6a", glass: "#ffd166", sign: "♪", deck: 1 },
    H: { n: "펜트하우스", x: 8, wall: "#ebe6f8", side: "#b1a9d8", roof: "#c9a227", glass: "#8fb7ff", sign: "P" }
  };
  function bldName(g) { return (BLD[g] || { n: "호텔" }).n; }
  function hotelSVG(g) {
    var B = BLD[g] || { x: 0, wall: "#f6ecd6", side: "#cdb488", roof: "#e2574c", glass: "#5aa7ea", sign: "H" }, T = 14 - B.x, fh = 14 + B.x, sc = (GROUPS[g] || {}).c || "#1f5ed8";
    function win(fill) { var r = ""; for (var y = 1.4; y < fh - 5; y += 3.3) for (var x = 1.2; x < 9; x += 3) r += '<rect x="' + x + '" y="' + y + '" width="1.9" height="2.1" rx=".3" fill="' + fill + '"/>'; return r; }
    return '<svg viewBox="0 -9 24 43" aria-hidden="true">' +
      '<ellipse cx="12" cy="31.5" rx="11" ry="2.6" fill="rgba(0,0,0,.22)"/>' +
      '<path d="M2 ' + T + " 12 " + (T + 5) + ' 12 33 2 28Z" fill="' + B.wall + '" stroke="#5a4630" stroke-width=".5" stroke-linejoin="round"/>' +
      '<path d="M12 ' + (T + 5) + " 22 " + T + ' 22 28 12 33Z" fill="' + B.side + '" stroke="#5a4630" stroke-width=".5" stroke-linejoin="round"/>' +
      (B.eave ? '<path d="M0 ' + (T + 1) + " 12 " + (T - 5) + " 24 " + (T + 1) + " 12 " + (T + 7) + 'Z" fill="' + B.roof + '" stroke="#1d1f26" stroke-width=".5"/>'
        : '<path d="M2 ' + T + " 12 " + (T - 5) + " 22 " + T + " 12 " + (T + 5) + 'Z" fill="' + B.roof + '" stroke="rgba(0,0,0,.45)" stroke-width=".5" stroke-linejoin="round"/>') +
      (B.deck ? '<path d="M5 ' + (T - 1) + " 12 " + (T - 4.5) + '" stroke="#fff" stroke-width=".7"/><circle cx="15" cy="' + (T - 1) + '" r="1.3" fill="#ffd166"/>' : "") +
      '<g transform="matrix(1 .5 0 1 2 ' + T + ')">' + win(B.glass) + '<rect x="2.8" y="' + (fh - 3.9) + '" width="4.4" height="1" fill="' + B.roof + '"/><rect x="3.7" y="' + (fh - 2.9) + '" width="2.6" height="2.9" fill="#6b4226"/></g>' +
      '<g transform="matrix(1 -.5 0 1 12 ' + (T + 5) + ')" opacity=".85">' + win(B.glass) + "</g>" +
      '<rect x="11.5" y="' + (T - 7.5) + '" width="1" height="4" fill="#4b4b4b"/>' +
      '<rect x="8.4" y="' + (T - 13.4) + '" width="7.2" height="6.4" rx="1.3" fill="' + sc + '" stroke="#fff" stroke-width=".8"/>' +
      '<text x="12" y="' + (T - 8.3) + '" text-anchor="middle" font-size="5" font-weight="900" fill="#fff" font-family="Arial,Helvetica,sans-serif">' + B.sign + "</text></svg>";
  }
  function bldHTML(lv, g) { return lv ? '<i class="htl" aria-label="' + bldName(g) + '">' + hotelSVG(g) + "</i>" : ""; }
  // 🏙️ 한 동네를 호텔로 다 채우면 랜드마크 완성 연출
  function landmark(g) {
    var root = document.getElementById("town"); if (!root) return;
    var old = document.getElementById("twlmk"); if (old) old.remove();
    var d = document.createElement("div"); d.id = "twlmk"; d.setAttribute("role", "status");
    d.innerHTML = '<div class="lmk-in"><div class="lmk-row"><i class="htl s">' + hotelSVG(g) + '</i><i class="htl">' + hotelSVG(g) + '</i><i class="htl s">' + hotelSVG(g) + '</i></div><b>🏙️ 랜드마크 완성!</b><small>' + esc(GROUPS[g].name) + " 전체가 호텔이 됐어요</small></div>";
    root.appendChild(d); sfx("coin"); buzz([30, 60, 30]);
    setTimeout(function () { if (d.parentNode) d.remove(); }, 2900);
  }
  var SP_BG = { go: "#d9f6e2", jail: "#ffe1dc", bank: "#dce8ff", rest: "#e3f6e9", chance: "#fff3c4", bill: "#ffe4ef", night: "#ebe5ff" };
  function nearMono(i) {
    var g = TILES[i].g, tl = groupTiles(g), o = G.own[i];
    for (var k = 0; k < G.pl.length; k++) {
      if (G.pl[k].out || (o && o.by === k)) continue;
      if (tl.every(function (x) { return x === i || (G.own[x] && G.own[x].by === k); })) return { k: k };
    }
    return null;
  }
  function tileHTML(i) {
    var t = TILES[i], p = rc(i), o = G.own[i], corner = CORNERS.indexOf(i) >= 0, owner = o ? G.pl[o.by] : null, cb = building && buildable(0).indexOf(i) >= 0;
    var ct = trading && o && o.by > 0 && !o.lv && !(G.tradeBlock && G.tradeBlock[i] === (G.played || 0));
    var meHere = !G.setup && !me().out && me().pos === i;
    var cls = "tw-t" + (meHere ? " mehere" : "") + (!o && G.sale && G.sale[i] ? " onsale" : "") + (t.g && disOn(t.g) ? (disOn(t.g).kind === "good" ? " boom" : " damaged") : "") + (t.t === "p" ? " prop" : " sp") + (corner ? " corner" : "") + (cb ? " canbuild" : "") + (ct ? " cantrade" : "") + (owner ? " owned " + (o.by === 0 ? "mine" : "theirs") : "");
    var style = "grid-row:" + p[0] + ";grid-column:" + p[1] + (t.g ? ";--gc:" + GROUPS[t.g].c : ";--sb:" + (SP_BG[t.t] || "#f7f4ec")) + (owner ? ";--oc:" + owner.c : "");
    var full = o && groupFull(t.g, o.by), mg = mortOf(i), cl = !o && claimOf(i);
    if (mg) cls += " mort"; if (cl) cls += " claimed";
    // 🎯 독점 임박: 이 땅만 있으면 누군가 독점이 돼요 (내 기회면 초록, 악마 위협이면 빨강)
    var near = t.t === "p" && !G.setup ? nearMono(i) : null;
    if (near) { cls += near.k === 0 ? " nearme" : " neardv"; style += ";--nc:" + G.pl[near.k].c; }
    // 🏷️ 칸 하나엔 배지 하나만 (겹쳐서 이름/금액을 가리지 않게): 저당 > 인수 대기 > 재해/호재 > 독점 임박 > 부도 매물
    var dz = t.g && disOn(t.g);
    var badge = t.t !== "p" ? "" : mg ? '<i class="tbg mort">🔒</i>' : cl ? '<i class="tbg cl">⏳</i>' : dz ? '<i class="tbg' + (dz.kind === "good" ? " gd" : " bad") + '">' + dz.e + "</i>"
      : near ? '<i class="tbg' + (near.k === 0 ? " me" : " dv") + '">' + (near.k === 0 ? "🎯" : "⚠️") + "</i>" : !o && G.sale && G.sale[i] ? '<i class="tbg sale">🏷️</i>' : "";
    var body = t.t === "p"
      ? '<div class="th">' + (full ? "★" : "") + t.n + (mkt(t.g) >= 1.05 ? '<i class="mk up">▲</i>' : mkt(t.g) <= 0.95 ? '<i class="mk dn">▼</i>' : "") + '</div><div class="tbd">' + (owner ? '<span class="ol">' + (o.by === 0 ? "🐷 내 땅" : owner.e) + "</span>" : "") +
        '<span class="tp">' + (o && o.lv ? '<i class="lvc htl" aria-label="' + bldName(t.g) + '">' + hotelSVG(t.g) + "</i>" : "") + (o ? short(rent(i)) : G.sale && G.sale[i] ? short(G.sale[i].price) : short(price(i))) + "</span></div>" +
        badge
      : '<span class="te">' + t.e + '</span><span class="tn">' + (t.s || t.n) + "</span>" + (t.t === "rest" && G.pot ? '<i class="potb' + (G.pot >= 50000 ? " big" : "") + '">🐷' + short(G.pot) + "</i>" : "");
    var here = G.setup ? [] : G.pl.filter(function (x, k) { return k > 0 && !x.out && x.pos === i; });
    var toks = here.length ? '<div class="tks">' + here.map(function (x) { return '<span class="tok" style="--pc:' + x.c + '">' + x.e + "</span>"; }).join("") + "</div>" : "";
    var tip = t.n + (t.t === "p" ? ", " + GROUPS[t.g].name + (CUR_BOARD === "seoul" ? ", 아파트 평당 약 " + pyLabel(t.py) + "원" : "") + " → 땅값 " + won(price(i)) + ", 건설비 " + won(buildCost(i)) + (o ? ", " + owner.n + " " + LV_NAME[o.lv || 0] + ", 이용료 " + won(rent(i)) : "") : "");
    if (G.mvpT === i && !G.setup && !G.over && o && o.by === 0) cls += " mvp";
    var rdv = G.redev && !G.setup && !G.over && t.g === G.redev.g && t.t === "p";
    if (rdv) { cls += G.redev.on ? " redev rdon" : " redev"; toks += '<i class="rdv">' + (G.redev.on ? "🏙️" : "🏗️") + "</i>"; }
    return '<div class="' + cls + '" style="' + style + '" role="listitem" aria-label="' + esc(tip + (here.length ? ", 여기: " + here.map(function (x) { return x.n; }).join(", ") : "")) + '" data-tip="' + esc(tip) + '" data-town-tile="' + i + '"' +
      (cb ? ' data-town="b' + i + '"' : ct ? ' data-town="t' + i + '"' : "") + ">" + body + toks + "</div>";
  }
  // 📍 내 말: 서 있는 칸에서 보드 안쪽으로 큰 핀을 띄워요
  function meMarker() {
    if (G.setup || me().out) return "";
    var i = me().pos, p = rc(i), side = i <= 6 ? "down" : i <= 14 ? "left" : i <= 21 ? "up" : "right";
    if (i === 15) side = "up";
    return '<div class="memk ' + side + '" style="grid-row:' + p[0] + ";grid-column:" + p[1] + ";--pc:" + me().c + '" aria-hidden="true"><i>' + me().e + "</i></div>";
  }
  // 🐹 두더지 흥신소: 500~5,000원을 받고 악마의 성격을 알려줘요
  function moleSVG() {
    function R(x, y, w, h, c) { return '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" fill="' + c + '"/>'; }
    var g = R(9, 4, 14, 3, "#6b4a2e") + R(7, 7, 18, 16, "#7a5636") + R(6, 10, 1, 10, "#7a5636") + R(25, 10, 1, 10, "#7a5636") +
      R(11, 12, 10, 9, "#a07850") +
      R(10, 9, 3, 2, "#111") + R(19, 9, 3, 2, "#111") + R(11, 9, 1, 1, "#fff") + R(20, 9, 1, 1, "#fff") +
      R(14, 12, 4, 3, "#ff8fab") + R(15, 15, 2, 1, "#c45a78") +
      R(8, 6, 16, 1, "#222") + R(10, 3, 12, 3, "#222") + R(9, 2, 14, 1, "#333") +
      '<g class="mhand">' + R(4, 16, 4, 3, "#ffb3c6") + R(24, 16, 4, 3, "#ffb3c6") + "</g>" +
      '<g class="mscroll">' + R(22, 11, 9, 5, "#5a4a2a") + R(23, 12, 7, 3, "#fffdf5") + R(23, 12, 1, 3, "#d8c89a") + R(29, 12, 1, 3, "#d8c89a") + R(25, 13, 3, 1, "#c62828") + "</g>" +
      R(2, 23, 28, 3, "#3d2a18") + R(0, 25, 32, 3, "#2a1c10");
    return '<svg class="mole" viewBox="0 0 32 28" shape-rendering="crispEdges" aria-hidden="true">' + g + "</svg>";
  }
  // 🐹 두더지가 덤으로 흘리는 쓸데없는 정보 ({n} = 악마 이름)
  var TRIVIA = {
    jir: ["{n}이 최근에 산 물건은 창고형 마트 로고 모자야!", "{n}은 배달비 아낀다고 피자를 포장해서 먹어. 근데 콜라는 2리터 두 병 사.", "{n}의 장바구니엔 지금 물건 214개가 담겨 있어", "{n}은 '오늘만 이 가격' 문자를 받으면 심박수가 120을 넘어", "{n}의 현관에는 뜯지 않은 택배가 7개 쌓여 있어"],
    hal: ["{n}의 지갑엔 카드가 11장 있는데 현금은 0원이야", "{n}은 할부 개월 수를 외우는 게 특기야. 최고 기록 36개월!", "{n}이 제일 좋아하는 단어는 '무이자'야", "{n}은 카드 명세서가 오는 날 휴대폰을 비행기 모드로 해 둬", "{n}은 커피도 3개월 할부로 결제하려다 거절당한 적이 있어"],
    bae: ["{n}의 배달 앱 등급은 '전설'이야. 기사님들이 이름을 외워", "{n}은 최소주문금액 맞추려고 매번 감자튀김을 추가해", "{n}이 지난달 배달비로 쓴 돈이면 자전거를 한 대 샀을 거야", "{n}은 집에서 편의점까지 50m인데 그것도 배달시켜", "{n}의 냉장고엔 소스 봉지만 300개 있어"],
    flex: ["{n}은 영수증을 액자에 넣어 걸어 둬", "{n}의 차는 리스인데 키링은 진짜 금이야", "{n}은 커피를 마시러 가는 게 아니라 컵 인증샷을 찍으러 가", "{n}은 호텔 조식 사진만 2,000장 갖고 있어", "{n}은 엘리베이터에서도 선글라스를 안 벗어"],
    fomo: ["{n}은 자다가도 '떡상' 소리에 벌떡 일어나", "{n}의 휴대폰 알림은 하루 900개야. 전부 시세 알림", "{n}이 제일 무서워하는 건 귀신이 아니라 '나만 못 산 종목'이야", "{n}은 물타기를 너무 많이 해서 계좌가 수영장이 됐어", "{n}은 단톡방 '확실한 정보'를 17번 믿었어. 확실히 물렸지"],
    yolo: ["{n}의 좌우명은 '내일의 나는 남이다'야", "{n}은 복권 번호를 생일 대신 오늘 먹은 메뉴 가격으로 골라", "{n}은 인형뽑기 기계 사장님이랑 친구야", "{n}은 여행 가방을 늘 싸 두고 있어. 갈 돈은 없지만", "{n}은 '한 번 사는 인생'을 일주일에 다섯 번 말해"],
    sub: ["{n}이 가장 좋아하는 콘텐츠는 반지의 제왕 2편이야!", "{n}은 구독 서비스가 너무 많아서 비밀번호 관리 앱도 구독해", "{n}은 무료 체험 해지 알람을 맞춰 놓고 알람을 꺼", "{n}은 같은 드라마를 플랫폼 세 곳에서 동시에 보고 있어", "{n}의 헬스장 출석은 올해 2번이야. 1월 1일이랑 2일"],
    cheap: ["{n}은 1+1 샴푸를 사서 집에 샴푸가 40통 있어", "{n}은 사은품 받으려고 필요 없는 냄비를 3개 샀어", "{n}은 쿠폰 지갑이 두꺼워서 바지 주머니가 늘어났어", "{n}은 '대용량이 이득'이라며 마요네즈 5kg을 샀어. 유통기한은 지났지", "{n}은 떨이 코너 앞에서 매일 저녁 7시에 출근 도장을 찍어"],
    carpoor: ["{n}의 원룸 월세는 차 할부의 절반이야", "{n}은 주차장에서 셀카를 제일 많이 찍어", "{n}의 냉장고엔 생수 두 병이랑 차 키 케이스만 있어"],
    luxe: ["{n}의 쇼핑백은 내용물보다 비싸", "{n}은 매장 직원 이름을 전부 외워", "{n}은 라면도 명품 그릇에 먹어"],
    doen: ["{n}은 같은 식당 된장찌개를 7년째 먹고 있어", "{n}의 지갑은 군대에서 받은 거야", "{n}은 커피값 아껴서 땅 한 칸을 샀대"],
    kjir: ["{n}의 택배 상자로 성을 쌓을 수 있어", "{n}이 최근에 산 물건은 창고형 마트 로고 모자야!", "{n}은 장바구니를 '위시리스트'라고 불러"],
    ktang: ["{n}의 좌우명은 '내일의 나는 남이다'야", "{n}은 인형뽑기에 월급 10%를 써", "{n}의 통장 잔고 최고 기록은 하루 반나절 유지됐어"],
    kloan: ["{n}의 지갑엔 카드가 11장 있는데 현금은 0원이야", "{n}은 할부 개월 수를 외우는 게 특기야. 최고 기록 36개월!", "{n}은 대출 이자율을 노래로 불러"],
    kcred: ["{n}의 신용 점수는 생일보다 자주 확인돼", "{n}은 카드 결제일 전날 밤에 잠을 못 자", "{n}은 연체 문자를 받아 본 적이 없대"],
    byeorak: ["{n}은 자다가도 '떡상' 소리에 벌떡 일어나", "{n}의 휴대폰 알림은 하루 900개야. 전부 시세 알림", "{n}은 코인으로 번 돈을 코인으로 잃었어"],
    sellsuc: ["{n}의 강의 수강생 1호는 {n} 엄마야", "{n}은 '월 천'을 하루에 30번 말해", "{n}의 람보르기니는 렌트야"],
    spoon: ["{n}의 수저는 사실 스테인리스야", "{n}은 할아버지 땅 얘기를 하루 세 번 해", "{n}은 명품 로고를 크게 박은 티셔츠만 입어"],
    jeonse: ["{n}의 명함은 매주 바뀌어", "{n}은 등기부등본 얘기만 나오면 화제를 돌려", "{n}의 사무실 전화는 항상 통화 중이야"],
    banji: ["{n}은 중고 거래 앱 알림을 24시간 켜 둬", "{n}이 찾은 최고 보물은 500원짜리 의자야", "{n}은 반지하가 여름에 시원하다고 자랑해"],
    freeride: ["{n}은 단체 회식에서 늘 화장실에 가 있어", "{n}의 넷플릭스 계정은 남의 거야", "{n}은 더치페이 앱을 지웠대"],
    benz: ["{n}은 벤츠를 타고 무료 시식 코너를 순회해", "{n}은 휴게소 무료 커피를 두 잔씩 받아", "{n}의 트렁크엔 사은품 텀블러가 30개 있어"],
    danso: ["{n}은 단소로 모든 걸 해결하려고 해", "{n}의 최애 곡은 '아리랑'이야. 삑사리 없이", "{n}은 리코더를 보면 한숨을 쉬어"],
    airport: ["{n}의 여권엔 도장이 120개 있어", "{n}은 면세점 직원보다 매장 위치를 잘 알아", "{n}은 공항 라운지를 집이라고 불러"],
    mm: ["{n}은 가계부를 20년째 하루도 안 빼먹고 썼어", "{n}의 취미는 영수증 분류야. 색깔별로", "{n}은 복리 계산을 암산으로 해. 소수점 넷째 자리까지", "{n}은 생일 선물로 '비상금 통장'을 받고 싶어 해", "{n}은 커피를 집에서 내려 마시고 아낀 돈을 바로 적금에 넣어"]
  };
  var TRIVIA_ALL = ["{n}은 민트초코를 좋아해. 이건 진짜 쓸데없는 정보야", "{n}의 MBTI는 매주 바뀌어", "{n}은 엘리베이터 닫힘 버튼을 세 번씩 눌러", "{n}은 노래방 18번이 '돈 워리 비 해피'야", "{n}은 비 오는 날엔 꼭 파전을 시켜 먹어", "{n}은 고양이 영상을 보다가 새벽 4시에 자", "{n}의 휴대폰 배경 화면은 금괴 사진이야", "{n}은 양말을 짝짝이로 신는 게 행운이라고 믿어"];
  function triviaFor(P) {
    G.trivia = G.trivia || {};
    if (!G.trivia[P.n]) {
      var pool = (TRIVIA[P.id] || []).slice().sort(function () { return Math.random() - 0.5; }), n = 1 + Math.floor(Math.random() * 3);
      var picks = pool.slice(0, Math.min(n, 2));
      if (picks.length < n) picks.push(TRIVIA_ALL[Math.floor(Math.random() * TRIVIA_ALL.length)]);
      G.trivia[P.n] = picks.map(function (t) { return t.replace(/\{n\}/g, P.n); });
    }
    return G.trivia[P.n];
  }
  function triviaHTML(P) { return '<div class="trivia"><b>🐹 덤으로 알려 주는 쓸데없는 정보</b>' + triviaFor(P).map(function (t) { return '<div><i class="tb">•</i>' + esc(t) + "</div>"; }).join("") + "</div>"; }
  var MOLE_LINES = ["정보는 공짜가 아니지~", "이 동네 소문은 내가 다 알아", "쉿… 비밀이야", "현금 박치기면 바로 알려 줌"];
  function sleepReal(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  async function askMole(k) {
    var P = G.pl[k], M = me(); if (!P || P.out || knownType(P) || busy) return;
    busy = true; document.body.classList.remove("sheet-open");
    try {
      var fee = 500 + Math.floor(Math.random() * 46) * 100, no = 1000 + Math.floor(Math.random() * 9000), ok = M.cash >= fee;
      fsShow("mole", '<div class="mole-stage"><div class="mole-wrap">' + moleSVG() + '<div class="mole-say">“' + MOLE_LINES[Math.floor(Math.random() * MOLE_LINES.length)] + '”</div></div>' +
        '<div class="bill" id="mbill"><div class="bill-h">🧾 정보 이용 청구서 <small>No. ' + no + "</small></div>" +
        '<div class="bill-r"><span>발행</span><b>🐹 두더지 흥신소</b></div><div class="bill-r"><span>품목</span><b>🔍 ' + P.e + " " + esc(P.n) + "의 성격 정보</b></div>" +
        '<div class="bill-r"><span>수량</span><b>1건 (환불 불가)</b></div><div class="bill-t"><span>청구 금액</span><b>' + won(fee) + "</b></div>" +
        '<div class="bill-sign"><span>서명</span><svg viewBox="0 0 120 30" class="sig"><path d="M4 22 C 14 4, 22 4, 24 20 S 34 28, 40 12 S 52 2, 56 20 S 70 26, 76 10 C 80 4, 86 24, 92 16 S 106 10, 116 18"/></svg></div></div>' +
        '<div class="fs-btns mole-btns"><button class="primary" data-town="pk_pay"' + (ok ? "" : " disabled") + ">" + (ok ? "💳 지불하기" : "돈이 부족해요") + '</button><button class="ghost" data-town="pk_no">됐어요</button></div></div>');
      var stage = document.querySelector("#twfs .mole-stage"); if (stage) setTimeout(function () { stage.classList.add("up"); }, 30);
      var pk = await waitPick();
      if (pk !== "pay" || !ok) { var sw0 = document.querySelector(".mole-say"); if (sw0) sw0.textContent = "“흥, 다음에 와~”"; if (stage) stage.classList.add("bye"); await sleepReal(900); fsHide(); return; }
      M.cash -= fee; notify(-fee, "두더지 흥신소 - 정보료"); log("🐹", "두더지에게 " + won(fee) + "을 내고 " + nm(P) + "의 성격을 알아냈어요"); gs("mole", fee);
      G.known = G.known || {}; G.known[P.n] = 1; save();
      var btns = document.querySelector(".mole-btns"); if (btns) btns.style.visibility = "hidden";
      var bill = document.getElementById("mbill");
      if (bill) bill.classList.add("signed"); sfx("tick"); await sleepReal(reduced() ? 200 : 1150);
      if (bill) bill.classList.add("roll"); sfx("coin"); await sleepReal(reduced() ? 200 : 750);
      if (stage) stage.classList.add("got"); var sw = document.querySelector(".mole-say"); if (sw) sw.textContent = "“거래 성사! 잘 들어~”"; await sleepReal(reduced() ? 200 : 1000);
      if (stage) stage.classList.add("bye"); await sleepReal(reduced() ? 200 : 700);
      var dd = devilDef(P) || {};
      fsShow("mole", '<div class="mole-reveal" style="--pc:' + P.c + '"><div class="mr-h">🐹 두더지의 귓속말</div><div class="mr-av">' + P.e + "</div><b>" + esc(P.n) + "</b><div class=\"mr-tag\">" + (dd.tag || "") + "</div><p>" + (DEVIL_DESC[P.id] || "") + "</p>" + triviaHTML(P) +
        '<div class="fs-btns"><button class="primary" data-town="pk_ok">알겠어요</button></div></div>');
      sfx("hotel"); await waitPick(); fsHide();
    } finally { busy = false; save(); draw(); }
  }
  function molePick() {
    var cand = G.pl.map(function (p, k) { return { p: p, k: k }; }).filter(function (x) { return x.k > 0 && !x.p.out && !knownType(x.p); });
    if (!cand.length) { toast("이미 모든 악마의 성격을 알고 있어요"); return; }
    var sh = document.getElementById("sheet"); if (!sh) return; sh.onclick = null;
    sh.innerHTML = '<div class="grab"></div><div class="title" style="font-size:20px">🐹 누구에 대해 물어볼까요?</div><p class="sub" style="margin:0 0 10px">두더지는 정보 하나에 500~5,000원을 받아요. 값은 그때그때 달라요.</p>' +
      cand.map(function (x) { return '<button class="opt molepick" data-town="mole' + x.k + '"><span>' + x.p.e + "</span><b>" + esc(x.p.n) + "</b><small>❓ 성격 모름</small></button>"; }).join("") +
      '<button class="ghost" data-town="moreclose" style="width:100%;margin-top:8px">닫기</button>';
    document.body.classList.add("sheet-open");
  }
  // 🪪 악마 프로필: 칩을 누르면 성격/심리/빚을 보여줘요 (전략 세우기용)
  var DEVIL_DESC = {
    jir: "웬만하면 사요. 여윳돈은 조금 남겨요.", hal: "돈이 없어도 사고, 경매에서 세게 불러요. 급하면 땅을 싸게 내놔요.",
    bae: "좋아하는 동네(하늘색/분홍색 거리)만 노리고 침착해요.", flex: "싼 땅은 안 사고 호텔부터 지어요. 경매에서 허세를 부려요.",
    fomo: "호재가 뜬 동네는 무조건 사고, 천재지변이 나면 서둘러 던져요.", yolo: "반은 그냥 질러요. 맞교환도 기분 따라 받아 줘요.",
    sub: "매 턴 구독료 3,000원이 새요. 그래도 꽤 침착해요.", cheap: "싼 땅만 줍줍해요. 비싼 땅은 쳐다도 안 봐요.",
    carpoor: "🥇 상위, 호텔부터 짓고 경매에서 세게 불러요. 매 턴 외제차 할부 4,000원이 새요.", luxe: "🥇 상위, 비싼 땅만 사고 경매에서 아주 세게 불러요. 땅은 잘 안 팔아요.",
    doen: "🥇 상위, 지독하게 아끼다가 경매에서 한 방에 가져가요. 경매용 비상금이 제일 많아요.", kjir: "🥈 중위, 웬만하면 사요. 여윳돈은 조금 남겨요.",
    ktang: "🥈 중위, 반은 그냥 질러요. 한 방을 노리다 무너지기도 해요.", kloan: "🥈 중위, 돈이 없어도 사고, 경매에서 세게 불러요. 급하면 땅을 싸게 내놔요.",
    kcred: "🥈 중위, 침착하고, 저당 대출을 싸게 해 줘요.", byeorak: "🥉 하위, 호재 뜬 동네는 무조건 사고, 재해가 나면 던져요.",
    sellsuc: "🥉 하위, 매 턴 강의 수익 3,000원을 벌어요. 땅은 잘 팔아요.", spoon: "🥉 하위, 싼 땅은 안 사고 호텔부터 지어요. 경매에서 허세를 부려요.",
    jeonse: "🥉 하위, 땅을 쉽게 내놓고, 저당 이자를 비싸게 받아요.", banji: "🥉 하위, 싼 땅만 줍줍해요.", freeride: "🥉 하위, 돈을 아끼고 경매엔 짜게 불러요.",
    benz: "🥉 하위, 돈은 많은데 싼 땅만 사고 경매엔 짜요.", danso: "🥉 하위, 꽤 적극적으로 사고 경매도 세게 불러요.", airport: "🥉 하위, 매 턴 면세점에서 4,000원이 새요.",
    mm: "돈관리계의 GOAT. 매 턴 복리 이자를 받고, 빚을 지지 않고, 독점이 보이면 과감해요. 땅은 웬만해선 안 팔아요."
  };
  function profileHTML(k) {
    var P = G.pl[k], dd = devilDef(P) || {}, props = Object.keys(G.own).filter(function (i) { return G.own[i].by === k; }).map(Number);
    var debts = []; if (P.loan) debts.push("🦈 상어 대출 " + wonS(P.loan.p) + "원, " + P.loan.left + "턴 남음");
    Object.keys(G.mort || {}).forEach(function (i) { var m = G.mort[i]; if (m.b === k) debts.push("🔒 " + TILES[i].n + " 저당, " + G.pl[m.l].n + "에게 " + wonS(m.rep) + "원"); });
    var ds = desperation(P), irr = P.irr || 0;
    return '<div class="grab"></div><div class="prof' + (P.mm ? " goat" : "") + '" style="--pc:' + P.c + '"><div class="prof-av">' + P.e + "</div><div><b>" + esc(P.n) + "</b><small>" + shownTag(P) + (devilLevel() > 1 ? ", Lv." + devilLevel() : "") + "</small></div></div>" +
      (knownType(P) ? '<p class="prof-d">' + (DEVIL_DESC[P.id] || "") + "</p>" : '<p class="prof-d">어떤 유형인지 아직 몰라요. 하는 짓을 보고 짐작하거나, 🐹 두더지에게 물어보세요.</p>' + (!P.out ? '<button class="primary molebtn" data-town="mole' + k + '">🐹 두더지한테 물어보기</button>' : "")) +
      '<div class="mortinfo"><div><span>현금</span><b>' + (P.out ? "파산" : won(P.cash)) + "</b></div><div><span>땅</span><b>" + props.length + "곳" + (props.some(function (i) { return G.own[i].lv; }) ? ", 🏨" + props.filter(function (i) { return G.own[i].lv; }).length : "") + "</b></div>" +
      "<div><span>짜증</span><b>" + (irr >= 70 ? "😡 " : irr >= 35 ? "😤 " : "🙂 ") + irr + "%</b></div><div><span>절박함</span><b>" + (ds > 0.5 ? "🔥 " : "") + Math.round(ds * 100) + "%</b></div></div>" +
      (debts.length ? '<div class="prof-l">' + debts.map(function (x) { return "<div>" + esc(x) + "</div>"; }).join("") + "</div>" : "") +
      (knownType(P) ? triviaHTML(P) : "") +
      (knownType(P) ? '<div class="prof-q">💬 “' + esc((dd.talk || ["…"])[Math.floor(Math.random() * (dd.talk || ["…"]).length)]) + "”</div>" : "") +
      '<button class="ghost" data-town="moreclose" style="width:100%;margin-top:10px">닫기</button>';
  }
  // 😇 역전 장치: 크게 밀리면 한 판에 한 번 엔젤 투자자가 지분 투자를 제안해요 (빚이 아니라 지분: 앞으로 받는 이용료의 30%를 8라운드 동안 나눠요)
  async function angelOffer() {
    var M = me(); if (G.angelUsed || M.out || G.over) return;
    var n = (G.played || 0) - ((G.base || {}).played || 0); if (n < 6) return;
    var top = Math.max.apply(null, devilsAlive().map(function (x) { return netWorth(x); }).concat([1]));
    if (netWorth(M) > top * 0.45) return;
    G.angelUsed = 1;
    var amt = Math.max(60000, Math.round(top * 0.25 / 10000) * 10000), w0 = AUTO; AUTO = false;
    fsShow("angel", '<div class="fs-top angel-top"><b>😇 엔젤 투자자</b><span>역전의 기회</span></div><div class="fs-body">' +
      '<div class="angel-e">😇</div><h2>"가능성이 보여요. 투자할게요."</h2>' +
      '<div class="loan-card"><div><span>투자금</span><b class="up">' + won(amt) + '</b></div><div><span>이자</span><b>없음 (빚 아님)</b></div>' +
      '<div><span>대신</span><b>받는 이용료의 30%</b></div><div><span>기간</span><b>8라운드</b></div></div>' +
      '<p class="fs-p">💡 빚(대출)은 이자를 내고 원금을 갚아야 하지만, 지분 투자는 갚을 필요가 없는 대신 수익을 나눠요.</p>' +
      '<div class="fs-btns"><button class="primary" data-town="pk_yes">투자 받을게요</button><button class="ghost" data-town="pk_no">혼자 해 볼게요</button></div></div>');
    var pk = await waitPick(); fsHide(); AUTO = w0;
    if (pk === "yes") { M.cash += amt; G.angel = { left: 8, share: 0.3, paid: 0 }; notify(amt, "엔젤 투자자 - 지분 투자"); log("😇", "엔젤 투자자에게 " + won(amt) + "을 받았어요. 8라운드 동안 받는 이용료의 30%를 나눠요"); burst(["😇", "💰", "✨"]); }
    else log("💪", "엔젤 투자를 거절하고 혼자 버텨 보기로 했어요");
    draw();
  }
  // 🎒 아이템 보관함 (최대 3개): 🛡️ 면제권은 자동, 🚀 순간이동권/💵 월급 가불권은 원할 때 눌러서 써요
  var ITEM = { shield: { e: "🛡️", n: "이용료 면제권" }, tele: { e: "🚀", n: "순간이동권" }, pay: { e: "💵", n: "월급 가불권" } };
  function itemsHTML() {
    var it = G.items || []; if (!it.length || G.setup || G.over) return "";
    return '<div class="items"><b>🎒 보관함</b>' + it.map(function (x, n) { return '<button class="itm" data-town="itm' + n + '"' + (busy || x === "shield" ? " disabled" : "") + ">" + ITEM[x].e + "<small>" + ITEM[x].n + (x === "shield" ? ", 자동" : "") + "</small></button>"; }).join("") + "</div>";
  }
  async function useItem(n) {
    var it = (G.items || [])[n], M = me(); if (!it || busy || G.over || M.out) return;
    if (it === "pay") { G.items.splice(n, 1); M.cash += payday(M); notify(payday(M), "월급 가불권"); log("💵", "월급 가불권으로 월급 " + won(payday(M)) + "을 미리 받았어요"); save(); draw(); return; }
    if (it === "tele") {
      var sh = document.getElementById("sheet"); if (!sh) return; sh.onclick = null;
      sh.innerHTML = '<div class="grab"></div><div class="title" style="font-size:20px">🚀 어디로 순간이동할까요?</div><p class="sub" style="margin:0 0 8px">도착한 칸의 효과가 그대로 적용돼요. 월급날을 지나치면 월급도 받아요.</p><div class="telel">' +
        TILES.map(function (t, i) { if (i === M.pos) return ""; var o = G.own[i]; return '<button class="swc" data-town="tele' + i + '"' + (t.g ? ' style="--gc:' + GROUPS[t.g].c + '"' : "") + "><i></i>" + (t.e || "") + t.n + (o ? "<small>" + G.pl[o.by].e + "</small>" : t.t === "p" ? "<small>" + short(price(i)) + "</small>" : "") + "</button>"; }).join("") +
        '</div><button class="ghost" data-town="moreclose" style="width:100%;margin-top:10px">취소</button>';
      document.body.classList.add("sheet-open");
    }
  }
  async function teleport(i) {
    var M = me(), n = (G.items || []).indexOf("tele"); if (n < 0 || busy) return;
    document.body.classList.remove("sheet-open");
    G.items.splice(n, 1); busy = true; G.debtMode = true;
    try { log("🚀", "순간이동권으로 " + TILES[i].n + "에 도착!"); await jumpTo(M, i); await settleMe(); }
    finally { G.debtMode = false; if (M.cash < 0 && !G.over) { liquidate(M); if (M.cash < 0) bankrupt(M, null); } busy = false; save(); draw(); }
  }
  // 🎲 출발 순서: 판을 시작할 때 모두 주사위 1개를 굴려 높은 순서대로 출발해요 (동점자끼리만 다시 굴려요)
  function cycleSeq() {
    var ord = G.order || G.pl.map(function (p, k) { return k; }), m = ord.indexOf(0);
    if (m < 0) return ord.filter(function (k) { return k > 0; });
    return ord.slice(m + 1).concat(ord.slice(0, m)).filter(function (k) { return k > 0; });
  }
  var DIEF = ["⚀", "⚁", "⚂", "⚃", "⚄", "⚅"];
  function orderRowsHTML(st) {
    return G.pl.map(function (P, k) {
      var r = st[k] || {};
      return '<div class="ord-r' + (r.tie ? " tie" : "") + (r.rank ? " done" : "") + (k === 0 ? " me" : "") + '" style="--pc:' + P.c + '"><span class="ord-av">' + P.e + "</span><b>" + esc(k ? P.n : "나") + '</b><i class="ord-d" id="od' + k + '">' + (r.v ? DIEF[r.v - 1] : "🎲") + "</i>" +
        '<em>' + (r.rank ? r.rank + "번째 출발" : r.tie ? "동점! 다시" : r.v ? r.v : "") + "</em></div>";
    }).join("");
  }
  async function orderCeremony() {
    if (busy) return;
    busy = true; G.needOrder = false; var w0 = AUTO; AUTO = false;
    try {
      var st = {}, final = [];
      function show(msg, myTurn) {
        fsShow("order", '<div class="fs-top order-top"><b>🎲 출발 순서 정하기</b><span>높은 숫자부터 출발</span></div><div class="fs-body"><p class="fs-p">' + msg + '</p><div class="ord">' + orderRowsHTML(st) + "</div>" +
          '<div class="fs-btns">' + (myTurn ? '<button class="primary" data-town="pk_oroll">🎲 내 주사위 굴리기</button>' : "") + "</div></div>");
      }
      async function spin(k, v) {
        var el = document.getElementById("od" + k);
        for (var n = 0; n < (reduced() ? 1 : 8); n++) { if (el) el.textContent = DIEF[Math.floor(Math.random() * 6)]; await sleepReal(70); }
        st[k].v = v; if (el) { el.textContent = DIEF[v - 1]; el.classList.add("pop"); }
        sfx("tick");
      }
      async function rollGroup(group, round) {
        group.forEach(function (k) { st[k] = { tie: round > 0 }; });
        var hasMe = group.indexOf(0) >= 0;
        show(round ? "동점이에요! " + group.map(function (k) { return k ? G.pl[k].n : "나"; }).join(", ") + "만 다시 굴려요" : "모두 주사위 1개를 굴려요. 가장 높은 숫자부터 출발해요!", hasMe);
        if (hasMe) { await waitPick(); show(round ? "다시 굴리는 중…" : "굴리는 중…", false); }
        var vals = {};
        for (var n = 0; n < group.length; n++) { var k = group[n]; vals[k] = 1 + Math.floor(Math.random() * 6); await spin(k, vals[k]); await sleepReal(reduced() ? 60 : 220); }
        await sleepReal(reduced() ? 200 : 700);
        var uniq = []; group.forEach(function (k) { if (uniq.indexOf(vals[k]) < 0) uniq.push(vals[k]); });
        uniq.sort(function (a, b) { return b - a; });
        for (var u = 0; u < uniq.length; u++) {
          var same = group.filter(function (k) { return vals[k] === uniq[u]; });
          if (same.length === 1) { final.push(same[0]); st[same[0]] = { v: vals[same[0]], rank: final.length }; }
          else { log("🎲", same.map(function (k) { return k ? G.pl[k].n : "나"; }).join(", ") + " 모두 " + uniq[u] + ", 동점이라 다시 굴려요"); await rollGroup(same, round + 1); }
        }
      }
      var alive = G.pl.map(function (p, k) { return k; }).filter(function (k) { return !G.pl[k].out; });
      await rollGroup(alive, 0);
      G.order = final; if (final[0] === 0) unlock("leadoff");
      log("🎲", "출발 순서, " + final.map(function (k, n) { return (n + 1) + ". " + G.pl[k].e + (k ? G.pl[k].n : "나"); }).join("  "));
      fsShow("order", '<div class="fs-top order-top"><b>🎲 출발 순서 확정!</b><span>' + (final[0] === 0 ? "내가 1번!" : G.pl[final[0]].n + " 먼저") + '</span></div><div class="fs-body"><div class="ord">' + orderRowsHTML(st) + "</div>" +
        '<div class="fs-btns"><button class="primary" data-town="pk_ok">출발!</button></div></div>');
      sfx("hotel"); await waitPick(); fsHide();
      if (!G.rule) await rulePick();
      var before = final.slice(0, final.indexOf(0));
      G.openSeq = before.length ? before : null;
    } finally { busy = false; AUTO = w0; save(); draw(); }
    if (G.openSeq) { toast("🎲 " + G.openSeq.map(function (k) { return G.pl[k].n; }).join(", ") + " 먼저 출발해요"); await sleepReal(400); await turn(); }
  }
  // 🎯 다음 굴림 위험도: 주사위 두 개 합(2~12) 확률로 악마 땅에 걸릴 확률과 최대 이용료를 미리 보여줘요
  function riskHTML() {
    var M = me(); if (G.setup || G.over || M.out || M.jail || G.needOrder) return "";
    var pr = 0, worst = 0, ev = 0, hits = [];
    for (var a = 1; a <= 6; a++) for (var b = 1; b <= 6; b++) {
      var i = (M.pos + a + b) % N, o = G.own[i];
      if (!o || o.by === 0 || mortOf(i) || !G.pl[o.by] || G.pl[o.by].out) continue;
      var r = rent(i); pr += 1 / 36; ev += r / 36; if (r > worst) worst = r; if (hits.indexOf(i) < 0) hits.push(i);
    }
    if (!hits.length) return '<div class="risk safe">🍀 다음 굴림: 사정권에 악마 땅 없음, 안심!</div>';
    var pct = Math.round(pr * 100), lvl = pct >= 40 ? "hi" : pct >= 20 ? "mid" : "lo";
    return '<div class="risk ' + lvl + '"><span>' + (lvl === "hi" ? "🔥" : lvl === "mid" ? "⚠️" : "🎲") + " 다음 굴림 위험도 <b>" + pct + "%</b></span><small>악마 땅 " + hits.length + "곳 사정권, 최대 " + wonS(worst) + "원, 기대 손실 " + wonS(Math.round(ev / 100) * 100) + "원</small></div>";
  }
  // 🔥 실제 무지출 연속 기록이 게임 버프가 돼요: 2일부터 하루당 +5% (최대 +25%), 내가 받는 이용료에
  var ZB_CACHE = { t: 0, v: 0 };
  function zeroBuff() {
    if (BOOT.demo) return 0;
    if (Date.now() - ZB_CACHE.t < 30000) return ZB_CACHE.v;
    var c = 0; try { c = challenge(ENTRIES, TODAY, SET.exclude).current || 0; } catch (e) {}
    ZB_CACHE = { t: Date.now(), v: c >= 2 ? Math.min(25, c * 5) : 0, d: c };
    return ZB_CACHE.v;
  }
  function zeroBuffHTML() {
    var v = zeroBuff(); if (G.setup || G.over) return "";
    return v ? '<div class="zbuff">🔥 진짜 무지출 ' + ZB_CACHE.d + "일 연속, 내가 받는 이용료 <b>+" + v + "%</b></div>" : "";
  }
  // 📋 판별 미션 3개: 이루면 현금 보너스
  var MISSIONS = [
    { id: "land4", e: "📜", t: "땅 4곳 갖기", ok: function () { return Object.keys(G.own).filter(function (i) { return G.own[i].by === 0; }).length >= 4; } },
    { id: "mono1", e: "🎨", t: "한 동네 독점하기", ok: function () { return Object.keys(GROUPS).some(function (g) { return groupFull(g, 0); }); } },
    { id: "hotel2", e: "🏨", t: "호텔 2채 짓기", ok: function () { return Object.keys(G.own).filter(function (i) { return G.own[i].by === 0 && G.own[i].lv; }).length >= 2; } },
    { id: "rent10", e: "💰", t: "이용료 10만 원 받기", ok: function () { return ((G.gs || {}).rin || 0) >= 100000; } },
    { id: "haggle", e: "🤏", t: "흥정으로 1만 원 이득", ok: function () { return ((G.gs || {}).haggle || 0) >= 10000; } },
    { id: "cash30", e: "💵", t: "현금 30만 원 모으기", ok: function () { return me().cash >= 300000; } },
    { id: "boom", e: "📈", t: "호재 동네 땅 갖기", ok: function () { return Object.keys(G.own).some(function (i) { var d = disOn(TILES[i].g); return G.own[i].by === 0 && d && d.kind === "good"; }); } },
    { id: "mktup", e: "📊", t: "시세 ▲ 동네 땅 갖기", ok: function () { return Object.keys(G.own).some(function (i) { return G.own[i].by === 0 && mkt(TILES[i].g) >= 1.05; }); } },
    { id: "kill1", e: "💀", t: "악마 1명 파산시키기", ok: function () { return G.pl.some(function (p, k) { return k > 0 && p.out; }); } },
    { id: "swap1", e: "🔄", t: "맞교환 1번 성사", ok: function () { return ((G.gs || {}).swaps || 0) >= 1; } },
    { id: "nodebt", e: "🧘", t: "빚 없이 20번 굴리기", ok: function () { return !G.loan && !Object.keys(G.mort || {}).some(function (i) { return G.mort[i].b === 0; }) && (G.played || 0) - ((G.base || {}).played || 0) >= 20; } }
  ];
  var MISSION_DICE = 20, MISSION_CASH = 20000;
  function missionTick() {
    if (!G.mis || G.over || G.setup) return;
    G.mis.forEach(function (m) {
      if (m.done) return; var d = MISSIONS.filter(function (x) { return x.id === m.id; })[0];
      if (d && d.ok()) { m.done = 1; me().cash += MISSION_CASH; notify(MISSION_CASH, "미션 완료, " + d.t); log("📋", "미션 완료! " + d.e + " " + d.t + ", +" + won(MISSION_CASH)); toast("📋 미션 완료! " + d.e + " " + d.t + ", +" + wonS(MISSION_CASH) + "원"); burst([d.e, "📋", "💰"]); sfx("coin");
        if (G.mis.every(function (x) { return x.done; })) { me().cash += MISSION_CASH; notify(MISSION_CASH, "미션 올클리어"); log("🏅", "미션 3개 모두 완료! 보너스 +" + won(MISSION_CASH)); setTimeout(function () { toast("🏅 미션 올클리어! +" + wonS(MISSION_CASH) + "원 추가"); }, 1500); } }
    });
  }
  function missionHTML() {
    if (!G.mis || G.setup || G.over) return "";
    return '<div class="mis"><b>📋 이번 판 미션 <small>하나당 💰 ' + wonS(MISSION_CASH) + "원</small></b>" + G.mis.map(function (m) {
      var d = MISSIONS.filter(function (x) { return x.id === m.id; })[0]; if (!d) return "";
      return '<span class="' + (m.done ? "ok" : "") + '">' + (m.done ? "✅" : d.e) + " " + d.t + "</span>";
    }).join("") + "</div>";
  }
  // 🏗️ 청약 추첨: 판 시작 때 딱 한 번 빈 땅 하나를 70% 가격에 분양해요. 청약금 5천 원, 당첨은 추첨!
  var SUB_FEE = 5000;
  async function subscriptionDraw() {
    // 📌 규칙: 청약은 3라운드마다 한 번 (판 시작 때부터), 주인 없는 땅, 돈만 있으면 누구나 청약
    var ru = roundsUsed(), gap = G.vary === "sub2" ? 2 : 3;
    if (G.over || (G.subAt != null && ru - G.subAt < gap)) return;
    G.subAt = ru; G.subDone = 1;
    var lastW = -1;   // 🎫 누구나 청약 가능 (지난 당첨자도 다시 넣을 수 있어요)
    var free = TILES.map(function (t, i) { return i; }).filter(function (i) { return TILES[i].t === "p" && !G.own[i] && !(G.sale && G.sale[i]) && !claimOf(i); });
    if (!free.length) return;
    var i = free.sort(function (a, b) { return TILES[b].p - TILES[a].p; })[Math.floor(Math.random() * Math.min(4, free.length))], t = TILES[i];
    var pr = Math.round(price(i) * 0.7 / 1000) * 1000, M = me(), w0 = AUTO; AUTO = false;
    // 악마들의 청약: 돈이 되고 동네에 관심이 있으면 넣어요
    var apps = devilsAlive().filter(function (P) { var mine = groupTiles(t.g).some(function (x) { return G.own[x] && G.own[x].by === pi(P); }); return pi(P) !== lastW && P.cash >= pr + SUB_FEE + Math.round(30000 * (1 - skill())); });   // 🧠 70% 분양은 무조건 이득: 돈만 되면 모든 악마가 청약해요
    var meBan = lastW === 0, canMe = !M.out && !meBan && M.cash >= pr + SUB_FEE;
    fsShow("sub", '<div class="fs-top sub-top"><b>🏗️ 신축 청약 공고</b><span>추첨으로 1명 당첨</span></div><div class="fs-body">' +
      '<div class="trade-deed">' + deedHTML(i) + "</div>" +
      '<div class="loan-card"><div><span>분양가 (시세의 70%)</span><b class="up">' + won(pr) + '</b></div><div><span>청약금 (환불 안 됨)</span><b>' + won(SUB_FEE) + "</b></div>" +
      '<div><span>지금 청약한 악마</span><b>' + (apps.length ? apps.map(function (P) { return P.e; }).join(" ") : "아직 없음") + '</b></div><div><span>당첨 확률</span><b>' + Math.round(100 / (apps.length + 1)) + "%</b></div></div>" +
      '<p class="fs-p">당첨되면 분양가를 내고 바로 내 땅이 돼요. 떨어지면 청약금만 날려요. 청약은 ' + gap + '라운드마다 열리고, 돈만 있으면 누구나 넣을 수 있어요.</p>' +
      '<div class="fs-btns"><button class="primary" data-town="pk_yes"' + (canMe ? "" : " disabled") + ">" + (canMe ? "🎫 청약 넣기" : meBan ? "🚫 지난번 당첨, 이번엔 쉬어요" : "돈이 부족해요") + '</button><button class="ghost" data-town="pk_no">이번엔 패스</button></div></div>');
    var pk = await waitPick();
    var pool = apps.slice(); if (pk === "yes" && canMe) { pool.push(M); M.cash -= SUB_FEE; notify(-SUB_FEE, "청약금, " + t.n); }
    apps.forEach(function (P) { P.cash -= SUB_FEE; });
    G.pot = (G.pot || 0) + SUB_FEE * pool.length;
    if (!pool.length) { fsHide(); AUTO = w0; log("🏗️", t.n + " 청약에 아무도 넣지 않았어요"); draw(); return; }
    // 🎰 추첨 연출
    var body = document.querySelector("#twfs .fs-body");
    if (body) body.innerHTML = '<h2 style="text-align:center">🎰 추첨 중…</h2><div class="sub-draw" id="subd">' + pool.map(function (P) { return '<span data-k="' + pi(P) + '">' + P.e + "<small>" + esc(P === M ? "나" : P.n) + "</small></span>"; }).join("") + "</div>";
    // 🎯 청약 가점: 땅이 적을수록 당첨 확률이 올라가요
    var wts = pool.map(function (P) { var n = Object.keys(G.own).filter(function (x) { return G.own[x].by === pi(P); }).length; return 1 + 0.5 / (1 + n); });
    var rr = Math.random() * wts.reduce(function (a, b) { return a + b; }, 0), wi = 0; while (wi < pool.length - 1 && (rr -= wts[wi]) > 0) wi++;
    var win = pool[wi], spans = document.querySelectorAll("#subd span");
    for (var r = 0; r < (reduced() ? 1 : 14); r++) { spans.forEach(function (x) { x.classList.remove("on"); }); if (spans.length) spans[r % spans.length].classList.add("on"); sfx("tick"); await sleepReal(90 + r * 12); }
    spans.forEach(function (x) { x.classList.toggle("on", +x.dataset.k === pi(win)); });
    win.cash -= pr; G.own[i] = { by: pi(win), lv: 0, pay: pr }; G.subLast = pi(win);
    log("🏗️", t.n + " 청약 당첨! " + nm(win) + ", 분양가 " + won(pr) + " (경쟁 " + pool.length + ":1, 청약금 " + won(SUB_FEE * pool.length) + "은 티끌 저금통으로)");
    if (win === M) { notify(-pr, t.n + " - 청약 당첨 분양"); sfx("win"); burst(["🏗️", "🎉", "📜"]); unlock("first"); if (groupFull(t.g, 0)) unlock("mono"); }
    else sayText(win, ["청약 당첨! 운도 실력이야", "로또보다 낫네 ㅋㅋ", "분양가 개이득~"][Math.floor(Math.random() * 3)]);
    if (body) body.insertAdjacentHTML("beforeend", '<h2 style="text-align:center;margin-top:12px">' + (win === M ? "🎉 내가 당첨됐어요!" : win.e + " " + esc(win.n) + " 당첨") + '</h2><div class="fs-btns"><button class="primary" data-town="pk_ok">확인</button></div>');
    await waitPick(); fsHide(); AUTO = w0; save(); draw();
    if (win === M) setTimeout(function () { deedPop(i); }, 300);
  }
  // 🆕 새 기능 안내: 큰 업데이트마다 한 번만 보여줘요
  var WHATS_NEW = "2026-12-05";
  function whatsNew() {
    if (LS.get("pp-town-new") === WHATS_NEW || BOOT.demo || document.body.classList.contains("sheet-open")) return;
    LS.set("pp-town-new", WHATS_NEW);
    var sh = document.getElementById("sheet"); if (!sh) return; sh.onclick = null;
    sh.innerHTML = '<div class="grab"></div><div class="title" style="font-size:20px">🆕 티끌 타운 새 기능</div><p class="sub" style="margin:0 0 8px">새로 넣은 것들이에요</p><ul class="wnew">' +
      ["🎲 <b>출발 순서</b>, 판 시작 때 주사위로 정하고 동점은 다시 굴려요", "🎯 <b>독점 임박 표시</b>, 내 기회는 초록, 악마 위협은 빨강", "🎲 <b>다음 굴림 위험도</b>, 악마 땅에 걸릴 확률을 미리", "📊 <b>공시지가</b>, 8번마다 동네 시세가 오르내려요",
       "🏗️ <b>청약 추첨</b>, 빈 땅을 시세 70%에 분양", "📋 <b>판별 미션 3개</b>, 이룰 때마다 2만 원", "🎒 <b>아이템</b>, 면제권/순간이동권/월급 가불권", "😇 <b>엔젤 투자</b>, 크게 밀리면 역전 기회",
       "🔥 <b>무지출 버프</b>, 진짜 무지출이 게임 수입을 올려요", "💹 <b>수익률</b>, 땅마다 임대 수익률, 🧾 라운드 요약"].map(function (x) { return "<li>" + x + "</li>"; }).join("") +
      '</ul><button class="primary" data-town="moreclose" style="width:100%;margin-top:10px">좋아요, 해 볼게요</button>';
    document.body.classList.add("sheet-open");
  }
  // ⚔️ 최종 결전: 악마가 한 명만 남으면 보스전! 마지막 악마는 한 번 "마지막 발악"(현금 +15%)을 해요

  // 🎲 시드 난수 (오늘의 도전/주간 리그가 모두 같은 판을 받게)
  function hashStr(x) { var h = 2166136261; for (var i = 0; i < x.length; i++) { h ^= x.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  function seeded(seed) { var a = seed >>> 0; return function () { a = (a + 0x6D2B79F5) >>> 0; var t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  // ⏰ 판 길이: 빠른 판 30라운드, 보통 50라운드, 끝나면 순자산 1등이 승리
  function roundLimit() { return G.mode === "quick" ? 30 : 50; }
  function roundsUsed() { return (G.played || 0) - ((G.base || {}).played || 0); }
  function roundsLeft() { return roundLimit() - roundsUsed(); }
  function timeCheck() {
    if (G.over || G.setup || me().out || G.needOrder) return;
    var left = roundsLeft();
    if (left <= 5 && left > 0 && !G.last5) { G.last5 = 1; log("⏰", "마지막 " + left + "라운드! 끝나면 순자산 1등이 이겨요"); setTimeout(function () { arcade("LAST " + left + " ROUNDS!", "⏰ 끝나면 순자산 1등이 승리", "#ffb300"); sfx("dbl"); }, 700); }
    if (left > 0) return;
    var rk = G.pl.filter(function (p) { return !p.out; }).map(function (p) { return { k: pi(p), w: netWorth(p) }; }).sort(function (a, b) { return b.w - a.w; });
    var myR = rk.map(function (x) { return x.k; }).indexOf(0) + 1, top = rk[0];
    G.timeUp = { rank: myR, n: rk.length, w: netWorth(me()), top: top.k, tw: top.w, rk: rk };
    if (myR === 1) {
      G.over = "win"; G.wins = (G.wins || 0) + 1; unlock("win"); unlock("timewin"); if (G.nd >= 3) unlock("win4");
      setTimeout(function () { sfx("win"); }, 300);
      log("🏆", "⏰ 시간 종료! 순자산 " + won(top.w) + "으로 1등, 내가 이겼어요");
    } else {
      G.over = "lose"; G.losses = (G.losses || 0) + 1; sfx("lose");
      log("⏰", "시간 종료! " + nm(G.pl[top.k]) + "이 순자산 " + won(top.w) + "으로 1등, 나는 " + myR + "등");
    }
    setTimeout(function () { arcade("TIME UP!", myR === 1 ? "🏆 순자산 1등!" : "⏰ 순자산 " + myR + "등", myR === 1 ? "#ffd54a" : "#ff6b6b"); }, 200);
    setTimeout(showResult, 1800);
  }
  function timeOverHTML() {
    var T = G.timeUp; if (!T) return "";
    return (G.over === "win" ? "⏰<b>시간 종료, 순자산 1등!</b>" : "⏰<b>시간 종료, " + T.rank + "등</b>") + "<small>" + T.rk.map(function (x, n) { return (n + 1) + ". " + G.pl[x.k].e + " " + wonS(x.w) + "원"; }).join(", ") + "</small>";
  }
  // 🔥 역전 찬스: 6라운드 뒤 내 순자산이 1등 악마의 절반도 안 되면 (판마다 한 번) 3라운드 동안 내 땅 이용료 2배
  function comebackCheck() {
    if (G.cbUsed || G.over || me().out || roundsUsed() < 6) return;
    var al = devilsAlive(); if (!al.length) return;
    var top = al.map(function (p) { return netWorth(p); }).sort(function (a, b) { return b - a; })[0];
    if (netWorth(me()) >= top * 0.5) return;
    G.cbUsed = 1; G.cb = { left: 3 };
    log("🔥", "역전 찬스! 1등 악마의 절반도 안 돼요. 3라운드 동안 내 땅 이용료 2배");
    setTimeout(function () { arcade("COMEBACK!", "🔥 역전 찬스, 3라운드 동안 내 땅 이용료 2배", "#ff7043"); sfx("dbl"); buzz([40, 30, 40]); }, 900);
  }
  // ⚔️ 악마끼리 싸움: 악마가 둘 이상 살아 있으면 가끔 서로 소송/배신/기싸움을 벌여요
  var FEUD_LINE = { suit: ["내 땅 밟은 거 다 봤다!", "변호사 불러!", "이건 소송감이야"], betray: ["미안, 돈이 급해서~", "의리? 그게 얼마인데", "이 땅 내가 접수한다"], feud: ["너 때문에 망했어!", "한판 붙자!", "누가 더 쓰나 보자"] };
  function devilFeud() {
    var al = devilsAlive(); if (al.length < 2 || G.over || Math.random() > 0.12) return;
    al = al.slice().sort(function () { return Math.random() - 0.5; });
    var A = al[0], B = al[1], kind = ["suit", "betray", "feud"][Math.floor(Math.random() * 3)];
    var line = FEUD_LINE[kind][Math.floor(Math.random() * 3)];
    if (kind === "suit") {
      var amt = Math.min(50000, Math.round(B.cash * 0.1 / 1000) * 1000); if (amt < 5000 || B.cash <= amt) return;
      pay(B, A, amt, "⚖️ 악마 소송! " + nm(A) + "이 " + nm(B) + "을 고소해서 " + won(amt) + " 뜯어냈어요", "feud");
    } else if (kind === "betray") {
      var bk = pi(B), lands = Object.keys(G.own).filter(function (i) { return G.own[i].by === bk && !G.own[i].lv && !mortOf(i); }).sort(function (a, b) { return TILES[a].p - TILES[b].p; });
      if (!lands.length) return; var i = lands[0], pr = Math.round(TILES[i].p * 0.5 / 1000) * 1000; if (A.cash < pr) return;
      A.cash -= pr; B.cash += pr; G.own[i].by = pi(A); deedFly(i, bk, pi(A));
      log("🗡️", "악마 배신! " + nm(A) + "이 " + nm(B) + "의 " + TILES[i].n + "을 반값 " + won(pr) + "에 가로챘어요");
    } else {
      var f = 10000; if (A.cash < f * 2 || B.cash < f * 2) return;
      A.cash -= f; B.cash -= f; G.pot = (G.pot || 0) + f * 2;
      log("💢", "악마 기싸움! " + nm(A) + " vs " + nm(B) + ", 둘 다 " + won(f) + "씩 날려서 🐷 저금통으로");
    }
    try { sayText(A, line); } catch (e) {}
    G.gs = G.gs || {}; G.gs.feuds = (G.gs.feuds || 0) + 1;
  }

  // 🏃 막판 러시: 마지막 3라운드는 모든 이용료 1.5배
  function rushOn() { return !G.setup && !G.over && roundsLeft() <= 3 && roundsLeft() > 0; }
  // ✨ 라운드 MVP 땅, ⏱️ 카운트다운 틱, 🏃 러시 예고, 💡 처음 안내
  function mvpPick() {
    var R = G.mvpR || {}, ks = Object.keys(R); G.mvpR = {};
    if (!ks.length) { G.mvpT = null; return; }
    var best = ks.sort(function (a, b) { return R[b] - R[a]; })[0]; G.mvpT = +best;
    if (R[best] >= 20000) log("✨", "이번 라운드 효자 땅, " + TILES[best].n + " +" + won(R[best]));
  }
  function roundExtras() {
    var left = roundsLeft();
    redevTick();
    if (left === 3 && !G.rushSeen) { G.rushSeen = 1; log("🏃", "막판 러시! 마지막 3라운드는 모든 이용료 1.5배"); setTimeout(function () { arcade("FINAL RUSH!", "🏃 마지막 3라운드, 모든 이용료 1.5배", "#ff5252"); sfx("lose"); }, 1200); }
    if (left > 0 && left <= 5 && SND && !reduced()) { for (var k = 0; k < 3; k++) tone(880, 0.05, "square", 0.05, k * 0.18); }
    if (left > 0 && left <= 5) buzz([20, 60, 20]);
    hintOnce();
  }
  var HINTS = [
    ["pp-h-time", function () { return roundsUsed() >= 1; }, "⏰ 이번 판은 정해진 라운드가 끝나면 순자산 1등이 이겨요 (위쪽 숫자)"],
    ["pp-h-lp", function () { return roundsUsed() >= 3; }, "🔎 보드 칸을 꾹 누르면 그 칸 설명이 나와요"],
    ["pp-h-strat", function () { return (G.myRolls || 0) >= 4; }, "🃏 6번 굴릴 때마다 전략 카드를 골라요. 상황에 맞게!"]
  ];
  function hintOnce() {
    for (var k = 0; k < HINTS.length; k++) { var H = HINTS[k]; if (LS.get(H[0]) || !H[1]()) continue; LS.set(H[0], "1"); setTimeout(function () { toast(H[2]); }, 1800); return; }
  }
  // 🥇 지금 내 순위 (순자산 기준)
  function myRank() {
    var al = G.pl.filter(function (p) { return !p.out; }).map(function (p) { return { p: p, w: netWorth(p) }; }).sort(function (a, b) { return b.w - a.w; });
    var r = al.map(function (x) { return x.p; }).indexOf(me()) + 1; return { r: r, gap: r > 1 ? al[0].w - netWorth(me()) : (al[1] ? netWorth(me()) - al[1].w : 0), n: al.length };
  }
  // 🎯 1등 악마, 💀 위기 악마
  function devilMark(p, k) {
    if (!k || p.out || G.setup || G.over) return "";
    var al = devilsAlive(); if (al.length >= 2) { var top = al.slice().sort(function (a, b) { return netWorth(b) - netWorth(a); })[0]; if (top === p) return '<i class="dmk" title="1등 악마">👑</i>'; }
    if (p.cash < 30000) return '<i class="dmk dmkr" title="파산 위기">💀</i>';
    return "";
  }
  // 🏁 결과 화면 최종 순위 막대
  function finalBarsHTML() {
    var rows = G.pl.map(function (p, k) { return { p: p, k: k, w: p.out ? 0 : Math.max(0, netWorth(p)) }; }).sort(function (a, b) { return b.w - a.w; }), mx = Math.max(1, rows[0].w);
    return '<div class="fbars"><b>🏁 최종 순자산</b>' + rows.map(function (x, n) { return '<div class="' + (x.k ? "" : "me") + '"><span>' + (x.p.out ? "💀" : n + 1) + "</span><i>" + (x.k ? x.p.e : G.tok || "🐷") + '</i><div class="fbk"><s style="width:' + Math.round(x.w / mx * 100) + "%;background:" + STOCK_C[x.k % STOCK_C.length] + '"></s></div><em>' + (x.p.out ? "파산" : wonS(x.w) + "원") + "</em></div>"; }).join("") + "</div>";
  }
  function bestHitHTML() {
    var H = (G.gs || {}).hit; if (!H) return "";
    return '<div class="bhit">💥 <b>이번 판 최고의 한 방</b>, ' + TILES[H.i].n + "에서 " + esc(H.by) + "에게 <em>+" + won(H.r) + "</em> (" + H.rd + "라운드)</div>";
  }
  // 🗓️ 오늘의 도전 연속 기록, 📤 공유
  function dailyStreak() { var D = dailyGet(), n = 0, d = TODAY; if (!D[d]) d = addDays(d, -1); while (D[d]) { n++; d = addDays(d, -1); } return n; }
  function shareDaily() {
    var D = dailyGet(), r = D[G.daily || TODAY] || { best: 0 }, C = dailyCfg();
    var txt = "🗓️ 티끌 타운 오늘의 도전 (" + (G.daily || TODAY) + ")\n" + C.rule.e + " " + C.rule.n + ", " + (C.nd + 1) + "인전\n오늘 최고 순자산 " + won(r.best) + (dailyStreak() > 1 ? "\n🔥 " + dailyStreak() + "일 연속 도전 중" : "") + "\n나보다 많이 모을 수 있어?";
    try { if (navigator.share) { navigator.share({ text: txt }).catch(function () {}); return; } } catch (e) {}
    try { navigator.clipboard.writeText(txt).then(function () { toast("📋 기록을 복사했어요. 붙여넣어 자랑해요"); }); } catch (e) { toast(txt); }
  }
  // 🎁 주간 리그 보상: 지난주 3위 안이면 이번 주 첫 판 시작 돈 보너스
  function leagueReward() {
    var L; try { L = JSON.parse(LS.get("pp-town-league") || "null"); } catch (e) {}
    if (!L || L.wk === weekKey() || L.paid || !L.runs) return;
    var rk = L.rank || 9, prize = [0, 100000, 50000, 30000][rk] || 0;
    L.paid = 1; LS.set("pp-town-league", JSON.stringify(L));
    if (!prize) return;
    LS.set("pp-town-nextcash", String(Number(LS.get("pp-town-nextcash") || 0) + prize));
    setTimeout(function () { toast("🎁 지난주 리그 " + rk + "위 보상, 다음 판 시작 돈 +" + won(prize)); }, 1500);
  }
  // 🏗️ 재개발: 판마다 한 번, 한 동네가 지정되면 3라운드 뒤부터 6라운드 동안 이용료 2배
  function redevTick() {
    var R = G.redev;
    if (!R) {
      if (G.redevDone || roundsUsed() < 5 || Math.random() > 0.12) return;
      var gs = Object.keys(GROUPS).filter(function (g) { return TILES.some(function (t) { return t.g === g && t.t === "p"; }); }), g = gs[Math.floor(Math.random() * gs.length)];
      G.redev = { g: g, wait: 3, on: 0 }; G.redevDone = 1;
      log("🏗️", "재개발 지정! " + GROUPS[g].name + ", 3라운드 뒤부터 6라운드 동안 이용료 2배, 지금 사 두면 대박");
      setTimeout(function () { arcade("REDEVELOP!", "🏗️ " + GROUPS[g].name + " 재개발 지정, 3라운드 뒤 이용료 2배", "#ff9800"); sfx("dbl"); }, 900);
      return;
    }
    if (R.wait > 0) { R.wait--; if (!R.wait) { R.on = 6; log("🏙️", GROUPS[R.g].name + " 재개발 완공! 6라운드 동안 이용료 2배"); setTimeout(function () { arcade("GRAND OPEN!", "🏙️ " + GROUPS[R.g].name + " 이용료 2배", "#ff9800"); }, 900); } return; }
    if (R.on > 0) { R.on--; if (!R.on) { log("🏗️", GROUPS[R.g].name + " 재개발 효과가 끝났어요"); G.redev = null; } }
  }
  function redevOn(g) { return G.redev && G.redev.on > 0 && G.redev.g === g; }
  // 🌦️ 오늘의 날씨 (날짜마다 같아요), 🌙 밤엔 호텔 이용료 +20%
  var WX = { sun: ["☀️", "맑음", "특별한 효과 없음"], rain: ["🌧️", "비", "배달형 악마 땅 이용료 +30%"], snow: ["❄️", "눈", "모든 이용료 −10% (다들 집에 있어요)"], hot: ["🔥", "폭염", "호텔 이용료 +20% (에어컨 특수)"] };
  function wx() { return ["sun", "rain", "snow", "hot"][hashStr("wx" + TODAY) % 4]; }
  function wxApply() {
    var tw = document.getElementById("town"); if (!tw) return;
    tw.classList.remove("wx-rain", "wx-snow", "wx-hot"); if (G.setup || G.over) return;
    var w = wx(); if (w !== "sun" && !reduced()) tw.classList.add("wx-" + w);
  }
  function wxRent(r, o, owner) {
    var w = wx(), f = 1;
    if (w === "rain" && owner && owner.id === "bae") f *= 1.3;
    if (w === "snow") f *= 0.9;
    if (w === "hot" && o.lv) f *= 1.2;
    if (tod() === "night" && o.lv) f *= 1.2;
    return f === 1 ? r : Math.round(r * f / 100) * 100;
  }
  // 💀 파산 경매 쇼: 악마가 파산하면 가장 비싼 땅 2곳을 건물째 바로 경매에
  async function estateShow() {
    var Q = (G.estQ || []).splice(0); G.estQ = [];
    for (var k = 0; k < Q.length && !G.over; k++) {
      var i = Q[k], S = (G.sale && G.sale[i]) || { lv: 0, from: G.estFrom || "악마" }; if (G.own[i]) continue;
      if (G.sale) delete G.sale[i];
      log("🔨", "파산 경매 쇼! " + S.from + "의 " + TILES[i].n + (S.lv ? " (🏨 호텔째)" : "") + " 경매 시작");
      await auction(i, null, "💀 파산 경매 쇼, " + esc(S.from) + "의 " + TILES[i].n + (S.lv ? ", 🏨 호텔째!" : ""));
      if (G.own[i] && S.lv) G.own[i].lv = S.lv; else if (!G.own[i] && S.price) G.sale[i] = S;
      draw();
    }
  }
  // 🎥 판 하이라이트
  function highlightSheet() {
    var b = (G.base || {}).played || 0, L = (G.hl || []).filter(function (h) { return h[2] >= b && !/시작!|파산시켜 봐/.test(h[1]); });
    var pri = /파산|한 방|낙찰|독점|잭팟|역전|재개발/;
    var pick = L.filter(function (h) { return pri.test(h[1]); }).concat(L.filter(function (h) { return !pri.test(h[1]); })).slice(0, 6).sort(function (a, c) { return a[2] - c[2]; });
    var H = (G.gs || {}).hit;
    var cards = (H ? [["💥", "최고의 한 방, " + TILES[H.i].n + "에서 " + H.by + "에게 +" + won(H.r), b + H.rd]] : []).concat(pick);
    var sh = document.getElementById("sheet"); if (!sh) return; sh.onclick = null;
    sh.innerHTML = '<div class="grab"></div><div class="title" style="font-size:20px">🎥 이번 판 하이라이트</div>' +
      (cards.length ? '<div class="hlx">' + cards.map(function (h, n) { return '<div class="hlc"><small>#' + (n + 1) + ", " + Math.max(1, h[2] - b) + "라운드</small><i>" + h[0] + "</i><b>" + esc(h[1]) + "</b></div>"; }).join("") + '</div><p class="sub" style="text-align:center;font-size:12px">← 옆으로 넘겨 봐요 →</p>' : '<p class="sub" style="text-align:center;margin:20px 0">이번 판엔 큰 사건이 없었어요</p>') +
      '<button class="ghost" data-town="moreclose" style="width:100%;margin-top:10px">닫기</button>';
    document.body.classList.add("sheet-open");
  }
  // 😤 진 적 있는 악마는 나를 기억해요
  function rivalMemory() {
    var X = cdexGet(), P = devilsAlive().filter(function (p) { return (X.ko[p.mm ? "mm" : p.id] || 0) > 0; })[0]; if (!P) return;
    var n = X.ko[P.mm ? "mm" : P.id];
    var line = n === 1 ? ["저번엔 운이 좋았지…", "지난번 일, 잊지 않았다", "이번엔 다를 거야"][Math.floor(Math.random() * 3)] : n <= 3 ? (n + 1) + "번째 대결이다. 이번엔 안 져!" : "또 너냐… " + n + "번이나 졌지만 이번엔 진심이다";
    setTimeout(function () { try { sayText(P, line); } catch (e) {} log("😤", nm(P) + ", " + line); }, 2600);
  }
  // 📊 그래프 누르면 그 라운드 상세
  document.addEventListener("click", function (ev) {
    var sv = ev.target.closest && ev.target.closest(".pp-stock svg"); if (!sv) return;
    var h = G.hist || []; if (+sv.getAttribute("data-n") !== h.length || h.length < 2) return;
    var r = sv.getBoundingClientRect(), j = Math.max(0, Math.min(h.length - 1, Math.round((ev.clientX - r.left) / r.width * (h.length - 1))));
    var row = h[j], prev = h[j - 1], b = (G.base || {}).played || 0;
    var ev2 = (G.hl || []).filter(function (x) { return x[2] === b + j + 1 || x[2] === b + j; }).slice(-2);
    var html = "<b>" + (j + 1) + "라운드</b>" + G.pl.map(function (p, k) { var d = prev ? row[k] - prev[k] : 0; return '<div><i style="background:' + STOCK_C[k % STOCK_C.length] + '"></i>' + (k ? p.e + " " + esc(p.n) : "나") + " <em>" + wonS(row[k] || 0) + "원</em>" + (d ? ' <small class="' + (d > 0 ? "up" : "dn") + '">' + (d > 0 ? "+" : "−") + short(Math.abs(d)) + "</small>" : "") + "</div>"; }).join("") + ev2.map(function (x) { return "<p>" + x[0] + " " + esc(x[1]) + "</p>"; }).join("");
    var old = document.getElementById("stkpop"); if (old) old.remove();
    var el = document.createElement("div"); el.id = "stkpop"; el.innerHTML = html; document.body.appendChild(el);
    el.style.left = Math.max(8, Math.min(innerWidth - 238, ev.clientX - 115)) + "px"; el.style.top = Math.max(8, r.top - el.offsetHeight - 8) + "px";
    var ln = sv.querySelector(".stkcur"); if (ln) { ln.setAttribute("x1", (j / (h.length - 1) * 300).toFixed(1)); ln.setAttribute("x2", (j / (h.length - 1) * 300).toFixed(1)); ln.style.display = ""; }
    setTimeout(function () { var kill = function (e2) { if (e2.target.closest && e2.target.closest(".pp-stock svg")) return; el.remove(); document.removeEventListener("click", kill, true); }; document.addEventListener("click", kill, true); }, 30);
  }, true);
  // 🏠 내 마을 꾸미기 (🪙 티끌 코인: 판이 끝날 때마다. 시즌 패스 보상)
  // v526: 보드, 말 효과, 주사위, 배경 네 칸. 사기 전에 미리 보기
  var SHOP = [
    { id: "th-sakura", k: "th", e: "🌸", n: "벚꽃 보드", c: 100 }, { id: "th-night", k: "th", e: "🌃", n: "야경 보드", c: 150 },
    { id: "th-winter", k: "th", e: "🎄", n: "겨울 보드", c: 150 }, { id: "th-gold", k: "th", e: "👑", n: "황금 보드", c: 300 },
    { id: "th-ocean", k: "th", e: "🌊", n: "바다 보드", c: 150 }, { id: "th-sunset", k: "th", e: "🌅", n: "노을 보드", c: 180 },
    { id: "th-forest", k: "th", e: "🌲", n: "숲 보드", c: 150 }, { id: "th-candy", k: "th", e: "🍭", n: "사탕 보드", c: 200 },
    { id: "th-galaxy", k: "th", e: "🌌", n: "우주 보드", c: 250 }, { id: "th-neon", k: "th", e: "🕹️", n: "네온 보드", c: 280 },
    { id: "aura", k: "fx", e: "✨", n: "금빛 오라", c: 80 }, { id: "fx-heart", k: "fx", e: "💖", n: "하트 오라", c: 120 },
    { id: "fx-fire", k: "fx", e: "🔥", n: "불꽃 오라", c: 150 }, { id: "fx-ice", k: "fx", e: "❄️", n: "얼음 오라", c: 150 },
    { id: "fx-rainbow", k: "fx", e: "🌈", n: "무지개 오라", c: 250 },
    { id: "dk-gold", k: "dk", e: "🟨", n: "황금 주사위", c: 150 }, { id: "dk-neon", k: "dk", e: "🟪", n: "네온 주사위", c: 150 },
    { id: "dk-jade", k: "dk", e: "🟩", n: "옥 주사위", c: 120 }, { id: "dk-candy", k: "dk", e: "🟥", n: "딸기 주사위", c: 100 },
    { id: "bg-stars", k: "bg", e: "⭐", n: "반짝이는 별", c: 120 }, { id: "bg-petal", k: "bg", e: "🌸", n: "흩날리는 꽃잎", c: 180 },
    { id: "bg-firefly", k: "bg", e: "🪲", n: "반딧불", c: 180 }, { id: "bg-coin", k: "bg", e: "🪙", n: "동전 비", c: 250 }
  ];
  var SHOP_K = [["th", "🎨 보드", "🟦", "기본 보드"], ["fx", "✨ 말 효과", "⚪", "효과 없음"], ["dk", "🎲 주사위", "⬜", "기본 주사위"], ["bg", "🌌 배경", "🌙", "기본 밤하늘"]];
  var SHOP_TAB = "th", SHOP_PV = null;
  // 🪙 티끌 코인은 pp-town-coins에 (pp-coins는 앱의 아아 쿠폰 기록, v205~207에서 잘못 겹쳐 쓴 값은 옮기고 비워요)
  (function () { try { var v = LS.get("pp-coins"); if (v != null && !/^\s*\{/.test(v)) { var n = Number(v); if (n > 0 && !LS.get("pp-town-coins")) LS.set("pp-town-coins", String(n)); LS.set("pp-coins", "{}"); } } catch (e) {} })();
  function coins() { var n = Number(LS.get("pp-town-coins") || 0); return isFinite(n) ? n : 0; }
  function coinAdd(n, why) { LS.set("pp-town-coins", String(coins() + n)); if (why) setTimeout(function () { toast("🪙 티끌 코인 +" + n + ", " + why); }, 2200); }
  function shopGet() {
    var S; try { S = JSON.parse(LS.get("pp-shop") || "null"); } catch (e) {} S = S || { own: {}, th: "", aura: 0 }; S.own = S.own || {};
    if (S.fx == null) S.fx = S.aura && S.own.aura ? "aura" : "";   // 예전 '내 말 오라'는 금빛 오라로
    S.dk = S.dk || ""; S.bg = S.bg || ""; return S;
  }
  function shopItem(id) { return SHOP.filter(function (y) { return y.id === id; })[0]; }
  function themeApply() {
    var tw = document.getElementById("town"); if (!tw) return; var S = shopGet();
    if (SHOP_PV) S[SHOP_PV.k] = SHOP_PV.id;
    SHOP.forEach(function (x) { tw.classList.remove(x.id); });
    tw.classList.remove("aura");
    ["th", "fx", "dk", "bg"].forEach(function (k) { var id = S[k]; if (id && (S.own[id] || SHOP_PV && SHOP_PV.id === id)) tw.classList.add(id); });
    if (S.fx === "aura" && (S.own.aura || SHOP_PV)) tw.classList.add("aura");
  }
  function shopIcon(x) { return x.k === "dk" ? '<span class="shopdk ' + x.id + '">' + faceHTML(5, "f5") + "</span>" : x.e; }
  function shopSheet() {
    var S = shopGet(), sh = document.getElementById("sheet"); if (!sh) return; sh.onclick = null;
    var K = SHOP_K.filter(function (q) { return q[0] === SHOP_TAB; })[0] || SHOP_K[0], cur = S[K[0]] || "";
    var L = SHOP.filter(function (x) { return x.k === K[0]; }), nOwn = SHOP.filter(function (x) { return S.own[x.id]; }).length;
    var pv = SHOP_PV ? shopItem(SHOP_PV.id) : null;
    sh.innerHTML = '<div class="grab"></div><div class="title" style="font-size:20px">🏠 내 마을 꾸미기 <small style="font-size:14px;color:var(--text2)">🪙 ' + coins() + "</small></div>" +
      '<p class="sub" style="margin:0 0 8px">판이 끝날 때마다 티끌 코인을 받아요 (승리 30, 패배 10). 안 가진 건 눌러서 미리 볼 수 있어요. 모은 꾸미기 ' + nOwn + " / " + SHOP.length + "개</p>" +
      '<div class="shoptabs">' + SHOP_K.map(function (q) { return '<button class="' + (q[0] === K[0] ? "on" : "") + '" data-town="shoptab_' + q[0] + '">' + q[1] + "</button>"; }).join("") + "</div>" +
      (pv ? '<div class="shoppv"><span>👀 <b>' + pv.n + "</b> 미리 보는 중</span><div>" + '<button class="shopbuy" data-town="shopbuy_' + pv.id + '"' + (coins() < pv.c ? " disabled" : "") + ">🪙 " + pv.c + (coins() < pv.c ? ", " + (pv.c - coins()) + " 모자라요" : " 사기") + '</button><button class="ghost" data-town="shoppvx">그만 보기</button></div></div>' : "") +
      '<div class="shopg">' + L.map(function (x) {
        var own = S.own[x.id], on = cur === x.id && own, pvOn = pv && pv.id === x.id;
        return '<button class="shopi' + (on ? " on" : "") + (pvOn ? " pv" : "") + (own ? "" : " lock") + '" data-town="shop_' + x.id + '"><i>' + shopIcon(x) + "</i><b>" + x.n + "</b><small>" + (own ? (on ? "✅ 사용 중" : "누르면 사용") : pvOn ? "👀 미리 보는 중" : "🪙 " + x.c) + "</small></button>";
      }).join("") + '<button class="shopi' + (!cur ? " on" : "") + '" data-town="shop_' + K[0] + '-"><i>' + (K[0] === "dk" ? '<span class="shopdk">' + faceHTML(5, "f5") + "</span>" : K[2]) + "</i><b>" + K[3] + "</b><small>" + (!cur ? "✅ 사용 중" : "누르면 사용") + "</small></button></div>" +
      '<button class="ghost" data-town="moreclose" style="width:100%;margin-top:10px">닫기</button>';
    sh.classList.toggle("shoppvm", !!pv);
    document.body.classList.add("sheet-open");
  }
  try { new MutationObserver(function () { if (document.body.classList.contains("sheet-open")) return; var s0 = document.getElementById("sheet"); if (s0) s0.classList.remove("shoppvm"); if (SHOP_PV) { SHOP_PV = null; themeApply(); } }).observe(document.body, { attributes: true, attributeFilter: ["class"] }); } catch (e) {}   // 시트를 어떻게 닫든 미리 보기는 원래대로
  function shopSave(S) { S.aura = S.fx === "aura" ? 1 : 0; LS.set("pp-shop", JSON.stringify(S)); }
  function shopTap(id) {
    var S = shopGet(), m = id.match(/^(th|fx|dk|bg)-$/);
    if (m) { S[m[1]] = ""; SHOP_PV = null; shopSave(S); themeApply(); shopSheet(); return; }
    var x = shopItem(id); if (!x) return;
    if (!S.own[id]) { SHOP_PV = SHOP_PV && SHOP_PV.id === id ? null : { k: x.k, id: id }; themeApply(); shopSheet(); if (SHOP_PV && x.k === "dk") toast("🎲 다음에 굴릴 때 이 주사위로 보여요"); return; }
    S[x.k] = S[x.k] === id && x.k !== "th" ? "" : id; SHOP_PV = null; shopSave(S); themeApply(); shopSheet();
  }
  function shopBuy(id) {
    var S = shopGet(), x = shopItem(id); if (!x || S.own[id]) return;
    if (coins() < x.c) { toast("🪙 코인이 " + (x.c - coins()) + " 모자라요"); return; }
    LS.set("pp-town-coins", String(coins() - x.c)); S.own[id] = 1; S[x.k] = id; SHOP_PV = null; shopSave(S); themeApply(); shopSheet();
    toast(x.e + " " + x.n + " 샀어요! 바로 쓰는 중이에요"); sfx("hotel"); burst([x.e, "✨", "🪙"]);
  }
  // 🎖️ 월간 시즌 패스: 판/승리/오늘의 도전/서성이 악마/진짜 무지출로 XP
  var SP_STEP = 60, SP_REW = [["coin", 30], ["cash", 20000], ["coin", 40], ["cash", 30000], ["coin", 60], ["cash", 50000], ["coin", 80], ["cash", 70000], ["coin", 120], ["cash", 100000]];
  function monthKey() { return TODAY.slice(0, 7); }
  function spGet() { var S; try { S = JSON.parse(LS.get("pp-season") || "null"); } catch (e) {} if (!S || S.m !== monthKey()) S = { m: monthKey(), xp: 0, got: [], z0: rollStats().zero }; return S; }
  function spXP() { var S = spGet(); return S.xp + Math.max(0, rollStats().zero - S.z0) * 10; }
  function spAdd(n) { var S = spGet(), lv0 = Math.floor(spXP() / SP_STEP); S.xp += n; LS.set("pp-season", JSON.stringify(S)); var lv1 = Math.floor(spXP() / SP_STEP); if (lv1 > lv0 && lv1 <= 10) setTimeout(function () { toast("🎖️ 시즌 패스 " + lv1 + "단계! 보상을 받으러 가요"); }, 2800); }
  function spSheet() {
    var S = spGet(), xp = spXP(), lv = Math.min(10, Math.floor(xp / SP_STEP)), sh = document.getElementById("sheet"); if (!sh) return; sh.onclick = null;
    sh.innerHTML = '<div class="grab"></div><div class="title" style="font-size:20px">🎖️ ' + (+monthKey().slice(5)) + "월 시즌 패스 <small style=\"font-size:14px;color:var(--text2)\">" + lv + " / 10단계</small></div>" +
      '<div class="spbar"><i style="width:' + Math.min(100, xp / (SP_STEP * 10) * 100) + '%"></i></div><p class="sub" style="margin:4px 0 8px;font-size:12px">XP ' + xp + ", 판 끝 +20, 승리 +20, 오늘의 도전 +15, 서성이 악마 퇴치 +10, <b>진짜 무지출 하루 +10</b></p><div class=\"spl\">" +
      SP_REW.map(function (R, k) { var got = S.got.indexOf(k) >= 0, can = k < lv && !got; return '<div class="' + (got ? "got" : can ? "can" : "") + '"><span>' + (k + 1) + "</span><b>" + (R[0] === "coin" ? "🪙 코인 " + R[1] : "💵 다음 판 시작 돈 +" + wonS(R[1]) + "원") + "</b>" + (got ? "<em>받음</em>" : can ? '<button data-town="sp_' + k + '">받기</button>' : "<em>🔒</em>") + "</div>"; }).join("") +
      '</div><button class="ghost" data-town="moreclose" style="width:100%;margin-top:10px">닫기</button>';
    document.body.classList.add("sheet-open");
  }
  function spClaim(k) {
    var S = spGet(), lv = Math.floor(spXP() / SP_STEP); if (k >= lv || S.got.indexOf(k) >= 0) return;
    var R = SP_REW[k]; S.got.push(k); LS.set("pp-season", JSON.stringify(S));
    if (R[0] === "coin") LS.set("pp-town-coins", String(coins() + R[1])); else LS.set("pp-town-nextcash", String(Number(LS.get("pp-town-nextcash") || 0) + R[1]));
    toast("🎖️ 보상 받음, " + (R[0] === "coin" ? "🪙 " + R[1] : "다음 판 시작 돈 +" + won(R[1]))); sfx("hotel"); spSheet();
  }
  // 👻 유령 대전: 오늘의 도전에서 어제의 나(없으면 오늘의 최고 기록)와 겨뤄요
  function ghostAt() { var g = G.ghost; if (!g || !g.length) return null; return g[Math.min(roundsUsed(), g.length - 1)]; }
  // ▶️ 이어하기 요약
  function resumeSummary() {
    var last = Number(LS.get("pp-town-lastopen") || 0); LS.set("pp-town-lastopen", String(Date.now()));
    if (G.setup || G.over || me().out || !last || Date.now() - last < 5 * 60000 || roundsUsed() < 1) return;
    var RK = myRank();
    setTimeout(function () { toast("▶️ 이어서, " + (roundsUsed() + 1) + "/" + roundLimit() + "라운드, 순자산 " + RK.r + "등" + (RK.r > 1 ? " (1등과 −" + short(RK.gap) + ")" : "") + (G.pot ? ", 🐷 저금통 " + short(G.pot) : "")); }, 900);
  }
  // 💸 워터탱크 보너스: 이번 주 실제로 아낀 돈만큼 판 시작 아이템
  function saveBonus() {
    var W; try { W = JSON.parse(LS.get("pp-town-wsave") || "null"); } catch (e) {}
    if (!W || W.wk !== weekKey()) { W = { wk: weekKey(), base: realSaved() }; LS.set("pp-town-wsave", JSON.stringify(W)); }
    var sv = Math.max(0, realSaved() - W.base); if (sv < 10000) return;
    var M = me(), msg;
    if (sv >= 100000) { G.strat = "atk"; coinAdd(50); msg = "⚔️ 공격 카드 + 🪙 50"; }
    else if (sv >= 50000) { G.strat = "def"; coinAdd(30); msg = "🛡️ 방어 카드 + 🪙 30"; }
    else { G.strat = "def"; msg = "🛡️ 방어 카드"; }
    setTimeout(function () { log("💸", "이번 주 진짜로 " + won(sv) + " 아낀 보너스, " + msg); toast("💸 이번 주 워터탱크 " + wonS(sv) + "원 → " + msg); }, 2000);
  }
  // 🃏 전략 카드: 내가 6번 굴릴 때마다 공격/방어/투자 중 하나를 골라요
  var STRAT = [
    { id: "atk", e: "⚔️", n: "공격", d: "다음에 악마가 내 땅에 오면 이용료 2배" },
    { id: "def", e: "🛡️", n: "방어", d: "다음에 내가 내는 이용료 반값" },
    { id: "inv", e: "💰", n: "투자", d: "지금 바로 현금 +3만 원" },
    { id: "scout", e: "🔍", n: "정찰", d: "성격을 모르는 악마 하나의 정체 공개 + 1만 원" },
    { id: "snipe", e: "🎯", n: "저격", d: "1등 악마 현금 −3만 원 (🐷 저금통으로)" }
  ];
  async function stratPick() {
    var n = G.myRolls || 0; if (n < 6 || n % 6 !== 0 || G.stratAt === n || G.strat || G.over || me().out) return;
    G.stratAt = n; var w0 = AUTO; AUTO = false;
    fsShow("rule", '<div class="fs-top rule-top"><b>🃏 전략 카드</b><span>' + n + '번째 굴림 보너스</span></div><div class="fs-body"><p class="fs-p">세 장 중 하나를 골라요. 지금 판 상황에 맞게!</p><div class="rcards">' +
      (G.stratPool = STRAT.slice().sort(function () { return Math.random() - 0.5; }).slice(0, 3)).map(function (c) { return '<button class="rcd open live" data-town="pk_' + c.id + '"><div class="rcd-in"><div class="rcd-b">🃏</div><div class="rcd-f"><span>' + c.e + "</span><b>" + c.n + "</b><small>" + c.d + "</small></div></div></button>"; }).join("") + "</div></div>");
    var pk = await waitPick(); fsHide(); AUTO = w0;
    var C = STRAT.filter(function (c) { return c.id === pk; })[0] || STRAT[2];
    if (C.id === "inv") { me().cash += 30000; tx(me(), 30000, "strat", "전략 카드, 투자"); notify(30000, "전략 카드, 투자"); }
    else if (C.id === "scout") {
      var unk = devilsAlive().filter(function (p) { return !knownType(p); })[0];
      me().cash += 10000; tx(me(), 10000, "strat", "전략 카드, 정찰");
      if (unk) { G.known = G.known || {}; G.known[unk.n] = 1; log("🔍", "정찰 성공! " + nm(unk) + "의 정체는 " + (DEVIL_TAG[unk.id] || "?")); toast("🔍 " + unk.n + " = " + (DEVIL_TAG[unk.id] || "?")); }
      else toast("🔍 이미 모든 악마의 정체를 알아요. 1만 원만 받았어요");
    } else if (C.id === "snipe") {
      var tp = devilsAlive().sort(function (a, b) { return netWorth(b) - netWorth(a); })[0];
      if (tp) { var sn = Math.min(30000, Math.max(0, tp.cash)); tp.cash -= sn; G.pot = (G.pot || 0) + sn; log("🎯", "저격! " + nm(tp) + " 현금 −" + won(sn) + " → 🐷 저금통"); try { sayText(tp, ["아야! 누가 쐈어?!", "내 돈 내놔!", "기억해 두겠다…"][Math.floor(Math.random() * 3)]); } catch (e) {} }
    } else G.strat = C.id;
    var sc = Number(LS.get("pp-town-stratn") || 0) + 1; LS.set("pp-town-stratn", String(sc)); if (sc >= 5) unlock("strat5");
    log("🃏", "전략 카드, " + C.e + " " + C.n + " (" + C.d + ")"); sfx("dbl");
  }
  // 🧾 월급날 영수증: 지난 월급날부터 이번 월급날까지 내 돈이 어디로 들고 났는지
  function paydayReceipt() {
    var from = G.payTxn || 0, list = (G.tx || []).filter(function (e) { return e.p === 0 && +e.id.split("-").pop() > from && e.type !== "payday"; });
    G.payTxn = G.txn || 0;
    if (!list.length || !open) return;
    var inn = list.filter(function (e) { return e.amt > 0; }), out = list.filter(function (e) { return e.amt < 0; });
    var si = inn.reduce(function (a, e) { return a + e.amt; }, 0), so = out.reduce(function (a, e) { return a - e.amt; }, 0), pd = payday(me());
    var bi = inn.sort(function (a, b) { return b.amt - a.amt; })[0], bo = out.sort(function (a, b) { return a.amt - b.amt; })[0];
    function cut(x) { x = String(x || "").replace(/^.*?→\s*\S+\s+\S+\s+/, ""); return esc(x.length > 22 ? x.slice(0, 22) + "…" : x); }
    var old = document.getElementById("twrcpt"); if (old) old.remove();
    var tw = document.getElementById("town"); if (!tw) return;
    var el = document.createElement("div"); el.id = "twrcpt"; el.setAttribute("data-town", "rcptclose");
    el.innerHTML = "<b>🧾 이번 바퀴 영수증</b>" +
      "<div><span>💵 월급</span><em class='up'>+" + short(pd) + "</em></div>" +
      (inn.length ? "<div><span>🪙 들어온 돈 " + inn.length + "건</span><em class='up'>+" + short(si) + "</em></div>" : "") +
      (out.length ? "<div><span>💸 나간 돈 " + out.length + "건</span><em class='dn'>−" + short(so) + "</em></div>" : "") +
      (bi ? "<p>최고 수입, " + cut(bi.why) + " <i>+" + short(bi.amt) + "</i></p>" : "") + (bo ? "<p>최대 지출, " + cut(bo.why) + " <i>−" + short(-bo.amt) + "</i></p>" : "") +
      "<div class='tot'><span>한 바퀴 순수익</span><em class='" + (pd + si - so >= 0 ? "up" : "dn") + "'>" + (pd + si - so >= 0 ? "+" : "−") + wonS(Math.abs(pd + si - so)) + "원</em></div>";
    tw.appendChild(el);
    setTimeout(function () { if (el.parentNode) { el.classList.add("bye"); setTimeout(function () { el.remove(); }, 400); } }, FAST ? 2200 : 3600);
  }
  // 💡 악마 성격별 공략 팁 (성격을 알아낸 악마만)
  var DEVIL_TIPS = {
    jir: "충동구매형, 돈을 금방 써요. 비싼 땅 근처에서 호텔로 기다리면 알아서 걸려요",
    hal: "할부형, 빚으로 버텨요. 이용료 한 방이면 저당/파산이 빨라요",
    bae: "배달형, 돈을 아껴 두고 B/C 동네만 노려요. 그 동네를 먼저 막아요",
    flex: "허세형, 비싼 땅만 사고 경매에서 과하게 불러요. 경매는 일부러 올려 주고 빠지기",
    fomo: "FOMO형, 호재 동네로 몰려요. 호재 뜬 동네에 먼저 호텔을",
    yolo: "욜로형, 한 방을 노리다 무너져요. 현금을 남겨 두고 버티면 자멸해요",
    sub: "구독형, 매 턴 돈이 새요. 오래 끌수록 유리해요",
    cheap: "가성비형, 싼 땅만 모아요. 비싼 동네 독점은 내 차지",
    carpoor: "카푸어형, 매 턴 돈이 새고 호텔부터 지어요. 현금이 마르면 이용료 한 방에 무너져요",
    luxe: "명품 호소형, 비싼 땅만 노려요. 경매에서 일부러 올려 주고 빠지면 비싸게 사요",
    doen: "짠돌이 실속형, 경매 비상금이 두둑해요. 경매 말고 정가 구매로 승부하세요",
    kjir: "충동구매형, 돈을 금방 써요. 비싼 땅 근처에서 호텔로 기다리면 알아서 걸려요",
    ktang: "탕진형, 한 방을 노리다 무너져요. 현금을 남겨 두고 버티면 자멸해요",
    kloan: "빚부터형, 빚으로 버텨요. 이용료 한 방이면 저당/파산이 빨라요",
    kcred: "신용 관리형, 침착해요. 독점을 먼저 완성해 압박하세요",
    byeorak: "벼락부자형, 호재 동네로 몰려요. 호재 뜬 동네에 먼저 호텔을",
    sellsuc: "성공팔이형, 매 턴 돈을 벌어요. 일찍 몰아붙이세요",
    spoon: "자칭 금수저형, 비싼 땅만 사요. 싼 동네 독점은 내 차지",
    jeonse: "깡통 전세형, 땅을 쉽게 내놔요. 급매를 노리세요",
    banji: "헐값 도굴형, 싼 땅만 모아요. 비싼 동네 독점은 내 차지",
    freeride: "무임승차형, 돈은 아끼지만 땅이 적어요. 땅 수로 압도하세요",
    benz: "있는 척 공짜 좋아형, 돈은 많은데 짜요. 경매는 내가 가져가기 쉬워요",
    danso: "단소 공포형, 적극적이에요. 현금이 마를 때를 노리세요",
    airport: "면세 털이형, 매 턴 돈이 새요. 오래 끌수록 유리해요",
    mm: "🐐 GOAT, 독점을 노리고 빚을 안 져요. 독점 직전 땅은 비싸도 사서 막기"
  };
  function tipsHTML() {
    var al = devilsAlive().filter(function (p) { return knownType(p) && DEVIL_TIPS[p.mm ? "mm" : p.id]; });
    if (!al.length || SIMPLE()) return "";
    return '<div class="dtips"><b>💡 악마 공략</b>' + al.map(function (p) { return "<div>" + p.e + " <b>" + esc(p.n) + "</b>, " + DEVIL_TIPS[p.mm ? "mm" : p.id] + "</div>"; }).join("") + "</div>";
  }
  // 🏅 효자 땅: 지금까지 이용료를 가장 많이 벌어 준 내 땅
  function hyojaHTML() {
    var t = G.tin || {}, ks = Object.keys(t).map(Number).filter(function (i) { return t[i] > 0 && G.own[i] && G.own[i].by === 0; }).sort(function (a, b) { return t[b] - t[a]; }).slice(0, 3);
    if (!ks.length) return "";
    return '<div class="hyoja"><b>🏅 효자 땅</b>' + ks.map(function (i, n) { return "<span>" + ["🥇", "🥈", "🥉"][n] + " " + TILES[i].n + " <em>" + wonS(t[i]) + "원, " + roiOf(i) + "%</em></span>"; }).join("") + "</div>";
  }
  // 🏟️ 주간 리그: 이번 주 내 최고 순자산 vs 같은 주의 악마 리그 선수들 (주마다 바뀌어요)
  function weekKey() { var d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return d.getFullYear() + "-" + (d.getMonth() + 1) + "-" + d.getDate(); }
  function leagueGet() { var L; try { L = JSON.parse(LS.get("pp-town-league") || "null"); } catch (e) {} if (!L || L.wk !== weekKey()) L = { wk: weekKey(), runs: 0, best: 0 }; return L; }
  function leagueBots() {
    var rnd = seeded(hashStr("league" + weekKey())), names = ["장바구니왕", "리볼빙신", "야식대장", "플렉스신", "코인존버족", "로또신", "OTT왕", "최저가탐정"], fc = ["👹", "😈", "👺", "👿", "🤡", "🧛", "🦹", "🐍"];
    return names.map(function (n, k) { return { n: n, e: fc[k], s: Math.round((250000 + rnd() * 950000) / 1000) * 1000 }; }).sort(function () { return rnd() - 0.5; }).slice(0, 5);
  }
  function myScore() { return me().out ? 0 : Math.max(0, netWorth(me())); }
  function leagueRecord() { var L = leagueGet(), sc = myScore(); L.runs++; L.last = sc; if (sc > L.best) { L.best = sc; L.nb = 1; } else L.nb = 0; LS.set("pp-town-league", JSON.stringify(L)); return L; }
  function leagueHTML(full) {
    var L = leagueGet(), bots = leagueBots(), rows = bots.concat([{ n: "나", e: G.tok || "🐷", s: L.best, me: 1 }]).sort(function (a, b) { return b.s - a.s; });
    var rank = rows.map(function (r) { return r.me; }).indexOf(1) + 1;
    if (L.runs && L.rank !== rank) { L.rank = rank; LS.set("pp-town-league", JSON.stringify(L)); if (rank === 1) unlock("league1"); }
    if (!full) return '<div class="lg-mini" data-town="league">🏟️ 이번 주 리그, ' + (L.runs ? "내 최고 " + wonS(L.best) + "원, <b>" + rank + "위</b>/6" : "아직 기록 없음, 한 판 해 봐요") + " ›</div>";
    return '<div class="wlg"><b>🏟️ 이번 주 리그 <small>' + L.runs + "판, 최종 순자산 최고 기록" + (L.nb ? ", 🆕 신기록!" : "") + "</small></b>" + rows.map(function (r, n) {
      return '<div class="' + (r.me ? "me" : "") + '"><span>' + (n + 1) + "</span><i>" + r.e + "</i><em>" + esc(r.n) + "</em><b>" + wonS(r.s) + "원</b></div>"; }).join("") + "<small>매주 월요일에 새 리그, 순위는 이번 주 최고 기록</small></div>";
  }
  // 🗓️ 오늘의 도전: 오늘은 누구나 같은 악마/같은 규칙 (빠른 판)
  function dailyGet() { var D; try { D = JSON.parse(LS.get("pp-town-daily") || "{}"); } catch (e) { D = {}; } return D || {}; }
  function dailyCfg() { var h = hashStr("daily" + TODAY); return { nd: 2 + (h % 2), rule: RULES[(h >>> 3) % RULES.length] }; }
  function startDaily() {
    var C = dailyCfg(), pm = G.mode, orig = Math.random;
    G.mode = "quick"; Math.random = seeded(hashStr("dailyg" + TODAY));
    try { startGame(C.nd); } finally { Math.random = orig; }
    G.daily = TODAY; G.dmode = pm; G.rule = C.rule.id;
    var DG = dailyGet(), gh = (DG[addDays(TODAY, -1)] || {}).h || (DG[TODAY] || {}).h; if (gh && gh.length > 2) { G.ghost = gh; G.ghostT = (DG[addDays(TODAY, -1)] || {}).h ? "어제의 나" : "오늘 최고의 나"; }
    if (C.rule.id === "rich") G.pl.forEach(function (P) { P.cash += 100000; });
    if (C.rule.id === "poor") G.pl.forEach(function (P, j) { if (j) P.cash -= 50000; });
    log("🗓️", "오늘의 도전! 오늘은 모두 같은 악마, 같은 규칙 " + C.rule.e + " " + C.rule.n + " (" + C.rule.d + ")");
    setTimeout(function () { arcade("DAILY!", "🗓️ 오늘의 도전, " + C.rule.e + " " + C.rule.n, "#4fc3f7"); }, 400);
    save(); draw();
  }
  function dailyRecord() {
    if (!G.daily) return; var D = dailyGet(), r = D[G.daily] || { best: 0, tries: 0, win: 0 }, sc = myScore();
    r.tries++; if (G.over === "win") r.win = 1; G.dNew = sc > r.best; if (sc > r.best) { r.best = sc; r.h = (G.hist || []).map(function (x) { return x[0] || 0; }).slice(0, 60); } D[G.daily] = r;
    Object.keys(D).sort().slice(0, -14).forEach(function (k) { delete D[k]; });
    LS.set("pp-town-daily", JSON.stringify(D));
  }
  function dailyHTML(res) {
    var D = dailyGet(), r = D[TODAY], y = D[addDays(TODAY, -1)], C = dailyCfg();
    if (res) return G.daily ? '<div class="dly"><b>🗓️ 오늘의 도전 ' + (G.dNew ? "- 🆕 오늘 최고!" : "") + (dailyStreak() > 1 ? ", 🔥 " + dailyStreak() + "일 연속" : "") + "</b><span>이번 " + wonS(myScore()) + "원, 오늘 최고 " + wonS((r || {}).best || 0) + "원" + (y ? ", 어제 " + wonS(y.best) + "원" : "") + '</span><button class="dlyshare" data-town="dshare">📤 기록 자랑하기</button></div>' : "";
    return '<button class="dlybtn" data-town="daily">🗓️ 오늘의 도전 <small>' + (C.nd + 1) + "인전, ⚡빠른 판, " + C.rule.e + " " + C.rule.n + (r ? ", 오늘 최고 " + wonS(r.best) + "원 (" + r.tries + "번)" : ", 오늘 아직 안 했어요") + (dailyStreak() > 0 ? ", 🔥 " + dailyStreak() + "일 연속" : "") + "</small></button>";
  }
  // 📖 도감: 만난 악마/쓰러뜨린 악마/가져 본 땅/무찌른 서성이 악마
  function cdexGet() { var X; try { X = JSON.parse(LS.get("pp-dex") || "null"); } catch (e) {} X = X || {}; X.ko = X.ko || {}; X.met = X.met || {}; X.lands = X.lands || {}; X.wander = X.wander || {}; return X; }
  function cdexAdd(kind, id) { if (id == null) return; var X = cdexGet(); X[kind][id] = (X[kind][id] || 0) + 1; LS.set("pp-dex", JSON.stringify(X)); }
  function dexTick() {
    var X = cdexGet(), ch = 0;
    Object.keys(G.own).forEach(function (i) { if (G.own[i].by === 0 && !X.lands[i]) { X.lands[i] = 1; ch = 1;
      var g = TILES[i].g, all = TILES.map(function (t, j) { return j; }).filter(function (j) { return TILES[j].g === g && TILES[j].t === "p"; });
      if (all.every(function (j) { return X.lands[j]; })) setTimeout(function () { toast("🗺️ 땅 도감, " + GROUPS[g].name + " 동네 완성!"); burst(["🗺️", "✨"]); }, 1200); } });
    G.pl.forEach(function (P, k) { var id = P.mm ? "mm" : P.id; if (k && !X.met[id]) { X.met[id] = 1; ch = 1; } });
    if (ch) LS.set("pp-dex", JSON.stringify(X));
    if (DEVILS.every(function (d) { return X.met[d.id]; })) unlock("dexall");
  }
  function cdexSheet() {
    var X = cdexGet(), sh = document.getElementById("sheet"); if (!sh) return; sh.onclick = null;
    var props = TILES.map(function (t, i) { return i; }).filter(function (i) { return TILES[i].t === "p"; }), got = props.filter(function (i) { return X.lands[i]; }).length;
    var dv = DEVILS.filter(function (d) { return !d.legacy || X.met[d.id] || X.ko[d.id]; }).map(function (d) { var id = d.id, ko = X.ko[id] || 0, met = X.met[id], wn = X.wander[id] || 0;
      return '<div class="dx' + (met || ko || wn ? "" : " no") + '"><i>' + (met || ko || wn ? d.e || (d.id === "mm" ? "🐐" : "😈") : "❓") + "</i><b>" + (met || ko || wn ? (d.tag || d.n) : "???") + "</b><small>" + (met ? "💀 " + ko + ", 🚶 " + wn : "아직 못 만났어요") + "</small></div>"; }).join("");
    var wt = Object.keys(X.wander).reduce(function (a, k) { return a + X.wander[k]; }, 0), kt = Object.keys(X.ko).reduce(function (a, k) { return a + X.ko[k]; }, 0);
    sh.innerHTML = '<div class="grab"></div><div class="title" style="font-size:20px">📖 티끌 도감</div>' +
      '<p class="sub" style="margin:0 0 8px">파산시킨 악마 <b>' + kt + "</b>, 무찌른 서성이 악마 <b>" + wt + "</b>, 가져 본 땅 <b>" + got + "/" + props.length + "</b></p>" +
      '<div class="dxg">' + dv + "</div>" +
      '<b style="display:block;margin:10px 0 4px;font-size:14px">🗺️ 땅 도감 ' + got + "/" + props.length + " " + Object.keys(GROUPS).filter(function (g) { var a = props.filter(function (i) { return TILES[i].g === g; }); return a.length && a.every(function (i) { return X.lands[i]; }); }).map(function (g) { return '<small style="font-size:11px;color:' + GROUPS[g].c + '">✅' + GROUPS[g].name + "</small>"; }).join(" ") + "</b><div class=\"dxl\">" + props.map(function (i) { return "<span class=\"" + (X.lands[i] ? "on" : "") + "\" style=\"--gc:" + ((GROUPS[TILES[i].g] || {}).c || "#999") + "\">" + (X.lands[i] ? TILES[i].n : "?") + "</span>"; }).join("") + "</div>" +
      "<p class=\"sub\" style=\"font-size:11.5px;margin-top:8px\">💀 = 파산시킨 횟수, 🚶 = 화면을 서성이다 무찌른 횟수</p>" +
      '<button class="dexbtn" data-town="dex" style="margin-top:10px">📰 뉴스 도감, ' + Object.keys(dexGet()).length + " / " + (DISASTERS.length + BOOMS.length) + '</button>' +
      '<button class="ghost" data-town="moreclose" style="width:100%;margin-top:10px">닫기</button>';
    document.body.classList.add("sheet-open");
  }
  // 🔎 칸 길게 누르기: 이 칸이 뭔지/배지가 무슨 뜻인지 설명
  var TT_DESC = { go: "지나가거나 멈추면 월급을 받아요", chance: "행운 카드를 한 장 뽑아요. 좋은 일도 나쁜 일도", bill: "카드값 청구서, 돈이 나가요", jail: "잠깐 쉬어 가는 칸", rest: "🐷 티끌 저금통, 멈추면 모인 돈을 가져가요", tax: "세금 칸, 돈이 나가요" };
  function tileExplain(i) {
    var t = TILES[i], o = G.own[i], lines = [];
    if (t.t !== "p") lines.push(TT_DESC[t.t] || "특별 칸이에요");
    else {
      lines.push("땅값 " + won(Math.round(t.p * mkt(t.g))) + ", " + (GROUPS[t.g] || {}).name + " 동네");
      if (o) { lines.push((o.by ? G.pl[o.by].e + " " + esc(G.pl[o.by].n) + "의 땅" : "🐷 내 땅") + (o.lv ? ", 🏨 호텔" : "") + ", 지금 이용료 " + won(rent(i))); if ((G.tin || {})[i]) lines.push("🪙 지금까지 내게 " + won(G.tin[i]) + " 벌어 줬어요 (수익률 " + roiOf(i) + "%)"); }
      else lines.push(G.sale && G.sale[i] ? "🏷️ 부도 매물, " + won(G.sale[i].price) + "에 건물째 인수 가능" : "주인 없는 빈 땅, 멈추면 살 수 있어요");
      if (mortOf(i)) lines.push("🔒 저당 중, 이용료를 안 받아요");
      if (G.redev && G.redev.g === t.g) lines.push(G.redev.on ? "🏙️ 재개발 완공, 이용료 2배 (" + G.redev.on + "라운드 남음)" : "🏗️ 재개발 예정, " + G.redev.wait + "라운드 뒤 이용료 2배");
      var dz = disOn(t.g); if (dz) lines.push(dz.kind === "good" ? "📈 호재, 이용료 1.5배" : "🚧 복구 중, 이용료 할인");
      var nr = nearMono(i); if (nr) lines.push(nr.k === 0 ? "🎯 이 땅만 있으면 내가 독점!" : "⚠️ " + esc(G.pl[nr.k].n) + "이 이 땅만 있으면 독점");
    }
    var here = G.pl.filter(function (p) { return !p.out && p.pos === i; }); if (here.length) lines.push("지금 여기: " + here.map(function (p) { return p.e; }).join(" "));
    return "<b>" + (t.e || "📍") + " " + t.n + "</b>" + lines.map(function (l) { return "<div>" + l + "</div>"; }).join("") + "<small>꾹 누르면 설명, 톡 누르면 권리증</small>";
  }
  var LP = { t: 0, x: 0, y: 0, at: 0 };
  document.addEventListener("pointerdown", function (ev) {
    var tl = ev.target.closest && ev.target.closest("[data-town-tile]"); if (!tl || !open || G.setup) return;
    clearTimeout(LP.t); LP.x = ev.clientX; LP.y = ev.clientY;
    LP.t = setTimeout(function () {
      LP.at = Date.now(); buzz(15);
      var old = document.getElementById("twtip2"); if (old) old.remove();
      var tw = document.getElementById("town"); if (!tw) return;
      var el = document.createElement("div"); el.id = "twtip2"; el.innerHTML = tileExplain(+tl.getAttribute("data-town-tile"));
      var r = tl.getBoundingClientRect(); el.style.left = Math.max(8, Math.min(innerWidth - 248, r.left + r.width / 2 - 120)) + "px";
      if (r.top > innerHeight / 2) el.style.bottom = (innerHeight - r.top + 8) + "px"; else el.style.top = (r.bottom + 8) + "px";
      tw.appendChild(el);
      var kill = function () { el.remove(); document.removeEventListener("pointerdown", kill, true); };
      setTimeout(function () { document.addEventListener("pointerdown", kill, true); }, 50); setTimeout(kill, 6000);
    }, 450);
  }, true);
  document.addEventListener("pointermove", function (ev) { if (LP.t && Math.abs(ev.clientX - LP.x) + Math.abs(ev.clientY - LP.y) > 12) { clearTimeout(LP.t); LP.t = 0; } }, true);
  document.addEventListener("pointerup", function () { clearTimeout(LP.t); LP.t = 0; }, true);
  document.addEventListener("pointercancel", function () { clearTimeout(LP.t); LP.t = 0; }, true);
  window.addEventListener("click", function (ev) { if (Date.now() - LP.at < 700 && ev.target.closest && ev.target.closest("[data-town-tile]")) { ev.stopPropagation(); ev.preventDefault(); } }, true);
  document.addEventListener("contextmenu", function (ev) { if (open && ev.target.closest && ev.target.closest("[data-town-tile]")) ev.preventDefault(); });
  // 🎬 슬로모션: 10만 원 넘는 큰 거래는 화면이 잠깐 느려지고 동전 비가 내려요
  function slowmo(v) {
    if (reduced()) return; var tw = document.getElementById("town"); if (!tw) return;
    tw.classList.remove("slowmo"); void tw.offsetWidth; tw.classList.add("slowmo"); setTimeout(function () { tw.classList.remove("slowmo"); }, 1300);
    var n = Math.min(22, 8 + Math.floor(Math.abs(v) / 50000));
    for (var k = 0; k < n; k++) (function (k) { var c = document.createElement("i"); c.className = "coinrain"; c.textContent = v > 0 ? (k % 3 ? "🪙" : "💰") : (k % 3 ? "💸" : "🪙");
      c.style.left = (Math.random() * 96) + "vw"; c.style.animationDelay = (Math.random() * 0.5) + "s"; c.style.fontSize = (18 + Math.random() * 16) + "px"; tw.appendChild(c); setTimeout(function () { c.remove(); }, 2300); })(k);
    if (SND) { tone(220, 0.5, "sine", 0.06, 0, 110); }
  }
  function finaleCheck() {
    if (G.finale || G.over || G.pl.length < 3) return;
    var al = devilsAlive(); if (al.length !== 1 || me().out) return;
    var B = al[0], bonus = Math.round(B.cash * 0.15 / 1000) * 1000;
    G.finale = pi(B); B.cash += bonus;
    log("⚔️", "최종 결전! 마지막 악마 " + nm(B) + ", 마지막 발악으로 현금 +" + won(bonus));
    setTimeout(function () { arcade("FINAL ROUND!", "⚔️ " + B.n + (function (w) { var c = String(w || "").slice(-1).charCodeAt(0); return c >= 0xAC00 && c <= 0xD7A3 && (c - 0xAC00) % 28 ? "과" : "와"; })(B.n) + "의 최종 결전", "#ff4d4d"); sfx("lose"); sayText(B, ["나 혼자서도 충분해!", "이제부터 진짜다", "끝까지 간다!!"][Math.floor(Math.random() * 3)]); }, 600);
  }
  // 📮 재산세: 10번 굴릴 때마다 땅값의 2%를 내요 (땅 부자일수록 많이, 악마도 똑같이)
  async function propertyTax() {
    var n = G.myRolls || 0;
    if (n < 10 || n % 10 !== 0 || G.taxAt === n || G.over) return;
    G.taxAt = n;
    G.pl.forEach(function (P, k) {
      if (P.out) return;
      var lands = Object.keys(G.own).filter(function (i) { return G.own[i].by === k; }), base = lands.reduce(function (a, i) { return a + Math.round(TILES[i].p * mkt(TILES[i].g)); }, 0);
      var tax = Math.round(base * 0.02 / 100) * 100; if (!tax) return;
      if (k === 0 && false) {
        fsShow("tax", '<div class="fs-top tax-top"><b>📮 재산세 고지서</b><span>' + n + '번째 굴림 정산</span></div><div class="fs-body"><div class="angel-e">📮</div>' +
          '<div class="loan-card"><div><span>내 땅</span><b>' + lands.length + "곳</b></div><div><span>과세 기준 (시세 반영)</span><b>" + won(base) + "</b></div>" +
          '<div><span>세율</span><b>2%</b></div><div><span>낼 세금</span><b class="dn">' + won(tax) + "</b></div></div>" +
          '<p class="fs-p">💡 땅은 갖고만 있어도 세금이 나와요. 이용료를 못 버는 땅은 팔거나 바꾸는 것도 방법!</p>' +
          '<div class="fs-btns"><button class="primary" data-town="pk_ok">납부하기</button></div></div>');
        return;
      }
      pay(P, null, tax, nm(P) + " 📮 재산세 " + won(tax));
    });
    if (!me().out) {
      var M = me(), lands0 = Object.keys(G.own).filter(function (i) { return G.own[i].by === 0; });
      var tax0 = Math.round(lands0.reduce(function (a, i) { return a + Math.round(TILES[i].p * mkt(TILES[i].g)); }, 0) * 0.02 / 100) * 100;
      if (tax0) { pay(M, null, tax0, "📮 재산세 " + won(tax0) + " 납부"); notify(-tax0, "재산세 (땅 " + lands0.length + "곳, 2%)"); toast("📮 재산세 " + won(tax0) + " 납부, 땅 " + lands0.length + "곳 × 2%"); }
    }
    log("📮", "재산세 정산, 모두 땅값의 2%를 냈어요");
  }
  // 📋 지난 턴에 일어난 일: 이번 턴 기록만 순서대로, 돈이 오간 줄은 금액을 크게, 나와 관련된 줄은 강조
  var DIGEST_SKIP = /오늘의 동네 소식|단서|실력|난이도|등급|같은 돈|청약에 아무도|미션|무지출 연속 버프|침착하게 거절/;
  // ➡️ 차례 띠: 출발 순서대로, 지금 움직이는 사람을 크게
  // 💡 지금 할 일: 상황에 맞는 한 줄 (간단 모드)
  function nextTipHTML() {
    var M = me(); if (G.setup || G.over || M.out || G.needOrder) return "";
    var tip, cls = "";
    var nb = buildable(0);
    if (nb.length) { var i0 = nb[0]; tip = "🏨 <b>호텔을 지을 수 있어요!</b> 위 🏨 버튼, " + TILES[i0].n + " 이용료 " + short(rent(i0)) + " → 약 " + wonS(Math.round(TILES[i0].p * HOTEL_RENT * infl() / 1000) * 1000) + "원"; cls = "go"; }
    else {
      var mineNear = null, foeNear = null;
      TILES.forEach(function (t, i) { if (t.t !== "p" || G.own[i]) return; var nm0 = nearMono(i); if (!nm0) return; if (nm0.k === 0 && !mineNear) mineNear = i; else if (nm0.k > 0 && !foeNear) foeNear = { i: i, k: nm0.k }; });
      if (mineNear != null) { tip = "🎯 <b>" + TILES[mineNear].n + "</b>만 사면 " + GROUPS[TILES[mineNear].g].name + " 독점! 그 칸에 서면 꼭 사요"; cls = "go"; }
      else if (foeNear) { tip = "⚠️ " + esc(G.pl[foeNear.k].n) + "이 <b>" + TILES[foeNear.i].n + "</b>만 사면 독점, 내가 먼저 서면 사서 막아요"; cls = "warn"; }
      else if (M.cash < 50000) { tip = "💸 현금이 얇아요 (" + wonS(M.cash) + "원), 비싼 땅은 쉬어 가요"; cls = "warn"; }
      else tip = "🎲 굴려서 빈 땅을 사 모아요. <b>같은 색을 다 모으면</b> 호텔을 지을 수 있어요";
    }
    return '<div class="ntip ' + cls + '">' + tip + "</div>";
  }
  function turnStripHTML() {
    if (G.setup || G.over || !G.order) return "";
    var cur = busy ? G.turnOf : 0;
    return '<div class="tstrip">' + G.order.map(function (k) { var P = G.pl[k]; if (!P) return ""; return '<span class="' + (P.out ? "out" : "") + (k === cur ? " now" : "") + '" style="--pc:' + P.c + '">' + (P.out ? "💀" : P.e) + "<small>" + esc(k ? P.n : "나") + "</small></span>"; }).join('<i>›</i>') + "</div>";
  }
  function turnDigestHTML() {
    var n = Math.max(0, Math.min(40, (G.logN || 0) - (G.turnMark || 0)));
    var lines = G.log.slice(0, n).reverse().filter(function (l) { return !DIGEST_SKIP.test(l[1]) && !/^\S+ \S+ 주사위 \d+(?: \u00B7 |, )?(더블! 한 번 더)?$/.test(l[1]); });
    if (!lines.length) return '<div class="tw-log" role="log">' + G.log.slice(0, 4).map(function (l) { return "<div><span>" + l[0] + "</span>" + esc(l[1]) + "</div>"; }).join("") + "</div>";
    var more = lines.length > 9 ? lines.length - 9 : 0; if (more) lines = lines.slice(-9);
    return '<div class="digest"><b>📋 지난 턴에 일어난 일</b>' + (more ? '<small class="dg-more">앞의 ' + more + "줄 생략, 지난 기록 보기에서 전부 볼 수 있어요</small>" : "") +
      lines.map(function (l) {
        var raw = l[1].indexOf(l[0] + " ") === 0 ? l[1].slice(l[0].length + 1) : l[1];
        var t = esc(raw), mine = /나 |🐷|내 |나에게|나의|^나/.test(l[1]) || /^(📜|💸|🤑|🎲|💵|🏨)$/.test(l[0]);
        t = t.replace(/([+−-]?\d{1,3}(,\d{3})+원|[+−-]?\d+(\.\d)?만원)/g, '<em>$1</em>');
        return '<div class="dg' + (mine ? " me" : "") + '"><span>' + l[0] + "</span><p>" + t + "</p></div>";
      }).join("") + "</div>";
  }
  function roundSumHTML() {
    var S = G.lastSum; if (!S || busy || G.over || G.setup) return "";
    var rows = S.filter(function (r) { return r.dc || r.dl || r.dh || r.bust; });
    if (!rows.length) return "";
    return '<div class="rsum"><b>🧾 지난 라운드 요약</b>' + rows.map(function (r) {
      var P = G.pl[r.k], bits = [];
      if (r.bust) bits.push("💀 파산");
      if (r.dl) bits.push("📜 땅 " + (r.dl > 0 ? "+" : "") + r.dl);
      if (r.dh) bits.push("🏨 " + (r.dh > 0 ? "+" : "") + r.dh);
      return '<div class="' + (r.k === 0 ? "me" : "") + '"><span>' + P.e + " " + esc(r.k ? P.n : "나") + "</span><em>" + bits.join(", ") + '</em><b class="' + (r.dc >= 0 ? "up" : "dn") + '">' + (r.dc >= 0 ? "+" : "−") + short(Math.abs(r.dc)) + "</b></div>";
    }).join("") + "</div>";
  }
  function playersHTML() {
    return '<div class="tw-pl">' + G.pl.map(function (p, k) {
      var props = Object.keys(G.own).filter(function (i) { return G.own[i].by === k; }), blds = props.reduce(function (a, i) { return a + (G.own[i].lv || 0); }, 0);
      var tg = k ? (knownType(p) && DEVIL_TAG[p.id] ? DEVIL_TAG[p.id].split(" ")[0] : guessTag(p) ? guessTag(p).split(" ")[0] + "?" : "❓") : "";
      return '<div class="pl' + (p.out ? " out" : "") + (p.rival && !p.out ? " rival" : "") + (p.mm ? " goat" : "") + (G.finale === k && !p.out ? " boss" : "") + ((busy ? G.turnOf === k : k === 0) ? " now" : "") + '" style="--pc:' + p.c + '"' + (k ? ' data-town="prof' + k + '" role="button" tabindex="0" aria-label="' + esc(p.n) + ' 프로필"' : "") + '><i class="av">' + (p.out ? "💀" : p.e) + (G.order && !p.out ? '<i class="ordn">' + (G.order.indexOf(k) + 1) + "</i>" : "") + (tg && !p.out ? '<i class="tg">' + tg + "</i>" : "") + devilMark(p, k) + '</i><div class="pm"><span>' + (allyLeader() === p ? "👑 " : k && allyLeader() && !p.out ? "🤝 " : "") + p.n + (p.loan ? " 🦈" : "") + ((p.irr || 0) >= 70 ? " 😡" : (p.irr || 0) >= 35 ? " 😤" : "") + (k && devilLevel() > 1 ? " <small>Lv." + devilLevel() + "</small>" : "") + "</span><b>" +
        (p.out ? "파산" : wonS(p.cash) + "원") + "</b><small>" + (p.out ? "탈락" : "땅 " + props.length + (blds ? ", 🏨" + blds : "") + (p.jail ? ", 🛒" : "") + (p.wary ? ", 😰" + p.wary : "") + (p.sal && p.sal !== 1 ? ", 💼" + short(payday(p)) : "")) + "</small></div></div>";
    }).join("") + "</div>";
  }
  // 🧭 보드 가운데엔 꼭 필요한 것만(순자산, 4명 현황, 굴리기/질문), 나머지는 보드 아래 카드로 (LOW)
  var LOW = "";
  function panelHTML() {
    LOW = "";
    var left = rollsLeft(), h = nwHUD() + playersHTML();
    if (G.setup) {
      var cur = G.tok || tokBase()[0][0], tname = (tokAll().filter(function (x) { return x[0] === cur; })[0] || TOKENS[0])[1];
      return '<div class="tw-setup"><b>1. 내 말 고르기</b><small>' + cur + " " + tname + '</small><div class="tok-grid">' +
        tokBase().concat(XTOK).map(function (x) { var lk = tokLocked(x); if (lk) return '<button class="tokb lock" data-town="toklock' + XTOK.indexOf(x) + '" aria-label="잠김: ' + x[1] + '"><span>' + x[0] + "</span><i>🔒</i></button>"; return '<button class="tokb' + (x[0] === cur ? " on" : "") + '" data-town="tok' + x[0] + '" aria-label="' + x[1] + '" aria-pressed="' + (x[0] === cur) + '">' + x[0] + "</button>"; }).join("") +
        '</div><b style="margin-top:6px">2. 판 길이</b><div class="seg2"><button class="' + (G.mode !== "quick" ? "on" : "") + '" data-town="mnormal">🗓️ 보통<small>느긋하게, 하루 이틀</small></button><button class="' + (G.mode === "quick" ? "on" : "") + '" data-town="mquick">⚡ 빠른 판<small>한나절, 이용료 1.5배</small></button></div>' +
        '<div class="seg2 bdsel"><button class="' + (CUR_BOARD === "seoul" ? "on" : "") + '" data-town="bseoul">🏙️ 서울 보드</button><button class="' + (CUR_BOARD === "busan" ? "on" : "") + '" data-town="bbusan">🌊 부산 보드</button></div>' +
        '<b style="margin-top:6px">3. 몇 명이서 할까요?</b>' +
        '<div class="tw-btns"><button class="primary" data-town="n2">3인전<br><small>' + cur + ' vs ❓ ❓</small></button><button class="primary" data-town="n3">4인전<br><small>' + cur + " vs ❓ ❓ ❓</small></button></div>" +
        dailyHTML() + leagueHTML() + '<div class="setrow"><button class="cdexbtn" data-town="cdex">📖 도감</button><button class="cdexbtn shopb" data-town="shop">🏠 꾸미기, 🪙' + coins() + '</button><button class="cdexbtn spb" data-town="season">🎖️ 시즌 ' + Math.min(10, Math.floor(spXP() / SP_STEP)) + '단계</button></div>' +
        (LS.get("pp-town-lastpaper") ? '<button class="lastpaperbtn" data-town="lastpaper">📰 지난 판 티끌 일보 다시 보기</button>' : "") + "</div>";
    }
    if (G.over) {
      return h + '<div class="tw-over ' + G.over + '">' + timeOverHTML() + (G.timeUp ? "" : G.over === "win" ? "🏆<b>악마들 모두 파산!</b><small>티끌 모아 태산, " + G.wins + "승</small>" : "😵<b>내가 파산했어요</b><small>아낀 돈이 쌓이면 다시 도전!</small>") +
        recapHTML() + '<button class="primary" data-town="new">새 게임</button></div>';
    }
    if (offerSheet._done && !document.body.classList.contains("sheet-open")) {
      h += '<div class="tw-roll"><button class="primary reopen" data-town="reopen">📨 받은 제안 다시 보기</button></div><div class="tw-wait">답을 해야 게임이 이어져요</div>';
      h += '<div class="tw-log" role="log" aria-live="polite">' + G.log.slice(0, 5).map(function (l) { return "<div><span>" + l[0] + "</span>" + esc(l[1]) + "</div>"; }).join("") + "</div>";
      return h;
    }
    if (G.card) h += '<div class="tw-card"><span>' + G.card.e + '</span><b>' + esc(G.card.n) + "</b><small>" + esc(G.card.who) + "</small></div>";
    else if (G.pending) {
      var i = G.pending.i, t = TILES[i];
      var fsp = G.pending.kind === "sale" && G.sale && G.sale[i];
      if (G.pending.kind === "rps") {
        var dvx = G.pl[G.rpsDv != null ? G.rpsDv : -1];
        h += '<div class="tw-ask"><b>⚡ ' + t.n + " 선매수 도전? 정가 " + won(price(i)) + "</b><small>가위바위보로 이기면 경매 전에 먼저 사요. 비기면 다시, 지면 경매로</small>" +
          (G.rpsNote ? '<small class="tw-prewarn">' + esc(G.rpsNote) + "</small>" : "") +
          '<div class="tw-btns tw-rps"><button class="primary" data-town="rpsr">✊ 바위</button><button class="primary" data-town="rpss">✌️ 가위</button><button class="primary" data-town="rpsp">🖐️ 보</button></div>' +
          '<div class="tw-btns"><button class="ghost" data-town="no" style="padding-top:8px;padding-bottom:8px">도전 안 하고 경매로</button></div></div>';
      }
      else if (fsp) h += '<div class="tw-ask"><b>🏷️ ' + t.n + " 부도 매물 인수? " + won(fsp.price) + "</b><small>" + esc(fsp.from) + "의 " + (fsp.lv ? "<b>호텔 포함</b>, " : "") + "원래 가치의 40%, 이용료 " + won(Math.round(t.p * (fsp.lv ? HOTEL_RENT : 0.15))) + '</small><div class="tw-btns"><button class="primary" data-town="yes">인수할래요</button><button class="ghost" data-town="no">패스</button></div></div>';
      else h += '<div class="tw-ask"><b>📜 ' + t.n + " 땅을 살까요? " + won(price(i)) + "</b><small>" + GROUPS[t.g].name + " " + groupTiles(t.g).length + "칸 중 " +
        groupTiles(t.g).filter(function (x) { return G.own[x] && G.own[x].by === 0; }).length + "칸 보유, 이용료 " + won(Math.round(t.p * 0.15)) + " → 호텔이면 " + won(Math.round(t.p * HOTEL_RENT)) + " (건설비 " + won(Math.round(t.p * HOTEL_COST)) + ")" + "</small>" +
        (!bankHeld(i) && devilsAlive().some(function (P) { return P.cash >= price(i) + 30000; }) ? '<small class="tw-prewarn">⚡ 패스하면 돈 많은 악마가 경매 전에 정가로 바로 사 갈 수 있어요</small>' : "") +
        '<div class="tw-btns"><button class="primary" data-town="yes">살래요</button><button class="ghost" data-town="no">패스</button></div></div>';
    } else if (trading) {
      h += '<div class="tw-ask"><b>🤝 어느 땅을 사들일까요?</b><small>' + (tradable().length ? "반짝이는 악마의 땅을 탭하면 값을 제안할 수 있어요" : "거래할 수 있는 악마의 땅이 없어요 (호텔이 있는 땅은 안 팔아요)") + "</small>" +
        '<div class="tw-btns"><button class="ghost" data-town="tradeoff">그만할래요</button></div></div>';
    } else if (building) {
      var can = buildable(0);
      h += '<div class="tw-ask"><b>🏨 어디에 호텔을 지을까요?</b><small>' + (can.length ? "반짝이는 땅을 탭하면 호텔이 올라가요. 건설비 " + can.map(function (x) { return won(buildCost(x)); }).filter(function (v, n, a) { return a.indexOf(v) === n; }).join("/") : "같은 색 지역을 모두 사야 지을 수 있어요") + "</small>" +
        '<div class="tw-btns"><button class="ghost" data-town="buildoff">다 지었어요</button></div></div>';
    } else {
      var F = "⚀⚁⚂⚃⚄⚅", nb = buildable(0).length;
      h += '<div class="tw-roll"><span id="twdie" class="die' + (G.goldR != null && G.goldR === (G.myRolls || 0) ? " golden" : "") + '">' + (dice[0] ? diePair(dice[0], dice[1]) : dieSVG(5)) + "</span>" +
        (AUTO ? '<button class="primary autoon" data-town="autooff">⏸ 자동 멈추기</button>'
          : '<button class="primary" data-town="roll"' + (left && !busy ? "" : " disabled") + ">" + (busy ? "진행 중…" : "🎲 굴리기") + "</button>") +
        "</div>" + (!busy && !AUTO ? (SIMPLE() ? nextTipHTML() : riskHTML()) : '<div class="tw-feed">' + G.log.slice(0, 3).map(function (l) { return "<div><span>" + l[0] + "</span><p>" + esc(l[1]) + "</p></div>"; }).join("") + "</div>");
      LOW += (!AUTO && !busy ? '<div class="tw-acts">' +
          (left > 1 ? '<button class="act a-auto" data-town="autoon">🔁 자동</button>' : "") +
          (left > 1 ? '<button class="act a-abuy' + (LS.get("pp-town-autobuy") === "1" ? " on" : "") + '" data-town="autobuy">🛒 자동구매 ' + (LS.get("pp-town-autobuy") === "1" ? "ON" : "OFF") + "</button>" : "") +
          (tradable().length ? '<button class="act a-trade" data-town="trade">🤝 거래</button>' : "") +
          (nb ? '<button class="act a-build" data-town="build">🏨 호텔 <b>' + nb + "</b></button>" : "") +
          (Object.keys(G.own).some(function (x) { return G.own[x].by === 0; }) ? '<button class="act a-auc" data-town="auc">🔨 경매</button>' : "") +
          (freeLand(0).length ? '<button class="act a-mort" data-town="mort">🏦 저당</button>' : "") +
          (G.pl.some(function (p, k) { return k > 0 && !p.out && !knownType(p); }) ? '<button class="act a-mole" data-town="molepick">🐹 두더지</button>' : "") + "</div>" : "") +
        mortBarHTML() +
        (G.loan ? '<div class="loanbar' + (G.loan.left <= 3 ? " urgent" : "") + '">' + (G.loan.left <= 3 ? "⏰ 만기 " + G.loan.left + "턴! 원금 " + wonS(G.loan.p) + "원" + (me().cash < G.loan.p ? ", " + wonS(G.loan.p - me().cash) + "원 부족" : ", 준비 완료") : "🦈 대출 " + wonS(G.loan.p) + "원, 이자 매 턴 " + wonS(G.loan.p * (G.loan.r || LOAN_RATE)) + "원, " + G.loan.left + "턴 남음") + ' <button data-town="loanpay">갚기</button></div>' : "") +
        "";
    }
    LOW += (SIMPLE() ? "" : missionHTML()) + (G.tdep && G.tdep.amt && !G.over ? '<div class="depbar">🏦 정기예금 ' + wonS(G.tdep.amt) + "원, 만기까지 " + G.tdep.left + "라운드, 만기 " + wonS(Math.round(G.tdep.amt * 1.12)) + "원</div>" : "") + zeroBuffHTML() + itemsHTML() + (SIMPLE() ? "" : roundSumHTML());
    LOW += hyojaHTML() + tipsHTML();
    LOW += SIMPLE() && !busy ? turnDigestHTML() : '<div class="tw-log" role="log" aria-live="polite">' + G.log.slice(0, 5).map(function (l) { return "<div><span>" + l[0] + "</span>" + esc(l[1]) + "</div>"; }).join("") + "</div>";
    return h;
  }
  function recapHTML() {
    var b = G.base;
    if (!b) return "";
    var rs = rollStats(), z = rs.zero - b.zero, sv = Math.max(0, realSaved() - b.saved), n = (G.played || 0) - (b.played || 0), bits = [];
    if (z > 0) bits.push("무지출 " + z + "일");
    if (sv > 0) bits.push("아낀 돈 " + wonS(sv) + "원");
    bits.push("주사위 " + n + "번");
    return '<small class="tw-recap">이번 판 동안, ' + bits.join(", ") + "</small>";
  }
  function newsHTML() {
    var ev = todayEvent(), f = G.setup || G.over ? 1 : infl();
    return '<div class="tw-news"><span class="nb">📰 오늘의 동네 소식</span><b>' + ev.e + " " + ev.n + "</b><small>" + ev.d + "</small>" +
      (G.dis && G.dis.length && !G.setup ? G.dis.map(function (d) { return '<span class="dz' + (d.kind === "good" ? " gz" : "") + '">' + d.e + " " + d.region + (d.kind === "good" ? " 호재 " : " 복구 ") + d.left + "</span>"; }).join("") : "") +
      (f > 1.001 ? '<span class="infl" data-tip="주사위를 굴릴 때마다 이용료/청구서가 4%씩 올라요">📈 물가 ×' + f.toFixed(2) + "</span>" : "") + "</div>";
  }
  // 📜 토지 권리증: 내가 산 땅마다 작은 종이 한 장
  function deedHTML(i, big) {
    var t = TILES[i], o = G.own[i], q = G.mode === "quick" ? 1.5 : 1, full = o && groupFull(t.g, o.by);
    var land = Math.round(t.p * 0.15 * q / 100) * 100, mono = Math.round(t.p * 0.15 * MONO_MUL * q / 100) * 100, hotel = Math.round(t.p * HOTEL_RENT * q / 100) * 100;
    var cur = o ? (o.lv ? "h" : full ? "m" : "l") : "";
    function row(k, label, v) { return '<div class="dr' + (cur === k ? " now" : "") + (k === "h" ? " hot" : "") + '"><span>' + label + "</span><b>" + won(v) + "</b></div>"; }
    return '<div class="deed' + (big ? " big" : "") + (o && o.lv ? " hasH" : "") + '" style="--gc:' + GROUPS[t.g].c + '">' +
      '<div class="dh"><small>토 지 권 리 증</small><b>' + t.n + "</b><span>" + GROUPS[t.g].name + ", " + groupTiles(t.g).length + "칸</span></div>" +
      '<div class="db">' + (CUR_BOARD === "seoul" ? '<div class="dr"><span>아파트 평당</span><b>약 ' + pyLabel(t.py) + "</b></div>" : "") +
      '<div class="dr"><span>땅값</span><b>' + won(t.p) + '</b></div><i class="dl"></i>' +
      row("l", "땅 이용료", land) + row("m", "독점 이용료", mono) + row("h", "🏨 호텔 이용료", hotel) +
      '<div class="dr"><span>호텔 건설비</span><b>' + won(Math.round(t.p * HOTEL_COST)) + "</b></div></div>" +
      (infl() > 1.001 && !G.setup ? '<div class="dr" style="padding:0 9px"><span>📈 지금 물가</span><b>×' + infl().toFixed(2) + "</b></div>" : "") +
      (Math.abs(mkt(t.g) - 1) > 0.001 && !G.setup ? '<div class="dr" style="padding:0 9px"><span>📊 공시지가</span><b style="color:' + (mkt(t.g) > 1 ? "#c62828" : "#1565c0") + '">×' + mkt(t.g).toFixed(2) + "</b></div>" : "") +
      (o && o.by === 0 && !G.setup && (G.tin || {})[i] ? '<div class="dr droi"><span>💹 받은 임대, 수익률</span><b>' + wonS(G.tin[i]) + "원, " + roiOf(i) + "%</b></div>" : "") +
      '<div class="df"><span>티끌 타운 등기소</span><i class="stamp">등기</i></div>' +
      (o && o.lv ? '<i class="hstamp">🏨 호텔 영업 중</i>' : "") + "</div>";
  }
  // 📜➡️ 플레이어끼리 거래된 권리증: 왼쪽에서 작게 → 가운데로 떠오르며 커져 1.8초 → 오른쪽으로 작아지며 날아가요 (여러 장이면 한 장씩)
  var DF_Q = Promise.resolve(), DF_N = 0;
  function deedFly(i, from, to) {
    if (i == null || from === to) return DF_Q;
    DF_N++;
    DF_Q = DF_Q.then(function () { return deedFlyOne(+i, from, to); }).catch(function () {}).then(function () { DF_N = Math.max(0, DF_N - 1); });
    return DF_Q;
  }
  function dfWait() { return DF_N ? DF_Q : Promise.resolve(); }
  async function deedFlyOne(i, from, to) {
    if (!open || !TILES[i]) return;
    var A = G.pl[from], B = G.pl[to]; if (!A || !B) return;
    var el = document.createElement("div"); el.className = "dfly";
    el.innerHTML = '<div class="dfly-c"><div class="dfly-f"><div class="dfly-who"><span>' + A.e + " " + esc(A.id === "me" ? "나" : A.n) + '</span><i>➜</i><span>' + B.e + " " + esc(B.id === "me" ? "나" : B.n) + '</span></div><div class="dfly-d">' + deedHTML(i, true) + '<i class="dfly-sh"></i></div><b class="dfly-t">📜 권리증 이전</b></div></div>';
    document.body.appendChild(el);
    var c = el.querySelector(".dfly-c"), f = el.querySelector(".dfly-f"), sh = el.querySelector(".dfly-sh");
    var R = reduced(), anim = function (node, kf, o) { try { return node.animate(kf, Object.assign({ fill: "forwards" }, o)).finished.catch(function () {}); } catch (e) { return sleepReal(o.duration || 0); } };
    el.classList.add("in"); sfx("buy");
    // ① 왼쪽 아래에서 작게 → 포물선을 그리며 떠올라 가운데에서 살짝 크게 튀었다가 자리 잡아요
    await anim(c, R ? [{ opacity: 0 }, { opacity: 1 }] : [
      { transform: "translate(-58vw,14vh) scale(.24) rotate(-16deg)", opacity: 0, filter: "blur(2px)" },
      { transform: "translate(-30vw,-6vh) scale(.62) rotate(-8deg)", opacity: 1, filter: "blur(0)", offset: .45 },
      { transform: "translate(0,-3vh) scale(1.14) rotate(1.5deg)", opacity: 1, offset: .82 },
      { transform: "translate(0,-2vh) scale(1.08) rotate(0deg)", opacity: 1 }
    ], { duration: R ? 120 : 900, easing: "cubic-bezier(.22,.61,.36,1)" });
    // ② 가운데 1.8초: 둥실둥실 떠 있고 반짝임이 한 번 지나가요
    var fl = null; if (!R) { try { fl = f.animate([{ transform: "translateY(0) rotate(0)" }, { transform: "translateY(-7px) rotate(-1deg)" }, { transform: "translateY(0) rotate(.8deg)" }, { transform: "translateY(-4px) rotate(0)" }, { transform: "translateY(0) rotate(0)" }], { duration: 1800, easing: "ease-in-out" }); } catch (e) {} }
    if (!R) anim(sh, [{ transform: "translateX(-140%) skewX(-20deg)", opacity: 0 }, { opacity: .9, offset: .3 }, { transform: "translateX(240%) skewX(-20deg)", opacity: 0 }], { duration: 900, delay: 250, easing: "ease-in-out" });
    await sleepReal(1800);
    if (fl) try { fl.cancel(); } catch (e) {}
    // ③ 오른쪽 위로 살짝 떴다가 작아지며 포물선으로 날아가요
    el.classList.remove("in");
    await anim(c, R ? [{ opacity: 1 }, { opacity: 0 }] : [
      { transform: "translate(0,-2vh) scale(1.08) rotate(0deg)", opacity: 1 },
      { transform: "translate(4vw,-6vh) scale(1.02) rotate(3deg)", opacity: 1, offset: .18 },
      { transform: "translate(32vw,-4vh) scale(.6) rotate(9deg)", opacity: 1, offset: .58 },
      { transform: "translate(60vw,12vh) scale(.22) rotate(16deg)", opacity: 0, filter: "blur(2px)" }
    ], { duration: R ? 120 : 820, easing: "cubic-bezier(.55,.06,.68,.19)" });
    el.remove();
    if (DF_N <= 1) await sleepReal(120);
  }
  function deedPop(i) {
    if (DF_N > 0) return;   // 거래 권리증이 날아가는 중이면 획득 팝업은 생략
    var box = document.getElementById("twsay");
    if (!box || !open || reduced()) return;
    box.innerHTML = '<div class="deedpop">' + deedHTML(i, true) + "<b>📜 권리증 획득!</b></div>";
    var el = box.firstChild;
    setTimeout(function () { if (el.parentNode) el.remove(); }, 1900);
  }
  function portfolioHTML() {
    if (G.setup) return "";
    var mine = Object.keys(G.own).filter(function (i) { return G.own[i].by === 0; }).map(Number).sort(function (a, b) { return a - b; });
    var sum = mine.reduce(function (a, i) { return a + rent(i); }, 0), hotels = mine.filter(function (i) { return G.own[i].lv; }).length;
    return '<div class="tw-pf"><div class="pf-h">📜 내 토지 권리증 <small>' + (mine.length ? mine.length + "장" + (hotels ? ", 🏨 호텔 " + hotels + "곳" : "") + ", 악마가 걸리면 받는 이용료 합 " + wonS(sum) + "원" : "아직 권리증이 없어요. 빈 땅에 서면 살 수 있어요") + "</small></div>" +
      (mine.length ? '<div class="deeds">' + mine.map(function (i) { return deedHTML(i); }).join("") + '</div><div class="pf-note">권리증은 보기 전용이에요. 저당/급매는 돈이 모자랄 때 뜨는 메뉴에서 골라요</div>' : "") + "</div>";
  }
  function legendHTML() {
    if (SIMPLE()) return "";
    if (G.setup) return "";
    return '<div class="tw-legend">' + G.pl.map(function (p, k) {
      var n = Object.keys(G.own).filter(function (i) { return G.own[i].by === k; }).length;
      return '<span class="lg ' + (k ? "theirs" : "mine") + '" style="--oc:' + p.c + '"><i></i>' + p.e + " " + (k ? p.n : "내 땅") + " " + n + "</span>";
    }).join("") + "</div>";
  }
  // 🏛️ 명예의 전당: 지난 판 기록 (최근 30판, 기기에 저장)
  function hallGet() { try { return JSON.parse(LS.get("pp-town-hall") || "[]") || []; } catch (e) { return []; } }
  function hallAdd(win, rolls) {
    var g = G.gs || {}, h = hallGet(), head = "";
    try { head = paperData().H[0][0]; } catch (e) {}
    h.unshift({ d: TODAY, w: win ? 1 : 0, r: rolls, n: G.pl.length, tok: G.tok || "🐷", c: Math.max(0, me().cash), ho: g.hotels || 0, ri: g.rin || 0, hg: g.haggle || 0,
      dv: G.pl.slice(1).map(function (p) { return (p.mm ? "🐐 " : p.e + " ") + p.n; }), mm: G.pl.some(function (p) { return p.mm; }) ? 1 : 0, hd: head });
    LS.set("pp-town-hall", JSON.stringify(h.slice(0, 30)));
  }
  function hallHTML() {
    var h = hallGet(), w = h.filter(function (x) { return x.w; }), best = Number(LS.get("pp-town-beststreak") || 0);
    var fast = w.length ? Math.min.apply(null, w.map(function (x) { return x.r; })) : 0, rich = h.length ? Math.max.apply(null, h.map(function (x) { return x.c; })) : 0;
    var top = h.length ? Math.max.apply(null, h.map(function (x) { return x.ri; })) : 0;
    return '<div class="grab"></div><div class="title" style="font-size:20px">🏛️ 명예의 전당</div>' + (BOOT.demo ? '<p class="sub demonote">예시 데이터로 둘러보는 중이라 기록은 이 화면을 닫기 전까지만 남아요</p>' : "") +
      (h.length ? '<div class="mortinfo"><div><span>최근 ' + h.length + "판 전적</span><b>" + w.length + "승 " + (h.length - w.length) + "패, " + Math.round(w.length / h.length * 100) + "%</b></div>" +
        "<div><span>최고 연승</span><b>🔥 " + best + "연승</b></div><div><span>최단 승리</span><b>" + (fast ? "⚡ " + fast + "번 만에" : "—") + "</b></div><div><span>최고 자산, 최고 임대 수입</span><b>" + short(rich) + ", " + wonS(top) + "원</b></div></div>" +
        h.map(function (x) {
          return '<div class="hall' + (x.w ? " w" : " l") + (x.mm ? " mm" : "") + '"><div class="hall-t"><b>' + (x.w ? "🏆 승리" : "😵 패배") + "</b><span>" + esc(x.d) + ", " + x.n + "인전, 주사위 " + x.r + "번</span></div>" +
            (x.hd ? '<div class="hall-h">📰 ' + esc(x.hd) + "</div>" : "") +
            '<div class="hall-d">' + esc(x.tok) + " vs " + x.dv.map(esc).join(", ") + "</div>" +
            '<div class="hall-s">💰 남은 돈 ' + wonS(x.c) + "원, 🏨 " + x.ho + "채, 받은 이용료 " + wonS(x.ri) + "원" + (x.hg ? ", 🤏 흥정 " + wonS(x.hg) + "원" : "") + "</div></div>";
        }).join("")
        : '<p class="sub" style="text-align:center;margin:30px 0">아직 끝난 판이 없어요. 첫 판을 끝내면 여기에 기록돼요!</p>') +
      '<button class="ghost" data-town="moreclose" style="width:100%;margin-top:12px">닫기</button>';
  }
  // 📰 뉴스 도감: 지금까지 본 천재지변/호재를 모아요 (기기에 저장, 판이 바뀌어도 남아요)
  function dexGet() { try { return JSON.parse(LS.get("pp-town-dex") || "{}") || {}; } catch (e) { return {}; } }
  function dexAdd(id) {
    var d = dexGet(); if (d[id]) return;
    d[id] = TODAY; if (!BOOT.demo) LS.set("pp-town-dex", JSON.stringify(d));
    var n = Object.keys(d).length, all = DISASTERS.length + BOOMS.length;
    setTimeout(function () { toast("📰 뉴스 도감 새 기록! " + n + " / " + all); }, 2600);
    if (n >= 20) unlock("news20"); if (n >= all) unlock("newsall");
  }
  function dexHTML() {
    var d = dexGet(), all = DISASTERS.concat(BOOMS), n = all.filter(function (x) { return d[x.id]; }).length;
    function row(x) { var on = d[x.id]; return '<div class="dex' + (on ? " on " + x.kind : "") + '"><span>' + (on ? x.e : "❓") + "</span><div><b>" + (on ? esc(x.t) : "???") + "</b><small>" + (on ? esc(x.region) + ", " + on : (x.kind === "good" ? "아직 못 본 호재" : "아직 못 본 사건") + ", 📍 " + esc(x.region)) + "</small></div></div>"; }
    return '<div class="grab"></div><div class="title" style="font-size:20px">📰 뉴스 도감 <small style="font-size:14px;color:var(--text2)">' + n + " / " + all.length + "</small></div>" + (BOOT.demo ? '<p class="sub demonote">예시 데이터로 둘러보는 중이라 도감은 이 화면을 닫기 전까지만 남아요</p>' : "") +
      '<div class="dexbar"><i style="width:' + Math.round(n / all.length * 100) + '%"></i></div>' +
      '<div class="dex-h">🚨 천재지변, ' + DISASTERS.filter(function (x) { return d[x.id]; }).length + " / " + DISASTERS.length + "</div>" + DISASTERS.map(row).join("") +
      '<div class="dex-h">📈 호재, ' + BOOMS.filter(function (x) { return d[x.id]; }).length + " / " + BOOMS.length + "</div>" + BOOMS.map(row).join("") +
      '<button class="ghost" data-town="moreclose" style="width:100%;margin-top:12px">닫기</button>';
  }
  function shelfHTML() {
    var a = G.ach || {}, r = G.rec || {}, got = ACH.filter(function (x) { return a[x[0]]; }).length, recs = [];
    if (r.fastest) recs.push("⚡ 최단 승리 " + r.fastest + "번");
    if (r.bestRent) recs.push("💰 최고 이용료 " + wonS(r.bestRent) + "원");
    if (r.rentIn) recs.push("🪙 받은 이용료 " + wonS(r.rentIn) + "원");
    return '<div class="tw-shelf"><div class="pf-h">🏅 업적 <small>' + got + " / " + ACH.length + (recs.length ? ", " + recs.join(", ") : "") + '</small></div><div class="sh-grid">' +
      ACH.map(function (x) {
        return '<div class="sh' + (a[x[0]] ? " on" : "") + '" data-tip="' + esc(x[2] + ", " + x[3] + (a[x[0]] ? ", 달성 " + a[x[0]] : "")) + '"><span>' + x[1] + "</span><small>" + x[2] + "</small></div>";
      }).join("") + '</div><button class="dexbtn" data-town="dex">📰 뉴스 도감, ' + Object.keys(dexGet()).length + " / " + (DISASTERS.length + BOOMS.length) + " 모음</button>" + '<button class="dexbtn hallb" data-town="hall">🏛️ 명예의 전당, ' + hallGet().length + "판 기록</button></div>";
  }
  // 🎯 보드 가운데 내용이 넘쳐도 굴리기 버튼은 항상 보이게 살짝 스크롤해요
  function keepRollVisible() {
    var c = document.querySelector(".tw-center"), b = c && c.querySelector('[data-town="roll"],[data-town="autooff"]'); if (!b) return;
    var cr = c.getBoundingClientRect(), br = b.getBoundingClientRect();
    if (br.bottom > cr.bottom - 4 || br.top < cr.top) c.scrollTop += br.bottom - cr.bottom + 8;
  }
  function draw() {
    requestAnimationFrame(keepRollVisible);
    var root = document.getElementById("twbody");
    if (!root || !open) return;
    var tw0 = document.getElementById("town"); if (tw0 && tw0.dataset.tod !== tod()) tw0.dataset.tod = tod();
    var rs = rollStats();
    var bld3 = V3D && !G.setup ? Object.keys(G.own).filter(function (i) { return G.own[i].lv; }).map(function (i) { var p0 = rc(+i), ow = G.pl[G.own[i].by]; return '<div class="bld3" style="grid-row:' + p0[0] + ";grid-column:" + p0[1] + ";--oc:" + (ow ? ow.c : "#888") + '" aria-hidden="true"><i class="htl">' + hotelSVG(TILES[i].g) + "</i><b></b></div>"; }).join("") : "";
    var board = '<div class="tw-stage' + (V3D ? " on" : "") + '"><div class="tw-board' + (trading || building ? " picking" : "") + '" role="list" aria-label="티끌 타운 게임판">' + lampsHTML() + TILES.map(function (t, i) { return tileHTML(i); }).join("") + bld3 + meMarker() + '<div class="tw-center">' + panelHTML() + "</div></div></div>" + (LOW ? '<div class="tw-below">' + LOW + "</div>" : "");
    root.innerHTML = '<div class="tw-top"><button class="iconbtn" data-town="close" aria-label="닫기">' + XSVG + '</button><div><b>티끌 타운</b><small>' + (G.setup ? "새 판 준비, " + (G.wins || 0) + "승 " + (G.losses || 0) + "패" : (!G.over ? (roundsUsed() + 1) + "/" + roundLimit() + "라운드" + (roundsLeft() <= 5 ? '⏰' : "") + ", " : "") + (G.nd + 1) + "인전" + (G.daily ? " 🗓️도전" : G.mode === "quick" ? " ⚡" : "") + (CUR_BOARD !== "seoul" ? ", " + BOARDS[CUR_BOARD].e + BOARDS[CUR_BOARD].n : "") + ", " + WX[wx()][0] + (tod() === "night" ? "🌙" : "") + (G.rule ? ", " + RULES.filter(function (r) { return r.id === G.rule; }).map(function (r) { return r.e; })[0] : "")) + "</small></div>" +
      '<div class="tw-tb"><button class="iconbtn sndb" data-town="snd" aria-pressed="' + SND + '" aria-label="효과음">' + (SND ? "🔊" : "🔇") + "</button>" + '<button class="iconbtn fastb' + (FAST ? " on" : "") + '" data-town="fast" aria-pressed="' + FAST + '" aria-label="빨리 감기">⏩</button><button class="iconbtn v3db' + (V3D ? " on" : "") + '" data-town="v3d" aria-pressed="' + V3D + '" aria-label="3D 보기">3D</button><button class="iconbtn" data-town="help" aria-label="규칙">?</button></div></div>' + newsHTML() + board + legendHTML() +
      portfolioHTML() + shelfHTML() +
      (G.log.length > 5 ? '<details class="tw-more"><summary>지난 기록 보기</summary>' + G.log.slice(5).map(function (l) { return "<div><span>" + l[0] + "</span>" + esc(l[1]) + "</div>"; }).join("") + "</details>" : "") +
      '<button class="simpbtn" data-town="simple">🧩 간단 모드 ' + (SIMPLE() ? "켜짐, 핵심 규칙만" : "꺼짐, 모든 규칙") + " (눌러서 바꾸기)</button>" +
      '<div class="tw-ver">티끌 타운, 앱 버전 ' + APP_VER + "</div>";
    cashTick();
  }
  // 💸 현금 흐름 체감: 내 돈 숫자가 휘리릭 오르내리고, 동전이 날아가고, 연속 수입엔 콤보!
  var LAST_CASH = null, CASH_RAF = 0;
  function cashTick() {
    var M = me(); if (!M || G.setup) { LAST_CASH = null; return; }
    var el = document.querySelector(".tw-pl .pl:first-child .pm b"); if (!el) return;
    var to = M.cash, from = LAST_CASH == null ? to : LAST_CASH; LAST_CASH = to;
    if (from === to || reduced()) return;
    var chip = el.closest(".pl"); chip.classList.remove("cup", "cdn"); void chip.offsetWidth; chip.classList.add(to > from ? "cup" : "cdn");
    var d = document.createElement("i"); d.className = "cdelta " + (to > from ? "up" : "dn"); d.textContent = (to > from ? "+" : "−") + short(Math.abs(to - from));
    chip.appendChild(d); setTimeout(function () { d.remove(); }, 1300);
    var t0 = performance.now(), dur = Math.min(900, 300 + Math.abs(to - from) / 300);
    cancelAnimationFrame(CASH_RAF);
    (function f(now) {
      var k = Math.min(1, (now - t0) / dur), e = 1 - Math.pow(1 - k, 3), v = Math.round(from + (to - from) * e);
      var b = document.querySelector(".tw-pl .pl:first-child .pm b"); if (b) b.textContent = wonS(v) + "원";
      if (k < 1) CASH_RAF = requestAnimationFrame(f);
    })(t0);
  }
  // 💎 순자산 HUD: 지금 순자산, 지난 라운드 대비, 최근 흐름 미니 그래프
  function nwHUD() {
    if (G.setup || G.over || me().out) return "";
    var hs = (G.hist || []).map(function (r) { return r[0] || 0; }).slice(-15), now = netWorth(me());
    var pts = hs.length ? hs.slice() : [now]; if (busy || Math.abs(pts[pts.length - 1] - now) > 1) pts.push(now);
    var d = pts.length > 1 ? pts[pts.length - 1] - pts[pts.length - 2] : 0;
    var mx = Math.max.apply(null, pts.concat([1])), mn = Math.min.apply(null, pts), W = 90, H = 24;
    var line = pts.length > 1 ? pts.map(function (v, k) { return (k / (pts.length - 1) * W).toFixed(1) + "," + (H - 2 - (v - mn) / Math.max(1, mx - mn) * (H - 4)).toFixed(1); }).join(" ") : "";
    var up = pts.length > 1 && pts[pts.length - 1] >= pts[0];
    var power = Object.keys(G.own).filter(function (i) { return G.own[i].by === 0 && !mortOf(i); }).reduce(function (a, i) { return a + rent(+i); }, 0);
    setTimeout(function () { nwMilestone(now); }, 50);
    // 한 줄만: 🔥 연속 수입 > 🐷 저금통 > ⚡ 임대 파워 (보드 가운데가 넘쳐서 굴리기 버튼이 가려지지 않게)
    var extra = rushOn() ? '<small class="pw strk nwx">🏃 막판 러시, 모든 이용료 1.5배, ' + roundsLeft() + "라운드 남음</small>"
      : G.ghost && ghostAt() != null ? '<small class="pw nwx">👻 ' + G.ghostT + " " + wonS(ghostAt()) + "원, " + (now >= ghostAt() ? "내가 +" + short(now - ghostAt()) + " 앞섬" : "−" + short(ghostAt() - now) + " 뒤짐") + "</small>"
      : G.cb && G.cb.left > 0 ? '<small class="pw strk nwx">🔥 역전 찬스, 내 땅 이용료 2배, ' + G.cb.left + "라운드</small>"
      : G.strat ? '<small class="pw nwx">' + (G.strat === "atk" ? "⚔️ 공격 카드 대기, 다음 이용료 2배" : "🛡️ 방어 카드 대기, 다음 이용료 반값") + "</small>"
      : roundsLeft() <= 5 ? '<small class="pw strk nwx">⏰ 남은 라운드 ' + Math.max(0, roundsLeft()) + ", 순자산 1등이 승리</small>"
      : (G.inStreak || 0) >= 2 ? '<small class="pw strk nwx">🔥 수입 ' + G.inStreak + "라운드 연속" + (STREAK_BONUS[G.inStreak + 1] ? ", 다음 +" + short(STREAK_BONUS[G.inStreak + 1]) : "") + "</small>"
      : !SIMPLE() && potHint() ? potHint()
      : !SIMPLE() && power ? '<small class="pw nwx">⚡ 임대 파워 ' + wonS(power) + "원" + ((G.gs || {}).rin ? ", 🪙 누적 " + wonS(G.gs.rin) + "원" : "") + "</small>" : "";
    var RK = myRank();
    return '<div class="nwhud"><div class="nwm"><small>💎 순자산 <span class="rk' + (RK.r === 1 ? " r1" : "") + '">' + RK.r + "등</span>" + (RK.r > 1 ? ", 1등과 −" + short(RK.gap) : "") + "</small><b>" + short(now) + '원</b></div><div class="nwr">' +
      (d ? '<em class="' + (d > 0 ? "up" : "dn") + '">' + (d > 0 ? "▲ +" : "▼ −") + short(Math.abs(d)) + "</em>" : "") +
      (line ? '<svg viewBox="0 0 ' + W + " " + H + '" class="spark" preserveAspectRatio="none"><polyline points="' + line + '" fill="none" stroke="' + (up ? "#12a150" : "#e0453a") + '" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/></svg>' : "") + "</div>" + extra + "</div>";
  }
  function paydayFx() {
    setTimeout(function () { flyCoins(document.querySelector('[data-town-tile="0"]'), chipOf(0), 6, "💵"); }, 150);
    if (SND && !reduced()) { tone(1568, 0.06, "square", 0.07, 0.1); tone(2093, 0.25, "triangle", 0.12, 0.17); tone(150, 0.08, "square", 0.05, 0.1); }   // 금전등록기 "철컥-띵!"
  }
  // 🎉 순자산 돌파: 50만/100만/200만/500만 원을 처음 넘길 때마다 (판마다 한 번씩)
  var NW_MS = [500000, 1000000, 2000000, 5000000];
  function nwMilestone(now) {
    if (G.setup || G.over) return;
    if (G.nwMs == null) { var c0 = 0; while (c0 < NW_MS.length && now >= NW_MS[c0]) c0++; G.nwMs = c0; return; }   // 이미 넘은 건 조용히 (진행 중이던 판)
    var top = G.nwMs; while (top < NW_MS.length && now >= NW_MS[top]) top++;
    if (top > G.nwMs + 1) G.nwMs = top - 1;   // 한꺼번에 여러 단계를 넘으면 가장 높은 것만 축하해요
    while (G.nwMs < NW_MS.length && now >= NW_MS[G.nwMs]) {
      var m = NW_MS[G.nwMs]; G.nwMs++; if (m >= 5000000) LS.set("pp-town-nw5m", "1");
      log("🎉", "순자산 " + wonS(m) + "원 돌파!");
      (function (m) { setTimeout(function () { arcade(short(m) + " 돌파!", "💎 순자산 " + wonS(m) + "원을 넘었어요", "#5cf09a"); burst(["💎", "💰", "🎉", "✨"]); if (SND && !reduced()) [523, 659, 784, 1047, 1319].forEach(function (f, k) { tone(f, 0.14, "triangle", 0.11, k * 0.07); }); buzz([20, 30, 20, 30, 40]); }, 400); })(m);
      save();
    }
  }
  // 🐷 저금통 기대감: 금액, 한강공원까지 몇 칸, 다음 굴림에 걸릴 확률
  function potHint() {
    var pot = G.pot || 0; if (pot < 10000) return "";
    var rest = TILES.map(function (t, i) { return t.t === "rest" ? i : -1; }).filter(function (i) { return i >= 0; })[0];
    var dist = (rest - me().pos + N) % N, ways = [0, 0, 1, 2, 3, 4, 5, 6, 5, 4, 3, 2, 1][dist] || 0;
    return '<small class="pw pot nwx">🐷 저금통 ' + wonS(pot) + "원, " + restN() + " " + dist + "칸" + (ways ? ", 확률 <b>" + Math.round(ways / 36 * 100) + "%</b>" : "") + "</small>";
  }
  function chipOf(k) { return document.querySelectorAll(".tw-pl .pl")[k]; }
  function flyCoins(fromEl, toEl, n, emoji) {
    if (!fromEl || !toEl || reduced() || !open) return;
    var a = fromEl.getBoundingClientRect(), b = toEl.getBoundingClientRect();
    for (var j = 0; j < n; j++) (function (j) {
      var c = document.createElement("i"); c.className = "flycoin"; c.textContent = emoji || "🪙";
      c.style.left = (a.left + a.width / 2 + (Math.random() * 20 - 10)) + "px"; c.style.top = (a.top + a.height / 2 + (Math.random() * 20 - 10)) + "px";
      document.body.appendChild(c);
      setTimeout(function () {
        c.style.transform = "translate(" + (b.left + b.width / 2 - a.left - a.width / 2) + "px," + (b.top + b.height / 2 - a.top - a.height / 2) + "px) scale(.7)";
        c.style.opacity = "0.2";
      }, 30 + j * 70);
      setTimeout(function () { c.remove(); }, 900 + j * 70);
    })(j);
  }
  // 💰 수입 콤보: 한 라운드에 이용료를 연달아 받으면 소리가 점점 높아져요
  var COMBO = 0;
  var ROUND_IN = [];
  function rentIn(r, tileI, payerK) {
    COMBO++; ROUND_IN.push({ n: TILES[tileI].n, r: r, e: G.pl[payerK] ? G.pl[payerK].e : "" });
    var tEl = document.querySelector('[data-town-tile="' + tileI + '"]'); if (tEl && !reduced()) { tEl.classList.remove("cashflash"); void tEl.offsetWidth; tEl.classList.add("cashflash"); }
    var n = Math.min(8, 2 + Math.round(r / 15000));
    flyCoins(document.querySelector('[data-town-tile="' + tileI + '"]') || chipOf(payerK), chipOf(0), n, r >= 50000 ? "💰" : "🪙");
    if (SND && !reduced()) { var big = Math.min(6, 1 + Math.floor(r / 20000)); for (var j = 0; j < Math.max(big, Math.min(COMBO, 5)); j++) tone(880 * Math.pow(1.122, COMBO + j), 0.09, "triangle", 0.1, j * 0.055); }   // 금액이 클수록 띵띵 소리가 길어져요
    if (r >= 100000 && !reduced()) { var fl = document.createElement("div"); fl.className = "jflash"; document.body.appendChild(fl); setTimeout(function () { fl.remove(); }, 900); burst(["💰", "💎", "🪙", "✨"]); }
    if (COMBO >= 2) { arcade("COMBO x" + COMBO + "!", "이번 라운드 수입 연속 " + COMBO + "번", "#ffd54a"); buzz([15, 30, 15]); }
  }
  // 🧾 임대 수입 영수증: 라운드 동안 받은 이용료가 영수증으로 '지이익' 프린트돼요 (3초 뒤 저절로 사라져요)
  function receiptFx(list) {
    if (!open || reduced()) { if (list.length) toast("🧾 이번 라운드 임대 수입 +" + won(list.reduce(function (a, x) { return a + x.r; }, 0))); return; }
    var tot = list.reduce(function (a, x) { return a + x.r; }, 0), old = document.getElementById("rcpt"); if (old) old.remove();
    var d = document.createElement("div"); d.id = "rcpt";
    d.innerHTML = '<div class="rc-h">🧾 티끌 타운 임대 수입</div>' + list.map(function (x) { return '<div class="rc-r"><span>' + x.e + " " + esc(x.n) + '</span><b>+' + num(x.r) + "</b></div>"; }).join("") +
      '<div class="rc-t"><span>합계</span><b>+' + won(tot) + "</b></div>" + '<div class="rc-f">' + (list.length >= 2 ? "💰 콤보 " + list.length + "연속!" : "감사합니다. 또 오세요") + "</div>";
    document.body.appendChild(d);
    if (SND) for (var k = 0; k < list.length + 2; k++) tone(1200 + Math.random() * 200, 0.03, "square", 0.04, k * 0.09);   // 프린터 "지이익"
    setTimeout(function () { d.classList.add("bye"); }, 3200); setTimeout(function () { d.remove(); }, 3800);
    d.onclick = function () { d.remove(); };
  }
  // 🔥 수입 연속: 라운드마다 이용료를 받으면 기록이 이어지고, 3/5/8라운드에 보너스!
  var STREAK_BONUS = { 3: 10000, 5: 30000, 8: 60000 };
  function inStreakTick(got) {
    if (G.over || me().out) return;
    if (!got) { if ((G.inStreak || 0) >= 3) toast("💨 수입 연속 " + G.inStreak + "라운드에서 끊겼어요"); G.inStreak = 0; return; }
    G.inStreak = (G.inStreak || 0) + 1; G.bestStreak = Math.max(G.bestStreak || 0, G.inStreak);
    var b = STREAK_BONUS[G.inStreak];
    if (b) {
      me().cash += b; notify(b, "수입 연속 " + G.inStreak + "라운드 보너스");
      log("🔥", "수입 연속 " + G.inStreak + "라운드! 보너스 +" + won(b));
      setTimeout(function () { arcade("🔥 " + G.inStreak + "연속 수입!", "보너스 +" + wonS(b) + "원", "#ff9f43"); if (SND && !reduced()) [523, 659, 784, 1047, 1319, 1568].slice(0, 2 + G.inStreak / 2 | 0).forEach(function (f, j) { tone(f, 0.11, "square", 0.08, j * 0.06); }); buzz([20, 20, 20, 20, 50]); }, 1200);
    }
  }
  // 🐷 저금통 잭팟: 슬롯머신처럼 금액이 돌다가 '딱' 멈추고 돈이 쏟아져요
  function jackpotFx(pot) {
    var rest = TILES.map(function (t, i) { return t.t === "rest" ? i : -1; }).filter(function (i) { return i >= 0; })[0];
    setTimeout(function () { flyCoins(document.querySelector('[data-town-tile="' + rest + '"]'), chipOf(0), 10, "💰"); }, 200);
    buzz([30, 40, 30, 40, 80]); burst(["🐷", "💰", "🎉", "✨"]);
    if (reduced() || !open) { arcade("JACKPOT!", "🐷 저금통 +" + won(pot), "#ff9ec4"); return; }
    var d = document.createElement("div"); d.className = "jpot"; d.innerHTML = '<small>🐷 티끌 저금통</small><b>JACKPOT!</b><em id="jpv">0원</em>';
    document.body.appendChild(d);
    var t0 = performance.now(), dur = 1300, k0 = 0, el = d.querySelector("#jpv");
    (function f(now) {
      var k = Math.min(1, (now - t0) / dur), v = k < 1 ? Math.round(pot * (0.3 + Math.random() * 0.9) / 100) * 100 : pot;
      el.textContent = "+" + num(v) + "원";
      if (SND && k < 1 && ++k0 % 3 === 0) tone(600 + Math.random() * 900, 0.04, "square", 0.05);
      if (k < 1) requestAnimationFrame(f); else { d.classList.add("hit"); if (SND) [784, 988, 1175, 1568, 2093].forEach(function (fq, j) { tone(fq, 0.16, "triangle", 0.12, j * 0.08); }); setTimeout(function () { d.classList.add("bye"); }, 1300); setTimeout(function () { d.remove(); }, 1800); }
    })(t0);
  }
  function rentOut(r, ownerK) {
    var n = Math.min(8, 2 + Math.round(r / 15000));
    flyCoins(chipOf(0), chipOf(ownerK), n, r >= 50000 ? "💸" : "🪙");
  }
  function helpHTML() {
    return '<div class="grab"></div><div class="title" style="font-size:20px">티끌 타운 규칙</div><ol class="steps">' +
      "<li><b>나 🐷 + 악마 AI 2~3명</b>이 동네를 돌아요. 판마다 3인전/4인전을 골라요.</li>" +
      "<li>빈 땅에 서면 <b>땅을 살 수 있어요.</b> 다른 사람 땅에 서면 이용료를 내요.</li>" +
      "<li><b>같은 색 지역을 모두 사면</b> 🏨 버튼으로 <b>호텔</b>을 지을 수 있어요. 건설비는 <b>땅값의 2배</b>로 만만치 않아요.</li>" +
      "<li>이용료: 땅 = 땅값의 15% (같은 색 독점이면 1.2배), <b>🏨 호텔 = 땅값의 1.2배</b> (" + TILES[29].n + " 호텔은 " + won(Math.round(TILES[29].p * HOTEL_RENT)) + "!)</li>" +
      "<li><b>🧠 악마 실력</b> 내가 이길수록 0%에서 100%까지 올라가요. 돈은 똑같고, 땅/호텔/경매/연합 판단만 날카로워져요</li>" +
      "<li><b>🧾 유지비</b> 호텔 한 채마다 라운드마다 " + won(MAINT_FEE) + " (빈 땅은 0원), 악마도 똑같이 내요</li>" +
      "<li><b>🐷 내 자금</b>은 시작 25만(모두 같은 돈, 지난 판 승자만 +3만) + <b>실제로 아낀 돈</b>(위시에서 놓아준 물건, 카드 미션). <b>악마 자금</b>은 시작 20만 + <b>내가 실제로 쓴 생활비의 10%</b>를 나눠 가져요.</li>" +
      "<li><b>🏨 호텔</b>은 동네마다 모양이 달라요: 캡슐, 한옥 스테이, 부티크, 레지던스, 비즈니스, 스터디, 루프탑, 펜트하우스</li>" +
      "<li><b>🎲 더블</b> 나오면 +1만 원에 한 번 더 굴려요. 두 번 연속 더블이면 과속 소비로 🛒 감옥행!</li>" +
      "<li><b>🛒 감옥</b> 최대 두 턴. 더블이 나오면 탈출, 두 번째 턴이 지나면 무료 석방 (둘 다 다음 턴부터 이동). 보석금 " + won(JAIL_FEE) + "을 내면 바로 나가요 (저금통으로)</li>" +
      "<li><b>😰 조심</b> 경매에서 땅값보다 비싸게 산 악마는 그 판 내내 돈을 덜 써요</li>" +
      "<li><b>🎲 주사위</b>: 개수 제한 없이 언제든 굴려요. 한 번 굴리면 악마들도 한 번씩 움직여요. 더블이면 보너스 1만 원!</li>" +
      "<li>😈 악마는 판마다 성격 8가지 중에서 뽑히고 이름도 새로 지어져요(리볼빙신, 마통백작, 커피흡혈귀님…). 🛍️ 충동구매형은 웬만하면 사고, 💳 빚부터 쓰는 형은 돈이 없어도 사고, 🛵 티끌 새는 형은 핫플을 노리고 침착해요. 💎 허세형은 비싼 땅만 사고 호텔부터 짓고, 📈 FOMO형은 호재에 올인하고 피해 나면 던져요. 🎰 욜로형은 반은 그냥 지르고, 📺 구독 중독형은 매 턴 구독료가 새고, 🧾 가성비 착각형은 싼 땅만 줍줍해요.</li>" +
      "<li>🐐 <b>레어 악마 마스터마인드 회장</b>: 가끔(약 8%) 돈관리계의 GOAT가 나타나요. 매 턴 복리 이자를 받고, 빚을 지지 않고, 독점이 보이면 과감하게 사요. 파산시키면 업적 🐐 GOAT 격파! 한 번 우승하면 유유히 모습을 감추고, 다음 10판은 5% 확률로만 다시 나타나요.</li>" +
      "<li>🧠 <b>판매 심리</b>: 피해 지역/현금 바닥이면 팔고 싶어하고, 호재/독점/대장이면 안 팔려 해요. 심리에 따라 호가가 땅값의 0.6~2.4배로 바뀌고, 😰 급매나 🤑 웃돈 매입을 먼저 제안하러 오기도 해요.</li>" +
      "<li>⚡ <b>선매수</b>: 내가 살 돈이 있는데 패스하면 실력 있는 악마가 경매 전에 정가로 먼저 사 갈 수 있어요. 반대로 악마가 안 산 땅은 내가 <b>✊✌️🖐️ 가위바위보</b>로 도전해서, 이기면 경매 전에 정가로 먼저 사요 (비기면 다시, 세 번 비기거나 지면 경매로). 살 돈이 모자라서 못 산 땅은 선매수 없이 바로 경매로 가요</li>" +
      "<li>🔨 <b>경매 (비공개 봉투 입찰)</b>: 빈 땅에 서서 안 사면 경매가 열려요. 봉투를 내려면 참가비 3,000원(돌려받지 못하고 🐷 티끌 저금통으로)을 내요. 모두 봉투에 금액을 한 번만 적어 내고, 남이 얼마를 냈는지는 끝까지 몰라요. 마감 뒤 봉투를 작은 금액부터 한 장씩 열고, 가장 높게 쓴 사람이 자기 금액을 내고 가져가요. 내 땅도 🔨 버튼으로 경매에 붙일 수 있어요.</li>" +
      "<li>🦈 <b>샤크캐피탈</b>: 돈이 모자라면 턱시도 상어가 큰돈을 빌려줘요. 매 턴 이자 10%, 8턴 뒤 원금 상환. <b>한 판에 딱 한 번</b>만 빌릴 수 있어서 돌려막기는 안 돼요. 만기에 못 갚으면 <b>내 땅과 호텔을 전부</b> 반값에 강제 매각하고 연체료 30%까지 떼어 가요. 그래도 모자라면 파산!</li>" +
      "<li>🌗 <b>실제 시간</b>: 밤(19시~5시)엔 호텔에 불이 켜지고 호텔 이용료가 10% 야간 할증돼요. 이용료가 5만 원 넘게 오가면 화면이 쾅! 하루 한 번 악마가 내 진짜 지출을 보고 놀려요.</li>" +
      "<li>🏦 <b>저당 대출</b>: 내 땅을 담보로 악마에게 취득가의 50%를 빌릴 수 있어요(🏦 저당). 돈이 궁한 악마도 땅을 맡기고 나에게 빌리러 와요. 저당 잡힌 땅엔 누가 서도 이용료가 없고, 호텔/거래/경매도 안 돼요. 빌린 쪽이 파산하면 빌려준 쪽이 인수 수수료(취득가의 25%)를 내고 땅을 가져가요. 돈이 없으면 ⏳ 인수 대기로 두고 나중에 가져가도 돼요.</li>" +
      "<li>🚀 <b>커리어 카드</b>: 행운 카드로 더 큰 회사에 이직하면 월급 +150%, 연봉 협상 +30%, 성과급(월급 2번치)도 나와요.</li>" +
      "<li>📮 <b>재산세</b>: 10번 굴릴 때마다 모두 가진 땅값(시세 반영)의 2%를 세금으로 내요. 놀고 있는 땅이 많으면 부담돼요.</li>" +
      "<li>🏦 <b>정기예금</b>: 적금 은행 칸에 서면 현금의 20%나 40%를 6라운드 묶어 두고 12% 이자를 받을 수 있어요. 묶인 돈은 급해도 못 꺼내요.</li>" +
      "<li>🏗️ <b>청약 추첨</b>: 판 시작 때부터 3라운드마다 한 번, 주인 없는 빈 땅 하나가 시세의 70%에 분양돼요. 청약금 5천 원을 내고 넣으면 청약자 중 한 명이 추첨으로 당첨돼요. 청약금은 🐷 티끌 저금통으로 가요. 돈만 있으면 누구나(지난번 당첨자도) 넣을 수 있어요.</li>" +
      "<li>📜 <b>권리증 이전</b>: 플레이어끼리 땅이 거래되면 권리증이 왼쪽에서 떠올라 가운데에 1.8초 머문 뒤 새 주인 쪽(오른쪽)으로 날아가요. 여러 장이면 한 장씩 차례로.</li>" +
      "<li>📋 <b>판별 미션</b>: 판마다 미션 3개가 주어져요(땅 4곳, 독점, 호텔 2채, 흥정, 맞교환 등). 하나 이룰 때마다 🎲 20개, 셋 다 이루면 20개 더!</li>" +
      "<li>🔥 <b>무지출 버프</b>: 진짜로 무지출을 2일 이상 이어 가면 게임에서 내가 받는 이용료가 하루당 5%씩(최대 25%) 올라가요.</li>" +
      "<li>🎲 <b>출발 순서</b>: 새 판을 시작하면 모두 주사위 1개를 굴려 높은 숫자부터 출발해요. 같은 숫자가 나오면 그 사람들만 다시 굴려 순위를 정해요.</li>" +
      "<li>🔥 <b>수입 연속</b>: 라운드마다 이용료를 받으면 기록이 이어져요. 3라운드 +1만, 5라운드 +3만, 8라운드 +6만 원 보너스!</li>" +
      "<li>🌟 <b>황금 주사위</b>: 아주 가끔(4%) 주사위가 황금으로 빛나요. 그 라운드 동안 내가 받는 이용료가 1.5배!</li>" +
      "<li>🎒 <b>아이템</b>: 행운 카드로 🛡️ 이용료 면제권(2만 원 넘는 이용료를 자동으로 한 번 면제), 🚀 순간이동권(원하는 칸으로), 💵 월급 가불권을 얻어 최대 3개까지 보관해요.</li>" +
      "<li>😇 <b>역전 장치</b>: 순자산이 1등 악마의 45% 아래로 밀리면 한 판에 한 번 엔젤 투자자가 지분 투자를 제안해요(빚이 아니라 8라운드 동안 받는 이용료 30%를 나눠요). 2연패 이상이면 다음 판 처음 5라운드 동안 내는 이용료가 25% 할인돼요.</li>" +
      "<li>📊 <b>공시지가</b>: 8번 굴릴 때마다 동네별 시세가 −12%~+15% 움직여요(호재/재난 동네는 더 크게). 빈 땅 값과 이용료에 반영되고, 칸 이름 옆 ▲▼로 보여요.</li>" +
      "<li>🃏 <b>판 규칙 카드</b>: 판을 시작할 때 엎어 둔 카드 3장 중 1장을 골라요. 월급 두 배, 건설 붐, 화끈한 판(이용료 1.5배), 땅 바겐세일, 더블 잭팟, 번개 호텔 등 그 판 내내 적용돼요.</li>" +
      "<li>🧩 <b>간단 모드</b>(기본): 땅 사기 → 이용료 → 호텔과 청약(3라운드마다)/경매/행운 카드/천재지변만 남기고, 공시지가/재산세/정기예금/엔젤/미션/아이템/저당 요청/맞교환 신청/호텔 유지비는 꺼요. 악마 성격도 처음부터 보여요. 화면 맨 아래 버튼으로 끄면 모든 규칙이 켜져요.</li>" +
      "<li>🪜 <b>난이도 단계</b>: 🌱 새싹 → 🐣 견습 → 🔨 숙련 → ⚔️ 고수 → 👑 달인 → 🐉 전설. 이기면 오르고 지면 조금 내려가요(점수 = 승 − 패×0.5). 단계가 오르면 악마가 영리해지고(땅은 모두 맨손으로 시작해요), 달인부터는 악마 땅 이용료 +10%, 전설에선 🐐 마스터마인드가 꼭 나와요. 악마들은 회장님께 몰아드리는 게 행동 강령이라, 회장님 동네의 마지막 한 칸은 땅값 30%에 회장님께 바쳐요.</li>" +
      "<li>🕵️ <b>성격 단서</b>: 악마가 성격다운 행동(허세형이 비싼 땅만 산다든지)을 세 번쯤 하면 \'○○형 같아요\' 추측이 떠요. 확실히 알려면 두더지에게!</li>" +
      "<li>🐹 <b>두더지 흥신소</b>: 악마의 성격은 처음엔 몰라요(❓). 🐹 두더지 버튼이나 악마 프로필에서 물어보면 두더지가 500~5,000원 청구서를 내밀어요. 지불하면 사인하고 성격을 알려 줘요. 🐐 마스터마인드는 원래 티가 나요.</li>" +
      "<li>🔄 <b>땅 맞교환</b>: 🤝 거래에서 악마 땅을 고른 뒤 내 땅을 골라 맞바꾸자고 할 수 있어요. 모자라면 돈을 얹고, 악마가 \'조금 더 얹으면\' 하고 역제안도 해요. 악마가 먼저 맞교환을 신청하기도 하고, 악마끼리 서로 독점이 되게 바꾸기도 해요. 상대에게 독점을 만들어 주는 땅은 비싸게 쳐요.</li>" +
      "<li>🤏 <b>급매 흥정</b>: 급매 제안에 '조금 더 싸게 해주면 살지도?'를 누르면 악마의 짜증이 올라요. 돈이 급할수록 더 많이 깎아 주지만, 짜증이 가득 차면 제안을 거둬들여요. 짜증은 매 턴 조금씩 풀리지만, 남아 있는 동안엔 이름 옆에 😤/😡가 뜨고 땅 거래 호가를 최대 40% 올려요. 😡 상태면 급매 제안도 안 와요. 흥정 없이 바로 받아 주면 기분이 풀려요.</li>" +
      "<li>🤡 <b>직접 값 부르기</b>: 거래할 때 금액을 직접 부를 수 있어요. 호가의 절반도 안 되면 불쾌해서 5라운드 동안 거래를 끊고, 1.8배 넘게 부르면 호구로 봐서 앞으로 호가가 올라요.</li>" +
      "<li>🏷️ <b>부도 매물</b>: 누가 파산하면 그 땅과 호텔이 그대로 원래 가치의 40% 헐값으로 시장에 나와요. 그 칸에 착지하면 건물째 인수할 수 있어요!</li>" +
      "<li>🏪 <b>악마 부동산 시장</b>: 급매로 나온 땅은 다른 악마가 먼저 채가기도 해요. 같은 지역 땅이 없어도 누구나 살 수 있고, 같은 지역이라고 우선권은 없어요. 좋은 급매는 빨리 잡으세요!</li>" +
      "<li>🤝 <b>땅 거래</b>: 호텔이 없는 악마의 땅은 웃돈(1.5/2/3배)을 주고 사들일 수 있어요. 같은 색을 완성시키는 땅은 악마가 1.6배 더 불러요. 😈 할부귀신은 싸게, 👺 배달마왕은 아끼는 지역을 비싸게 팔아요.</li>" +
      "<li>👿 <b>악마 연합</b>: 악마 하나가 파산하면 남은 악마들이 가장 부자인 악마를 👑 대장으로 뽑아 몰아줘요. 부하는 돈의 15%와 대장 지역의 땅을 바치고, 악마끼리는 이용료가 공짜예요. 대장을 먼저 노려요!</li>" +
      "<li>📈 <b>호재 특보</b>: 메가시티 발표, 기업 주가 폭등, 촬영지 열풍, 플래그십 오픈, 국제 행사, 새 지하철, 학원가 확장! 2~5라운드 동안 빈 땅 시세 +40%, 이용료 1.5배, 땅 주인은 매 라운드 개발 수익(땅값 5%, 호텔 12%)을 받아요.</li>" +
      "<li>🚨 <b>천재지변 속보</b>: 판이 길어질수록 홍수/화재/태풍/싱크홀/정전/지진/폭염이 터져요. 피해 지역은 2~5라운드 동안 빈 땅 시세 −30%, 땅 주인은 매 라운드 복구비(땅값 8%, 호텔 20%)를 내고, 악마 주인은 땅을 싸게 내놔요. 복구 중인 땅에 걸리면 이용료가 굴린 수 × 5% 할인돼요.</li>" +
      "<li>📈 <b>물가 상승</b>: 주사위를 굴릴 때마다 이용료/청구서가 4%씩 올라요. 숨만 쉬어도 돈 나가는 세상! 그래서 판이 꼭 끝나요.</li>" +
      "<li>📰 오늘의 동네 소식이 날마다 규칙 하나를 바꿔요. 🍀 행운 카드, 🧾 카드값 청구서, 🌙 새벽 쇼핑, 🛒 감옥, 🏦 적금 은행, 💵 월급날(+2만)</li>" +
      "<li>판 길이는 🗓️ 보통(하루 이틀)과 ⚡ 빠른 판(한나절, 이용료 1.5배, 시작은 똑같이 20만) 중에 골라요. 위의 ⏩ 버튼으로 악마 차례를 빨리 감을 수 있어요.</li>" +
      "<li>돈이 모자라면 건물 → 땅 순서로 반값에 팔려요. <b>악마를 모두 파산시키면 승리!</b> 이길 때마다 악마들이 한 단계 강해져요.</li></ol>" +
      '<div class="hint">게임 돈은 진짜 돈이 아니에요. 게임 기록은 이 기기에만 저장돼요.</div>' +
      '<button class="primary" data-town="helpclose" style="margin-top:14px">알겠어요</button>';
  }

  // 🎲 주사위 더 받기
  var RESIST = [["☕", "커피", 4500], ["🍰", "디저트", 6000], ["🛵", "배달 음식", 20000], ["🚕", "택시", 12000], ["🛍️", "충동 쇼핑", 30000], ["🍺", "술자리 2차", 25000]];
  function coinInfo() { try { return coinStats(challenge(ENTRIES, TODAY, SET.exclude)); } catch (e) { return { avail: 0 }; } }
  var FEE = 3000, FEE_DICE = 100, FEE_NEXT = 0, FEE_GID = "";
  function feeTotal() { try { return typeof ledgerTotal === "function" ? ledgerTotal("town") : Number(LS.get("pp-town-fee") || 0); } catch (e) { return 0; } }
  // 🐷 게임비 저금통: 3만 원(10판)마다 목표 달성 보너스
  var FEE_GOAL = 30000, FEE_BONUS = 50;
  function feeJar(tot) {
    var n = Math.floor(tot / FEE_GOAL), inG = tot - n * FEE_GOAL;
    return '<div class="feejar"><div class="fj-h"><span>🐷 게임비 저금통, ' + won(tot) + (n ? ", 🏅 " + n + "번 채움" : "") + "</span><b>" + won(inG) + " / " + won(FEE_GOAL) + '</b></div><div class="fj-bar"><i style="width:' + Math.round(inG / FEE_GOAL * 100) + '%"></i></div><small>' + won(FEE_GOAL) + "을 채울 때마다 보너스 🎲 " + FEE_BONUS + "개</small></div>";
  }
  function feeHTML(big) {
    var tot = feeTotal();
    var fld = typeof amtFieldHTML === "function" ? amtFieldHTML("feeamt", FEE, "실제로 넣은 금액 (기본 " + won(FEE) + ")", [FEE, 5000, 10000]) : "";
    return '<div class="feebox' + (big ? " big" : "") + '"><div class="fee-e">🐷</div><div><b>게임비를 내 저금통에 입금하기</b>' +
      "<small>실제로 내 저축 통장(또는 저금통)에 넣은 금액을 적고 눌러 주세요. 더 넣어도 돼요</small></div></div>" + fld +
      '<button class="primary feepaybtn" data-town="feepaid">입금했어요</button>' + (tot ? feeJar(tot) : "");
  }
  function payFee(amt) {
    amt = Math.max(0, Math.round(+amt || FEE));
    // 같은 판(입장권)으로는 한 번만, 입장권 없이 더보기에서 낼 때는 1.5초 안 두 번 누름을 막아요
    var gid = FEE_GID || ("x" + Date.now().toString(36)), L0 = ledgerLoad(), last = L0.entries.filter(function (e) { return e.src === "town"; }).pop();
    if (!FEE_GID && last && Date.now() - last.ts < 1500) return;
    var added = ledgerAdd({ src: "town", amt: amt, gid: gid, desc: "티끌 타운 게임비 (새 판 입장료)", key: "town-" + gid });
    if (!added) return;
    var tot = feeTotal();
    LS.set("pp-town-feeask", TODAY);
    log("🐷", "게임비 " + won(amt) + " 저금 완료 (게임비 저금 합계 " + won(tot) + ")");
    if (Math.floor(tot / FEE_GOAL) > Math.floor((tot - amt) / FEE_GOAL)) {
      log("🏅", "게임비 저금통 " + won(tot) + " 달성!");
      setTimeout(function () { toast("🏅 게임비 저금 " + won(tot) + " 달성! 워터탱크에 들어가요"); burst(["🏅", "🐷", "💰", "🎉"]); }, 1600);
    }
    toast("🐷 " + won(amt) + " 저금 고마워요! 지금까지 " + won(tot));
    sfx("coin"); burst(["🐷", "💰"]); save(); draw();
  }
  function moreHTML() {
    var rs = rollStats(), att = G.att === TODAY, rc = (G.resist || {})[TODAY] || 0, ci = coinInfo(), cg = chargeTick();
    var h = '<div class="grab"></div><div class="title" style="font-size:20px">🎲 주사위 더 받기</div>' + (typeof saveOn === "function" && !saveOn() ? '<div class="feebox"><div class="fee-e">🐷</div><div><b>입장 저축 쉬는 중</b><small>저축 기능이 꺼져 있어요. 설정 → 저축 기능 관리에서 다시 켤 수 있어요</small></div></div>' : feeHTML()) +
      '<div class="mr"><span class="me2">🔋</span><div><b>자동 충전 ' + cg.n + " / " + CHARGE_MAX + "</b><small>1시간마다 " + CHARGE_PER + "개씩 차요" + (cg.n < CHARGE_MAX ? ", 다음 충전까지 " + chargeLeftMin() + "분" : ", 가득 찼어요") + "</small></div></div>" +
      '<div class="mr"><span class="me2">📅</span><div><b>오늘 출석</b><small>하루 한 번 티끌 타운에 들어오면 🎲' + BOOST + '</small></div><button class="mb" data-town="att"' + (att ? " disabled" : "") + ">" + (att ? "받았어요" : "받기") + "</button></div>" +
      '<div class="mr"><span class="me2">🪙</span><div><b>아아 코인 교환</b><small>코인 1개 → 🎲' + 3 * BOOST + ', 지금 코인 ' + (ci.avail || 0) + "개</small></div><button class=\"mb\" data-town=\"coin\"" + (ci.avail ? "" : " disabled") + ">교환</button></div>" +
      '<div class="mr col"><div class="mrh"><span class="me2">🙅</span><div><b>참기 버튼</b><small>사고 싶었던 걸 참았다면 🎲' + BOOST + ' + 그 금액만큼 게임 자금, 오늘 ' + rc + " / 3</small></div></div>" +
      '<div class="rgrid">' + RESIST.map(function (r, k) { return '<button data-town="rs' + k + '"' + (rc >= 3 ? " disabled" : "") + "><span>" + r[0] + "</span>" + r[1] + "<small>" + wonS(r[2]) + "원</small></button>"; }).join("") +
      '<button data-town="rsx"' + (rc >= 3 ? " disabled" : "") + "><span>✍️</span>직접 입력<small>금액 쓰기</small></button></div></div>" +
      '<div class="mr"><span class="me2">📒</span><div><b>기록으로 번 주사위</b><small>무지출 ' + rs.zero + "일 ×20, 만 원 이하 " + rs.small + "일 ×10, 예산 지킨 날 " + rs.kept + "일 ×10" + (SET.budget ? "" : " (예산을 정하면 받아요)") + ", 시작 보너스 " + STARTER_ROLLS + "</small></div></div>" +
      '<button class="primary" data-town="moreclose" style="margin-top:12px">닫기</button>';
    return h;
  }
  function openMore() {
    var sh = document.getElementById("sheet"); if (!sh) return;
    sh.onclick = null; sh.innerHTML = moreHTML(); document.body.classList.add("sheet-open");
  }
  function gainExtra(n, why, cash, label) {
    G.extra = (G.extra || 0) + n;
    if (cash && !G.setup && !G.over) { me().cash += cash; notify(cash, label); }
    log("🎲", why + ", 주사위 +" + n);
    toast("🎲 주사위 +" + n + ", " + why);
    buzz(20); burst(["🎲", "✨"]);
    save(); draw();
    if (document.body.classList.contains("sheet-open")) openMore();
  }
  function resist(amt, what) {
    G.resist = G.resist || {};
    if ((G.resist[TODAY] || 0) >= 3) { toast("참기 버튼은 하루 3번까지예요"); return; }
    G.resist[TODAY] = (G.resist[TODAY] || 0) + 1;
    Object.keys(G.resist).forEach(function (k) { if (k < addDays(TODAY, -30)) delete G.resist[k]; });
    rec("resisted", amt);
    gainExtra(BOOST, what + " 참기 성공 (" + won(amt) + ")", amt, what + " - 참아서 아낀 돈");
  }

  // 🤝 땅 거래: 악마의 땅(호텔 없는 곳)을 웃돈 주고 사기
  var trading = false;
  var DEAL_YES = ["콜! 돈 앞에 장사 없지", "이 정도면 팔지 😏", "좋아, 대신 후회하지 마", "현금이 최고야!", "거래 성사! 🤝"];
  var DEAL_NO = ["장난해? 😤", "그 돈으론 어림없어", "더 불러 봐", "내 땅은 비싸다고", "흥, 안 팔아!"];
  function tradable() {
    return Object.keys(G.own).map(Number).filter(function (i) { var o = G.own[i]; return o.by > 0 && !o.lv && !mortOf(i) && G.pl[o.by] && !G.pl[o.by].out && !(G.ban && G.ban[o.by] > (G.played || 0)); });
  }
  // 악마가 부르는 값: 땅값 × 1.6, 내 독점을 완성시키면 ×2, 자기 독점이 깨지면 ×1.5, 성격 반영
  // 🧠 판매 심리 (0~1): 높을수록 팔고 싶어해요
  function sellMood(owner, i) {
    var t = TILES[i], dd = devilDef(owner), d = 0.3, k = pi(owner), why = [];
    var nw = disOn(t.g);
    if (nw && nw.kind === "bad") { d += 0.4; why.push(nw.e + " 피해 복구비 부담"); }
    if (nw && nw.kind === "good") { d -= 0.35; why.push(nw.e + " 호재로 버티기"); }
    if (owner.cash < 50000) { d += 0.3; why.push("💸 현금 바닥"); } else if (owner.cash > 500000) { d -= 0.15; why.push("💰 현금 넉넉"); }
    if (groupFull(t.g, k)) { d -= 0.3; why.push("🎨 독점 중"); }
    if (allyLeader() === owner) { d -= 0.2; why.push("👑 대장은 모아요"); }
    if (dd && dd.sellAdd) { d += dd.sellAdd; why.push(dd.sellAdd > 0 ? "😈 급한 성격" : "🐐 GOAT는 쉽게 안 팔아요"); }
    if (dd && dd.boom && nw && nw.kind === "bad") { d += 0.3; why.push("📉 FOMO 공포 매도"); }
    if (owner.loan) { var ds = desperation(owner); d += ds * 0.6; why.push(ds > 0.4 ? "🦈 빚 독촉에 쫓기는 중 (" + owner.loan.left + "턴 남음)" : "🦈 빚 있지만 침착"); }
    if (dd && dd.fav && dd.fav.indexOf(t.g) >= 0) { d -= 0.2; why.push("💛 아끼는 지역"); }
    d = Math.max(0, Math.min(1, d));
    var label = d >= 0.65 ? "😰 급매 원함" : d >= 0.45 ? "🙂 팔 생각 있음" : d >= 0.25 ? "😐 글쎄…" : "🤑 절대 안 팔아";
    return { d: d, label: label, why: why };
  }
  // 악마가 부르는 값: 심리에 따라 땅값의 0.6~2.4배, 내 독점을 완성시키면 ×1.6
  function askPrice(i) {
    var t = TILES[i], o = G.own[i], ow = G.pl[o.by], m = sellMood(ow, i), k = 2.4 - 1.8 * m.d;
    var completesMine = groupTiles(t.g).every(function (x) { return x === i || (G.own[x] && G.own[x].by === 0); });
    if (completesMine) k *= 1.6;
    k *= 1 + (G.hogu || 0) * 0.1;
    // 😤 흥정으로 짜증이 남아 있으면 나한테는 값을 더 불러요 (최대 +40%)
    if (ow.mm) { k *= 1.5; m.why = m.why.concat(["🐐 인간에겐 박하네 (+50%)"]); }
    var ir = ow.irr || 0; if (ir >= 20) { k *= 1 + ir / 250; m.why = m.why.concat(["😤 아까 흥정 때문에 짜증 (+" + Math.round(ir / 2.5) + "%)"]); }
    return { price: Math.round(t.p * k / 1000) * 1000, completes: completesMine, mood: m };
  }
  // 📨 악마가 먼저 찾아오는 제안: 😰 급매(내가 싸게 사기) 또는 🤑 웃돈 매입(내 땅을 비싸게 팔기)
  // 제안 창을 내려서 닫아도 답을 기다리는 동안은 "다시 보기" 버튼으로 언제든 다시 열 수 있어요
  var OFFER_HTML = null, OFFER_ASK = 0;
  function reopenOffer() {
    var sh = document.getElementById("sheet"); if (!sh || !OFFER_HTML) return;
    sh.onclick = null; sh.innerHTML = OFFER_HTML; document.body.classList.add("sheet-open");
  }
  try {
    new MutationObserver(function () { if (offerSheet._done && open && !document.body.classList.contains("sheet-open")) draw(); })
      .observe(document.body, { attributes: true, attributeFilter: ["class"] });
  } catch (e) {}
  function offerCool() { return (G.myRolls || 0) < (G.offerNext || 0); }
  function offerSheet(html) {
    html = josa(html);
    G.offerNext = (G.myRolls || 0) + (SIMPLE() ? 6 : 3);   // 🧘 악마 제안은 내 굴림 3번에 한 번까지만 (진행 방해 줄이기)
    try { if (typeof hideTip === "function") hideTip(); } catch (e) {}
    return new Promise(function (resolve) {
      var sh = document.getElementById("sheet"); if (!sh || !open) { resolve(false); return; }
      OFFER_HTML = html;
      sh.onclick = null; sh.innerHTML = html; document.body.classList.add("sheet-open");
      var wasAuto = AUTO; AUTO = false;
      offerSheet._done = function (yes) { offerSheet._done = null; OFFER_HTML = null; document.body.classList.remove("sheet-open"); AUTO = wasAuto; draw(); resolve(yes); };
    });
  }
  // 🏪 악마끼리의 부동산 시장: 급매 땅을 다른 악마가 먼저 채가요 (지역 보유 조건/우선권 없음)
  function devilMarket(live) {
    if (live.length < 2) return false;
    var cands = [];
    live.forEach(function (S) {
      Object.keys(G.own).forEach(function (i) {
        i = +i; var o = G.own[i]; if (o.by !== pi(S) || o.lv || mortOf(i)) return;
        var m = sellMood(S, i); if (m.d < 0.65) return;
        live.forEach(function (B) {
          if (B === S) return;
          var gain = groupTiles(TILES[i].g).filter(function (x) { return G.own[x] && G.own[x].by === pi(B); }).length;
          var pr = Math.round(TILES[i].p * (1 - 0.3 * Math.min(1, (m.d - 0.65) / 0.35)) / 1000) * 1000;
          // 📌 같은 지역 땅이 없어도 누구나 살 수 있어요 (지역 보유 조건 없음, 몰아주기 방지)
          if (B.cash >= pr + 60000) cands.push({ S: S, B: B, i: i, pr: pr, gain: gain, r: Math.random() });
        });
      });
    });
    if (!cands.length) return false;
    var c = cands.sort(function (a, b) { return a.r - b.r; })[0], t = TILES[c.i];   // 같은 지역 우선권 없이 무작위
    c.B.cash -= c.pr; c.S.cash += c.pr; G.own[c.i] = { by: pi(c.B), lv: 0 }; deedFly(c.i, pi(c.S), pi(c.B));
    log("🏪", nm(c.B) + "이 " + nm(c.S) + "의 " + t.n + " 급매를 " + won(c.pr) + "에 채갔어요" + (groupFull(t.g, pi(c.B)) ? ", " + GROUPS[t.g].name + " 독점!" : ""));
    toast("🏪 " + c.B.e + " " + c.B.n + "이 " + t.n + " 급매를 먼저 채갔어요");
    sayText(c.B, ["이건 내가 먹는다", "급매는 빨리 줍는 놈이 임자", "땡큐~ 싸게 잘 샀다", "독점 완성 가즈아"][Math.floor(Math.random() * 4)]);
    return true;
  }

  async function proactiveOffer() {
    var M = me(), live = G.pl.filter(function (p, k) { return k > 0 && !p.out; });
    // 악마끼리 시장이 먼저 열릴 때도 있어요 (내가 망설이면 뺏겨요)
    if (!SIMPLE() && Math.random() < 0.3 && devilMarket(live)) { save(); draw(); await sleep(900); }
    if (offerCool()) return;
    if (SIMPLE() && Math.random() < 0.5) return;   // 간단 모드: 악마 제안은 가끔만
    // 0) 🦅 빚에 쫓기는 나를 노리는 헐값 매입: 만기가 3턴 안이고 원금이 모자라면 악마가 내 땅을 싸게 사겠다고 와요
    var LN = G.loan;
    if (LN && LN.left <= 3 && M.cash < LN.p && Math.random() < 0.55) {
      var myL = freeLand(0);
      var vult = live.slice().sort(function (a, b) { return b.cash - a.cash; })[0];
      if (myL.length && vult) {
        var vi = myL.sort(function (a, b) { return (groupTiles(TILES[b].g).some(function (x) { return G.own[x] && G.own[x].by === pi(vult); }) ? 1 : 0) - (groupTiles(TILES[a].g).some(function (x) { return G.own[x] && G.own[x].by === pi(vult); }) ? 1 : 0) || TILES[b].p - TILES[a].p; })[0];
        var vt = TILES[vi], vlv = G.own[vi].lv || 0, val = vt.p * (1 + vlv * HOTEL_COST), vbid = Math.round(val * (0.6 + Math.random() * 0.15) / 1000) * 1000;
        if (vult.cash >= vbid + 30000) {
          sayText(vult, ["상어한테 쫓기지? 내가 사 줄게 ㅎㅎ", "급하잖아~ 싸게 넘겨", "빚 갚아야지? 도와줄게"][Math.floor(Math.random() * 3)]);
          var vy = await offerSheet('<div class="grab"></div><div class="title" style="font-size:20px">🦅 ' + nm(vult) + "의 헐값 매입 제안</div>" +
            '<div class="trade-deed">' + deedHTML(vi) + "</div>" +
            '<div class="sub" style="text-align:center;margin:6px 0 4px">⏰ 대출 만기 ' + LN.left + "턴, 원금까지 " + won(LN.p - M.cash) + " 부족, 악마가 내 사정을 눈치챘어요</div>" +
            '<div class="offer-big"><span>가치 ' + won(val) + '</span><b>' + won(vbid) + "</b><small>" + Math.round((1 - vbid / val) * 100) + "% 후려침" + (vlv ? ", 호텔 포함" : "") + "</small></div>" +
            '<div class="tw-btns"><button class="primary" data-town="pofy">팔래요</button><button class="ghost" data-town="pofn">버틸래요</button></div>');
          if (vy === true && G.own[vi] && G.own[vi].by === 0 && !vult.out) {
            vult.cash -= vbid; M.cash += vbid; G.own[vi] = { by: pi(vult), lv: vlv }; deedFly(vi, 0, pi(vult));
            notify(vbid, vt.n + " - 헐값 매각"); log("🦅", vt.n + "을 " + nm(vult) + "에게 " + won(vbid) + "에 넘겼어요. 빚 때문에…");
          } else log("💪", nm(vult) + "의 헐값 매입을 거절하고 버텨요");
          save(); draw(); return;
        }
      }
    }
    // 1) 급매: 심리가 높은 악마가 땅을 싸게 내놔요
    var sells = [];
    live.forEach(function (P) {
      Object.keys(G.own).forEach(function (i) {
        i = +i; var o = G.own[i];
        if (o.by !== pi(P) || o.lv || mortOf(i)) return;
        var m = sellMood(P, i); if (!P.mm && m.d >= 0.65 && (P.irr || 0) < 70) sells.push({ P: P, i: i, m: m });
      });
    });
    var maxDesp = Math.max.apply(null, live.map(desperation).concat([0]));
    if (sells.length && Math.random() < 0.35 + 0.4 * maxDesp) {
      var x = sells.sort(function (a, b) { return b.m.d - a.m.d; })[0], t = TILES[x.i];
      var pr = Math.round(t.p * (1 - 0.4 * Math.min(1, (x.m.d - 0.65) / 0.35)) / 1000) * 1000;
      if (M.cash >= pr * 0.6) {
        sayText(x.P, ["싸게 줄게, 사 갈래?", "급하게 처분합니다 ㅠ", "복구비 감당이 안 돼…", "현금이 필요해!"][Math.floor(Math.random() * 4)]);
        // 🤏 "조금 더 싸게 해주면 살지도?" 흥정: 짜증은 오르지만, 돈이 급할수록 더 깎아 줘요
        var dd0 = devilDef(x.P), calm0 = dd0 ? dd0.calm : 0.3;
        var need = Math.max(0.1, Math.min(1.3, x.m.d + desperation(x.P) * 0.5 + (x.P.cash < 30000 ? 0.2 : 0) - calm0 * 0.3));
        var floor = Math.round(t.p * Math.max(0.3, 0.6 - 0.25 * need) / 1000) * 1000;
        var irr = Math.min(60, x.P.irr || 0), line = "", nh = 0, yes, pr0 = pr;
        while (true) {
          var face = irr < 35 ? "🙂" : irr < 70 ? "😤" : "😡";
          yes = await offerSheet('<div class="grab"></div><div class="title" style="font-size:20px">😰 ' + nm(x.P) + "의 급매 제안</div>" +
            '<div class="trade-deed">' + deedHTML(x.i) + "</div>" +
            '<div class="sub" style="text-align:center;margin:6px 0 4px">' + x.m.why.join(", ") + "</div>" +
            (line ? '<div class="haggle-say">' + x.P.e + " " + line + "</div>" : "") +
            '<div class="offer-big"><span>땅값 ' + won(t.p) + '</span><b>' + won(pr) + "</b><small>" + Math.round((1 - pr / t.p) * 100) + "% 싸게" + (nh ? ", " + nh + "번 깎음" : "") + "</small></div>" +
            '<div class="irr"><span>' + face + " " + x.P.n + "의 짜증</span><div class=\"irrbar\"><i style=\"width:" + Math.min(100, irr) + '%"></i></div></div>' +
            '<div class="tw-btns"><button class="primary" data-town="pofy"' + (M.cash < pr ? " disabled" : "") + '>살래요' + (M.cash < pr ? " (돈 부족)" : "") + '</button><button class="ghost" data-town="pofn">됐어요</button></div>' +
            '<button class="haggle" data-town="pofh">🤏 조금 더 싸게 해주면 살지도?</button>');
          if (yes !== "h") break;
          nh++; sfx("say");
          irr += Math.round(18 + 26 * (1 - Math.min(1, need)) + Math.random() * 12 - calm0 * 8);
          if (irr >= 100) {
            x.P.irr = 60; yes = false;
            sayText(x.P, ["됐어! 너한텐 안 팔아!", "장난해? 꺼져!", "그 돈이면 차라리 경매 붙인다!"][Math.floor(Math.random() * 3)]);
            log("😡", nm(x.P) + "이 흥정에 질려서 " + t.n + " 급매를 거둬들였어요");
            toast("😡 " + x.P.n + "이 화가 나서 제안을 거둬들였어요");
            break;
          }
          var cut = Math.random() < 0.35 * (1 - Math.min(1, need)) ? 0 : need * (0.04 + Math.random() * 0.06);
          var np = Math.max(floor, Math.round(pr * (1 - cut) / 1000) * 1000);
          if (np >= pr) line = ["더는 못 깎아. 이게 최선이야.", "이 가격도 손해라고!", "흥, 안 사면 말고."][Math.floor(Math.random() * 3)];
          else {
            line = (x.P.loan && need > 0.8 ? ["상어가 쫓아와… " + won(np) + "! 진짜 마지막!", "빚 독촉 때문에 어쩔 수 없다… " + won(np) + ".", "이자 날짜가 코앞이야… " + won(np) + "에 가져가."] :
              need > 0.9 ? ["으… 급하니까… " + won(np) + "!", "현금이 급해서 그래… " + won(np) + ".", "알았어 알았어, " + won(np) + "에 가져가."] : ["치사하게… " + won(np) + "까지.", "쳇, " + won(np) + ". 더는 안 돼.", "음… " + won(np) + "이면 생각해 볼게."])[Math.floor(Math.random() * 3)];
            pr = np;
          }
        }
        x.P.irr = Math.max(x.P.irr || 0, irr - 30);
        if (yes && G.own[x.i] && G.own[x.i].by === pi(x.P) && M.cash >= pr) {
          M.cash -= pr; x.P.cash += pr; G.own[x.i] = { by: 0, lv: 0 }; deedFly(x.i, pi(x.P), 0);
          if (skill() >= 0.6 && Math.random() < 0.35 * skill() && !disOn(t.g)) G.bait = { g: t.g, i: x.i, by: pi(x.P) };   // 🪤 미끼였을지도…
          if (!nh) { x.P.irr = Math.max(0, (x.P.irr || 0) - 25); sayText(x.P, ["깔끔해서 좋네! 고마워", "역시 시원시원하구만", "다음에도 좋은 물건 있으면 연락할게"][Math.floor(Math.random() * 3)]); }
          notify(-pr, t.n + " - 급매 구입"); unlock("deal"); if (groupFull(t.g, 0)) unlock("mono");
          log("😰", nm(x.P) + "의 급매로 " + t.n + "을 " + won(pr) + "에 샀어요" + (pr < pr0 ? ", 흥정으로 −" + won(pr0 - pr) : ""));
          if (pr < pr0) { gs("haggle", pr0 - pr); if (pr <= pr0 * 0.85) unlock("haggle"); } setTimeout(function () { deedPop(x.i); }, 300);
        } else log("🙅", nm(x.P) + "의 " + t.n + " 급매 제안을 거절했어요");
        save(); draw(); return;
      }
    }
    // 1.5) 🔄 맞교환 신청, 악마끼리 맞교환
    if (!SIMPLE() && Math.random() < 0.2 + 0.5 * skill() && devilDevilSwap(live)) { save(); draw(); await sleep(700); }
    if (!SIMPLE() && Math.random() < 0.3 && await devilSwapOffer(live)) return;
    // 2) 웃돈 매입: 호재 지역의 내 땅을 악마가 비싸게 사러 와요
    var hot = Object.keys(G.own).map(Number).filter(function (i) { var o = G.own[i], nw = disOn(TILES[i].g); return o.by === 0 && !o.lv && !mortOf(i) && nw && nw.kind === "good"; });
    if (hot.length && live.length && Math.random() < 0.3) {
      var i2 = hot[Math.floor(Math.random() * hot.length)], t2 = TILES[i2];
      var bidP = live.filter(function (x) { return !x.mm; }).sort(function (a, b) { return b.cash - a.cash; })[0] || live[0], bid = Math.round(t2.p * (1.8 + Math.random() * 0.7) / 1000) * 1000;
      if (!bidP.mm && bidP.cash >= bid + 50000) {
        sayText(bidP, ["두 배 줄게, 팔래?", "호재 소식 들었지? 나한테 넘겨", "지금이 꼭지야, 팔아!", "현금 박치기 간다"][Math.floor(Math.random() * 4)]);
        // 💰 "조금 더 쳐주면 팔지도?" 역흥정: 돈 많고 몸이 단 악마일수록 더 올려 줘요
        var dd2 = devilDef(bidP), calm2 = dd2 ? dd2.calm : 0.3, eager = Math.min(1, 0.4 + bidP.cash / 1500000 + (groupTiles(t2.g).some(function (x) { return G.own[x] && G.own[x].by === pi(bidP); }) ? 0.3 : 0));
        var cap = Math.min(bidP.cash - 50000, Math.round(t2.p * 3.4 / 1000) * 1000), irr2 = Math.min(60, bidP.irr || 0), line2 = "", nh2 = 0, yes2, bid0 = bid;
        while (true) {
          var face2 = irr2 < 35 ? "🙂" : irr2 < 70 ? "😤" : "😡";
          yes2 = await offerSheet('<div class="grab"></div><div class="title" style="font-size:20px">🤑 ' + nm(bidP) + "의 웃돈 매입 제안</div>" +
            '<div class="trade-deed">' + deedHTML(i2) + "</div>" +
            '<div class="sub" style="text-align:center;margin:6px 0 4px">' + disOn(t2.g).e + " 호재에 악마가 몸이 달았어요. 팔면 권리증이 넘어가요</div>" +
            (line2 ? '<div class="haggle-say">' + bidP.e + " " + line2 + "</div>" : "") +
            '<div class="offer-big up"><span>땅값 ' + won(t2.p) + '</span><b>' + won(bid) + "</b><small>" + (bid / t2.p).toFixed(1) + "배" + (nh2 ? ", " + nh2 + "번 올림" : "") + "</small></div>" +
            '<div class="irr"><span>' + face2 + " " + bidP.n + "의 짜증</span><div class=\"irrbar\"><i style=\"width:" + Math.min(100, irr2) + '%"></i></div></div>' +
            '<div class="tw-btns"><button class="primary" data-town="pofy">팔래요</button><button class="ghost" data-town="pofn">안 팔아요</button></div>' +
            '<button class="haggle" data-town="pofh">💰 조금 더 쳐주면 팔지도?</button>');
          if (yes2 !== "h") break;
          nh2++; sfx("say");
          irr2 += Math.round(20 + 24 * (1 - eager) + Math.random() * 12 - calm2 * 8);
          if (irr2 >= 100) {
            bidP.irr = 60; yes2 = false;
            sayText(bidP, ["욕심이 과하네! 안 사!", "됐다, 딴 데 알아본다", "그 값이면 금덩이를 사지!"][Math.floor(Math.random() * 3)]);
            log("😡", nm(bidP) + "이 흥정에 질려서 " + t2.n + " 매입 제안을 거둬들였어요"); toast("😡 " + bidP.n + "이 화가 나서 제안을 거둬들였어요");
            break;
          }
          var up = Math.random() < 0.3 * (1 - eager) ? 0 : eager * (0.04 + Math.random() * 0.06);
          var nb = Math.min(cap, Math.round(bid * (1 + up) / 1000) * 1000);
          if (nb <= bid) line2 = ["이게 내 최대야.", "더는 못 줘. 팔 거야 말 거야?", "욕심 그만 부려~"][Math.floor(Math.random() * 3)];
          else { line2 = ["쳇… " + won(nb) + ". 이 이상은 없어.", "좋아, " + won(nb) + "! 꼭 갖고 싶거든.", "에잇, " + won(nb) + "에 넘겨!"][Math.floor(Math.random() * 3)]; bid = nb; }
        }
        bidP.irr = Math.max(bidP.irr || 0, irr2 - 30);
        if (yes2 && G.own[i2] && G.own[i2].by === 0 && !bidP.out) {
          bidP.cash -= bid; M.cash += bid; G.own[i2] = { by: pi(bidP), lv: 0 }; deedFly(i2, 0, pi(bidP));
          if (!nh2) bidP.irr = Math.max(0, (bidP.irr || 0) - 25);
          notify(bid, t2.n + " - 땅 매각"); log("🤑", t2.n + "을 " + nm(bidP) + "에게 " + won(bid) + "에 팔았어요" + (bid > bid0 ? ", 흥정으로 +" + won(bid - bid0) : ""));
          if (bid > bid0) { gs("haggle", bid - bid0); if (bid >= bid0 * 1.15) unlock("haggle"); }
        } else log("🙅", nm(bidP) + "의 " + t2.n + " 매입 제안을 거절했어요");
        save(); draw();
      }
    }
  }

  function tradeHTML(i) {
    var t = TILES[i], o = G.own[i], ow = G.pl[o.by], ap = askPrice(i), M = me();
    var mult = ap.mood.d >= 0.45 ? [0.7, 1, 1.5] : [1.5, 2, 3];
    var offers = mult.map(function (m) { return Math.round(t.p * m / 1000) * 1000; });
    return '<div class="grab"></div><div class="title" style="font-size:20px">🤝 ' + ow.e + " " + ow.n + "에게 " + t.n + " 사기</div>" +
      '<div class="trade-deed">' + deedHTML(i) + "</div>" +
      '<div class="mood"><div class="mh"><span>' + ow.e + " " + ow.n + "의 판매 심리</span><b>" + ap.mood.label + '</b></div><div class="mbar"><i style="width:' + Math.round(ap.mood.d * 100) + '%"></i></div>' +
      (ap.mood.why.length ? "<small>" + ap.mood.why.join(", ") + "</small>" : "") + "</div>" +
      '<div class="sub" style="text-align:center;margin:6px 0 10px">땅값 ' + won(t.p) + ", 내 돈 " + won(M.cash) + (ap.completes ? '<br><b style="color:#e0453a">⚠️ 이 땅을 사면 ' + GROUPS[t.g].name + " 독점! 악마가 비싸게 불러요</b>" : "") + "</div>" +
      '<div class="offers">' + offers.map(function (v, n) {
        return '<button class="primary" data-town="of' + v + '"' + (M.cash < v ? " disabled" : "") + ">" + mult[n] + "배<small>" + won(v) + "</small></button>";
      }).join("") + "</div>" +
      '<div class="custom"><input id="tofr" inputmode="numeric" placeholder="직접 금액 부르기 (원)"><button class="primary" data-town="ofc">제안</button></div>' +
      '<div class="hint" style="text-align:center;margin-top:8px">너무 낮게 부르면 불쾌해서 거래를 끊고, 너무 높게 부르면 호구로 봐요 🤡</div>' + swapSectionHTML(i);
  }
  // 🔄 땅 맞교환: 땅과 땅을 바꾸고, 모자란 만큼 돈을 얹어요
  function swapable(k) { return Object.keys(G.own).map(Number).filter(function (i) { var o = G.own[i]; return o.by === k && !o.lv && !mortOf(i); }); }
  // k가 볼 때 땅 i의 가치: 같은 색을 많이 가질수록, 독점이 완성될수록 커져요
  function landWorth(i, k, giving) {
    var t = TILES[i], others = groupTiles(t.g).filter(function (x) { return x !== i && G.own[x] && G.own[x].by === k; }).length, n = groupTiles(t.g).length;
    var full = others === n - 1;
    return t.p * (1 + 0.35 * others) * (full ? 2.2 : 1) * (giving && full ? 1.1 : 1);
  }
  // 상대(k)가 맞교환을 받아들이려면 얼마를 더 얹어야 하는지 (음수면 상대가 얹어 줄 수 있음)
  function swapGap(k, give, take, otherK) {
    var gain = landWorth(take, k, false), lose = landWorth(give, k, true);
    // 이 거래로 상대에게 독점을 만들어 주면 그만큼 더 받아야 해요
    var g2 = TILES[give].g, completesOther = groupTiles(g2).every(function (x) { return x === give || (G.own[x] && G.own[x].by === otherK); });
    if (completesOther) lose += TILES[give].p * 1.4;
    var P = G.pl[k], dd = devilDef(P) || {}, m = sellMood(P, give).d;
    var greed = (dd.smart ? 1.2 : 1.05) * (1.1 - 0.25 * m) * (1 + (P.irr || 0) / 300) * (1 + (G.hogu || 0) * 0.05);
    return Math.round((lose * greed - gain) / 1000) * 1000;
  }
  function doSwap(a, b, A, B, cash) {   // A가 땅 a를 주고 B가 땅 b를 줘요. cash>0이면 A가 B에게 얹어 줘요
    var ka = pi(A), kb = pi(B);
    G.own[a] = { by: kb, lv: 0, pay: TILES[a].p }; G.own[b] = { by: ka, lv: 0, pay: TILES[b].p }; deedFly(a, ka, kb); deedFly(b, kb, ka);
    if (cash) { A.cash -= cash; B.cash += cash; }
    if (A === me()) { if (cash) notify(-cash, "맞교환, 얹어 준 돈"); setTimeout(function () { deedPop(b); }, 700); if (groupFull(TILES[b].g, 0)) { unlock("mono"); unlock("swapmono"); } unlock("deal"); }
    if (B === me()) { if (cash) notify(cash, "맞교환, 얹어 받은 돈"); setTimeout(function () { deedPop(a); }, 700); if (groupFull(TILES[a].g, 0)) { unlock("mono"); unlock("swapmono"); } unlock("deal"); }
    log("🔄", nm(A) + "의 " + TILES[a].n + " ⇄ " + nm(B) + "의 " + TILES[b].n + " 맞교환" + (cash ? ", " + A.n + "이 " + won(cash) + " 얹음" : "") +
      (groupFull(TILES[b].g, ka) ? ", " + A.n + " " + GROUPS[TILES[b].g].name + " 독점!" : "") + (groupFull(TILES[a].g, kb) ? ", " + B.n + " " + GROUPS[TILES[a].g].name + " 독점!" : ""));
    gs("swaps", 1); buzz(25);
  }
  var SWAP_SEL = null;
  function swapSectionHTML(i) {
    var mine = swapable(0);
    if (!mine.length) return "";
    if (SWAP_SEL != null && mine.indexOf(SWAP_SEL) < 0) SWAP_SEL = null;
    return '<div class="swapbox"><b>🔄 내 땅이랑 맞교환하기</b><small>바꿔 줄 내 땅을 고르고, 필요하면 돈을 얹어요</small><div class="swapl">' +
      mine.map(function (x) { return '<button class="swc' + (SWAP_SEL === x ? " on" : "") + '" data-town="sws' + x + '" style="--gc:' + GROUPS[TILES[x].g].c + '"><i></i>' + TILES[x].n + "<small>" + short(TILES[x].p) + "</small></button>"; }).join("") + "</div>" +
      '<div class="custom"><input id="swcash" inputmode="numeric" placeholder="얹어 줄 돈 (없으면 0)"><button class="primary" data-town="swp"' + (SWAP_SEL == null ? " disabled" : "") + ">맞교환 제안</button></div></div>";
  }
  async function proposeSwap(cash) {
    var i = G.tradeTile, o = G.own[i], M = me(), a = SWAP_SEL;
    if (i == null || !o || !o.by || a == null || !G.own[a] || G.own[a].by !== 0) return;
    var P = G.pl[o.by], k = o.by;
    document.body.classList.remove("sheet-open");
    if (cash > M.cash) { toast("얹어 줄 돈이 부족해요"); return; }
    var gap = swapGap(k, i, a, 0), dd = devilDef(P) || {};
    if (dd.yolo && Math.random() < 0.3) gap -= TILES[i].p * 0.3;
    if (cash >= gap) {
      doSwap(a, i, M, P, cash); SWAP_SEL = null;
      sayText(P, cash > gap + TILES[i].p * 0.6 ? ["이게 웬 떡이야 ㅋㅋ", "호구 잡았다~", "콜! 바로 콜!"][Math.floor(Math.random() * 3)] : ["좋아, 바꾸자!", "나쁘지 않은 거래야", "도장 쾅!"][Math.floor(Math.random() * 3)]);
      if (cash > gap + TILES[i].p * 0.6) { G.hogu = Math.min(5, (G.hogu || 0) + 1); log("🤡", P.n + "이 나를 호구로 봐요. 앞으로 악마들 호가 +" + G.hogu * 10 + "%"); }
    } else if (gap - cash > TILES[i].p * 1.5 && cash < gap * 0.3) {
      P.irr = Math.min(100, (P.irr || 0) + 30);
      log("😤", P.n + "이 " + TILES[a].n + " ⇄ " + TILES[i].n + " 맞교환 제안에 코웃음 쳐요");
      sayText(P, ["장난해? 급이 다르잖아", "그 땅이랑 이걸? ㅋㅋ", "꿈 깨~"][Math.floor(Math.random() * 3)]);
    } else {
      // 🤔 역제안: 이만큼 더 얹으면 바꿔 줄게
      var need = Math.max(1000, Math.round((gap - cash) / 1000) * 1000), total = cash + need;
      sayText(P, "조금만 더 얹으면 바꿔 줄게");
      var yes = await offerSheet('<div class="grab"></div><div class="title" style="font-size:20px">🤔 ' + nm(P) + "의 역제안</div>" +
        '<div class="swap2"><div>' + deedHTML(a) + '<small>내가 주는 땅</small></div><b>⇄</b><div>' + deedHTML(i) + "<small>받는 땅</small></div></div>" +
        '<div class="offer-big"><span>내가 부른 ' + won(cash) + '</span><b>' + won(total) + "</b><small>" + won(need) + " 더 얹으면 바꿔 준대요</small></div>" +
        '<div class="tw-btns"><button class="primary" data-town="pofy"' + (M.cash < total ? " disabled" : "") + '>좋아요' + (M.cash < total ? " (돈 부족)" : "") + '</button><button class="ghost" data-town="pofn">됐어요</button></div>');
      if (yes === true && G.own[i] && G.own[i].by === k && G.own[a] && G.own[a].by === 0 && M.cash >= total) { doSwap(a, i, M, P, total); SWAP_SEL = null; }
      else log("🙅", P.n + "의 맞교환 역제안을 거절했어요");
    }
    trading = false; save(); draw();
  }
  // 😈 악마가 먼저 맞교환을 신청해요: 서로 독점에 가까워지는 땅이 있으면
  function bestSwapFor(P, otherK) {
    var k = pi(P), best = null;
    swapable(k).forEach(function (give) {
      swapable(otherK).forEach(function (take) {
        if (TILES[give].g === TILES[take].g) return;
        var gain = landWorth(take, k, false) - landWorth(give, k, true);
        var otherGain = landWorth(give, otherK, false) - landWorth(take, otherK, true);
        if (gain > 0 && otherGain > -TILES[take].p * 0.3 && (!best || gain > best.gain)) best = { give: give, take: take, gain: gain, og: otherGain };
      });
    });
    return best;
  }
  async function devilSwapOffer(live) {
    var M = me(); if (M.out) return false;
    var cands = live.filter(function (P) { return !(G.ban && G.ban[pi(P)] > (G.played || 0)) && !(G.swapCool && G.swapCool[pi(P)] > (G.played || 0)) && (P.irr || 0) < 70; }).map(function (P) { var b = bestSwapFor(P, 0); return b ? { P: P, b: b } : null; }).filter(Boolean);
    if (!cands.length) return false;
    var c = cands.sort(function (x, y) { return y.b.gain - x.b.gain; })[0], P = c.P, k = pi(P), give = c.b.give, take = c.b.take, dd = devilDef(P) || {};
    function completesMe(g) { return groupTiles(TILES[g].g).every(function (x) { return x === g || (G.own[x] && G.own[x].by === 0); }); }
    // 악마가 이 맞교환에 최대로 얹어 줄 수 있는 돈 (자기가 얻는 만큼에서 욕심을 빼고)
    function maxSweet(g) {
      var gainP = landWorth(take, k, false) - landWorth(g, k, true) - (completesMe(g) ? TILES[g].p * 1.4 : 0);
      return Math.max(0, Math.min(P.cash - 30000, Math.round(gainP * (dd.smart ? 0.5 : dd.yolo ? 0.95 : 0.75) / 1000) * 1000));
    }
    var sweet = Math.max(0, Math.round((-c.b.og + TILES[take].p * 0.1) * (dd.smart ? 0.6 : 0.85) / 1000) * 1000);
    sweet = Math.min(sweet, maxSweet(give));
    var irr = Math.min(60, P.irr || 0), line = "", nAsk = 0;
    sayText(P, ["우리 땅 좀 바꿀래?", "서로 좋은 거래 하나 하자", "이 땅이 너한테 더 어울려"][Math.floor(Math.random() * 3)]);
    var yes;
    while (true) {
      var alts = swapable(k).filter(function (x) { return x !== give && TILES[x].g !== TILES[take].g; });
      var face = irr < 35 ? "🙂" : irr < 70 ? "😤" : "😡";
      yes = await offerSheet('<div class="grab"></div><div class="title" style="font-size:20px">🔄 ' + nm(P) + "의 맞교환 신청</div>" +
        '<div class="swap2"><div>' + deedHTML(take) + '<small>내가 주는 땅</small></div><b>⇄</b><div>' + deedHTML(give) + "<small>받는 땅</small></div></div>" +
        (groupTiles(TILES[take].g).every(function (x) { return x === take || (G.own[x] && G.own[x].by === k); }) ? '<div class="sub" style="text-align:center;color:#e0453a;font-weight:700;margin:4px 0">⚠️ 바꿔 주면 ' + P.n + "이 " + GROUPS[TILES[take].g].name + " 독점!</div>" : "") +
        (completesMe(give) ? '<div class="sub" style="text-align:center;color:#12a150;font-weight:700;margin:4px 0">✨ 받으면 내가 ' + GROUPS[TILES[give].g].name + " 독점!</div>" : "") +
        (line ? '<div class="haggle-say">' + P.e + " " + esc(line) + "</div>" : "") +
        (sweet ? '<div class="offer-big up"><span class="plain">맞교환에 더해</span><b>+' + won(sweet) + "</b><small>" + P.n + "이 얹어 준대요</small></div>" : "") +
        (nAsk ? '<div class="irr"><span>' + face + " " + P.n + "의 짜증</span><div class=\"irrbar\"><i style=\"width:" + Math.min(100, irr) + '%"></i></div></div>' : "") +
        '<div class="tw-btns"><button class="primary" data-town="pofy">바꿀래요</button><button class="ghost" data-town="pofn">안 바꿔요</button></div>' +
        '<div class="ctr"><b>🤔 역제안하기</b><div class="custom"><input id="swask" inputmode="numeric" placeholder="얼마 더? (원)"><button class="primary" data-town="pofh">💰 더 얹어 줘</button></div>' +
        (alts.length ? '<small>이 땅 말고 다른 땅으로 줘:</small><div class="swapl">' + alts.map(function (x) { return '<button class="swc" data-town="pofl' + x + '" style="--gc:' + GROUPS[TILES[x].g].c + '"><i></i>' + TILES[x].n + "<small>" + short(TILES[x].p) + "</small></button>"; }).join("") + "</div>" : "") + "</div>");
      if (yes === "h") {
        var ask = OFFER_ASK || 0; nAsk++;
        if (ask < 1000) { line = "얼마를 더 달라는 거야?"; continue; }
        var want = sweet + ask, mx = maxSweet(give);
        if (want <= mx) { sweet = want; line = ["좋아, " + won(sweet) + " 얹을게!", "쳇… " + won(sweet) + ". 콜!", "알았어, " + won(sweet) + "까지 줄게"][Math.floor(Math.random() * 3)]; irr += 8; }
        else if (want <= mx * 1.6 + 5000 && mx > sweet) { sweet = mx; irr += 22; line = "그건 너무하고… " + won(mx) + "까지가 최선이야"; }
        else { irr += 35; line = ["욕심이 과하네!", "그 돈이면 다른 데 알아본다", "장난해? 😤"][Math.floor(Math.random() * 3)]; }
      } else if (typeof yes === "string" && /^l\d+$/.test(yes)) {
        var g2 = +yes.slice(1); nAsk++;
        var gain2 = landWorth(take, k, false) - landWorth(g2, k, true) - (completesMe(g2) ? TILES[g2].p * 1.4 : 0);
        if (gain2 >= 0 && G.own[g2] && G.own[g2].by === k) {
          give = g2; sweet = Math.min(sweet, maxSweet(give)); irr += 10;
          line = completesMe(g2) ? "그 땅은 독점이 되잖아… 좋아, 대신 얹는 돈은 없어" : ["좋아, " + TILES[g2].n + "(으)로 하자", "음… " + TILES[g2].n + "도 괜찮지", "그래, 바꿔 줄게"][Math.floor(Math.random() * 3)];
          if (completesMe(g2)) sweet = 0;
        } else { irr += 18; line = TILES[g2].n + "은 안 돼, 그건 내가 아끼는 땅이야"; }
      } else break;
      if (irr >= 100) {
        P.irr = 60; yes = false;
        sayText(P, ["됐어! 거래 안 해!", "피곤하다, 없던 일로 해", "다신 안 물어본다"][Math.floor(Math.random() * 3)]);
        log("😡", nm(P) + "이 역제안에 질려서 맞교환 신청을 거둬들였어요"); toast("😡 " + P.n + "이 화가 나서 제안을 거둬들였어요");
        break;
      }
    }
    P.irr = Math.max(P.irr || 0, irr - 30);
    if (yes === true && G.own[give] && G.own[give].by === k && G.own[take] && G.own[take].by === 0 && P.cash >= sweet) doSwap(give, take, P, M, sweet);
    else if (yes !== false || irr < 100) log("🙅", nm(P) + "의 " + TILES[give].n + " ⇄ " + TILES[take].n + " 맞교환 신청을 거절했어요");
    if (yes !== true) { G.swapCool = G.swapCool || {}; G.swapCool[k] = (G.played || 0) + 6; }
    save(); draw(); return true;
  }
  // 악마끼리도 서로 독점이 되는 맞교환을 해요
  function devilDevilSwap(live) {
    for (var x = 0; x < live.length; x++) for (var y = 0; y < live.length; y++) {
      if (x === y) continue;
      var A = live[x], B = live[y], b = bestSwapFor(A, pi(B));
      if (b && b.og > 0) { doSwap(b.give, b.take, A, B, 0); toast("🔄 " + A.n + " ⇄ " + B.n + " 땅 맞교환"); return true; }
    }
    return false;
  }
  function openTrade(i) {
    var sh = document.getElementById("sheet"); if (!sh) return;
    G.tradeTile = i; sh.onclick = null; sh.innerHTML = tradeHTML(i); document.body.classList.add("sheet-open");
  }
  function offer(v) {
    var i = G.tradeTile, o = G.own[i], M = me();
    if (i == null || !o || !o.by) return;
    var ow = G.pl[o.by], t = TILES[i], ap = askPrice(i), ratio = v / ap.price;
    G.tradeBlock = G.tradeBlock || {};
    document.body.classList.remove("sheet-open");
    if (M.cash < v) { toast("돈이 부족해요"); return; }
    if (ratio < 0.5) {
      G.ban = G.ban || {}; G.ban[o.by] = (G.played || 0) + 5;
      log("😡", ow.n + "이 " + won(v) + " 제안에 불쾌해하며 5라운드 동안 거래를 끊었어요");
      sayText(ow, ["날 뭘로 보고! 😡", "장난하냐? 거래 끝!", "모욕적이군… 다신 안 해", "이 가격에? 어이가 없네"][Math.floor(Math.random() * 4)]);
      trading = false; save(); draw(); return;
    }
    var hogu = ratio >= 1.8;
    if (hogu || ratio >= 1 || (ratio >= 0.9 && Math.random() < 0.35)) {
      if (hogu) { G.hogu = Math.min(5, (G.hogu || 0) + 1); log("🤡", ow.n + "이 나를 호구로 봐요. 앞으로 악마들 호가 +" + G.hogu * 10 + "%"); }
      M.cash -= v; ow.cash += v; G.own[i] = { by: 0, lv: 0 }; deedFly(i, pi(ow), 0);
      notify(-v, t.n + " - 땅 거래");
      log("🤝", ow.n + "에게서 " + t.n + "을 " + won(v) + "에 샀어요" + (groupFull(t.g, 0) ? ", " + GROUPS[t.g].name + " 독점!" : ""));
      unlock("deal"); if (groupFull(t.g, 0)) unlock("mono");
      sayText(ow, hogu ? ["호구 잡았다 ㅋㅋ", "땡큐~ 바로 콜!", "이걸 이 돈에? 개이득", "너 부자구나? ㅋㅋ"][Math.floor(Math.random() * 4)] : DEAL_YES[Math.floor(Math.random() * DEAL_YES.length)]);
      setTimeout(function () { deedPop(i); }, 900);
      buzz(25);
    } else {
      G.tradeBlock[i] = G.played || 0;
      log("🙅", ow.n + "이 " + t.n + " " + won(v) + " 제안을 거절했어요");
      sayText(ow, DEAL_NO[Math.floor(Math.random() * DEAL_NO.length)]);
    }
    trading = false; save(); draw();
  }

  function openTown() {
    LAMP_SEEN = 0; clearInterval(LAMP_T); LAMP_T = setInterval(lampTick, 30000);
    load(); syncReal(); open = true; dice = [0, 0]; building = false;
    if (G.newsDay !== TODAY && !G.over && !G.setup) { var ev = todayEvent(); G.newsDay = TODAY; log("📰", "오늘의 동네 소식, " + ev.n + " (" + ev.d + ")"); save(); }
    var root = document.getElementById("town");
    if (!root) { root = document.createElement("div"); root.id = "town"; root.setAttribute("role", "dialog"); root.setAttribute("aria-label", "티끌 타운"); document.body.appendChild(root); }
    root.innerHTML = '<div id="twbody"></div><div id="twdice" aria-hidden="true"><div class="dwrap">' + cubeHTML() + '<i class="dshadow"></i></div><div class="dwrap">' + cubeHTML() + '<i class="dshadow"></i></div></div><div id="twstep" aria-hidden="true"></div><div id="twres" role="dialog" aria-label="판 결과"></div><div id="twnews" role="alertdialog" aria-label="긴급 속보"></div><div id="twfs" role="dialog"></div><div id="twturn" aria-hidden="true"></div><div id="twnoti" aria-live="polite"></div><div id="twsay" aria-live="polite"></div>';
    // 💬 말풍선은 몸통(body)에 따로 둬요: 티끌 타운 안에 있으면 구매/경매/거래 시트(#sheet)에 가려져요
    var oldSy = document.querySelectorAll("body > #twsay"); for (var q0 = 0; q0 < oldSy.length; q0++) oldSy[q0].remove();
    var sy0 = document.getElementById("twsay"); if (sy0) document.body.appendChild(sy0);
    document.body.classList.add("town-open");
    draw();
    try { themeApply(); wxApply(); resumeSummary(); } catch (e) {}
    if (G.newsDay === TODAY && !G.setup && !G.over && G.wxDay !== TODAY) { G.wxDay = TODAY; var W0 = WX[wx()]; log(W0[0], "오늘 날씨 " + W0[1] + ", " + W0[2] + (tod() === "night" ? ", 🌙 밤이라 호텔 이용료 +20%" : "")); save(); }
    if (G.pendNoti) { var pn = G.pendNoti; G.pendNoti = 0; save(); setTimeout(function () { notify(pn, "실제로 아낀 돈 입금"); }, 400); }
    if (false) { LS.set("pp-town-gift500", "1"); G.extra = (G.extra || 0) + 500; save(); draw(); setTimeout(function () { toast("🎁 테스트용 주사위 500개를 충전했어요!"); }, 600); }
    if (!LS.get("pp-town-help2")) { LS.set("pp-town-help2", "1"); setTimeout(showHelp, 300); }
    if (G.over && !G.setup && !G.paperSeen) setTimeout(showResult, 500);
    else if (!G.setup && !G.over) setTimeout(roast, 1800);
    if (LS.get("pp-town-help2")) setTimeout(whatsNew, 1200);
    if (LS.get("pp-town-tod") !== TODAY + tod()) { LS.set("pp-town-tod", TODAY + tod()); if (tod() !== "day") setTimeout(function () { toast(TOD_NAME[tod()]); }, 900); }   // 결과(와 아직 안 본 호외)를 놓쳤으면 다시 보여 줘요
  }
  function closeTown() {
    clearInterval(LAMP_T);
    open = false; building = false; trading = false; NOTI = []; AUTO = false; document.body.classList.remove("town-open");
    var root = document.getElementById("town"); if (root) root.innerHTML = "";
    var sy1 = document.getElementById("twsay"); if (sy1) sy1.innerHTML = "";
    if (typeof renderApp === "function") renderApp();
  }
  function showHelp() {
    var sh = document.getElementById("sheet"); if (!sh) return;
    sh.onclick = null; sh.innerHTML = helpHTML(); document.body.classList.add("sheet-open");
  }
  // 🎟️ 새 판 입장: 나에게 ${FEE}원을 보내야 판이 열려요
  function feeGate(nd) {
    if (typeof saveOn === "function" && !saveOn()) { FEE_NEXT = 0; FEE_GID = ""; toast("🎟️ 저축 기능이 꺼져 있어 입장 저축 없이 바로 시작해요"); startGame(nd); return; }
    var sh = document.getElementById("sheet"); if (!sh) { startGame(nd); return; }
    FEE_NEXT = nd; FEE_GID = Date.now().toString(36) + Math.random().toString(36).slice(2, 6); sh.onclick = null;
    sh.innerHTML = '<div class="grab"></div><div class="title" style="font-size:20px">🎟️ 새 판 입장료</div><p class="sub" style="margin:0 0 10px;line-height:1.5">판을 시작하려면 <b>나 자신에게 저금</b>해요 (기본 ' + won(FEE) + ', 더 넣어도 돼요). 넣은 금액을 적고 누르면 바로 ' + (nd + 1) + "인전이 열려요.</p>" + feeHTML(true) +
      '<button class="ghost" data-town="feecancel" style="width:100%;margin-top:8px">아직 안 보냈어요. 나중에</button>';
    document.body.classList.add("sheet-open");
  }
  function askFee() {
    if (BOOT.demo || !open || (typeof saveOn === "function" && !saveOn())) return;
    var sh = document.getElementById("sheet"); if (!sh || busy || document.body.classList.contains("sheet-open") || (document.getElementById("twfs") || {}).className) return;
    sh.onclick = null;
    sh.innerHTML = '<div class="grab"></div><div class="title" style="font-size:20px">🎮 새 판 게임비</div><p class="sub" style="margin:0 0 10px;line-height:1.5">새 판을 시작할 때마다 게임비를 <b>나 자신에게</b> 내요. 그 돈은 그대로 내 저축이 돼요.</p>' +
      feeHTML(true) + '<button class="ghost" data-town="feelater" style="width:100%;margin-top:8px">이번 판은 그냥 할래요</button>';
    document.body.classList.add("sheet-open");
  }
  function closeTownSheet() {
    document.body.classList.remove("sheet-open");
    setTimeout(function () { if (!document.body.classList.contains("sheet-open")) { var sh = document.getElementById("sheet"); if (sh && open) sh.innerHTML = ""; } }, 400);
  }
  document.addEventListener("keydown", function (e) {
    if (e.key !== "Escape" || !open) return;
    var q = document.getElementById("twq"); if (q && !q.classList.contains("iosout")) { fadeOut(q); e.preventDefault(); return; }
    if (document.body.classList.contains("sheet-open")) { if (offerSheet._done) offerSheet._done(false); else { FEE_NEXT = 0; closeTownSheet(); } e.preventDefault(); return; }
    var fs0 = document.getElementById("twfs");
    if (fs0 && fs0.className && !waitPick._r) { fsHide(); e.preventDefault(); return; }
    var rs = document.getElementById("twres"); if (rs && rs.classList.contains("on")) { rs.classList.remove("on"); e.preventDefault(); }
  });
  // 🆕 새 판 준비: 지난 판의 보드(땅 주인/호재/저당/저금통/말 위치)를 바로 비워요
  function toSetup() {
    var k = G; G = fresh(k, k.nd, k.dmode || k.mode); G.setup = true; G.games = k.games || 0;
    dice = [0, 0]; save(); draw();
  }
  function startGame(nd) {
    var prev = G;
    G = fresh(prev, nd, prev && prev.mode);
    // 🧹 모든 악마(회장님 포함)는 땅 없이 맨손으로 시작해요
    if ((G.tier || 0) >= 4 && devilsAlive().length >= 2) { formAlliance(true); }   // 👑 달인부터: 처음부터 악마 연합
    G.setup = false; if (FEE_GID) { G.gid = FEE_GID; FEE_GID = ""; }
    if (prev && prev.games === 0) G.games = 1;
    G.needOrder = true;
    applyRival();
    var mg = Number(LS.get("pp-town-mmgone") || 0);
    if (mg > 0) { LS.set("pp-town-mmgone", String(mg - 1)); if (G.pl.some(function (p) { return p.mm; })) setTimeout(function () { log("🐐", "은둔하던 회장님이 홀연히 돌아왔어요!"); }, 400); }
    try { leagueReward(); saveBonus(); rivalMemory(); } catch (e) {}
    // ⚖️ 동일 출발: 모두 25만 원, 지난 판 승자만 +3만 원, 예전 '시작 돈' 보상은 티끌 코인으로 바꿔 드려요
    var nc = Number(LS.get("pp-town-nextcash") || 0); if (nc) { LS.set("pp-town-nextcash", "0"); coinAdd(Math.round(nc / 1000)); setTimeout(function () { log("🪙", "시작 돈 보상 " + won(nc) + "은 동일 출발 규칙이라 티끌 코인 " + Math.round(nc / 1000) + "개로 바꿨어요"); }, 2000); }
    G.pl.forEach(function (P) { P.cash = START_CASH; });
    var lastG = hallGet()[0], champ = null;
    if (lastG && lastG.w) champ = me(); else champ = G.pl.filter(function (P, k) { return k > 0 && P.rival; })[0] || null;
    if (champ) { champ.cash += 30000; G.champ = pi(champ); }
    G.mis = MISSIONS.slice().sort(function () { return Math.random() - 0.5; }).slice(0, 3).map(function (m) { return { id: m.id }; });
    var lst = Number(LS.get("pp-town-lstreak") || 0);
    if (lst >= 2) { G.buff = { left: 5 }; setTimeout(function () { log("🍀", lst + "연패 위로 버프, 처음 5라운드 동안 내가 내는 이용료 25% 할인"); toast("🍀 " + lst + "연패 위로 버프, 처음 5라운드 이용료 −25%"); draw(); }, 1200); }
    log("🎲", (G.mode === "quick" ? "⚡ 빠른 판, " : "") + (nd + 1) + "인전 시작! " + G.pl.slice(1).map(function (d) { return d.e + " " + d.n; }).join(", ") + "을 모두 파산시켜 봐요");
    log("🏷️", "이번 판 악마 등급, Lv." + devilLevel() + " 「" + G.lvT + "」");
    if (CUR_BOARD !== "seoul") log(BOARDS[CUR_BOARD].e, BOARDS[CUR_BOARD].n + " 보드, " + GROUPS.H.name + "(" + TILES[28].n + "/" + TILES[29].n + ")이 제일 비싼 동네예요");
    log("⚖️", "모두 같은 돈 " + won(START_CASH) + "으로 시작해요" + (G.champ != null ? ", 🏆 지난 판 승자 " + nm(G.pl[G.champ]) + "만 +3만 원 (" + won(START_CASH + 30000) + ")" : "") + ", 숨은 보너스 없음");
    log("🪜", "난이도 " + TIERS[G.tier || 0].n + ", " + TIERS[G.tier || 0].d + (G.tier < TIERS.length - 1 ? ", 다음 단계까지 승 " + Math.max(1, Math.ceil(TIERS[(G.tier || 0) + 1].r - ratingOf(G))) + "번" : ""));
    log("🧠", "악마 실력 " + Math.round(skill() * 100) + "%, 이기면 오르고 지면 조금 내려가요 (돈 보너스 없이 판단만)");
    var ev = todayEvent(); G.newsDay = TODAY; log("📰", "오늘의 동네 소식, " + ev.n + " (" + ev.d + ")");
    save(); dice = [0, 0]; draw(); try { wxApply(); } catch (e) {}
    setTimeout(function () { showQuote(); }, 500);
    try { gameStartTricks(); } catch (e) {}
    log("🏛️", "이번 판 악마 등급, " + G.pl.slice(1).map(function (x) { return x.e + " " + x.n + " " + GRADE_N[gradeOf(x)]; }).join(", "));
    var MM0 = G.pl.filter(function (x) { return x.mm; })[0];
    if (MM0) setTimeout(function () { sayText(MM0, "win"); log("🎩", MM0.n + ": “서두르지 말게. 복리는 기다리는 자의 편이지.”"); }, 2600);
    if (MM0) { log("🐐", "⚠️ 레어 등장! 돈관리계의 GOAT " + MM0.n + "이 이번 판에 나왔어요. 복리 이자를 받고 빚을 지지 않아요"); setTimeout(function () { arcade("LEGEND!", "🐐 " + MM0.n + " 등장", "#d4a017"); sfx("hotel"); }, 2600); }
  }

  // 🔍 보드 칸을 누르면 그 칸 정보(권리증/주인/수익률)를 보여줘요 (거래/건설 모드가 아닐 때)
  document.addEventListener("click", function (ev) {
    var tl = ev.target.closest && ev.target.closest("[data-town-tile]");
    if (!tl || tl.hasAttribute("data-town") || !open || G.setup || busy || document.body.classList.contains("sheet-open")) return;
    var i = +tl.getAttribute("data-town-tile"), t = TILES[i]; if (t.t !== "p") { toast((t.e || "") + " " + t.n + (t.t === "rest" && G.pot ? ", 🐷 저금통 " + won(G.pot) : "")); return; }
    var o = G.own[i], sh = document.getElementById("sheet"); if (!sh) return; sh.onclick = null;
    var who = o ? G.pl[o.by] : null, near = nearMono(i);
    sh.innerHTML = '<div class="grab"></div><div class="title" style="font-size:20px">' + (t.e || "📍") + " " + t.n + ' <small style="font-size:13px;color:var(--text2)">' + GROUPS[t.g].name + "</small></div>" +
      '<div class="trade-deed">' + deedHTML(i) + "</div>" +
      '<div class="sub" style="text-align:center;margin:6px 0">' + (o ? who.e + " " + (o.by ? esc(who.n) + "의 땅" : "내 땅") + (o.lv ? ", 🏨 호텔" : "") + (mortOf(i) ? ", 🔒 저당 중" : "") + ", 지금 이용료 " + won(rent(i)) : G.sale && G.sale[i] ? "🏷️ 부도 매물 " + won(G.sale[i].price) : claimOf(i) ? "⏳ 인수 대기 땅" : "빈 땅, 지금 사면 " + won(price(i))) + "</div>" +
      (near ? '<div class="sub" style="text-align:center;font-weight:800;color:' + (near.k === 0 ? "#12a150" : "#e0453a") + '">' + (near.k === 0 ? "🎯 이 땅만 있으면 내가 독점!" : "⚠️ " + esc(G.pl[near.k].n) + "이 이 땅만 있으면 독점!") + "</div>" : "") +
      '<button class="ghost" data-town="moreclose" style="width:100%;margin-top:10px">닫기</button>';
    document.body.classList.add("sheet-open");
  });
  document.addEventListener("click", function (ev) {
    var b = ev.target.closest && ev.target.closest("[data-town]");
    if (!b) return;
    var a = b.getAttribute("data-town");
    if (a === "wdtap") { ev.stopPropagation(); if (WD.el) wdArm(WD.el, WD.who); if (WD.dodge > 0) { wdDodge(); return; } wdAsk(); return; }
    if (a === "wdfight") { ev.stopPropagation(); wdFight(); return; }
    if (a === "wdignore") { ev.stopPropagation(); wdIgnore(); return; }
    if (a === "wdctap") { ev.stopPropagation(); (function () { var cc = WDC.filter(function (x) { return x.el === b; })[0]; if (cc) wdArm(cc.el, cc.who); })(); wdcAsk(b); return; }
    if (a === "wdcfight") { ev.stopPropagation(); wdcFight(); return; }
    if (a === "wdcignore") { ev.stopPropagation(); wdcIgnore(); return; }
    ev.stopPropagation();
    if (a === "open") { openTown(); return; }
    if (a === "close") { closeTown(); return; }
    if (a === "help") { showHelp(); return; }
    if (a === "helpclose") { closeTownSheet(); return; }
    if (a === "roll") { turn(); return; }
    if (a === "reopen") { reopenOffer(); return; }
    if (a === "pofh" && offerSheet._done) { OFFER_ASK = parseInt(String((document.getElementById("swask") || {}).value || "0").replace(/[^0-9]/g, ""), 10) || 0; }
    if (/^pofl\d+$/.test(a) && offerSheet._done) { offerSheet._done("l" + a.slice(4)); return; }
    if ((a === "pofy" || a === "pofn" || a === "pofh") && offerSheet._done) { offerSheet._done(a === "pofh" ? "h" : a === "pofy"); return; }
    if (a === "pk_ok" && !waitPick._r) { fsHide(); return; }
    if (a === "v3d") { V3D = !V3D; LS.set("pp-town-3d2", V3D ? "1" : "0"); draw(); toast(V3D ? "🧊 3D 보기를 켰어요" : "평면 보기로 바꿨어요"); return; }
    if (a === "paper") { showPaper(); return; }
    if (a === "paperclose") { fsHide(); return; }
    if (a === "lastpaper") { showLastPaper(); return; }
    if (a === "papershare") { sharePaper(); return; }
    if (/^aucf\d+$/.test(a)) {   // 📉 최저 낙찰가를 누르면 그 금액이 바로 들어가요
      var fi = document.getElementById("aucv"); if (!fi || fi.disabled) return;
      var fv = Math.min(+a.slice(4), Math.max(0, me().cash - AUC_FEE));
      if (fv < +a.slice(4)) toast("💸 최저 낙찰가만큼 돈이 없어서 최대 " + won(fv) + "을 넣었어요");
      fi.value = fv.toLocaleString("ko-KR"); sfx("tick"); buzz(8); return;
    }
    if (a === "aucm5") {   // ➖ 5,000원 빼기
      var mi = document.getElementById("aucv"); if (!mi || mi.disabled) return;
      var mcv = parseInt(String(mi.value).replace(/[^0-9]/g, ""), 10) || 0, mnv = mcv - 5000;
      mi.value = mnv >= AUC_MIN ? mnv.toLocaleString("ko-KR") : ""; sfx("tick"); buzz(8); return;
    }
    if (a === "aucp5" || a === "aucall") {
      var ai = document.getElementById("aucv"); if (!ai) return;
      if (me().cash < AUC_MIN + AUC_FEE) { toast("💸 잔액 부족, 참가비 포함 최소 " + won(AUC_MIN + AUC_FEE) + "이 필요해요"); return; }
      var cv = parseInt(String(ai.value).replace(/[^0-9]/g, ""), 10) || 0, mx = Math.max(0, me().cash - AUC_FEE), nv = a === "aucall" ? mx : Math.min(mx, cv + 5000);
      ai.value = nv.toLocaleString("ko-KR"); sfx("tick"); buzz(8);
      if (a === "aucall") toast("💥 올인! 봉투 내기를 누르면 확정돼요");
      return;
    }
    if (a === "hog" || a === "hogyes" || a === "hogno") { if (auction._hog) auction._hog(a === "hog" ? "ask" : a === "hogyes" ? "pay" : "no"); else toast("🦔 고슴도치는 경매 중에만 불러요"); return; }
    if (a === "aucbid") {
      var bv = parseInt(String((document.getElementById("aucv") || {}).value || "").replace(/[^0-9]/g, ""), 10) || 0;
      if (bv < AUC_MIN) { toast("최소 " + won(AUC_MIN) + " 이상 불러야 해요"); return; }
      if (AUC_NEED && bv < AUC_NEED) { toast("📉 최저 낙찰가 " + won(AUC_NEED) + "보다 낮으면 낙찰될 수 없어요. 참가비만 나가요"); return; }
      if (bv > me().cash - AUC_FEE) { toast("참가비 " + won(AUC_FEE) + "을 빼면 최대 " + won(Math.max(0, me().cash - AUC_FEE)) + "까지 부를 수 있어요"); return; }
      if (waitPick._r) { var rb = waitPick._r; waitPick._r = null; rb("v" + bv); }
      return;
    }
    if (a === "pk_pay" && waitPick._r) { var rp = waitPick._r; waitPick._r = null; rp("pay"); return; }
    if (a === "pk_oroll" && waitPick._r) { var ro = waitPick._r; waitPick._r = null; ro("roll"); return; }
    if (a.indexOf("pk_") === 0) { if (a === "pk_ok") { if (waitPick._r) { var r0 = waitPick._r; waitPick._r = null; r0("ok"); } return; } if (waitPick._r) { var rr = waitPick._r; waitPick._r = null; rr(a.slice(3)); } return; }
    if (a === "ofc") { var vv = parseInt(String((document.getElementById("tofr") || {}).value || "").replace(/[^0-9]/g, ""), 10) || 0; if (vv < 1000) { toast("금액을 적어 주세요"); return; } offer(vv); return; }
    if (a === "auc") { (async function () { if (busy) return; busy = true; var tt = await pickMyLand("경매에 붙일 땅을 골라요"); if (tt != null) { fsHide(); await auction(tt, me(), "내 땅 경매"); } else fsHide(); busy = false; draw(); })(); return; }
    if (/^itm\d+$/.test(a)) { useItem(+a.slice(3)); return; }
    if (/^tele\d+$/.test(a)) { teleport(+a.slice(4)); return; }
    if (a === "molepick") { if (busy) return; molePick(); return; }
    if (/^mole\d+$/.test(a)) { askMole(+a.slice(4)); return; }
    if (a === "hall") { var sh5 = document.getElementById("sheet"); if (!sh5) return; sh5.onclick = null; sh5.innerHTML = hallHTML(); document.body.classList.add("sheet-open"); return; }
    if (a === "dex") { var sh4 = document.getElementById("sheet"); if (!sh4) return; sh4.onclick = null; sh4.innerHTML = dexHTML(); document.body.classList.add("sheet-open"); return; }
    if (/^prof\d+$/.test(a)) { var pk2 = +a.slice(4); if (!G.pl[pk2] || G.setup) return; var sh3 = document.getElementById("sheet"); if (!sh3) return; sh3.onclick = null; sh3.innerHTML = profileHTML(pk2); document.body.classList.add("sheet-open"); return; }
    if (a === "mort") { (async function () { if (busy) return; busy = true; try { await myMortgage(); } finally { busy = false; save(); draw(); } })(); return; }
    if (/^mrep\d+$/.test(a)) { if (busy) return; if (repayMort(+a.slice(4))) { save(); draw(); } else toast("갚을 돈이 부족해요"); return; }
    if (/^mclm\d+$/.test(a)) { if (busy) return; if (payClaim(+a.slice(4))) { save(); draw(); } else toast("인수 수수료가 부족해요"); return; }
    if (a === "loanpay") { if (G.loan && me().cash >= G.loan.p) { (async function () { repayLoan(false); save(); draw(); await waitPick(); fsHide(); draw(); })(); } else toast("원금을 갚을 돈이 부족해요"); return; }
    if (a === "newsok") { if (breaking._done) breaking._done(); return; }
    if (a === "qclose") { var qd = document.getElementById("twq"); if (qd) { fadeOut(qd); } if (G.needOrder) setTimeout(function () { orderCeremony(); }, 250); return; }
    if (a === "qmole") { var qd2 = document.getElementById("twq"); if (qd2) qd2.remove(); molePick(); return; }
    if (a === "resclose") { document.getElementById("twres").classList.remove("on"); return; }
    if (a === "resnew") { document.getElementById("twres").classList.remove("on"); toSetup(); return; }
    if (a === "simple") { var sm = SIMPLE(); LS.set("pp-town-simple", sm ? "0" : "1"); toast(sm ? "🧩 간단 모드를 껐어요. 공시지가/청약/재산세/미션/아이템 등 모든 규칙" : "🧩 간단 모드, 땅 사기 → 이용료 → 호텔, 핵심만"); draw(); return; }
    if (a === "autobuy") { var ab = LS.get("pp-town-autobuy") === "1"; LS.set("pp-town-autobuy", ab ? "0" : "1"); toast(ab ? "🛒 자동 구매를 껐어요. 땅마다 물어볼게요" : "🛒 자동 구매 ON, 자동 굴리기 중 돈이 넉넉하면(땅값 + 5만 원) 바로 사요"); draw(); return; }
    if (a === "autoon") { setAuto(true); toast("🔁 자동으로 굴려요. 땅을 살지 물어볼 때만 멈춰요"); if (!busy) turn(); return; }
    if (a === "autooff") { setAuto(false); return; }
    if (a === "trade") { trading = true; building = false; draw(); return; }
    if (a === "tradeoff") { trading = false; draw(); return; }
    if (/^t\d+$/.test(a)) { openTrade(+a.slice(1)); return; }
    if (/^of\d+$/.test(a)) { offer(+a.slice(2)); return; }
    if (/^sws\d+$/.test(a)) { var sv = +a.slice(3), cv = (document.getElementById("swcash") || {}).value || ""; SWAP_SEL = SWAP_SEL === sv ? null : sv; openTrade(G.tradeTile); var ci2 = document.getElementById("swcash"); if (ci2) ci2.value = cv; return; }
    if (a === "swp") { var sc2 = parseInt(String((document.getElementById("swcash") || {}).value || "0").replace(/[^0-9]/g, ""), 10) || 0; if (SWAP_SEL == null) { toast("바꿔 줄 내 땅을 골라 주세요"); return; } proposeSwap(sc2); return; }
    if (a === "more") { openMore(); return; }
    if (a === "feepaid") {
      if (typeof saveOn === "function" && !saveOn()) { document.body.classList.remove("sheet-open"); return; }
      var fa = typeof amtRead === "function" ? amtRead("feeamt", FEE) : FEE;
      if (fa < 1000) { toast("🐷 1,000원 이상 적어 주세요"); return; }
      payFee(fa);
      if (FEE_NEXT) { var nn = FEE_NEXT; FEE_NEXT = 0; document.body.classList.remove("sheet-open"); startGame(nn); return; }
      if (document.body.classList.contains("sheet-open")) { var sh0 = document.getElementById("sheet"); if (sh0 && sh0.querySelector(".mr")) openMore(); else document.body.classList.remove("sheet-open"); }
      return;
    }
    if (a === "feecancel") { FEE_NEXT = 0; FEE_GID = ""; document.body.classList.remove("sheet-open"); toast("🎟️ " + won(FEE) + "을 나에게 보내면 새 판이 열려요"); return; }
    if (a === "feelater") { LS.set("pp-town-feeask", TODAY); document.body.classList.remove("sheet-open"); return; }
    if (a === "moreclose") { if (SHOP_PV) { SHOP_PV = null; themeApply(); } closeTownSheet(); return; }
    if (a === "att") { if (G.att !== TODAY) { G.att = TODAY; gainExtra(BOOST, "오늘 출석"); } return; }
    if (a === "coin") {
      var ci = coinInfo();
      if (!ci.avail) { toast("아아 코인이 없어요. 무지출 목표를 채우면 생겨요"); return; }
      if (!confirm("아아 코인 1개를 주사위 " + 3 * BOOST + "개로 바꿀까요? 아아 한 잔을 포기하는 거예요 🧊")) return;
      COINS.used.push(TODAY); saveCoins(); gainExtra(3 * BOOST, "아아 코인 교환"); return;
    }
    if (/^rs\d$/.test(a)) { var r = RESIST[+a.slice(2)]; resist(r[2], r[1]); return; }
    if (a === "rsx") {
      var v = prompt("무엇을 얼마짜리 참았나요? 금액만 적어도 돼요 (예: 15000)", "");
      if (v == null) return;
      var amt = parseInt(String(v).replace(/[^0-9]/g, ""), 10) || 0;
      if (amt < 1000 || amt > 1000000) { toast("1,000원 ~ 1,000,000원 사이로 적어 주세요"); return; }
      resist(amt, "직접 입력"); return;
    }
    if (a === "build") { building = true; trading = false; draw(); return; }
    if (a === "buildoff") { building = false; draw(); return; }
    if (/^b\d+$/.test(a)) { doBuild(+a.slice(1)); return; }
    if ((a === "bseoul" || a === "bbusan") && G.setup) { G.board = a === "bbusan" ? "busan" : "seoul"; tokSwap(G.board); applyBoard(G.board); save(); draw(); toast(G.board === "busan" ? "🌊 부산 보드, 해운대/광안리/서면에서 한 판!" : "🏙️ 서울 보드로 돌아왔어요"); return; }
    if (/^winsav\d+$/.test(a)) { winSave(+a.slice(6)); return; }
    if (a === "mnormal" || a === "mquick") { G.mode = a === "mquick" ? "quick" : "normal"; save(); draw(); return; }
    if (a === "snd") { SND = !SND; LS.set("pp-town-sound", SND ? "1" : "0"); draw(); if (SND) sfx("coin"); return; }
    if (a === "fast") { FAST = !FAST; LS.set("pp-town-fast", FAST ? "1" : "0"); draw(); toast(FAST ? "⏩ 빨리 감기 켰어요" : "▶️ 보통 속도로 돌아왔어요"); return; }
    if (/^toklock\d+$/.test(a)) { var xt = XTOK[+a.slice(7)]; toast("🔒 " + xt[0] + " " + xt[1] + ", " + xt[3]); return; }
    if (a.indexOf("tok") === 0) { G.tok = a.slice(3); save(); draw(); buzz(10); return; }
    if (a === "n2" || a === "n3") { if (BOOT.demo) startGame(a === "n2" ? 2 : 3); else feeGate(a === "n2" ? 2 : 3); return; }
    if (/^rps[rsp]$/.test(a) && pendingResolve) { var rr = pendingResolve; pendingResolve = null; G.pending = null; draw(); buzz(10); rr(a.slice(3)); return; }
    if ((a === "yes" || a === "no") && pendingResolve) { var r = pendingResolve; pendingResolve = null; G.pending = null; r(a === "yes"); return; }
    if (a === "new") { toSetup(); }
    if (a === "daily") { if (busy) return; startDaily(); return; }
    if (a === "dshare") { shareDaily(); return; }
    if (a === "hlsheet") { highlightSheet(); return; }
    if (a === "shop") { shopSheet(); return; }
    if (a.indexOf("shoptab_") === 0) { SHOP_TAB = a.slice(8); shopSheet(); return; }
    if (a.indexOf("shopbuy_") === 0) { shopBuy(a.slice(8)); return; }
    if (a === "shoppvx") { SHOP_PV = null; themeApply(); shopSheet(); return; }
    if (a.indexOf("shop_") === 0) { shopTap(a.slice(5)); return; }
    if (a === "season") { spSheet(); return; }
    if (/^sp_\d+$/.test(a)) { spClaim(+a.slice(3)); return; }
    if (a === "cdex") { cdexSheet(); return; }
    if (a === "league") { var shl = document.getElementById("sheet"); if (!shl) return; shl.onclick = null; shl.innerHTML = '<div class="grab"></div>' + leagueHTML(true) + '<button class="ghost" data-town="moreclose" style="width:100%;margin-top:10px">닫기</button>'; document.body.classList.add("sheet-open"); return; }
    if (a === "rcptclose") { var rc = document.getElementById("twrcpt"); if (rc) rc.remove(); return; }
  }, true);

  document.addEventListener("keydown", function (ev) {
    if (ev.key !== "Enter" || !ev.target) return;
    if (ev.target.id === "aucv") { var b = document.querySelector('[data-town="aucbid"]'); if (b) b.click(); }
    if (ev.target.id === "swask") { var b5 = document.querySelector('[data-town="pofh"]'); if (b5) b5.click(); }
    if (ev.target.id === "tofr") { var b2 = document.querySelector('[data-town="ofc"]'); if (b2) b2.click(); }
  });

  // 챌린지 탭 카드
  window.townCard = function () {
    load();
    var left = rollsLeft(), devs = G.pl.slice(1).map(function (p) { return p.out ? "💀" : p.e; }).join("");
    return '<div class="card towncard"><div class="twc-top"><div class="twc-e">🏙️</div><div><div class="label">미니게임, 티끌 타운</div>' +
      '<div class="twc-t">아낀 돈으로 땅 사고 호텔 세워서<br>악마들을 파산시켜요</div></div></div>' +
      '<div class="twc-news">📰 오늘 게임 속 소식: ' + todayEvent().e + " " + todayEvent().n + ", " + todayEvent().d + "</div>" +
      '<div class="twc-row"><span>🐷 나 ' + (G.setup ? "새 판 준비" : wonS(me().cash) + "원") + "</span><span>VS 악마 " + (G.setup ? "👹😈👺" : devs) + "</span><span>🏆 " + (G.wins || 0) + "승</span></div>" +
      (feeTotal() ? '<div class="twc-fee">🐷 게임비로 진짜 저금한 돈 <b>' + won(feeTotal()) + "</b></div>" : "") +
      '<button class="primary" data-town="open">' + (G.setup || G.over ? "🎲 새 판 하러 가기" : "🎲 이어서 하기") + "</button></div>";
  };
  window.openTown = openTown; window.closeTown = closeTown;
  window.townRolls = function () { try { load(); return rollsLeft(); } catch (e) { return 0; } };

  // 새 주사위가 생기면 앱을 열 때 한 번 알려줘요
  var noticeTries = 0;
  setTimeout(function notice() {
    try {
      if (BOOT.demo || typeof PARSED === "undefined" || !PARSED) return;
      if ((document.getElementById("cdov") || document.body.classList.contains("sheet-open")) && noticeTries++ < 30) { setTimeout(notice, 2000); return; }
      load();
      var e = rollStats().earned;
      if (G.seen == null) { G.seen = e; save(); return; }
      if (false) {
        var n = e - G.seen; G.seen = e; save();
        var msg = "🎲 지난 기록으로 주사위 " + n + "개가 생겼어요. 티끌 타운에서 굴려요";
        if (typeof toastAction === "function") toastAction(msg, "굴리기", openTown, 6000); else toast(msg);
      }
    } catch (err) {}
  }, 2500);

  // 스타일
  try { if (!document.getElementById("pxfont")) { var lk = document.createElement("link"); lk.id = "pxfont"; lk.rel = "stylesheet"; lk.href = "https://fonts.googleapis.com/css2?family=Press+Start+2P&display=swap"; document.head.appendChild(lk); } } catch (e) {}
  var css = document.createElement("style");
  css.textContent = [
    ".towncard{background:linear-gradient(135deg,#1f2a44,#2d3f6b);color:#fff}",
    ".towncard .label{color:rgba(255,255,255,.7)}",
    ".twc-top{display:flex;gap:14px;align-items:center}.twc-e{font-size:40px}",
    ".twc-t{font-size:16px;font-weight:700;line-height:1.4;margin-top:4px}",
    ".twc-fee{margin-top:8px;font-size:13px;color:#ffd9e6;background:rgba(255,120,170,.14);border-radius:10px;padding:8px 10px}.twc-fee b{color:#fff}",
    ".feejar{margin-top:10px;background:var(--fill);border-radius:12px;padding:10px 12px}.fj-h{display:flex;justify-content:space-between;gap:8px;font-size:12.5px}.fj-h span{color:var(--text2)}.fj-h b{font-size:12.5px;white-space:nowrap}",
    ".fj-bar{height:8px;border-radius:4px;background:rgba(0,0,0,.08);margin:6px 0 4px;overflow:hidden}.fj-bar i{display:block;height:100%;border-radius:4px;background:linear-gradient(90deg,#ff9ec4,#f06292)}.feejar small{font-size:11px;color:var(--text3)}",
    ".twc-news{margin-top:12px;font-size:13px;background:rgba(255,211,77,.16);color:#ffe08a;border-radius:10px;padding:8px 10px;font-weight:600}",
    ".twc-row{display:flex;gap:8px;margin:12px 0 4px;font-size:13px;font-weight:600}.twc-row span{background:rgba(255,255,255,.12);border-radius:10px;padding:6px 10px;white-space:nowrap}.twc-row{flex-wrap:wrap}@media (max-width:374px){.twc-row{font-size:12px;gap:6px}.twc-row span{padding:6px 8px}}",
    ".towncard .primary{background:#ffd34d;color:#1f2a44}",
    "body.town-open{overflow:hidden}",
    "body.town-open #sheet-bg{z-index:44}body.town-open #sheet{z-index:45}body.town-open #toast,body.town-open #tip{z-index:50}",
    "#town{position:fixed;inset:0;z-index:40;background:var(--bg);overflow:auto;-webkit-overflow-scrolling:touch;display:none;padding:calc(8px + env(safe-area-inset-top)) 8px calc(24px + env(safe-area-inset-bottom))}",
    "body.town-open #town{display:block}",
    ".tw-top{display:flex;align-items:center;justify-content:space-between;max-width:560px;margin:0 auto 8px}",
    ".tw-top>div{text-align:center}.tw-top b{display:block;font-size:18px}.tw-top small{font-size:12px;color:var(--text2)}",
    ".tw-news{max-width:560px;margin:0 auto 8px;display:flex;align-items:center;gap:8px;background:#1f2a44;color:#fff;border-radius:12px;padding:8px 12px;font-size:13px;flex-wrap:wrap}",
    ".tw-news .infl{margin-left:auto;font-size:12px;font-weight:800;color:#ff9b8f;background:rgba(255,120,110,.15);border-radius:8px;padding:2px 7px}",
    ".tw-news .nb{font-size:11px;background:#ffd34d;color:#1f2a44;border-radius:6px;padding:2px 6px;font-weight:700}.tw-news small{color:rgba(255,255,255,.75);font-size:12px}",
    ".tw-board{display:grid;grid-template-columns:repeat(7,1fr);grid-template-rows:repeat(10,1fr);gap:2px;max-width:480px;margin:0 auto;aspect-ratio:7/10;background:#2e7d4f;padding:3px;border-radius:14px}",
    ".tw-t{position:relative;background:#fbf7ec;border-radius:6px;display:flex;flex-direction:column;align-items:center;justify-content:center;overflow:hidden;color:#1d2b22;min-width:0;padding-top:5px}",
    ".tw-t.corner{background:#fff3c4}",
    ".tw-t .band{position:absolute;top:0;left:0;right:0;height:6px}",
    ".tw-t .band.full{height:8px}.tw-t .band.full::after{content:'★';position:absolute;top:-3px;left:50%;transform:translateX(-50%);font-size:8px;color:#fff;font-style:normal}",
    ".tw-t .te{font-size:clamp(13px,3.8vw,20px);line-height:1}",
    ".tw-t .tn{font-size:clamp(8px,2.2vw,11px);font-weight:700;white-space:nowrap;letter-spacing:-.5px;max-width:100%;overflow:hidden;text-overflow:ellipsis;line-height:1.2}",
    ".tw-t .tb{font-size:clamp(7px,2vw,10px);line-height:1;letter-spacing:-2px;min-height:1px}",
    ".tw-t .tp{font-size:clamp(7px,2vw,10px);color:#5b6b60;font-weight:700;line-height:1.2}",
    ".tw-t.canbuild{animation:glow .9s ease-in-out infinite alternate;cursor:pointer}",
    "@keyframes glow{from{background:#fbf7ec}to{background:#ffe680}}",
    ".tok{position:absolute;font-size:clamp(11px,3.2vw,16px);filter:drop-shadow(0 1px 2px rgba(0,0,0,.4));animation:hop .25s ease;line-height:1}",
    ".tok.t0{bottom:0;left:0}.tok.t1{bottom:0;right:0}.tok.t2{top:6px;left:0}.tok.t3{top:6px;right:0}",
    "@keyframes hop{0%{transform:translateY(-8px) scale(1.15)}100%{transform:none}}",
    ".tw-center{grid-row:2/10;grid-column:2/7;background:#fbf7ec;border-radius:10px;padding:7px;display:flex;flex-direction:column;gap:5px;color:#1d2b22;overflow:hidden}",
    ".tw-pl{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:4px}.tw-pl>.pl{min-width:0}",
    ".pl{border-radius:8px;padding:3px 6px;font-size:10.5px;font-weight:600;background:#fff;box-shadow:inset 3px 0 0 var(--pc);display:grid;grid-template-columns:1fr auto;column-gap:4px;line-height:1.3;transition:background .2s}",
    ".pl span{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.pl span small{color:#8a8f98;font-size:9px}",
    ".pl b{font-size:11.5px;font-variant-numeric:tabular-nums;text-align:right}.pl>small{grid-column:1/3;color:#6b7684;font-size:9.5px}",
    ".pl.out{opacity:.45}.pl.out b{text-decoration:line-through}.pl.now{background:#fff1a8}",
    ".tw-roll{display:flex;align-items:center;gap:6px}.tw-roll .primary{flex:1;height:40px;margin:0;font-size:14px}",
    ".buildbtn{width:44px;height:40px;border:0;border-radius:12px;background:#ffd34d;font-size:18px;position:relative;line-height:1;flex:none}",
    ".buildbtn small{position:absolute;top:-4px;right:-4px;background:#e0453a;color:#fff;border-radius:9px;font-size:10px;font-weight:700;padding:1px 5px}",
    ".die{font-size:28px;line-height:1;min-width:50px;text-align:center;letter-spacing:-2px}.die.spin{animation:spin .14s linear infinite}",
    ".die.pop{animation:diepop .35s ease}@keyframes diepop{0%{transform:scale(1.5)}100%{transform:none}}",
    "@keyframes spin{to{transform:rotate(360deg)}}",
    "#twdice{position:fixed;left:50%;top:44%;transform:translate(-50%,-50%);display:none;gap:34px;z-index:55;perspective:700px;pointer-events:none}",
    "#twdice.show{display:flex}#twdice.hide{opacity:0;transition:opacity .3s}",
    "#twdice.bounce{animation:dbounce 1.2s cubic-bezier(.3,.6,.4,1)}",
    "@keyframes dbounce{0%{transform:translate(-50%,-150%) scale(.6)}35%{transform:translate(-50%,-50%) scale(1.05)}55%{transform:translate(-50%,-62%)}75%{transform:translate(-50%,-50%)}88%{transform:translate(-50%,-54%)}100%{transform:translate(-50%,-50%)}}",
    ".dwrap{position:relative;width:66px;height:66px}",
    ".dshadow{position:absolute;left:6px;right:6px;bottom:-26px;height:14px;border-radius:50%;background:radial-gradient(closest-side,rgba(0,0,0,.35),transparent);filter:blur(2px);animation:dsh 1.2s ease-out}",
    "@keyframes dsh{0%{transform:scale(.3);opacity:.2}35%{transform:scale(1.1);opacity:1}55%{transform:scale(.8)}75%{transform:scale(1)}100%{transform:scale(1)}}",
    ".cube{width:66px;height:66px;position:relative;transform-style:preserve-3d}",
    ".face{position:absolute;inset:0;border-radius:15px;padding:11px;display:grid;grid-template-columns:repeat(3,1fr);grid-template-rows:repeat(3,1fr);backface-visibility:hidden;" +
      "background:radial-gradient(120% 120% at 28% 22%,#ffffff 0%,#f6f3ec 45%,#e4ded1 100%);" +
      "box-shadow:inset 0 0 0 1px rgba(255,255,255,.7),inset 0 -7px 12px rgba(80,60,30,.13),inset 0 5px 9px rgba(255,255,255,.9),0 0 0 .5px rgba(0,0,0,.12)}",
    ".face i{display:block}",
    ".face .pip{width:12px;height:12px;border-radius:50%;place-self:center;background:radial-gradient(circle at 40% 35%,#3a4256,#141925 70%);box-shadow:inset 0 2px 3px rgba(0,0,0,.65),0 1px 0 rgba(255,255,255,.9)}",
    ".face.f1 .pip{width:17px;height:17px;background:radial-gradient(circle at 40% 35%,#ff6a55,#b3170c 70%)}",
    ".f1{transform:translateZ(33px)}.f6{transform:rotateY(180deg) translateZ(33px)}.f2{transform:rotateY(90deg) translateZ(33px)}",
    ".f5{transform:rotateY(-90deg) translateZ(33px)}.f3{transform:rotateX(90deg) translateZ(33px)}.f4{transform:rotateX(-90deg) translateZ(33px)}",
    ".tw-wait{font-size:10.5px;color:#5b6b60;text-align:center}",
    ".tw-roll .primary.reopen{background:linear-gradient(180deg,#ff9fbf,#ef5f8c);color:#fff;box-shadow:0 4px 0 #b03a62;animation:pulse 1.1s ease-in-out infinite}",
    ".tw-more2{display:flex;align-items:center;justify-content:space-between;gap:6px;margin-top:-2px}",
    ".tw-more2 button{border:0;background:#eef2ff;color:#3b4ea8;font-weight:800;font-size:12px;border-radius:10px;padding:6px 9px;position:relative}",
    ".tw-more2 .dot{position:absolute;top:-3px;right:-3px;width:9px;height:9px;border-radius:50%;background:#e0453a}",
    ".tw-more2 span{font-size:11px;color:#6b7486;font-weight:600}",
    ".feebox{display:grid;grid-template-columns:44px 1fr;gap:4px 10px;align-items:center;background:linear-gradient(135deg,#fff4d6,#ffe3ec);border-radius:16px;padding:12px;margin:6px 0 8px;color:#3b2a00}",
    ".feebox .fee-e{font-size:32px;grid-row:1/3;text-align:center}.feebox b{font-size:14.5px}.feebox small{display:block;font-size:12px;color:#7a5d2a;line-height:1.45;margin-top:2px}",
    ".feebox .primary{grid-column:1/3;height:46px;margin:6px 0 0;border-radius:12px;background:linear-gradient(180deg,#ff8fb1,#ef5f8c)}.feebox.big .fee-e{font-size:40px}",
    ".mr{display:flex;align-items:center;gap:12px;padding:12px 0;border-top:1px solid var(--line)}.mr>div{flex:1;min-width:0}.mr b{display:block;font-size:15px}.mr small{display:block;font-size:12.5px;color:var(--text2);margin-top:2px;line-height:1.4}",
    ".mr.col{flex-direction:column;align-items:stretch}.mrh{display:flex;gap:12px;align-items:center}",
    ".me2{font-size:26px;width:36px;text-align:center;flex:none}",
    ".mb{border:0;border-radius:12px;background:var(--accent,#3182f6);color:#fff;font-weight:700;font-size:14px;padding:9px 14px;flex:none}.mb:disabled{background:var(--fill);color:var(--text3)}",
    ".rgrid{display:grid;grid-template-columns:repeat(4,1fr);gap:6px;margin-top:10px}",
    ".rgrid button{border:0;border-radius:12px;background:var(--fill);padding:8px 2px;font-size:12px;font-weight:700;color:var(--text);line-height:1.3}",
    ".rgrid button span{display:block;font-size:20px}.rgrid button small{display:block;font-size:10.5px;color:var(--text2);font-weight:500}.rgrid button:disabled{opacity:.4}",
    ".tw-prewarn{color:#c2410c!important;font-weight:700}.tw-ask b{display:block;font-size:13px}.tw-ask small{display:block;font-size:10.5px;color:#5b6b60;margin-top:2px;line-height:1.35}",
    ".tw-btns{display:flex;gap:6px;margin-top:6px}.tw-btns button{flex:1;min-height:38px;margin:0;font-size:14px;line-height:1.2}.tw-btns small{font-size:12px}",
    ".tw-setup{text-align:center;margin:auto 0}.tw-setup b{display:block;font-size:14px}.tw-setup>small{display:block;font-size:11px;color:#5b6b60;line-height:1.4}",
    ".tw-setup .tw-btns button{min-height:50px}",
    ".seg2{display:grid;grid-template-columns:1fr 1fr;gap:4px;margin:4px 0}",
    ".seg2 button{border:0;border-radius:10px;background:#f1f3f8;font-size:12.5px;font-weight:700;padding:6px 2px;color:#25304a;line-height:1.25}",
    ".seg2 button small{display:block;font-size:11px;font-weight:500;color:#5b6475}",
    ".seg2 button.on{background:#fff1a8;box-shadow:inset 0 0 0 2px #ffb300}",
    ".sndb{font-size:17px}.tw-tb{display:flex;gap:2px}.fastb{font-size:17px;opacity:.55}.fastb.on{opacity:1;background:rgba(255,211,77,.18);border-radius:12px}",
    ".tok-grid{display:grid;grid-template-columns:repeat(4,1fr);gap:4px;margin:4px 0}",
    ".tokb{border:0;border-radius:10px;background:#fff;font-size:22px;height:38px;box-shadow:inset 0 0 0 1.5px #e3e0d4}",
    ".tokb.on{background:#fff1a8;box-shadow:inset 0 0 0 2.5px #18a058;transform:scale(1.06)}",
    ".tw-card{background:#1f2a44;color:#fff;border-radius:10px;padding:7px;text-align:center;animation:cardin .35s ease}",
    ".tw-card span{font-size:22px;display:block}.tw-card b{display:block;font-size:12.5px;margin-top:2px}.tw-card small{font-size:11px;opacity:.82}",
    "@keyframes cardin{from{transform:rotateY(90deg)}to{transform:none}}",
    ".tw-log{font-size:10.5px;line-height:1.35;color:#3d4b42;display:flex;flex-direction:column;gap:2px;min-height:0;overflow:hidden}",
    ".tw-log div{display:flex;gap:4px}.tw-log div:first-child{font-weight:700;color:#1d2b22}",
    ".tw-over{text-align:center;font-size:24px;display:flex;flex-direction:column;align-items:center;gap:1px}",
    ".tw-over b{font-size:15px}.tw-over small{font-size:10.5px;color:#5b6b60}.tw-over .primary{height:36px;margin-top:4px;font-size:14px}",
    ".tw-recap{display:block;margin-top:2px;color:#3d4b42!important;font-weight:600}",
    ".tw-fx{position:fixed;z-index:60;transform:translate(-50%,0);font-weight:800;font-size:13px;pointer-events:none;white-space:nowrap;text-shadow:0 1px 0 #fff,0 0 6px rgba(255,255,255,.9);animation:fxup 1.2s ease-out forwards;font-variant-numeric:tabular-nums}",
    ".tw-fx.up{color:#11883f}.tw-fx.down{color:#d0362b}",
    "@keyframes fxup{0%{opacity:0;transform:translate(-50%,6px) scale(.8)}15%{opacity:1;transform:translate(-50%,0) scale(1.1)}100%{opacity:0;transform:translate(-50%,-38px) scale(1)}}",
    ".tw-earn,.tw-pf,.tw-shelf,.tw-more{max-width:560px;margin:10px auto 0;background:var(--card);border-radius:12px;padding:10px 12px;font-size:13px;line-height:1.5}",
    ".tw-earn span{color:var(--text2);font-size:12px}",
    ".pf-h{font-size:13px;font-weight:700;margin-bottom:4px}.pf-h small{display:block;font-weight:500;color:var(--text2);font-size:11.5px}",
    ".pf-row{display:flex;align-items:center;gap:8px;font-size:13px;padding:5px 0;border-top:1px solid var(--line)}",
    ".pf-row i{width:6px;height:24px;border-radius:3px;flex:none}.pf-row span{flex:1;min-width:0}",
    ".pf-row small{display:block;color:var(--text2);font-size:11px}.pf-row b{font-size:13px;font-variant-numeric:tabular-nums}",
    ".sh-grid{display:grid;grid-template-columns:repeat(4,1fr);gap:6px;margin-top:4px}",
    ".sh{background:var(--fill);border-radius:10px;padding:8px 2px;text-align:center}.sh span{font-size:20px;filter:grayscale(1);opacity:.35}.sh small{display:block;font-size:10.5px;color:var(--text3);margin-top:2px;line-height:1.25}",
    ".sh.on span{filter:none;opacity:1}.sh.on small{color:var(--text);font-weight:600}",
    ".tw-more summary{font-weight:600;color:var(--text2)}.tw-more div{display:flex;gap:6px;padding:4px 0;border-top:1px solid var(--line)}",
    "@media (prefers-reduced-motion: reduce){.wander span,.wd-face,.wheelbtn,.potb.big,.pl.boss,.tw-t.nearme,.mole-wrap,.bill,.sig path,.impact,#town.shake,.paper,.loanbar.urgent,.tok,.tw-card,.die.spin,.die.pop,.tw-t.canbuild{animation:none}.tw-fx{display:none}.tw-t.canbuild{background:#ffe680}}",
    // ── v72 밤의 도시 테마 ──
    "#town{background:radial-gradient(130% 70% at 50% 0%,#2a3a78 0%,#141c3d 55%,#0b1026 100%);color:#eef1f8;--card:#1c2549;--text:#eef1f8;--text2:#aab3c9;--text3:#7f89a3;--line:rgba(255,255,255,.08);--fill:rgba(255,255,255,.07);--press:rgba(255,255,255,.12)}",
    "#town .iconbtn{color:#cfd6e8}.tw-top b{font-size:20px;letter-spacing:-.5px}.tw-top small{color:#aab3c9}",
    ".tw-news{background:rgba(255,211,77,.1);box-shadow:inset 0 0 0 1px rgba(255,211,77,.35);color:#ffeaa8}",
    ".tw-board{background:linear-gradient(160deg,#30418a,#1a2350);padding:4px;gap:3px;border-radius:18px;box-shadow:0 18px 40px rgba(0,0,0,.45),inset 0 0 0 1px rgba(255,255,255,.1)}",
    ".tw-t{background:#fff;border-radius:8px;padding:0;justify-content:flex-start;box-shadow:0 2px 0 rgba(0,0,0,.22)}",
    ".tw-t.sp{background:var(--sb);justify-content:center;gap:1px}.tw-t.sp .te{font-size:clamp(15px,4.4vw,22px)}.tw-t.sp .tn{font-size:clamp(8px,2.2vw,10.5px);color:#3d4b42}",
    ".tw-t.corner .te{font-size:clamp(18px,5.4vw,26px)}.tw-t.corner{box-shadow:0 2px 0 rgba(0,0,0,.22),inset 0 0 0 2px rgba(255,255,255,.7)}",
    ".tw-t .th{width:100%;background:var(--gc);color:#fff;font-size:clamp(8.5px,2.45vw,11.5px);font-weight:800;text-align:center;padding:3px 1px 2px;letter-spacing:-.6px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;text-shadow:0 1px 1px rgba(0,0,0,.25);line-height:1.15}",
    ".tw-t .tbd{flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:1px;width:100%}",
    ".tw-t .tp{font-size:clamp(9px,2.6vw,12px);font-weight:800;color:#25304a;font-variant-numeric:tabular-nums}",
    ".tw-t .tb{font-size:clamp(8px,2.2vw,11px);letter-spacing:-2px}",
    ".tw-t.owned{background:color-mix(in srgb,var(--oc) 15%,#fff);box-shadow:inset 0 -3px 0 var(--oc),0 2px 0 rgba(0,0,0,.22)}.tw-t.owned .tp{color:var(--oc)}",
    ".tw-t .own{position:absolute;left:1px;bottom:2px;font-size:9px;line-height:1}",
    ".tw-t.canbuild{animation:glow2 .8s ease-in-out infinite alternate}@keyframes glow2{from{box-shadow:0 0 0 2px #ffd34d}to{box-shadow:0 0 0 3px #fff,0 0 14px #ffd34d}}",
    ".tok{width:clamp(17px,4.8vw,22px);height:clamp(17px,4.8vw,22px);border-radius:50%;background:#fff;display:grid;place-items:center;font-size:clamp(11px,3.2vw,15px);box-shadow:0 0 0 2px var(--pc),0 2px 5px rgba(0,0,0,.4);filter:none;z-index:2}",
    ".tw-t .tks{display:flex;justify-content:center;align-items:center;width:100%;flex:none;padding-bottom:2px;position:relative;z-index:2}",
    ".tw-t .tks .tok{position:static;width:clamp(14px,4vw,18px);height:clamp(14px,4vw,18px);font-size:clamp(9px,2.7vw,12px);box-shadow:0 0 0 1.5px var(--pc),0 1px 3px rgba(0,0,0,.35)}",
    ".tw-t .tks .tok+.tok{margin-left:-3px}",
    ".tw-t.sp .tks{padding-bottom:0;margin-top:1px}.tw-t.sp:has(.tks) .te{font-size:clamp(12px,3.6vw,18px)}",
    ".tw-t.prop .tbd{min-height:0;overflow:hidden}",
    ".tw-t .lvc{font-style:normal;font-size:.78em;margin-right:2px;letter-spacing:-1px;background:color-mix(in srgb,var(--oc,#888) 22%,#fff);border-radius:4px;padding:0 2px 0 1px;vertical-align:1px}",
    ".tw-center{background:rgba(255,255,255,.97);border-radius:14px;padding:8px;gap:7px;box-shadow:inset 0 0 0 1px rgba(0,0,0,.04)}",
    ".tw-pl{gap:5px}",
    ".pl{display:flex;align-items:center;gap:6px;background:#f3f5fa;border-radius:12px;padding:5px 6px;box-shadow:none;transition:box-shadow .2s,background .2s}",
    ".pl .av{font-style:normal;width:28px;height:28px;border-radius:50%;background:#fff;display:grid;place-items:center;font-size:16px;flex:none;box-shadow:0 0 0 2px var(--pc)}",
    ".pl .pm{min-width:0;flex:1;line-height:1.15}.pl .pm span{display:block;font-size:11px;color:#5b6475;white-space:normal;word-break:keep-all;overflow-wrap:anywhere;line-height:1.2;letter-spacing:-.2px}.pl .pm span small{display:block;font-size:9px}",
    ".pl .pm b{display:block;font-size:14px;color:#151b2b;text-align:left;letter-spacing:-.3px}.pl .pm small{display:block;font-size:9.5px;color:#8a93a6}",
    ".pl.now{background:#fff;box-shadow:0 0 0 2px var(--pc),0 0 14px color-mix(in srgb,var(--pc) 45%,transparent)}",
    ".pl.out{opacity:.4}",
    ".tw-roll .primary{height:46px;border-radius:14px;background:linear-gradient(180deg,#ffdb5c,#ffb300);color:#3b2a00;font-weight:800;font-size:15px;box-shadow:0 4px 0 #c98700;transition:transform .08s}",
    ".tw-roll .primary:active{transform:translateY(3px);box-shadow:0 1px 0 #c98700}.tw-roll .primary:disabled{background:#dfe3ea;color:#8a93a6;box-shadow:none}",
    ".autobtn{height:46px;width:46px;border:0;border-radius:14px;background:linear-gradient(180deg,#8fa8ff,#5b74e6);box-shadow:0 4px 0 #3c52b8;font-size:20px;flex:none}",
    ".tw-roll .primary.autoon{background:linear-gradient(180deg,#8fa8ff,#5b74e6);color:#fff;box-shadow:0 4px 0 #3c52b8;animation:pulse 1.2s ease-in-out infinite}",
    "@keyframes pulse{50%{filter:brightness(1.12)}}",
    ".tradebtn{height:46px;width:46px;border:0;border-radius:14px;background:linear-gradient(180deg,#ffb3c7,#ef6f93);box-shadow:0 4px 0 #b8466a;font-size:20px;flex:none}",
    ".tw-t.cantrade{animation:glow3 .8s ease-in-out infinite alternate;cursor:pointer}@keyframes glow3{from{box-shadow:0 0 0 2px #ef6f93}to{box-shadow:0 0 0 3px #fff,0 0 14px #ef6f93}}",
    ".trade-deed{display:flex;justify-content:center;padding:6px 0}.trade-deed .deed{transform:none}",
    ".offers{display:grid;grid-template-columns:repeat(3,1fr);gap:8px}.offers .primary{height:auto;padding:10px 4px;margin:0;font-size:15px;line-height:1.3}.offers small{display:block;font-size:12px;opacity:.9}",
    ".tw-acts{display:grid;grid-template-columns:repeat(auto-fit,minmax(62px,1fr));gap:5px}.tw-acts:empty{display:none}",
    ".tw-acts .act{flex:1;border:0;border-radius:11px;font-size:12.5px;font-weight:800;padding:7px 2px;color:#fff;white-space:nowrap}",
    ".a-auto{background:linear-gradient(180deg,#8fa8ff,#5b74e6);box-shadow:0 3px 0 #3c52b8}.a-trade{background:linear-gradient(180deg,#ffb3c7,#ef6f93);box-shadow:0 3px 0 #b8466a}",
    ".a-build{background:linear-gradient(180deg,#5fe3c8,#1fb497);box-shadow:0 3px 0 #13806b}.a-build b{background:#e0453a;border-radius:8px;padding:0 5px;margin-left:2px}",
    ".tw-acts .act:active{transform:translateY(2px);box-shadow:none}",
    ".buildbtn{height:46px;width:48px;border-radius:14px;background:linear-gradient(180deg,#5fe3c8,#1fb497);box-shadow:0 4px 0 #13806b}",
    ".die{font-size:30px}",
    ".tw-btns .primary{border-radius:12px}.tw-ask{background:#f6f8fc;border-radius:12px;padding:8px}",
    ".tw-log{font-size:11px;color:#4b5568}.tw-log div:first-child{color:#151b2b}",
    ".tw-earn,.tw-pf,.tw-shelf,.tw-more{box-shadow:inset 0 0 0 1px rgba(255,255,255,.06)}",
    ".tw-fx{text-shadow:0 1px 0 rgba(0,0,0,.6),0 0 8px rgba(0,0,0,.4)}.tw-fx.up{color:#5cf09a}.tw-fx.down{color:#ff8a80}",
    // 내 땅 vs 남의 땅
    ".tw-t.owned.mine{background:color-mix(in srgb,var(--oc) 24%,#fff);box-shadow:inset 0 0 0 3px var(--oc),0 0 10px color-mix(in srgb,var(--oc) 60%,transparent)}",
    ".tw-t.owned.theirs{background:repeating-linear-gradient(135deg,color-mix(in srgb,var(--oc) 22%,#fff) 0 5px,color-mix(in srgb,var(--oc) 9%,#fff) 5px 10px);box-shadow:inset 0 0 0 2.5px var(--oc),0 2px 0 rgba(0,0,0,.22)}",
    ".tw-t .oe{font-style:normal;font-size:.9em;margin-right:1px}",
    ".tw-legend{max-width:480px;margin:8px auto 0;display:flex;flex-wrap:wrap;gap:6px;justify-content:center}",
    ".lg{display:inline-flex;align-items:center;gap:5px;font-size:12px;font-weight:700;color:#eef1f8;background:rgba(255,255,255,.07);border-radius:999px;padding:4px 10px 4px 6px}",
    ".lg i{width:14px;height:14px;border-radius:4px;box-shadow:inset 0 0 0 2px var(--oc)}",
    ".lg.mine i{background:color-mix(in srgb,var(--oc) 45%,#fff)}.lg.theirs i{background:repeating-linear-gradient(135deg,color-mix(in srgb,var(--oc) 45%,#fff) 0 3px,#fff 3px 6px)}",
    ".deeds{display:flex;gap:12px;overflow-x:auto;padding:10px 4px 16px;margin:0 -4px;scroll-snap-type:x mandatory;scrollbar-width:none}.deeds::-webkit-scrollbar{display:none}",
    ".deed{position:relative;flex:none;width:150px;scroll-snap-align:start;color:#2a2a2a;border-radius:6px;overflow:hidden;font-size:11px;line-height:1.35;" +
      "background:repeating-linear-gradient(0deg,transparent 0 17px,rgba(120,100,60,.05) 17px 18px),linear-gradient(180deg,#fffdf4,#f7f0dc);" +
      "box-shadow:0 8px 18px rgba(0,0,0,.4),inset 0 0 0 1px rgba(120,100,60,.18);transform:rotate(-1.2deg)}",
    ".deed:nth-child(even){transform:rotate(1.1deg)}",
    ".deed .dh{background:var(--gc);color:#fff;text-align:center;padding:7px 6px 6px;border-bottom:2px dashed rgba(255,255,255,.55)}",
    ".deed .dh small{display:block;font-size:8.5px;letter-spacing:2px;opacity:.9}.deed .dh b{display:block;font-size:17px;letter-spacing:-.5px;margin:1px 0}.deed .dh span{font-size:9.5px;opacity:.9}",
    ".deed .db{padding:7px 9px 4px}.deed .dr{display:flex;justify-content:space-between;gap:6px;padding:1.5px 0}.deed .dr span{color:#6d6350}.deed .dr b{font-variant-numeric:tabular-nums}",
    ".deed .dr.hot b{color:#c0392b}.deed .dr.now{background:rgba(255,211,77,.45);border-radius:4px;margin:0 -4px;padding:1.5px 4px}",
    ".deed .dl{display:block;height:1px;background:rgba(120,100,60,.25);margin:4px 0}",
    ".deed .df{display:flex;align-items:center;justify-content:space-between;padding:4px 9px 8px;font-size:9px;color:#8a7d62}",
    ".deed .stamp{font-style:normal;font-weight:900;font-size:10px;color:#d0362b;border:2px solid #d0362b;border-radius:50%;width:30px;height:30px;display:grid;place-items:center;transform:rotate(-14deg);opacity:.85}",
    ".deed .hstamp{position:absolute;top:58px;left:50%;transform:translateX(-50%) rotate(-10deg);font-style:normal;font-weight:900;font-size:13px;color:#d0362b;border:2.5px solid #d0362b;border-radius:8px;padding:2px 8px;background:rgba(255,253,244,.8);white-space:nowrap;opacity:.9}",
    ".deed.big{width:200px;font-size:13px}.deed.big .dh b{font-size:22px}",
    ".dfly{position:fixed;inset:0;z-index:10060;display:grid;place-items:center;pointer-events:none;background:radial-gradient(circle at 50% 45%,rgba(255,212,92,.18),rgba(10,14,30,0) 60%),rgba(10,14,30,0);transition:background-color .6s ease}.dfly.in{background-color:rgba(10,14,30,.5)}.dfly .deed{background-color:#fffaf0}",
    ".dfly-c{opacity:0;will-change:transform,opacity}.dfly-f{display:flex;flex-direction:column;align-items:center;gap:10px}",
    ".dfly-d{position:relative;overflow:hidden;border-radius:12px;background:#fffaf0;box-shadow:0 22px 44px rgba(0,0,0,.42),0 0 0 2px rgba(255,212,92,.35)}.dfly-sh{position:absolute;top:-10%;bottom:-10%;left:0;width:38%;background:linear-gradient(90deg,transparent,rgba(255,255,255,.75),transparent);opacity:0;pointer-events:none}",
    ".dfly-who{display:flex;align-items:center;gap:8px;background:#1b2a44;color:#fff;font-weight:800;font-size:14px;border-radius:999px;padding:6px 12px;box-shadow:0 6px 18px rgba(0,0,0,.3)}.dfly-who i{font-style:normal;color:#ffd45c}",
    ".dfly-t{color:#fff;font-size:15px;text-shadow:0 2px 6px rgba(0,0,0,.5)}",
    ".deedpop{display:flex;flex-direction:column;align-items:center;gap:12px;animation:deedin 1.9s cubic-bezier(.2,.8,.2,1) forwards}",
    ".deedpop>b{font-size:22px;color:#fff;text-shadow:0 2px 10px rgba(0,0,0,.6)}",
    "@keyframes deedin{0%{opacity:0;transform:translateY(40px) rotate(-12deg) scale(.6)}18%{opacity:1;transform:rotate(3deg) scale(1.04)}28%{transform:rotate(-1deg) scale(1)}78%{opacity:1;transform:none}100%{opacity:0;transform:translateY(160px) scale(.5)}}",
    // 📍 내 말 + 카운트다운
    ".tw-board{position:relative}",
    ".tw-t.mehere{z-index:3;box-shadow:0 0 0 3px #fff,0 0 0 5px var(--me,#18a058),0 0 18px 4px rgba(24,160,88,.75)!important;animation:meglow 1s ease-in-out infinite alternate}",
    "@keyframes meglow{to{box-shadow:0 0 0 3px #fff,0 0 0 5px #18a058,0 0 26px 8px rgba(24,160,88,.95)}}",
    ".memk{position:relative;z-index:6;pointer-events:none;display:grid;place-items:center}",
    ".memk i{font-style:normal;width:clamp(30px,8.5vw,40px);height:clamp(30px,8.5vw,40px);border-radius:50%;background:#fff;display:grid;place-items:center;font-size:clamp(18px,5.2vw,24px);" +
      "box-shadow:0 0 0 3px var(--pc),0 0 0 6px rgba(255,255,255,.85),0 6px 14px rgba(0,0,0,.45);position:relative}",
    ".memk i::after{content:'';position:absolute;width:0;height:0;border:7px solid transparent}",
    ".memk.down i{transform:translateY(138%);animation:bdown .9s ease-in-out infinite}.memk.down i::after{top:-15px;border-bottom-color:var(--pc)}",
    ".memk.up i{transform:translateY(-138%);animation:bup .9s ease-in-out infinite}.memk.up i::after{bottom:-15px;border-top-color:var(--pc)}",
    ".memk.left i{transform:translateX(-138%);animation:bleft .9s ease-in-out infinite}.memk.left i::after{right:-15px;border-left-color:var(--pc)}",
    ".memk.right i{transform:translateX(138%);animation:bright .9s ease-in-out infinite}.memk.right i::after{left:-15px;border-right-color:var(--pc)}",
    "@keyframes bdown{50%{transform:translateY(122%)}}@keyframes bup{50%{transform:translateY(-122%)}}@keyframes bleft{50%{transform:translateX(-122%)}}@keyframes bright{50%{transform:translateX(122%)}}",
    ".tw-t .tks .tok{width:clamp(12px,3.4vw,15px);height:clamp(12px,3.4vw,15px);font-size:clamp(8px,2.3vw,10px)}",
    "#twstep{position:fixed;left:50%;top:27%;transform:translate(-50%,-50%);z-index:58;pointer-events:none;opacity:0;transition:opacity .25s}",
    "#twstep.on{opacity:1}",
    ".stn{text-align:center;animation:stpop .26s ease}.stn.first{animation:stin .5s cubic-bezier(.2,.9,.3,1.4)}",
    ".stn{display:inline-flex!important;align-items:baseline;gap:6px;background:rgba(13,30,22,.88);border-radius:999px;padding:6px 16px 7px;box-shadow:0 0 0 2px #18a058,0 8px 20px rgba(0,0,0,.35)}.stn b{display:inline;font-size:26px;font-weight:900;line-height:1;color:#fff;font-variant-numeric:tabular-nums}",
    ".stn small{display:inline;font-size:13px;font-weight:700;color:#bff5d5}",
    "@keyframes stpop{0%{transform:scale(1.35)}100%{transform:scale(1)}}@keyframes stin{0%{opacity:0;transform:scale(.3) rotate(-20deg)}100%{opacity:1;transform:none}}",
    "@media (prefers-reduced-motion: reduce){.memk i,.tw-t.mehere,.stn{animation:none!important}}",
    // 차례 띠, 결과 화면
    "#twturn{position:fixed;left:50%;top:31%;transform:translateX(-50%);z-index:57;pointer-events:none}",
    ".tb2{background:var(--pc);color:#fff;font-weight:800;font-size:16px;border-radius:999px;padding:8px 18px;border:2px solid rgba(255,255,255,.85);white-space:nowrap;box-shadow:0 6px 16px rgba(0,0,0,.35);animation:ntin .3s ease}",
    "#twfs.fs-paper{background:rgba(10,12,24,.85);overflow-y:auto}.pp-wrap{padding:18px 14px 30px;perspective:900px}",
    ".paper{max-width:430px;margin:0 auto;background:#f6f0e1;color:#1d1a14;border-radius:4px;padding:16px 16px 14px;box-shadow:0 20px 60px rgba(0,0,0,.6);font-family:'Nanum Myeongjo','Noto Serif KR','AppleMyungjo','Batang',serif;animation:spinin .9s cubic-bezier(.2,.9,.3,1.1) both}",
    "@keyframes spinin{0%{transform:rotate(-720deg) scale(.05);opacity:0}70%{transform:rotate(8deg) scale(1.04);opacity:1}100%{transform:none}}",
    ".pp-mast{text-align:center;border-bottom:3px double #1d1a14;padding-bottom:6px;margin-bottom:10px;position:relative}.pp-mast small{display:block;font-size:10.5px;letter-spacing:.5px;color:#5a5244}.pp-mast b{display:block;font-family:'Noto Serif KR',serif;font-size:42px;font-weight:900;letter-spacing:8px;line-height:1.15;text-shadow:1px 1px 0 rgba(0,0,0,.08)}",
    ".pp-ex{position:absolute;right:-4px;top:14px;background:#c62828;color:#fff;font-family:-apple-system,sans-serif;font-weight:900;font-size:14px;padding:4px 8px;transform:rotate(12deg);border-radius:3px;box-shadow:0 2px 0 #7a1414}",
    ".pp-h1{font-family:'Noto Serif KR',serif;font-size:24px;line-height:1.32;margin:4px 0 6px;font-weight:900;letter-spacing:-.5px;word-break:keep-all}.pp-dek{font-weight:700;font-size:13.5px;line-height:1.5;margin:0 0 10px;color:#3a352b;word-break:keep-all}",
    ".pp-photo{border:1px solid #1d1a14;padding:6px;margin-bottom:10px;background:#ebe3cf}.pp-pic{font-size:54px;text-align:center;padding:14px 0;background:repeating-linear-gradient(45deg,#d9cfb6 0 2px,#e6ddc6 2px 6px);filter:grayscale(.85) contrast(1.15)}.pp-photo small{display:block;font-size:11px;color:#4a4438;margin-top:5px;line-height:1.4}",
    ".pp-cols{display:grid;grid-template-columns:1fr;gap:0}.pp-art{border-top:1px solid #8a8170;padding:8px 0}.pp-art b{display:block;font-family:'Noto Serif KR',serif;font-weight:700;font-size:15px;line-height:1.35;word-break:keep-all}.pp-art p{margin:3px 0 0;font-size:12.5px;line-height:1.5;color:#3a352b;word-break:keep-all}",
    ".pp-real{border:2px solid #1d1a14;padding:8px 10px;font-size:12.5px;line-height:1.55;margin:8px 0;background:#fffaf0}.pp-ad{border:1px dashed #8a8170;text-align:center;font-size:12px;padding:7px;color:#3a352b;margin-bottom:12px}",
    ".pp-btns{display:flex;gap:8px}.pp-btns button{flex:1;min-height:48px;border-radius:12px;font-size:14.5px;margin:0;font-family:-apple-system,BlinkMacSystemFont,sans-serif}#twfs .pp-btns .ghost{background:#e4dccb;color:#1d1a14}",
    ".paperbtn{display:block;width:100%;margin:10px 0 4px;min-height:46px;border-radius:12px;border:2px solid #1d1a14;background:#f6f0e1;color:#1d1a14;font-weight:800;font-size:14px;font-family:'Nanum Myeongjo','AppleMyungjo',serif}",
    "#town[data-tod] .tw-board::after{content:'';position:absolute;inset:0;border-radius:inherit;pointer-events:none;z-index:30;transition:background 1s}",
    "#town[data-tod=night]{background:radial-gradient(1.5px 1.5px at 12% 6%,#fff,transparent),radial-gradient(1px 1px at 30% 3%,#fff,transparent),radial-gradient(1.5px 1.5px at 55% 8%,#fff,transparent),radial-gradient(1px 1px at 72% 4%,#fff,transparent),radial-gradient(1.5px 1.5px at 88% 9%,#fff,transparent),radial-gradient(1px 1px at 45% 2%,#fff,transparent),radial-gradient(130% 70% at 50% 0%,#141c48 0%,#0a0f2a 55%,#05070f 100%)}",
    "#town[data-tod=night] .tw-t{filter:brightness(.62) saturate(.8) hue-rotate(-8deg)}#town[data-tod=night] .tw-board{background:linear-gradient(160deg,#141a3d,#070a1c)}",
    "#town .tw-board{padding:3.4%}",
    ".tw-lamps{position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:31;overflow:visible}",
    ".lp-wire{fill:none;stroke:rgba(205,215,255,.32);stroke-width:1.1}",
    ".lp-pole{fill:none;stroke:#d6cfbf;stroke-width:3;stroke-linecap:round}.lp-head{fill:#8f8a80;stroke:#5b574f;stroke-width:.8;transition:fill .6s}",
    ".lp-halo{fill:url(#lpG);opacity:0;transition:opacity .8s}.lp-cone{fill:url(#lpC);opacity:0;transition:opacity .8s}",
    ".lp.on .lp-head{fill:#fff3c2;stroke:#f2a733}.lp.on .lp-halo{opacity:1;animation:lampbr 3.4s ease-in-out infinite;animation-delay:calc(var(--d) * -.41s)}.lp.on .lp-cone{opacity:1}",
    "@keyframes lampbr{0%,100%{opacity:.72}50%{opacity:1}}",
    ".lp.ig .lp-head,.lp.ig .lp-cone{animation:lampig .7s steps(1,end) both;animation-delay:calc(var(--d) * 45ms)}.lp.ig .lp-halo{animation:lampig .7s steps(1,end) both,lampbr 3.4s ease-in-out infinite;animation-delay:calc(var(--d) * 45ms),calc(var(--d) * 45ms + .7s)}",
    "@keyframes lampig{0%{opacity:.25}20%{opacity:1}32%{opacity:.3}46%{opacity:1}58%{opacity:.55}70%,100%{opacity:1}}",
    "#town[data-tod=night] .lp-halo{transform:scale(1.25);transform-box:fill-box;transform-origin:center}",
    "@media (prefers-reduced-motion: reduce){.lp-halo,.lp-head,.lp-cone{animation:none!important}}",
    "#town[data-tod=night] .htl svg{filter:brightness(1.5) drop-shadow(0 0 3px #ffe27a) drop-shadow(0 0 9px rgba(255,200,60,1))}",
    "#town[data-tod=night] .tw-board{box-shadow:0 18px 40px rgba(0,0,0,.6),0 0 0 1px rgba(255,255,255,.08),0 -30px 60px -30px rgba(120,140,255,.35)}",
    "#town.shake{animation:shake .5s cubic-bezier(.36,.07,.19,.97)}@keyframes shake{10%,90%{transform:translate(-2px,1px)}20%,80%{transform:translate(4px,-2px)}30%,50%,70%{transform:translate(-7px,3px)}40%,60%{transform:translate(7px,-3px)}}",
    ".impact{position:fixed;left:50%;top:40%;z-index:95;transform:translate(-50%,-50%);text-align:center;pointer-events:none;background:rgba(20,16,44,.9);border-radius:20px;padding:10px 22px 12px;box-shadow:0 14px 40px rgba(0,0,0,.55);animation:slam 1.6s cubic-bezier(.2,1.4,.4,1) both}",
    ".impact b{display:block;font-family:'Black Han Sans',sans-serif;font-size:clamp(44px,14vw,64px);letter-spacing:-1px;-webkit-text-stroke:2px #fff;paint-order:stroke;text-shadow:0 6px 0 rgba(0,0,0,.35),0 0 40px currentColor}",
    ".impact small{display:inline-block;margin-top:6px;font-size:14px;font-weight:800;color:#fff;background:rgba(0,0,0,.55);border-radius:999px;padding:4px 12px}",
    ".impact.loss b{color:#ff3b3b}.impact.gain b{color:#ffc400}",
    "@keyframes slam{0%{transform:translate(-50%,-50%) scale(3);opacity:0}18%{transform:translate(-50%,-50%) scale(.92);opacity:1}26%{transform:translate(-50%,-50%) scale(1.04)}80%{opacity:1;transform:translate(-50%,-50%) scale(1)}100%{opacity:0;transform:translate(-50%,-70%) scale(.9)}}",
    ".sy.roast{animation:roastin 5.2s ease forwards;display:flex;align-items:flex-start;gap:8px;justify-content:center;padding:0 18px}.sy.roast span{font-size:40px;filter:none}",
    ".sy.roast b{position:relative;max-width:260px;text-align:left;font-size:17px;font-weight:800;letter-spacing:-.3px;line-height:1.45;color:#1d2433;background:#fff;border-radius:16px 16px 16px 4px;padding:10px 14px;text-shadow:none;box-shadow:0 10px 30px rgba(0,0,0,.45)}",
    "@keyframes roastin{0%{opacity:0;transform:translateY(16px) scale(.9)}8%{opacity:1;transform:none}88%{opacity:1}100%{opacity:0;transform:translateY(-10px)}}",
    ".fwk{position:fixed;inset:0;width:100%;height:100%;z-index:96;pointer-events:none}",
    ".pp-stock{border-top:1px solid #8a8170;padding:8px 0 4px}.pp-stock>b{display:block;font-size:14px;margin-bottom:6px}.pp-stock svg{width:100%;height:160px;display:block}.pp-ax{display:flex;justify-content:space-between;font-size:10px;color:#8a8170;margin-top:2px}",
    ".pp-lg{display:flex;flex-wrap:wrap;gap:4px 10px;font-size:11px;color:#3a352b;margin-top:5px}.pp-lg i{display:inline-block;width:14px;height:4px;border-radius:2px;margin-right:4px;vertical-align:middle}.pp-lg .me{font-weight:900}",
    ".tw-acts .a-mort{background:#3c5a8a;box-shadow:0 3px 0 #233a60}",
    ".mortbar{font-size:11px;font-weight:700;color:#1b2a44;background:#e6ecf7;border-radius:10px;padding:5px 8px;display:flex;align-items:center;gap:6px;margin-top:4px}.mortbar span{flex:1;min-width:0}.mortbar button{border:0;border-radius:8px;background:#3c5a8a;color:#fff;font-size:11px;font-weight:800;padding:4px 8px}.mortbar button:disabled{opacity:.4}",
    ".mortbar.lend{background:#e7f6ec;color:#0d5a2f}.mortbar.claim{background:#fff3d6;color:#6a4a00}.mortbar.claim button{background:#c98a00}",
    ".tw-t.mort .tbd,.tw-t.mort .th{opacity:.55}.tw-t.mort{background-image:repeating-linear-gradient(135deg,rgba(60,90,138,.16) 0 4px,transparent 4px 9px)}",
    ".tw-t.claimed{outline:2px dashed #c98a00;outline-offset:-3px}",
    ".mortb{position:absolute;left:1px;top:15px;font-style:normal;font-size:9px;line-height:1;background:#3c5a8a;color:#fff;border-radius:6px;padding:2px 3px;z-index:2}.mortb.cl{background:#c98a00}",
    ".mortinfo{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin:8px 0}.mortinfo div{background:var(--fill);border-radius:12px;padding:9px 10px}.mortinfo span{display:block;font-size:11.5px;color:var(--text2)}.mortinfo b{font-size:14px}.mortinfo .up{color:#12a150}.mortinfo .dn{color:#e0453a}",
    "#twfs .fs-top.mort-top{background:#3c5a8a;box-shadow:0 3px 0 #233a60}",
    ".pl .av{position:relative}.pl .av .tg{position:absolute;right:-5px;bottom:-4px;font-style:normal;font-size:11px;line-height:1;background:#fff;border-radius:50%;padding:1px;box-shadow:0 1px 3px rgba(0,0,0,.3)}",
    ".pl[data-town]{cursor:pointer}.pl.goat{background:linear-gradient(135deg,#fff7d6,#ffe08a)!important;box-shadow:0 0 0 2px #d4a017,0 0 14px rgba(212,160,23,.55)!important}",
    ".sy.mm .sy-bb{background:linear-gradient(135deg,#1f1a10,#3a2c0c)!important;border-color:#d4a017!important;color:#ffe9a8!important;box-shadow:0 0 0 1px #d4a017,0 6px 18px rgba(212,160,23,.35)!important}.sy.mm .sy-bb b{font-family:'Nanum Myeongjo','AppleMyungjo',serif;font-weight:700;letter-spacing:.01em;color:#ffe9a8!important}.sy.mm .sy-n{background:#d4a017!important;color:#1f1a10!important;font-weight:800}.sy.mm .sy-n::before{content:'🎩 '}",
    ".prof{display:flex;align-items:center;gap:12px;margin:4px 0 8px}.prof-av{width:58px;height:58px;border-radius:50%;display:grid;place-items:center;font-size:34px;background:var(--fill);box-shadow:0 0 0 3px var(--pc)}.prof b{display:block;font-size:20px}.prof small{font-size:13px;color:var(--text2)}",
    ".prof.goat .prof-av{box-shadow:0 0 0 3px #d4a017,0 0 18px rgba(212,160,23,.7)}.prof-d{font-size:14px;line-height:1.55;margin:0 0 8px;color:var(--text)}",
    ".prof-l{font-size:12.5px;line-height:1.7;background:var(--fill);border-radius:12px;padding:8px 12px;margin:4px 0}.prof-q{font-size:14px;font-weight:700;color:var(--text2);text-align:center;margin-top:10px}",
    ".dexbtn{display:block;width:100%;margin-top:10px;min-height:42px;border:0;border-radius:12px;background:#1f2a44;color:#ffe08a;font-weight:800;font-size:14px}",
    ".dexbar{height:8px;border-radius:4px;background:var(--fill);overflow:hidden;margin:2px 0 10px}.dexbar i{display:block;height:100%;background:linear-gradient(90deg,#ffb300,#e0453a)}",
    ".dex-h{font-size:13px;font-weight:800;color:var(--text2);margin:12px 0 6px}",
    ".dex{display:flex;gap:10px;align-items:center;padding:8px 10px;border-radius:12px;background:var(--fill);margin-bottom:6px;opacity:.55}.dex span{font-size:24px;width:30px;text-align:center}.dex b{display:block;font-size:13.5px;line-height:1.35}.dex small{font-size:11.5px;color:var(--text2)}",
    ".dex.on{opacity:1}.dex.on.bad{box-shadow:inset 3px 0 0 #e0453a}.dex.on.good{box-shadow:inset 3px 0 0 #12a150}",
    ".dexbtn.hallb{background:#3b2a12;color:#ffd54a;margin-top:6px}",
    ".hall{border-radius:14px;padding:10px 12px;margin-top:8px;background:var(--fill);box-shadow:inset 3px 0 0 #9aa3b8}.hall.w{box-shadow:inset 3px 0 0 #12a150}.hall.l{box-shadow:inset 3px 0 0 #e0453a}.hall.mm{background:linear-gradient(135deg,rgba(255,224,138,.35),var(--fill))}",
    ".hall-t{display:flex;justify-content:space-between;align-items:baseline;gap:8px}.hall-t b{font-size:14px}.hall-t span{font-size:11.5px;color:var(--text2)}",
    ".hall-h{font-size:13px;font-weight:700;margin-top:4px;line-height:1.4;word-break:keep-all}.hall-d{font-size:12px;color:var(--text2);margin-top:3px}.hall-s{font-size:11.5px;color:var(--text3);margin-top:3px}",
    ".offer-big span.plain{text-decoration:none}.ctr{margin-top:12px;padding-top:10px;border-top:1px solid var(--line)}.ctr>b{display:block;font-size:14px;margin-bottom:2px}.ctr>small{display:block;font-size:12px;color:var(--text2);margin:10px 0 6px}",
    ".twq-mole{width:100%;margin-top:10px;background:rgba(255,255,255,.12)!important;color:#ffe08a!important;font-weight:800}",
    ".tw-acts .a-mole{background:#7a5636;box-shadow:0 3px 0 #4a321e}.molebtn{width:100%;margin:2px 0 6px}.molepick{background:var(--fill)!important;color:var(--text)!important}",
    "#twfs.fs-mole{background:radial-gradient(120% 80% at 50% 100%,#3a2a1a,#0c1022 70%)}",
    ".mole-stage{flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center;padding:20px 18px;gap:12px}",
    ".mole-wrap{position:relative;display:flex;flex-direction:column;align-items:center;transform:translateY(60px);opacity:0;transition:transform .5s cubic-bezier(.2,1.4,.4,1),opacity .3s}",
    ".mole-stage.up .mole-wrap{transform:none;opacity:1}.mole-stage.bye .mole-wrap{transform:translateY(90px) scaleY(.4);opacity:0;transition:transform .5s ease-in,opacity .5s ease-in}",
    ".mole{width:130px;height:114px;image-rendering:pixelated}.mole .mscroll{opacity:0;transition:opacity .3s}.mole-stage.got .mole .mscroll{opacity:1}.mole-stage.got .mole .mhand{transform:translateY(-3px)}",
    ".mole-say{margin-top:6px;background:#fff;color:#2a1c10;font-weight:800;font-size:15px;border-radius:14px;padding:7px 12px}",
    ".bill{width:100%;max-width:330px;background:#fffdf5;color:#2a2418;border-radius:6px;padding:14px 16px;box-shadow:0 10px 30px rgba(0,0,0,.5);font-family:'Nanum Myeongjo','Noto Serif KR',serif;transform-origin:50% 0;transition:transform .7s cubic-bezier(.5,0,.3,1),opacity .7s,border-radius .7s;background-image:repeating-linear-gradient(0deg,transparent 0 23px,rgba(0,0,0,.05) 23px 24px)}",
    ".bill-h{font-weight:900;font-size:17px;border-bottom:2px dashed #b8ad90;padding-bottom:6px;margin-bottom:6px;display:flex;justify-content:space-between;align-items:baseline}.bill-h small{font-size:11px;color:#8a8170}",
    ".bill-r,.bill-t,.bill-sign{display:flex;justify-content:space-between;gap:10px;font-size:13px;padding:3px 0}.bill-r span,.bill-sign span{color:#8a8170}.bill-t{border-top:1px solid #d8cfb5;margin-top:4px;padding-top:6px;font-size:15px}.bill-t b{font-size:20px;color:#c62828}",
    ".bill-sign{align-items:center;border-top:1px solid #d8cfb5;margin-top:6px;padding-top:6px}.sig{width:130px;height:32px;border-bottom:1px solid #2a2418}.sig path{fill:none;stroke:#1b3a8a;stroke-width:2.2;stroke-linecap:round;stroke-dasharray:260;stroke-dashoffset:260}",
    ".bill.signed .sig path{transition:stroke-dashoffset 1s ease-out;stroke-dashoffset:0}",
    ".bill.roll{transform:translateY(-170px) scale(.16,.06) rotate(-10deg);opacity:0;border-radius:60px}",
    ".trivia{width:100%;max-width:340px;text-align:left;background:rgba(255,213,74,.1);border:1px dashed rgba(255,213,74,.5);border-radius:14px;padding:10px 12px;margin:4px 0 8px;font-size:13.5px;line-height:1.55}.trivia b,.mole-reveal .trivia b{display:block;font-size:12.5px;color:#ffd54a;margin-bottom:4px;font-weight:800}",
    ".trivia div{position:relative;padding-left:14px;margin-top:3px;word-break:keep-all;overflow-wrap:break-word;text-wrap:pretty}.trivia .tb{position:absolute;left:2px;top:0;font-style:normal;opacity:.7}",
    ".mole-reveal p,.prof-d,.mole-reveal b,.mr-tag,.mole-say,.bill b,.haggle-say,.offer-big small,.dex b,.hall-h,.pp-h1,.pp-dek,.pp-art b,.pp-art p{word-break:keep-all;overflow-wrap:break-word;text-wrap:balance}",
    "#sheet .trivia{max-width:none;background:var(--fill);border-color:var(--line);color:var(--text)}#sheet .trivia b{color:#b07a00}",
    ".mole-btns,.mole-reveal .fs-btns{width:100%;max-width:330px}",
    ".mole-reveal{flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;padding:24px 22px;gap:8px}.mr-h{font-size:13px;letter-spacing:2px;opacity:.7}",
    ".mr-av{width:96px;height:96px;border-radius:50%;display:grid;place-items:center;font-size:56px;background:rgba(255,255,255,.08);box-shadow:0 0 0 4px var(--pc),0 0 30px var(--pc);animation:envb .6s}",
    ".mole-reveal b{font-size:22px}.mr-tag{font-size:18px;font-weight:900;color:#ffd54a}.mole-reveal p{font-size:15px;line-height:1.6;opacity:.85;max-width:320px;margin:4px 0 6px}",
    ".tw-ver{text-align:center;font-size:11px;color:var(--text3);margin:14px 0 4px}",
    ".tw-t.nearme{box-shadow:0 0 0 2px #18a058,0 0 10px rgba(24,160,88,.7)!important;animation:nearp 1.6s ease-in-out infinite}.tw-t.neardv{box-shadow:0 0 0 2px #e0453a,0 0 8px rgba(224,69,58,.6)!important}",
    "@keyframes nearp{50%{box-shadow:0 0 0 3px #18a058,0 0 16px rgba(24,160,88,.9)}}",
    ".nearb{position:absolute;left:50%;top:15px;transform:translateX(-50%);z-index:4;font-style:normal;font-size:8.5px;font-weight:900;white-space:nowrap;line-height:1;padding:2px 4px;border-radius:6px;background:#18a058;color:#fff;box-shadow:0 1px 3px rgba(0,0,0,.35)}.tw-t.neardv .nearb{background:#e0453a}",
    "#twrcpt{position:fixed;right:10px;top:calc(64px + env(safe-area-inset-top));z-index:96;width:min(250px,70vw);background:#fffdf5;color:#1d1a14;border-radius:6px 6px 14px 14px;padding:10px 12px 12px;box-shadow:0 12px 30px rgba(0,0,0,.4);font-size:12.5px;animation:rcin .35s cubic-bezier(.2,1.3,.4,1) both;background-image:repeating-linear-gradient(0deg,transparent 0 21px,rgba(0,0,0,.04) 21px 22px)}#twrcpt.bye{opacity:0;transform:translateY(-10px);transition:.35s}@keyframes rcin{from{opacity:0;transform:translateY(-20px) scale(.9)}}#twrcpt>b{display:block;font-size:14px;text-align:center;border-bottom:1.5px dashed #b9ad8f;padding-bottom:5px;margin-bottom:5px}#twrcpt div{display:flex;justify-content:space-between;padding:2px 0}#twrcpt em{font-style:normal;font-weight:900}#twrcpt .up{color:#12a150}#twrcpt .dn{color:#e0453a}#twrcpt p{margin:2px 0;font-size:11px;color:#5d5442}#twrcpt p i{font-style:normal;font-weight:800}#twrcpt .tot{border-top:1.5px dashed #b9ad8f;margin-top:5px;padding-top:5px;font-weight:900;font-size:13.5px}",
    "#twtip2{position:fixed;z-index:97;width:240px;background:rgba(20,16,44,.96);color:#fff;border-radius:14px;padding:10px 12px;font-size:12.5px;line-height:1.45;box-shadow:0 10px 30px rgba(0,0,0,.5);animation:rcin .25s ease both;pointer-events:none}#twtip2 b{display:block;font-size:15px;margin-bottom:3px}#twtip2 small{display:block;margin-top:5px;opacity:.55;font-size:10.5px}",
    "#town.slowmo .tw-board{animation:slowmo 1.2s ease both}@keyframes slowmo{0%{filter:none}15%{filter:saturate(1.6) brightness(1.15);transform:scale(1.015)}70%{filter:saturate(1.3);transform:scale(1.01)}100%{filter:none;transform:none}}",
    ".coinrain{position:fixed;top:-40px;z-index:94;pointer-events:none;font-style:normal;animation:crain 1.8s cubic-bezier(.3,.1,.6,1) both}@keyframes crain{to{transform:translateY(110vh) rotate(540deg)}}",
    ".dtips,.hyoja{background:#fff;color:#1b2a44;border-radius:12px;padding:8px 11px;margin:8px 0;font-size:12.5px;line-height:1.45;box-shadow:0 1px 0 rgba(0,0,0,.06)}.dtips>b,.hyoja>b{display:block;font-size:13px;margin-bottom:3px}.hyoja span{display:inline-block;margin:2px 10px 2px 0;font-weight:700}.hyoja em{font-style:normal;font-weight:600;color:#12a150;font-size:11.5px}",
    ".lg-mini{margin:8px 0 2px;padding:9px 12px;border-radius:12px;background:#1d2340;color:#fff;font-size:13px;font-weight:700;cursor:pointer}.lg-mini b{color:#ffd54a}",
    ".wlg{background:#1d2340;color:#fff;border-radius:14px;padding:10px 12px;margin:10px 0;text-align:left}.wlg>b{display:block;font-size:14px;margin-bottom:5px}.wlg>b small{font-size:11px;opacity:.7;font-weight:600}.wlg div{display:flex;align-items:center;gap:8px;padding:3px 4px;font-size:13px;border-radius:8px}.wlg div.me{background:rgba(255,213,74,.22);font-weight:900}.wlg div span{width:16px;opacity:.7}.wlg div i{font-style:normal}.wlg div em{flex:1;font-style:normal}.wlg div b{color:#ffd54a}.wlg>small{display:block;font-size:10.5px;opacity:.55;margin-top:4px}",
    ".dlybtn,.cdexbtn{display:block;width:100%;margin:8px 0 2px;min-height:44px;border:0;border-radius:12px;background:linear-gradient(135deg,#4fc3f7,#2979ff);color:#fff;font-weight:900;font-size:14.5px;padding:8px 12px;text-align:left}.dlybtn small{display:block;font-size:11.5px;font-weight:600;opacity:.9}.cdexbtn{background:linear-gradient(135deg,#8d6e63,#5d4037);min-height:40px;font-size:13.5px}",
    ".dly{background:#e3f2fd;border-radius:12px;padding:8px 12px;margin:10px 0;text-align:left;font-size:12.5px}.dly b{display:block;color:#1565c0;font-size:13.5px}",
    ".dxg{display:grid;grid-template-columns:repeat(3,1fr);gap:6px}.dx{background:#f4f1ea;border-radius:12px;padding:7px 4px;text-align:center}.dx i{display:block;font-style:normal;font-size:26px}.dx b{display:block;font-size:11px;line-height:1.25}.dx small{font-size:10.5px;color:#7a6f5b}.dx.no{opacity:.45}",
    ".dxl{display:flex;flex-wrap:wrap;gap:4px}.dxl span{font-size:11px;padding:3px 7px;border-radius:8px;background:#eee;color:#aaa}.dxl span.on{background:var(--gc);color:#fff;font-weight:800}",
    ".pl .av .dmk{position:absolute;right:-6px;top:-7px;font-style:normal;font-size:12px;line-height:1;filter:drop-shadow(0 1px 1px rgba(0,0,0,.4))}.pl .av .dmk.dmkr{animation:dmkp 1s ease-in-out infinite}@keyframes dmkp{50%{opacity:.35}}",
    ".nwm .rk{color:#ffd54a;font-weight:900}.nwm .rk.r1{color:#5cf09a}",
    ".tile.mvp,.tl.mvp,[data-town-tile].mvp{box-shadow:0 0 0 3px #ffd54a,0 0 16px 4px rgba(255,213,74,.8)!important;animation:mvpg 1.4s ease-in-out infinite;z-index:2}@keyframes mvpg{50%{box-shadow:0 0 0 3px #ffd54a,0 0 6px 1px rgba(255,213,74,.4)}}",
    ".fbars{background:#f4f6fb;border-radius:12px;padding:9px 12px;margin:10px 0;text-align:left}.fbars>b{display:block;font-size:13.5px;margin-bottom:4px}.fbars>div{display:flex;align-items:center;gap:6px;font-size:12.5px;padding:2px 0}.fbars>div.me{font-weight:900}.fbars span{width:16px;text-align:center}.fbars i{font-style:normal}.fbars .fbk{flex:1;height:10px;background:#e3e7f0;border-radius:6px;overflow:hidden}.fbars .fbk s{display:block;height:100%;border-radius:6px}.fbars em{font-style:normal;min-width:62px;text-align:right;font-weight:800}",
    ".bhit{background:#fff4e0;border-radius:12px;padding:8px 12px;margin:10px 0;font-size:12.5px;text-align:left;line-height:1.45}.bhit em{font-style:normal;font-weight:900;color:#12a150}",
    ".dlyshare{display:block;margin-top:6px;border:0;border-radius:10px;background:#2979ff;color:#fff;font-weight:800;font-size:12.5px;padding:7px 12px;min-height:34px}",
    ".tw-t .rdv{position:absolute;left:2px;bottom:1px;font-size:11px;line-height:1;font-style:normal;pointer-events:none;z-index:2}.tw-t.redev.rdon{box-shadow:inset 0 0 0 2px #ff9800}",
    "#town.wx-rain::after,#town.wx-snow::after,#town.wx-hot::after{content:'';position:fixed;inset:0;pointer-events:none;z-index:1}#town.wx-rain::after{background:repeating-linear-gradient(105deg,transparent 0 22px,rgba(160,200,255,.13) 22px 23px);background-size:200px 200px;animation:wxr .5s linear infinite}@keyframes wxr{to{background-position:-40px 200px}}#town.wx-snow::after{background-image:radial-gradient(2px 2px at 20px 30px,#fff,transparent),radial-gradient(2px 2px at 120px 90px,#fff,transparent),radial-gradient(3px 3px at 200px 150px,rgba(255,255,255,.8),transparent),radial-gradient(2px 2px at 300px 60px,#fff,transparent);background-size:340px 220px;opacity:.55;animation:wxs 6s linear infinite}@keyframes wxs{to{background-position:30px 220px}}#town.wx-hot::after{background:radial-gradient(120% 60% at 50% 0%,rgba(255,120,40,.14),transparent 70%)}",
    ".hlbtn{display:block;width:100%;margin:10px 0 0;min-height:42px;border:0;border-radius:12px;background:#1d2340;color:#fff;font-weight:800;font-size:14px}",
    ".hlx{display:flex;gap:10px;overflow-x:auto;scroll-snap-type:x mandatory;padding:4px 2px 10px;-webkit-overflow-scrolling:touch}.hlc{flex:0 0 78%;scroll-snap-align:center;background:linear-gradient(160deg,#1d2340,#30418a);color:#fff;border-radius:16px;padding:14px;min-height:150px;display:flex;flex-direction:column;gap:6px}.hlc small{opacity:.65;font-size:11.5px}.hlc i{font-style:normal;font-size:40px}.hlc b{font-size:14.5px;line-height:1.45}",
    "#stkpop{position:fixed;z-index:120;width:230px;background:rgba(20,16,44,.96);color:#fff;border-radius:12px;padding:9px 11px;font-size:12px;line-height:1.5;box-shadow:0 10px 30px rgba(0,0,0,.45);pointer-events:none}#stkpop>b{display:block;font-size:13.5px}#stkpop div i{display:inline-block;width:10px;height:3px;border-radius:2px;margin-right:4px;vertical-align:middle}#stkpop em{font-style:normal;font-weight:800}#stkpop small.up{color:#5cf09a}#stkpop small.dn{color:#ff8a80}#stkpop p{margin:4px 0 0;font-size:11px;opacity:.85}.pp-stock svg{cursor:pointer}",
    ".setrow{display:flex;gap:6px}.setrow .cdexbtn{flex:1;font-size:12.5px;padding:8px 4px;text-align:center}.cdexbtn.shopb{background:linear-gradient(135deg,#ec407a,#ab47bc)}.cdexbtn.spb{background:linear-gradient(135deg,#ffa000,#f4511e)}",
    ".shopg{display:grid;grid-template-columns:repeat(3,1fr);gap:6px}.shopi{border:2px solid transparent;border-radius:12px;background:#f4f1ea;padding:8px 4px;text-align:center;min-height:86px}.shopi.on{border-color:#2979ff;background:#e3f2fd}.shopi i{display:block;font-style:normal;font-size:26px}.shopi b{display:block;font-size:12px}.shopi small{font-size:11px;color:#6b6252}",
    "#town.th-sakura .tw-board{background:linear-gradient(160deg,#f8bbd0,#f06292)}#town.th-night .tw-board{background:linear-gradient(160deg,#0d1b3e,#000814);box-shadow:0 0 30px rgba(120,160,255,.35),0 18px 40px rgba(0,0,0,.5)}#town.th-winter .tw-board{background:linear-gradient(160deg,#b3e5fc,#4fc3f7)}#town.th-gold .tw-board{background:linear-gradient(160deg,#ffe082,#c49000);box-shadow:0 0 26px rgba(255,200,40,.5),0 18px 40px rgba(0,0,0,.45)}",
    "#town.aura .memk i,#town.aura .tok:first-child{filter:drop-shadow(0 0 6px #ffd54a) drop-shadow(0 0 12px rgba(255,213,74,.8))}",
    ".shoptabs{display:flex;gap:6px;margin:0 0 10px;overflow-x:auto;scrollbar-width:none}.shoptabs::-webkit-scrollbar{display:none}.shoptabs button{flex:none;border:0;border-radius:999px;padding:9px 13px;font:inherit;font-size:13.5px;font-weight:700;background:#f4f1ea;color:#4a4236}.shoptabs button.on{background:#1d1a16;color:#ffd84d}" +
    ".shopi.lock i{opacity:.9}.shopi.pv{border-color:#ff9a2e;background:#fff3e0}.shopi small{display:block;line-height:1.3;word-break:keep-all}" +
    ".shoppv{display:flex;flex-direction:column;gap:8px;padding:10px 12px;margin:0 0 10px;border-radius:14px;background:#fff3e0;color:#5a3a00;font-size:13.5px}.shoppv>div{display:flex;gap:6px}.shoppv button{flex:1;min-height:42px;border-radius:12px;font:inherit;font-size:14px;font-weight:800}.shopbuy{border:0;background:#ff9a2e;color:#fff}.shopbuy:disabled{background:#e0d6c6;color:#8a7f6e}" +
    ".shopdk{display:inline-block;position:relative;width:40px;height:40px}.shopdk .face{border-radius:10px;padding:7px;transform:none!important;backface-visibility:visible}.shoppvm .shopg,.shoppvm .shoptabs,.shoppvm>.sub{display:none}.shopdk .face .pip{width:7px;height:7px}" +
    "#town.th-ocean .tw-board{background:linear-gradient(160deg,#4dd0e1,#00838f 60%,#004d60)}#town.th-sunset .tw-board{background:linear-gradient(170deg,#ffb74d,#ff7043 45%,#8e24aa)}#town.th-forest .tw-board{background:linear-gradient(160deg,#81c784,#2e7d32 60%,#1b4d1e)}" +
    "#town.th-candy .tw-board{background:repeating-linear-gradient(45deg,#ff8fc8 0 14px,#ffd1e8 14px 28px)}#town.th-galaxy .tw-board{background:radial-gradient(1.5px 1.5px at 20% 30%,#fff,transparent),radial-gradient(1.5px 1.5px at 70% 60%,#fff,transparent),radial-gradient(1px 1px at 40% 80%,#fff,transparent),radial-gradient(120% 90% at 30% 20%,#5b2a86,#1a0b3d 60%,#05010f);background-size:90px 90px,120px 120px,70px 70px,100% 100%;box-shadow:0 0 30px rgba(160,100,255,.45),0 18px 40px rgba(0,0,0,.5)}" +
    "#town.th-neon .tw-board{background:#0b0820;box-shadow:0 0 0 2px #ff2fd0,0 0 18px #ff2fd0,0 0 36px rgba(0,229,255,.55),0 18px 40px rgba(0,0,0,.5);animation:twneon 2.6s ease-in-out infinite}@keyframes twneon{50%{box-shadow:0 0 0 2px #00e5ff,0 0 18px #00e5ff,0 0 36px rgba(255,47,208,.55),0 18px 40px rgba(0,0,0,.5)}}" +
    "#town.fx-heart .memk i,#town.fx-heart .tok:first-child{filter:drop-shadow(0 0 5px #ff5fa2) drop-shadow(0 0 11px rgba(255,95,162,.8));animation:twbeat 1.1s ease-in-out infinite}@keyframes twbeat{15%{transform:scale(1.18)}30%{transform:scale(1)}}" +
    "#town.fx-fire .memk i,#town.fx-fire .tok:first-child{animation:twfire .5s ease-in-out infinite alternate}@keyframes twfire{from{filter:drop-shadow(0 -2px 4px #ff6a00) drop-shadow(0 0 9px rgba(255,60,0,.8))}to{filter:drop-shadow(0 -4px 7px #ffd000) drop-shadow(0 0 14px rgba(255,120,0,.9))}}" +
    "#town.fx-ice .memk i,#town.fx-ice .tok:first-child{filter:drop-shadow(0 0 5px #9be7ff) drop-shadow(0 0 12px rgba(120,210,255,.9))}" +
    "#town.fx-rainbow .memk i,#town.fx-rainbow .tok:first-child{filter:drop-shadow(0 0 6px #ff3b3b) drop-shadow(0 0 12px rgba(255,200,0,.7));animation:twrb 2s linear infinite}@keyframes twrb{to{filter:drop-shadow(0 0 6px #ff3b3b) drop-shadow(0 0 12px rgba(255,200,0,.7)) hue-rotate(360deg)}}" +
    "#town.dk-gold .face,.shopdk.dk-gold .face{background:radial-gradient(120% 120% at 28% 22%,#fff6c4,#ffd54a 45%,#c48a00)}#town.dk-gold .face .pip,.shopdk.dk-gold .face .pip{background:radial-gradient(circle at 40% 35%,#6b4a00,#2e1f00 70%)}" +
    "#town.dk-neon .face,.shopdk.dk-neon .face{background:#14102c;box-shadow:inset 0 0 0 2px #ff2fd0,0 0 10px rgba(255,47,208,.7)}#town.dk-neon .face .pip,.shopdk.dk-neon .face .pip{background:#00e5ff;box-shadow:0 0 6px #00e5ff}" +
    "#town.dk-jade .face,.shopdk.dk-jade .face{background:radial-gradient(120% 120% at 28% 22%,#d6f5e3,#5fbf8a 50%,#1f7a4d)}#town.dk-jade .face .pip,.shopdk.dk-jade .face .pip{background:radial-gradient(circle at 40% 35%,#fffbe8,#e9dcb0 70%);box-shadow:inset 0 -1px 2px rgba(0,0,0,.3)}" +
    "#town.dk-candy .face,.shopdk.dk-candy .face{background:radial-gradient(120% 120% at 28% 22%,#ffe1ec,#ff7aa8 55%,#e0336e)}#town.dk-candy .face .pip,.shopdk.dk-candy .face .pip{background:radial-gradient(circle at 40% 35%,#ffffff,#ffe6f0 70%);box-shadow:inset 0 -1px 2px rgba(150,0,50,.35)}" +
    "#town.bg-stars::before,#town.bg-petal::before,#town.bg-firefly::before,#town.bg-coin::before{content:'';position:fixed;inset:0;pointer-events:none;z-index:1}" +
    "#town.bg-stars::before{background-image:radial-gradient(1.6px 1.6px at 12% 18%,#fff,transparent),radial-gradient(1.2px 1.2px at 62% 9%,#fff,transparent),radial-gradient(2px 2px at 85% 40%,#fff8c8,transparent),radial-gradient(1.2px 1.2px at 30% 70%,#fff,transparent),radial-gradient(1.6px 1.6px at 75% 85%,#fff,transparent);background-size:260px 260px;animation:twtw 3s ease-in-out infinite}@keyframes twtw{50%{opacity:.35}}" +
    "#town.bg-petal::before{background-image:radial-gradient(4px 3px at 10% 20%,rgba(255,170,200,.9),transparent),radial-gradient(3px 4px at 60% 50%,rgba(255,190,215,.85),transparent),radial-gradient(4px 3px at 85% 10%,rgba(255,160,195,.8),transparent),radial-gradient(3px 3px at 35% 80%,rgba(255,200,220,.85),transparent);background-size:300px 300px;animation:twpetal 14s linear infinite}@keyframes twpetal{to{background-position:-120px 300px}}" +
    "#town.bg-firefly::before{background-image:radial-gradient(3px 3px at 15% 30%,rgba(220,255,120,.95),transparent 70%),radial-gradient(3px 3px at 70% 65%,rgba(220,255,120,.9),transparent 70%),radial-gradient(2.5px 2.5px at 45% 15%,rgba(240,255,150,.9),transparent 70%),radial-gradient(3px 3px at 85% 85%,rgba(220,255,120,.85),transparent 70%);background-size:340px 340px;animation:twfly 9s ease-in-out infinite alternate,twtw 1.8s ease-in-out infinite}@keyframes twfly{to{background-position:60px -80px}}" +
    "#town.bg-coin::before{background-image:radial-gradient(5px 5px at 20% 10%,#ffd54a 60%,transparent 65%),radial-gradient(4px 4px at 70% 40%,#ffca28 60%,transparent 65%),radial-gradient(5px 5px at 45% 75%,#ffe082 60%,transparent 65%);background-size:280px 280px;opacity:.55;animation:twcoin 7s linear infinite}@keyframes twcoin{to{background-position:0 280px}}" +
    "@media (prefers-reduced-motion: reduce){#town[class*='bg-']::before,#town.th-neon .tw-board,#town[class*='fx-'] .memk i,#town[class*='fx-'] .tok{animation:none!important}}",

    ".spbar{height:12px;border-radius:8px;background:#eee;overflow:hidden}.spbar i{display:block;height:100%;background:linear-gradient(90deg,#ffa000,#f4511e)}.spl>div{display:flex;align-items:center;gap:8px;padding:6px 4px;border-bottom:1px solid #eee;font-size:13px}.spl span{width:20px;font-weight:900;color:#999}.spl b{flex:1}.spl em{font-style:normal;color:#999;font-size:12px}.spl .can span{color:#f4511e}.spl .got{opacity:.5}.spl button{border:0;border-radius:8px;background:#f4511e;color:#fff;font-weight:800;padding:6px 12px;min-height:32px}",
    ".rev{background:#f4f1ff;border-radius:12px;padding:10px 12px;margin:10px 0;text-align:left}.rev>b{display:block;font-size:13.5px;color:#4a3aa8;margin-bottom:4px}.rev div{display:grid;grid-template-columns:1fr auto;gap:0 8px;padding:5px 0;border-top:1px dashed #d8d0f5;font-size:13px}.rev div:first-of-type{border-top:0}.rev em{font-style:normal;font-weight:800}.rev .g em{color:#0d8a4a}.rev .b em{color:#d23b3b}.rev small{grid-column:1/-1;color:#6b6880;font-size:11.5px}" +
    ".rsave{background:#fff6dc;border-radius:12px;padding:10px 12px;margin:10px 0;text-align:left}.rsave>b{display:block;font-size:13.5px;color:#7a5200}.rsave>small{display:block;color:#8a7440;font-size:11.5px;margin:2px 0 8px}.rsave.done>small{margin-bottom:0}.rsv{display:grid;grid-template-columns:repeat(4,1fr);gap:6px}.rsv button{border:0;border-radius:10px;padding:9px 0;font-weight:800;font-size:13px;background:#ffd54a;color:#4a3200;font-family:inherit}" +
    ".seg2.bdsel{margin-top:6px}.seg2.bdsel button{padding:8px 6px;font-size:13.5px}",
    ".roi{background:#eefaf3;border-radius:12px;padding:10px 12px;margin:10px 0;text-align:left}.roi>b{display:block;font-size:13.5px;color:#0d6b3a;margin-bottom:4px}.roi div{display:flex;align-items:baseline;gap:8px;font-size:13px;padding:2px 0}.roi div span{flex:1;font-weight:700;color:#1d2b22}.roi div em{font-style:normal;font-size:11.5px;color:#5b6b60}.roi div b{color:#12a150;font-size:14px}.roi small{display:block;font-size:10.5px;color:#7a8a80;margin-top:3px}",
    ".deed .droi{padding:2px 9px;background:#eefaf3}.deed .droi b{color:#12a150}",
    ".th .mk{font-style:normal;font-size:8px;margin-left:1px}.th .mk.up{color:#ffe08a}.th .mk.dn{color:#9fd3ff}",
    ".rsum{background:rgba(255,255,255,.92);color:#1d2433;border-radius:12px;padding:8px 10px;margin:6px 0;font-size:12px}.rsum>b{display:block;font-size:12px;color:#5b6475;margin-bottom:3px}",
    ".rsum div{display:flex;align-items:center;gap:6px;padding:2px 0}.rsum div span{font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:46%}.rsum div em{flex:1;font-style:normal;font-size:11px;color:#6b7486;text-align:right}.rsum div b{min-width:54px;text-align:right;font-variant-numeric:tabular-nums}.rsum .up{color:#12a150}.rsum .dn{color:#e0453a}.rsum div.me span{color:#18a058}",
    "#twfs.fs-angel{background:radial-gradient(120% 80% at 50% 0%,#3a3a7a,#0c1022 70%)}#twfs .fs-top.angel-top{background:#5a5ad6;box-shadow:0 3px 0 #3a3aa0}.angel-e{font-size:72px;text-align:center;animation:envb 1.6s ease-in-out infinite}",
    ".items{display:flex;align-items:center;gap:6px;margin:6px 0;flex-wrap:wrap}.items>b{font-size:12px;color:#5b6475}.itm{display:flex;align-items:center;gap:4px;border:0;border-radius:10px;background:#fff7d6;color:#3b2a00;font-size:16px;padding:5px 9px;box-shadow:0 2px 0 #c9a24a}.itm small{font-size:11px;font-weight:800}.itm:disabled{opacity:.75;box-shadow:none}",
    ".telel{display:flex;flex-wrap:wrap;gap:6px;max-height:50vh;overflow:auto}",
    "#twfs.fs-order{background:radial-gradient(120% 80% at 50% 0%,#2a3a78,#0c1022 70%)}#twfs .fs-top.order-top{background:#2e7d4f;box-shadow:0 3px 0 #1b5a37}",
    ".ord{display:flex;flex-direction:column;gap:8px;margin:10px 0}.ord-r{display:flex;align-items:center;gap:10px;background:rgba(255,255,255,.08);border-radius:14px;padding:10px 12px;border-left:4px solid var(--pc);transition:background .3s}",
    ".ord-r.me{background:rgba(24,160,88,.18)}.ord-r.tie{background:rgba(255,213,74,.18);animation:envb .6s}.ord-r.done{background:rgba(255,255,255,.14)}",
    ".ord-av{font-size:26px}.ord-r b{flex:1;font-size:15px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.ord-d{font-style:normal;font-size:38px;line-height:1;width:42px;text-align:center}.ord-d.pop{animation:dpop .3s}@keyframes dpop{50%{transform:scale(1.35)}}",
    ".ord-r em{font-style:normal;font-size:12.5px;font-weight:800;color:#ffd54a;min-width:70px;text-align:right}",
    ".pl .av .ordn{position:absolute;left:-5px;top:-5px;font-style:normal;font-size:10px;font-weight:900;line-height:16px;width:16px;height:16px;border-radius:50%;background:#1f2a44;color:#ffd54a;text-align:center;box-shadow:0 1px 3px rgba(0,0,0,.35)}",
    ".risk{display:flex;align-items:baseline;justify-content:space-between;gap:8px;flex-wrap:wrap;border-radius:10px;padding:5px 10px;margin:5px 0;font-size:12px;font-weight:700;background:#eef2f8;color:#2a3550}.risk b{font-size:14px}.risk small{font-size:11px;font-weight:600;opacity:.8}",
    ".risk.mid{background:#fff4d6;color:#6a4a00}.risk.hi{background:#ffe1e1;color:#a32020}.risk.safe{background:#e7f6ec;color:#0d5a2f;justify-content:center}",
    ".zbuff{font-size:12px;font-weight:700;border-radius:10px;padding:5px 10px;margin:5px 0;background:linear-gradient(90deg,#ff7a45,#ffb300);color:#fff;text-align:center}.zbuff b{font-size:14px}.zbuff.off{background:#f1f3f8;color:#5b6475;font-weight:600;font-size:11px}",
    ".mis{display:flex;flex-wrap:wrap;gap:5px;align-items:center;background:#fff8e6;border-radius:10px;padding:6px 8px;margin:5px 0}.mis>b{width:100%;font-size:12px;color:#8a5a00}.mis>b small{font-weight:600;color:#a08a5a;font-size:10.5px;margin-left:4px}",
    ".mis span{font-size:11.5px;font-weight:700;background:#fff;color:#3b2a00;box-shadow:inset 0 0 0 1px #f0dca8;border-radius:999px;padding:3px 8px}.mis span.ok{background:#18a058;color:#fff;text-decoration:line-through;text-decoration-thickness:1.5px}",
    "#twfs.fs-sub{background:radial-gradient(120% 80% at 50% 0%,#5a3a1a,#0c1022 70%)}#twfs .fs-top.sub-top{background:#c97a00;box-shadow:0 3px 0 #8a5300}",
    ".sub-draw{display:flex;justify-content:center;gap:10px;flex-wrap:wrap;margin:14px 0}.sub-draw span{display:flex;flex-direction:column;align-items:center;font-size:40px;padding:8px 10px;border-radius:14px;background:rgba(255,255,255,.08);transition:transform .1s,background .1s}.sub-draw span small{font-size:11px;margin-top:2px;max-width:80px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.sub-draw span.on{background:#ffd54a;color:#1b1400;transform:scale(1.15)}",
    ".wnew{list-style:none;padding:0;margin:0}.wnew li{font-size:14px;line-height:1.5;padding:7px 0;border-bottom:1px solid var(--line);word-break:keep-all}",
    ".pl.boss{box-shadow:0 0 0 2px #ff4d4d,0 0 16px rgba(255,77,77,.7)!important;animation:bossp 1.4s ease-in-out infinite}@keyframes bossp{50%{box-shadow:0 0 0 3px #ff4d4d,0 0 26px rgba(255,77,77,.95)}}",
    "#twfs.fs-bankd{background:radial-gradient(120% 80% at 50% 0%,#1a4a6a,#0c1022 70%)}#twfs .fs-top.bankd-top{background:#1565c0;box-shadow:0 3px 0 #0d3f7a}",
    ".depbar{font-size:12px;font-weight:700;border-radius:10px;padding:5px 10px;margin:5px 0;background:#e3f0ff;color:#0d3f7a;text-align:center}",
    "#twfs.fs-tax{background:radial-gradient(120% 80% at 50% 0%,#5a1a1a,#0c1022 70%)}#twfs .fs-top.tax-top{background:#a32020;box-shadow:0 3px 0 #6a1414}",
    ".tw-acts .a-abuy{background:#6b7486;box-shadow:0 3px 0 #474e5c}.tw-acts .a-abuy.on{background:#12a150;box-shadow:0 3px 0 #0b6b35}",
    ".tiermsg{display:inline-block;margin:6px 0;font-size:13px;font-weight:800;border-radius:999px;padding:5px 12px;background:#eef2f8;color:#2a3550}.tiermsg.up{background:#ffe9a8;color:#6a4a00;animation:envb .8s}",
    ".pl{position:relative}.pl.cup{animation:cup .7s ease}.pl.cdn{animation:cdn .6s ease}@keyframes cup{30%{box-shadow:0 0 0 3px #18c060,0 0 22px rgba(24,192,96,.8);transform:scale(1.04)}}@keyframes cdn{30%{box-shadow:0 0 0 3px #ff4d4d,0 0 18px rgba(255,77,77,.7)}50%{transform:translateX(-3px)}70%{transform:translateX(3px)}}",
    ".cdelta{position:absolute;right:6px;top:-6px;z-index:5;font-style:normal;font-size:13px;font-weight:900;pointer-events:none;animation:cdel 1.3s ease-out forwards;text-shadow:0 1px 2px rgba(0,0,0,.25)}.cdelta.up{color:#12a150}.cdelta.dn{color:#e0453a}@keyframes cdel{0%{opacity:0;transform:translateY(8px) scale(.8)}15%{opacity:1;transform:translateY(0) scale(1.2)}100%{opacity:0;transform:translateY(-22px)}}",
    ".flycoin{position:fixed;z-index:97;font-style:normal;font-size:20px;line-height:1;pointer-events:none;margin:-10px 0 0 -10px;transition:transform .75s cubic-bezier(.3,.1,.3,1),opacity .75s ease-in;filter:drop-shadow(0 2px 3px rgba(0,0,0,.35))}",
    ".nwhud{display:flex;align-items:center;gap:10px;background:linear-gradient(135deg,#1f2a44,#2c3a63);color:#fff;border-radius:12px;padding:6px 12px;margin:0 0 6px}.nwhud small{display:block;font-size:10.5px;opacity:.75}.nwhud b{font-size:17px;font-variant-numeric:tabular-nums}",
    ".nwhud em{font-style:normal;font-size:12px;font-weight:800;white-space:nowrap;opacity:.8}.nwhud em.up{color:#5cf09a;opacity:1}.nwhud em.dn{color:#ff8a80;opacity:1}.nwhud .spark{flex:1;height:26px;min-width:60px}",
    ".nwhud .pw{display:block;font-size:10.5px;color:#ffe08a;opacity:1;margin-top:1px}",
    ".jflash{position:fixed;inset:0;z-index:94;pointer-events:none;background:radial-gradient(circle at 50% 45%,rgba(255,215,64,.55),rgba(255,180,0,.15) 60%,transparent 80%);animation:jfl .9s ease-out forwards}@keyframes jfl{0%{opacity:0}15%{opacity:1}100%{opacity:0}}",
    "#rcpt{position:fixed;right:12px;top:110px;z-index:93;width:190px;background:#fffdf5;color:#2a2418;border-radius:4px 4px 0 0;padding:10px 12px 14px;box-shadow:0 10px 30px rgba(0,0,0,.45);font-family:'Nanum Myeongjo','Noto Serif KR',serif;transform-origin:50% 0;animation:rcin .6s steps(8) both;-webkit-mask:linear-gradient(#000 calc(100% - 8px),transparent 0),conic-gradient(from 135deg at 50% calc(100% - 8px),#000 90deg,transparent 0) 0 100%/12px 8px repeat-x;mask:linear-gradient(#000 calc(100% - 8px),transparent 0),conic-gradient(from 135deg at 50% calc(100% - 8px),#000 90deg,transparent 0) 0 100%/12px 8px repeat-x}",
    "#rcpt.bye{animation:rcout .5s ease-in forwards}@keyframes rcin{from{clip-path:inset(0 0 100% 0)}to{clip-path:inset(0 0 0 0)}}@keyframes rcout{to{opacity:0;transform:translateY(-20px)}}",
    ".rc-h{font-weight:900;font-size:13px;text-align:center;border-bottom:1px dashed #b8ad90;padding-bottom:5px;margin-bottom:5px}.rc-r,.rc-t{display:flex;justify-content:space-between;gap:6px;font-size:12px;padding:1px 0}.rc-r b{color:#12a150}.rc-t{border-top:1px dashed #b8ad90;margin-top:4px;padding-top:4px;font-size:13px}.rc-t b{color:#12a150;font-size:15px}.rc-f{text-align:center;font-size:10.5px;color:#8a8170;margin-top:4px}",
    ".tw-t.cashflash{animation:cflash .9s ease-out}@keyframes cflash{0%{box-shadow:0 0 0 0 rgba(255,215,64,0)}25%{box-shadow:0 0 0 3px #ffd54a,0 0 22px rgba(255,200,40,.95);transform:scale(1.08)}100%{box-shadow:0 0 0 0 rgba(255,215,64,0)}}",
    ".rtot{margin:8px 0;background:linear-gradient(135deg,#fff7d6,#ffe08a);border-radius:14px;padding:8px 12px;text-align:center}.rtot small{display:block;font-size:12px;color:#8a5a00;font-weight:700}.rtot b{font-size:28px;color:#6a4a00;font-variant-numeric:tabular-nums;letter-spacing:-.5px}.rtot b.done{animation:envb .5s}",
    "#twdie.golden{filter:drop-shadow(0 0 8px #ffd54a) drop-shadow(0 0 16px rgba(255,200,40,.9)) sepia(.6) saturate(3) hue-rotate(-10deg)}",
    ".potb.big{animation:potp 1.2s ease-in-out infinite;background:#f06292!important;color:#fff!important}@keyframes potp{50%{transform:scale(1.15);box-shadow:0 0 10px #ff9ec4}}",
    ".nwhud .pw.pot{color:#ffb3d1}.nwhud .pw.pot b{color:#fff;font-size:12px}",
    ".nwhud .pw.strk{color:#ffb070;font-weight:800}",
    "#twnoti .nt{padding:7px 12px;border-radius:14px;gap:10px}#twnoti .nt .ni{font-size:20px}#twnoti .nt b{font-size:17px}#twnoti .nt small{font-size:11.5px}#twnoti .nt.bump{animation:ntb .35s}@keyframes ntb{50%{transform:scale(1.04)}}",
    ".jpot{position:fixed;left:50%;top:38%;z-index:96;transform:translate(-50%,-50%);text-align:center;background:linear-gradient(160deg,#ff9ec4,#f06292);color:#fff;border-radius:22px;padding:14px 26px;box-shadow:0 0 0 4px #fff3,0 20px 50px rgba(0,0,0,.5);pointer-events:none;animation:envb .5s}",
    ".jpot small{display:block;font-size:13px;font-weight:800;opacity:.9}.jpot b{display:block;font-family:'Black Han Sans',sans-serif;font-size:40px;letter-spacing:1px;text-shadow:0 3px 0 #b0306a}.jpot em{display:block;font-style:normal;font-size:26px;font-weight:900;font-variant-numeric:tabular-nums}",
    ".jpot.hit em{animation:dpop .4s;color:#fff59d}.jpot.bye{transition:opacity .5s,transform .5s;opacity:0;transform:translate(-50%,-70%)}",
    ".simpbtn{display:block;width:100%;margin-top:12px;min-height:42px;border:0;border-radius:12px;background:#e8f3ff;color:#1b64da;font-weight:800;font-size:13.5px}",
    ".digest{background:#fff;color:#1d2433;border-radius:12px;padding:8px 10px;margin:6px 0}.digest>b{display:block;font-size:12.5px;color:#5b6475;margin-bottom:4px}.dg-more{display:block;font-size:10.5px;color:#9aa3b5;margin-bottom:3px}",
    ".dg{display:flex;gap:6px;align-items:flex-start;padding:3px 4px;border-radius:8px;font-size:12.5px;line-height:1.4}.dg span{flex:none;width:20px;text-align:center}.dg p{margin:0;word-break:keep-all}.dg em{font-style:normal;font-weight:800;color:#1b64da}.dg.me{background:#eefaf3}.dg.me p{font-weight:600}",
    ".tstrip{display:flex;align-items:center;justify-content:center;gap:3px;margin:0 0 6px;flex-wrap:nowrap;overflow:hidden;flex:none;min-height:30px}.tstrip i{font-style:normal;color:#9aa3b5;font-size:12px}",
    ".tstrip span{display:flex;align-items:center;gap:3px;font-size:16px;padding:3px 7px;border-radius:999px;background:rgba(0,0,0,.05);opacity:.55;transition:all .25s;min-width:0}.tstrip span small{font-size:10.5px;font-weight:700;color:#1d2433;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:90px;display:none}.tstrip span.now small{display:inline}",
    ".tstrip span.now{opacity:1;background:#fff;box-shadow:0 0 0 2px var(--pc),0 3px 10px rgba(0,0,0,.18);transform:scale(1.12)}.tstrip span.out{opacity:.3;text-decoration:line-through}",
    ".ntip{font-size:12.5px;line-height:1.45;border-radius:10px;padding:7px 10px;margin:6px 0;background:#eef2f8;color:#2a3550;word-break:keep-all}.ntip.go{background:#e7f6ec;color:#0d5a2f}.ntip.warn{background:#fff4d6;color:#6a4a00}",
    "#twfs.fs-rule{background:radial-gradient(120% 80% at 50% 0%,#4a2a7a,#0c1022 70%)}#twfs .fs-top.rule-top{background:#7b3fe4;box-shadow:0 3px 0 #4f22a0}",
    ".rcards{display:grid;grid-template-columns:repeat(3,1fr);gap:10px;margin:14px 0;perspective:800px}.rcd{border:0;background:none;padding:0;height:150px;cursor:pointer}.rcd-in{position:relative;width:100%;height:100%;transition:transform .6s;transform-style:preserve-3d}.rcd.open .rcd-in{transform:rotateY(180deg)}",
    ".rcd-b,.rcd-f{position:absolute;inset:0;border-radius:14px;backface-visibility:hidden;-webkit-backface-visibility:hidden;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px}.rcd-b{background:repeating-linear-gradient(45deg,#7b3fe4 0 8px,#6a2fd0 8px 16px);font-size:40px;box-shadow:0 0 0 3px #c9a6ff}",
    ".rcd-f{transform:rotateY(180deg);background:#fff;color:#1d2433;padding:8px;text-align:center}.rcd-f span{font-size:30px}.rcd-f b{font-size:14px}.rcd-f small{font-size:11.5px;color:#5b6475;line-height:1.35;word-break:keep-all}",
    ".rcd.open:not(.pick){opacity:.55}.rcd.open.live{opacity:1}.rcd.pick .rcd-f{box-shadow:0 0 0 3px #ffd54a,0 0 20px rgba(255,213,74,.8)}.rcd:not(.open):active{transform:scale(.95)}",
    ".tokb.lock{position:relative;opacity:.45;filter:grayscale(1)}.tokb.lock i{position:absolute;right:2px;bottom:0;font-style:normal;font-size:12px;filter:none}",
    ".pl.rival{box-shadow:0 0 0 2px #ff6b6b,0 0 12px rgba(255,107,107,.55)!important}.pl.rival .av::after{content:'👑';position:absolute;top:-12px;left:50%;transform:translateX(-50%);font-size:14px}.rare-tag.riv{background:#ff6b6b;color:#fff}.twq-vs .rare.rv{filter:drop-shadow(0 0 14px rgba(255,107,107,.9))}",
    ".wheelbtn{display:block;width:100%;margin:8px 0 4px;min-height:48px;border:0;border-radius:14px;background:linear-gradient(90deg,#ff9ec4,#ffd54a,#5cf09a);color:#1d2433;font-weight:900;font-size:15px;animation:envb 1.4s ease-in-out infinite}",
    "#twfs.fs-wheel{background:radial-gradient(120% 80% at 50% 0%,#3a2a6a,#0c1022 70%)}#twfs .fs-top.wheel-top{background:#e05aa0;box-shadow:0 3px 0 #a03070}",
    ".whl-wrap{position:relative;width:min(78vw,300px);aspect-ratio:1;margin:18px auto 8px}.whl-ptr{position:absolute;left:50%;top:-18px;transform:translateX(-50%);z-index:2;font-size:28px;color:#fff;text-shadow:0 2px 4px rgba(0,0,0,.5)}",
    ".whl{position:relative;width:100%;height:100%;border-radius:50%;box-shadow:0 0 0 6px #fff,0 10px 30px rgba(0,0,0,.5)}.whl i{position:absolute;left:50%;top:0;height:50%;width:0;transform-origin:50% 100%;font-style:normal}",
    ".whl i span{position:absolute;left:50%;top:12%;transform:translateX(-50%);display:flex;flex-direction:column;align-items:center;font-size:24px;color:#1d2433;white-space:nowrap}.whl i small{font-size:10.5px;font-weight:800}",
    ".rclose{position:absolute;right:12px;top:12px;width:36px;height:36px;border:0;border-radius:50%;background:#eef2f8;color:#1d2433;font-size:16px;font-weight:800}",
    ".glide{position:fixed;z-index:60;width:0;height:0;pointer-events:none;will-change:transform}.glide i{position:absolute;left:-17px;top:-22px;width:34px;height:34px;border-radius:50%;display:grid;place-items:center;font-style:normal;font-size:20px;background:#fff;box-shadow:0 0 0 2.5px var(--pc),0 6px 12px rgba(0,0,0,.3)}",
    ".glide.me i{left:-22px;top:-30px;width:44px;height:44px;font-size:26px;box-shadow:0 0 0 3px #18a058,0 8px 16px rgba(0,0,0,.35)}.glide i.hop{animation:ghop 240ms ease-in-out}@keyframes ghop{50%{transform:translateY(-12px) scale(1.06)}}",
    ".pp-rank{border-top:1px solid #8a8170;padding:8px 0 4px}.pp-rank>b{display:block;font-family:'Noto Serif KR',serif;font-size:14px;margin-bottom:4px}.pp-rank>b small{font-weight:500;font-size:11.5px;color:#5a5244}",
    ".pp-rank div{display:flex;justify-content:space-between;gap:8px;font-size:13px;padding:3px 0;border-bottom:1px dotted #c8bfa8}.pp-rank div span{font-weight:700}.pp-rank div em{font-style:normal;color:#5a5244;font-size:12px}.pp-rank div.me{background:rgba(24,160,88,.1)}",
    ".lastpaperbtn{display:block;width:100%;margin:8px 0 2px;min-height:40px;border:1.5px solid #1d2a22;border-radius:12px;background:#f6f0e1;color:#1d1a14;font-weight:800;font-size:13.5px;font-family:'Nanum Myeongjo','AppleMyungjo',serif}",
    ".wander .wd-cd{position:absolute;left:50%;bottom:100%;transform:translateX(-50%);margin-bottom:1px;font-style:normal;font-size:9.5px;font-weight:800;line-height:1;color:#fff;background:rgba(25,31,40,.72);border-radius:999px;padding:2px 5px;white-space:nowrap;pointer-events:none;font-variant-numeric:tabular-nums}.wander .wd-cd.hot{background:#e53935}.wander.flip .wd-cd{transform:translateX(-50%)}",
    ".wander.wdflash span{animation:wdflash .14s steps(2) infinite!important}@keyframes wdflash{0%{filter:brightness(1)}50%{filter:brightness(2.6) drop-shadow(0 0 12px #fff) drop-shadow(0 0 4px #ff3d00);opacity:.55;scale:1.15}}",
    ".wander.clone{animation:wdclone .6s cubic-bezier(.2,1.6,.4,1)}@keyframes wdclone{0%{transform:scale(.2) rotate(-30deg);opacity:.2}100%{transform:scale(1);opacity:1}}",
    "#wdlayer{position:fixed;inset:0;z-index:25;overflow:hidden;contain:strict;pointer-events:none}#wdlayer .wander:not(.lurk){pointer-events:auto}",
    ".wander{position:fixed;z-index:25;width:var(--wz,46px);height:var(--wz,46px);padding:0;border:0;background:none;cursor:pointer;-webkit-tap-highlight-color:transparent;filter:drop-shadow(0 6px 8px rgba(0,0,0,.3))}",
    ".wander span{display:block;font-size:calc(var(--wz,46px) * .85);line-height:1;animation:wdbob .6s ease-in-out infinite alternate}.wander.flip span{transform:scaleX(-1)}@keyframes wdbob{to{translate:0 -6px}}",
    ".wd-say.sage{max-width:min(260px,78vw);font-weight:700;font-size:12.5px;line-height:1.45;background:#fff8e1!important;color:#5b4300!important;box-shadow:0 0 0 2px #d4a017,0 4px 12px rgba(0,0,0,.2)!important;word-break:keep-all}",
    ".wander .wd-name{position:absolute;left:50%;top:100%;transform:translateX(-50%);margin-top:2px;white-space:nowrap;font-size:10px;font-weight:800;color:#fff;background:rgba(25,31,40,.78);padding:1px 6px;border-radius:8px;pointer-events:none}",
    ".wander.dodge span{animation:wddodge .45s ease-out}@keyframes wddodge{0%{rotate:0deg;scale:1}30%{rotate:-25deg;scale:1.25}60%{rotate:15deg}100%{rotate:0deg;scale:1}}",
    ".wander[data-mv=hop] span{animation:wdhop .32s ease-in-out infinite alternate}@keyframes wdhop{from{translate:0 0;scale:1.05 .92}to{translate:0 -16px;scale:.95 1.06}}",
    ".wander[data-mv=dash] span{animation:wddash .16s linear infinite alternate;rotate:-14deg}.wander[data-mv=dash]::after{content:'';position:absolute;top:40%;right:100%;width:28px;height:4px;border-radius:2px;background:linear-gradient(90deg,transparent,rgba(120,130,150,.6));pointer-events:none}.wander.flip[data-mv=dash]::after{right:auto;left:100%;background:linear-gradient(270deg,transparent,rgba(120,130,150,.6))}@keyframes wddash{to{translate:0 -3px}}",
    ".wander[data-mv=sneak] span{scale:1 .78;transform-origin:50% 100%;animation:wdsneak .5s steps(2) infinite}@keyframes wdsneak{50%{translate:2px 1px}}",
    ".wander[data-mv=float] span{animation:wdfloat 1.3s ease-in-out infinite alternate;opacity:.92}@keyframes wdfloat{from{translate:0 0;rotate:-8deg}to{translate:0 -12px;rotate:8deg}}",
    ".wander[data-mv=spin] span{animation:wdspin .5s linear infinite}@keyframes wdspin{to{rotate:360deg}}",
    ".wander[data-mv=moon] span{animation:wdmoon .4s ease-in-out infinite alternate}@keyframes wdmoon{from{rotate:-6deg;translate:0 0}to{rotate:6deg;translate:0 -3px}}",
    ".wander[data-mv=zig] span{animation:wdbob .2s ease-in-out infinite alternate}",
    ".wander[data-mv=look] span{animation:none}",
    ".wander.peeking span{rotate:18deg}",
    "#wdcurse{position:fixed;inset:0;z-index:9500;display:grid;place-items:center;padding:24px;background:radial-gradient(circle at 50% 45%,rgba(70,0,40,.92),rgba(0,0,0,.97) 70%);animation:wcuin .9s ease both;overflow:hidden;touch-action:none}",
    "@keyframes wcuin{from{background-color:transparent;opacity:0}to{opacity:1}}",
    ".wcu-ring{position:absolute;left:50%;top:50%;width:0;height:0}.wcu-ring i{position:absolute;font-style:normal;font-size:34px;line-height:1;transform:rotate(var(--a)) translateY(-46vh) rotate(calc(var(--a) * -1));opacity:.0;animation:wcuring 9s linear infinite,wcufade 1.2s .6s ease forwards;animation-delay:var(--d),.6s;filter:drop-shadow(0 0 10px rgba(255,40,80,.7))}",
    "@keyframes wcuring{to{transform:rotate(calc(var(--a) + 360deg)) translateY(-46vh) rotate(calc((var(--a) + 360deg) * -1))}}@keyframes wcufade{to{opacity:.55}}",
    ".wcu-scroll{position:relative;width:min(330px,88vw);display:flex;flex-direction:column;align-items:center;filter:drop-shadow(0 18px 40px rgba(0,0,0,.6))}",
    ".wcu-rod{position:relative;z-index:2;width:calc(100% + 26px);height:22px;border-radius:11px;background:linear-gradient(180deg,#8a5a2b,#5a3512 60%,#3b2208);box-shadow:inset 0 2px 0 rgba(255,255,255,.25)}",
    ".wcu-rod::before,.wcu-rod::after{content:'';position:absolute;top:-4px;width:18px;height:30px;border-radius:8px;background:radial-gradient(circle at 40% 35%,#d9a441,#7a4b12)}.wcu-rod::before{left:-10px}.wcu-rod::after{right:-10px}",
    ".wcu-paper{width:100%;overflow:hidden;max-height:0;background:linear-gradient(90deg,#d9c08f,#f3e3bd 12%,#f8ecd0 50%,#f3e3bd 88%,#d9c08f);color:#3b230d;animation:wcuopen 1.1s .9s cubic-bezier(.3,.9,.3,1) forwards}",
    "@keyframes wcuopen{to{max-height:80vh}}",
    ".wcu-in{padding:20px 22px 18px;text-align:center;font-family:'Nanum Myeongjo',Georgia,serif}.wcu-in p{margin:10px 0;font-size:15px;line-height:1.65;word-break:keep-all}",
    ".wcu-h{font-size:22px;font-weight:900;letter-spacing:1px;color:#7a0d1d;margin-bottom:4px}",
    ".wcu-seal{display:inline-block;margin:6px 0 2px;padding:8px 14px;border:2px dashed #7a0d1d;border-radius:12px;font-size:17px;font-weight:900;color:#7a0d1d;background:rgba(160,20,40,.06)}.wcu-seal b{font-size:20px}",
    ".wcu-btn{display:block;width:100%;margin:14px 0 6px;min-height:52px;border:0;border-radius:14px;background:linear-gradient(180deg,#8f1426,#5a0814);color:#fff3d6;font-size:16px;font-weight:900;font-family:inherit;box-shadow:0 4px 0 #36040b;cursor:pointer}.wcu-btn:active{transform:translateY(3px);box-shadow:0 1px 0 #36040b}",
    ".wcu-s{display:block;font-size:12px;opacity:.7}",
    "body.cursed #app,body.cursed #tabs{filter:grayscale(1) brightness(.35);transition:filter .8s}",
    ".wcu-party{position:absolute;inset:0;pointer-events:none;overflow:hidden}.wcu-party::before{content:'';position:absolute;inset:-50%;background:conic-gradient(from 0deg,rgba(255,60,140,.16),transparent 12%,rgba(80,160,255,.14) 25%,transparent 37%,rgba(255,220,60,.14) 50%,transparent 62%,rgba(140,255,120,.12) 75%,transparent 87%,rgba(255,60,140,.16));animation:wcudisco 6s linear infinite}@keyframes wcudisco{to{transform:rotate(360deg)}}",
    ".wcu-dv{position:absolute;width:52px;height:52px;display:grid;place-items:center;filter:drop-shadow(0 0 8px rgba(255,80,160,.55))}.wcu-dv>span{font-size:38px;line-height:1;animation:wcudance .42s ease-in-out infinite alternate}.wcu-dv.flip>span{transform:scaleX(-1)}",
    ".wcu-dv.d1>span{animation-name:wcuhop;animation-duration:.36s}.wcu-dv.d2>span{animation-name:wcuspin;animation-duration:1.1s;animation-timing-function:linear;animation-direction:normal}.wcu-dv.d3>span{animation-name:wcusway;animation-duration:.6s}",
    "@keyframes wcudance{from{rotate:-14deg;translate:0 0}to{rotate:14deg;translate:0 -6px}}@keyframes wcuhop{from{translate:0 0;scale:1.06 .9}to{translate:0 -16px;scale:.94 1.06}}@keyframes wcuspin{to{rotate:360deg}}@keyframes wcusway{from{translate:-5px 0;rotate:-8deg}to{translate:5px -4px;rotate:8deg}}",
    ".wcu-dv>i{position:absolute;right:-6px;top:-4px;font-style:normal;font-size:18px;animation:wcudance .5s ease-in-out infinite alternate-reverse}",
    ".wcu-dv>b{position:absolute;top:100%;left:50%;transform:translateX(-50%);white-space:nowrap;font-size:9.5px;font-weight:800;color:#ffd6ec;background:rgba(40,0,30,.75);border-radius:7px;padding:1px 5px}",
    ".wcu-dv .wcu-say{position:absolute;bottom:100%;left:50%;transform:translateX(-50%);margin-bottom:4px;width:max-content;max-width:min(180px,60vw);font-style:normal;font-size:12.5px;font-weight:900;line-height:1.3;text-align:center;color:#2a0a1e;background:#ffe36e;border-radius:11px;padding:4px 9px;box-shadow:0 0 14px rgba(255,220,80,.5);animation:wcupop .3s cubic-bezier(.2,1.6,.4,1);z-index:3}@keyframes wcupop{from{scale:.3;opacity:0}}",
    ".wcu-dv.run>span{animation:wcuhop .18s ease-in-out infinite alternate}",
    ".wcu-cf{position:absolute;top:-30px;font-style:normal;font-size:20px;animation:wcufall 3s linear forwards}@keyframes wcufall{to{transform:translateY(110vh) rotate(var(--r))}}",
    "#wdcurse .wcu-scroll{z-index:5}",
    "@media (prefers-reduced-motion: reduce){.wcu-party::before,.wcu-dv>span,.wcu-dv>i,.wcu-cf{animation:none}.wcu-cf{display:none}}",
    "#wdcurse.free{animation:wcuout 1.1s ease forwards}#wdcurse.free .wcu-paper{animation:wcuclose .55s ease forwards}#wdcurse.free .wcu-ring{display:none}",
    "@keyframes wcuclose{from{max-height:80vh}to{max-height:0}}@keyframes wcuout{0%,40%{opacity:1}100%{opacity:0;background:rgba(255,240,200,.6)}}",
    "@media (prefers-reduced-motion: reduce){#wdcurse,.wcu-ring i{animation:none}.wcu-ring i{opacity:.5}.wcu-paper{animation:none;max-height:80vh}}",
    ".wander.lurk{pointer-events:none}.wander.lurk>span,.wander.lurk .wd-name,.wander.lurk .wd-cd,.wander.lurk .wd-ang,.wander.lurk .wd-say{opacity:0!important;transition:opacity .25s}.wander.lurk::before{content:'👀';position:absolute;left:50%;top:40%;transform:translate(-50%,-50%);font-size:calc(var(--wz,46px) * .42);opacity:.55;animation:wdlurk 1s ease-in-out infinite alternate}@keyframes wdlurk{from{translate:-3px 0}to{translate:3px 0}}",
    ".wander.bam .wd-say{visibility:hidden}.wander.bam>span{animation:wdbam .5s cubic-bezier(.2,1.6,.4,1)!important}@keyframes wdbam{0%{scale:.1;rotate:-25deg;opacity:0}55%{scale:1.45;rotate:8deg;opacity:1}100%{scale:1;rotate:0deg}}",
    ".wander .wd-bam{position:absolute;left:50%;top:-6px;transform:translate(-50%,-100%);font-size:18px;font-weight:900;color:#fff;background:#e53935;border-radius:10px;padding:2px 9px;white-space:nowrap;pointer-events:none;box-shadow:0 4px 10px rgba(0,0,0,.25);animation:wdbamt .9s ease-out forwards}.wander .wd-bam::before{content:'💥';margin-right:3px}@keyframes wdbamt{0%{scale:.2;opacity:0}25%{scale:1.25;opacity:1}70%{scale:1;opacity:1}100%{opacity:0;translate:0 -10px}}",
    "@media (prefers-reduced-motion: reduce){.wander span{animation:none!important}}",
    ".wander.happy span{animation:wdjoy .25s ease-in-out infinite alternate}@keyframes wdjoy{from{rotate:-12deg;translate:0 0}to{rotate:12deg;translate:0 -10px}}",
    ".wander.die{transition:none!important;animation:wddie 1.4s ease-in forwards}@keyframes wddie{0%{transform:none}20%{transform:translateX(-6px) rotate(-10deg)}40%{transform:translateX(6px) rotate(10deg)}100%{transform:scale(.1) rotate(720deg);opacity:0}}",
    ".wd-ang{position:absolute;right:-10px;top:-12px;font-style:normal;font-size:12px}",
    ".aucfee{background:#fff6d6;color:#6b4e00;border-radius:10px;padding:7px 10px;font-size:12.5px;font-weight:700;text-align:center;margin:6px 0}",
    "#town .tw-board{max-width:min(100%,max(480px,calc((100dvh - 150px) * .7)));width:100%}",
    "#town{padding-left:4px;padding-right:4px}",
    ".nwhud{flex-wrap:wrap;column-gap:8px;row-gap:1px;padding:6px 10px}.nwhud .nwm{flex:1;min-width:0}.nwhud .nwm b{display:block;line-height:1.15}.nwhud .nwr{display:flex;flex-direction:column;align-items:flex-end;justify-content:center;width:82px;flex:none}.nwhud .nwr .spark{width:82px;height:20px;flex:none;min-width:0}.nwhud .nwx{flex-basis:100%;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;margin-top:0}",
    ".tw-center{overflow-y:auto;-webkit-overflow-scrolling:touch;scrollbar-width:none}#twfs.fs-paper,.tw-center,#twres{overscroll-behavior:contain}.tw-center::-webkit-scrollbar{display:none}",
    ".tw-t .tbg{position:absolute;top:-5px;right:-4px;z-index:6;font-style:normal;font-size:10px;line-height:1;width:17px;height:17px;display:grid;place-items:center;border-radius:50%;background:#fff;box-shadow:0 0 0 1.5px #c9cfdc,0 1px 3px rgba(0,0,0,.3);pointer-events:none}",
    ".tw-t .tbg.me{box-shadow:0 0 0 2px #18a058,0 1px 3px rgba(0,0,0,.3)}.tw-t .tbg.dv,.tw-t .tbg.bad{box-shadow:0 0 0 2px #e0453a,0 1px 3px rgba(0,0,0,.3)}.tw-t .tbg.gd{box-shadow:0 0 0 2px #12a150,0 1px 3px rgba(0,0,0,.3)}.tw-t .tbg.mort{box-shadow:0 0 0 2px #3c5a8a}.tw-t .tbg.cl,.tw-t .tbg.sale{box-shadow:0 0 0 2px #ff8a00}",
    ".tw-t.owned .ol{font-size:clamp(9px,2.6vw,12px)}",
    ".tw-t.owned.theirs .ol{font-size:clamp(10px,3vw,14px);background:rgba(255,255,255,.92);border-radius:50%;width:1.55em;height:1.55em;display:grid;place-items:center;opacity:1;flex:none;box-shadow:0 1px 2px rgba(0,0,0,.3)}",
    "#twnoti .nt{padding:5px 12px;border-radius:999px}#twnoti .nt .ni{font-size:16px}#twnoti .nt b{font-size:15px}#twnoti .nt .nb2{display:flex;align-items:baseline;gap:8px}#twnoti .nt small{font-size:11px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}",
    ".tw-t:has(.tbg){overflow:visible;z-index:3}.tw-t:has(.tbg) .th{border-radius:8px 8px 0 0;overflow:hidden}.tw-t:has(.tbg) .tbd{border-radius:0 0 6px 6px}",
    ".tw-below{max-width:min(100%,max(480px,calc((100dvh - 150px) * .7)));margin:8px auto 0;background:rgba(255,255,255,.97);color:#1d2b22;border-radius:16px;padding:10px;display:flex;flex-direction:column;gap:8px;box-shadow:0 8px 24px rgba(0,0,0,.3)}",
    ".tw-below .tw-acts .act{font-size:13.5px;padding:9px 4px}.tw-below .tw-log{font-size:12.5px;max-height:none}",
    ".tw-center{gap:8px;padding:10px}.tw-center .tw-roll .primary{font-size:19px}",
    ".tw-feed{display:flex;flex-direction:column;gap:5px}.tw-feed div{display:flex;gap:7px;align-items:flex-start;font-size:13.5px;line-height:1.35;color:#5b6476;font-weight:600}.tw-feed div:first-child{color:#151b2b;font-weight:800;font-size:14.5px}.tw-feed span{flex:none}.tw-feed p{margin:0;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}",
    ".wd-say{position:absolute;left:50%;bottom:100%;transform:translateX(-50%);white-space:normal;width:max-content;max-width:min(210px,70vw);text-align:center;line-height:1.35;font-style:normal;font-size:13px;font-weight:900;background:#fff;color:#1d2433;border-radius:12px;padding:5px 10px;box-shadow:0 4px 12px rgba(0,0,0,.25);animation:envb .4s}.wd-say.scream{background:#e0453a;color:#fff}.wd-say.happy{background:#ffd54a}",
    ".wd-card{text-align:center;padding:4px 4px 8px}.wd-face{font-size:64px;animation:wdbob .6s ease-in-out infinite alternate}.wd-msg{font-size:16px;line-height:1.6;margin:8px 0 6px;word-break:keep-all}.wd-sub{font-size:12px;color:var(--text2);margin:4px 0;word-break:keep-all}",
    "#twres{position:fixed;inset:0;z-index:66;display:none;place-items:start center;background:rgba(5,8,20,.72);-webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px);padding:calc(20px + env(safe-area-inset-top)) 16px calc(40px + env(safe-area-inset-bottom));overflow-y:auto;-webkit-overflow-scrolling:touch;overscroll-behavior:contain}",
    "#twres.on{display:grid}",
    ".rcard{position:relative;margin:auto 0;width:min(100%,380px);background:#fff;color:#151b2b;border-radius:24px;padding:22px 20px;text-align:center;box-shadow:0 20px 50px rgba(0,0,0,.5);animation:deedin2 .5s cubic-bezier(.2,.9,.3,1.3)}",
    "@keyframes deedin2{from{opacity:0;transform:scale(.7) translateY(30px)}to{opacity:1;transform:none}}",
    ".rcard .rbig{font-size:64px;line-height:1}.rcard h2{font-size:21px;margin:8px 0 4px;letter-spacing:-.5px}.rcard p{margin:0 0 14px;color:#6b7486;font-size:14px}",
    ".rcard.win{background:linear-gradient(180deg,#fff8d6,#fff 40%)}.rcard.lose{background:linear-gradient(180deg,#eef0f6,#fff 40%)}",
    ".rstats{display:grid;grid-template-columns:1fr 1fr;gap:6px;text-align:left}",
    ".rrow{background:#f4f6fa;border-radius:12px;padding:8px 10px}.rrow span{display:block;font-size:11.5px;color:#6b7486}.rrow b{font-size:15px;font-variant-numeric:tabular-nums}",
    ".rreal{margin-top:10px;font-size:13px;font-weight:700;color:#11683b;background:#e3f6ea;border-radius:12px;padding:8px}",
    ".rbtns{display:flex;gap:8px;margin-top:14px}.rbtns button{flex:1;height:48px;margin:0;border-radius:14px;font-size:15px}",
    // 땅 주인 표시 강화
    ".tw-t.owned .tbd{background:var(--oc);color:#fff;margin:0 2px 2px;width:calc(100% - 4px);border-radius:0 0 6px 6px}",
    ".tw-t.owned.theirs .tbd{background:repeating-linear-gradient(135deg,var(--oc) 0 5px,color-mix(in srgb,var(--oc) 70%,#000) 5px 10px)}",
    ".tw-t.owned.mine .tbd{background:linear-gradient(180deg,#25c96f,#128a4b)}",
    ".tw-t.owned .tp{color:#fff!important;text-shadow:0 1px 1px rgba(0,0,0,.3)}",
    ".tw-t.owned .ol{font-size:clamp(7px,2vw,9px);font-weight:800;white-space:nowrap;overflow:hidden;max-width:100%;letter-spacing:-.4px;opacity:.95}",
    ".tw-t.owned.mine{box-shadow:inset 0 0 0 2px #18a058,0 0 10px rgba(24,160,88,.6)}",
    ".tw-t.owned.theirs{background:#fff;box-shadow:inset 0 0 0 2px var(--oc),0 2px 0 rgba(0,0,0,.22)}",
    ".tw-t.owned .lvc{background:rgba(255,255,255,.25)}",
    // 고를 때: 고를 수 있는 땅은 솟아오르고 나머지는 가라앉아요
    ".tw-board.picking .tw-t:not(.cantrade):not(.canbuild){opacity:.3;filter:grayscale(.7)}",
    ".tw-t.cantrade,.tw-t.canbuild{z-index:5;transform:translateY(-8px) scale(1.12);transition:transform .25s cubic-bezier(.2,.9,.3,1.4);animation:rise 1.2s ease-in-out infinite alternate!important}",
    ".tw-t.cantrade{box-shadow:0 0 0 3px #ff6fa0,0 14px 20px rgba(0,0,0,.55)!important}.tw-t.canbuild{box-shadow:0 0 0 3px #ffd34d,0 14px 20px rgba(0,0,0,.55)!important}",
    "@keyframes rise{from{transform:translateY(-6px) scale(1.1)}to{transform:translateY(-11px) scale(1.14)}}",
    // 피해 지역
    ".tw-t.damaged{filter:saturate(.55)}.tw-t.damaged::after{content:'';position:absolute;inset:0;background:repeating-linear-gradient(-45deg,rgba(60,90,160,.0) 0 6px,rgba(60,90,160,.16) 6px 8px);pointer-events:none}",
    ".tw-t .dmg{position:absolute;top:1px;right:1px;font-style:normal;font-size:10px;background:#d0362b;color:#fff;border-radius:6px;padding:0 2px;line-height:1.3;z-index:2}.tw-t .dmg b{font-size:8px;margin-left:1px}",
    ".tw-news .dz{font-size:12px;font-weight:800;color:#fff;background:#d0362b;border-radius:8px;padding:2px 7px}",
    // 긴급 속보
    "#twnews{position:fixed;inset:0;z-index:80;display:none;flex-direction:column;background:#0b0f1c;color:#fff}",
    "#twnews.on{display:flex;animation:bnin .5s cubic-bezier(.32,.72,0,1)}@keyframes bnin{from{opacity:0;transform:scale(1.06)}to{opacity:1;transform:none}}",
    ".bn-top{display:flex;align-items:center;gap:10px;background:#d0021b;padding:calc(14px + env(safe-area-inset-top)) 16px 12px;box-shadow:0 4px 0 #8e0012}",
    ".bn-top b{font-size:24px;font-weight:900;letter-spacing:2px}.bn-live{font-size:12px;font-weight:900;background:#fff;color:#d0021b;border-radius:4px;padding:2px 6px;animation:blink 1s steps(2) infinite}",
    "@keyframes blink{50%{opacity:.3}}.bn-ch{margin-left:auto;font-size:12px;opacity:.85;font-weight:700}",
    ".bn-body{flex:1;overflow:auto;padding:20px 18px;max-width:560px;margin:0 auto;width:100%}",
    ".bn-e{font-size:64px;line-height:1}.bn-body h1{font-size:clamp(24px,7vw,32px);line-height:1.25;margin:10px 0;letter-spacing:-1px;font-weight:900}",
    ".bn-body p{font-size:16px;line-height:1.55;color:#cdd3e1;margin:0 0 16px}",
    ".bn-fx{display:grid;grid-template-columns:1fr 1fr;gap:8px}.bn-fx div{background:rgba(255,255,255,.07);border-radius:12px;padding:10px 12px}",
    ".bn-fx span{display:block;font-size:12px;color:#9aa3b8}.bn-fx b{font-size:15px}.bn-fx .dn{color:#ff6b6b;font-size:22px}",
    ".bn-mine{margin-top:12px;background:#ffd34d;color:#3b2a00;font-weight:800;border-radius:12px;padding:12px;font-size:14.5px;line-height:1.45}",
    ".bn-tip{margin-top:10px;font-size:13px;color:#aab3c9;line-height:1.5}",
    ".bn-body .primary{margin-top:16px;width:100%;height:54px;border-radius:16px;font-size:17px;background:#fff;color:#0b0f1c}",
    ".bn-ticker{background:#ffd34d;color:#1b1b1b;font-weight:800;font-size:14px;white-space:nowrap;overflow:hidden;padding:10px 0 calc(10px + env(safe-area-inset-bottom))}",
    ".bn-ticker span{display:inline-block;padding-left:100%;animation:tick 14s linear infinite}@keyframes tick{to{transform:translateX(-100%)}}",
    "@media (prefers-reduced-motion: reduce){#twnews.on,.bn-live,.bn-ticker span,.tw-t.cantrade,.tw-t.canbuild{animation:none!important}}",
    // 호재, 앵커
    ".tw-news .dz.gz{background:#12a150}.tw-t .dmg.gd{background:#12a150}",
    ".tw-t.boom{box-shadow:0 0 0 2px #2fd47a,0 0 12px rgba(47,212,122,.7)}.tw-t.boom::after{content:'';position:absolute;inset:0;background:linear-gradient(0deg,rgba(47,212,122,.18),transparent 60%);pointer-events:none}",
    "#twnews.good{background:#06140e}#twnews.good .bn-top{background:#0f9d58;box-shadow:0 4px 0 #0a6b3c}#twnews.good .bn-live{color:#0f9d58}#twnews.good .bn-ticker{background:#7ef0b0}",
    ".bn-fx .up{color:#4ef08f;font-size:22px}",
    ".bn-studio{display:flex;align-items:flex-end;gap:12px;background:linear-gradient(180deg,#1d2a55,#101833);border-radius:16px;padding:12px 14px 0;box-shadow:inset 0 0 0 1px rgba(255,255,255,.08)}",
    "#twnews.good .bn-studio{background:linear-gradient(180deg,#123d2a,#0a2118)}",
    ".bn-studio .bn-e{margin-left:auto;padding-bottom:12px}",
    ".anchor{width:128px;height:136px;image-rendering:pixelated;flex:none}",
    ".anchor .mopen{animation:mouth .32s steps(1) infinite}.anchor .mclose{animation:mouth2 .32s steps(1) infinite}",
    "@keyframes mouth{0%{opacity:1}50%{opacity:0}}@keyframes mouth2{0%{opacity:0}50%{opacity:1}}",
    ".anchor .arms{animation:tap .5s steps(1) infinite}@keyframes tap{0%{transform:translateY(-3px)}50%{transform:translateY(0)}}",
    "@media (prefers-reduced-motion: reduce){.anchor .mopen,.anchor .mclose,.anchor .arms{animation:none}}",
    // 판매 심리, 먼저 오는 제안
    ".mood{background:var(--fill);border-radius:12px;padding:10px 12px;margin:4px 0 8px}.mh{display:flex;justify-content:space-between;font-size:13px}.mh span{color:var(--text2)}",
    ".mbar{height:8px;border-radius:4px;background:rgba(0,0,0,.1);margin:6px 0 4px;overflow:hidden}.mbar i{display:block;height:100%;border-radius:4px;background:linear-gradient(90deg,#3aa7de,#ffb300,#e0453a)}",
    ".mood small{font-size:11.5px;color:var(--text2)}",
    ".haggle{display:block;width:100%;margin-top:8px;min-height:44px;border-radius:12px;border:1.5px dashed #c9a24a;background:#fff8e6;color:#8a5a00;font-size:14px;font-weight:800}",
    ".haggle-say{background:#fff3d6;color:#5b4210;border-radius:12px;padding:8px 10px;font-size:13.5px;font-weight:700;margin:6px 0;text-align:center;animation:envb .35s}",
    ".irr{display:flex;align-items:center;gap:8px;font-size:12px;color:var(--text2);margin:4px 0}.irr span{white-space:nowrap}.irrbar{flex:1;height:7px;border-radius:4px;background:rgba(0,0,0,.1);overflow:hidden}.irrbar i{display:block;height:100%;background:linear-gradient(90deg,#ffb300,#e0453a);transition:width .3s}",
    ".offer-big{text-align:center;background:var(--fill);border-radius:14px;padding:10px;margin:6px 0 4px}.offer-big span{display:block;font-size:12px;color:var(--text2);text-decoration:line-through}",
    ".offer-big b{display:block;font-size:26px;color:#e0453a;letter-spacing:-.5px}.offer-big.up b{color:#12a150}.offer-big small{font-size:13px;font-weight:700;color:var(--text2)}",
    // 부도 매물
    ".tw-t.onsale{box-shadow:inset 0 0 0 2.5px #ff8a00,0 0 10px rgba(255,138,0,.6)}.tw-t.onsale .tp{color:#e06b00}",
    ".tw-t .salebadge{position:absolute;bottom:1px;left:1px;font-style:normal;font-size:9px;background:#ff8a00;border-radius:5px;padding:0 2px;line-height:1.35}",
    // 경매장, 대부업체, 빚
    "#twfs{position:fixed;inset:0;z-index:78;display:none;flex-direction:column;background:#0c1022;color:#fff}#twfs.on{display:flex;animation:iosBg .34s ease-out}",
    ":where(#twfs.on)>*{animation:iosUp .52s cubic-bezier(.32,.72,0,1) both}:where(#twfs.swap)>*{animation:iosSwap .4s cubic-bezier(.32,.72,0,1) both}#twfs.swap{animation:none}#twfs.still{animation:none}:where(#twfs.still)>*{animation:none}",
    "#twfs.out{display:flex;pointer-events:none;animation:iosOut .28s cubic-bezier(.4,0,.6,1) forwards}:where(#twfs.out)>*{animation:iosDown .28s cubic-bezier(.4,0,.6,1) forwards}",
    "#twnews.out{pointer-events:none;animation:iosOut .28s cubic-bezier(.4,0,.6,1) forwards!important}.iosout{animation:iosOut .28s cubic-bezier(.4,0,.6,1) forwards!important}",
    "@keyframes iosBg{from{opacity:0}to{opacity:1}}@keyframes iosUp{from{opacity:0;transform:translateY(28px) scale(.965)}to{opacity:1;transform:none}}@keyframes iosSwap{from{opacity:0;transform:scale(.975)}to{opacity:1;transform:none}}",
    "@keyframes iosOut{from{opacity:1}to{opacity:0}}@keyframes iosDown{from{opacity:1;transform:none}to{opacity:0;transform:translateY(14px) scale(.985)}}",
    "@media (prefers-reduced-motion: reduce){#twfs.on,:where(#twfs.on)>*,#twfs.out,:where(#twfs.out)>*,.iosout{animation:none!important}}",
    ".fs-top{display:flex;align-items:center;flex-wrap:wrap;gap:4px 10px;padding:calc(14px + env(safe-area-inset-top)) 16px 12px}.fs-top b{font-size:20px;font-weight:900;white-space:nowrap}.fs-top span{margin-left:auto;font-size:12px;opacity:.85;text-align:right}",
    ".auc-top{background:#8a5a00}.shark-top{background:#1b2a44;box-shadow:0 3px 0 #0d1526}.debt-top{background:#a32020}",
    ".fs-body{flex:1;overflow:auto;padding:16px 18px calc(20px + env(safe-area-inset-bottom));max-width:520px;margin:0 auto;width:100%}",
    ".fs-body h2{font-size:20px;line-height:1.35;margin:10px 0;text-align:center}.fs-p{color:#c3cadb;text-align:center;font-size:14px;margin:0 0 12px}",
    ".fs-btns{display:flex;gap:8px;margin-top:14px}.fs-btns button{flex:1;min-height:52px;border-radius:14px;font-size:16px;margin:0}.fs-btns.three button{font-size:14px;line-height:1.25}.fs-btns small{display:block;font-size:11px;opacity:.85}",
    "#twfs .ghost{background:rgba(255,255,255,.14);color:#fff}#twfs .primary:disabled{opacity:.35}",
    ".fs-btns .hot{background:linear-gradient(180deg,#ff8a65,#e0453a)}",
    ".shark{display:block;width:150px;height:160px;margin:0 auto;image-rendering:pixelated}.shark .jaw{animation:mouth .4s steps(1) infinite}",
    ".sharkhit{display:block;position:relative;margin:0 auto;background:none;border:0;padding:0;cursor:pointer;-webkit-tap-highlight-color:transparent}.sharkhit:active .shark{transform:scale(.94,.86)}",
    ".hammer-hint{position:absolute;right:-6px;top:6px;font-style:normal;font-size:11px;font-weight:800;color:#ffd54a;background:rgba(0,0,0,.35);border-radius:8px;padding:2px 6px;animation:hint 1.6s ease-in-out infinite}@keyframes hint{50%{transform:rotate(-12deg) scale(1.1)}}",
    ".fs-tip{font-size:11.5px;color:#7d879c;text-align:center;margin:10px 0 0}.fs-p.rival{color:#ffd54a;font-weight:700}.loan-card s{opacity:.6;font-weight:500}",
    ".opt.off{opacity:.55}",
    ".bonk-stage{position:relative;width:180px;margin:0 auto}.bonk-stage .shark{animation:squish .5s .25s both}",
    ".hammer{position:absolute;width:70px;height:78px;left:-14px;top:-30px;z-index:2;transform-origin:50% 95%;animation:bonk .45s ease-in both;image-rendering:pixelated}",
    "@keyframes bonk{0%{transform:rotate(-70deg) translate(-10px,-20px)}70%{transform:rotate(25deg)}85%{transform:rotate(15deg)}100%{transform:rotate(22deg)}}",
    "@keyframes squish{0%{transform:scale(1)}30%{transform:scale(1.15,.7) translateY(18px)}60%{transform:scale(.95,1.08)}100%{transform:scale(1)}}",
    ".pow{position:absolute;left:50%;top:-6px;z-index:3;font-size:30px;font-weight:900;color:#ffd54a;-webkit-text-stroke:2px #e0453a;transform:translateX(-50%);animation:pow .7s .3s both}@keyframes pow{0%{opacity:0;transform:translateX(-50%) scale(.3)}40%{opacity:1;transform:translateX(-50%) scale(1.3)}100%{opacity:0;transform:translateX(-50%) translateY(-24px) scale(1)}}",
    ".shark.cry .jaw{display:none}.shark .tears rect{animation:tear .8s linear infinite}@keyframes tear{0%{transform:translateY(0);opacity:1}100%{transform:translateY(5px);opacity:0}}",
    ".loan-card{display:grid;grid-template-columns:1fr 1fr;gap:8px}.loan-card div{background:rgba(255,255,255,.07);border-radius:12px;padding:10px}.loan-card span{display:block;font-size:12px;color:#9aa3b8}.loan-card b{font-size:15px}.loan-card .dn{color:#ff8a80}.loan-card .up{color:#5cf09a}",
    ".fs-warn{font-size:12.5px;color:#ffb4a8;text-align:center;margin:10px 0 0}",
    ".auc-now{text-align:center;background:rgba(255,211,77,.12);border-radius:14px;padding:10px;margin:8px 0}.auc-now span{display:block;font-size:13px;color:#ffe08a}.auc-now b{font-size:30px;color:#ffd34d;font-variant-numeric:tabular-nums}",
    ".auc-log{font-size:13.5px;line-height:1.6;min-height:60px}.auc-log div{border-bottom:1px solid rgba(255,255,255,.07);padding:3px 0}.auc-log div:last-child{color:#ffd34d;font-weight:700}.auc-log small{color:#9aa3b8}",
    ".envs{display:flex;justify-content:center;gap:10px;margin:10px 0}.env{display:flex;flex-direction:column;align-items:center;gap:2px;background:rgba(255,255,255,.07);border-radius:12px;padding:8px 10px;min-width:74px}",
    ".env b{font-size:12.5px;color:#fff;margin-top:2px;font-variant-numeric:tabular-nums}.env.rk1{background:rgba(255,211,77,.25);box-shadow:0 0 0 2px #ffd34d}.env.rk1 b{color:#ffd34d}",
    ".env span{font-size:30px;animation:envb 1.2s ease-in-out infinite}.env small{font-size:11px;color:#c3cadb}.env.opened span{animation:none}.env.opened span::after{content:'';}",
    "@keyframes envb{50%{transform:translateY(-4px) rotate(-4deg)}}",
    ".aucin{display:flex;gap:8px;margin-top:12px}.aucin input{flex:1;min-width:0;height:52px;border:0;border-radius:14px;background:rgba(255,255,255,.12);color:#fff;font-size:18px;font-weight:700;padding:0 14px}.aucin input::placeholder{color:rgba(255,255,255,.5);font-size:14px;font-weight:500}.aucin .primary{width:auto;padding:0 20px;margin:0;height:52px;border-radius:14px;font-size:16px}",
    ".auc-msg{margin-top:10px;font-size:15px;text-align:center}.auc-cash{text-align:center;font-size:13px;color:#c9d0de;margin-top:6px}",
    // v131 🧊 3D 보드
    ".tw-stage{position:relative}.tw-stage.on{perspective:1100px;perspective-origin:50% 0%;padding:6px 0 26px;margin-top:-48px}",
    ".tw-stage.on .tw-board{transform:rotateX(22deg);transform-origin:50% 100%;transform-style:preserve-3d;box-shadow:0 2px 0 #121a3e,0 4px 0 #10173a,0 6px 0 #0e1535,0 8px 0 #0c1330,0 10px 0 #0a102b,0 34px 40px -8px rgba(0,0,0,.6)!important}",
    ".tw-stage.on::after{content:'';position:absolute;left:8%;right:8%;bottom:4px;height:26px;border-radius:50%;background:radial-gradient(closest-side,rgba(0,0,0,.45),transparent);pointer-events:none}",
    ".tw-stage.on .tw-t{transform:translateZ(3px);box-shadow:0 3px 0 rgba(0,0,0,.28),0 5px 6px rgba(0,0,0,.18)!important}",
    ".tw-stage.on .tw-t.owned{transform:translateZ(7px);box-shadow:0 5px 0 color-mix(in srgb,var(--oc,#888) 60%,#000),0 8px 10px rgba(0,0,0,.25)!important}",
    ".tw-stage.on .tw-t .lvc.htl{display:none}",
    ".bld3{position:relative;z-index:5;pointer-events:none;align-self:end;justify-self:end;margin-right:1px;width:44%;height:92%;transform-origin:50% 100%;transform:translateZ(9px) rotateX(-22deg);display:flex;flex-direction:column;align-items:center;justify-content:flex-end;animation:bld3in .5s cubic-bezier(.2,1.4,.4,1) both}",
    ".bld3 .htl{width:100%;height:100%;filter:drop-shadow(0 3px 2px rgba(0,0,0,.35))}.bld3 b{display:block;width:70%;height:4px;margin-top:-2px;border-radius:50%;background:var(--oc);opacity:.85}",
    "@keyframes bld3in{from{transform:translateZ(9px) rotateX(-22deg) scaleY(0)}to{transform:translateZ(9px) rotateX(-22deg) scaleY(1)}}",
    ".tw-stage.on .memk{transform:translateZ(16px) rotateX(-22deg);transform-origin:50% 100%}",
    ".tw-stage.on .tok{transform:translateZ(2px)}",
    ".tw-stage.on .tw-center{transform:translateZ(2px);box-shadow:0 3px 0 rgba(0,0,0,.18),inset 0 0 0 1px rgba(0,0,0,.04)!important}",
    ".v3db{font-size:12px!important;font-weight:900;letter-spacing:-.5px}.v3db.on{background:rgba(255,212,92,.25)!important;color:#ffd45c}",
    "@media (prefers-reduced-motion: reduce){.bld3{animation:none}}",
    ".feepaybtn{width:100%;height:52px;border-radius:14px;margin-top:10px;font-size:16px}.wd-card .amtf{text-align:left}",
    // v127 QA 수정
    ".aucq button:disabled,.aucin button:disabled,.aucin input:disabled{opacity:.4;box-shadow:none}.aucpoor{margin-top:8px;text-align:center;font-size:14px;font-weight:700;color:#ffb4a8}",
    ".hogask .hogbtns{display:flex;gap:8px;margin-top:10px}.hogask .hogbtns button{flex:1;height:46px;border-radius:12px;font-weight:800}.hogask .hogbtns button:disabled{opacity:.4}",
    ".papertxt{width:100%;box-sizing:border-box;border:1px solid var(--line,#e5e8eb);border-radius:12px;padding:10px;font:inherit;font-size:14px;line-height:1.5;resize:none;background:var(--fill,#f2f4f6);color:inherit}",
    ".demonote{margin:-4px 0 10px;font-size:13px;color:var(--text2)}",
    ".dsvg{display:inline-block;vertical-align:middle;margin:0 1px}.iconbtn svg{display:block;margin:auto}",
    ".tw-pf .deed{cursor:default}.pf-note{margin-top:8px;font-size:12px;color:var(--text2,#6b7684)}",
    ".tw-more2 span{white-space:nowrap;flex-shrink:0}.tw-more2 button{flex-shrink:1;min-width:0}",
    ".jail-top span{color:#ffe1dc!important;opacity:1!important}.fs-jail .fs-p{color:#eef1f6}",
    ".deedpop>b{background:#1b1030;color:#ffd45c!important;padding:6px 14px;border-radius:99px;text-shadow:none!important}",
    ".memk i{width:clamp(26px,7vw,34px)!important;height:clamp(26px,7vw,34px)!important;font-size:clamp(16px,4.4vw,20px)!important}",
    "body.town-open:has(#twres.on) #toast{top:calc(16px + env(safe-area-inset-top));bottom:auto}",
    "body.town-open #sheet{padding-bottom:calc(24px + env(safe-area-inset-bottom))}",
    ".debt-big{text-align:center;font-size:40px;font-weight:900;color:#ff6b6b;margin:10px 0}",
    ".opt{display:grid;grid-template-columns:44px 1fr;align-items:center;column-gap:10px;width:100%;text-align:left;border:0;border-radius:16px;background:rgba(255,255,255,.08);color:#fff;padding:14px;margin-top:10px}",
    ".opt span{grid-row:1/3;font-size:28px;text-align:center}.opt b{font-size:16px}.opt small{color:#aab3c9;font-size:12.5px}",
    ".deeds.pick{flex-wrap:wrap;justify-content:center;overflow:visible}.deedbtn{border:0;background:none;padding:0}",
    ".swapbox{margin-top:14px;padding-top:12px;border-top:1px solid var(--line)}.swapbox>b{display:block;font-size:15px}.swapbox>small{display:block;font-size:12px;color:var(--text2);margin:2px 0 8px}",
    ".swapl{display:flex;flex-wrap:wrap;gap:6px}.swc{display:flex;align-items:center;gap:5px;border:1.5px solid var(--line);background:var(--card);color:var(--text);border-radius:999px;padding:6px 10px;font-size:13px;font-weight:700}.swc i{width:9px;height:9px;border-radius:50%;background:var(--gc)}.swc small{font-size:11px;color:var(--text2);font-weight:500}.swc.on{border-color:#3182f6;background:#e8f3ff;color:#1b64da}",
    ".swap2{display:grid;grid-template-columns:1fr auto 1fr;align-items:center;gap:6px;margin:6px 0}.swap2>b{font-size:22px;color:var(--text2)}.swap2 .deed{transform:scale(.82);transform-origin:top center;margin-bottom:-30px}.swap2 small{display:block;text-align:center;font-size:12px;color:var(--text2);font-weight:700}",
    ".custom{display:flex;gap:8px;margin-top:10px}.custom input{flex:1;min-width:0;height:46px;border:0;border-radius:12px;background:var(--fill);padding:0 12px;font-size:16px;color:var(--text)}.custom .primary{width:auto;padding:0 16px;margin:0;height:46px}",
    ".a-auc{background:linear-gradient(180deg,#ffcf6b,#e0a000);box-shadow:0 3px 0 #9a6b00}",
    ".loanbar.urgent{background:#ffe1e1;color:#a32020;animation:urg 1s ease-in-out infinite}.loanbar.urgent button{background:#a32020}@keyframes urg{50%{box-shadow:0 0 0 3px rgba(224,69,58,.35)}}",
    ".loanbar{font-size:11px;font-weight:700;color:#1b2a44;background:#dfe8ff;border-radius:10px;padding:5px 8px;display:flex;align-items:center;gap:6px}.loanbar button{margin-left:auto;border:0;border-radius:8px;background:#1b2a44;color:#fff;font-size:11px;font-weight:800;padding:4px 8px}",
    // 호재 반짝, 악재 비
    ".tw-t.boom::before{content:'';position:absolute;inset:0;background:linear-gradient(110deg,transparent 35%,rgba(255,255,255,.95) 50%,transparent 65%);background-size:250% 100%;animation:shine 1.6s linear infinite;pointer-events:none;z-index:1;mix-blend-mode:screen}",
    "@keyframes shine{from{background-position:130% 0}to{background-position:-130% 0}}",
    ".tw-t.boom .th::after{content:'✨';position:absolute;top:-2px;right:1px;font-size:9px;animation:twinkle 1s ease-in-out infinite alternate}@keyframes twinkle{from{opacity:.2;transform:scale(.7)}to{opacity:1;transform:scale(1.2)}}",
    ".tw-t.damaged::after{background:linear-gradient(180deg,rgba(40,60,110,.25),rgba(40,60,110,.12)),repeating-linear-gradient(100deg,transparent 0 6px,rgba(170,200,255,.75) 6px 7px,transparent 7px 13px)!important;background-size:100% 100%,26px 18px!important;animation:rain .5s linear infinite}",
    "@keyframes rain{from{background-position:0 0,0 0}to{background-position:0 0,-4px 18px}}",
    "@media (prefers-reduced-motion: reduce){.hammer,.pow,.bonk-stage .shark,.shark .tears rect,.hammer-hint,.tw-t.boom::before,.tw-t.boom .th::after,.tw-t.damaged::after,.shark .jaw{animation:none}}",
    // 입출금 알림
    "#twnoti{position:fixed;top:calc(10px + env(safe-area-inset-top));left:50%;transform:translateX(-50%);width:min(92vw,420px);z-index:70;display:flex;flex-direction:column;gap:6px;pointer-events:none}",
    ".nt{display:flex;align-items:center;gap:12px;background:rgba(18,22,38,.93);-webkit-backdrop-filter:blur(14px);backdrop-filter:blur(14px);color:#fff;border-radius:18px;padding:11px 14px;box-shadow:0 12px 30px rgba(0,0,0,.4),inset 0 0 0 1px rgba(255,255,255,.08);animation:ntin .38s cubic-bezier(.2,.8,.2,1)}",
    ".nt .ni{width:36px;height:36px;border-radius:11px;display:grid;place-items:center;font-size:19px;background:rgba(255,255,255,.1);flex:none}",
    ".nt .nb2{min-width:0}.nt b{display:block;font-size:19px;font-variant-numeric:tabular-nums;letter-spacing:-.3px}.nt.in b{color:#5cf09a}.nt.out b{color:#ff8a80}",
    ".nt small{display:block;font-size:12.5px;color:rgba(255,255,255,.75);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}",
    ".nt.bye{animation:ntout .4s ease forwards}",
    "@keyframes ntin{from{opacity:0;transform:translateY(-24px) scale(.96)}to{opacity:1;transform:none}}@keyframes ntout{to{opacity:0;transform:translateY(-14px)}}",
    // 악마의 한마디
    ".sy.talk{animation:talkin 2.7s ease forwards;display:flex;flex-direction:column;align-items:center;gap:6px;padding:0 20px}",
    ".sy.talk .sy-e{font-size:48px;line-height:1;filter:drop-shadow(0 4px 10px rgba(0,0,0,.5))}",
    ".sy-bb{position:relative;max-width:300px;background:#fff;border:3px solid var(--pc);border-radius:20px;padding:10px 16px 12px;box-shadow:0 8px 0 rgba(0,0,0,.25),0 18px 40px rgba(0,0,0,.45);text-align:center}",
    ".sy-bb::before{content:'';position:absolute;left:50%;top:-11px;width:16px;height:16px;background:#fff;border-left:3px solid var(--pc);border-top:3px solid var(--pc);transform:translateX(-50%) rotate(45deg)}",
    ".sy-n{display:inline-block;font-style:normal;font-size:12px;font-weight:800;color:#fff;background:var(--pc);border-radius:999px;padding:2px 10px;margin-bottom:4px}",
    ".sy.talk .sy-bb b{display:block;font-size:clamp(19px,5.6vw,24px);font-weight:900;color:#141a2a;letter-spacing:-.6px;line-height:1.3;text-shadow:none;word-break:keep-all}",
    "@keyframes talkin{0%{opacity:0;transform:scale(.6) translateY(20px)}10%{opacity:1;transform:scale(1.06)}16%{transform:scale(1)}85%{opacity:1;transform:none}100%{opacity:0;transform:translateY(-14px)}}",
    ".sheet-open #twsay{place-items:start center;padding:calc(64px + env(safe-area-inset-top)) 0 0}",
    "#twsay{position:fixed;inset:0;display:grid;place-items:end center;padding-bottom:calc(16vh + env(safe-area-inset-bottom));z-index:88;pointer-events:none}",
    ".sy{text-align:center;animation:syin 2s ease forwards;padding:0 24px}",
    ".sy span{display:block;font-size:44px;filter:grayscale(.3)}",
    ".sy b{display:block;font-size:clamp(30px,10vw,48px);font-weight:900;color:rgba(170,175,188,.95);letter-spacing:-1.5px;line-height:1.15;text-shadow:0 3px 18px rgba(0,0,0,.45);word-break:keep-all}",
    "@keyframes syin{0%{opacity:0;transform:scale(.7)}12%{opacity:1;transform:scale(1.07)}22%{transform:scale(1)}70%{opacity:1;transform:none}100%{opacity:0;transform:translateY(-26px)}}",
    ".jail-top{background:#7a2f2a}.jail-art{font-size:72px;text-align:center;margin:18px 0 6px;filter:drop-shadow(0 6px 14px rgba(0,0,0,.4))}",
    ".jail-btns{display:flex;flex-direction:column;gap:10px}.jail-btns button{width:100%;height:54px;font-size:17px}",
    // v95 경매 버튼, 봉투 순위, 이동, 8비트
    ".aucfloor{border:0;border-radius:8px;background:#ffd45c;color:#1b2a44;font-weight:800;font-size:13px;padding:3px 8px;margin:0 2px;cursor:pointer}.aucfloor:active{transform:scale(.96)}",
    ".aucq{display:flex;gap:8px;margin:8px 0 0}.aucq button{flex:1;height:44px;border:0;border-radius:12px;background:rgba(255,255,255,.14);color:#fff;font-size:15px;font-weight:800}.aucq .allin{background:linear-gradient(180deg,#ff8a5c,#e0453a);box-shadow:0 3px 0 #9c2b22}.aucq button:active{transform:translateY(2px)}",
    ".envs-rank{flex-direction:column;align-items:stretch;gap:6px;max-width:340px;margin:10px auto}.envs-rank .env{flex-direction:row;justify-content:space-between;padding:10px 14px;animation:envpop .3s cubic-bezier(.2,1.4,.4,1) both}.envs-rank .env span{font-size:22px}.envs-rank .env small{flex:1;text-align:left;margin-left:10px;font-size:14px}.envs-rank .env b{font-size:16px;margin:0}",
    "@keyframes envpop{from{opacity:0;transform:translateY(-10px) scale(.9)}to{opacity:1;transform:none}}",
    ".twq-lv{display:inline-block;margin:0 auto 6px;padding:4px 12px;border-radius:99px;background:rgba(255,212,92,.16);color:#ffd45c;font-size:14px;font-weight:800}",
    ".tw-t.stepon{animation:stepon .3s ease-out}@keyframes stepon{0%{filter:brightness(1.35) saturate(1.3);transform:translateY(2px)}100%{filter:none;transform:none}}",
    ".memk.hop{animation:mhop .24s ease-out}.memk.land{animation:mland .42s cubic-bezier(.2,1.6,.4,1)}.tok.hop{animation:mhop .2s ease-out}.tok.land{animation:mland .35s ease-out}",
    "@keyframes mhop{0%{transform:translateY(0) scale(1.1,.88)}45%{transform:translateY(-9px) scale(.92,1.1)}100%{transform:none}}@keyframes mland{0%{transform:translateY(-12px)}55%{transform:translateY(0) scale(1.25,.78)}100%{transform:none}}",
    ".pxdust{position:fixed;z-index:61;width:4px;height:4px;pointer-events:none;image-rendering:pixelated;animation:pxd .5s steps(5) forwards}@keyframes pxd{to{transform:translate(var(--dx),var(--dy));opacity:0}}",
    "#twarc{position:fixed;left:50%;top:34%;transform:translate(-50%,-50%);z-index:70;pointer-events:none;text-align:center;animation:arcin .95s cubic-bezier(.2,.9,.3,1) forwards;background:rgba(20,16,44,.92);border-radius:18px;padding:14px 22px 12px;box-shadow:0 0 0 3px var(--ac),0 14px 40px rgba(0,0,0,.55);max-width:88vw}",
    "#twarc b{display:block;font-family:'Press Start 2P',ui-monospace,monospace;font-size:clamp(22px,7.5vw,34px);color:var(--ac);text-shadow:3px 3px 0 #1b1030,-2px 0 0 #1b1030,0 -2px 0 #1b1030,6px 6px 0 rgba(0,0,0,.35);letter-spacing:2px}",
    "#twarc small{display:inline-block;margin-top:10px;padding:4px 10px;background:#1b1030;color:#fff;font-size:13px;font-weight:800;box-shadow:0 0 0 2px var(--ac)}",
    "@keyframes arcin{0%{opacity:0;transform:translate(-50%,-50%) scale(.6)}14%{opacity:1;transform:translate(-50%,-50%) scale(1.06)}22%{transform:translate(-50%,-50%) scale(1)}80%{opacity:1;transform:translate(-50%,-50%) scale(1)}100%{opacity:0;transform:translate(-50%,-62%) scale(.96)}}",
    "@media (prefers-reduced-motion: reduce){#twarc,.envs-rank .env,.memk.hop,.memk.land,.tw-t.stepon{animation:none}}",
    // v94 호텔 모형, 명언, 동기부여
    ".htl{display:inline-block;font-style:normal;line-height:0}.htl svg{width:100%;height:100%;display:block;overflow:visible}",
    ".tw-t .lvc.htl{width:16px;height:22px;padding:0;margin:-3px 2px 0 0;background:none!important;border-radius:0;vertical-align:-6px;filter:drop-shadow(0 1px 0 rgba(0,0,0,.15))}",
    ".lmk-in .htl{width:92px;height:130px;animation:lmkup .9s cubic-bezier(.2,1.35,.4,1) both;transform-origin:50% 100%}.lmk-in .htl.s{width:62px;height:88px;animation-delay:.25s}",
    "#twq{position:fixed;inset:0;z-index:79;display:grid;place-items:center;padding:24px;background:radial-gradient(circle at 50% 35%,#2b3a2f,#0b120e 75%);animation:bnin .4s ease}",
    ".twq-in{max-width:360px;width:100%;text-align:center;color:#eef3ea}.twq-h{font-size:13px;letter-spacing:4px;opacity:.6;margin-bottom:18px}",
    ".zq{margin:0 auto}.zq p{margin:0;font-size:21px;line-height:1.6;font-weight:700;letter-spacing:-.4px;word-break:keep-all}.zq small{display:block;margin-top:12px;font-size:14px;opacity:.65;letter-spacing:1px}",
    ".twq-vs{display:flex;justify-content:center;gap:22px;margin:30px 0 6px}.twq-vs span{font-size:44px;line-height:1;display:flex;flex-direction:column;align-items:center;gap:6px}.twq-vs .rare{position:relative;filter:drop-shadow(0 0 14px rgba(255,200,60,.9));animation:rareglow 1.6s ease-in-out infinite}.rare-tag{position:absolute;top:-22px;left:50%;transform:translateX(-50%);font-style:normal;font-size:10.5px;font-weight:900;color:#1b1400;background:#ffd54a;border-radius:999px;padding:2px 8px;white-space:nowrap}@keyframes rareglow{50%{filter:drop-shadow(0 0 24px rgba(255,210,80,1))}}.twq-vs small{font-size:12.5px;font-weight:700;opacity:.9;max-width:104px;text-align:center;line-height:1.3;word-break:keep-all}.twq-vs em{font-style:normal;font-size:10.5px;opacity:.6;white-space:nowrap}.twq-vs{gap:12px!important}",
    ".twq-s{font-size:13px;opacity:.7;margin-bottom:22px}.twq-in .primary{width:100%;height:52px;border-radius:14px;font-size:16px;background:#e9f1e4;color:#14301f}",
    ".rcard .zq{background:rgba(127,140,120,.12);border-radius:14px;padding:14px 14px 12px;margin:14px 0 8px}.rcard .zq p{font-size:16px;line-height:1.55}.rcard .zq small{margin-top:6px;font-size:12px}",
    ".rcard .zq.rain{background:rgba(90,120,170,.14)}.rtip{font-size:13.5px;line-height:1.5;margin:0 2px 10px;opacity:.9;word-break:keep-all}",
    ".rmot{text-align:left;background:rgba(255,212,92,.14);border:1px solid rgba(255,212,92,.4);border-radius:14px;padding:10px 12px;margin-bottom:12px;font-size:14px;line-height:1.6;word-break:keep-all}.rmot b{color:inherit}",
    // v92 중계, 고슴도치, 3D 호텔, 랜드마크, 저금통
    ".tw-log{font-size:13px!important;line-height:1.42;gap:3px!important;background:rgba(255,255,255,.92);border-radius:12px;padding:6px 8px;box-shadow:0 1px 4px rgba(0,0,0,.1);color:#4b5563!important}",
    ".tw-log div{gap:6px!important;align-items:flex-start;word-break:keep-all}.tw-log div>span{flex:none;width:18px;text-align:center}",
    ".tw-log div:first-child{font-size:14px;font-weight:800;color:#0f172a!important;background:#fff3c4;border-radius:8px;padding:3px 6px;margin:0 -4px}",
    ".tw-log div:nth-child(n+4){opacity:.55}",
    ".h3d{--s:3px;--g:3px;--l:1px;--fr:#a82634;position:relative;display:inline-block;width:8px;height:11px;margin:2px 5px 0 1px;vertical-align:-1px;font-style:normal;border-radius:1px 1px 0 0;background:repeating-linear-gradient(0deg,var(--fr) 0 var(--l),transparent var(--l) var(--g)),repeating-linear-gradient(90deg,var(--fr) 0 var(--l),#ffe08a var(--l) var(--g)),var(--fr)}",
    ".h3d::after{content:'';position:absolute;left:100%;top:0;width:var(--s);height:100%;background:linear-gradient(90deg,#6e1520,#8a1d2a);transform-origin:0 0;transform:skewY(-40deg)}",
    ".h3d::before{content:'';position:absolute;left:0;bottom:100%;width:100%;height:calc(var(--s) * .84);background:#ff8f9a;transform-origin:0 100%;transform:skewX(-50deg)}",
    ".tw-t .lvc.h3d{padding:0;background-color:var(--fr);border-radius:1px 1px 0 0;letter-spacing:0}.tw-t.owned .lvc.h3d{background-color:var(--fr)}",
    ".hogbtn{width:100%;margin-top:10px;height:auto!important;padding:10px 12px!important;border-radius:14px;background:linear-gradient(180deg,#a07a55,#6f5034)!important;color:#fff!important;font-weight:800;font-size:15px;line-height:1.3}",
    ".hogbtn small{display:block;font-size:12px;font-weight:500;opacity:.85;margin-top:2px}",
    ".hogbox{margin-top:10px;background:rgba(255,255,255,.09);border:1px solid rgba(255,213,92,.35);border-radius:14px;padding:10px 12px;font-size:15px;line-height:1.7}",
    ".hogbox b{color:#ffd45c}.hogh{font-weight:800;margin-bottom:2px}.hogh small,.hogbox small{opacity:.7;font-size:12px;font-weight:500}.hogt{font-size:12px;opacity:.7;margin-top:4px;line-height:1.4}",
    "#twlmk{position:fixed;inset:0;z-index:82;display:grid;place-items:center;pointer-events:none;background:radial-gradient(circle at 50% 40%,rgba(255,214,92,.3),rgba(8,12,30,.92) 62%);animation:lmkfade 2.9s ease forwards}",
    ".lmk-in{text-align:center;color:#fff;padding:0 24px}.lmk-row{display:flex;align-items:flex-end;justify-content:center;gap:28px;margin-bottom:22px;height:150px}",
    ".lmk-in .h3d{--s:24px;--g:13px;--l:4px;width:64px;height:140px;margin:0;animation:lmkup .9s cubic-bezier(.2,1.35,.4,1) both;transform-origin:50% 100%}",
    ".lmk-in .h3d.s{--s:16px;--g:11px;--l:3px;width:42px;height:84px;animation-delay:.25s}",
    ".lmk-in b{display:block;font-size:clamp(26px,8vw,34px);font-weight:900;letter-spacing:-1px;text-shadow:0 3px 14px rgba(0,0,0,.5)}.lmk-in small{display:block;font-size:15px;opacity:.85;margin-top:6px}",
    "@keyframes lmkup{from{transform:scaleY(0)}to{transform:scaleY(1)}}@keyframes lmkfade{0%{opacity:0}10%,82%{opacity:1}100%{opacity:0}}",
    ".tw-t:has(.potb) .tn{display:none}",
    ".potb{position:static;margin-top:2px;font-style:normal;font-size:10px;font-weight:800;background:#ffd45c;color:#4a3300;border-radius:6px;padding:0 4px;white-space:nowrap;box-shadow:0 1px 3px rgba(0,0,0,.25);animation:pulse 1.6s ease-in-out infinite}",
    "@media (prefers-reduced-motion: reduce){.lmk-in .h3d,.potb{animation:none}}",
    "@media (prefers-reduced-motion: reduce){.nt,.nt.bye{animation:none}.sy{animation:syfade 2s linear forwards}@keyframes syfade{0%,75%{opacity:1}100%{opacity:0}}}"
  ].join("\n");
  document.head.appendChild(css);

  // 👹 텅장을 서성이는 악마: 앱 어느 화면에서나 가끔 돌아다녀요. 하루 최대 3번(위험 요일 4번), 누르면 1,000원 저축으로 무찌를지 골라요
  var WD = { el: null, t: 0, mv: 0 }, WD_FACES = ["👹", "😈", "👺", "👿", "🤡", "🧛", "🦹", "🐍", "🦂", "🦇"];
  function wdState() { try { return JSON.parse(LS.get("pp-wander") || "{}") || {}; } catch (e) { return {}; } }
  function wdSave(o) { try { LS.set("pp-wander", JSON.stringify(o)); } catch (e) {} }
  function wdBusy() { var c = document.body.classList; return !!document.getElementById("wdcurse") || !!wdState().curse || c.contains("town-open") || c.contains("guide-on") || c.contains("sheet-open") || document.hidden || !document.getElementById("app"); }
  window.ppWdSchedule = function (ms) { wdSchedule(ms); };
  function wdSchedule(ms) { if (window.PP_RISKY && ms > 150000) ms = Math.round(ms * 0.75); var nlv = window.ppNagLv ? window.ppNagLv() : 3; if (ms > 15000 && nlv < 3) ms = Math.round(ms * (nlv === 1 ? 3 : 1.6)); /* 🌶️ 순한 맛이면 악마도 덜 와요 */ clearTimeout(WD.t); WD.next = Date.now() + ms; WD.t = setTimeout(wdSpawn, ms); if (ms > 15000) { var S9 = wdState(); S9.next = WD.next; wdSave(S9); } }
  // 하루 출현 한도: 기본 3번, 위험 요일엔 4번
  function wdDayOk() { var S = wdState(), d = (typeof TODAY !== "undefined" ? TODAY : new Date().toDateString()); return S.day !== d || (S.dayN || 0) < (window.PP_RISKY ? 60 : 45); }
  function wdDayHit() { var S = wdState(), d = (typeof TODAY !== "undefined" ? TODAY : new Date().toDateString()); if (S.day !== d) { S.day = d; S.dayN = 0; } S.dayN = (S.dayN || 0) + 1; wdSave(S); }
  // 최근 티끌 타운 판의 악마를 데려와요. 판이 없으면 티끌 타운 악마 이름 중에서.
  function wdWho() {
    var g = null; try { g = load(); } catch (e) { g = null; }
    var list = g && g.pl && !g.setup ? g.pl.slice(1).filter(function (p) { return p && p.n; }) : [];
    if (list.length && Math.random() < 0.85) {
      var p = list[Math.floor(Math.random() * list.length)], d = devilDef(p) || {};
      var ctx = g.over ? (p.out ? "out" : "won") : p.out ? "out" : "live";
      return { n: p.n, e: p.mm ? "🐐" : p.e || WD_FACES[0], id: p.id, tag: d.tag || "", talk: d.talk || [], ctx: ctx, mm: !!p.mm };
    }
    var pool = DEVILS.filter(function (d) { return !d.rare && !d.legacy; }), d2 = pool[Math.floor(Math.random() * pool.length)];
    return { n: devilName(d2.id, []), e: WD_FACES[Math.floor(Math.random() * WD_FACES.length)], id: d2.id, tag: d2.tag || "", talk: d2.talk || [], ctx: "stray", mm: false };
  }
  var WD_INTRO = {
    live: ["판 몰래 빠져나왔지~ 여기 통장 열려 있네? 😈", "티끌 타운은 잠깐 쉬고, 네 통장 구경 왔어!", "게임 중인데 배고파서 나왔어. 떡볶이 사 줘~"],
    out: ["지난 판엔 파산했지만… 네 통장으로 재기한다! 💸", "파산했다고 끝난 줄 알았지? 다시 왔다!", "복수하러 왔어. 이번엔 진짜 통장이다!"],
    won: ["지난 판 이긴 기념으로 한턱 쏴~ 네 돈으로! 🏆", "챔피언 행차요~ 통장 좀 털어 볼까?", "이긴 사람은 쓸 권리가 있지! 크크"],
    stray: ["티끌 타운에서 소문 듣고 왔어~ 통장이 두둑하다며?", "여기가 그 짠돌이 통장이야? 헤헤", "구경만 할게~ 진짜야~ (아님)"]
  };
  var WD_DODGE = ["에이씨!", "아 왜!!", "어딜 만져!", "놓쳤지롱~ 😝", "못 잡지?!", "아 깜짝이야!!", "건드리지 마!!", "쳇, 아슬아슬했다!"];
  function wdSpawn() {
    if (window.ppOff && window.ppOff()) { wdSchedule(3600000); return; }   /* 😴 꼬집이 휴무일엔 악마도 쉬어요 */
    if (WD.el && WD.el.isConnected) return;
    WD.el = null;
    try { wdSpawn0(); } catch (e) { WD.el = null; try { console.error("wander", e); } catch (e2) {} wdSchedule(20000); }
  }
  function wdSpawn0() {
    if (!wdSaveOn()) { wdOffClear(); wdSchedule(60000); return; }   // 🐷 v521: 저축 기능이 꺼져 있으면 악마가 아예 안 나와요
    if (wdBusy()) { wdSchedule(6000); return; }
    if (!wdDayOk()) { wdSchedule(20 * 60000); return; }
    var S = wdState(), ang = Math.min(5, S.anger || 0), el = document.createElement("button");
    el.className = "wander"; el.setAttribute("aria-label", "텅장을 서성이는 악마"); el.dataset.town = "wdtap";
    el.style.setProperty("--wz", (46 + ang * 9) + "px");
    var who = wdWho(); WD.who = who; WD.sid = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    WD.dodge = who.mm ? 2 : Math.random() < 0.2 ? 2 : Math.random() < 0.5 ? 1 : 0;   // 🐐는 항상 두 번, 나머지는 20% 두 번, 40% 한 번
    el.setAttribute("aria-label", "텅장을 서성이는 악마 " + who.n);
    el.innerHTML = "<span>" + who.e + '</span><b class="wd-name">' + esc(who.n) + "</b>" + (ang ? '<i class="wd-ang">' + "🔥".repeat(Math.min(3, ang)) + "</i>" : "");
    var amb = Math.random() < 0.55;   // 💥 절반은 숨어 있다가 빰! 하고 튀어나와요
    var x0 = Math.random() < 0.5 ? -60 : innerWidth + 10; el.style.left = x0 + "px"; el.style.top = (90 + Math.random() * (innerHeight - 260)) + "px";
    wdLayer().appendChild(el); WD.el = el; WD.seen = Date.now(); wdDayHit();
    if (amb) wdBam(el, true, function () { wdWalk(); }); else wdWalk();
    wdArm(el, who); WD.tk = setTimeout(wdTalk, 4200 + Math.random() * 2500);
    var cn = Math.min(3, S.count || 1) - 1 - WDC.length;   // 🧬 지난번에 안 무찌른 만큼 복제본을 데리고 와요
    for (var ci = 0; ci < cn; ci++) (function (ci) { setTimeout(function () { if (WD.el === el) wdcNew(ci % 2 ? -60 : innerWidth + 10, 90 + Math.random() * (innerHeight - 260), who); }, 500 + ci * 450); })(ci);
    if (cn > 0) setTimeout(function () { if (WD.el === el && !WD.who.mm) wdBubble("지난번에 안 무찔렀지? 우리 " + wdTotal() + "마리로 불어났어~ 🧬", "happy", 3200); }, 900 + cn * 450);
    setTimeout(function () { if (WD.el === el && !wdBusy()) { if (who.mm) { wdBubble("🐐 " + who.n + "다. 자네 통장, 내가 좀 살펴보지. 오늘의 가르침부터 듣게.", "sage", 3800); return; } var pl0 = WD_INTRO[who.ctx] || WD_INTRO.stray; wdBubble("나 " + who.n + "! " + pl0[Math.floor(Math.random() * pl0.length)], "", 3400); } }, 1400);
    WD.life = setTimeout(function () { if (WD.el === el && !el.classList.contains("hold")) wdLeave(); }, 60000);
  }
  // 🎭 움직임 10가지: 걷기/통통/질주/살금/둥둥/지그재그/빼꼼/빙글/문워크/두리번 (성격마다 버릇이 달라요)
  var WD_MOVES = { walk: 3, hop: 2, dash: 1, sneak: 1, float: 1, zig: 1, peek: 1, spin: 1, moon: 1, look: 1, hide: 2 };
  var WD_HABIT = { carpoor: { dash: 4 }, luxe: { moon: 3, spin: 2 }, doen: { sneak: 3, look: 2 }, kjir: { zig: 3, hop: 2 }, ktang: { dash: 3, spin: 2 }, kloan: { peek: 3, sneak: 2 }, kcred: { walk: 3, look: 2 }, byeorak: { dash: 4 }, sellsuc: { hop: 3, spin: 1 }, spoon: { moon: 3 }, jeonse: { peek: 3, sneak: 3 }, banji: { sneak: 4 }, freeride: { float: 3 }, benz: { dash: 2, look: 2 }, danso: { zig: 3 }, airport: { dash: 3, float: 2 }, fomo: { dash: 4 }, yolo: { dash: 3, spin: 2 }, cheap: { sneak: 4 }, flex: { moon: 3, spin: 2 }, sub: { float: 3 }, bae: { hop: 3, dash: 2 }, jir: { zig: 3, hop: 2 }, hal: { peek: 3, sneak: 2 }, mm: { float: 3, look: 3, walk: 2 } };
  function wdPickMove() {
    var w = Object.assign({}, WD_MOVES), h = WD_HABIT[(WD.who || {}).mm ? "mm" : (WD.who || {}).id] || {};
    Object.keys(h).forEach(function (k) { w[k] = (w[k] || 0) + h[k]; });
    if (WD.lastMv && w[WD.lastMv] > 1) w[WD.lastMv] = Math.max(1, w[WD.lastMv] - 2);   // 같은 동작 연속은 덜 나오게
    var tot = 0, k; for (k in w) tot += w[k]; var r = Math.random() * tot;
    for (k in w) { r -= w[k]; if (r <= 0) return k; } return "walk";
  }
  // 💬 대사는 늘 화면 안에: 악마가 움직여도 말풍선이 화면 밖으로 나가면 안쪽으로 당겨요
  // 화면 크기 그대로의 투명한 층: 악마가 가장자리에 걸쳐도 페이지가 옆으로 넓어지지 않아요 (아이폰 가로 스크롤 막대 방지)
  function wdLayer() {
    var L = document.getElementById("wdlayer");
    if (!L) { L = document.createElement("div"); L.id = "wdlayer"; L.setAttribute("aria-live", "off"); document.body.appendChild(L); }
    return L;
  }
  /* 📜 악마 층은 화면에 고정이라 스크롤해도 말풍선 위치가 안 바뀌어요. 스크롤 중엔 매 프레임 재기(레이아웃 강제 계산)를 쉬어요 */
  var WD_SCROLL_AT = 0;
  window.addEventListener("scroll", function () { WD_SCROLL_AT = performance.now(); }, { passive: true });
  function wdScrolling() { return performance.now() - WD_SCROLL_AT < 200 || document.body.classList.contains("sheet-open"); } /* 시트가 떠 있는 동안에도 쉬어요 */
  function wdKeepIn() {
    var W = document.documentElement.clientWidth || innerWidth;
    var bs = document.querySelectorAll(".wander .wd-say, .wander .wd-bam, .wander .wd-name"), out = [];
    bs.forEach(function (b) {
      var m = parseFloat(b.style.marginLeft) || 0, r = b.getBoundingClientRect(), l0 = r.left - m, r0 = r.right - m, dx = 0;
      if (r.width > W - 16) dx = 8 - l0; else if (l0 < 8) dx = 8 - l0; else if (r0 > W - 8) dx = W - 8 - r0;
      var k = -(parseFloat(b.style.marginBottom) || 0), t0 = r.top - k, nk = Math.max(0, 6 - t0);
      out.push([b, dx ? dx + "px" : "", nk ? -nk + "px" : ""]);
    });
    out.forEach(function (o) { var s = o[0].style; if (s.marginLeft !== o[1]) s.marginLeft = o[1]; if (s.marginBottom !== o[2]) s.marginBottom = o[2]; });
  }
  function wdGo(el, x, y, dur, ease, moon) {
    var W = innerWidth, H = innerHeight, cx = parseFloat(el.style.left) || 0, wz = el.offsetWidth || 46;
    x = el.dataset.mv === "peek" || el.classList.contains("peeking") ? Math.max(-34, Math.min(W - 26, x)) : Math.max(2, Math.min(W - wz - 2, x));   // 빼꼼할 때만 가장자리에 걸쳐요 y = Math.max(70, Math.min(H - 170, y));
    el.style.transition = "left " + dur + "ms " + ease + ", top " + dur + "ms " + ease + ", transform .3s";
    var right = x > cx; el.classList.toggle("flip", moon ? !right : right);   // 가는 쪽을 봐요 (문워크는 반대)
    el.style.left = x + "px"; el.style.top = y + "px";
  }
  // 💥 숨기 → 빰!: 자리에서 사라졌다가(👀만 빼꼼) 화면 다른 곳에서 빰! 하고 튀어나와요
  var WD_BAM = ["빰!", "짠!", "까꿍!", "놀랐지?!", "여기다!", "나야 나!"];
  function wdBam(el, fresh, done) {
    if (!el || !el.isConnected) return;
    el.classList.add("lurk"); el.classList.remove("bam");
    var go = function () {
      if (!el.isConnected || el.classList.contains("die")) return;
      if (wdScrolling()) { setTimeout(go, 300); return; } /* 스크롤이 멈춘 뒤에 빰! */
      var W = innerWidth, H = innerHeight;   // ⚡ 화면 크기는 숨은 다음에 읽어요 (탭을 바꾸는 순간 읽으면 레이아웃을 한 번 더 계산해요)
      el.style.transition = "none";
      el.style.left = (16 + Math.random() * Math.max(40, W - 96)) + "px"; el.style.top = (96 + Math.random() * Math.max(60, H - 300)) + "px";
      void el.offsetWidth;
      setTimeout(function () {
        if (!el.isConnected || el.classList.contains("die")) return;
        el.classList.remove("lurk"); el.classList.add("bam");
        var o = el.querySelector(".wd-bam"); if (o) o.remove();
        var b = document.createElement("b"); b.className = "wd-bam"; b.textContent = WD_BAM[Math.floor(Math.random() * WD_BAM.length)]; el.appendChild(b);
        try { buzz([18, 30, 40]); } catch (e) {}
        if (SND) { tone(180, 0.12, "square", 0.07, 0, 60); tone(1200, 0.06, "triangle", 0.05, 0.05); }
        setTimeout(function () { el.classList.remove("bam"); b.remove(); }, 900);
        if (done) setTimeout(done, 650);
      }, fresh ? 900 + Math.random() * 900 : 1300 + Math.random() * 1600);
    };
    if (fresh) go(); else setTimeout(go, 380);
  }
  function wdWalk() {
    var el = WD.el; if (!el) return;
    if (document.body.classList.contains("town-open")) { el.style.display = "none"; } else el.style.display = "";
    if (el.classList.contains("hold")) { WD.mv = setTimeout(wdWalk, 500); return; }
    var ang = Math.min(5, wdState().anger || 0), sp = Math.max(0.45, 1 - ang * 0.11);   // 화날수록 빨라요
    var W = innerWidth, H = innerHeight, cx = parseFloat(el.style.left) || 0, cy = parseFloat(el.style.top) || 200;
    var rx = function () { return 16 + Math.random() * (W - 80); }, ry = function () { return 80 + Math.random() * (H - 250); };
    var mv = wdPickMove(), dur = 1600, rest = 200 + Math.random() * 700;
    WD.lastMv = mv; el.dataset.mv = mv;
    if (mv === "hide") { wdBam(el, false, function () { if (WD.el === el) { clearTimeout(WD.mv); WD.mv = setTimeout(wdWalk, 300); } }); WD.mv = setTimeout(wdWalk, 6000); return; }
    if (mv === "walk") { dur = 1700 * sp; wdGo(el, rx(), ry(), dur, "ease-in-out"); }
    else if (mv === "hop") { dur = 1500 * sp; wdGo(el, rx(), ry(), dur, "linear"); }
    else if (mv === "dash") { dur = 480 * sp; wdGo(el, cx < W / 2 ? W - 70 : 14, cy + (Math.random() - 0.5) * 120, dur, "cubic-bezier(.6,0,.2,1)"); rest += 500; }
    else if (mv === "sneak") { dur = 3200 * sp; wdGo(el, rx(), H - 200 - Math.random() * 60, dur, "linear"); }
    else if (mv === "float") { dur = 2800 * sp; wdGo(el, rx(), ry(), dur, "ease-in-out"); }
    else if (mv === "spin") { dur = 1000 * sp; wdGo(el, rx(), ry(), dur, "ease-out"); }
    else if (mv === "moon") { dur = 2200 * sp; wdGo(el, cx < W / 2 ? cx + 120 + Math.random() * 100 : cx - 120 - Math.random() * 100, cy, dur, "linear", true); }
    else if (mv === "look") { dur = 1600; var n = 0; (function lk() { if (WD.el !== el || el.classList.contains("hold")) return; el.classList.toggle("flip"); if (++n < 4) setTimeout(lk, 380); })(); }
    else if (mv === "zig") {   // 세 번 꺾어 가요
      dur = 0; var hops = 3, dir = cx < W / 2 ? 1 : -1;
      for (var z = 0; z < hops; z++) (function (z) { setTimeout(function () { if (WD.el !== el || el.classList.contains("hold")) return; var x0 = parseFloat(el.style.left) || 0; wdGo(el, x0 + dir * (70 + Math.random() * 40), (z % 2 ? cy - 60 : cy + 60), 420 * sp, "ease-out"); }, z * 450 * sp); })(z);
      dur = hops * 450 * sp;
    }
    else if (mv === "peek") {   // 가장자리에 숨었다가 빼꼼
      var left = cx < W / 2; dur = 900 * sp; wdGo(el, left ? -34 : W - 26, cy, dur, "ease-in");
      setTimeout(function () { if (WD.el !== el || el.classList.contains("hold")) return; el.classList.add("peeking"); wdGo(el, left ? -12 : W - 52, cy, 300, "ease-out"); el.classList.toggle("flip", left); }, dur + 700);
      setTimeout(function () { if (WD.el !== el) return; el.classList.remove("peeking"); }, dur + 1900);
      dur += 1700;
    }
    WD.mv = setTimeout(wdWalk, dur + rest);
  }
  function wdLeave() { var el = WD.el; if (!el) return;
    if (!wdSaveOn()) { wdSplit(el, WD.who); clearTimeout(WD.life); WD.life = setTimeout(function () { if (WD.el === el && !el.classList.contains("hold")) wdLeave(); }, 60000); return; }   // 꺼져 있으면 떠나지 않고 계속 춤추며 불어나요
    clearTimeout(WD.tk); var S0 = wdState(), mul = 2 + (Math.random() < 0.5 ? 1 : 0), n0 = wdTotal(); S0.count = Math.min(3, n0 + 1); wdSave(S0); wdCurse(n0); wdcLeaveAll(); wdBubble(["친구 " + (S0.count - 1) + "명 데리고 다시 올게~ 👋", "다음엔 " + S0.count + "마리로 불어나서 온다! 😈", "안 무찔렀지? 복제돼서 돌아올게~ 🧬"][Math.floor(Math.random() * 3)], "happy", 2400); clearTimeout(WD.mv); clearTimeout(WD.life); el.classList.add("hold"); WD.el = null; setTimeout(function () { el.style.transition = "left 1.2s ease-in, opacity 1.2s"; el.style.left = (innerWidth + 80) + "px"; el.style.opacity = "0"; setTimeout(function () { el.remove(); }, 1300); }, 1800); wdSchedule(60000 + Math.random() * 60000); }
  function wdBubble(text, cls, ms) { var el = WD.el; if (!el) return; var o = el.querySelector(".wd-say"); if (o) o.remove(); var b = document.createElement("i"); b.className = "wd-say " + (cls || ""); b.textContent = text; el.appendChild(b); var r = b.getBoundingClientRect(), dx = r.left < 8 ? 8 - r.left : (r.right > innerWidth - 8 ? innerWidth - 8 - r.right : 0); if (dx) b.style.marginLeft = dx + "px"; wdKeepIn(); if (!WD.raf) WD.raf = requestAnimationFrame(function lp() { if (!wdScrolling()) wdKeepIn(); WD.raf = document.querySelector(".wander .wd-say, .wander .wd-bam") ? requestAnimationFrame(lp) : 0; }); setTimeout(function () { b.remove(); }, ms || 1800); }
  var WD_TALK = ["이 돈으로 떡볶이 시켜 먹어야지~ 🍢", "친구 데리고 와야겠다! 같이 털자 👯", "오~ 통장에 돈 있네? 치킨 각 🍗", "배달비 따위 상관없지! 주문 완료~", "이번 달 카드값? 몰라몰라~ 💳", "마라탕에 꿔바로우 추가요! 🌶️", "택시 타자 택시! 걷긴 무슨~ 🚕", "새벽 쇼핑은 못 참지 🛒", "구독 하나 더 해야겠다~ 📺", "편의점 털러 간다~ 🏪", "커피 두 잔 시켜야지, 한 잔은 심심하니까 ☕", "통장이 날 부른다… 쓰라고! 💸", "할부면 공짜나 마찬가지지? 히히", "다들 모여~ 오늘 이 통장으로 회식이다! 🍻"];
  var WD_TALK_MAD = ["친구들아 다 모여! 여기 통장 열려 있다!! 😈😈", "떡볶이로는 부족해, 오마카세 가자! 🍣", "어차피 안 막을 거잖아? 전부 다 쓴다~ 🔥", "월급날까지 버틸 수 있을까? 크크크"];
  function wdTalk() {
    clearTimeout(WD.tk); var el = WD.el; if (!el) return;
    var ang = Math.min(5, wdState().anger || 0);
    if (!el.classList.contains("hold") && !el.classList.contains("die") && !wdBusy()) {
      if (WD.who && WD.who.mm) {
        var Q = Math.random() < 0.6 ? RICH_Q : LOSE_Q, qq = pickQ(Q);
        wdBubble("“" + qq[0] + "” — " + qq[1], "sage", 5600);
        WD.tk = setTimeout(wdTalk, 8500 + Math.random() * 3000); return;
      }
      var pool = ang >= 2 && Math.random() < 0.5 ? WD_TALK_MAD : WD.who && WD.who.talk && WD.who.talk.length && Math.random() < 0.5 ? WD.who.talk : WD_TALK;
      wdBubble(pool[Math.floor(Math.random() * pool.length)], ang >= 2 ? "happy" : "", 3200);
    }
    WD.tk = setTimeout(wdTalk, Math.max(4500, 9000 - ang * 900) + Math.random() * 3000);
  }
  function wdDodge() {
    var el = WD.el; if (!el) return; WD.dodge--;
    clearTimeout(WD.mv);
    var w = innerWidth, x = parseFloat(el.style.left) || 0, nx = x < w / 2 ? w * (0.55 + Math.random() * 0.3) : w * (0.05 + Math.random() * 0.3);
    el.style.transition = "left .28s cubic-bezier(.2,1.5,.4,1), top .28s cubic-bezier(.2,1.5,.4,1)";
    el.style.left = Math.max(8, Math.min(w - 70, nx)) + "px"; el.style.top = (80 + Math.random() * (innerHeight - 240)) + "px";
    el.classList.remove("dodge"); void el.offsetWidth; el.classList.add("dodge");
    wdBubble(WD_DODGE[Math.floor(Math.random() * WD_DODGE.length)] + (WD.dodge ? "" : " …알았어 알았어"), "scream", 1500);
    buzz([15, 30, 15]); if (SND) { tone(660, 0.08, "square", 0.05); tone(990, 0.1, "square", 0.05, 0.08); }
    WD.mv = setTimeout(wdWalk, 1300);
  }
  function wdAsk() {
    var el = WD.el, sh = document.getElementById("sheet"); if (!el || !sh) return;
    if (!wdSaveOn()) { el.classList.add("hold"); sh.onclick = null; sh.innerHTML = wdOffCard(el.querySelector("span").textContent, (WD.who || {}).n || "악마", false); document.body.classList.add("sheet-open"); return; }
    el.classList.add("hold"); var S = wdState(), face = el.querySelector("span").textContent;
    sh.onclick = null;
    sh.innerHTML = '<div class="grab"></div><div class="wd-card"><div class="wd-face">' + face + "</div>" +
      '<p class="wd-msg">텅장을 서성이는 악마를 만났습니다.<br><b>' + esc((WD.who || {}).n || "악마") + "</b>" + ((WD.who || {}).tag ? " <small>(" + esc(WD.who.tag) + ")</small>" : "") + '<br>무찌르려면 <b>저축</b>해야 합니다. (기본 ' + DEVIL_AMT.toLocaleString("ko-KR") + '원)<br>얼마로 무찌를까요?</p>' +
      (typeof amtFieldHTML === "function" ? amtFieldHTML("wdamt", DEVIL_AMT, "실제로 넣을 금액", [500, DEVIL_AMT, 2000, 5000]) : "") +
      '<p class="wd-sub">🧬 외면하거나 그냥 두면 <b>2~3마리로 복제</b>돼요' + (WDC.length ? ", 지금 복제본 " + WDC.length + "마리" : "") + "</p>" +
      ((S.anger || 0) ? '<p class="wd-sub">🔥 외면할수록 악마가 더 날뛰어요 (지금 ' + S.anger + "단계)</p>" : "") +
      ((S.kills || 0) ? '<p class="wd-sub">지금까지 무찌른 악마 ' + S.kills + "마리, " + ((typeof ledgerTotal === "function" ? ledgerTotal("devil") : S.kills * 2000)).toLocaleString("ko-KR") + "원 저축</p>" : "") +
      '<div class="tw-btns"><button class="primary" data-town="wdfight">⚔️ 무찌르기</button><button class="ghost" data-town="wdignore">외면하기</button></div>' +
      '<p class="wd-sub">무찌르기를 누르면 적은 금액을 실제로 저축 통장(또는 저금통)에 넣어 주세요. 워터탱크에 기록돼요</p></div>';
    document.body.classList.add("sheet-open");
  }
  function wdFight() {
    var off = !wdSaveOn(), wamt = off ? 0 : typeof amtRead === "function" ? amtRead("wdamt", DEVIL_AMT) : DEVIL_AMT;
    if (!off && wamt < 500) { toast("⚔️ 500원 이상 적어야 무찌를 수 있어요"); return; }
    document.body.classList.remove("sheet-open");
    try { cdexAdd("wander", (WD.who || {}).mm ? "mm" : (WD.who || {}).id); spAdd(10); } catch (e) {}
    var el = WD.el, S = wdState(); S.kills = (S.kills || 0) + 1; S.anger = Math.max(0, (S.anger || 0) - 1); S.count = Math.max(1, (S.count || 1) - 1); wdSave(S);
    if (!off) try { if (typeof ledgerAdd === "function" && !BOOT.demo) ledgerAdd({ src: "devil", amt: wamt, desc: "텅장 악마 퇴치 저축", key: "devil-" + (WD.sid || Date.now()) }); } catch (e) {}
    if (typeof toast === "function") toast(off ? "👊 악마를 잡았습니다! 저축 기능이 꺼져 있어 기록은 없어요" + (WDC.length ? ", 남은 복제 " + WDC.length + "마리" : "") : "⚔️ 악마를 잡았습니다! 작은 저축 하나 추가 완료! " + wamt.toLocaleString("ko-KR") + "원 저축" + (BOOT.demo ? " (둘러보기라 기록은 안 돼요)" : ", 워터탱크에 기록했어요") + (WDC.length ? ", 복제 악마 " + WDC.length + "마리 남았어요" : ""));
    if (!el) return; clearTimeout(WD.mv); clearTimeout(WD.life); clearTimeout(WD.tk);
    wdBubble(["안 돼애애애!!", "으아악 내 텅장이…!", "저축이라니… 끄아악!"][Math.floor(Math.random() * 3)], "scream");
    el.classList.add("die"); buzz([30, 40, 60]);
    if (SND) { tone(880, 0.3, "sawtooth", 0.06, 0, 110); tone(1400, 0.1, "square", 0.05, 0.25); }
    setTimeout(function () { el.remove(); }, 1500); WD.el = null; wdSchedule(60000 + Math.random() * 60000);   // 무찌르면 1~2분 뒤 다시
    // 본체는 무찔렀어도 복제본을 그냥 두면 떠나면서 또 불어나요
    if (WDC.length) { clearTimeout(WD.cl); WD.cl = setTimeout(function clGo() { if (!WDC.length || WD.el) return; if (document.body.classList.contains("sheet-open")) { WD.cl = setTimeout(clGo, 5000); return; } var S2 = wdState(); S2.count = Math.min(3, WDC.length + 1); wdSave(S2); wdcBubble(WDC[0], "본체 복수는 다음에! " + S2.count + "마리로 돌아올게~ 🧬", "happy", 2400); wdCurse(WDC.length); wdcLeaveAll(); }, 40000); }
  }
  function wdIgnore() {
    document.body.classList.remove("sheet-open");
    var el = WD.el, S = wdState(); S.anger = Math.min(5, (S.anger || 0) + 1); wdSave(S);
    if (!el) return; el.classList.remove("hold"); el.classList.add("happy");
    el.style.setProperty("--wz", (46 + S.anger * 9) + "px");
    var a = el.querySelector(".wd-ang"); if (!a) { a = document.createElement("i"); a.className = "wd-ang"; el.appendChild(a); } a.textContent = "🔥".repeat(Math.min(3, S.anger));
    var made = wdSplit(el, WD.who);
    wdBubble(made ? ["🧬 복제 완료! 우리 " + wdTotal() + "마리야~", "꺄하하! 친구 생겼다 👯", "외면해 줘서 고마워~ 늘어나 버렸지롱 😈"][Math.floor(Math.random() * 3)] : ["꺄하하! 고마워~ 🎶", "역시 날 못 이기지? 히히", "오늘도 텅장 파티다~!"][Math.floor(Math.random() * 3)], "happy", 2600);
    if (SND) [523, 659, 784, 1047].forEach(function (f, k) { tone(f, 0.08, "triangle", 0.06, k * 0.06); });
    setTimeout(function () { if (el) el.classList.remove("happy"); }, 1600);
    clearTimeout(WD.mv); wdWalk();
  }

  // 🧬 복제 악마: 외면하거나 그냥 두면 2~3마리로 불어나요 (화면에 최대 WD_MAX마리), 한 마리씩 무찔러야 해요
  var WDC = [], WD_MAX = 6, WDC_CUR = null, DEVIL_AMT = 1000, WD_OFF_MAX = 10;   // 💰 악마 저축 기본 금액은 여기 한 곳에서만
  function wdSaveOn() { return typeof saveOn !== "function" || saveOn(); }
  function wdMaxN() { return wdSaveOn() ? WD_MAX : WD_OFF_MAX; }
  // 저축 기능이 꺼져 있을 때: 10마리까지 불어나면 다 같이 사라져요 (저주/저축 없음)
  // 🐷 v521: 저축 기능을 끄면 화면에 있던 악마와 복제 악마도 조용히 치워요
  function wdOffClear() {
    var el = WD.el; if (el) { clearTimeout(WD.mv); clearTimeout(WD.life); clearTimeout(WD.tk); WD.el = null; try { el.remove(); } catch (e) {} }
    try { wdcLeaveAll(); } catch (e) {}
    try { document.querySelectorAll(".wander").forEach(function (x) { x.remove(); }); } catch (e) {}
    var S = wdState(); if (S.curse || S.count > 1 || S.anger) { S.count = 1; S.anger = 0; delete S.curse; wdSave(S); document.body.classList.remove("cursed"); }
  }
  setInterval(function () { if (!wdSaveOn() && (WD.el || document.querySelector(".wander"))) wdOffClear(); }, 2000);
  function wdVanishAll() {
    if (wdSaveOn() || wdTotal() < WD_OFF_MAX) return;
    var el = WD.el, S = wdState(); S.count = 1; S.anger = 0; delete S.curse; wdSave(S);
    if (el) { clearTimeout(WD.mv); clearTimeout(WD.life); clearTimeout(WD.tk); wdBubble(WD_OFF_MAX + "마리 달성! 오늘은 다 같이 사라질게~ 👋", "happy", 2000); el.classList.add("hold"); WD.el = null;
      setTimeout(function () { el.style.transition = "left 1.2s ease-in, opacity 1.2s"; el.style.left = (innerWidth + 80) + "px"; el.style.opacity = "0"; setTimeout(function () { el.remove(); }, 1300); }, 1800); }
    wdcLeaveAll();
    if (typeof toast === "function") toast("👋 악마 " + WD_OFF_MAX + "마리가 모두 사라졌어요. 저축 기능이 꺼져 있어 저주는 없어요");
    wdSchedule(60000 + Math.random() * 60000);
  }
  function wdOffCard(face, name, clone) {
    return '<div class="grab"></div><div class="wd-card"><div class="wd-face">' + face + "</div>" +
      '<p class="wd-msg">' + (clone ? "🧬 복제된 " : "") + "<b>" + esc(name) + "</b>을(를) 만났어요.<br>저축 기능이 꺼져 있어서 <b>그냥 터뜨릴 수 있어요</b>.</p>" +
      '<p class="wd-sub">👹 지금 ' + wdTotal() + "마리, 그냥 두면 계속 복제되다가 " + WD_OFF_MAX + "마리가 되면 모두 사라져요</p>" +
      '<div class="tw-btns"><button class="primary" data-town="' + (clone ? "wdcfight" : "wdfight") + '">👊 터뜨리기</button><button class="ghost" data-town="' + (clone ? "wdcignore" : "wdignore") + '">외면하기</button></div>' +
      '<p class="wd-sub">저축 기록은 남지 않아요</p></div>';
  }
  function wdTotal() { return (WD.el ? 1 : 0) + WDC.length; }
  function wdcBubble(c, text, cls, ms) {
    var el = c && c.el; if (!el || !el.isConnected) return; var o = el.querySelector(".wd-say"); if (o) o.remove();
    var b = document.createElement("i"); b.className = "wd-say " + (cls || ""); b.textContent = text; el.appendChild(b);
    var r = b.getBoundingClientRect(), dx = r.left < 8 ? 8 - r.left : (r.right > innerWidth - 8 ? innerWidth - 8 - r.right : 0); if (dx) b.style.marginLeft = dx + "px";
    wdKeepIn(); if (!WD.raf) WD.raf = requestAnimationFrame(function lp() { if (!wdScrolling()) wdKeepIn(); WD.raf = document.querySelector(".wander .wd-say, .wander .wd-bam") ? requestAnimationFrame(lp) : 0; }); setTimeout(function () { b.remove(); }, ms || 1800);
  }
  function wdcNew(x, y, who) {
    if (wdTotal() >= wdMaxN()) return null;
    var ang = Math.min(5, wdState().anger || 0), el = document.createElement("button");
    who = who || WD.who || wdWho();
    if (who.mm) {   // 🐐 마스터마인드는 세상에 단 한 명, 복제 대신 비서(평범한 악마)를 보내요
      var pool0 = DEVILS.filter(function (d) { return !d.rare && !d.legacy; }), d0 = pool0[Math.floor(Math.random() * pool0.length)];
      who = { n: "회장님 비서", e: "🕴️", id: d0.id, tag: d0.tag || "", talk: d0.talk || [], ctx: who.ctx, mm: false };
    }
    el.className = "wander clone"; el.dataset.town = "wdctap"; el.setAttribute("aria-label", "복제된 악마 " + who.n);
    el.style.setProperty("--wz", (40 + ang * 7) + "px");
    el.innerHTML = "<span>" + who.e + '</span><b class="wd-name">' + esc(who.n) + " 🧬</b>" + (ang ? '<i class="wd-ang">' + "🔥".repeat(Math.min(3, ang)) + "</i>" : "");
    el.style.left = x + "px"; el.style.top = y + "px";
    wdLayer().appendChild(el);
    // 🧬 복제 능력은 본체 + 먼저 태어난 복제본 2마리만, 그 뒤로 생긴 복제본은 복제 못 해요
    var c = { el: el, who: who, mv: 0, tk: 0, cloner: WDC.filter(function (x) { return x.cloner; }).length < 2 }; WDC.push(c);
    if (c.cloner) wdArm(el, who); else { el.dataset.nodup = "1"; el.querySelector(".wd-name").textContent = who.n; }
    setTimeout(function () { el.classList.remove("clone"); }, 700);
    c.mv = setTimeout(function () { wdcWalk(c); }, 650);
    c.tk = setTimeout(function () { wdcTalk(c); }, 3000 + Math.random() * 5000);
    return c;
  }
  function wdcDrop(c) { clearTimeout(c.mv); clearTimeout(c.tk); var k = WDC.indexOf(c); if (k >= 0) WDC.splice(k, 1); }
  function wdcWalk(c) {
    var el = c.el; if (!el.isConnected) return;
    el.style.display = document.body.classList.contains("town-open") ? "none" : "";
    if (el.classList.contains("hold")) { c.mv = setTimeout(function () { wdcWalk(c); }, 500); return; }
    var ang = Math.min(5, wdState().anger || 0), dur = Math.max(700, 2000 - ang * 260);
    el.dataset.mv = ["walk", "hop", "walk", "float", "zig"][Math.floor(Math.random() * 5)];
    wdGo(el, 16 + Math.random() * (innerWidth - 80), 80 + Math.random() * (innerHeight - 250), dur, "ease-in-out");
    c.mv = setTimeout(function () { wdcWalk(c); }, dur + 200 + Math.random() * 900);
  }
  function wdcTalk(c) {
    clearTimeout(c.tk); var el = c.el; if (!el.isConnected) return;
    if (!el.classList.contains("hold") && !wdBusy() && !document.querySelector(".wander .wd-say")) {   // 한 번에 한 마리만 말해요
      var pool = Math.random() < 0.5 ? WD_TALK_MAD.concat(["복제된 나도 통장 쓸 줄 알아~ 🧬", "우리 " + wdTotal() + "마리면 월급 하루 컷이지 ㅋㅋ", "본체보다 내가 더 잘 써!"]) : WD_TALK;
      wdcBubble(c, pool[Math.floor(Math.random() * pool.length)], "happy", 3000);
    }
    c.tk = setTimeout(function () { wdcTalk(c); }, 8000 + wdTotal() * 1500 + Math.random() * 4000);
  }
  // ⏱️ 4~10초 안에 무찌르거나 눌러 보지 않으면: 번쩍번쩍하다가 그 자리에서 복제돼요 (악마마다 따로, 계속 반복)
  function wdArm(el, who) {
    clearTimeout(el._dup);
    var wait = 15000 + Math.random() * 10000; el._dupAt = Date.now() + wait;
    el._dup = setTimeout(function () {
      if (!el.isConnected || el.classList.contains("die")) return;
      if (el.classList.contains("hold") || el.classList.contains("lurk") || wdBusy() || el.style.display === "none") { wdArm(el, who); return; }
      if (wdTotal() >= wdMaxN()) { wdArm(el, who); return; }
      el._dupAt = 0; el.classList.add("wdflash"); buzz([10, 40, 10]);
      if (SND) [880, 1320, 880, 1320].forEach(function (f, k) { tone(f, 0.05, "square", 0.04, k * 0.11); });
      setTimeout(function () {
        el.classList.remove("wdflash");
        if (!el.isConnected || el.classList.contains("die") || el.classList.contains("hold")) { if (el.isConnected) wdArm(el, who); return; }
        var made = wdSplit(el, who), msg = made ? "🧬 안 잡았지? 복제 완료! 이제 " + wdTotal() + "마리~" : "";
        if (made) { if (el === WD.el) wdBubble(msg, "happy", 2200); else { var c = WDC.filter(function (x) { return x.el === el; })[0]; if (c) wdcBubble(c, msg, "happy", 2200); } }
        wdArm(el, who);
      }, 950);
    }, wait);
  }
  // ⏱️ 복제까지 남은 시간을 악마 머리 위에 작게
  setInterval(function () {
    var els = document.querySelectorAll(".wander"); if (!els.length) return;
    if (!WD.raf) WD.raf = requestAnimationFrame(function lp() { if (!wdScrolling()) wdKeepIn(); WD.raf = document.querySelector(".wander .wd-say, .wander .wd-bam") ? requestAnimationFrame(lp) : 0; });
    var full = wdTotal() >= wdMaxN(), busy0 = wdBusy();
    els.forEach(function (el) {
      var cd = el.querySelector(".wd-cd");
      if (!cd) { cd = document.createElement("i"); cd.className = "wd-cd"; el.appendChild(cd); }
      var txt = "";
      if (el.classList.contains("die") || el.dataset.nodup) txt = "";
      else if (el.classList.contains("wdflash")) txt = "🧬!";
      else if (full) txt = "";
      else if (el.classList.contains("hold") || busy0 || !el._dupAt) txt = "⏸";
      else txt = Math.max(0, (el._dupAt - Date.now()) / 1000).toFixed(1) + "s";
      cd.textContent = txt; cd.style.display = txt ? "" : "none";
      cd.classList.toggle("hot", !!el._dupAt && el._dupAt - Date.now() < 2000 && !el.classList.contains("hold"));
    });
  }, 100);
  // 외면한 악마 옆에서 1~2마리가 튀어나와요 (본체 포함 2~3마리)
  function wdSplit(el, who) {
    var r = el.getBoundingClientRect(), add = wdTotal() >= 3 ? 1 : 1 + (Math.random() < 0.5 ? 1 : 0), made = 0;
    for (var k = 0; k < add; k++) if (wdcNew(r.left + (k ? 30 : -30), r.top + (k ? -20 : 20), who)) made++;
    var S = wdState(); S.count = Math.max(S.count || 1, wdTotal()); wdSave(S);
    if (!wdSaveOn() && wdTotal() >= WD_OFF_MAX) setTimeout(wdVanishAll, 1400);
    if (made) { buzz([20, 30, 20]); if (SND) [392, 523, 659].forEach(function (f, k) { tone(f, 0.07, "square", 0.05, k * 0.07); }); }
    return made;
  }
  function wdcAsk(btn) {
    var c = WDC.filter(function (x) { return x.el === btn; })[0], sh = document.getElementById("sheet"); if (!c || !sh) return;
    WDC_CUR = c; c.el.classList.add("hold"); var S = wdState();
    if (!wdSaveOn()) { sh.onclick = null; sh.innerHTML = wdOffCard(c.who.e, c.who.n, true); document.body.classList.add("sheet-open"); return; }
    sh.onclick = null;
    sh.innerHTML = '<div class="grab"></div><div class="wd-card"><div class="wd-face">' + c.who.e + "</div>" +
      '<p class="wd-msg">🧬 복제된 악마를 만났습니다.<br><b>' + esc(c.who.n) + "</b> (복제본)<br>무찌르려면 <b>저축</b>해야 합니다. 무찌르시겠습니까?</p>" +
      (typeof amtFieldHTML === "function" ? amtFieldHTML("wdamt", DEVIL_AMT, "실제로 넣을 금액", [500, DEVIL_AMT, 2000]) : "") +
      '<p class="wd-sub">👹 지금 화면에 악마 <b>' + wdTotal() + "마리</b>, 외면하면 또 2~3마리로 복제돼요</p>" +
      '<div class="tw-btns"><button class="primary" data-town="wdcfight">⚔️ 무찌르기</button><button class="ghost" data-town="wdcignore">외면하기</button></div>' +
      '<p class="wd-sub">무찌르기를 누르면 적은 금액을 실제로 저축 통장(또는 저금통)에 넣어 주세요. 워터탱크에 기록돼요</p></div>';
    document.body.classList.add("sheet-open");
  }
  function wdcFight() {
    var off = !wdSaveOn(), wamt = off ? 0 : typeof amtRead === "function" ? amtRead("wdamt", DEVIL_AMT) : DEVIL_AMT;
    if (!off && wamt < 500) { toast("⚔️ 500원 이상 적어야 무찌를 수 있어요"); return; }
    document.body.classList.remove("sheet-open");
    var c = WDC_CUR; WDC_CUR = null; if (!c) return;
    try { cdexAdd("wander", (c.who || {}).mm ? "mm" : (c.who || {}).id); spAdd(10); } catch (e) {}
    var S = wdState(); S.kills = (S.kills || 0) + 1; S.count = Math.max(1, (S.count || 1) - 1); wdSave(S);
    if (!off) try { if (typeof ledgerAdd === "function" && !BOOT.demo) ledgerAdd({ src: "devil", amt: wamt, desc: "텅장 악마(복제) 퇴치 저축", key: "devil-" + (c.sid || (c.sid = Date.now().toString(36) + Math.random().toString(36).slice(2, 6))) }); } catch (e) {}
    wdcDrop(c); var el = c.el, rest = wdTotal();
    toast(off ? "👊 복제 악마를 잡았습니다! 기록 없음" + (rest ? ", 남은 " + rest + "마리" : "") : "⚔️ 악마를 잡았습니다! 작은 저축 하나 추가 완료! " + wamt.toLocaleString("ko-KR") + "원 저축" + (BOOT.demo ? " (둘러보기라 기록은 안 돼요)" : "") + (rest ? ", 남은 악마 " + rest + "마리" : ", 악마를 모두 물리쳤어요! 🎉"));
    wdcBubble(c, ["안 돼애애!!", "복제본도 아프다고오!", "끄아악 내 통장…!"][Math.floor(Math.random() * 3)], "scream");
    el.classList.add("die"); buzz([30, 40, 60]); if (SND) tone(880, 0.3, "sawtooth", 0.06, 0, 110);
    setTimeout(function () { el.remove(); }, 1500);
  }
  function wdcIgnore() {
    document.body.classList.remove("sheet-open");
    var c = WDC_CUR; WDC_CUR = null; if (!c) return;
    var S = wdState(); S.anger = Math.min(5, (S.anger || 0) + 1); wdSave(S);
    c.el.classList.remove("hold"); c.el.classList.add("happy");
    var made = c.cloner ? wdSplit(c.el, c.who) : 0;
    wdcBubble(c, made ? "🧬 또 복제됐지롱~ 이제 " + wdTotal() + "마리!" : "꺄하하! 고마워~ 🎶", "happy", 2600);
    setTimeout(function () { c.el.classList.remove("happy"); }, 1600);
  }
  // 아무도 안 무찌르고 떠나면: 다음엔 2~3배로 불어나서 와요
  function wdcLeaveAll(mul) {
    WDC.slice().forEach(function (c, k) {
      var el = c.el; wdcDrop(c); el.classList.add("hold");
      setTimeout(function () { el.style.transition = "left 1.2s ease-in, opacity 1.2s"; el.style.left = (innerWidth + 80) + "px"; el.style.opacity = "0"; setTimeout(function () { el.remove(); }, 1300); }, 1800 + k * 150);
    });
  }
  try { if (typeof LEDGER_SRC !== "undefined") LEDGER_SRC.devil = "👹 악마 퇴치"; } catch (e) {}
  // ☠️ 악마의 저주: 악마를 놓치면(무찌르지 않고 떠나면) 무조건 20,000원 저축으로만 풀려나요. 앱을 껐다 켜도 저주는 남아요
  var CURSE_AMT = 20000;
  function wdCurse(n) {
    if (!wdSaveOn()) return;   // 저축 기능이 꺼져 있으면 저주도 없어요
    n = Math.max(1, n || 1); var S = wdState();
    if (S.curse) S.curse.n = (S.curse.n || 1) + n; else S.curse = { at: Date.now(), n: n };
    wdSave(S); clearTimeout(WD.cs); WD.cs = setTimeout(wdCurseShow, 3400);   // 떠나는 모습을 본 뒤에
  }
  function wdCurseShow() {
    var S = wdState(); if (!S.curse || document.getElementById("wdcurse")) return;
    if (!wdSaveOn()) { delete S.curse; wdSave(S); document.body.classList.remove("cursed"); if (typeof toast === "function") toast("🐷 저축 기능이 꺼져 있어 악마의 저주가 풀렸어요. 기록은 없어요"); return; }
    var bc = document.body.classList;
    if (bc.contains("town-open") || bc.contains("sheet-open") || document.hidden || !document.getElementById("app")) { clearTimeout(WD.cs); WD.cs = setTimeout(wdCurseShow, 2500); return; }
    var n = S.curse.n || 1, ov = document.createElement("div"); ov.id = "wdcurse"; ov.setAttribute("role", "dialog"); ov.setAttribute("aria-modal", "true");
    var faces = ""; for (var k = 0; k < 8; k++) faces += '<i style="--a:' + (k * 45) + 'deg;--d:' + (k * -0.7) + 's">' + ["👹", "😈", "👺", "👿"][k % 4] + "</i>";
    ov.innerHTML = '<div class="wcu-ring">' + faces + "</div>" +
      '<div class="wcu-scroll"><div class="wcu-rod t"></div><div class="wcu-paper"><div class="wcu-in">' +
      '<div class="wcu-h">☠️ 악마의 저주 ☠️</div>' +
      '<p>텅장 악마 <b>' + n + "마리</b>를 놓쳤어요.<br>떠나던 악마들이 당신의 통장에<br><b>저주</b>를 걸었습니다.</p>" +
      '<div class="wcu-seal">💸 대가 <b>' + CURSE_AMT.toLocaleString("ko-KR") + "원</b> 저축</div>" +
      "<p>저축 통장(또는 저금통)에 실제로<br>" + CURSE_AMT.toLocaleString("ko-KR") + "원을 넣어야 저주가 풀립니다.</p>" +
      '<button class="wcu-btn" type="button">저축했어, 이제 날 풀어줘</button>' +
      '<small class="wcu-s">누르면 워터탱크에 기록돼요</small>' +
      '</div></div><div class="wcu-rod b"></div></div>';
    document.body.appendChild(ov); bc.add("cursed"); wdParty(ov, n);
    try { buzz([60, 80, 120]); } catch (e) {}
    if (SND) { tone(110, 0.9, "sawtooth", 0.06, 0, 55); tone(147, 0.9, "sawtooth", 0.04, 0.15, 70); }
    ov.querySelector(".wcu-btn").onclick = function () {
      var S2 = wdState(), c = S2.curse || { at: Date.now() };
      try { if (typeof ledgerAdd === "function" && !BOOT.demo) ledgerAdd({ src: "devil", amt: CURSE_AMT, desc: "악마의 저주 해제 저축", key: "curse-" + c.at }); } catch (e) {}
      delete S2.curse; wdSave(S2);
      wdPartyEnd(ov); ov.classList.add("free"); bc.remove("cursed"); try { buzz([20, 40, 20]); } catch (e) {}
      if (SND) [523, 659, 784, 1047].forEach(function (f, k) { tone(f, 0.12, "triangle", 0.06, k * 0.08); });
      setTimeout(function () { ov.remove(); if (typeof toast === "function") toast("✨ 저주가 풀렸어요. " + CURSE_AMT.toLocaleString("ko-KR") + "원 저축" + (BOOT.demo ? " (둘러보기라 기록은 안 돼요)" : ", 워터탱크에 기록했어요")); try { if (typeof renderApp === "function") renderApp(); } catch (e) {} }, 1100);
      wdSchedule(60000 + Math.random() * 60000);
    };
  }
  // 🎉 저주 파티: 티끌 타운 악마들이(최대 25마리) 검은 화면에 몰려와 파티를 벌여요
  var PARTY_SAY = ["파티다~!! 🎉", "네 2만원으로 건배! 🥂", "저축 안 하면 밤새 논다~", "DJ 악마 등판 🎧", "오늘 밤은 텅장 파티!", "춤춰~ 💃", "치킨 시켰어? 🍗", "2차 가자 2차!", "이 집 통장 분위기 좋네~", "음악 더 크게!! 🔊", "저주 파티 최고야 😈", "건배~ 🍻", "막차 끊겼다~ 계속 놀자!", "누가 계산해? 너지? 😜"];
  var PARTY_PROP = ["🥳", "🎈", "🍾", "🥂", "🎶", "🪩", "🎤", "🍕", "🍻", "🎸", "🎺", "🍗"];
  function wdParty(ov, n) {
    var layer = document.createElement("div"); layer.className = "wcu-party"; ov.insertBefore(layer, ov.firstChild);
    var cnt = Math.min(25, 12 + n * 3), pool = DEVILS.slice().sort(function () { return Math.random() - 0.5; }), used = [], P = [];
    var W = function () { return ov.clientWidth || innerWidth; }, H = function () { return ov.clientHeight || innerHeight; };
    for (var k = 0; k < cnt; k++) {
      var d = pool[k % pool.length], nm = ""; try { nm = devilName(d.id, used); } catch (e) { nm = d.n; } used.push(nm);
      var el = document.createElement("div"); el.className = "wcu-dv d" + (k % 4);
      el.innerHTML = "<span>" + (d.e || DEVIL_FACES[k % DEVIL_FACES.length]) + "</span><i>" + PARTY_PROP[k % PARTY_PROP.length] + "</i><b>" + esc(nm) + "</b>";
      var fromL = k % 2;
      el.style.left = (fromL ? -70 : W() + 20) + "px"; el.style.top = (20 + Math.random() * (H() - 90)) + "px";
      el.style.animationDelay = (-Math.random() * 2) + "s";
      layer.appendChild(el); P.push({ el: el, talk: d.talk || [] });
    }
    var move = function (pp, first) {
      var w = W(), h = H(), x = 6 + Math.random() * (w - 70), y = 30 + Math.random() * (h - 110), cx = parseFloat(pp.el.style.left) || 0, dur = first ? 900 + Math.random() * 900 : 1400 + Math.random() * 1800;
      pp.el.style.transition = "left " + dur + "ms ease-in-out, top " + dur + "ms ease-in-out";
      pp.el.classList.toggle("flip", x > cx);
      pp.el.style.left = x + "px"; pp.el.style.top = y + "px";
      pp.t = setTimeout(function () { if (ov.isConnected && !ov.classList.contains("free")) move(pp); }, dur + 300 + Math.random() * 1500);
    };
    P.forEach(function (pp, k) { pp.t0 = setTimeout(function () { move(pp, true); }, 200 + k * 90); });
    var say = function () {
      if (!ov.isConnected || ov.classList.contains("free")) return;
      var pp = P[Math.floor(Math.random() * P.length)], o = layer.querySelectorAll(".wcu-say");
      if (o.length < 3 && pp) {
        var t = Math.random() < 0.7 || !pp.talk.length ? PARTY_SAY[Math.floor(Math.random() * PARTY_SAY.length)] : pp.talk[Math.floor(Math.random() * pp.talk.length)];
        var b = document.createElement("em"); b.className = "wcu-say"; b.textContent = t; pp.el.appendChild(b);
        var keep = function () { if (!b.isConnected) return; var m = parseFloat(b.style.marginLeft) || 0, r = b.getBoundingClientRect(), l0 = r.left - m, r0 = r.right - m, w = innerWidth, dx = l0 < 6 ? 6 - l0 : r0 > w - 6 ? w - 6 - r0 : 0; b.style.marginLeft = dx ? dx + "px" : ""; requestAnimationFrame(keep); };
        requestAnimationFrame(keep); setTimeout(function () { b.remove(); }, 2200);
      }
      ov._say = setTimeout(say, 700 + Math.random() * 900);
    };
    ov._say = setTimeout(say, 1500);
    var conf = function () {
      if (!ov.isConnected || ov.classList.contains("free")) return;
      var c = document.createElement("i"); c.className = "wcu-cf"; c.textContent = ["🎉", "🎊", "✨", "🎶", "💸", "⭐", "🎈"][Math.floor(Math.random() * 7)];
      c.style.left = Math.random() * 100 + "%"; c.style.animationDuration = (2.4 + Math.random() * 2) + "s"; c.style.setProperty("--r", (Math.random() * 720 - 360) + "deg");
      layer.appendChild(c); setTimeout(function () { c.remove(); }, 4600);
      ov._cf = setTimeout(conf, 160 + Math.random() * 260);
    };
    ov._cf = setTimeout(conf, 900);
    if (SND) { var beat = 0; ov._bt = setInterval(function () { if (!ov.isConnected || ov.classList.contains("free") || document.hidden) return; var f = [196, 196, 262, 233][beat++ % 4]; tone(f, 0.08, "square", 0.025, 0, f * 0.5); }, 520); }
    ov._P = P;
  }
  function wdPartyEnd(ov) {
    clearTimeout(ov._say); clearTimeout(ov._cf); clearInterval(ov._bt);
    (ov._P || []).forEach(function (pp, k) {
      clearTimeout(pp.t); clearTimeout(pp.t0); var el = pp.el, left = (parseFloat(el.style.left) || 0) < innerWidth / 2;
      el.classList.add("run"); el.classList.toggle("flip", !left);
      el.style.transition = "left .7s ease-in, opacity .7s"; el.style.left = (left ? -90 : innerWidth + 30) + "px"; el.style.opacity = "0";
    });
  }
  setTimeout(function () { if (wdState().curse) wdCurseShow(); }, 1500);   // 저주가 남아 있으면 열자마자 다시
  document.addEventListener("visibilitychange", function () { if (!document.hidden && wdState().curse) { clearTimeout(WD.cs); WD.cs = setTimeout(wdCurseShow, 600); } });
  // ⏰ 등장 예정 시각을 기기에 저장해 둬요: 폰에서 앱을 짧게 여닫아도, 때가 지났으면 다음에 열 때 바로 나타나요
  (function () {
    var S0 = wdState(), now = Date.now();
    if (S0.next && S0.next > now) wdSchedule(Math.max(6000, Math.min(S0.next - now, 60000)));
    else wdSchedule(5000 + Math.random() * 7000);   // 때가 지났거나 처음이면 5~12초 뒤
  })();
  // 🐶 지킴이: 폰이 타이머를 멈추거나 잃어버려도 4초마다 확인해서 때가 되면 불러요
  setInterval(function () {
    if (WD.el && !WD.el.isConnected) WD.el = null;   // 화면 갱신 등으로 사라졌으면 다시 불러요
    if (WD.el || wdBusy()) return;
    var now = Date.now();
    if (!WD.next || now >= WD.next + 1500) wdSpawn();
    else if (WD.next - now > 2 * 60000 + 5000) wdSchedule(60000 + Math.random() * 60000);   // 예정이 너무 멀면 당겨요
  }, 4000);
  // 🚪 다른 화면으로 넘어가면 따라와요: 숨었다가 새 화면에서 빰!
  window.addEventListener("pp-tab", function () {
    var el = WD.el; if (!el || !el.isConnected || el.classList.contains("hold") || el.classList.contains("die")) return;
    clearTimeout(WD.mv);
    wdBam(el, false, function () { if (WD.el !== el) return; if (Math.random() < 0.6) wdBubble(["따라왔지롱~ 😜", "어딜 도망가? 여기도 있지!", "이 화면도 내 구역이야 😈", "숨바꼭질 내가 이겼다!"][Math.floor(Math.random() * 4)], "happy", 2000); WD.mv = setTimeout(wdWalk, 400); });
    WDC.forEach(function (c) { if (c.el && c.el.isConnected && !c.el.classList.contains("hold")) wdBam(c.el, false); });
  });
  // 📱 앱을 다시 열면(백그라운드 → 화면) 예정 시각이 지났는지 바로 확인해요
  document.addEventListener("visibilitychange", function () { if (document.hidden || WD.el) return; var S1 = wdState(), nx = Math.max(WD.next || 0, S1.next || 0); if (!nx || Date.now() >= nx) wdSchedule(3000 + Math.random() * 5000); });

  try { if (typeof st !== "undefined" && (st.tab === "challenge" || st.tab === "home") && typeof PARSED !== "undefined" && PARSED && typeof renderApp === "function") renderApp(); } catch (e) {}
})();

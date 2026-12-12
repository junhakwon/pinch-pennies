# Emergency Preparedness Cards (🚨 비상금 카드) — v307

## Draw rule

When a 6-hour card is drawn (either deck), `emgRoll(Math.random, lastId)` runs first:

* `rng() < EMG_RATE` where `EMG_RATE = 2 / 50` (4%). Otherwise the normal deck card is drawn exactly as before.
* Scenario choice is weighted random (`EMG_LIB[i][5]`, all 1 today) over every scenario **except the previous emergency scenario** (`pp-card.emgLast`), so the same scenario never appears twice in a row.
* Amount: random 10,000원 step inside the scenario's range.
* Nothing about the user's balance, savings or spending is read. No rigging.
* Emergency draws do not use up deck cards (`used` lists are untouched).
* Disabled when 저축 기능 is OFF (no cards are drawn at all).

## Scenario library (`EMG_LIB`, index.html)

| id | 제목 | 금액 |
|---|---|---|
| em01 | 휴대폰 액정 파손 | 10만원 |
| em02 | 타이어 긴급 교체 | 15만–25만원 |
| em03 | 타이어 훼손 사고 | 20만–35만원 |
| em04 | 갑작스러운 병원비 | 5만–15만원 |
| em05 | 예상치 못한 골절 사고 | 20만–50만원 |
| em06 | 노트북 고장 | 10만–30만원 |
| em07 | 수도 배관 긴급 수리 | 10만–25만원 |
| em08 | 지갑 분실 | 3만–8만원 |
| em09 | 가전제품 갑작스러운 고장 | 10만–30만원 |
| em10 | 갑작스러운 교통비 | 3만–10만원 |
| em11 | 치과 응급 치료 | 8만–20만원 |
| em12 | 보일러 고장 | 10만–25만원 |
| em13 | 반려동물 병원비 | 8만–30만원 |
| em14 | 현관 도어락 고장 | 8만–15만원 |
| em15 | 안경 파손 | 5만–15만원 |
| em16 | 급한 경조사비 | 5만–10만원 |

To add one, append a row `[id, 제목, 설명, 최소, 최대, 가중치]`. Ids must stay unique and never be reused.

## Presentation

* Card face: hazard-stripe frame, header "🚨 비상금 카드", title, one-line situation, amount, and "비상금이 있었다면? · 기타 / 비상금 지출로 기록돼요".
* Mission bar title: "🚨 비상 지출, 기록할까요?" with **기록하기**. The amount step adds a payment-method picker (default 이체).
* Confirm step: "비상 지출로 기록할까요?" → 다시 생각하기 / 기록하기.

## What gets recorded (user decision E1: it **is** spending)

1. A book line in `pp-note`, dated today:
   `기타 / 비상금 · <제목> / <금액>원 / <결제 수단> #<tag>`
   Category is **기타** on purpose. Category "비상금" would be treated as savings by plus.js (`SAV_CAT`) and dropped from spending stats.
2. Metadata `pp-txmeta[tag].emg = { sid, did, at, src: "비상금 카드", st: "recorded", amt, cat: "기타" }`
   (scenario ID, draw/transaction ID, datetime, source, status, amount, category).
3. Audit log `pp-card.emgLog[] = { did, sid, amt, tag, at, pm, src }`, capped at 200.

Duplicate prevention: `did` (a unique draw ID) is checked against `emgLog` before writing, and `pending` is cleared in the same save. A second call with the same draw writes nothing (tested).

Nothing is deducted from the savings ledger or the 비상금 수조 (emergency fund tank). The expense lowers the month's spending budget like any other 기타 expense.

## Tests

* 100,000 simulated rolls: 4,076 hits = **4.076%** (expected 4% ± ~0.12% at 95%). 0 immediate repeats, 0 amounts outside range or off the 10,000원 step, all 16 scenarios appeared.
* UI run with `EMG_RATE = 1`: card shown; 이체 preselected; confirm text correct; one line `기타 / 비상금 · 안경 파손 / 50,000원 / 이체 #485pa` written; metadata present; savings ledger unchanged. A replayed record call added no second line.

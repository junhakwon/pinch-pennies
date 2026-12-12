# Reimbursements (🧾 환급 관리) — v307

## Rule

* Personal expense (내 부담) = original amount − money **actually received**.
* Expected money (받을 예정) is shown but never treated as cash and never reduces anything.
* The original transaction line is never changed. Its amount stays in the book; only the counted amount changes.
* 지출 통계에서 제외 (excluded from spending stats) is a separate switch. It counts the line as 0 everywhere and labels it "지출 통계에서 제외".

## Data

`pp-txmeta[tag].reimb.list[] = { id, who, amt, date, st: "exp"|"got", dep, at, gotAt? }`

* `who`: payer name.
* `date`: the expected date, or the date received.
* `dep`: optional linked-deposit memo (e.g. 토스 입금).
* `pp-txmeta[tag].excl = true` for exclusion.

`applyBilling` uses only `st === "got"`. If the line is a credit purchase with a 결제일, the reduced personal amount is what gets billed and split.

## UI

Detail sheet → **🧾 환급 관리**:

* Summary: 원래 결제 금액, 받은 돈, 받을 예정 (아직 현금 아님), 내 부담 (and "전액 환급" when fully covered).
* List: one row per payer with **받았어요** (expected → received, dated today) and **삭제** (asks to confirm first).
* Add: 보낼 사람, 금액, 날짜, 상태, 입금 메모.
* Guard: the total of all reimbursements cannot exceed the original amount.

Detail sheet → **🚫 지출 통계에서 제외** toggles exclusion.

## Tests

* 40,000원 line with 30,000 received and 10,000 expected: counted as 10,000 and labelled "🧾 환급 30,000원 받음 · 원래 40,000원".
* Adding another 20,000 was refused with "환급 합계가 원래 결제 금액(40,000원)보다 많아요" and the list stayed at 2.
* An excluded 7,777원 line counted 0 and was shown grey.

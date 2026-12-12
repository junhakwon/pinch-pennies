# Credit Billing & Installments (일시불 · 할부) — v307

## Rule (user decisions E7 + follow-ups)

For a **신용** card that has a 결제일 (`dueDay`):

* The purchase line is still written on the purchase day and still shown, **grey**, with "💳 12월 25일 결제 · 구매일엔 합계 제외". It counts **0** in every total.
* The amount is counted on the billing date as a generated line:
  * 일시불: `12월 25일 : 50,000원 (일시불, 구매일 12월 12일)`
  * 할부: `12월 25일 : 10,000원 (5개월 할부 1/5, 구매일 12월 12일)`, then 1/25, 2/25…
* Billing lines dated after today are also grey ("결제 예정") and count 0 until their day arrives. The home card shows "💳 이번 달 신용카드 결제 예정 N원".
* This is applied to **all** past credit lines too, once a 결제일 is set (user chose re-calculation). The data itself is never rewritten; billing is computed at render time. On first launch of v307 the app also copies the ledger, savings, card state and settings into `pp-premig-v307` on the device as insurance.

체크, 이체 and credit cards without a 결제일 work exactly as before.

## Billing date — `billDate(buyKey, due, i)`

* purchase day ≤ due day → that month's due date. Otherwise → next month's.
* Installment *i* adds *i* calendar months (never +30 days).
* Day = `min(due, last day of that month)`, so 31 → 28/29/30, and leap years are handled by `new Date(y, m, 0)`.

Tested: `(2026-01-31, 31, +1)` → 2026-02-28 · `(2028-01-30, 30, +1)` → 2028-02-29 · `(2026-12-26, 25)` → 2027-01-25 · `(2026-12-25, 25)` → 2026-12-25 · `(2026-11-30, 31, +3)` → 2027-02-28.

## Amounts — `instPlan(amount, n, kind, apr)`

* Principal: `floor(amount / n)` each month; the remainder goes on the **last** month, so the sum is exact to the won.
  * 100,000 / 3 = 33,333 · 33,333 · 33,334
  * 99,999 / 12 = 8,333 × 11 + 8,336
* 무이자: no interest.
* 유이자: interest per month = `round(remaining principal × APR ÷ 100 ÷ 12)`, the common declining-balance 할부수수료 method. The APR is **only** what the user types (the card company's rate). Nothing is assumed, and saving is refused without one.
  * Example: 1,000,000원, 12 months at 15% gives 81,250원 interest in total. Principal still sums to exactly 1,000,000.
* Allowed months: 2–12 (일시불 = 1).

## Where it is set

* Quick add (⚡ 빠른 기록): picking a credit card with 할부 가능 shows a picker (일시불 / 2–12개월 무이자).
* Detail sheet for any credit line: 💳 결제 방식 (months, 무이자/유이자, 연 %) → 결제 방식 저장. It shows the full 결제 일정.
* Tapping a billing line opens the original purchase.

## Data

* Each line gets a stable tag at the end: `쇼핑 / 코트 / 50,000원 / 현대 #abc12` (user decision E6 option a). Tags are added only when needed (installment, reimbursement, exclusion, emergency). The rest of the original line text is left untouched.
* `pp-txmeta[tag].inst = { n, kind: "free"|"int", apr }`.
* Pipeline: `parseNote` (reads tag) → `prepare` → `applyBilling` (adds billing lines with `synth`, marks the original `pend`) → `annotateFixed` → every existing total. Because the original is zeroed and billing lines are ordinary entries, all existing sums (home, 분석, 챌린지, budget, plus.js) pick it up without separate code.

## Tests (headless Chrome, fake ledger, today = 2026-12-12, 현대 결제일 25)

* 11/28 점심 12,000 → billed 12/25 · 12/12 코트 50,000, 5개월 → 12/25 … 4/25 at 10,000 · 12/12 저녁 20,000 일시불 → 12/25.
* December total on 12/12 = 15,000 (check card + reimbursed line only). With TODAY set to 12/26, December = 57,000; January is 0 because its bill date is still ahead.
* Detail sheet: changing 저녁 to 3개월 tagged the line `… / 현대 #ockwm` and produced 6,666 · 6,666 · 6,668.
* Quick add 24,000원 운동화 on 현대, 3개월 → line `… / 현대 #lluhh`, bills 8,000 × 3 on 12/25, 1/25, 2/25.

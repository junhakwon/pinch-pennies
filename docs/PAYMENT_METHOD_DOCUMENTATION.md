# Payment Methods (💳 결제 수단 관리) — v307

## Model

`localStorage["pp-paymethods"]` holds an array of:

```
{ key, label, type: "신용"|"체크"|"이체", aliases: [], dueDay: 0-31, inst: bool, active: bool }
```

* `key` is what book lines are matched to and **never changes** after creation. Renaming changes `label` only, so past lines keep matching.
* `dueDay` (결제일) applies to 신용 only. 0 = not set: purchases are counted on the purchase day, as before v307.
* `inst` (할부 가능) is 신용 only.
* `active: false` (숨김) hides the method from pickers but keeps it for matching old lines.

## Migration (one time, non-destructive)

On first launch of v307 with an existing ledger, `pmLoad()` writes the old hardcoded list plus 이체:

| key | type | dueDay | inst |
|---|---|---|---|
| 신한 | 체크 | 0 | false |
| 현대 | 신용 | 0 | true |
| 카카오 | 체크 | 0 | false |
| 이체 | 이체 | 0 | false |

Keys and aliases are copied from the old `CARD_LIST`, so every existing line resolves to the same card. No due dates are invented: they start at 0, and the one-time notice asks the user to fill them in. `CARD_BASE` remains only as the seed.

Matching (`normCard`): first an exact match on key or label (with spaces removed), then the old alias substring rule. "이체" previously fell through as a raw string; it now resolves to the same key through the exact match, so totals do not change.

## UI

설정 → 저축 · 결제 → **💳 결제 수단 관리**:

* Per method: 이름, 종류 (신용/체크/이체), 결제일 (신용), 할부 가능/불가, 사용 중/숨김, 삭제, and a count of lines that use it.
* 삭제 on a method with lines → it is set to 숨김 instead, with a toast saying so. Methods with no lines are removed after a confirm.
* 결제 수단 추가: name and type. The key is the name with spaces removed; duplicates are refused.
* Changes are drafted and applied only on **저장** (`pmSave` → `reparse`).

## Credit-card notice

`creditNotice()` opens a sheet on every app launch, in ledger mode only, until it has been closed 5 times (`pp-notice-credit`). Every close counts: the 닫기 button, 결제 수단 관리 열기, or tapping outside. It waits if another sheet, guide, card or curse is on screen.

Tested: shows on launch; counter went 1→2→3 (via the button that opens payment methods)→4 (backdrop tap)→5; the 6th launch did not show it.

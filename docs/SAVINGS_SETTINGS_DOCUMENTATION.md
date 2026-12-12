# Savings Settings (저축 기능 관리) — v307

## What it is

One master switch: **설정 → 저축 기능 관리 → 저축 기능 전체 활성화**.

| Feature | ON (default) | OFF |
|---|---|---|
| 🃏 6시간 저축 카드 | Card pops up every 6 hours; draw, confirm, record | No pop-up, no draw (`openCardDraw` shows a toast). A card already drawn stays on the mission bar with a **내려놓기** button that closes it without recording anything. |
| 👹 떠다니는 악마 | Squish = save (default 1,000원, editable) · ignored devils that leave cast the 20,000원 curse | Devils still roam and can be squished (**👊 터뜨리기**) but nothing is recorded. Ignored devils never leave; they keep duplicating. At **10** on screen they all disappear together. No curse is ever cast; a pending curse is lifted with no charge. |
| 🎲 티끌 타운 입장 저축 | Entry sheet asks for the 3,000원 fee | Game starts immediately, no fee, no bonus dice. The "주사위 더 받기" sheet shows "입장 저축 쉬는 중". |

Switching OFF never deletes or refunds anything already in `pp-ledger`. Switching back ON resumes exactly where it was.

## Storage

`localStorage["pp-savecfg"] = { v: 1, master: true|false, at: <ms> }`

* Missing key = ON (backward compatible with every older install).
* Included automatically in 💾 백업 (all `pp-*` keys are backed up).
* Survives refresh, reopen and app updates (no code path rewrites it).

## Code

| Function | File | Role |
|---|---|---|
| `saveCfg()`, `saveOn()`, `setSaveOn(on)` | index.html | Single source of truth. `window.saveOn` is exported for town.js / plus.js. |
| `cdAuto`, `cdChip`, `openCardDraw`, `cdMission` (`drop`) | index.html | Card gating |
| `wdSaveOn`, `wdMaxN`, `wdVanishAll`, `wdOffCard`, `wdLeave`, `wdCurse`, `wdCurseShow`, `wdFight`, `wdcFight` | town.js | Devil gating |
| `feeGate`, `askFee`, `moreHTML`, `feepaid` handler | town.js | Entry-fee gating |
| `openSaveCfg` | index.html | Settings sheet |

Every call site asks `saveOn()` directly, so there is no second copy of the setting to drift.

## Tests run (headless Chrome, fake data)

* Default ON with no key; OFF stored and read back; chip text when OFF.
* OFF: 6-hour card does not auto-open on launch; a pre-seeded curse is lifted on launch with no ledger entry.
* OFF: devil squish adds 0 ledger entries; devils grew to 10 and vanished with toast "👋 악마 10마리가 모두 사라졌어요…", curse flag false.
* OFF: Tickle Town 3인전 started with no fee sheet and no `town` ledger entry.
* ON: devil sheet default 1,000원; squish added exactly one `devil` entry (key `devil-<spawnId>`), toast "⚔️ 악마를 잡았습니다! 작은 저축 하나 추가 완료!".

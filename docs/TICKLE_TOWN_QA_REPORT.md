# Tickle Town QA Report — v307

## Scope and honesty note

* **3 complete games** were played. The original target was 10; the user asked to stop after the third game and deploy.
* All 3 were **automated** runs in headless Chrome (390×844 phone viewport) against the v307 code with a small fake ledger. A script pressed the in-game buttons (rolls, buy/skip, auctions, loans, jail) until each game ended.
* No game was played by hand on a phone. Nothing here claims otherwise.
* The game logic tested is v307's. Later v307 fixes touched only the list layout and the backup snapshot in index.html, not town.js.

## Results

| # | Board | Seats | 저축 기능 | Entry sheet | Fee entries added | Ended | Stuck | JS errors | Overlays seen | Time |
|---|---|---|---|---|---|---|---|---|---|---|
| 1 | 서울 | 3 | ON | shown | **1** (3,000원, key `town-<gid>`) | yes, winner 나 | no | 0 | 순서, 규칙, 청약, 경매, 샤크 대출, 빚, 감옥 | 308s |
| 2 | 부산 | 4 | ON | shown | **1** (3,000원) | yes | no | 0 | 순서, 규칙, 청약, 감옥 | 381s |
| 3 | 서울 | 4 | **OFF** | **not shown** | **0** | yes | no | 0 | 순서, 규칙, 청약, 감옥, 빚 | 428s |

## What was checked

* **Entry fee recorded exactly once.** In games 1–2 the 입금했어요 button was pressed twice on purpose. One ledger entry was written each time; the duplicate was rejected by the `town-<gid>` key.
* **Switch OFF.** Game 3 started directly from the lobby with no fee sheet and no ledger entry, and still played to the end.
* **Board choice.** The Busan board (game 2) and the Seoul board (games 1 and 3) both loaded from the lobby toggle.
* **Stability.** No uncaught errors or unhandled rejections on any page, and no game stalled.

## Separate checks (not full games)

* With saving OFF, a 3인전 started from the lobby with no fee sheet and no `town` entry (the switch test).
* Full-app regression scan: 5 tabs and 6 sheets, 0 overflow / NaN / unlabeled / errors.

## Not covered

* Games 4–10 of the planned 12 (stopped at the user's request).
* Real-device play (touch, iOS Safari standalone mode).

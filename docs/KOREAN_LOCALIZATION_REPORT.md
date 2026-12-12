# Korean Localization Report — v307

All user-facing text added in v307 is Korean. Code identifiers, storage keys and these docs are English.

## Check performed

Every added line of the v307 diff (index.html, town.js, plus.js) was scanned for UI strings containing Korean plus two or more Latin letters. The only hit was a code fragment, not UI text. No English words appear in any new sheet, button, toast or label.

## New UI strings (main ones)

| Where | Text |
|---|---|
| 설정 | 저축 · 결제 · 🐷 저축 기능 관리 · 💳 결제 수단 관리 |
| 저축 기능 관리 | 저축 기능 전체 활성화 · 켜짐/꺼짐 · 6시간 저축 카드 · 떠다니는 악마 · 티끌 타운 입장 저축 · 끄더라도 지금까지의 저축 기록은 그대로 남아요 |
| 카드 확인 | 오늘의 저축 약속을 지키시겠습니까? · 저축하기 · 다시 생각하기 · 내려놓기 |
| 비상금 카드 | 🚨 비상금 카드 · 비상 지출, 기록할까요? · 비상 지출로 기록할까요? · 기록하기 |
| 악마 | 악마를 잡았습니다! · 작은 저축 하나 추가 완료! · 👊 터뜨리기 · 악마 10마리가 모두 사라졌어요 |
| 티끌 타운 | 저축 기능이 꺼져 있어 입장 저축 없이 바로 시작해요 · 입장 저축 쉬는 중 |
| 결제 수단 관리 | 신용/체크/이체 · 매달 N일 · 결제일 없음 · 할부 가능/불가 · 사용 중/숨김 · 결제 수단 추가 |
| 할부 | 일시불 · N개월 할부 · 무이자/유이자 · 연 % · 결제 방식 저장 · 결제 일정 · 결제 예정 · (5개월 할부 1/5, 구매일 12월 12일) |
| 환급 | 🧾 환급 관리 · 원래 결제 금액 · 받은 돈 · 받을 예정 (아직 현금 아님) · 내 부담 · 받았어요 · 전액 환급 · 지출 통계에서 제외 |
| 공지 | 📢 신용카드 내역을 한 번 확인해 주세요 · 결제 수단 관리 열기 · 닫기 |

## Style

* Polite informal endings (~해요 / ~돼요), matching the rest of the app.
* Money is always written `N,NNN원` (`toLocaleString("ko-KR")`). Dates are `M월 D일`.
* Particles after variable names use the neutral form `을(를)` where the name is dynamic (devil names).

## Known pre-existing English

None was found in the new screens. Existing screens were not re-audited in this patch.

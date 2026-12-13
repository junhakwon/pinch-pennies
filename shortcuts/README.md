# Pinch Pennies 기록 단축어

앱의 빠른 기록을 메모 끝에 붙이고, 최신 메모를 들고 앱으로 돌아오는 단축어예요.

동작: 메모에 추가(단축어 입력) → Base64 인코딩(줄 바꿈 없음) → URL `https://junhakwon.github.io/pinch-pennies/#d=…` → URL 열기

## 서명 (Mac, iCloud 로그인 필요)

```sh
shortcuts sign --mode anyone --input "Pinch Pennies 기록.shortcut" --output "Pinch Pennies 기록 (서명).shortcut"
```

서명된 파일을 아이폰으로 AirDrop 하면 설치돼요. 설치할 때 지출을 적는 메모를 골라요.
그다음 앱 홈 → 빠른 기록 → 🔗 메모 자동 저장 켜기 → 기록할 때 메모에 자동 저장을 켜요.

# Pinch 뽀모도로 단축어

`pinch-pomodoro.shortcut` (서명됨). 앱의 🍅 뽀모도로에서 "잠금화면에도 띄우기"를 켜고 시작하면 이 단축어가 실행돼서, 아이폰 시계 앱 타이머를 같이 켜요. 시계 타이머는 잠금화면에 남은 시간이 떠요.

입력: `25`(집중), `5`(휴식), `15`(긴 휴식). 다른 값이나 빈 입력은 25분.

이름은 꼭 `Pinch 뽀모도로` 그대로 둬야 앱이 찾아요.

# Pinch Pennies 기록 단축어

앱의 빠른 기록을 메모 끝에 붙이고, 최신 메모를 들고 앱으로 돌아오는 단축어예요.

동작: 메모에 추가(단축어 입력) → Base64 인코딩(줄 바꿈 없음) → URL `https://junhakwon.github.io/pinch-pennies/#d=…` → URL 열기

## 서명 (Mac, iCloud 로그인 필요)

```sh
shortcuts sign --mode anyone --input "Pinch Pennies 기록.shortcut" --output "Pinch Pennies 기록 (서명).shortcut"
```

서명된 파일을 아이폰으로 AirDrop 하면 설치돼요. 설치할 때 지출을 적는 메모를 골라요.
그다음 앱 홈 → 빠른 기록 → 🔗 메모 자동 저장 켜기 → 기록할 때 메모에 자동 저장을 켜요.

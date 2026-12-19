# 키움 REST API × Funnest Charts

키움증권 REST API로 국내 주식 차트를 그리는 예제예요.\
내 App Key로 내 컴퓨터에서 실행하고, 시세 조회만 해요 (주문 기능 없음).

- 분봉(1·3·5·10·15·30·45·60분), 일봉, 주봉, 월봉
- 실시간 체결(웹소켓 `0B`)로 지금 봉이 움직여요
- 차트를 왼쪽으로 끌면 과거 봉을 연속조회로 더 불러와요
- 코스피·코스닥 종목 검색 (`Ctrl/⌘ + K`)
- 보조지표, 그리기 도구 등 [Funnest Charts](https://github.com/funnest-xyz/funnest-charts)의 기능을 그대로 써요

> 키움증권 공식 예제가 아니며, 키움증권과 제휴 관계가 없어요.

## 실행

Node.js 22 이상이 필요해요.

```bash
cd examples/kiwoom
npm install
cp .env.example .env   # Windows PowerShell: Copy-Item .env.example .env
```

`.env`에 [키움 REST API](https://openapi.kiwoom.com)에서 만든 키를 넣어요.

```bash
KIWOOM_APP_KEY=...
KIWOOM_SECRET_KEY=...
KIWOOM_MODE=real   # 모의투자 키라면 demo
```

```bash
npm run dev
```

http://localhost:5173 을 열면 삼성전자 일봉이 떠요.

키움은 App Key에 등록한 IP에서 온 요청만 받아요.\
IP 관련 오류가 나오면 키움 REST API › App Key 관리에서 지금 IP를 등록해 주세요.

## 키는 어디에 있나

```
브라우저  ──(localhost)──▶  로컬 서버 (Vite)  ──▶  api.kiwoom.com
  차트                      .env의 키, 접근토큰        wss://api.kiwoom.com:10000
```

- App Key와 Secret Key는 `.env`에만 있고, 내 컴퓨터의 로컬 서버(`server/`)만 읽어요.\
  Vite는 `VITE_`로 시작하는 값만 브라우저에 보내서, `KIWOOM_` 값은 페이지에 들어가지 않아요.
- 접근토큰은 서버 메모리에만 두고, 파일로 저장하지 않아요.
- 로컬 서버는 이 컴퓨터(`localhost`)에서 온 요청만 받고, 다른 사이트에서 온 요청은 거절해요.
- 아래 조회 TR만 키움으로 보내요. 주문·계좌 TR은 서버에서 보내기 전에 막아요.

## 쓰는 키움 API

| 용도 | API ID | URL |
| --- | --- | --- |
| 접근토큰 발급 | au10001 | `/oauth2/token` |
| 종목 이름 · 현재가 · 등락 | ka10001 주식기본정보 | `/api/dostk/stkinfo` |
| 종목 검색 (코스피 `0` · 코스닥 `10`) | ka10099 종목정보 리스트 | `/api/dostk/stkinfo` |
| 분봉 | ka10080 | `/api/dostk/chart` |
| 일봉 · 주봉 · 월봉 | ka10081 · ka10082 · ka10083 | `/api/dostk/chart` |
| 실시간 체결 | 0B 주식체결 (`LOGIN` → `REG`) | `wss://api.kiwoom.com:10000/api/dostk/websocket` |

요청·응답 필드는 [키움 공식 저장소](https://github.com/Kiwoom-Securities/Kiwoom-REST-API)의 스펙(`kiwoom/_data/kiwoom_api_spec.json`)을 따랐어요.\
가격은 수정주가(`upd_stkpc_tp: 1`)로 받아요.

## 키움 API를 다루는 방식

- 오류는 HTTP 200에 `return_code ≠ 0`으로 와요.\
  `return_msg`의 `[8005:…]` 같은 괄호에서 코드를 꺼내요.
- 토큰이 맞지 않는다는 오류(8005 · 8010 · 8031 · 8103, HTTP 401)는 토큰을 새로 받아 한 번만 다시 보내요.
- 키움 SDK처럼 요청 사이를 0.2초 띄워요.
- 과거 봉은 응답 헤더 `cont-yn: Y`와 `next-key`로 이어서 받아요.
- 분봉 시각이 봉의 시작인지 끝인지는 스펙에 없어서, 데이터로 판단해요.\
  하루 첫 봉이 09:00이면 시작 시각, 09:00에서 한 봉 뒤면 끝 시각으로 보고 시작 시각으로 맞춰요 (`minuteShift`).
- 웹소켓은 서버가 하나만 열고, 서버의 `PING`에 그대로 답해요.\
  끊기면 1초, 2초, 4초… 최대 30초 간격으로 다시 연결하고, 그동안 빠진 봉은 다시 불러와요.

## 파일

```
server/kiwoom.ts     토큰 · TR 호출 (허용된 조회 TR만)
server/realtime.ts   웹소켓 LOGIN · REG · PING → 페이지로 Server-Sent Events
server/plugin.ts     Vite 서버에 /kiwoom 경로를 붙임
src/kiwoom-datafeed.ts   Funnest Charts의 Datafeed 구현
src/App.tsx          차트 화면
```

종목 로고는 키움 API에 없어서, 기본으로는 종목 이름의 첫 글자를 보여 줘요.\
로고 주소가 있다면 `logoUrl`로 넘기면 돼요.

```ts
new KiwoomDatafeed({ logoUrl: (code) => `https://your-cdn.example/logos/${code}.png` });
```

다른 화면에 붙이려면 `KiwoomDatafeed`를 `<FnChart datafeed={...} />`에 넘기면 돼요.\
Datafeed 인터페이스는 [문서](https://charts.funnest.xyz/docs/datafeed)에 있어요.

## 라이선스

Apache-2.0. 차트 왼쪽 아래 Funnest 로고는 라이선스의 표시 조건(NOTICE)을 채우는 배지예요.\
"키움증권" 이름과 로고는 키움증권의 상표예요.

---

**English.** A read-only example that draws Korean stocks with Kiwoom Securities' REST API and
[Funnest Charts](https://github.com/funnest-xyz/funnest-charts): minute/day/week/month bars, live
trades over Kiwoom's WebSocket, and KOSPI/KOSDAQ symbol search. Put your own Kiwoom App Key in
`.env` and run `npm install && npm run dev`; the keys stay in the local server and never reach the
browser. Not affiliated with Kiwoom Securities.

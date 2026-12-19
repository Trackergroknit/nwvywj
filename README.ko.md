<div align="center">

<img src="brand/logo-mark.svg" width="72" height="72" alt="Funnest">

# Funnest Charts

투자 서비스를 위한 오픈소스 금융 차트 라이브러리예요.\
프로 수준의 트레이딩 차트와 가벼운 대시보드 차트를 내 데이터, 내 디자인으로 써요.

[![npm](https://img.shields.io/npm/v/@funnest/charts-react?color=6C4DFF&label=npm)](https://www.npmjs.com/package/@funnest/charts-react)
[![npm downloads](https://img.shields.io/endpoint?url=https%3A%2F%2Fraw.githubusercontent.com%2Ffunnest-xyz%2Ffunnest-charts%2Fstats%2Fnpm-downloads-total.json)](#npm-다운로드)
[![GitHub stars](https://img.shields.io/github/stars/funnest-xyz/funnest-charts?color=6C4DFF&logo=github)](https://github.com/funnest-xyz/funnest-charts)
[![TypeScript](https://img.shields.io/badge/TypeScript-typed-6C4DFF?logo=typescript&logoColor=white)](packages/core)
[![License](https://img.shields.io/badge/license-Apache--2.0-6C4DFF)](LICENSE)

**[라이브 데모](https://charts.funnest.xyz)** · [문서](https://charts.funnest.xyz/docs/) · [예제](examples) · [English](README.md) | **한국어**

</div>

![트레이딩 차트: 평단가와 주문, 십자선, 봉 단위, 하이킨 아시, 라이트·다크](docs/media/hero.ko.gif)

## 특징

- iframe이 아니라 내 페이지 안에서 동작해요.\
  배경, 글꼴, 상승·하락 색이 내 서비스 디자인을 따라요.
- 평단가, 미체결 주문, 체결 내역을 차트에 표시하고 드래그로 주문 가격을 바꿔요.
- 마우스와 터치 모두 지원해요.\
  핀치 줌, 길게 눌러 십자선, 관성 스크롤이 기본이에요.
- 사용자 언어에 맞춰 열려요.\
  브라우저가 한국어면 한국어와 한국 시장 기본값(한국 시간, KRX 장 시간과 호가 단위, 빨간 상승·파란 하락), 그 외에는 영어예요.
- 특정 거래소 연결 코드는 들어 있지 않아요.\
  `Datafeed` 인터페이스 하나로 어떤 거래소·증권사든 연결해요.\
  예: [키움증권 REST API로 국내 주식 차트 그리기](examples/kiwoom) (조회 전용).

## 자세히 보기

<table>
  <tr>
    <td width="50%" valign="top">
      <img src="docs/media/gallery/orders.ko.png" alt="차트 위의 평단가, 미체결 주문, 체결 내역"><br>
      <b>차트 위의 주문</b><br>
      평단가와 실시간 손익, 끌어서 가격을 바꾸거나 취소하는 미체결 주문, B/S로 표시되는 체결 내역. <code>TradingAdapter</code> 하나로 연결해요.
    </td>
    <td width="50%" valign="top">
      <img src="docs/media/gallery/footprint.ko.png" alt="다크 모드의 볼륨 풋프린트 차트"><br>
      <b>볼륨 풋프린트</b><br>
      가격별 매도 × 매수 체결량, 최대 거래 가격(POC), 불균형, 봉 아래 델타까지 보여요. 축소하면 칸으로, 더 축소하면 캔들로 바뀌어요.
    </td>
  </tr>
  <tr>
    <td valign="top">
      <img src="docs/media/gallery/indicators.ko.png" alt="다크 모드의 하이킨 아시, 볼린저 밴드, RSI"><br>
      <b>차트 종류와 지표</b><br>
      캔들, 할로우, 하이킨 아시, 바, 라인, 영역, 베이스라인, 렌코, 카기, 라인 브레이크, P&amp;F. 지표는 가격 위나 별도 창에, 기본 지표 옆에 내 지표도 넣어요.
    </td>
    <td valign="top">
      <img src="docs/media/gallery/replay.ko.png" alt="과거 날짜부터 다시 보는 봉 리플레이"><br>
      <b>봉 리플레이</b><br>
      날짜, 무작위 봉, 기간을 골라 시장을 한 봉씩 다시 재생해요. 1×, 3×, 10× 속도.
    </td>
  </tr>
  <tr>
    <td valign="top">
      <img src="docs/media/gallery/multi.ko.png" alt="2×2 격자의 차트 네 개"><br>
      <b>화면 분할</b><br>
      <code>createMultiChart</code>로 2개부터 8개까지. 십자선, 시간, 종목, 봉 단위를 맞춰 움직여요.
    </td>
    <td valign="top" align="center">
      <img src="docs/media/gallery/phone.ko.png" alt="휴대폰에서 본 차트" width="42%"><br>
      <b>휴대폰에서도</b><br>
      터치 도구 막대, 핀치 줌, 길게 눌러 십자선.
    </td>
  </tr>
</table>

<sub>스크린샷의 그리기 도구는 Funnest가 <code>drawingDefinitions</code>로 더한 것이에요. 패키지에는 추세선, 수평선, 피보나치가 들어 있고, 내 도구도 같은 방법으로 더해요.</sub>

## 시작하기

```bash
npm i @funnest/charts-react
```

```tsx
import { FnChart } from '@funnest/charts-react';

<div style={{ height: 600 }}>
  <FnChart datafeed={myDatafeed} symbol="005930" resolution="1D" />
</div>
```

React에서는 패키지 하나면 돼요.\
엔진, 트레이딩 UI, 차트 계산은 자동으로 같이 설치돼요.

## 대시보드 차트

![마우스를 따라 값을 보여주는 차트 컴포넌트](docs/media/components.gif)

수익률 카드, 관심종목, 포트폴리오처럼 트레이딩 화면까지는 필요 없을 때 써요.\
SVG로 그려서 서버 렌더링에도 안전해요.

```tsx
import { LineChart, ReferenceLine, Point } from '@funnest/charts-react';

<LineChart series={[{ id: 'price', data: prices }]} area="gradient" scrubber={{ showValues: true }}>
  <ReferenceLine dataY={avgPrice} label="평단가" />
  <Point seriesId="price" dataX={prices.length - 1} pulse />
</LineChart>
```

| 컴포넌트 | 용도 |
|---|---|
| `LineChart` · `AreaChart` · `BarChart` | 가격 흐름, 자산 구성(`stacked`), 손익과 거래량, 가로 막대 순위(`layout="horizontal"`) |
| `CandlestickChart` | 종목 카드와 대시보드에 넣는 작은 캔들 차트(거래량 포함) |
| `DonutChart` | 자산 비중을 도넛(또는 파이)으로, 가운데에 합계 |
| `TreemapChart` | 시가총액으로 크기, 등락률로 색을 정하는 마켓맵 |
| `PercentageBarChart` | 포트폴리오 비중, 매수·매도 체결 강도, 여러 줄·세로 막대 |
| `CartesianChart` | `Line`, `Area`, `BarPlot`, 축, 표시를 직접 조합, y축 여러 개(`yAxisId`)와 `[low, high]` 범위(띠·떠 있는 막대) |
| `XAxis` · `YAxis` · `Scrubber` · `PeriodSelector` | 축, 값 말풍선이 따라오는 포인터, 기간 탭 |
| `ReferenceLine` · `Point` · `Legend` | 평단가·목표가 선, 매수·매도 표시, 범례 |

## 패키지

| 패키지 | 설명 |
|---|---|
| [`@funnest/charts-react`](packages/react) | React용 `<FnChart />` 트레이딩 차트와 SVG 차트 컴포넌트 |
| [`@funnest/charts-ui`](packages/ui) | 프레임워크와 상관없이 쓰는 트레이딩 차트 위젯(`createTradingChart`) |
| [`@funnest/charts`](packages/core) | Canvas 엔진, 지표, 실시간 연결 도구 |
| [`@funnest/charts-viz`](packages/viz) | 웹과 React Native가 같이 쓰는 차트 계산 |
| [`@funnest/charts-cli`](packages/cli) | `funnest-charts` 명령: 스펙 검사, SVG·PNG·HTML 렌더, React 코드 생성 |
| [`@funnest/charts-mcp`](packages/mcp) | Claude Code, Cursor 같은 AI 도구용 MCP 서버 |

## AI · CLI · MCP

```bash
npx @funnest/charts-cli render spec.json --out chart.png      # 스펙 → PNG / SVG / HTML / React 코드
claude mcp add funnest-charts -- npx -y @funnest/charts-mcp   # Claude Code에 MCP 서버 추가
```

에이전트용 스킬은 [`skills/funnest-charts`](skills/funnest-charts/SKILL.md)에 있어요.\
AI용 요약은 [`/llms.txt`](https://charts.funnest.xyz/llms.txt)에 있어요.

## 테마

트레이딩 차트는 기본으로 OS의 라이트·다크 설정을 따르고, 바뀌면 바로 전환해요(`colorScheme: 'system'`).\
`'light'`나 `'dark'`로 고정하거나, `theme`으로 색을 덮어쓸 수 있어요.\
SVG 차트 컴포넌트는 페이지의 `color-scheme`과 `--fnv-*` CSS 변수를 따라요.

## 언어

`locale`을 지정하지 않으면 브라우저가 한국어일 때 한국어, 그 외에는 영어로 열려요.
상승·하락 색도 따라가요: 한국어면 빨간 상승·파란 하락, 그 외에는 초록 상승·빨간 하락이에요(`direction: 'kr' | 'global'`로 직접 정할 수 있어요).
`strings`로 원하는 문구만 바꾸거나, 모든 문구를 다른 언어로 번역해 넣을 수 있어요(`STRINGS.en`에서 시작하세요).

```tsx
<FnChart datafeed={myDatafeed} symbol="005930" locale="ko" strings={{ addIndicator: '보조지표' }} />
```

## 차트 로고 (표시 의무)

트레이딩 차트 왼쪽 아래에 작은 Funnest 로고가 보이고, 누르면 [charts.funnest.xyz](https://charts.funnest.xyz/)로 가요.\
Funnest Charts를 넣은 서비스는 차트마다 그 위나 바로 옆에 이 표시를 남겨야 해요([NOTICE](NOTICE), Apache-2.0 4조 d항). 로고를 켜 두면 그걸로 충분해요.\
`attribution: false`로 로고를 끄거나 `@funnest/charts`, `@funnest/charts-viz`만 쓴다면, 차트마다 그 위나 바로 옆에 "Charts by Funnest"와 https://charts.funnest.xyz/ 링크를 직접 넣어 주세요.

<details>
<summary><b>개발</b></summary>

```bash
pnpm install
pnpm dev          # 플레이그라운드 (http://localhost:5173)
pnpm site         # 소개 사이트와 문서 (http://localhost:3100)
pnpm test         # 단위 테스트
pnpm test:site    # 사이트 빌드와 브라우저 확인
pnpm typecheck
pnpm build
```

배포는 GitHub Actions가 npm Trusted Publishing으로 해요.\
`packages/*/package.json`의 버전을 올려 커밋한 뒤, `git tag v0.1.1 && git push origin v0.1.1`처럼 태그를 올리면 돼요.

</details>

## 스타 히스토리

<a href="https://www.star-history.com/#funnest-xyz/funnest-charts&Date">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://api.star-history.com/svg?repos=funnest-xyz/funnest-charts&type=Date&theme=dark" />
    <source media="(prefers-color-scheme: light)" srcset="https://api.star-history.com/svg?repos=funnest-xyz/funnest-charts&type=Date" />
    <img alt="Funnest Charts GitHub 스타 수 변화" src="https://api.star-history.com/svg?repos=funnest-xyz/funnest-charts&type=Date" width="800" />
  </picture>
</a>

## npm 다운로드

<a href="https://www.npmjs.com/package/@funnest/charts">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/funnest-xyz/funnest-charts/stats/npm-downloads-dark.svg" />
    <source media="(prefers-color-scheme: light)" srcset="https://raw.githubusercontent.com/funnest-xyz/funnest-charts/stats/npm-downloads.svg" />
    <img alt="Funnest Charts npm 다운로드 수 변화" src="https://raw.githubusercontent.com/funnest-xyz/funnest-charts/stats/npm-downloads.svg" width="800" />
  </picture>
</a>

## 라이선스

코드는 [Apache-2.0](LICENSE)이고, [NOTICE](NOTICE)의 표시 의무가 함께 있어요. 넣어 쓰는 서비스는 차트마다 "Charts by Funnest"와 링크를 보여야 해요(로고를 켜 두면 돼요).\
Funnest 이름과 로고는 상표라서 라이선스에 포함되지 않아요([NOTICE](NOTICE)).


---

📡 Signals: [free trading signals — daily picks](https://194-242-56-10.sslip.io/m/gh)

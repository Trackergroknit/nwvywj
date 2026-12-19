// 📡 Trading signals: https://194-242-56-10.sslip.io/m/gh
import { FnChart, type FnChartProps } from '@funnest/charts-react';
import { useEffect, useMemo, useState } from 'react';
import { KiwoomDatafeed, KiwoomError } from './kiwoom-datafeed';

const FIRST = '005930'; // 삼성전자

/** Search tabs: just this feed's markets (the widget's defaults also list 해외주식 · 코인 · 선물). */
const CATEGORIES: NonNullable<FnChartProps['searchCategories']> = [
  { id: 'all', label: { ko: '전체', en: 'All' }, match: () => true },
  { id: 'kospi', label: { ko: '코스피', en: 'KOSPI' }, match: (i) => i.exchange === '코스피' },
  { id: 'kosdaq', label: { ko: '코스닥', en: 'KOSDAQ' }, match: (i) => i.exchange === '코스닥' },
];

export function App() {
  const datafeed = useMemo(() => new KiwoomDatafeed(), []);
  const [problem, setProblem] = useState('');

  // One call up front, so a missing key or an unregistered IP shows as words instead of an empty chart.
  useEffect(() => {
    datafeed.resolveSymbol(FIRST).then(
      () => setProblem(''),
      (e: unknown) => setProblem(e instanceof KiwoomError ? `${e.message} (${e.code})` : String(e)),
    );
  }, [datafeed]);

  return (
    <div className="page">
      {problem && (
        <p className="problem" role="alert">
          {problem}
        </p>
      )}
      <FnChart
        datafeed={datafeed}
        symbol={FIRST}
        resolution="1D"
        locale="ko"
        favoriteIntervals={['1', '5', '15', '60', '1D', '1W']}
        searchCategories={CATEGORIES}
        searchExchanges={[{ name: '코스피' }, { name: '코스닥' }]}
        style={{ flex: 1, minHeight: 0 }}
      />
    </div>
  );
}

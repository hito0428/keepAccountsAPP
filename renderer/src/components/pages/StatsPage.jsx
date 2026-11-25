import { useEffect, useRef, useState } from 'react';
import * as echarts from 'echarts';
import { cleanError, fmtYuan, todayStr } from '../../utils.js';

// 饼图配色（10 个一级支出大类）
const PIE_COLORS = [
  '#2563eb', '#3b82f6', '#60a5fa', '#22d3ee', '#34d399',
  '#f59e0b', '#f97316', '#ef4444', '#a78bfa', '#94a3b8',
];

export default function StatsPage() {
  const [months, setMonths] = useState([]);
  const [month, setMonth] = useState('');
  const [stats, setStats] = useState(null);
  const [monthly, setMonthly] = useState([]);
  const [error, setError] = useState('');
  const pieRef = useRef(null);
  const barRef = useRef(null);
  const pieChart = useRef(null);
  const barChart = useRef(null);

  // 月份列表：当前月 + 有记录的月份（去重、倒序），默认当前月
  useEffect(() => {
    window.heimaAPI
      .getMonths()
      .then((ms) => {
        const cur = todayStr().slice(0, 7);
        const list = ms.includes(cur) ? ms : [cur, ...ms];
        setMonths(list);
        setMonth(cur);
      })
      .catch(() => {});
  }, []);

  // 数据加载
  useEffect(() => {
    if (!month) return;
    window.heimaAPI
      .getStatsByMonth(month)
      .then(setStats)
      .catch((e) => setError('统计加载失败：' + cleanError(e)));
    window.heimaAPI.getMonthlyTotals().then(setMonthly).catch(() => {});
  }, [month]);

  // 支出分类占比饼图
  useEffect(() => {
    if (!stats) return;
    if (stats.byTop.length === 0) {
      pieChart.current?.dispose();
      pieChart.current = null;
      return;
    }
    if (!pieChart.current) pieChart.current = echarts.init(pieRef.current);
    pieChart.current.setOption(
      {
        tooltip: {
          trigger: 'item',
          formatter: (p) => `${p.name}：¥${p.value.toFixed(2)}（${p.percent}%）`,
        },
        legend: { bottom: 0, type: 'scroll' },
        series: [
          {
            type: 'pie',
            radius: ['42%', '68%'],
            center: ['50%', '44%'],
            itemStyle: { borderRadius: 6, borderColor: '#fff', borderWidth: 2 },
            label: { show: false },
            color: PIE_COLORS,
            data: stats.byTop.map((x) => ({ name: x.name, value: x.totalCents / 100 })),
          },
        ],
      },
      true
    );
  }, [stats]);

  // 近 12 个月收入支出对比柱状图
  useEffect(() => {
    if (monthly.length === 0) return;
    if (!barChart.current) barChart.current = echarts.init(barRef.current);
    barChart.current.setOption(
      {
        tooltip: {
          trigger: 'axis',
          valueFormatter: (v) => '¥' + Number(v).toFixed(2),
        },
        legend: { top: 0 },
        grid: { left: 54, right: 16, top: 36, bottom: 30 },
        xAxis: {
          type: 'category',
          data: monthly.map((m) => m.month.slice(5) + '月'),
          axisTick: { show: false },
        },
        yAxis: {
          type: 'value',
          axisLabel: { formatter: '¥{value}' },
          splitLine: { lineStyle: { color: '#f3f4f6' } },
        },
        series: [
          {
            name: '收入',
            type: 'bar',
            data: monthly.map((m) => m.incomeTotalCents / 100),
            itemStyle: { color: '#16a34a', borderRadius: [6, 6, 0, 0] },
            barMaxWidth: 22,
          },
          {
            name: '支出',
            type: 'bar',
            data: monthly.map((m) => m.expenseTotalCents / 100),
            itemStyle: { color: '#2563eb', borderRadius: [6, 6, 0, 0] },
            barMaxWidth: 22,
          },
        ],
      },
      true
    );
  }, [monthly]);

  // 窗口大小变化时图表自适应；离开页面时释放图表
  useEffect(() => {
    const onResize = () => {
      pieChart.current?.resize();
      barChart.current?.resize();
    };
    window.addEventListener('resize', onResize);
    return () => {
      window.removeEventListener('resize', onResize);
      pieChart.current?.dispose();
      barChart.current?.dispose();
    };
  }, []);

  return (
    <section>
      <header className="page-header">
        <h1>统计</h1>
        <p className="page-desc">看清钱花在了哪里、每月结余多少</p>
      </header>

      <div className="stats-toolbar">
        <select value={month} onChange={(e) => setMonth(e.target.value)}>
          {months.map((m) => (
            <option key={m} value={m}>
              {m}
            </option>
          ))}
        </select>
      </div>

      {error && <div className="form-error">{error}</div>}

      {stats && (
        <div className="stat-cards">
          <div className="stat-card">
            <span className="stat-label">本月收入</span>
            <span className="stat-value income">{fmtYuan(stats.incomeTotalCents)}</span>
          </div>
          <div className="stat-card">
            <span className="stat-label">本月支出</span>
            <span className="stat-value">{fmtYuan(stats.expenseTotalCents)}</span>
          </div>
          <div className="stat-card">
            <span className="stat-label">本月结余</span>
            <span className={`stat-value ${stats.balanceCents >= 0 ? 'positive' : 'negative'}`}>
              {stats.balanceCents >= 0 ? '+' : ''}
              {fmtYuan(stats.balanceCents)}
            </span>
          </div>
          <div className="stat-card">
            <span className="stat-label">日均支出</span>
            <span className="stat-value small">{fmtYuan(Math.round(stats.avgDailyCents))}</span>
          </div>
        </div>
      )}

      <div className="charts-row">
        <div className="chart-card">
          <h3 className="chart-title">本月支出分类占比</h3>
          {stats && stats.byTop.length > 0 ? (
            <div ref={pieRef} className="chart-box" />
          ) : (
            <div className="chart-empty">本月还没有支出记录</div>
          )}
        </div>
        <div className="chart-card">
          <h3 className="chart-title">近 12 个月收入支出对比</h3>
          <div ref={barRef} className="chart-box" />
        </div>
      </div>
    </section>
  );
}

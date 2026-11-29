import { useEffect, useRef, useState } from 'react';
import { cleanError, fmtYuan, PAYMENT_METHODS, todayStr } from '../../utils.js';

// 记一笔页面：录入一条支出或收入
// 核心流程：选收支类型 → 填金额 → 选两级分类 → 选日期和支付方式 → 点保存写入本地数据库

const MODES = [
  { key: 'expense', label: '支出' },
  { key: 'income', label: '收入' },
];

export default function RecordPage() {
  // —— 表单状态：每个输入框对应一个"状态口袋"，口袋内容一变，界面就自动跟着更新 ——
  const [categories, setCategories] = useState([]);
  const [mode, setMode] = useState('expense');
  const [amount, setAmount] = useState('');
  const [topId, setTopId] = useState('');
  const [subId, setSubId] = useState('');
  const [date, setDate] = useState(todayStr());
  const [payment, setPayment] = useState('微信');
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const [toast, setToast] = useState('');
  const [summary, setSummary] = useState({
    count: 0,
    totalCents: 0,
    incomeCount: 0,
    incomeTotalCents: 0,
  });
  const [saving, setSaving] = useState(false);
  const amountRef = useRef(null);

  // 进入页面时做两件事：①拉取全部分类并默认选中第一个支出一级大类 ②刷新"今天已记"汇总条
  useEffect(() => {
    window.heimaAPI
      .getCategories()
      .then((cats) => {
        setCategories(cats);
        const first = cats.find((c) => c.parent_id === null && c.type === 'expense');
        if (first) setTopId(first.id);
      })
      .catch((err) => setError('分类加载失败：' + cleanError(err)));
    refreshSummary();
  }, []);

  // 刷新页面顶部的"今天支出 X 笔"汇总条（保存成功后也会调用）
  const refreshSummary = () => {
    window.heimaAPI
      .getTodaySummary()
      .then((s) => setSummary(s))
      .catch(() => {});
  };

  // 两级联动：先按当前收支类型筛出一级大类，再按选中的大类筛出二级小类
  const topCategories = categories.filter((c) => c.parent_id === null && c.type === mode);
  const subCategories = categories.filter((c) => c.parent_id === topId);

  // 切换支出/收入。小类必须清空——支出和收入是两套完全不同的分类表，上个类型的小类在新类型里不存在
  const switchMode = (m) => {
    if (m === mode) return;
    setMode(m);
    setSubId('');
    setError('');
    const first = categories.find((c) => c.parent_id === null && c.type === m);
    setTopId(first ? first.id : '');
  };

  // 保存按钮：先做三道检查（金额格式合法、大于 0、已选二级分类），
  // 再把"元"换算成"分"入库（数据库以分存储，避免小数计算误差：12.50 元 = 1250 分）
  const handleSave = async () => {
    setError('');
    const trimmed = amount.trim();
    if (!trimmed || !/^\d+(\.\d{1,2})?$/.test(trimmed)) {
      setError('请输入正确的金额（大于 0，最多两位小数）');
      return;
    }
    const amt = Number(trimmed);
    if (amt <= 0) {
      setError('请输入正确的金额（大于 0，最多两位小数）');
      return;
    }
    if (!subId) {
      setError('请选择二级分类');
      return;
    }
    if (!date) {
      setError('请选择日期');
      return;
    }
    setSaving(true);
    try {
      const result = await window.heimaAPI.addRecord({
        type: mode,
        amountCents: Math.round(amt * 100),
        categoryId: Number(subId),
        date,
        note: note.trim(),
        paymentMethod: payment,
      });
      if (result?.ok) {
        // 保存成功：弹 2.5 秒提示 → 清空金额和备注 → 光标回到金额框方便连续记账 → 刷新今日汇总
        setToast(`已保存${mode === 'income' ? '收入' : '支出'} ¥${amt.toFixed(2)}`);
        setAmount('');
        setNote('');
        amountRef.current?.focus();
        setTimeout(() => setToast(''), 2500);
        refreshSummary();
      }
    } catch (err) {
      setError('保存失败：' + cleanError(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <section>
      <header className="page-header">
        <h1>记一笔</h1>
        <p className="page-desc">记录今天的每一笔收支</p>
      </header>

      {/* 今天已记的汇总条：有记录时才显示 */}
      {summary.count + summary.incomeCount > 0 && (
        <div className="today-summary">
          今天支出 <b>{summary.count}</b> 笔 <b>{fmtYuan(summary.totalCents)}</b>
          {' · '}收入 <b>{summary.incomeCount}</b> 笔 <b>{fmtYuan(summary.incomeTotalCents)}</b>
        </div>
      )}

      <div className="record-card">
        <div className="mode-tabs">
          {MODES.map((t) => (
            <button
              key={t.key}
              type="button"
              className={`mode-tab${mode === t.key ? ' active' : ''}${t.key === 'income' ? ' income' : ''}`}
              onClick={() => switchMode(t.key)}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="amount-row">
          <span className="currency">¥</span>
          <input
            ref={amountRef}
            className="amount-input"
            type="text"
            inputMode="decimal"
            placeholder="0.00"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && handleSave()}
            autoFocus
          />
        </div>

        <div className="form-row">
          <label className="form-label">分类</label>
          <div className="form-controls category-selects">
            <select value={topId} onChange={(e) => {
              setTopId(Number(e.target.value));
              setSubId('');
            }}>
              {topCategories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
            <select value={subId} onChange={(e) => setSubId(e.target.value)}>
              <option value="">请选择小类</option>
              {subCategories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="form-row">
          <label className="form-label">日期</label>
          <div className="form-controls">
            <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </div>
        </div>

        <div className="form-row">
          <label className="form-label">
            {mode === 'income' ? '到账方式' : '支付方式'}
          </label>
          <div className="form-controls payment-chips">
            {PAYMENT_METHODS.map((m) => (
              <button
                key={m}
                type="button"
                className={`chip${payment === m ? ' active' : ''}`}
                onClick={() => setPayment(m)}
              >
                {m}
              </button>
            ))}
          </div>
        </div>

        <div className="form-row">
          <label className="form-label">备注</label>
          <div className="form-controls">
            <input
              type="text"
              className="note-input"
              placeholder="选填，如：和同事聚餐"
              value={note}
              maxLength={100}
              onChange={(e) => setNote(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleSave()}
            />
          </div>
        </div>

        {error && <div className="form-error">{error}</div>}

        <button className="save-btn" onClick={handleSave} disabled={saving}>
          {saving ? '保存中…' : '保 存'}
        </button>
      </div>

      {toast && <div className="toast">{toast}</div>}
    </section>
  );
}

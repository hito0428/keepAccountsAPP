import { useEffect, useRef, useState } from 'react';

const PAYMENT_METHODS = ['现金', '微信', '支付宝', '银行卡', '其他'];

function todayStr() {
  const d = new Date();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${m}-${day}`;
}

// 去掉 Electron 报错里的技术前缀，只留下人能看懂的提示
function cleanError(err) {
  return String(err?.message || '未知错误').replace(/^Error invoking remote method '[^']+': (Error: )?/, '');
}

export default function RecordPage() {
  const [categories, setCategories] = useState([]);
  const [amount, setAmount] = useState('');
  const [topId, setTopId] = useState('');
  const [subId, setSubId] = useState('');
  const [date, setDate] = useState(todayStr());
  const [payment, setPayment] = useState('微信');
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const [toast, setToast] = useState('');
  const [summary, setSummary] = useState({ count: 0, totalCents: 0 });
  const [saving, setSaving] = useState(false);
  const amountRef = useRef(null);

  useEffect(() => {
    window.heimaAPI
      .getCategories()
      .then((cats) => {
        setCategories(cats);
        const first = cats.find((c) => c.parent_id === null);
        if (first) setTopId(first.id);
      })
      .catch((err) => setError('分类加载失败：' + cleanError(err)));
    refreshSummary();
  }, []);

  const refreshSummary = () => {
    window.heimaAPI
      .getTodaySummary()
      .then((s) => setSummary(s))
      .catch(() => {});
  };

  const topCategories = categories.filter((c) => c.parent_id === null);
  const subCategories = categories.filter((c) => c.parent_id === topId);

  const handleTopChange = (id) => {
    setTopId(Number(id));
    setSubId('');
  };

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
      const result = await window.heimaAPI.addExpense({
        amountCents: Math.round(amt * 100),
        categoryId: Number(subId),
        date,
        note: note.trim(),
        paymentMethod: payment,
      });
      if (result?.ok) {
        setToast(`已保存 ¥${amt.toFixed(2)}`);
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
        <p className="page-desc">记录今天的花销</p>
      </header>

      {summary.count > 0 && (
        <div className="today-summary">
          今天已记 <b>{summary.count}</b> 笔，共 <b>¥{(summary.totalCents / 100).toFixed(2)}</b>
        </div>
      )}

      <div className="record-card">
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
            <select value={topId} onChange={(e) => handleTopChange(e.target.value)}>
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
          <label className="form-label">支付方式</label>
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

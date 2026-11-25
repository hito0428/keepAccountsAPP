import { useEffect, useMemo, useState } from 'react';
import { cleanError, fmtYuan, PAYMENT_METHODS, shortDate } from '../../utils.js';

export default function BillsPage() {
  const [categories, setCategories] = useState([]);
  const [expenses, setExpenses] = useState([]);
  const [months, setMonths] = useState([]);
  const [month, setMonth] = useState(''); // '' = 全部月份
  const [catFilter, setCatFilter] = useState(''); // '' = 全部分类
  const [keyword, setKeyword] = useState('');
  const [editing, setEditing] = useState(null); // 正在编辑的记录表单
  const [deleteTarget, setDeleteTarget] = useState(null); // 待删除确认的记录
  const [error, setError] = useState('');
  const [toast, setToast] = useState('');
  const [tick, setTick] = useState(0); // 手动刷新计数器

  // 初始化：分类 + 有记录的月份
  useEffect(() => {
    window.heimaAPI
      .getCategories()
      .then(setCategories)
      .catch((e) => setError('分类加载失败：' + cleanError(e)));
    window.heimaAPI
      .getMonths()
      .then((ms) => {
        setMonths(ms);
        if (ms.length) setMonth(ms[0]); // 默认显示最近一个月
      })
      .catch(() => {});
  }, []);

  // 筛选条件变化时拉取账单（搜索带 200ms 防抖）
  useEffect(() => {
    const t = setTimeout(() => {
      window.heimaAPI
        .getExpenses({
          month: month || null,
          categoryId: catFilter ? Number(catFilter) : null,
          keyword: keyword.trim() || null,
        })
        .then(setExpenses)
        .catch((e) => setError('账单加载失败：' + cleanError(e)));
    }, 200);
    return () => clearTimeout(t);
  }, [month, catFilter, keyword, tick]);

  const topCategories = categories.filter((c) => c.parent_id === null);
  const totalCents = useMemo(() => expenses.reduce((s, e) => s + e.amount_cents, 0), [expenses]);
  const refresh = () => setTick((t) => t + 1);
  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 2500);
  };

  const startEdit = (e) => {
    setError('');
    setEditing({
      id: e.id,
      amount: (e.amount_cents / 100).toFixed(2),
      topId: e.top_id,
      subId: e.category_id,
      date: e.date,
      payment: e.payment_method,
      note: e.note,
    });
  };

  const saveEdit = async () => {
    setError('');
    const trimmed = String(editing.amount).trim();
    if (!trimmed || !/^\d+(\.\d{1,2})?$/.test(trimmed) || Number(trimmed) <= 0) {
      setError('请输入正确的金额（大于 0，最多两位小数）');
      return;
    }
    if (!editing.subId) {
      setError('请选择二级分类');
      return;
    }
    try {
      await window.heimaAPI.updateExpense({
        id: editing.id,
        amountCents: Math.round(Number(trimmed) * 100),
        categoryId: Number(editing.subId),
        date: editing.date,
        note: editing.note.trim(),
        paymentMethod: editing.payment,
      });
      setEditing(null);
      showToast('已更新');
      refresh();
    } catch (err) {
      setError('更新失败：' + cleanError(err));
    }
  };

  const doDelete = async () => {
    setError('');
    try {
      await window.heimaAPI.deleteExpense(deleteTarget.id);
      setDeleteTarget(null);
      showToast('已删除');
      refresh();
    } catch (err) {
      setError('删除失败：' + cleanError(err));
      setDeleteTarget(null);
    }
  };

  return (
    <section>
      <header className="page-header">
        <h1>账单</h1>
        <p className="page-desc">查看、筛选、编辑每一笔支出</p>
      </header>

      <div className="bills-toolbar">
        <select value={month} onChange={(e) => setMonth(e.target.value)}>
          <option value="">全部月份</option>
          {months.map((m) => (
            <option key={m} value={m}>
              {m}
            </option>
          ))}
        </select>
        <select value={catFilter} onChange={(e) => setCatFilter(e.target.value)}>
          <option value="">全部分类</option>
          {topCategories.map((t) => (
            <optgroup key={t.id} label={t.name}>
              {categories
                .filter((c) => c.parent_id === t.id)
                .map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
            </optgroup>
          ))}
        </select>
        <input
          className="search-input"
          type="text"
          placeholder="搜索备注、分类、金额…"
          value={keyword}
          onChange={(e) => setKeyword(e.target.value)}
        />
      </div>

      <div className="bills-summary">
        共 <b>{expenses.length}</b> 笔 · 合计 <b>{fmtYuan(totalCents)}</b>
      </div>

      {error && <div className="form-error">{error}</div>}

      <div className="bills-card">
        <div className="bills-head">
          <span>日期</span>
          <span>分类</span>
          <span>备注</span>
          <span>支付</span>
          <span className="ta-right">金额</span>
          <span className="ta-center">操作</span>
        </div>

        {expenses.length === 0 && <div className="bills-empty">这个筛选条件下还没有记录</div>}

        {expenses.map((e) =>
          editing && editing.id === e.id ? (
            <div className="edit-panel" key={e.id}>
              <div className="edit-line">
                <span className="edit-yuan">¥</span>
                <input
                  className="edit-amount"
                  type="text"
                  inputMode="decimal"
                  value={editing.amount}
                  onChange={(ev) => setEditing({ ...editing, amount: ev.target.value })}
                />
              </div>
              <div className="edit-line">
                <select
                  value={editing.topId}
                  onChange={(ev) =>
                    setEditing({ ...editing, topId: Number(ev.target.value), subId: '' })
                  }
                >
                  {topCategories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
                <select
                  value={editing.subId}
                  onChange={(ev) => setEditing({ ...editing, subId: ev.target.value })}
                >
                  <option value="">请选择小类</option>
                  {categories
                    .filter((c) => c.parent_id === editing.topId)
                    .map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                </select>
                <input
                  type="date"
                  value={editing.date}
                  onChange={(ev) => setEditing({ ...editing, date: ev.target.value })}
                />
                <select
                  value={editing.payment}
                  onChange={(ev) => setEditing({ ...editing, payment: ev.target.value })}
                >
                  {PAYMENT_METHODS.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
              </div>
              <div className="edit-line">
                <input
                  className="edit-note"
                  type="text"
                  placeholder="备注（选填）"
                  maxLength={100}
                  value={editing.note}
                  onChange={(ev) => setEditing({ ...editing, note: ev.target.value })}
                />
                <button className="btn-primary" onClick={saveEdit}>
                  保存
                </button>
                <button className="btn-plain" onClick={() => setEditing(null)}>
                  取消
                </button>
              </div>
            </div>
          ) : (
            <div className="bill-row" key={e.id}>
              <span className="bill-date">{shortDate(e.date)}</span>
              <span>
                <span className="cat-badge">
                  {e.top_name} · {e.sub_name}
                </span>
              </span>
              <span className="bill-note" title={e.note}>
                {e.note || '—'}
              </span>
              <span className="bill-pay">{e.payment_method}</span>
              <span className="bill-amount ta-right">{fmtYuan(e.amount_cents)}</span>
              <span className="ta-center">
                <button className="link-btn" onClick={() => startEdit(e)}>
                  编辑
                </button>
                <button className="link-btn danger" onClick={() => setDeleteTarget(e)}>
                  删除
                </button>
              </span>
            </div>
          )
        )}
      </div>

      {deleteTarget && (
        <div className="modal-mask" onClick={() => setDeleteTarget(null)}>
          <div className="modal-card" onClick={(ev) => ev.stopPropagation()}>
            <h3>删除这笔记录？</h3>
            <p className="modal-desc">
              {deleteTarget.date} · {deleteTarget.top_name} · {deleteTarget.sub_name} ·{' '}
              {fmtYuan(deleteTarget.amount_cents)}
            </p>
            <p className="modal-warn">删除后不可恢复</p>
            <div className="modal-actions">
              <button className="btn-plain" onClick={() => setDeleteTarget(null)}>
                取消
              </button>
              <button className="btn-danger" onClick={doDelete}>
                删除
              </button>
            </div>
          </div>
        </div>
      )}

      {toast && <div className="toast">{toast}</div>}
    </section>
  );
}

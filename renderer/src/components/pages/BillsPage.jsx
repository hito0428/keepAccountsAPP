import { useEffect, useMemo, useState } from 'react';
import { cleanError, fmtYuan, PAYMENT_METHODS, shortDate } from '../../utils.js';

// 账单页面：查看、筛选、搜索、编辑、删除每一笔收支记录
// 布局：顶部筛选工具条 → 中间一行当前结果的笔数和收支合计 → 下方逐条列出记录

export default function BillsPage() {
  const [categories, setCategories] = useState([]);
  const [records, setRecords] = useState([]);
  const [months, setMonths] = useState([]);
  const [month, setMonth] = useState(''); // '' = 全部月份
  const [catFilter, setCatFilter] = useState(''); // '' = 全部分类
  const [typeFilter, setTypeFilter] = useState('all'); // all / expense / income
  const [keyword, setKeyword] = useState('');
  const [editing, setEditing] = useState(null); // 正在编辑的记录表单
  const [deleteTarget, setDeleteTarget] = useState(null); // 待删除确认的记录
  const [error, setError] = useState('');
  const [toast, setToast] = useState('');
  const [tick, setTick] = useState(0); // 手动刷新计数器

  // 初始化：拉取全部分类（供筛选下拉框用）+ 有记录的月份列表，默认显示最近一个月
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

  // 筛选条件一变就重新拉账单。搜索框带 200ms 防抖：打字停手 0.2 秒才真正查询，
  // 避免每敲一个字就查一次库；旧的定时器会被取消（return 里的清理），保证只查最后一次
  useEffect(() => {
    const t = setTimeout(() => {
      window.heimaAPI
        .getRecords({
          month: month || null,
          categoryId: catFilter ? Number(catFilter) : null,
          type: typeFilter === 'all' ? null : typeFilter,
          keyword: keyword.trim() || null,
        })
        .then(setRecords)
        .catch((e) => setError('账单加载失败：' + cleanError(e)));
    }, 200);
    return () => clearTimeout(t);
  }, [month, catFilter, typeFilter, keyword, tick]);

  const topCategories = categories.filter((c) => c.parent_id === null && c.type === 'expense');
  const topIncomeCategories = categories.filter((c) => c.parent_id === null && c.type === 'income');
  // 当前筛选结果里的支出合计 / 收入合计（useMemo：只有记录变化时才重新计算，避免每次界面刷新都重算）
  const expTotal = useMemo(
    () => records.filter((e) => e.type === 'expense').reduce((s, e) => s + e.amount_cents, 0),
    [records]
  );
  const incTotal = useMemo(
    () => records.filter((e) => e.type === 'income').reduce((s, e) => s + e.amount_cents, 0),
    [records]
  );
  // 手动刷新：给"刷新计数器"加 1，上面的拉取效果依赖它，一变就会重新拉账单
  const refresh = () => setTick((t) => t + 1);
  // 右下角提示，2.5 秒后自动消失
  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 2500);
  };

  // 点"编辑"：把这条记录的当前内容原样装进编辑表单（金额从"分"换回"元"显示）
  const startEdit = (e) => {
    setError('');
    setEditing({
      id: e.id,
      type: e.type,
      amount: (e.amount_cents / 100).toFixed(2),
      topId: e.top_id,
      subId: e.category_id,
      date: e.date,
      payment: e.payment_method,
      note: e.note,
    });
  };

  // 编辑时切换支出/收入：换成新类型下的第一个大类，并清空小类（两套分类不通用）
  const switchEditType = (nt) => {
    const first = categories.find((c) => c.parent_id === null && c.type === nt);
    setEditing({ ...editing, type: nt, topId: first ? first.id : '', subId: '' });
  };

  // 保存编辑：同样先做金额与分类检查，再把"元"换成"分"提交；成功后关闭编辑面板并刷新列表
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
      await window.heimaAPI.updateRecord({
        id: editing.id,
        type: editing.type,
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

  // 删除记录（确认框点"删除"后执行），成功后刷新列表
  const doDelete = async () => {
    setError('');
    try {
      await window.heimaAPI.deleteRecord(deleteTarget.id);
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
        <p className="page-desc">查看、筛选、编辑每一笔收支</p>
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
        <select value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)}>
          <option value="all">全部类型</option>
          <option value="expense">仅支出</option>
          <option value="income">仅收入</option>
        </select>
        <select value={catFilter} onChange={(e) => setCatFilter(e.target.value)}>
          <option value="">全部分类</option>
          {topCategories.map((t) => (
            <optgroup key={t.id} label={`支出 · ${t.name}`}>
              {categories
                .filter((c) => c.parent_id === t.id)
                .map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
            </optgroup>
          ))}
          {topIncomeCategories.map((t) => (
            <optgroup key={t.id} label={`收入 · ${t.name}`}>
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
        共 <b>{records.length}</b> 笔 · 支出 <b>{fmtYuan(expTotal)}</b> · 收入{' '}
        <b className="sum-income">{fmtYuan(incTotal)}</b>
      </div>

      {error && <div className="form-error">{error}</div>}

      <div className="bills-card">
        <div className="bills-head">
          <span>日期</span>
          <span>分类</span>
          <span>备注</span>
          <span>方式</span>
          <span className="ta-right">金额</span>
          <span className="ta-center">操作</span>
        </div>

        {records.length === 0 && <div className="bills-empty">这个筛选条件下还没有记录</div>}

        {records.map((e) =>
          // 正在编辑的这条：展开成编辑面板（三行：类型+金额 / 分类+日期+方式 / 备注+按钮）
          editing && editing.id === e.id ? (
            <div className="edit-panel" key={e.id}>
              <div className="edit-line">
                <select
                  value={editing.type}
                  onChange={(ev) => switchEditType(ev.target.value)}
                >
                  <option value="expense">支出</option>
                  <option value="income">收入</option>
                </select>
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
                  {categories
                    .filter((c) => c.parent_id === null && c.type === editing.type)
                    .map((c) => (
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
                <span className={`cat-badge${e.type === 'income' ? ' income' : ''}`}>
                  {e.top_name} · {e.sub_name}
                </span>
              </span>
              <span className="bill-note" title={e.note}>
                {e.note || '—'}
              </span>
              <span className="bill-pay">{e.payment_method}</span>
              <span className={`bill-amount ta-right${e.type === 'income' ? ' amount-income' : ''}`}>
                {e.type === 'income' ? '+' : ''}
                {fmtYuan(e.amount_cents)}
              </span>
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
              {deleteTarget.date} · {deleteTarget.type === 'income' ? '收入' : '支出'} ·{' '}
              {deleteTarget.top_name} · {deleteTarget.sub_name} ·{' '}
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

import { useEffect, useState } from 'react';
import { cleanError } from '../../utils.js';

// 设置页面：分类管理 + 数据备份
// 分类规则：预置分类（带 🔒 标记）不可改不可删；自建分类可增、改、删；已有记录的分类不能删

const TYPES = [
  { key: 'expense', label: '支出分类' },
  { key: 'income', label: '收入分类' },
];

export default function SettingsPage() {
  const [categories, setCategories] = useState([]);
  const [dataPath, setDataPath] = useState('');
  const [addType, setAddType] = useState('expense');
  const [topId, setTopId] = useState('');
  const [newName, setNewName] = useState('');
  const [topType, setTopType] = useState('expense');
  const [topName, setTopName] = useState('');
  // editing = 正在改名的分类（弹出行内输入框）；deleteTarget = 等待确认删除的分类（弹确认框）
  const [editing, setEditing] = useState(null); // { id, name }
  const [deleteTarget, setDeleteTarget] = useState(null); // { id, name }
  const [error, setError] = useState('');
  const [toast, setToast] = useState('');

  // 右下角弹出提示，3 秒后自动消失
  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 3000);
  };

  // 拉取全部分类并默认选中第一个支出大类；每次增删改成功后都会重新调用刷新列表
  const loadCategories = () => {
    window.heimaAPI
      .getCategories()
      .then((cats) => {
        setCategories(cats);
        const first = cats.find((c) => c.parent_id === null && c.type === addType);
        if (first) setTopId(first.id);
      })
      .catch((e) => setError('分类加载失败：' + cleanError(e)));
  };

  // 进入页面时：加载分类 + 读取数据文件保存位置显示在页面上
  useEffect(() => {
    loadCategories();
    window.heimaAPI.getDataPath().then(setDataPath).catch(() => {});
  }, []);

  const topCategories = categories.filter(
    (c) => c.parent_id === null && c.type === addType
  );

  // 切换"新增小类"的收支类型：清空已输入的名字、重新选中该类型下第一个大类
  const switchAddType = (t) => {
    setAddType(t);
    setNewName('');
    const first = categories.find((c) => c.parent_id === null && c.type === t);
    setTopId(first ? first.id : '');
  };

  // 新增二级小类：名称非空检查后交给主程序；重复名、超长等错误由主程序把关并回传提示
  const handleAdd = async () => {
    setError('');
    const name = newName.trim();
    if (!name) {
      setError('请输入小类名称');
      return;
    }
    try {
      await window.heimaAPI.addCategory({ name, parentId: Number(topId) });
      setNewName('');
      showToast('已添加');
      loadCategories();
    } catch (err) {
      setError(cleanError(err));
    }
  };

  // 新增一级大类：除了名字，还要带上它属于支出还是收入（类型由上方下拉框选择）
  const handleAddTop = async () => {
    setError('');
    const name = topName.trim();
    if (!name) {
      setError('请输入大类名称');
      return;
    }
    try {
      await window.heimaAPI.addTopCategory({ name, type: topType });
      setTopName('');
      showToast('已添加大类');
      loadCategories();
    } catch (err) {
      setError(cleanError(err));
    }
  };

  // 改名（大小类共用）：预置分类的改名按钮根本不会出现（有 🔒 拦截），能走到这里的都是自建分类
  const handleRename = async () => {
    setError('');
    const name = editing.name.trim();
    if (!name) {
      setError('分类名称不能为空');
      return;
    }
    try {
      await window.heimaAPI.renameCategory({ id: editing.id, name });
      setEditing(null);
      showToast('已改名');
      loadCategories();
    } catch (err) {
      setError(cleanError(err));
    }
  };

  // 删除分类（点确认框里的"删除"后才执行）：主程序会拦下"已有记录的分类"并回传原因
  const handleDelete = async () => {
    setError('');
    try {
      await window.heimaAPI.deleteCategory(deleteTarget.id);
      setDeleteTarget(null);
      showToast('已删除');
      loadCategories();
    } catch (err) {
      setError(cleanError(err));
      setDeleteTarget(null);
    }
  };

  // 导出 CSV 备份：主程序弹出"另存为"对话框让用户选位置；没有记录或用户取消时给出对应提示
  const handleExport = async () => {
    setError('');
    try {
      const r = await window.heimaAPI.exportCsv();
      if (r.saved) showToast(`已导出 ${r.count} 条记录`);
      else if (r.reason === 'empty') showToast('还没有记录可导出');
    } catch (err) {
      setError(cleanError(err));
    }
  };

  // 在资源管理器里打开数据文件所在文件夹（方便手动备份/查看账本文件）
  const handleOpenFolder = async () => {
    try {
      await window.heimaAPI.openDataFolder();
    } catch (err) {
      setError(cleanError(err));
    }
  };

  return (
    <section>
      <header className="page-header">
        <h1>设置</h1>
        <p className="page-desc">分类管理、数据备份</p>
      </header>

      {error && <div className="form-error">{error}</div>}

      <div className="settings-card">
        <h3 className="settings-title">数据备份</h3>
        <p className="settings-desc">
          所有数据只保存在本机。重装系统或换电脑前，建议先导出备份。备份文件可用 Excel / WPS 直接打开。
        </p>
        <div className="data-path-row">
          <span className="data-path" title={dataPath}>
            {dataPath || '读取中…'}
          </span>
        </div>
        <div className="settings-actions">
          <button className="btn-primary" onClick={handleExport}>
            导出 CSV 备份
          </button>
          <button className="btn-plain" onClick={handleOpenFolder}>
            打开数据所在文件夹
          </button>
        </div>
      </div>

      <div className="settings-card">
        <h3 className="settings-title">分类管理</h3>
        <p className="settings-desc">添加一级大类或二级小类；自建分类可改名、删除。预置分类带 🔒 标记，不可修改；已有记录的分类不能删除。</p>

        <div className="add-cat-row">
          <span className="add-row-label">新增大类</span>
          <select value={topType} onChange={(e) => setTopType(e.target.value)}>
            {TYPES.map((t) => (
              <option key={t.key} value={t.key}>
                {t.label}
              </option>
            ))}
          </select>
          <input
            className="cat-name-input"
            type="text"
            placeholder="新一级大类名称，如：宠物"
            maxLength={20}
            value={topName}
            onChange={(e) => setTopName(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && handleAddTop()}
          />
          <button className="btn-primary" onClick={handleAddTop}>
            添加大类
          </button>
        </div>

        <div className="add-cat-row">
          <span className="add-row-label">新增小类</span>
          <select value={addType} onChange={(e) => switchAddType(e.target.value)}>
            {TYPES.map((t) => (
              <option key={t.key} value={t.key}>
                {t.label}
              </option>
            ))}
          </select>
          <select value={topId} onChange={(e) => setTopId(Number(e.target.value))}>
            {topCategories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
          <input
            className="cat-name-input"
            type="text"
            placeholder="新小类名称，如：宵夜加餐"
            maxLength={20}
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && handleAdd()}
          />
          <button className="btn-primary" onClick={handleAdd}>
            添加
          </button>
        </div>

        <div className="cat-groups">
          {TYPES.map((t) => (
            <div className="cat-type-section" key={t.key}>
              <h4 className="cat-type-title">{t.label}</h4>
              {categories
                .filter((c) => c.parent_id === null && c.type === t.key)
                .map((top) => (
                  <div className="cat-group" key={top.id}>
                    {editing && editing.id === top.id ? (
                      <span className="cat-chip editing">
                        <input
                          autoFocus
                          value={editing.name}
                          maxLength={20}
                          onChange={(e) => setEditing({ ...editing, name: e.target.value })}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') handleRename();
                            if (e.key === 'Escape') setEditing(null);
                          }}
                        />
                        <button className="chip-mini ok" onClick={handleRename}>
                          确定
                        </button>
                        <button className="chip-mini" onClick={() => setEditing(null)}>
                          取消
                        </button>
                      </span>
                    ) : (
                      <span className="cat-group-name">
                        {top.name}
                        {/* 预置分类只显示 🔒；自建分类才有改名/删除按钮 */}
                        {top.is_builtin ? (
                          <span className="cat-lock" title="预置分类，不能修改">
                            🔒
                          </span>
                        ) : (
                          <>
                            <button
                              className="chip-mini"
                              title="改名"
                              onClick={() => setEditing({ id: top.id, name: top.name })}
                            >
                              ✎
                            </button>
                            <button
                              className="chip-mini danger"
                              title="删除"
                              onClick={() => setDeleteTarget({ id: top.id, name: top.name })}
                            >
                              ×
                            </button>
                          </>
                        )}
                      </span>
                    )}
                    <div className="cat-chips">
                      {categories
                        .filter((c) => c.parent_id === top.id)
                        .map((c) =>
                          editing && editing.id === c.id ? (
                            <span className="cat-chip editing" key={c.id}>
                              <input
                                autoFocus
                                value={editing.name}
                                maxLength={20}
                                onChange={(e) => setEditing({ ...editing, name: e.target.value })}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') handleRename();
                                  if (e.key === 'Escape') setEditing(null);
                                }}
                              />
                              <button className="chip-mini ok" onClick={handleRename}>
                                确定
                              </button>
                              <button className="chip-mini" onClick={() => setEditing(null)}>
                                取消
                              </button>
                            </span>
                          ) : (
                            <span className="cat-chip" key={c.id}>
                              {c.name}
                              {c.is_builtin ? (
                                <span className="cat-lock" title="预置分类，不能修改">
                                  🔒
                                </span>
                              ) : (
                                <>
                                  <button
                                    className="chip-mini"
                                    title="改名"
                                    onClick={() => setEditing({ id: c.id, name: c.name })}
                                  >
                                    ✎
                                  </button>
                                  <button
                                    className="chip-mini danger"
                                    title="删除"
                                    onClick={() => setDeleteTarget({ id: c.id, name: c.name })}
                                  >
                                    ×
                                  </button>
                                </>
                              )}
                            </span>
                          )
                        )}
                    </div>
                  </div>
                ))}
            </div>
          ))}
        </div>
      </div>

      {/* 删除确认框：点遮罩层或"取消"关闭；点"删除"才真正执行 */}
      {deleteTarget && (
        <div className="modal-mask" onClick={() => setDeleteTarget(null)}>
          <div className="modal-card" onClick={(ev) => ev.stopPropagation()}>
            <h3>删除分类？</h3>
            <p className="modal-desc">「{deleteTarget.name}」</p>
            <p className="modal-warn">删除后不可恢复（已有记录或小类的分类无法删除）</p>
            <div className="modal-actions">
              <button className="btn-plain" onClick={() => setDeleteTarget(null)}>
                取消
              </button>
              <button className="btn-danger" onClick={handleDelete}>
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

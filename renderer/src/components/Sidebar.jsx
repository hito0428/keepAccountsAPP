export default function Sidebar({ items, active, onChange }) {
  return (
    <aside className="sidebar">
      <div className="logo">
        <span className="logo-mark">📒</span>
        <span className="logo-text">记账APP</span>
      </div>
      <nav className="nav">
        {items.map((item) => (
          <button
            key={item.key}
            className={`nav-item${active === item.key ? ' active' : ''}`}
            onClick={() => onChange(item.key)}
          >
            {item.label}
          </button>
        ))}
      </nav>
      <div className="sidebar-footer">数据仅保存在本机</div>
    </aside>
  );
}

import { useEffect, useState } from 'react';
import Sidebar from './components/Sidebar.jsx';
import RecordPage from './components/pages/RecordPage.jsx';
import BillsPage from './components/pages/BillsPage.jsx';
import StatsPage from './components/pages/StatsPage.jsx';
import SnakePage from './components/pages/SnakePage.jsx';
import SettingsPage from './components/pages/SettingsPage.jsx';

const PAGES = [
  { key: 'record', label: '✏️ 记一笔', component: RecordPage },
  { key: 'bills', label: '📋 账单', component: BillsPage },
  { key: 'stats', label: '📊 统计', component: StatsPage },
  { key: 'snake', label: '🎮 贪吃蛇', component: SnakePage },
  { key: 'settings', label: '⚙️ 设置', component: SettingsPage },
];

export default function App() {
  const [activePage, setActivePage] = useState('record');

  // 验证「界面 ↔ 数据库」桥接是否正常
  useEffect(() => {
    window.heimaAPI
      .getCategories()
      .then((cats) => {
        const top = cats.filter((c) => c.parent_id === null).length;
        console.log(`[记账APP] 分类数据已就绪：${top} 个一级大类、${cats.length - top} 个二级小类`);
      })
      .catch((err) => console.error('[记账APP] 分类数据加载失败：', err));
  }, []);

  const CurrentPage = PAGES.find((p) => p.key === activePage).component;

  return (
    <div className="app">
      <Sidebar items={PAGES} active={activePage} onChange={setActivePage} />
      <main className="content">
        <CurrentPage />
      </main>
    </div>
  );
}

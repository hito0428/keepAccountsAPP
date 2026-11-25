// 界面逻辑：页面切换、数据库桥接验证
const navButtons = document.querySelectorAll('.nav-item');
const pages = document.querySelectorAll('.page');

function switchPage(name) {
  navButtons.forEach((b) => b.classList.toggle('active', b.dataset.page === name));
  pages.forEach((p) => p.classList.toggle('active', p.id === `page-${name}`));
}

navButtons.forEach((b) => b.addEventListener('click', () => switchPage(b.dataset.page)));

// 骨架阶段：验证「界面 ↔ 数据库」桥接是否正常
window.heimaAPI
  .getCategories()
  .then((cats) => {
    const top = cats.filter((c) => c.parent_id === null).length;
    const sub = cats.length - top;
    console.log(`[黑马记账] 分类数据已就绪：${top} 个一级大类、${sub} 个二级小类`);
  })
  .catch((err) => console.error('[黑马记账] 分类数据加载失败：', err));

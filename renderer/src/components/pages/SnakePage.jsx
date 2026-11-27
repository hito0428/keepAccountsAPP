import { useEffect, useRef, useState } from 'react';

const GRID = 20; // 20×20 方格棋盘
const START_LEN = 3; // 小蛇初始长度
const START_SPEED = 150; // 初始速度：每 150 毫秒走一格
const MIN_SPEED = 80; // 最快速度（吃得越多跑得越快）
const HIGH_KEY = 'snakeHighScore'; // 最高分保存在本地的钥匙
const RESTART_DELAY = 600; // 结束后 0.6 秒内按键不重开，防止按住方向键秒开新局

// 四个方向各自的位移
const DIRS = {
  up: { r: -1, c: 0 },
  down: { r: 1, c: 0 },
  left: { r: 0, c: -1 },
  right: { r: 0, c: 1 },
};
const OPPOSITE = { up: 'down', down: 'up', left: 'right', right: 'left' };

// 从「空格列表」里随机取一格当食物（棋盘占满时不会死循环）
function randomFood(snake) {
  const taken = new Set(snake.map((p) => p.r * GRID + p.c));
  const free = [];
  for (let i = 0; i < GRID * GRID; i++) {
    if (!taken.has(i)) free.push(i);
  }
  if (free.length === 0) return null;
  const i = free[Math.floor(Math.random() * free.length)];
  return { r: Math.floor(i / GRID), c: i % GRID };
}

// 一局新游戏的初始状态：蛇在中间，朝右，随机食物
function initialGame() {
  const snake = [
    { r: 10, c: 10 },
    { r: 10, c: 9 },
    { r: 10, c: 8 },
  ];
  return { snake, dir: 'right', food: randomFood(snake) };
}

// 本地存储读写加保护：万一被系统禁用/损坏，不影响 APP 使用
function loadHigh() {
  try {
    return Number(localStorage.getItem(HIGH_KEY)) || 0;
  } catch {
    return 0;
  }
}
function saveHigh(v) {
  try {
    localStorage.setItem(HIGH_KEY, String(v));
  } catch {
    /* 存不了就算了，不影响游戏 */
  }
}

export default function SnakePage() {
  // 游戏实时数据放 ref（键盘、计时器都能拿到最新值）；惰性初始化，只建一次
  const gameRef = useRef(null);
  if (!gameRef.current) gameRef.current = initialGame();
  const statusRef = useRef('ready'); // ready 准备 | playing 游戏中 | paused 暂停 | over 结束 | won 胜利
  const lastDirRef = useRef('right'); // 上一拍实际前进的方向（防 180° 掉头用）
  const pendingRef = useRef(null); // 每拍最多接受一次转向（防一拍内连按两次）
  const overAtRef = useRef(0); // 结束时刻（防止按住方向键瞬间重开）
  const highRef = useRef(loadHigh());

  const [view, setView] = useState({ ...gameRef.current, score: 0 });
  const [status, setStatus] = useState('ready');
  const [high, setHigh] = useState(highRef.current);

  const setStatusBoth = (s) => {
    statusRef.current = s;
    setStatus(s);
  };

  // 开始（或重新开始）一局
  const start = () => {
    gameRef.current = initialGame();
    lastDirRef.current = 'right';
    pendingRef.current = null;
    setView({ ...gameRef.current, score: 0 });
    setStatusBoth('playing');
  };

  // 转向：与「上一拍实际前进方向」比较，防掉头；每拍最多一次；暂停时忽略（避免盲转）
  const changeDir = (d) => {
    const s = statusRef.current;
    if (s === 'paused') return;
    if (s === 'ready') {
      start();
      if (d !== lastDirRef.current && d !== OPPOSITE[lastDirRef.current]) {
        pendingRef.current = d;
      }
      return;
    }
    if (s === 'over' || s === 'won') {
      // 结束后短时间内的按键不重开，给玩家看分数的时间
      if (Date.now() - overAtRef.current >= RESTART_DELAY) start();
      return;
    }
    if (d === OPPOSITE[lastDirRef.current]) return; // 原地掉头 → 忽略
    pendingRef.current = d;
  };

  // 暂停 / 继续；准备状态下按它等于开始
  const togglePause = () => {
    const s = statusRef.current;
    if (s === 'ready') start();
    else if (s === 'playing') setStatusBoth('paused');
    else if (s === 'paused') setStatusBoth('playing');
    else if (Date.now() - overAtRef.current >= RESTART_DELAY) start();
  };

  // 破纪录即时保存（含游玩中），中途切页也不丢
  const updateHigh = (v) => {
    if (v > highRef.current) {
      highRef.current = v;
      saveHigh(v);
      setHigh(v);
    }
  };

  // 键盘控制：方向键 / WASD 转向，空格暂停或开始
  useEffect(() => {
    const onKey = (e) => {
      if (e.repeat) return; // 忽略按住键的自动连发
      const tag = (e.target && e.target.tagName) || '';
      const interactive = ['BUTTON', 'A', 'INPUT', 'SELECT', 'TEXTAREA'].includes(tag);
      const dirMap = {
        ArrowUp: 'up',
        ArrowDown: 'down',
        ArrowLeft: 'left',
        ArrowRight: 'right',
        w: 'up',
        s: 'down',
        a: 'left',
        d: 'right',
        W: 'up',
        S: 'down',
        A: 'left',
        D: 'right',
      };
      if (dirMap[e.key]) {
        e.preventDefault(); // 防止方向键滚动页面
        changeDir(dirMap[e.key]);
        return;
      }
      if (e.key === ' ' || e.key === 'Enter') {
        // 焦点在按钮/输入框上时不拦截，保留原生点击（比如回车切页面）
        if (interactive) return;
        e.preventDefault();
        togglePause();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 切到别的窗口自动暂停，回来接着玩
  useEffect(() => {
    const onBlur = () => {
      if (statusRef.current === 'playing') setStatusBoth('paused');
    };
    window.addEventListener('blur', onBlur);
    return () => window.removeEventListener('blur', onBlur);
  }, []);

  // 游戏主循环：每 speed 毫秒前进一步；吃得越多速度越快
  const speed = Math.max(MIN_SPEED, START_SPEED - view.score * 4);
  useEffect(() => {
    if (status !== 'playing') return;
    const id = setInterval(() => {
      const g = gameRef.current;
      // 每拍应用一次排队的转向
      if (pendingRef.current) {
        g.dir = pendingRef.current;
        pendingRef.current = null;
      }
      lastDirRef.current = g.dir;
      const d = DIRS[g.dir];
      const head = g.snake[0];
      const next = { r: head.r + d.r, c: head.c + d.c };
      const hitWall = next.r < 0 || next.r >= GRID || next.c < 0 || next.c >= GRID;
      const eaten = next.r === g.food.r && next.c === g.food.c;
      // 没吃到食物时尾巴同一拍会离开尾格，允许进入（经典规则）
      const body = eaten ? g.snake : g.snake.slice(0, -1);
      const hitSelf = body.some((p) => p.r === next.r && p.c === next.c);
      if (hitWall || hitSelf) {
        updateHigh(g.snake.length - START_LEN);
        overAtRef.current = Date.now();
        setStatusBoth('over');
        return;
      }
      const newSnake = [next, ...g.snake];
      if (!eaten) {
        newSnake.pop();
      } else {
        g.food = randomFood(newSnake);
        const newScore = newSnake.length - START_LEN;
        updateHigh(newScore);
        if (newSnake.length >= GRID * GRID) {
          // 填满整个棋盘 = 通关胜利
          setView({ snake: newSnake, food: g.food, score: newScore });
          overAtRef.current = Date.now();
          setStatusBoth('won');
          return;
        }
      }
      g.snake = newSnake;
      setView({ snake: newSnake, food: g.food, score: newSnake.length - START_LEN });
    }, speed);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status, speed]);

  // 把蛇和食物画进 20×20 的格子棋盘
  const head = view.snake[0];
  const bodySet = new Set(view.snake.slice(1).map((p) => p.r * GRID + p.c));
  const foodIdx = view.food ? view.food.r * GRID + view.food.c : -1;
  const cells = [];
  for (let i = 0; i < GRID * GRID; i++) {
    let cls = 'snake-cell';
    if (i === head.r * GRID + head.c) cls += ' snake-head';
    else if (bodySet.has(i)) cls += ' snake';
    else if (i === foodIdx) cls += ' food';
    cells.push(<div key={i} className={cls} />);
  }

  const padIcon = status === 'playing' ? '⏸' : '▶';
  const padTitle = status === 'playing' ? '暂停' : '开始 / 继续';

  return (
    <section>
      <header className="page-header">
        <h1>🎮 贪吃蛇</h1>
        <p className="page-desc">
          经典贪吃蛇：方向键或 W A S D 控制小蛇，空格暂停；吃到食物变长，撞墙或撞到自己就结束
        </p>
      </header>

      <div className="snake-score-row">
        <span>
          本局得分：<b>{view.score}</b>
        </span>
        <span>
          最高分：<b>{high}</b>
        </span>
      </div>

      <div className="snake-layout">
        <div className="snake-board-wrap">
          <div className="snake-board">{cells}</div>
          {status !== 'playing' && (
            <div className="snake-overlay">
              {status === 'ready' && (
                <>
                  <h3>准备开始</h3>
                  <p>
                    方向键 / W A S D 控制小蛇
                    <br />
                    空格键暂停或继续
                  </p>
                  <button className="btn-primary" onClick={start}>
                    开始游戏
                  </button>
                </>
              )}
              {status === 'paused' && (
                <>
                  <h3>已暂停</h3>
                  <p>按空格键或点击「继续」接着玩</p>
                  <button className="btn-primary" onClick={() => setStatusBoth('playing')}>
                    继续
                  </button>
                </>
              )}
              {status === 'over' && (
                <>
                  <h3>游戏结束</h3>
                  <p>
                    本局得分：{view.score}
                    <br />
                    最高分：{high}
                  </p>
                  <button className="btn-primary" onClick={start}>
                    再来一局
                  </button>
                </>
              )}
              {status === 'won' && (
                <>
                  <h3>🎉 你赢了！</h3>
                  <p>
                    小蛇填满了整个棋盘！
                    <br />
                    本局得分：{view.score}
                  </p>
                  <button className="btn-primary" onClick={start}>
                    再来一局
                  </button>
                </>
              )}
            </div>
          )}
        </div>

        <div className="snake-side">
          <div className="snake-pad">
            <span />
            <button className="pad-btn" title="向上" onClick={() => changeDir('up')}>
              ▲
            </button>
            <span />
            <button className="pad-btn" title="向左" onClick={() => changeDir('left')}>
              ◀
            </button>
            <button className="pad-btn main" title={padTitle} onClick={togglePause}>
              {padIcon}
            </button>
            <button className="pad-btn" title="向右" onClick={() => changeDir('right')}>
              ▶
            </button>
            <span />
            <button className="pad-btn" title="向下" onClick={() => changeDir('down')}>
              ▼
            </button>
            <span />
          </div>
          <p className="pad-hint">
            屏幕按钮：点击转向，鼠标也能玩
            <br />
            中间按钮：开始 / 暂停 / 继续
          </p>
        </div>
      </div>
    </section>
  );
}

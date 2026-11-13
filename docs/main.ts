import hljs from 'highlight.js/lib/core';
import typescript from 'highlight.js/lib/languages/typescript';
import bash from 'highlight.js/lib/languages/bash';
import 'highlight.js/styles/github.css';

import './style.css';

hljs.registerLanguage('typescript', typescript);
hljs.registerLanguage('bash', bash);

// ===================== SIDEBAR FOLDERS =====================
document.querySelectorAll<HTMLButtonElement>('.nav-folder').forEach((btn) => {
  btn.addEventListener('click', () => {
    const group = btn.parentElement!;
    group.classList.toggle('open');
    // expand parent group when opening a folder
    if (group.classList.contains('open')) {
      group.querySelectorAll<HTMLElement>('.nav-group').forEach((g) => g.classList.add('open'));
    }
  });
});

// ===================== SIDEBAR SEARCH =====================
const searchInput = document.getElementById('search') as HTMLInputElement;
searchInput.addEventListener('input', () => {
  const q = searchInput.value.trim().toLowerCase();
  const tree = document.getElementById('nav-tree')!;

  if (!q) {
    // Show all
    tree.querySelectorAll('.nav-item, .nav-group, .nav-fn, .nav-label, .nav-divider, .nav-folder').forEach((el) => {
      (el as HTMLElement).style.display = '';
    });
    // Re-collapse groups
    tree.querySelectorAll('.nav-group').forEach((g) => g.classList.remove('open'));
    return;
  }

  // Hide everything first
  tree.querySelectorAll('.nav-item, .nav-group, .nav-fn, .nav-label, .nav-divider').forEach((el) => {
    (el as HTMLElement).style.display = 'none';
  });
  tree.querySelectorAll<HTMLElement>('.nav-folder').forEach((el) => { el.style.display = 'none'; });

  // Show matching items and their parents
  tree.querySelectorAll<HTMLElement>('.nav-page, .nav-fn').forEach((el) => {
    const text = (el.dataset.search || el.textContent || '').toLowerCase();
    if (text.includes(q)) {
      el.style.display = '';
      // Show parent group
      const group = el.closest('.nav-group');
      if (group) {
        group.style.display = '';
        group.classList.add('open');
        const folder = group.querySelector<HTMLElement>('.nav-folder');
        if (folder) folder.style.display = '';
        // Show labels in between
        group.querySelectorAll<HTMLElement>('.nav-label').forEach((l) => { l.style.display = ''; });
      }
      // Show dividers before visible elements
      const prevDivider = el.parentElement?.previousElementSibling;
      if (prevDivider?.classList.contains('nav-divider')) {
        (prevDivider as HTMLElement).style.display = '';
      }
    }
  });
});

// ===================== PAGE ROUTER =====================
// 每个组件页面拆成独立目录维护：
//   组件  → components/<name>/index.html + demo.ts
//   guide → pages/guide.html
// 切页时按 hash fetch 对应 HTML 片段到 #page-host，再动态 import demo。
const host = document.getElementById('page-host')!;
let activePage = '';
let navigation = 0;
let pageRequest: AbortController | undefined;
let activeDispose: (() => void) | null = null;

/** 组件页名 → 片段路径。guide / utils 等非组件页单独映射。 */
function pageUrl(name: string): string {
  if (name === 'guide') return './pages/guide.html';
  return `./components/${name}/index.html`;
}

/** 仅加载实际提供演示模块的页面；API 文档页可以没有演示。 */
const demoModules = import.meta.glob('./components/*/demo.ts');
function hasDemo(name: string): boolean {
  return `./components/${name}/demo.ts` in demoModules;
}

async function showPage(name: string) {
  if (name === activePage) return;
  activePage = name;
  const ticket = ++navigation;
  pageRequest?.abort();
  const request = new AbortController();
  pageRequest = request;
  const current = () => ticket === navigation;

  // 卸载上一页的演示（若有 dispose 钩子）
  if (activeDispose) { activeDispose(); activeDispose = null; }

  // Highlight sidebar nav
  document.querySelectorAll('.nav-page').forEach((a) => {
    a.classList.toggle('active', (a as HTMLElement).dataset.page === name);
  });

  // Fetch + 注入片段
  try {
    const res = await fetch(pageUrl(name), { signal: request.signal });
    const html = await res.text();
    if (!current()) return;
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    host.innerHTML = html;
  } catch (error) {
    if (!current()) return;
    activePage = '';
    host.replaceChildren();
    const message = document.createElement('p');
    message.textContent = `页面加载失败：${name} (${String(error)})`;
    host.append(message);
    return;
  }

  // Syntax highlight code blocks on the newly active page
  host.querySelectorAll('pre code').forEach((el) => hljs.highlightElement(el as HTMLElement));

  // Notify listeners that page content is ready (e.g. fn-scroll anchor)
  host.dispatchEvent(new Event('page-loaded'));

  // Lazy-init demo
  if (hasDemo(name)) {
    try {
      const mod = await import(`./components/${name}/demo.ts`);
      if (!current()) return;
      const pageEl = host.querySelector('.page');
      const canvas = pageEl?.querySelector('canvas') as HTMLCanvasElement | null;
      const ctrl = pageEl?.querySelector('.demo-ctrl') as HTMLElement | null;
      if (canvas && ctrl) {
        const maybeDispose = mod.initDemo(canvas, ctrl);
        if (typeof maybeDispose === 'function') {
          if (current()) activeDispose = maybeDispose;
          else maybeDispose();
        }
      }
    } catch (err) {
      console.error(`demo load failed: ${name}`, err);
    }
  }
}

function navigateTo(name: string) {
  window.location.hash = name;
}

// Bind sidebar nav clicks
document.querySelectorAll('.nav-page').forEach((a) => {
  a.addEventListener('click', (e) => {
    e.preventDefault();
    navigateTo((a as HTMLElement).dataset.page!);
  });
});

// Bind sidebar fn clicks → navigate to utils page & scroll to anchor
document.querySelectorAll('.nav-fn').forEach((fn) => {
  fn.addEventListener('click', () => {
    const fnName = (fn as HTMLElement).dataset.search;
    if (!fnName) return;
    const anchor = `fn-${fnName}`;
    // If already on utils page, just scroll
    if (activePage === 'utils') {
      const el = document.getElementById(anchor);
      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    } else {
      // Navigate to utils first, then scroll after page loads
      navigateTo('utils');
      const scrollAfterLoad = () => {
        const el = document.getElementById(anchor);
        if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        host.removeEventListener('page-loaded', scrollAfterLoad);
      };
      host.addEventListener('page-loaded', scrollAfterLoad);
    }
  });
});

// Bind hash change
window.addEventListener('hashchange', () => {
  showPage(getPageFromHash());
});

function getPageFromHash(): string {
  const h = window.location.hash.replace('#', '');
  return h || 'guide';
}

// ===================== INIT =====================
// Expand all nav groups by default
document.querySelectorAll('.nav-group').forEach((g) => g.classList.add('open'));

// Show initial page
showPage(getPageFromHash());

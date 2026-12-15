const COLLAPSE_THRESHOLD_PX = 290;

const state = {
  playbook: null,
  activeTab: 'all',
  query: '',
};

let toastTimer = null;
let scrollObserver = null;

function normalizeVi(text) {
  return String(text ?? '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

function isSafeUrl(url, allowRelativeAssets = false) {
  if (typeof url !== 'string') return false;
  const trimmed = url.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('#')) return trimmed.length > 1;
  if (allowRelativeAssets && trimmed.startsWith('./assets/')) {
    return !trimmed.includes('..') && trimmed.length > './assets/'.length;
  }
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function isVideoMedia(item) {
  if (item.mediaType === 'video') return true;
  if (item.mediaType === 'image') return false;
  return /\.(mp4|webm|mov|m4v)(\?.*)?$/i.test(item.src || '');
}

function el(tag, className, textContent) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (textContent !== undefined && textContent !== null) {
    node.textContent = textContent;
  }
  return node;
}

function showToast(message) {
  const toast = document.getElementById('toast');
  if (!toast) return;
  toast.textContent = message;
  toast.classList.add('show');
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toast.classList.remove('show');
  }, 2200);
}

async function copyText(text, button, doneLabel, toastMsg) {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
    } else {
      const area = document.createElement('textarea');
      area.value = text;
      area.style.position = 'fixed';
      area.style.opacity = '0';
      document.body.appendChild(area);
      area.select();
      document.execCommand('copy');
      area.remove();
    }
    if (button) {
      const prev = button.dataset.origLabel || button.textContent;
      button.dataset.origLabel = prev;
      button.textContent = doneLabel;
      button.classList.add('done');
      setTimeout(() => {
        button.textContent = prev;
        button.classList.remove('done');
      }, 1800);
    }
    showToast(toastMsg);
  } catch {
    showToast('Không thể copy tự động — hãy chọn chữ để copy.');
  }
}

async function imageToPngBlob(imgEl) {
  if (!imgEl.complete || imgEl.naturalWidth === 0) {
    await new Promise((resolve, reject) => {
      imgEl.addEventListener('load', resolve, { once: true });
      imgEl.addEventListener('error', reject, { once: true });
    });
  }
  const width = imgEl.naturalWidth || imgEl.width || 800;
  const height = imgEl.naturalHeight || imgEl.height || 450;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  ctx.drawImage(imgEl, 0, 0, width, height);

  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error('PNG conversion failed'));
    }, 'image/png');
  });
}

async function copyImageToClipboard(imgEl, cardEl, badgeEl) {
  const flashCopied = (label, toastMsg) => {
    cardEl.classList.add('copied');
    if (badgeEl) badgeEl.textContent = label;
    showToast(toastMsg);
    setTimeout(() => {
      cardEl.classList.remove('copied');
      if (badgeEl) badgeEl.textContent = 'Copy ảnh';
    }, 1800);
  };

  try {
    if (navigator.clipboard?.write && typeof ClipboardItem !== 'undefined') {
      const pngBlob = await imageToPngBlob(imgEl);
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': pngBlob })]);
      flashCopied('Đã copy ảnh ✓', 'Đã copy ảnh — nhấn Ctrl+V để dán ngay');
      return;
    }
    throw new Error('Clipboard image API unavailable');
  } catch {
    const absUrl = new URL(imgEl.getAttribute('src'), window.location.href).href;
    await copyText(absUrl, null, '', 'Đã copy link ảnh (trình duyệt không hỗ trợ copy ảnh trực tiếp)');
    flashCopied('Đã copy link', 'Đã copy link ảnh');
  }
}

function sortEntries(entries) {
  return [...entries].sort((a, b) => {
    if (Boolean(a.pinned) !== Boolean(b.pinned)) {
      return a.pinned ? -1 : 1;
    }
    return String(b.updatedAt ?? '').localeCompare(String(a.updatedAt ?? ''));
  });
}

function getTabMap() {
  const map = new Map();
  for (const tab of state.playbook?.tabs ?? []) {
    map.set(tab.id, tab);
  }
  return map;
}

function getFilteredEntries() {
  const entries = sortEntries(state.playbook?.entries ?? []);
  const normQuery = normalizeVi(state.query).trim();

  return entries.filter((entry) => {
    if (!normQuery && state.activeTab !== 'all' && entry.tab !== state.activeTab) {
      return false;
    }
    if (normQuery) {
      const parts = [
        entry.id,
        entry.tab,
        entry.title,
        entry.category,
        entry.summary,
        ...(entry.tags ?? []),
        ...(entry.steps ?? []).flatMap((s) => [
          s.title,
          s.description,
          ...(s.notes ?? []),
          ...(s.inputs ?? []).flatMap((i) => [i.label, i.caption, i.alt]),
          ...(s.prompts ?? []).flatMap((p) => [
            p.label,
            p.text,
            p.example?.label ?? '',
            p.example?.text ?? '',
          ]),
          ...(s.results ?? []).flatMap((r) => [r.label, r.caption, r.alt]),
        ]),
        ...(entry.prompts ?? []).flatMap((p) => [
          p.label,
          p.text,
          p.example?.label ?? '',
          p.example?.text ?? '',
        ]),
      ];
      if (!normalizeVi(parts.join(' ')).includes(normQuery)) return false;
    }
    return true;
  });
}

function syncUrlTab(tabId) {
  const url = new URL(window.location.href);
  if (tabId && tabId !== 'all') {
    url.searchParams.set('tab', tabId);
  } else {
    url.searchParams.delete('tab');
  }
  history.replaceState(null, '', url.pathname + url.search + url.hash);
}

function renderSiteChrome(playbook) {
  const site = playbook.site ?? {};
  const brand = site.brand || "Duy's Playbook";
  document.title = `${brand} — Kho Prompt & Quy Trình Làm Game`;

  document.getElementById('brand-name').textContent = brand;
  document.getElementById('brand-avatar').textContent = brand.trim().charAt(0).toUpperCase() || 'D';
  document.getElementById('hero-line-1').textContent = site.heroLine1 || 'KHO PROMPT &';
  document.getElementById('hero-line-2').textContent = site.heroLine2 || 'QUY TRÌNH LÀM GAME';
  document.getElementById('hero-subtitle').textContent = site.subtitle || '';
  document.getElementById('footer-note').textContent = site.footerNote || brand;

  const ghLinks = [
    document.getElementById('github-link'),
    document.getElementById('footer-github'),
  ];
  for (const link of ghLinks) {
    if (!link) continue;
    if (isSafeUrl(site.githubUrl)) {
      link.href = site.githubUrl;
      link.hidden = false;
    } else {
      link.hidden = true;
    }
  }
}

function renderTabBar() {
  const bar = document.getElementById('main-tabs');
  bar.replaceChildren();
  const tabs = state.playbook?.tabs ?? [];
  const entries = state.playbook?.entries ?? [];

  tabs.forEach((tab, idx) => {
    const count = entries.filter((e) => e.tab === tab.id).length;
    const isActive = !state.query.trim() && state.activeTab === tab.id;
    const btn = el('button', `main-tab${isActive ? ' active' : ''}`);
    btn.type = 'button';
    btn.role = 'tab';
    btn.setAttribute('aria-selected', String(isActive));
    btn.dataset.tab = tab.id;

    const left = el('span');
    left.style.display = 'inline-flex';
    left.style.alignItems = 'center';
    left.style.gap = '8px';
    left.appendChild(el('span', 'tab-num', String(idx + 1).padStart(2, '0')));
    left.appendChild(el('span', '', tab.label));

    btn.appendChild(left);
    btn.appendChild(el('span', 'tab-count', String(count)));

    btn.addEventListener('click', () => {
      state.activeTab = tab.id;
      if (state.query) {
        state.query = '';
        document.getElementById('search-input').value = '';
        document.getElementById('search-clear').hidden = true;
      }
      syncUrlTab(tab.id);
      renderTabBar();
      renderMain();
    });
    bar.appendChild(btn);
  });

  const allActive = !state.query.trim() && state.activeTab === 'all';
  const allBtn = el('button', `main-tab all-tab${allActive ? ' active' : ''}`);
  allBtn.type = 'button';
  allBtn.role = 'tab';
  allBtn.setAttribute('aria-selected', String(allActive));
  allBtn.dataset.tab = 'all';
  allBtn.appendChild(el('span', '', 'Tất cả'));
  allBtn.appendChild(el('span', 'tab-count', String(entries.length)));
  allBtn.addEventListener('click', () => {
    state.activeTab = 'all';
    syncUrlTab('all');
    renderTabBar();
    renderMain();
  });
  bar.appendChild(allBtn);
}

function renderTools(playbook, hideTools) {
  const section = document.getElementById('tools-section');
  const grid = document.getElementById('tools-grid');
  const tools = playbook.tools ?? [];

  if (hideTools || tools.length === 0) {
    section.hidden = true;
    return;
  }

  section.hidden = false;
  grid.replaceChildren();

  for (const tool of tools) {
    if (!isSafeUrl(tool.url)) continue;
    const isExternal = !tool.url.startsWith('#');
    const card = el('a', 'tool');
    card.href = tool.url;
    if (isExternal) {
      card.target = '_blank';
      card.rel = 'noopener noreferrer';
    }
    const top = el('div');
    top.appendChild(el('h3', '', tool.name));
    top.appendChild(el('p', '', tool.description));
    card.append(top, el('span', 'tool-link', `${tool.linkLabel} →`));
    grid.appendChild(card);
  }
}

function buildMediaGrid(items, fallbackAlt) {
  const valid = items.filter((item) => isSafeUrl(item.src, true));
  if (valid.length === 0) return null;

  const grid = el('div', `media-grid${valid.length === 1 ? ' single' : ''}`);

  for (const item of valid) {
    const isVideo = isVideoMedia(item);
    const figure = el('figure', `media-card${isVideo ? '' : ' clickable'}`);
    const frame = el('div', 'media-frame');

    if (isVideo) {
      const video = document.createElement('video');
      video.src = item.src;
      video.controls = true;
      video.playsInline = true;
      video.preload = 'metadata';
      frame.appendChild(video);
    } else {
      const img = document.createElement('img');
      if (/^https?:\/\//i.test(item.src)) {
        img.crossOrigin = 'anonymous';
      }
      img.src = item.src;
      img.alt = item.alt || item.label || item.caption || fallbackAlt;
      img.loading = 'lazy';
      frame.appendChild(img);

      const pill = el('span', 'copy-img-pill', 'Copy ảnh');
      frame.appendChild(pill);

      figure.tabIndex = 0;
      figure.setAttribute('role', 'button');
      figure.setAttribute('aria-label', `Nhấn để copy ảnh: ${item.label || item.caption || fallbackAlt}`);
      figure.title = 'Nhấn vào ảnh để copy nhanh';

      const triggerCopy = () => copyImageToClipboard(img, figure, pill);
      figure.addEventListener('click', triggerCopy);
      figure.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          triggerCopy();
        }
      });
    }

    figure.appendChild(frame);

    if (item.label || item.caption) {
      const cap = el('figcaption', 'media-cap');
      if (item.label) cap.appendChild(el('span', 'media-cap-title', item.label));
      if (item.caption) cap.appendChild(el('span', 'media-cap-sub', item.caption));
      figure.appendChild(cap);
    }

    grid.appendChild(figure);
  }

  return grid;
}

function buildPromptCard(prompt, { isExample = false } = {}) {
  const wrap = el('div', `prompt-wrap${isExample ? ' ask' : ''}`);
  const bar = el('div', 'prompt-bar');

  const labelText = isExample
    ? prompt.label || 'Ví dụ thực tế'
    : prompt.label || 'Prompt';
  bar.appendChild(el('span', 'prompt-label', labelText));

  const actions = el('div', 'actions');

  if (!isExample && prompt.actionLink && isSafeUrl(prompt.actionLink.url)) {
    const cta = el('a', 'action-cta', `${prompt.actionLink.label} →`);
    cta.href = prompt.actionLink.url;
    if (!prompt.actionLink.url.startsWith('#')) {
      cta.target = '_blank';
      cta.rel = 'noopener noreferrer';
    }
    actions.appendChild(cta);
  }

  const copyBtn = el(
    'button',
    isExample ? 'copy subtle' : 'copy',
    isExample ? 'Copy ví dụ' : 'Copy prompt'
  );
  copyBtn.type = 'button';
  copyBtn.addEventListener('click', () => {
    copyText(
      prompt.text,
      copyBtn,
      'Đã copy',
      isExample ? 'Đã copy ví dụ' : 'Đã copy prompt'
    );
  });
  actions.appendChild(copyBtn);

  bar.appendChild(actions);
  wrap.appendChild(bar);

  const body = el('div', 'prompt-body');
  const pre = el('pre', 'prompt', prompt.text);
  body.appendChild(pre);
  wrap.appendChild(body);

  return wrap;
}

function applyCollapsibleBehavior() {
  document.querySelectorAll('.prompt-wrap').forEach((wrap) => {
    const body = wrap.querySelector('.prompt-body');
    if (!body) return;

    const existingBtn = wrap.querySelector('.expand');
    const wasExpanded = body.classList.contains('is-expanded');

    body.classList.remove('is-collapsible', 'is-expanded');
    if (existingBtn) existingBtn.remove();

    if (body.scrollHeight > COLLAPSE_THRESHOLD_PX + 24) {
      body.classList.add('is-collapsible');
      if (wasExpanded) body.classList.add('is-expanded');

      const toggleBtn = el(
        'button',
        'expand',
        wasExpanded ? 'Thu gọn' : 'Xem toàn bộ prompt'
      );
      toggleBtn.type = 'button';
      toggleBtn.addEventListener('click', () => {
        const expanded = body.classList.toggle('is-expanded');
        toggleBtn.textContent = expanded ? 'Thu gọn' : 'Xem toàn bộ prompt';
      });
      wrap.appendChild(toggleBtn);
    }
  });
}

function buildEntrySegment(entry, indexNum, tabMap) {
  const section = el('section', 'segment');
  section.id = entry.id;

  const head = el('div', 'seg-head');
  head.appendChild(el('span', 'seg-n', String(indexNum).padStart(2, '0')));

  const titleWrap = el('div', 'seg-title-wrap');
  const titleRow = el('div', 'seg-title-row');
  titleRow.appendChild(el('h2', '', entry.title));

  const anchorBtn = el('button', 'anchor-btn', '#');
  anchorBtn.type = 'button';
  anchorBtn.title = 'Copy đường link trực tiếp tới mục này';
  anchorBtn.addEventListener('click', () => {
    const url = `${window.location.origin}${window.location.pathname}#${entry.id}`;
    copyText(url, null, '', 'Đã copy link mục này');
    history.replaceState(null, '', `#${entry.id}`);
  });
  titleRow.appendChild(anchorBtn);
  titleWrap.appendChild(titleRow);

  const meta = el('div', 'seg-meta');
  if (entry.pinned) {
    meta.appendChild(el('span', 'badge pin', 'Ghim'));
  }
  const tabObj = tabMap.get(entry.tab);
  if (tabObj) {
    meta.appendChild(el('span', 'badge tab-pill', tabObj.label));
  }
  if (entry.updatedAt) {
    meta.appendChild(el('span', 'meta-date', `Cập nhật ${entry.updatedAt}`));
  }

  if (entry.tags?.length) {
    const tagList = el('div', 'tag-list');
    for (const tag of entry.tags) {
      const tagBtn = el('button', 'tag', `#${tag}`);
      tagBtn.type = 'button';
      tagBtn.addEventListener('click', () => {
        const input = document.getElementById('search-input');
        state.query = tag;
        input.value = tag;
        document.getElementById('search-clear').hidden = false;
        renderTabBar();
        renderMain();
      });
      tagList.appendChild(tagBtn);
    }
    meta.appendChild(tagList);
  }

  titleWrap.appendChild(meta);
  head.appendChild(titleWrap);
  section.appendChild(head);

  if (entry.summary) {
    section.appendChild(el('p', 'seg-summary', entry.summary));
  }

  if (entry.steps?.length) {
    const stepsBlock = el('div', 'steps-block');
    entry.steps.forEach((step, sIdx) => {
      const card = el('article', 'step-card');
      card.id = `${entry.id}--step-${sIdx + 1}`;

      const stepHead = el('div', 'step-head');
      stepHead.appendChild(el('span', 'step-badge', `Bước ${String(sIdx + 1).padStart(2, '0')}`));
      stepHead.appendChild(el('h3', '', step.title));
      card.appendChild(stepHead);

      if (step.description) {
        card.appendChild(el('p', 'step-desc', step.description));
      }

      if (step.notes?.length) {
        const ul = el('ul', 'step-notes');
        for (const note of step.notes) {
          ul.appendChild(el('li', '', note));
        }
        card.appendChild(ul);
      }

      if (step.inputs?.length) {
        const inputGrid = buildMediaGrid(step.inputs, `${step.title} - tài nguyên`);
        if (inputGrid) {
          const sub = el('div', 'step-subblock');
          const lbl = el('div', 'steplbl');
          lbl.appendChild(el('span', '', 'Tài nguyên ảnh đầu vào (Input)'));
          lbl.appendChild(el('span', 'hint', 'Nhấn ảnh để copy nhanh'));
          sub.append(lbl, inputGrid);
          card.appendChild(sub);
        }
      }

      if (step.prompts?.length) {
        const sub = el('div', 'step-subblock');
        sub.appendChild(el('div', 'steplbl', 'Prompt của bước này'));
        const pBlock = el('div', 'prompts-block');
        for (const prompt of step.prompts) {
          const group = el('div', 'prompt-group');
          group.appendChild(buildPromptCard(prompt, { isExample: false }));
          if (prompt.example?.text) {
            group.appendChild(buildPromptCard(prompt.example, { isExample: true }));
          }
          pBlock.appendChild(group);
        }
        sub.appendChild(pBlock);
        card.appendChild(sub);
      }

      if (step.results?.length) {
        const resGrid = buildMediaGrid(step.results, `${step.title} - kết quả`);
        if (resGrid) {
          const sub = el('div', 'step-subblock');
          const hasImage = step.results.some((r) => !isVideoMedia(r));
          const lbl = el('div', 'steplbl');
          lbl.appendChild(el('span', '', 'Kết quả (Result)'));
          if (hasImage) {
            lbl.appendChild(el('span', 'hint', 'Nhấn ảnh để copy nhanh'));
          }
          sub.append(lbl, resGrid);
          card.appendChild(sub);
        }
      }

      stepsBlock.appendChild(card);
    });
    section.appendChild(stepsBlock);
  }

  if (entry.prompts?.length) {
    const promptsBlock = el('div', 'prompts-block top-level');
    for (const prompt of entry.prompts) {
      const group = el('div', 'prompt-group');
      group.appendChild(buildPromptCard(prompt, { isExample: false }));
      if (prompt.example?.text) {
        group.appendChild(buildPromptCard(prompt.example, { isExample: true }));
      }
      promptsBlock.appendChild(group);
    }
    section.appendChild(promptsBlock);
  }

  if (entry.images?.length) {
    const legacyGrid = buildMediaGrid(entry.images, entry.title);
    if (legacyGrid) {
      const sub = el('div', 'step-subblock');
      const lbl = el('div', 'steplbl');
      lbl.appendChild(el('span', '', 'Ảnh tham chiếu / Kết quả'));
      lbl.appendChild(el('span', 'hint', 'Nhấn ảnh để copy nhanh'));
      sub.append(lbl, legacyGrid);
      section.appendChild(sub);
    }
  }

  return section;
}

function renderTocAndPills(entries) {
  const tocList = document.getElementById('toc-list');
  const mobilePills = document.getElementById('mobile-pills');
  tocList.replaceChildren();
  mobilePills.replaceChildren();

  entries.forEach((entry, idx) => {
    const numStr = String(idx + 1).padStart(2, '0');

    const link = el('a', 'toc-item');
    link.href = `#${entry.id}`;
    link.dataset.target = entry.id;
    link.appendChild(el('span', 'toc-n', numStr));
    link.appendChild(el('span', '', entry.title));
    tocList.appendChild(link);

    (entry.steps ?? []).forEach((step, sIdx) => {
      const subLink = el('a', 'toc-sub', step.title);
      subLink.href = `#${entry.id}--step-${sIdx + 1}`;
      tocList.appendChild(subLink);
    });

    const pill = el('a');
    pill.href = `#${entry.id}`;
    pill.appendChild(el('span', 'pill-n', numStr));
    pill.appendChild(el('span', '', entry.title));
    mobilePills.appendChild(pill);
  });
}

function setupScrollSpy() {
  if (scrollObserver) scrollObserver.disconnect();
  const segments = [...document.querySelectorAll('.segment')];
  const tocLinks = [...document.querySelectorAll('.toc-item[data-target]')];
  if (!segments.length || !tocLinks.length) return;

  const setActive = (id) => {
    tocLinks.forEach((link) => {
      link.classList.toggle('active', link.dataset.target === id);
    });
  };

  setActive(segments[0].id);

  scrollObserver = new IntersectionObserver(
    (items) => {
      const visible = items
        .filter((i) => i.isIntersecting)
        .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
      if (visible.length > 0) {
        setActive(visible[0].target.id);
      }
    },
    { rootMargin: '-88px 0px -60% 0px', threshold: 0.01 }
  );

  segments.forEach((seg) => scrollObserver.observe(seg));
}

function renderMain() {
  if (!state.playbook) return;
  const tabMap = getTabMap();
  const totalCount = (state.playbook.entries ?? []).length;
  const entries = getFilteredEntries();
  const isSearching = state.query.trim() !== '';

  const tabDescEl = document.getElementById('tab-desc');
  if (isSearching) {
    tabDescEl.textContent = `Đang tìm "${state.query.trim()}" trên cả 4 tab — tìm thấy ${entries.length} mục.`;
  } else if (state.activeTab === 'all') {
    tabDescEl.textContent = 'Đang hiển thị toàn bộ các mục ở cả 4 tab chính.';
  } else {
    const activeTabObj = tabMap.get(state.activeTab);
    tabDescEl.textContent = activeTabObj?.description || '';
  }

  document.getElementById('entry-count').textContent = isSearching
    ? `${entries.length} / ${totalCount} mục khớp`
    : `${totalCount} mục đã lưu`;

  renderTools(state.playbook, isSearching || state.activeTab !== 'all');

  const root = document.getElementById('entries-root');
  root.replaceChildren();

  if (entries.length === 0) {
    const empty = el('div', 'state-card');
    empty.appendChild(el('h3', '', isSearching ? 'Không tìm thấy mục nào' : 'Tab này chưa có mục nào'));
    empty.appendChild(
      el(
        'p',
        '',
        isSearching
          ? 'Thử đổi từ khóa hoặc xóa ô tìm kiếm để quay lại tab đang xem.'
          : 'Bạn chỉ cần nhắn Antigravity thêm prompt hoặc quy trình vào tab này là xong.'
      )
    );
    if (isSearching) {
      const resetBtn = el('button', 'copy', 'Xóa tìm kiếm');
      resetBtn.type = 'button';
      resetBtn.addEventListener('click', () => {
        state.query = '';
        document.getElementById('search-input').value = '';
        document.getElementById('search-clear').hidden = true;
        renderTabBar();
        renderMain();
      });
      empty.appendChild(resetBtn);
    }
    root.appendChild(empty);
    renderTocAndPills([]);
    return;
  }

  entries.forEach((entry, idx) => {
    root.appendChild(buildEntrySegment(entry, idx + 1, tabMap));
  });

  renderTocAndPills(entries);
  requestAnimationFrame(() => {
    applyCollapsibleBehavior();
    setupScrollSpy();
  });
}

function bindEvents() {
  const searchInput = document.getElementById('search-input');
  const clearBtn = document.getElementById('search-clear');

  searchInput.addEventListener('input', (e) => {
    state.query = e.target.value;
    clearBtn.hidden = state.query.length === 0;
    renderTabBar();
    renderMain();
  });

  clearBtn.addEventListener('click', () => {
    state.query = '';
    searchInput.value = '';
    clearBtn.hidden = true;
    searchInput.focus();
    renderTabBar();
    renderMain();
  });

  document.addEventListener('keydown', (e) => {
    if (
      e.key === '/' &&
      document.activeElement !== searchInput &&
      !['INPUT', 'TEXTAREA'].includes(document.activeElement?.tagName)
    ) {
      e.preventDefault();
      searchInput.focus();
    } else if (e.key === 'Escape' && document.activeElement === searchInput) {
      searchInput.blur();
    }
  });

  let resizeTimer = null;
  window.addEventListener('resize', () => {
    if (resizeTimer) clearTimeout(resizeTimer);
    resizeTimer = setTimeout(applyCollapsibleBehavior, 120);
  });
}

async function init() {
  bindEvents();
  try {
    const res = await fetch(`./data/playbook.json?v=${Date.now()}`, {
      cache: 'no-store',
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    state.playbook = await res.json();
    renderSiteChrome(state.playbook);

    const tabs = state.playbook.tabs ?? [];
    const params = new URLSearchParams(window.location.search);
    const hashId = window.location.hash ? window.location.hash.slice(1).split('--step-')[0] : '';
    const hashEntry = hashId
      ? (state.playbook.entries ?? []).find((e) => e.id === hashId)
      : null;

    if (hashEntry?.tab) {
      state.activeTab = hashEntry.tab;
    } else if (params.get('tab') && (params.get('tab') === 'all' || tabs.some((t) => t.id === params.get('tab')))) {
      state.activeTab = params.get('tab');
    } else if (tabs.length > 0) {
      state.activeTab = tabs[0].id;
    } else {
      state.activeTab = 'all';
    }

    renderTabBar();
    renderMain();

    if (window.location.hash) {
      const target = document.getElementById(window.location.hash.slice(1));
      if (target) {
        setTimeout(() => target.scrollIntoView({ behavior: 'smooth' }), 90);
      }
    }
  } catch (err) {
    const root = document.getElementById('entries-root');
    root.replaceChildren();
    const card = el('div', 'state-card');
    card.appendChild(el('h3', '', 'Không tải được dữ liệu'));
    card.appendChild(
      el('p', '', `Chi tiết: ${err.message}. Hãy tải lại trang hoặc kiểm tra file data/playbook.json.`)
    );
    root.appendChild(card);
    document.getElementById('entry-count').textContent = 'Lỗi tải dữ liệu';
  }
}

init();

const COLLAPSE_THRESHOLD_PX = 290;

const state = {
  playbook: null,
  query: '',
  type: 'all',
  category: 'all',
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
  }, 2100);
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

function sortEntries(entries) {
  return [...entries].sort((a, b) => {
    if (Boolean(a.pinned) !== Boolean(b.pinned)) {
      return a.pinned ? -1 : 1;
    }
    return String(b.updatedAt ?? '').localeCompare(String(a.updatedAt ?? ''));
  });
}

function getFilteredEntries() {
  const entries = sortEntries(state.playbook?.entries ?? []);
  const normQuery = normalizeVi(state.query).trim();

  return entries.filter((entry) => {
    if (state.type !== 'all' && entry.type !== state.type) return false;
    if (state.category !== 'all' && entry.category !== state.category) return false;
    if (normQuery) {
      const parts = [
        entry.id,
        entry.title,
        entry.category,
        entry.summary,
        ...(entry.tags ?? []),
        ...(entry.steps ?? []).flatMap((s) => [s.title, s.description, ...(s.notes ?? [])]),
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

function renderSiteChrome(playbook) {
  const site = playbook.site ?? {};
  const brand = site.brand || "Duy's Playbook";
  document.title = `${brand} — Kho Prompt & Cách Làm`;

  document.getElementById('brand-name').textContent = brand;
  document.getElementById('brand-avatar').textContent = brand.trim().charAt(0).toUpperCase() || 'D';
  document.getElementById('hero-line-1').textContent = site.heroLine1 || 'KHO PROMPT &';
  document.getElementById('hero-line-2').textContent = site.heroLine2 || 'CÁCH LÀM CỦA DUY';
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

function renderCategoryFilters(playbook) {
  const container = document.getElementById('category-filters');
  container.replaceChildren();

  const categories = [...new Set((playbook.entries ?? []).map((e) => e.category).filter(Boolean))];
  if (categories.length === 0) return;

  const allBtn = el('button', `chip${state.category === 'all' ? ' active' : ''}`, 'Mọi chủ đề');
  allBtn.type = 'button';
  allBtn.addEventListener('click', () => {
    state.category = 'all';
    syncFilterButtons();
    renderMain();
  });
  container.appendChild(allBtn);

  for (const cat of categories) {
    const btn = el('button', `chip${state.category === cat ? ' active' : ''}`, cat);
    btn.type = 'button';
    btn.dataset.category = cat;
    btn.addEventListener('click', () => {
      state.category = state.category === cat ? 'all' : cat;
      syncFilterButtons();
      renderMain();
    });
    container.appendChild(btn);
  }
}

function syncFilterButtons() {
  document.querySelectorAll('#type-filters .chip').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.type === state.type);
  });
  document.querySelectorAll('#category-filters .chip').forEach((btn) => {
    const cat = btn.dataset.category || 'all';
    btn.classList.toggle('active', cat === state.category);
  });
}

function renderTools(playbook, isFiltering) {
  const section = document.getElementById('tools-section');
  const grid = document.getElementById('tools-grid');
  const tools = playbook.tools ?? [];

  if (isFiltering || tools.length === 0) {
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

    const link = el('span', 'tool-link', `${tool.linkLabel} →`);
    card.append(top, link);
    grid.appendChild(card);
  }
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

function buildEntrySegment(entry, indexNum) {
  const section = el('section', 'segment');
  section.id = entry.id;

  const head = el('div', 'seg-head');
  const numStr = String(indexNum).padStart(2, '0');
  head.appendChild(el('span', 'seg-n', numStr));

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
  meta.appendChild(
    el(
      'span',
      `badge type-${entry.type}`,
      entry.type === 'workflow' ? 'Cách làm' : 'Prompt'
    )
  );
  meta.appendChild(el('span', 'meta-cat', entry.category));
  if (entry.updatedAt) {
    meta.appendChild(el('span', 'meta-dot', '·'));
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
    stepsBlock.appendChild(el('p', 'steplbl', 'Quy trình & các bước'));
    for (const step of entry.steps) {
      const card = el('article', 'step-card');
      card.appendChild(el('h3', '', step.title));
      card.appendChild(el('p', '', step.description));
      if (step.notes?.length) {
        const ul = el('ul', 'step-notes');
        for (const note of step.notes) {
          ul.appendChild(el('li', '', note));
        }
        card.appendChild(ul);
      }
      stepsBlock.appendChild(card);
    }
    section.appendChild(stepsBlock);
  }

  if (entry.prompts?.length) {
    const promptsBlock = el('div', 'prompts-block');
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
    const validImages = entry.images.filter((img) => isSafeUrl(img.src, true));
    if (validImages.length) {
      const grid = el('div', 'media-grid');
      for (const imgData of validImages) {
        const fig = el('figure', 'media');
        const img = document.createElement('img');
        img.src = imgData.src;
        img.alt = imgData.alt || imgData.caption || entry.title;
        img.loading = 'lazy';
        fig.appendChild(img);
        if (imgData.caption) {
          fig.appendChild(el('figcaption', '', imgData.caption));
        }
        grid.appendChild(fig);
      }
      section.appendChild(grid);
    }
  }

  return section;
}

function renderTocAndPills(entries, showToolsLink) {
  const tocList = document.getElementById('toc-list');
  const mobilePills = document.getElementById('mobile-pills');
  tocList.replaceChildren();
  mobilePills.replaceChildren();

  if (showToolsLink) {
    const toolsLink = el('a', 'toc-item', 'Công cụ & lối tắt');
    toolsLink.href = '#tools-section';
    tocList.appendChild(toolsLink);
  }

  entries.forEach((entry, idx) => {
    const numStr = String(idx + 1).padStart(2, '0');

    const link = el('a', 'toc-item');
    link.href = `#${entry.id}`;
    link.dataset.target = entry.id;
    link.appendChild(el('span', 'toc-n', numStr));
    link.appendChild(el('span', '', entry.title));
    tocList.appendChild(link);

    const subLabels = [
      ...(entry.steps ?? []).slice(0, 3).map((s) => s.title),
      ...(entry.prompts ?? []).slice(0, 2).map((p) => p.label),
    ].slice(0, 3);

    for (const sub of subLabels) {
      const subLink = el('a', 'toc-sub', sub);
      subLink.href = `#${entry.id}`;
      tocList.appendChild(subLink);
    }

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
  const totalCount = (state.playbook.entries ?? []).length;
  const entries = getFilteredEntries();
  const isFiltering =
    state.type !== 'all' || state.category !== 'all' || state.query.trim() !== '';

  const countLabel = isFiltering
    ? `${entries.length} / ${totalCount} mục khớp`
    : `${totalCount} mục đã lưu`;
  document.getElementById('entry-count').textContent = countLabel;

  const showTools = !isFiltering && (state.playbook.tools?.length ?? 0) > 0;
  renderTools(state.playbook, isFiltering);

  const root = document.getElementById('entries-root');
  root.replaceChildren();

  if (entries.length === 0) {
    const empty = el('div', 'state-card');
    empty.appendChild(el('h3', '', 'Không tìm thấy mục nào'));
    empty.appendChild(
      el(
        'p',
        '',
        'Thử đổi từ khóa hoặc xóa bộ lọc để xem lại toàn bộ prompt và cách làm đã lưu.'
      )
    );
    const resetBtn = el('button', 'copy', 'Xóa bộ lọc');
    resetBtn.type = 'button';
    resetBtn.addEventListener('click', () => {
      state.query = '';
      state.type = 'all';
      state.category = 'all';
      document.getElementById('search-input').value = '';
      document.getElementById('search-clear').hidden = true;
      syncFilterButtons();
      renderMain();
    });
    empty.appendChild(resetBtn);
    root.appendChild(empty);
    renderTocAndPills([], showTools);
    return;
  }

  entries.forEach((entry, idx) => {
    root.appendChild(buildEntrySegment(entry, idx + 1));
  });

  renderTocAndPills(entries, showTools);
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
    renderMain();
  });

  clearBtn.addEventListener('click', () => {
    state.query = '';
    searchInput.value = '';
    clearBtn.hidden = true;
    searchInput.focus();
    renderMain();
  });

  document.querySelectorAll('#type-filters .chip').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.type = btn.dataset.type || 'all';
      syncFilterButtons();
      renderMain();
    });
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
    renderCategoryFilters(state.playbook);
    syncFilterButtons();
    renderMain();

    if (window.location.hash) {
      const target = document.getElementById(window.location.hash.slice(1));
      if (target) {
        setTimeout(() => target.scrollIntoView({ behavior: 'smooth' }), 80);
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

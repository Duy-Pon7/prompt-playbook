const SECRET_RULES = [
  { name: 'github-token', regex: /\b(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{20,}\b/ },
  { name: 'github-pat', regex: /\bgithub_pat_[A-Za-z0-9_]{20,}\b/ },
  { name: 'openai-key', regex: /\bsk-(?:proj-|live-|test-)?[A-Za-z0-9_-]{24,}\b/ },
  { name: 'google-api-key', regex: /\bAIza[0-9A-Za-z_-]{30,}\b/ },
  { name: 'aws-access-key', regex: /\bAKIA[0-9A-Z]{16}\b/ },
  { name: 'slack-token', regex: /\bxox[baprs]-[0-9A-Za-z-]{16,}\b/ },
  { name: 'private-key', regex: /-----BEGIN (?:RSA |EC |OPENSSH |DSA )?PRIVATE KEY-----/ },
];

const ID_REGEX = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

export function normalizeVietnamese(text) {
  return String(text ?? '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

export function slugifyVietnamese(text) {
  const slug = normalizeVietnamese(text)
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return slug || 'muc-moi';
}

export function isSafeUrl(url, { allowRelativeAssets = false } = {}) {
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

export function scanSecrets(value, currentPath = '$') {
  const matches = [];
  if (typeof value === 'string') {
    for (const rule of SECRET_RULES) {
      if (rule.regex.test(value)) {
        matches.push({ path: currentPath, rule: rule.name });
      }
    }
    return matches;
  }
  if (Array.isArray(value)) {
    value.forEach((item, index) => {
      matches.push(...scanSecrets(item, `${currentPath}[${index}]`));
    });
    return matches;
  }
  if (value && typeof value === 'object') {
    for (const [key, child] of Object.entries(value)) {
      matches.push(...scanSecrets(child, `${currentPath}.${key}`));
    }
  }
  return matches;
}

function validatePromptList(prompts, prefix, errors) {
  prompts.forEach((prompt, pIdx) => {
    const pPrefix = `${prefix}[${pIdx}]`;
    if (!prompt || typeof prompt !== 'object' || Array.isArray(prompt)) {
      errors.push(`${pPrefix} must be an object.`);
      return;
    }
    if (typeof prompt.label !== 'string' || !prompt.label.trim()) {
      errors.push(`${pPrefix}.label must be a non-empty string.`);
    }
    if (typeof prompt.text !== 'string' || !prompt.text.trim()) {
      errors.push(`${pPrefix}.text must be a non-empty string.`);
    }
    if (prompt.example !== undefined && prompt.example !== null) {
      if (typeof prompt.example !== 'object' || Array.isArray(prompt.example)) {
        errors.push(`${pPrefix}.example must be an object { label?, text }.`);
      } else {
        if (typeof prompt.example.text !== 'string' || !prompt.example.text.trim()) {
          errors.push(`${pPrefix}.example.text must be a non-empty string.`);
        }
        if (
          prompt.example.label !== undefined &&
          (typeof prompt.example.label !== 'string' || !prompt.example.label.trim())
        ) {
          errors.push(`${pPrefix}.example.label must be a non-empty string when provided.`);
        }
      }
    }
    if (prompt.actionLink !== undefined && prompt.actionLink !== null) {
      if (typeof prompt.actionLink !== 'object' || Array.isArray(prompt.actionLink)) {
        errors.push(`${pPrefix}.actionLink must be an object { label, url }.`);
      } else {
        if (typeof prompt.actionLink.label !== 'string' || !prompt.actionLink.label.trim()) {
          errors.push(`${pPrefix}.actionLink.label must be a non-empty string.`);
        }
        if (!isSafeUrl(prompt.actionLink.url)) {
          errors.push(`${pPrefix}.actionLink.url must be a valid http(s) or #anchor URL.`);
        }
      }
    }
  });
}

function validateMediaList(items, prefix, errors, { allowMediaType = false } = {}) {
  items.forEach((item, idx) => {
    const mPrefix = `${prefix}[${idx}]`;
    if (!item || typeof item !== 'object' || Array.isArray(item)) {
      errors.push(`${mPrefix} must be an object.`);
      return;
    }
    if (!isSafeUrl(item.src, { allowRelativeAssets: true })) {
      errors.push(`${mPrefix}.src must be an http(s) URL or ./assets/... path.`);
    }
    if (item.label !== undefined && typeof item.label !== 'string') {
      errors.push(`${mPrefix}.label must be a string.`);
    }
    if (item.alt !== undefined && typeof item.alt !== 'string') {
      errors.push(`${mPrefix}.alt must be a string.`);
    }
    if (item.caption !== undefined && typeof item.caption !== 'string') {
      errors.push(`${mPrefix}.caption must be a string.`);
    }
    if (allowMediaType && item.mediaType !== undefined) {
      if (item.mediaType !== 'image' && item.mediaType !== 'video') {
        errors.push(`${mPrefix}.mediaType must be "image" or "video".`);
      }
    }
  });
}

export function validatePlaybook(data, { allowSecrets = false } = {}) {
  const errors = [];

  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    return { valid: false, errors: ['Root playbook must be a JSON object.'], secretMatches: [] };
  }

  if (data.version !== 1) {
    errors.push('Field "version" must equal 1.');
  }

  if (!data.site || typeof data.site !== 'object' || Array.isArray(data.site)) {
    errors.push('Field "site" must be an object.');
  } else {
    for (const key of ['brand', 'heroLine1', 'heroLine2', 'subtitle', 'footerNote']) {
      if (typeof data.site[key] !== 'string' || !data.site[key].trim()) {
        errors.push(`Field "site.${key}" must be a non-empty string.`);
      }
    }
    if (data.site.githubUrl && !isSafeUrl(data.site.githubUrl)) {
      errors.push('Field "site.githubUrl" must be a valid http(s) URL.');
    }
  }

  const validTabIds = new Set();
  if (data.tabs !== undefined) {
    if (!Array.isArray(data.tabs)) {
      errors.push('Field "tabs" must be an array.');
    } else {
      data.tabs.forEach((tab, idx) => {
        const tPrefix = `tabs[${idx}]`;
        if (!tab || typeof tab !== 'object' || Array.isArray(tab)) {
          errors.push(`${tPrefix} must be an object.`);
          return;
        }
        if (typeof tab.id !== 'string' || !ID_REGEX.test(tab.id)) {
          errors.push(`${tPrefix}.id must be a kebab-case ASCII string.`);
        } else if (validTabIds.has(tab.id)) {
          errors.push(`${tPrefix}.id "${tab.id}" is duplicated.`);
        } else {
          validTabIds.add(tab.id);
        }
        if (typeof tab.label !== 'string' || !tab.label.trim()) {
          errors.push(`${tPrefix}.label must be a non-empty string.`);
        }
        if (tab.description !== undefined && typeof tab.description !== 'string') {
          errors.push(`${tPrefix}.description must be a string.`);
        }
      });
    }
  }

  if (data.tools !== undefined) {
    if (!Array.isArray(data.tools)) {
      errors.push('Field "tools" must be an array.');
    } else {
      data.tools.forEach((tool, idx) => {
        if (!tool || typeof tool !== 'object') {
          errors.push(`tools[${idx}] must be an object.`);
          return;
        }
        if (typeof tool.name !== 'string' || !tool.name.trim()) {
          errors.push(`tools[${idx}].name must be a non-empty string.`);
        }
        if (typeof tool.description !== 'string' || !tool.description.trim()) {
          errors.push(`tools[${idx}].description must be a non-empty string.`);
        }
        if (typeof tool.linkLabel !== 'string' || !tool.linkLabel.trim()) {
          errors.push(`tools[${idx}].linkLabel must be a non-empty string.`);
        }
        if (!isSafeUrl(tool.url)) {
          errors.push(`tools[${idx}].url must be a valid http(s) or #anchor URL.`);
        }
      });
    }
  }

  if (!Array.isArray(data.entries)) {
    errors.push('Field "entries" must be an array.');
  } else {
    const seenIds = new Set();
    data.entries.forEach((entry, idx) => {
      const prefix = `entries[${idx}]`;
      if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
        errors.push(`${prefix} must be an object.`);
        return;
      }

      if (typeof entry.id !== 'string' || !ID_REGEX.test(entry.id)) {
        errors.push(`${prefix}.id must be a kebab-case ASCII string.`);
      } else if (seenIds.has(entry.id)) {
        errors.push(`${prefix}.id "${entry.id}" is duplicated.`);
      } else {
        seenIds.add(entry.id);
      }

      if (validTabIds.size > 0) {
        if (typeof entry.tab !== 'string' || !validTabIds.has(entry.tab)) {
          errors.push(`${prefix}.tab must match one of: ${[...validTabIds].join(', ')}.`);
        }
      } else if (entry.tab !== undefined && (typeof entry.tab !== 'string' || !ID_REGEX.test(entry.tab))) {
        errors.push(`${prefix}.tab must be a kebab-case ASCII string when provided.`);
      }

      if (entry.type !== 'prompt' && entry.type !== 'workflow') {
        errors.push(`${prefix}.type must be "prompt" or "workflow".`);
      }

      if (typeof entry.title !== 'string' || !entry.title.trim()) {
        errors.push(`${prefix}.title must be a non-empty string.`);
      }

      if (typeof entry.category !== 'string' || !entry.category.trim()) {
        errors.push(`${prefix}.category must be a non-empty string.`);
      }

      if (!Array.isArray(entry.tags) || entry.tags.some((t) => typeof t !== 'string' || !t.trim())) {
        errors.push(`${prefix}.tags must be an array of non-empty strings.`);
      }

      if (entry.summary !== undefined && typeof entry.summary !== 'string') {
        errors.push(`${prefix}.summary must be a string.`);
      }

      if (entry.pinned !== undefined && typeof entry.pinned !== 'boolean') {
        errors.push(`${prefix}.pinned must be a boolean.`);
      }

      if (typeof entry.createdAt !== 'string' || !DATE_REGEX.test(entry.createdAt)) {
        errors.push(`${prefix}.createdAt must match YYYY-MM-DD.`);
      }
      if (typeof entry.updatedAt !== 'string' || !DATE_REGEX.test(entry.updatedAt)) {
        errors.push(`${prefix}.updatedAt must match YYYY-MM-DD.`);
      }

      const steps = entry.steps ?? [];
      const prompts = entry.prompts ?? [];
      if (!Array.isArray(steps)) {
        errors.push(`${prefix}.steps must be an array.`);
      }
      if (!Array.isArray(prompts)) {
        errors.push(`${prefix}.prompts must be an array.`);
      }
      if (Array.isArray(steps) && Array.isArray(prompts) && steps.length === 0 && prompts.length === 0) {
        errors.push(`${prefix} must include at least one item in "steps" or "prompts".`);
      }

      if (Array.isArray(steps)) {
        steps.forEach((step, sIdx) => {
          const sPrefix = `${prefix}.steps[${sIdx}]`;
          if (!step || typeof step !== 'object' || Array.isArray(step)) {
            errors.push(`${sPrefix} must be an object.`);
            return;
          }
          if (typeof step.title !== 'string' || !step.title.trim()) {
            errors.push(`${sPrefix}.title must be a non-empty string.`);
          }
          if (step.description !== undefined && typeof step.description !== 'string') {
            errors.push(`${sPrefix}.description must be a string.`);
          }
          if (
            step.notes !== undefined &&
            (!Array.isArray(step.notes) || step.notes.some((n) => typeof n !== 'string'))
          ) {
            errors.push(`${sPrefix}.notes must be an array of strings.`);
          }
          if (step.inputs !== undefined) {
            if (!Array.isArray(step.inputs)) {
              errors.push(`${sPrefix}.inputs must be an array.`);
            } else {
              validateMediaList(step.inputs, `${sPrefix}.inputs`, errors);
            }
          }
          if (step.prompts !== undefined) {
            if (!Array.isArray(step.prompts)) {
              errors.push(`${sPrefix}.prompts must be an array.`);
            } else {
              validatePromptList(step.prompts, `${sPrefix}.prompts`, errors);
            }
          }
          if (step.results !== undefined) {
            if (!Array.isArray(step.results)) {
              errors.push(`${sPrefix}.results must be an array.`);
            } else {
              validateMediaList(step.results, `${sPrefix}.results`, errors, { allowMediaType: true });
            }
          }
        });
      }

      if (Array.isArray(prompts)) {
        validatePromptList(prompts, `${prefix}.prompts`, errors);
      }

      if (entry.images !== undefined) {
        if (!Array.isArray(entry.images)) {
          errors.push(`${prefix}.images must be an array.`);
        } else {
          validateMediaList(entry.images, `${prefix}.images`, errors);
        }
      }
    });
  }

  const secretMatches = scanSecrets(data);
  if (!allowSecrets && secretMatches.length > 0) {
    for (const m of secretMatches) {
      errors.push(`Potential secret detected (${m.rule}) at ${m.path}. Redact it or pass --allow-secrets if intentionally fake.`);
    }
  }

  return { valid: errors.length === 0, errors, secretMatches };
}

function todayIso() {
  return new Date().toISOString().slice(0, 10);
}

function makeUniqueId(baseSlug, existingIds) {
  if (!existingIds.has(baseSlug)) return baseSlug;
  let counter = 2;
  while (existingIds.has(`${baseSlug}-${counter}`)) {
    counter += 1;
  }
  return `${baseSlug}-${counter}`;
}

export function addEntry(playbook, rawEntry, { nowDate = todayIso(), allowSecrets = false } = {}) {
  if (!rawEntry || typeof rawEntry !== 'object' || Array.isArray(rawEntry)) {
    throw new Error('New entry payload must be a JSON object.');
  }
  const cloned = structuredClone(playbook);
  const existingIds = new Set((cloned.entries ?? []).map((e) => e.id));
  const baseSlug = rawEntry.id ? slugifyVietnamese(rawEntry.id) : slugifyVietnamese(rawEntry.title);
  const id = makeUniqueId(baseSlug, existingIds);

  const tabs = Array.isArray(cloned.tabs) ? cloned.tabs : [];
  const tabId = rawEntry.tab ?? (tabs[0]?.id ?? undefined);
  const matchedTab = tabs.find((t) => t.id === tabId);

  const entry = {
    id,
    ...(tabId ? { tab: tabId } : {}),
    type: rawEntry.type ?? (Array.isArray(rawEntry.steps) && rawEntry.steps.length > 0 ? 'workflow' : 'prompt'),
    title: String(rawEntry.title ?? '').trim(),
    category: String(rawEntry.category ?? matchedTab?.label ?? 'Chung').trim(),
    tags: Array.isArray(rawEntry.tags) ? rawEntry.tags.map((t) => String(t).trim()).filter(Boolean) : [],
    summary: typeof rawEntry.summary === 'string' ? rawEntry.summary.trim() : '',
    pinned: Boolean(rawEntry.pinned),
    steps: Array.isArray(rawEntry.steps) ? rawEntry.steps : [],
    prompts: Array.isArray(rawEntry.prompts) ? rawEntry.prompts : [],
    images: Array.isArray(rawEntry.images) ? rawEntry.images : [],
    createdAt: rawEntry.createdAt ?? nowDate,
    updatedAt: rawEntry.updatedAt ?? nowDate,
  };

  cloned.entries = [entry, ...(cloned.entries ?? [])];
  const validation = validatePlaybook(cloned, { allowSecrets });
  if (!validation.valid) {
    throw new Error(`Validation failed:\n- ${validation.errors.join('\n- ')}`);
  }
  return { playbook: cloned, entry };
}

export function updateEntry(playbook, id, patch, { nowDate = todayIso(), allowSecrets = false } = {}) {
  if (!patch || typeof patch !== 'object' || Array.isArray(patch)) {
    throw new Error('Update patch must be a JSON object.');
  }
  const cloned = structuredClone(playbook);
  const idx = (cloned.entries ?? []).findIndex((e) => e.id === id);
  if (idx === -1) {
    throw new Error(`Entry "${id}" not found.`);
  }
  const existing = cloned.entries[idx];
  const merged = {
    ...existing,
    ...patch,
    id: existing.id,
    createdAt: existing.createdAt,
    updatedAt: patch.updatedAt ?? nowDate,
  };
  cloned.entries[idx] = merged;

  const validation = validatePlaybook(cloned, { allowSecrets });
  if (!validation.valid) {
    throw new Error(`Validation failed:\n- ${validation.errors.join('\n- ')}`);
  }
  return { playbook: cloned, entry: merged };
}

export function deleteEntry(playbook, id) {
  const cloned = structuredClone(playbook);
  const idx = (cloned.entries ?? []).findIndex((e) => e.id === id);
  if (idx === -1) {
    throw new Error(`Entry "${id}" not found.`);
  }
  const [removed] = cloned.entries.splice(idx, 1);
  return { playbook: cloned, removed };
}

export function sortEntries(entries) {
  return [...entries].sort((a, b) => {
    if (Boolean(a.pinned) !== Boolean(b.pinned)) {
      return a.pinned ? -1 : 1;
    }
    return String(b.updatedAt ?? '').localeCompare(String(a.updatedAt ?? ''));
  });
}

export function filterEntries(entries, { tab, type, category, tag, query } = {}) {
  const normQuery = query ? normalizeVietnamese(query).trim() : '';
  const normCategory = category ? normalizeVietnamese(category).trim() : '';
  const normTag = tag ? normalizeVietnamese(tag).trim() : '';

  return sortEntries(entries).filter((entry) => {
    if (tab && tab !== 'all' && entry.tab !== tab) return false;
    if (type && type !== 'all' && entry.type !== type) return false;
    if (normCategory && normalizeVietnamese(entry.category) !== normCategory) return false;
    if (normTag && !(entry.tags ?? []).some((t) => normalizeVietnamese(t) === normTag)) return false;
    if (normQuery) {
      const haystackParts = [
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
      const haystack = normalizeVietnamese(haystackParts.join(' '));
      if (!haystack.includes(normQuery)) return false;
    }
    return true;
  });
}

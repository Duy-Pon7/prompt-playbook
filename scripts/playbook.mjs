#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import {
  validatePlaybook,
  addEntry,
  updateEntry,
  deleteEntry,
  filterEntries,
} from './playbook-core.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..');
const DEFAULT_DATA_PATH = path.join(REPO_ROOT, 'data', 'playbook.json');
const LIVE_BASE_URL = 'https://duy-pon7.github.io/prompt-playbook/';

function parseArgs(argv) {
  const positionals = [];
  const flags = {};
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg.startsWith('--')) {
      const key = arg.slice(2);
      const next = argv[i + 1];
      if (!next || next.startsWith('--')) {
        flags[key] = true;
      } else {
        flags[key] = next;
        i += 1;
      }
    } else {
      positionals.push(arg);
    }
  }
  return { command: positionals[0], args: positionals.slice(1), flags };
}

function readJsonPayload(flags) {
  let raw = '';
  if (flags.file) {
    raw = fs.readFileSync(path.resolve(flags.file), 'utf8');
  } else if (flags.stdin) {
    raw = fs.readFileSync(0, 'utf8');
  } else {
    throw new Error('Provide payload via --file <path> or --stdin.');
  }
  try {
    return JSON.parse(raw);
  } catch (err) {
    throw new Error(`Invalid JSON payload: ${err.message}`);
  }
}

function loadPlaybook(dataPath) {
  const raw = fs.readFileSync(dataPath, 'utf8');
  return JSON.parse(raw);
}

function savePlaybook(dataPath, playbook) {
  fs.writeFileSync(dataPath, `${JSON.stringify(playbook, null, 2)}\n`, 'utf8');
}

function runGit(args) {
  return execFileSync('git', ['-C', REPO_ROOT, ...args], {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  }).trim();
}

function formatEntryDetail(entry) {
  const lines = [
    `ID: ${entry.id}`,
    `Title: ${entry.title}`,
    `Tab: ${entry.tab ?? '-'} | Type: ${entry.type} | Category: ${entry.category} | Tags: ${(entry.tags ?? []).join(', ') || '-'}`,
    `Pinned: ${entry.pinned ? 'yes' : 'no'} | Created: ${entry.createdAt} | Updated: ${entry.updatedAt}`,
    `Live URL: ${LIVE_BASE_URL}#${entry.id}`,
  ];
  if (entry.summary) {
    lines.push('', `Summary: ${entry.summary}`);
  }
  if (entry.steps?.length) {
    lines.push('', 'Steps:');
    entry.steps.forEach((step, idx) => {
      lines.push(`  ${idx + 1}. ${step.title}${step.description ? `: ${step.description}` : ''}`);
      for (const note of step.notes ?? []) {
        lines.push(`     - ${note}`);
      }
      if (step.inputs?.length) {
        lines.push('     Inputs:');
        for (const inp of step.inputs) {
          lines.push(`       * ${inp.label || 'Input'}: ${inp.src}${inp.caption ? ` (${inp.caption})` : ''}`);
        }
      }
      if (step.prompts?.length) {
        lines.push('     Prompts:');
        step.prompts.forEach((prompt, pIdx) => {
          lines.push(`       [${pIdx + 1}] ${prompt.label}`);
          lines.push('       ---');
          lines.push(prompt.text);
          lines.push('       ---');
          if (prompt.example?.text) {
            lines.push(`       Example (${prompt.example.label || 'Ví dụ thực tế'}): ${prompt.example.text}`);
          }
        });
      }
      if (step.results?.length) {
        lines.push('     Results:');
        for (const res of step.results) {
          lines.push(`       * ${res.label || 'Result'} [${res.mediaType || 'image'}]: ${res.src}${res.caption ? ` (${res.caption})` : ''}`);
        }
      }
    });
  }
  if (entry.prompts?.length) {
    lines.push('', 'Prompts:');
    entry.prompts.forEach((prompt, idx) => {
      lines.push(`  [${idx + 1}] ${prompt.label}`);
      lines.push('  ---');
      lines.push(prompt.text);
      lines.push('  ---');
      if (prompt.example?.text) {
        lines.push(`  Example (${prompt.example.label || 'Ví dụ thực tế'}): ${prompt.example.text}`);
      }
      if (prompt.actionLink?.url) {
        lines.push(`  Link: ${prompt.actionLink.label} -> ${prompt.actionLink.url}`);
      }
    });
  }
  return lines.join('\n');
}

function main() {
  const { command, args, flags } = parseArgs(process.argv.slice(2));
  const dataPath = flags.data ? path.resolve(flags.data) : DEFAULT_DATA_PATH;
  const allowSecrets = Boolean(flags['allow-secrets']);

  if (!command || command === 'help') {
    console.log(
      [
        'Usage: node scripts/playbook.mjs <command> [options]',
        '',
        'Commands:',
        '  list [--tab <tab-id>] [--type prompt|workflow] [--category <c>] [--tag <t>] [--query <q>] [--json]',
        '  get <id> [--json]',
        '  add (--file <path> | --stdin) [--allow-secrets]',
        '  update <id> (--file <path> | --stdin) [--allow-secrets]',
        '  delete <id>',
        '  validate [--allow-secrets]',
        '  publish [message] [--allow-secrets]',
      ].join('\n')
    );
    return;
  }

  if (command === 'list') {
    const playbook = loadPlaybook(dataPath);
    const items = filterEntries(playbook.entries ?? [], {
      tab: flags.tab,
      type: flags.type,
      category: flags.category,
      tag: flags.tag,
      query: flags.query,
    });
    if (flags.json) {
      console.log(JSON.stringify(items, null, 2));
      return;
    }
    if (items.length === 0) {
      console.log('No entries matched.');
      return;
    }
    items.forEach((item, idx) => {
      const num = String(idx + 1).padStart(2, '0');
      const pin = item.pinned ? '[PIN] ' : '';
      const tabTag = item.tab ? `[${item.tab}] ` : '';
      const tags = item.tags?.length ? ` (${item.tags.join(', ')})` : '';
      const stepPromptCount = (item.steps ?? []).reduce((sum, s) => sum + (s.prompts?.length ?? 0), 0);
      const totalPrompts = (item.prompts?.length ?? 0) + stepPromptCount;
      console.log(`${num}. ${pin}${tabTag}${item.title}${tags}`);
      console.log(`    id: ${item.id} | updated: ${item.updatedAt} | steps: ${item.steps?.length ?? 0} | prompts: ${totalPrompts}`);
    });
    return;
  }

  if (command === 'get') {
    const id = args[0];
    if (!id) throw new Error('Usage: get <id>');
    const playbook = loadPlaybook(dataPath);
    const entry = (playbook.entries ?? []).find((e) => e.id === id);
    if (!entry) throw new Error(`Entry "${id}" not found.`);
    if (flags.json) {
      console.log(JSON.stringify(entry, null, 2));
      return;
    }
    console.log(formatEntryDetail(entry));
    return;
  }

  if (command === 'add') {
    const playbook = loadPlaybook(dataPath);
    const payload = readJsonPayload(flags);
    const { playbook: next, entry } = addEntry(playbook, payload, { allowSecrets });
    savePlaybook(dataPath, next);
    console.log(`Added entry "${entry.id}" (${entry.title}) to tab "${entry.tab ?? '-'}".`);
    console.log(`Live anchor after publish: ${LIVE_BASE_URL}#${entry.id}`);
    return;
  }

  if (command === 'update') {
    const id = args[0];
    if (!id) throw new Error('Usage: update <id> (--file <path> | --stdin)');
    const playbook = loadPlaybook(dataPath);
    const patch = readJsonPayload(flags);
    const { playbook: next, entry } = updateEntry(playbook, id, patch, { allowSecrets });
    savePlaybook(dataPath, next);
    console.log(`Updated entry "${entry.id}" (${entry.title}).`);
    return;
  }

  if (command === 'delete') {
    const id = args[0];
    if (!id) throw new Error('Usage: delete <id>');
    const playbook = loadPlaybook(dataPath);
    const { playbook: next, removed } = deleteEntry(playbook, id);
    savePlaybook(dataPath, next);
    console.log(`Deleted entry "${removed.id}" (${removed.title}).`);
    return;
  }

  if (command === 'validate') {
    const playbook = loadPlaybook(dataPath);
    const result = validatePlaybook(playbook, { allowSecrets });
    if (!result.valid) {
      console.error('Validation FAILED:');
      for (const err of result.errors) {
        console.error(`- ${err}`);
      }
      process.exit(1);
    }
    console.log(`Validation OK (${playbook.tabs?.length ?? 0} tabs, ${playbook.entries.length} entries).`);
    return;
  }

  if (command === 'publish') {
    const playbook = loadPlaybook(dataPath);
    const result = validatePlaybook(playbook, { allowSecrets });
    if (!result.valid) {
      console.error('Publish aborted — validation FAILED:');
      for (const err of result.errors) {
        console.error(`- ${err}`);
      }
      process.exit(1);
    }
    const message = args.join(' ').trim() || `chore: update playbook (${new Date().toISOString().slice(0, 10)})`;
    try {
      runGit(['pull', '--rebase', 'origin', 'main']);
    } catch {
      // Ignore if remote or upstream is not yet initialized
    }
    runGit(['add', 'data/playbook.json', 'assets']);
    const status = runGit(['status', '--porcelain', 'data/playbook.json', 'assets']);
    if (!status) {
      console.log('Nothing to publish (no changes in data/playbook.json or assets/).');
      console.log(`Live URL: ${LIVE_BASE_URL}`);
      return;
    }
    runGit(['commit', '-m', message]);
    runGit(['push', 'origin', 'main']);
    console.log(`Published to GitHub Pages! Live URL: ${LIVE_BASE_URL}`);
    return;
  }

  throw new Error(`Unknown command "${command}". Run with "help" for usage.`);
}

try {
  main();
} catch (err) {
  console.error(`Error: ${err.message}`);
  process.exit(1);
}

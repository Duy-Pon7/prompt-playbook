import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import {
  slugifyVietnamese,
  isSafeUrl,
  scanSecrets,
  validatePlaybook,
  addEntry,
  updateEntry,
  deleteEntry,
  filterEntries,
} from '../scripts/playbook-core.mjs';

function makeBasePlaybook() {
  return {
    version: 1,
    site: {
      brand: "Duy's Playbook",
      heroLine1: 'KHO PROMPT &',
      heroLine2: 'CÁCH LÀM CỦA DUY',
      subtitle: 'Kho lưu trữ cá nhân',
      githubUrl: 'https://github.com/Duy-Pon7/prompt-playbook',
      footerNote: "Duy's Playbook",
    },
    tools: [
      {
        name: 'Antigravity',
        description: 'Trợ lý AI',
        linkLabel: 'Xem hướng dẫn',
        url: '#huong-dan',
      },
    ],
    entries: [
      {
        id: 'huong-dan',
        type: 'workflow',
        title: 'Hướng dẫn dùng kho prompt',
        category: 'Hệ thống',
        tags: ['antigravity', 'workflow'],
        summary: 'Cách lưu và đọc prompt nhanh.',
        pinned: true,
        steps: [
          {
            title: 'Bước 1: Nhắn Antigravity',
            description: 'Nói thêm vào web.',
            notes: ['Tự động validate'],
          },
        ],
        prompts: [
          {
            label: 'Câu lệnh mẫu',
            text: 'Thêm prompt này vào web của tôi.',
            example: {
              label: 'Ví dụ thực tế',
              text: 'Lưu prompt viết email vào mục Công việc.',
            },
            actionLink: {
              label: 'Mở GitHub',
              url: 'https://github.com/Duy-Pon7/prompt-playbook',
            },
          },
        ],
        images: [
          {
            src: './assets/demo.png',
            alt: 'Ảnh minh họa',
            caption: 'Kết quả mẫu',
          },
        ],
        createdAt: '2026-12-15',
        updatedAt: '2026-12-15',
      },
    ],
  };
}

test('slugifyVietnamese normalizes Vietnamese diacritics and đ/Đ cleanly', () => {
  assert.equal(
    slugifyVietnamese('Đọc & Lưu Cách Làm Tiếng Việt 2026!'),
    'doc-luu-cach-lam-tieng-viet-2026'
  );
  assert.equal(slugifyVietnamese('   ---   '), 'muc-moi');
});

test('isSafeUrl allows safe protocols and rejects javascript/data URLs', () => {
  assert.equal(isSafeUrl('https://example.com/a'), true);
  assert.equal(isSafeUrl('http://localhost:3000'), true);
  assert.equal(isSafeUrl('#section-1'), true);
  assert.equal(isSafeUrl('./assets/pic.png', { allowRelativeAssets: true }), true);
  assert.equal(isSafeUrl('./assets/pic.png', { allowRelativeAssets: false }), false);
  assert.equal(isSafeUrl('javascript:alert(1)'), false);
  assert.equal(isSafeUrl('data:text/html,<script>alert(1)</script>'), false);
  assert.equal(isSafeUrl('./assets/../secret.txt', { allowRelativeAssets: true }), false);
});

test('scanSecrets catches real token formats while allowing benign prompt placeholders', () => {
  const clean = makeBasePlaybook();
  clean.entries[0].prompts[0].text =
    'Hãy dùng biến môi trường API_KEY=your_token_here và OPENAI_API_KEY=<nhập key của bạn>.';
  assert.deepEqual(scanSecrets(clean), []);

  const leaked = makeBasePlaybook();
  leaked.entries[0].prompts[0].text =
    'Token: ghp_' + 'A1b2C3d4E5f6G7h8I9j0K1l2M3n4O5p6Q7r8';
  const matches = scanSecrets(leaked);
  assert.equal(matches.length, 1);
  assert.equal(matches[0].rule, 'github-token');

  const privKey = makeBasePlaybook();
  privKey.entries[0].summary = '-----BEGIN RSA PRIVATE KEY-----\nabc';
  assert.equal(scanSecrets(privKey)[0].rule, 'private-key');
});

test('validatePlaybook accepts valid data and rejects schema, URL, and secret violations', () => {
  const valid = validatePlaybook(makeBasePlaybook());
  assert.equal(valid.valid, true);
  assert.deepEqual(valid.errors, []);

  const missingContent = makeBasePlaybook();
  missingContent.entries[0].steps = [];
  missingContent.entries[0].prompts = [];
  const resMissing = validatePlaybook(missingContent);
  assert.equal(resMissing.valid, false);
  assert.match(resMissing.errors.join('\n'), /at least one/i);

  const badActionLink = makeBasePlaybook();
  badActionLink.entries[0].prompts[0].actionLink = {
    label: 'Click',
    url: 'javascript:alert(1)',
  };
  const resBadUrl = validatePlaybook(badActionLink);
  assert.equal(resBadUrl.valid, false);
  assert.match(resBadUrl.errors.join('\n'), /actionLink\.url/);

  const badSecret = makeBasePlaybook();
  badSecret.entries[0].prompts[0].text = 'key: AIza' + 'SyD4ExampleKey12345678901234567890123';
  assert.equal(validatePlaybook(badSecret).valid, false);
  assert.equal(validatePlaybook(badSecret, { allowSecrets: true }).valid, true);
});

test('addEntry auto-generates unique slugs, sets dates, and preserves schema integrity', () => {
  const base = makeBasePlaybook();
  const { playbook: p1, entry: e1 } = addEntry(
    base,
    {
      type: 'prompt',
      title: 'Viết bài quảng cáo',
      category: 'Content',
      tags: ['marketing'],
      summary: 'Prompt viết ads ngắn gọn.',
      prompts: [{ label: 'Prompt chính', text: 'Hãy viết 3 tiêu đề quảng cáo...' }],
    },
    { nowDate: '2026-12-15' }
  );
  assert.equal(e1.id, 'viet-bai-quang-cao');
  assert.equal(e1.createdAt, '2026-12-15');
  assert.equal(p1.entries.length, 2);

  const { entry: e2 } = addEntry(
    p1,
    {
      type: 'prompt',
      title: 'Viết bài quảng cáo',
      category: 'Content',
      tags: ['marketing'],
      prompts: [{ label: 'Prompt 2', text: 'Phiên bản 2' }],
    },
    { nowDate: '2026-12-16' }
  );
  assert.equal(e2.id, 'viet-bai-quang-cao-2');
});

test('updateEntry and deleteEntry mutate cleanly and bump updatedAt', () => {
  const base = makeBasePlaybook();
  const { playbook: updated, entry } = updateEntry(
    base,
    'huong-dan',
    { title: 'Hướng dẫn mới', tags: ['antigravity', 'updated'] },
    { nowDate: '2026-12-20' }
  );
  assert.equal(entry.title, 'Hướng dẫn mới');
  assert.equal(entry.createdAt, '2026-12-15');
  assert.equal(entry.updatedAt, '2026-12-20');

  const { playbook: afterDel, removed } = deleteEntry(updated, 'huong-dan');
  assert.equal(removed.id, 'huong-dan');
  assert.equal(afterDel.entries.length, 0);
});

test('filterEntries matches Vietnamese queries, type, category, and tag', () => {
  const { playbook } = addEntry(
    makeBasePlaybook(),
    {
      type: 'prompt',
      title: 'Review code nhanh',
      category: 'Coding',
      tags: ['code', 'review'],
      summary: 'Tìm bug trước khi merge.',
      prompts: [{ label: 'Prompt review', text: 'Hãy rà soát lỗ hổng bảo mật.' }],
    },
    { nowDate: '2026-12-15' }
  );

  assert.equal(filterEntries(playbook.entries, { type: 'prompt' }).length, 1);
  assert.equal(filterEntries(playbook.entries, { category: 'Coding' }).length, 1);
  assert.equal(filterEntries(playbook.entries, { tag: 'review' }).length, 1);
  assert.equal(filterEntries(playbook.entries, { query: 'bảo mật' }).length, 1);
  assert.equal(filterEntries(playbook.entries, { query: 'bao mat' }).length, 1);
});

test('CLI supports list, get, add, update, delete, and validate end-to-end on temp data file', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'playbook-cli-'));
  const dataPath = path.join(tmpDir, 'playbook.json');
  fs.writeFileSync(dataPath, JSON.stringify(makeBasePlaybook(), null, 2), 'utf8');

  const cliPath = path.resolve('scripts/playbook.mjs');
  const runCli = (args, input) =>
    execFileSync(process.execPath, [cliPath, ...args, '--data', dataPath], {
      encoding: 'utf8',
      input,
    });

  const listOut = runCli(['list', '--json']);
  assert.equal(JSON.parse(listOut).length, 1);

  const newPayload = JSON.stringify({
    type: 'prompt',
    title: 'Tóm tắt tài liệu kỹ thuật',
    category: 'Học tập',
    tags: ['summary'],
    prompts: [{ label: 'Prompt tóm tắt', text: 'Tóm tắt ngắn gọn 5 ý chính.' }],
  });
  const addOut = runCli(['add', '--stdin'], newPayload);
  assert.match(addOut, /tom-tat-tai-lieu-ky-thuat/);

  const getOut = runCli(['get', 'tom-tat-tai-lieu-ky-thuat']);
  assert.match(getOut, /Tóm tắt tài liệu kỹ thuật/);

  const valOut = runCli(['validate']);
  assert.match(valOut, /OK/i);

  runCli(['delete', 'tom-tat-tai-lieu-ky-thuat']);
  assert.equal(JSON.parse(runCli(['list', '--json'])).length, 1);

  fs.rmSync(tmpDir, { recursive: true, force: true });
});

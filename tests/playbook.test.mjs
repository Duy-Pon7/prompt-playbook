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
      heroLine2: 'QUY TRÌNH LÀM GAME',
      subtitle: 'Kho lưu trữ cá nhân',
      githubUrl: 'https://github.com/Duy-Pon7/prompt-playbook',
      footerNote: "Duy's Playbook",
    },
    tabs: [
      { id: 'tao-icon-game', label: 'Tạo icon game', description: 'Prompt và quy trình làm icon game.' },
      { id: 'nhan-vat-du-goc', label: 'Nhân vật đủ góc', description: 'Tạo nhân vật đa góc nhìn.' },
      { id: 'tai-nguyen-nen-game', label: 'Tài nguyên & Nền game', description: 'Đạo cụ, UI và nền trống.' },
      { id: 'lam-video-gameplay', label: 'Làm video gameplay', description: 'Ghép cảnh và xuất video.' },
    ],
    tools: [],
    entries: [
      {
        id: 'icon-game-chuan',
        tab: 'tao-icon-game',
        type: 'workflow',
        title: 'Quy trình tạo icon game nổi bật',
        category: 'Tạo icon game',
        tags: ['icon', 'game'],
        summary: 'Quy trình 2 bước tạo icon rõ nét ở kích thước nhỏ.',
        pinned: true,
        steps: [
          {
            title: 'Bước 1: Chốt bố cục & mẫu tham chiếu',
            description: 'Nạp ảnh mẫu và sinh bản phác thảo icon.',
            notes: ['Giữ khung vuông 1:1'],
            inputs: [
              {
                label: 'Ảnh mẫu (@image1)',
                src: './assets/sample-icon-ref.svg',
                alt: 'Ảnh tham chiếu icon',
                caption: 'Dùng làm @image1',
              },
            ],
            prompts: [
              {
                label: 'Prompt tạo icon chính',
                text: 'Tạo icon game vuông 1:1 dựa theo @image1.',
                example: {
                  label: 'Ví dụ thực tế',
                  text: 'Icon nhân vật cầm kiếm nổi bật trên nền tối.',
                },
                actionLink: {
                  label: 'Mở công cụ',
                  url: 'https://example.com',
                },
              },
            ],
            results: [
              {
                label: 'Kết quả icon',
                src: './assets/sample-icon-result.svg',
                alt: 'Kết quả icon game',
                caption: 'Bản xuất 1024x1024',
                mediaType: 'image',
              },
            ],
          },
        ],
        prompts: [],
        images: [],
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
  clean.entries[0].steps[0].prompts[0].text =
    'Hãy dùng biến môi trường API_KEY=your_token_here và OPENAI_API_KEY=<nhập key>.';
  assert.deepEqual(scanSecrets(clean), []);

  const leaked = makeBasePlaybook();
  leaked.entries[0].steps[0].prompts[0].text =
    'Token: ghp_' + 'A1b2C3d4E5f6G7h8I9j0K1l2M3n4O5p6Q7r8';
  const matches = scanSecrets(leaked);
  assert.equal(matches.length, 1);
  assert.equal(matches[0].rule, 'github-token');
});

test('validatePlaybook validates tabs, entry.tab, and step inputs/prompts/results', () => {
  const valid = validatePlaybook(makeBasePlaybook());
  assert.equal(valid.valid, true);
  assert.deepEqual(valid.errors, []);

  const badTab = makeBasePlaybook();
  badTab.entries[0].tab = 'tab-khong-ton-tai';
  const resBadTab = validatePlaybook(badTab);
  assert.equal(resBadTab.valid, false);
  assert.match(resBadTab.errors.join('\n'), /tab/i);

  const badStepInputUrl = makeBasePlaybook();
  badStepInputUrl.entries[0].steps[0].inputs[0].src = 'javascript:alert(1)';
  const resBadInput = validatePlaybook(badStepInputUrl);
  assert.equal(resBadInput.valid, false);
  assert.match(resBadInput.errors.join('\n'), /inputs\[0\]\.src/);

  const badStepResultType = makeBasePlaybook();
  badStepResultType.entries[0].steps[0].results[0].mediaType = 'audio';
  const resBadMedia = validatePlaybook(badStepResultType);
  assert.equal(resBadMedia.valid, false);
  assert.match(resBadMedia.errors.join('\n'), /mediaType/);

  const badStepPromptUrl = makeBasePlaybook();
  badStepPromptUrl.entries[0].steps[0].prompts[0].actionLink.url = 'data:text/html,hi';
  assert.equal(validatePlaybook(badStepPromptUrl).valid, false);
});

test('addEntry assigns tab, derives category from tab label when omitted, and dedups slugs', () => {
  const base = makeBasePlaybook();
  const { playbook: p1, entry: e1 } = addEntry(
    base,
    {
      tab: 'nhan-vat-du-goc',
      type: 'workflow',
      title: 'Tạo nhân vật chiến binh 4 góc',
      tags: ['character', 'sheet'],
      steps: [
        {
          title: 'Bước 1: Tạo sheet 4 góc',
          description: 'Tạo chính diện, 3/4, nghiêng, sau lưng.',
          prompts: [{ label: 'Prompt sheet', text: 'Front, 3/4, side, back turnaround.' }],
        },
      ],
    },
    { nowDate: '2026-12-15' }
  );
  assert.equal(e1.id, 'tao-nhan-vat-chien-binh-4-goc');
  assert.equal(e1.tab, 'nhan-vat-du-goc');
  assert.equal(e1.category, 'Nhân vật đủ góc');
  assert.equal(p1.entries.length, 2);

  const { entry: e2 } = addEntry(
    p1,
    {
      tab: 'nhan-vat-du-goc',
      title: 'Tạo nhân vật chiến binh 4 góc',
      prompts: [{ label: 'Prompt 2', text: 'Bản 2' }],
    },
    { nowDate: '2026-12-16' }
  );
  assert.equal(e2.id, 'tao-nhan-vat-chien-binh-4-goc-2');
});

test('updateEntry and deleteEntry mutate cleanly and bump updatedAt', () => {
  const base = makeBasePlaybook();
  const { playbook: updated, entry } = updateEntry(
    base,
    'icon-game-chuan',
    { title: 'Icon game mới', tab: 'tai-nguyen-nen-game' },
    { nowDate: '2026-12-20' }
  );
  assert.equal(entry.title, 'Icon game mới');
  assert.equal(entry.tab, 'tai-nguyen-nen-game');
  assert.equal(entry.updatedAt, '2026-12-20');

  const { playbook: afterDel, removed } = deleteEntry(updated, 'icon-game-chuan');
  assert.equal(removed.id, 'icon-game-chuan');
  assert.equal(afterDel.entries.length, 0);
});

test('filterEntries filters by tab and searches inside step prompts and media captions', () => {
  const { playbook } = addEntry(
    makeBasePlaybook(),
    {
      tab: 'lam-video-gameplay',
      type: 'workflow',
      title: 'Ghép cảnh làm video gameplay',
      tags: ['video', 'seedance'],
      steps: [
        {
          title: 'Bước 1: Khóa khung hình',
          description: 'Đặt nhân vật lên nền trống.',
          prompts: [{ label: 'Prompt ghép cảnh', text: 'Camera static giữ nguyên nền rừng.' }],
          results: [{ src: './assets/demo.png', caption: 'Video gameplay thử nghiệm' }],
        },
      ],
    },
    { nowDate: '2026-12-15' }
  );

  assert.equal(filterEntries(playbook.entries, { tab: 'lam-video-gameplay' }).length, 1);
  assert.equal(filterEntries(playbook.entries, { tab: 'tao-icon-game' }).length, 1);
  assert.equal(filterEntries(playbook.entries, { query: 'nen rung' }).length, 1);
  assert.equal(filterEntries(playbook.entries, { query: 'thu nghiem' }).length, 1);
});

test('CLI supports list --tab, get with step media, add, validate, delete end-to-end', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'playbook-cli-'));
  const dataPath = path.join(tmpDir, 'playbook.json');
  fs.writeFileSync(dataPath, JSON.stringify(makeBasePlaybook(), null, 2), 'utf8');

  const cliPath = path.resolve('scripts/playbook.mjs');
  const runCli = (args, input) =>
    execFileSync(process.execPath, [cliPath, ...args, '--data', dataPath], {
      encoding: 'utf8',
      input,
    });

  const listTab = JSON.parse(runCli(['list', '--tab', 'tao-icon-game', '--json']));
  assert.equal(listTab.length, 1);

  const getOut = runCli(['get', 'icon-game-chuan']);
  assert.match(getOut, /sample-icon-ref\.svg/);
  assert.match(getOut, /sample-icon-result\.svg/);

  const newPayload = JSON.stringify({
    tab: 'tai-nguyen-nen-game',
    type: 'workflow',
    title: 'Tạo phông nền trống',
    tags: ['background'],
    steps: [
      {
        title: 'Bước 1: Tạo nền không nhân vật',
        description: 'Nền sạch tái sử dụng.',
        prompts: [{ label: 'Prompt nền', text: 'Empty game arena background, no characters.' }],
      },
    ],
  });
  runCli(['add', '--stdin'], newPayload);
  assert.equal(JSON.parse(runCli(['list', '--tab', 'tai-nguyen-nen-game', '--json'])).length, 1);
  assert.match(runCli(['validate']), /OK/i);

  runCli(['delete', 'tao-phong-nen-trong']);
  assert.equal(JSON.parse(runCli(['list', '--json'])).length, 1);

  fs.rmSync(tmpDir, { recursive: true, force: true });
});

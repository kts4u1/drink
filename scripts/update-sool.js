// 전통주 목록 받기 — 한국농수산식품유통공사 전통주정보 (공공데이터포털, 해마다 갱신, 이용허락범위 제한 없음)
//   data/sool.json   이름·도수·용량·양조장·지역·재료·어울리는 음식
//
// 자료에 "상업적 목적으로 이용하려면 공사와 사전 협의"라는 안내가 있어요. 이 앱은 무료라 그대로 쓰지만,
// 광고를 달거나 돈을 받게 되면 먼저 aT(더술닷컴)에 물어봐야 해요.
//
// 사용법: npm run data:sool            (새 파일이 있을 때만)
//         npm run data:sool -- --force
//         npm run data:sool -- --file=./전통주정보.csv --date=2026-07-31   (직접 받은 파일)
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { downloadFile, fileInfo } from './lib/datagokr.js';
import { SOOL_PAGE, SOOL_SOURCE, parseCsv, soolList } from './lib/sool.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DATA_DIR = process.env.DATA_DIR ? path.resolve(process.env.DATA_DIR) : path.join(ROOT, 'data');
const log = (...a) => console.log('[sool]', ...a);

function decode(buf) {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(buf);
  } catch {
    return new TextDecoder('euc-kr').decode(buf);
  }
}

async function main() {
  const arg = (name) => process.argv.find((a) => a.startsWith(`--${name}=`))?.split('=').slice(1).join('=');
  const out = path.join(DATA_DIR, 'sool.json');
  const old = await fs.readFile(out, 'utf8').then(JSON.parse).catch(() => null);
  let baseDate = arg('date') || null;
  let buf;
  if (arg('file')) buf = await fs.readFile(arg('file'));
  else {
    const info = await fileInfo(SOOL_PAGE);
    baseDate = info.baseDate;
    if (old?.baseDate === baseDate && !process.argv.includes('--force')) {
      log(`이미 최신이에요 (${baseDate} 기준, ${old.count}종)`);
      return;
    }
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'sool-'));
    try {
      await downloadFile(info, path.join(dir, 'sool.csv'));
      buf = await fs.readFile(path.join(dir, 'sool.csv'));
    } finally {
      await fs.rm(dir, { recursive: true, force: true });
    }
  }
  const rows = parseCsv(decode(buf));
  const items = soolList(rows);
  if (items.length < 800) throw new Error(`전통주가 너무 적어요 (${items.length}종) — 파일을 바꾸지 않아요`);
  const json = { version: 1, source: SOOL_SOURCE, dataset: SOOL_PAGE, license: '이용허락범위 제한 없음', baseDate, count: items.length, items };
  await fs.writeFile(`${out}.tmp`, `${JSON.stringify(json)}\n`);
  await fs.rename(`${out}.tmp`, out);
  log(`${rows.length}줄 → ${items.length}종 (${baseDate} 기준)`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((err) => {
    console.error('[sool] 실패:', err.message);
    process.exit(1);
  });
}

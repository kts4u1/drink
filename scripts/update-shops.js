// 동네 술 가게(와인샵·보틀샵·주류 할인점·전통주) 받기 — 소상공인시장진흥공단 상가(상권)정보
//   data/shops.json   고른 가게 목록 (분기마다 새 파일)
//   data/stores.json  OpenStreetMap 매장에 합쳐서 다시 씀 (같은 가게는 하나로)
//
// 공공데이터포털에서 전국 상가 파일(zip, 약 350MB)을 로그인 없이 받습니다. 분기마다 갱신되므로
// 파일 기준일이 지난번과 같으면 받지 않습니다 (--force 로 다시 받기).
//
// 사용법: npm run data:shops
//         npm run data:shops -- --file=./상가정보.zip   (직접 받은 zip 쓰기)
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import readline from 'node:readline';
import { fileURLToPath } from 'node:url';
import zlib from 'node:zlib';
import { downloadFile, fileInfo } from './lib/datagokr.js';
import { SEMAS_DATASET, SEMAS_PAGE, SEMAS_SOURCE, mergeShops, parseCsvLine, semasShop } from './lib/semas.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DATA_DIR = process.env.DATA_DIR ? path.resolve(process.env.DATA_DIR) : path.join(ROOT, 'data');
const log = (...a) => console.log('[shops]', ...a);

/** 상가정보 파일 정보 (기준일·첨부파일 번호). 받지는 않음 */
export const semasFileInfo = () => fileInfo(SEMAS_PAGE);

// ---------- zip 을 한 파일씩 풀며 읽기 (메모리에 다 올리지 않음) ----------

async function zipEntries(file) {
  const fh = await fsp.open(file, 'r');
  try {
    const { size } = await fh.stat();
    const tailLen = Math.min(size, 70000);
    const tail = Buffer.alloc(tailLen);
    await fh.read(tail, 0, tailLen, size - tailLen);
    let eocd = -1;
    for (let i = tailLen - 22; i >= 0; i--) {
      if (tail.readUInt32LE(i) === 0x06054b50) {
        eocd = i;
        break;
      }
    }
    if (eocd < 0) throw new Error('zip 형식이 아니에요');
    const count = tail.readUInt16LE(eocd + 10);
    const cdSize = tail.readUInt32LE(eocd + 12);
    const cdOffset = tail.readUInt32LE(eocd + 16);
    const cd = Buffer.alloc(cdSize);
    await fh.read(cd, 0, cdSize, cdOffset);
    const entries = [];
    let p = 0;
    for (let n = 0; n < count; n++) {
      const method = cd.readUInt16LE(p + 10);
      const csize = cd.readUInt32LE(p + 20);
      const nameLen = cd.readUInt16LE(p + 28);
      const extraLen = cd.readUInt16LE(p + 30);
      const commentLen = cd.readUInt16LE(p + 32);
      const local = cd.readUInt32LE(p + 42);
      const name = cd.toString('utf8', p + 46, p + 46 + nameLen);
      p += 46 + nameLen + extraLen + commentLen;
      if (csize === 0xffffffff || local === 0xffffffff) throw new Error('zip64 는 지원하지 않아요');
      const lh = Buffer.alloc(30);
      await fh.read(lh, 0, 30, local);
      const start = local + 30 + lh.readUInt16LE(26) + lh.readUInt16LE(28);
      entries.push({ name, method, start, csize });
    }
    return entries;
  } finally {
    await fh.close();
  }
}

/** 상가 CSV 하나를 줄 단위로 읽어 술 가게만 */
async function readEntry(file, entry, onShop) {
  const raw = fs.createReadStream(file, { start: entry.start, end: entry.start + entry.csize - 1 });
  const stream = entry.method === 8 ? raw.pipe(zlib.createInflateRaw()) : raw;
  const rl = readline.createInterface({ input: stream, crlfDelay: Infinity });
  let head = null;
  let rows = 0;
  for await (const line of rl) {
    if (!head) {
      head = parseCsvLine(line.replace(/^﻿/, ''));
      continue;
    }
    if (!line) continue;
    rows++;
    const cells = parseCsvLine(line);
    // 빠르게 거르기: 소매 업종이 아니면 건너뜀
    if (!line.includes('소매')) continue;
    const r = Object.fromEntries(head.map((h, i) => [h, cells[i]]));
    const shop = semasShop(r);
    if (shop) onShop(shop);
  }
  return rows;
}

export async function readSemasZip(file) {
  const shops = new Map();
  let rows = 0;
  for (const e of await zipEntries(file)) {
    if (!/\.csv$/i.test(e.name)) continue;
    rows += await readEntry(file, e, (s) => shops.set(s.id, s));
  }
  return { shops: [...shops.values()].sort((a, b) => a.id.localeCompare(b.id)), rows };
}

// ---------- 저장 ----------

async function readJson(file) {
  try {
    return JSON.parse(await fsp.readFile(file, 'utf8'));
  } catch {
    return null;
  }
}

async function writeJsonAtomic(file, value) {
  const tmp = `${file}.${process.pid}.tmp`;
  await fsp.writeFile(tmp, `${JSON.stringify(value)}\n`);
  await fsp.rename(tmp, file);
}

/** stores.json 에 shops.json 을 합쳐 다시 쓰기 */
export async function mergeIntoStores(dataDir = DATA_DIR) {
  const storesFile = path.join(dataDir, 'stores.json');
  const stores = await readJson(storesFile);
  const shops = await readJson(path.join(dataDir, 'shops.json'));
  if (!stores?.stores || !shops?.shops) return null;
  const { stores: list, merged } = mergeShops(stores.stores, shops.shops);
  await writeJsonAtomic(storesFile, { ...stores, source: `OpenStreetMap + ${SEMAS_SOURCE}`, shopsBaseDate: shops.baseDate, count: list.length, stores: list });
  return { count: list.length, added: list.filter((s) => s.id.startsWith('sm')).length, merged };
}

async function main() {
  const arg = (name) => process.argv.find((a) => a.startsWith(`--${name}=`))?.split('=').slice(1).join('=');
  const shopsFile = path.join(DATA_DIR, 'shops.json');
  const old = await readJson(shopsFile);
  let file = arg('file');
  let baseDate = arg('date') || null;
  let tmp = null;
  if (!file) {
    log('공공데이터포털 파일 정보 확인 중');
    const info = await semasFileInfo();
    baseDate = info.baseDate;
    if (old?.baseDate === baseDate && !process.argv.includes('--force')) {
      log(`이미 최신이에요 (${baseDate} 기준). stores.json 에 다시 합치기만 해요`);
      const r = await mergeIntoStores();
      if (r) log(`  매장 ${r.count}곳 (상가정보 가게 ${r.added}곳, 지도와 겹친 ${r.merged}곳)`);
      return;
    }
    tmp = path.join(await fsp.mkdtemp(path.join(os.tmpdir(), 'semas-')), 'semas.zip');
    log(`${info.dataNm}.zip 받는 중 (약 350MB)`);
    await downloadFile(info, tmp);
    file = tmp;
  }
  try {
    log('술 가게 고르는 중');
    const { shops, rows } = await readSemasZip(file);
    if (shops.length < 300) throw new Error(`술 가게가 너무 적어요 (${shops.length}곳) — 파일을 바꾸지 않아요`);
    const byLabel = {};
    for (const s of shops) byLabel[s.b] = (byLabel[s.b] || 0) + 1;
    await writeJsonAtomic(shopsFile, {
      version: 1,
      source: SEMAS_SOURCE,
      dataset: `https://www.data.go.kr/data/${SEMAS_DATASET}/fileData.do`,
      license: '이용허락범위 제한 없음',
      baseDate,
      updatedAt: new Date().toISOString(),
      count: shops.length,
      byLabel,
      shops,
    });
    log(`  전국 상가 ${rows.toLocaleString()}곳 중 술 가게 ${shops.length}곳`, byLabel);
    const r = await mergeIntoStores();
    if (r) log(`  stores.json: 매장 ${r.count}곳 (상가정보 가게 ${r.added}곳 더함, 지도와 겹친 ${r.merged}곳은 하나로)`);
  } finally {
    if (tmp) await fsp.rm(path.dirname(tmp), { recursive: true, force: true });
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((err) => {
    console.error('[shops] 실패:', err.message);
    process.exit(1);
  });
}

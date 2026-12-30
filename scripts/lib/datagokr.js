// 공공데이터포털(data.go.kr)의 "파일데이터" 받기: 로그인·키 없이 화면의 다운로드 버튼과 같은 순서로 요청해요.
import fs from 'node:fs';
import { pipeline } from 'node:stream/promises';
import { Readable } from 'node:stream';

const SITE = 'https://www.data.go.kr';
const UA = 'Mozilla/5.0 (sulsul-data-update; +https://github.com/kts4u1/drink)';

function cookieJar() {
  const jar = new Map();
  return {
    take(res) {
      for (const c of res.headers.getSetCookie?.() || []) {
        const [pair] = c.split(';');
        const i = pair.indexOf('=');
        if (i > 0) jar.set(pair.slice(0, i).trim(), pair.slice(i + 1).trim());
      }
    },
    header: () => [...jar].map(([k, v]) => `${k}=${v}`).join('; '),
  };
}

const formHeaders = (page, jar) => ({ 'User-Agent': UA, 'Content-Type': 'application/x-www-form-urlencoded', 'X-Requested-With': 'XMLHttpRequest', Referer: page, Cookie: jar.header() });

/** 파일 정보 (기준일·첨부파일 번호). 받지는 않음. page: https://www.data.go.kr/data/<번호>/fileData.do */
export async function fileInfo(page) {
  const jar = cookieJar();
  const res0 = await fetch(page, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(60000) });
  jar.take(res0);
  const html = await res0.text();
  const m = html.match(/fn_fileDataDown\('(\d+)',\s*'(uddi:[^']+)'/);
  if (!m) throw new Error('공공데이터포털 페이지 형식이 바뀌었어요 (다운로드 버튼을 못 찾음)');
  const res = await fetch(`${SITE}/tcs/dss/selectFileDataDownload.do`, {
    method: 'POST',
    headers: formHeaders(page, jar),
    body: new URLSearchParams({ publicDataDetailPk: m[2], publicDataPk: m[1], atchFileId: '', fileDetailSn: '1', publicDataTyCode: 'PR0051' }),
    signal: AbortSignal.timeout(60000),
  });
  jar.take(res);
  const body = await res.json();
  const dataNm = body?.dataSetFileDetailInfo?.dataNm || '';
  const baseDate = (dataNm.match(/(\d{8})$/) || [])[1];
  if (!body?.atchFileId || !baseDate) throw new Error('파일 정보를 읽지 못했어요');
  return { page, jar, atchFileId: body.atchFileId, fileDetailSn: String(body.fileDetailSn || 1), dataNm, baseDate: `${baseDate.slice(0, 4)}-${baseDate.slice(4, 6)}-${baseDate.slice(6)}` };
}

/** fileInfo() 로 알아낸 파일을 file 에 저장 */
export async function downloadFile(info, file) {
  const { jar, page } = info;
  const limit = await fetch(`${SITE}/cmm/cmm/check-limit.json`, {
    method: 'POST',
    headers: formHeaders(page, jar),
    body: new URLSearchParams({ atchFileId: info.atchFileId, fileDetailSn: info.fileDetailSn }),
    signal: AbortSignal.timeout(60000),
  });
  jar.take(limit);
  if ((await limit.json().catch(() => ({}))).needCaptcha) throw new Error('공공데이터포털이 자동 다운로드를 막았어요 (보안 문자). 직접 받아 --file= 로 넣어 주세요');
  const url = `${SITE}/cmm/cmm/fileDownload.do?${new URLSearchParams({ atchFileId: info.atchFileId, fileDetailSn: info.fileDetailSn, dataNm: info.dataNm })}`;
  const res = await fetch(url, { headers: { 'User-Agent': UA, Referer: page, Cookie: jar.header() }, signal: AbortSignal.timeout(30 * 60000) });
  if (!res.ok || !res.body) throw new Error(`다운로드 HTTP ${res.status}`);
  await pipeline(Readable.fromWeb(res.body), fs.createWriteStream(file));
}

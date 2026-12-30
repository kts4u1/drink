// 전통주 정보(한국농수산식품유통공사, 공공데이터포털 15048755) → 앱에서 쓰는 작은 목록
// 소개 글은 옮기지 않고 이름·도수·용량·양조장·재료·어울리는 음식 같은 사실만 뽑아요.
export const SOOL_DATASET = '15048755';
export const SOOL_PAGE = `https://www.data.go.kr/data/${SOOL_DATASET}/fileData.do`;
export const SOOL_SOURCE = '한국농수산식품유통공사 전통주정보 (더술닷컴)';

/** 따옴표 안의 줄바꿈까지 읽는 CSV → 줄마다 { 열 이름: 값 } */
export function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = '';
  let quoted = false;
  const src = text.replace(/^\uFEFF/, '');
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (quoted) {
      if (c !== '"') field += c;
      else if (src[i + 1] === '"') {
        field += '"';
        i++;
      } else quoted = false;
    } else if (c === '"') quoted = true;
    else if (c === ',' || c === '\n') {
      row.push(field.replace(/\r$/, ''));
      field = '';
      if (c === '\n') {
        rows.push(row);
        row = [];
      }
    } else field += c;
  }
  if (field || row.length) rows.push([...row, field]);
  const head = (rows.shift() || []).map((h) => h.trim());
  const clean = (v) => {
    let t = v;
    // "&amp;amp;#039;" 처럼 여러 번 바뀐 글자 되돌리기
    for (let i = 0; i < 4 && /&(amp|#0?39|quot|lt|gt|nbsp);/.test(t); i++) t = t.replace(/&#0?39;/g, "'").replace(/&quot;/g, '"').replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
    return t.replace(/\s+/g, ' ').trim();
  };
  return rows.filter((r) => r.length === head.length).map((r) => Object.fromEntries(head.map((h, i) => [h, clean(r[i])])));
}

const SIDO = { 서울특별시: '서울', 부산광역시: '부산', 대구광역시: '대구', 인천광역시: '인천', 광주광역시: '광주', 대전광역시: '대전', 울산광역시: '울산', 세종특별자치시: '세종', 경기도: '경기', 강원도: '강원', 강원특별자치도: '강원', 충청북도: '충북', 충청남도: '충남', 전라북도: '전북', 전북특별자치도: '전북', 전라남도: '전남', 경상북도: '경북', 경상남도: '경남', 제주특별자치도: '제주', 제주도: '제주', 서울시: '서울', 부산시: '부산', 대구시: '대구', 인천시: '인천', 광주시: '광주', 대전시: '대전', 울산시: '울산', 세종시: '세종' };
const SHORT = new Set(Object.values(SIDO));

/** "충청북도 영동군 양산면 호탄길 53-23" → "충북 영동군" */
export function regionOf(address) {
  const t = String(address || '').replace(/^[\s([]*\d{5}[\s)\]]*/, '').replace(/^대한민국\s*/, '').split(/\s+/).filter(Boolean);
  // "경기도광주시" 처럼 붙어 있으면 떼어 냄
  const full = Object.keys(SIDO).find((k) => t[0]?.startsWith(k) && t[0] !== k);
  if (full) t.splice(0, 1, full, t[0].slice(full.length));
  const sido = SIDO[t[0]] || (SHORT.has(t[0]) ? t[0] : '');
  if (!sido) return '';
  const next = /^[가-힣]{1,5}[시군구]$/.test(t[1] || '') && !['세종', '제주'].includes(sido) ? t[1] : /^(제주시|서귀포시)$/.test(t[1] || '') ? t[1] : '';
  return [sido, next].filter(Boolean).join(' ');
}

/** 분류: mak 막걸리·탁주, yak 약주·청주, jeung 증류주, gwa 과실주, liq 리큐르 */
export function typeOf(row) {
  const t = `${row['성분1'] || ''}`;
  if (/탁주/.test(t)) return 'mak';
  if (/약주/.test(t)) return 'yak';
  if (/증류주/.test(t)) return 'jeung';
  if (/과실주/.test(t)) return 'gwa';
  if (/리큐르/.test(t)) return 'liq';
  return /막걸리|탁주|동동주/.test(row['제품명']) ? 'mak' : /와인/.test(row['제품명']) ? 'gwa' : /소주/.test(row['제품명']) ? 'jeung' : '';
}

// 긴 말이 먼저 ("찹쌀"을 "쌀"로 읽지 않게)
const INGREDIENTS = ['자색고구마', '찹쌀', '멥쌀', '현미', '흑미', '쌀', '보리', '우리밀', '통밀', '메밀', '수수', '옥수수', '고구마', '감자', '캠벨포도', '머루포도', '거봉', '청수', '포도', '산머루', '머루', '사과', '복숭아', '복분자', '오미자', '매실', '오디', '블루베리', '아로니아', '산딸기', '딸기', '감귤', '한라봉', '유자', '레몬', '자두', '모과', '참외', '수박', '멜론', '키위', '다래', '무화과', '꿀', '산삼', '인삼', '홍삼', '더덕', '도라지', '솔잎', '송순', '송화', '국화', '연잎', '연꽃', '진달래', '매화', '장미', '쑥', '생강', '계피', '울금', '강황', '알밤', '잣', '땅콩', '호두', '은행', '대추', '구기자', '오가피', '상황버섯', '영지', '마늘', '단호박', '호박', '녹차', '커피', '바나나', '배즙', '석류', '홍시', '대나무', '댓잎', '죽력', '헛개', '홉', '알로에', '백년초', '톳', '미역', '토마토', '파프리카', '오이', '당귀', '감초', '하수오', '산수유', '가시오가피', '칡', '약초'];
const FOODS = ['해물파전', '파전', '김치전', '빈대떡', '부침개', '두부김치', '두부', '생선회', '육회', '초밥', '해산물', '새우', '조개', '홍어', '매운탕', '해물탕', '불고기', '갈비찜', '갈비', '삼겹살', '돼지고기', '소고기', '스테이크', '바비큐', '수육', '보쌈', '족발', '닭갈비', '닭볶음탕', '치킨', '닭고기', '오리고기', '튀김', '피자', '파스타', '샐러드', '치즈', '육포', '견과류', '한과', '떡갈비', '떡볶이', '찌개', '전골', '나물', '잡채', '케이크', '초콜릿', '아이스크림', '디저트', '과일', '한식', '중식', '김치', '도토리묵', '장어', '순대', '버섯', '매운 음식'];
const FOOD_SAID = /어울|페어링|곁들|안주|함께|궁합|매칭|먹으면|드시면|드셔/;
const MADE_OF = /빚|만든|만들|원료|재료|사용|발효|증류|숙성|넣|첨가|담근|담가|양조/;

/** 글에서 아는 낱말을 뽑음. after: 바로 뒤에 오면 안 되는 말 ("사과 향") */
function pick(text, words, after) {
  let rest = text;
  const out = [];
  for (const w of words) {
    const re = new RegExp(`${w}(?!\\s*(?:${after}))`);
    if (re.test(rest)) {
      out.push([rest.search(re), w]);
      rest = rest.replaceAll(w, '□'.repeat(w.length));
    }
  }
  return out.sort((a, b) => a[0] - b[0]).map((x) => x[1]);
}
const sentences = (t) => String(t || '').split(/(?<=[.!?。])\s+|(?<=[다요음])\.\s*/);

export function ingredientsOf(row) {
  // 이름에 있는 재료 + "~로 빚은" 문장에서 조사와 함께 나온 재료
  const name = pick(row['제품명'], INGREDIENTS.filter((w) => w.length > 1), '□');
  const body = sentences(row['제품소개']).filter((s) => MADE_OF.test(s)).join(' ');
  const said = INGREDIENTS.filter((w) => new RegExp(`(^|[\\s,·(%])(?:국산|햅|생|유기농|무농약|친환경|우리)?\\s?${w}(를|을|로|으로|만|와|과|,|·|에| 100|\\))(?!\\s*(?:같은|비슷))`).test(body));
  const all = [...new Set([...name, ...said])];
  // "포도"와 "캠벨포도"처럼 겹치면 긴 쪽만
  return all.filter((w) => !all.some((o) => o !== w && o.includes(w))).slice(0, 4);
}

export function foodsOf(row) {
  // "해산물, 생선회, 비스킷"처럼 음식만 짧게 적은 칸은 그대로 봄
  const list = (row['특징'] || '').length <= 60 && /,|구이|요리|전$/.test(row['특징']) ? row['특징'] : '';
  const text = [list, ...sentences(row['특징']), ...sentences(row['제품소개']).filter((s) => FOOD_SAID.test(s))].filter((s) => s === list || FOOD_SAID.test(s)).join(' ');
  return pick(text, FOODS, '향|맛|의 향|의 맛|주스|껍질|풍미|와인|막걸리|\\s?발효').slice(0, 4);
}

const num = (v) => (/^\d+(\.\d+)?$/.test(v || '') ? Number(v) : null);

/** CSV 한 줄 → { n 이름, t 분류, a 도수, v 용량(ml), m 양조장, r 지역, c 표시, w 수상, i 재료, p 음식 } */
export function soolItem(row) {
  const n = (row['제품명'] || '').replace(/\s*[（(]\s*/g, ' (').replace(/\s*[）)]/g, ')').trim();
  if (!n) return null;
  const a = num(row['알콜도수1']);
  const v = num(row['용량1']);
  const special = row['특이사항'] || '';
  const master = /식품\s?명인/.test(special);
  const visit = /찾아가는\s?양조장/.test(special);
  const heritage = /무형문화재/.test(special);
  const out = { n, t: typeOf(row) };
  if (a != null && a > 0 && a <= 75) out.a = a;
  if (v != null && v >= 50 && v <= 5000) out.v = v;
  const maker = (row['양조장'] || '').replace(/\s*\(주\)\s*|\s*㈜\s*|주식회사\s*|농업회사법인\s*|\s*\(유\)\s*|유한회사\s*/g, ' ').trim();
  if (maker) out.m = maker;
  const r = regionOf(row['양조장주소']);
  if (r) out.r = r;
  const c = [master && '식품명인', heritage && '무형문화재', visit && '찾아가는 양조장'].filter(Boolean);
  if (c.length) out.c = c;
  const w = (row['수상내역'] || '').replace(/\s*,\s*/g, ', ');
  if (w) out.w = w.length > 160 ? `${w.slice(0, 157)}…` : w;
  const i = ingredientsOf(row);
  if (i.length) out.i = i;
  const p = foodsOf(row);
  if (p.length) out.p = p;
  return out;
}

const key = (s) => s.toLowerCase().replace(/[\s·.,'’"()\-_/&+%!]/g, '');

/** 전체 목록: 같은 술이 두 번 있으면 정보가 많은 쪽만 */
export function soolList(rows) {
  const best = new Map();
  for (const row of rows) {
    const item = soolItem(row);
    if (!item) continue;
    // 이름·도수가 같고 양조장이 같거나 한쪽이 비어 있으면 같은 술
    const id = `${key(item.n)}|${item.a ?? ''}`;
    const same = (best.get(id) || []).find((o) => !o.m || !item.m || key(o.m) === key(item.m));
    if (!same) best.set(id, [...(best.get(id) || []), item]);
    else if (JSON.stringify(item).length > JSON.stringify(same).length) best.get(id)[best.get(id).indexOf(same)] = item;
  }
  return [...best.values()].flat().sort((a, b) => a.n.localeCompare(b.n, 'ko'));
}

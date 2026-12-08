// Coin lockers, toilets and kiosks of K-Arena Yokohama: what the operator publishes, and
// nothing else. Checked against the operator's own pages on CHECKED (below).
//
// This file is the data a venue supplies to the facility layer of the app
// (src/app/facilities.js). Its shape is venue-neutral:
//
//   { venue, checked, sources, categories, groups, items, facts, info, levelY, seatLevel }
//
//   sources     id → { url, kind, title, … }      every fact below names one of these ids
//   categories  [{ id, name, icon }]              the switches of the interface
//   groups      [{ id, name }]                    list headings (building LEVELs, outdoors)
//   items       [{ id, cat, kind, group, level, indoor, label, name, where, src, … }]
//                 `anchor` = id of the point the 3D model publishes for this facility
//                 (arena/structure: group.userData.info.facilities, site/precinct:
//                 FACILITY_ANCHORS); a venue without such anchors gives `pos: [x, y, z]`
//                 and `facing: [nx, nz]` instead. `src` = the page that shows the place;
//                 `moreSrc` / `menuSrc` = the page that states what the `more` line says
//                 (prices, hours, payment, menu) when that is another one. The card cites both.
//   facts       the numbers, each with the id of its source
//   info        per category: the lines of the information panel, built from `facts`
//   levelY      floor height of each building LEVEL (m), seatLevel(seat) → the LEVEL a seat is on
//
// Rules of this file:
//   * Numbers: only what an official page prints. A value marked `derived` is a sum of printed
//     numbers and is labelled as a sum. Descriptions of where a toilet block or an outdoor
//     locker bank is (gate numbers, compass side) are this project's wording, read off the maps.
//   * No fan-site figures. The split of the indoor lockers per floor
//     (910 / 820 / 590 in the project's research) comes from a fan blog: it is not here.
//   * A fact the operator does not publish is listed under `info.<cat>.gaps`, in words.
//   * `official: false` on an item or fact would mean "kept for reference, never shown";
//     the app skips such entries. There are none at present.
import { tr } from '../app/i18n.js';
import { LEVEL_Y } from '../core/envelope.js';

const CHECKED = '2026-12-07';
const IMG = 'https://k-arena.com/wp-content/themes/k-arena/assets/images';

export const SOURCES = Object.freeze({
  faq: { url: 'https://k-arena.com/faq/', kind: 'operator-site', title: tr('공식 FAQ') },
  press: {
    url: 'https://www.atpress.ne.jp/news/370133',
    kind: 'operator-press-release',
    title: tr('운영사 보도자료 (2023-09-27)'),
    by: '株式会社ケン・コーポレーション / 株式会社Ｋアリーナマネジメント',
    date: '2023-09-27',
  },
  floor: {
    url: 'https://k-arena.com/floor/',
    kind: 'operator-site',
    title: tr('공식 플로어 가이드'),
    images: [1, 3, 4, 5, 7].map((l) => `${IMG}/floor/img_floor_map_lv${l}.jpg`),
  },
  terrace: {
    url: 'https://k-arena.com/shopguide/',
    kind: 'operator-site',
    title: tr('공식 Music Terrace 지도'),
    images: [`${IMG}/shopguide/terrace_map_sp.png`],
  },
  shop: { url: 'https://k-arena.com/shopguide/', kind: 'operator-site', title: tr('공식 숍 가이드') },
  shopmap: {
    url: 'https://k-arena.com/shopguide/',
    kind: 'operator-site',
    title: tr('공식 매점 지도 (숍 가이드)'),
    images: [1, 2, 3, 4].map((n) => `https://k-arena.com/wp-content/uploads/2026/12/map_0${n}.png`),
  },
  seat: { url: 'https://k-arena.com/seat/', kind: 'operator-site', title: tr('공식 좌석 안내') },
});

// --- the numbers ---------------------------------------------------------------------------
const SIZE = Object.freeze({
  S: { price: 400, w: 23, h: 31, d: 45, src: 'faq' },
  M: { price: 500, w: 36, h: 27, d: 60, src: 'faq' },
  L: { price: 800, w: 36, h: 56, d: 60, src: 'faq' },
});

export const FACTS = Object.freeze({
  lockers: {
    total: { value: 6240, upTo: true, src: 'faq' }, // 「アリーナ内外で最大6240個」
    inside: { count: { value: 2320, src: 'press' }, sizes: ['S'], smallOnly: { src: 'faq' }, hours: { src: 'faq' } },
    outside: {
      count: { S: { value: 1340, src: 'press' }, M: { value: 2064, src: 'press' }, L: { value: 516, src: 'press' } },
      sum: { value: 1340 + 2064 + 516, src: 'press', derived: true }, // 3,920
      sizes: ['S', 'M', 'L'],
      hours: { from: '10:00', until: 'one hour after the end of the show', src: 'faq' },
    },
    size: SIZE,
    payment: { cashOnly: true, src: 'faq' },
    changeMachines: { everyFloor: true, notes: [1000], located: false, src: 'faq' },
    cloak: { at: 'K-Arena Shop', price: 1000, per: 'item', taxIncluded: true, src: 'faq', shopHours: { open: '11:00', close: '20:00', closed: 'Tuesday (open on show days)', src: 'shop' } },
    perFloor: null, // not published by the operator
  },
  toilets: {
    // stalls as printed beside the toilet pictogram on the official maps (women / men)
    indoorSum: { women: 178, men: 48, src: 'floor', derived: true },
    before: { src: 'faq' }, // before doors open: only the two outdoor blocks
  },
  kiosks: {
    count: { value: 11, src: 'shop' },
    payment: { cashless: true, src: 'shop' },
    lounge5: { seats: 400, approx: true, src: 'shop' },
    arenaBar7: { seats: 120, open: '18:00', close: '23:00', lastOrder: '22:00', src: 'shop' },
    vending: { none: true, src: 'faq' },
  },
});

// --- categories and list groups ---------------------------------------------------------------
const CATEGORIES = Object.freeze([
  { id: 'locker', name: tr('보관함'), icon: 'locker' },
  { id: 'toilet', name: tr('화장실'), icon: 'toilet' },
  { id: 'kiosk', name: tr('매점'), icon: 'kiosk' },
]);

const GROUPS = Object.freeze([
  { id: 'L7', name: 'LEVEL 7', level: 7 },
  { id: 'L5', name: 'LEVEL 5', level: 5 },
  { id: 'L4', name: 'LEVEL 4', level: 4 },
  { id: 'L3', name: 'LEVEL 3', level: 3 },
  { id: 'L1', name: 'LEVEL 1', level: 1 },
  { id: 'out', name: tr('야외 (Music Terrace)'), level: null },
]);

// --- items -------------------------------------------------------------------------------------
const yen = (n) => tr('{0}엔', n.toLocaleString('en-US'));
const dims = (s) => tr('폭 {0} × 높이 {1} × 깊이 {2} cm', s.w, s.h, s.d);
const SMALL = tr('소형 {0}', yen(SIZE.S.price));
const items = [];

// coin lockers inside: the bank names are printed on the official floor maps
for (const [level, names] of [[1, 'ABCDEFG'], [4, 'AB'], [7, 'AB']]) {
  for (const ch of names) {
    const label = `${level}${ch}`;
    items.push({ id: `locker-${label}`, cat: 'locker', kind: 'locker', group: `L${level}`, level, indoor: true, label, name: tr('보관함 {0}', label), where: `LEVEL ${level}`, detail: SMALL, more: tr('소형만 · {0} · 현금만 · 개관 시간에 이용', dims(SIZE.S)), sizes: ['S'], src: 'floor', moreSrc: 'faq' });
  }
}
// outside: three banks without a name on the official precinct map
for (const [key, side] of [['E', tr('동쪽')], ['SE', tr('남동쪽 · 무대 뒤편')], ['S', tr('남쪽')]]) {
  items.push({
    id: `locker-out-${key}`, cat: 'locker', kind: 'locker', group: 'out', level: 3, indoor: false, label: null,
    name: tr('야외 보관함 · {0}', side), where: 'Arena Street', detail: tr('소형 · 중형 · 대형'),
    more: tr('소형 {0} · 중형 {1} · 대형 {2} · 현금만 · 공연일 오전 10시 ~ 종연 1시간 후', yen(SIZE.S.price), yen(SIZE.M.price), yen(SIZE.L.price)), sizes: ['S', 'M', 'L'], src: 'terrace', moreSrc: 'faq',
  });
}
items.push({
  id: 'cloak-shop', anchor: 'shop-k-arena', cat: 'locker', kind: 'cloak', group: 'out', level: null, indoor: false, label: 'K-Arena Shop',
  name: tr('K-Arena Shop · 클로크'), where: 'Music Terrace', detail: tr('큰 짐 1개 {0}', yen(1000)),
  more: tr('맡긴 뒤에는 꺼낼 수 없음 · 종연 후 1시간 안에 찾아야 함 · 정해진 수량이 차면 접수 종료'), src: 'faq',
});

// toilets: blocks and stall counts as printed on the official maps
const wc = (id, level, name, stalls, extra = {}) => items.push({ id, cat: 'toilet', kind: 'toilet', group: `L${level}`, level, indoor: true, label: null, name, where: `LEVEL ${level}`, stalls, src: 'floor', ...extra });
wc('wc-1-L', 1, tr('화장실 · 게이트 {0} 사이', '101–102'), { women: 19, men: 4 }, { accessible: true });
wc('wc-1-R', 1, tr('화장실 · 게이트 {0} 사이', '103–104'), { women: 19, men: 4 }, { accessible: true });
wc('wc-3-L', 3, tr('화장실 · 게이트 {0} 쪽', '301'), { women: 18, men: 6 }, { accessible: true, ostomate: true });
wc('wc-3-R', 3, tr('화장실 · 게이트 {0} 쪽', '304'), { women: 18, men: 6 }, { accessible: true, ostomate: true });
items.push({ id: 'nursing-3', cat: 'toilet', kind: 'nursing', group: 'L3', level: 3, indoor: true, label: null, name: tr('수유실'), where: 'LEVEL 3', detail: tr('North Entrance 쪽 끝'), src: 'floor' });
wc('wc-4-L', 4, tr('화장실 · 보관함 {0} 쪽', '4A'), { women: 25, men: 4 });
wc('wc-4-R', 4, tr('화장실 · 보관함 {0} 쪽', '4B'), { women: 25, men: 4 });
wc('wc-5-L', 5, tr('휠체어 우선 화장실 · 게이트 {0} 부근', '503–504'), null, { kind: 'accessible', accessible: true });
wc('wc-5-R', 5, tr('휠체어 우선 화장실 · 게이트 {0} 부근', '509–510'), null, { kind: 'accessible', accessible: true });
wc('wc-7f-L', 7, tr('화장실 · 앞쪽 복도 (보관함 {0} 옆)', '7A'), { women: 19, men: 6 });
wc('wc-7f-R', 7, tr('화장실 · 앞쪽 복도 (보관함 {0} 옆)', '7B'), { women: 19, men: 6 });
wc('wc-7w-L', 7, tr('여성 화장실 · 게이트 {0} 사이', '702–703'), { women: 8 });
wc('wc-7w-R', 7, tr('여성 화장실 · 게이트 {0} 사이', '710–711'), { women: 8 });
wc('wc-7m-L', 7, tr('남성 화장실 · 게이트 {0} 사이', '705–706'), { men: 4 });
wc('wc-7m-R', 7, tr('남성 화장실 · 게이트 {0} 사이', '707–708'), { men: 4 });
// outside (official precinct map); those under the North Gate stair and on Arena Street are the
// ones open before the doors (FAQ). The map marks the women's and the men's toilets under the
// stair separately, one on each side of it: one item each.
items.push(
  { id: 'wc-north-gate-w', cat: 'toilet', kind: 'toilet', group: 'out', level: 1, indoor: false, label: null, name: tr('야외 여성 화장실 · North Gate 계단 아래'), where: tr('지상 1층'), stalls: { women: 10 }, beforeDoors: true, more: tr('개장 전에도 이용할 수 있는 화장실 · 공식 지도의 표시 위치: 계단에서 Bay Tent · P1 주차장 쪽 옆'), src: 'terrace', moreSrc: 'faq' },
  { id: 'wc-north-gate-m', cat: 'toilet', kind: 'toilet', group: 'out', level: 1, indoor: false, label: null, name: tr('야외 남성 화장실 · North Gate 계단 아래'), where: tr('지상 1층'), stalls: { men: 4 }, beforeDoors: true, more: tr('개장 전에도 이용할 수 있는 화장실 · 공식 지도의 표시 위치: 계단에서 정원(슬로프) 쪽 옆'), src: 'terrace', moreSrc: 'faq' },
  { id: 'wc-out-S', cat: 'toilet', kind: 'toilet', group: 'out', level: 3, indoor: false, label: null, name: tr('야외 화장실 · South Entrance 쪽'), where: 'Arena Street', stalls: { women: 4, men: 2 }, beforeDoors: true, more: tr('개장 전에도 이용할 수 있는 화장실'), src: 'terrace', moreSrc: 'faq' },
  { id: 'wc-out-shop', cat: 'toilet', kind: 'accessible', group: 'out', level: null, indoor: false, label: null, name: tr('K-Arena Shop 건물 화장실'), where: 'Music Terrace', detail: tr('휠체어 우선 화장실(기저귀 교환대) 2 · 남녀 공용 1 (지도 표기)'), accessible: true, src: 'terrace' },
);

// kiosks: the names are those of the official seat-map page (売店1A …); what each sells is
// the official kiosk map of the shop guide (uploaded 2026-12)
const B = { A: 'Asahi', S: 'Suntory', B: 'Budweiser' };
const P = {
  nikka: tr('블랙닛카 하이볼'), kaku: tr('가쿠 하이볼'), sour: tr('레몬 사와'), churros: tr('추로스'), ice: tr('아이스크림'), battery: tr('건전지'), bud: 'Budweiser',
};
for (const [label, brand, only] of [
  ['1A', B.B, [P.nikka, P.sour, P.churros, P.ice, P.battery]],
  ['1B', B.B, [P.kaku, P.sour, P.churros, P.ice, P.battery]],
  ['3A', B.A, [P.bud, P.churros, P.ice]],
  ['3B', B.S, [P.bud, P.churros, P.ice]],
  ['5A', B.A, [P.ice, P.battery]],
  ['5B', B.A, [P.churros]],
  ['5C', B.S, [P.churros]],
  ['5D', B.S, [P.ice, P.battery]],
  ['7A', B.A, [P.ice]],
  ['7B', B.B, [P.ice]],
  ['7C', B.S, [P.ice, P.battery]],
]) {
  const level = Number(label[0]);
  items.push({
    id: `kiosk-${label}`, cat: 'kiosk', kind: 'kiosk', group: `L${level}`, level, indoor: true, label, official: true,
    name: tr('매점 {0}', label), where: `LEVEL ${level}`, brand, only, detail: tr('{0} 상품', brand),
    more: `${tr('이 매점 한정: {0}', only.join(', '))} · ${tr('현금 불가')}`, src: 'seat', menuSrc: 'shopmap',
  });
}

const COMMON_MENU = [
  tr('페트병 음료'), tr('커피'), tr('몬스터 에너지'), tr('가라아게'), tr('가쓰산도'), tr('슈마이'), tr('다이야키'), tr('도넛'), tr('팝콘'), tr('베이글 칩'), tr('오니기리'), tr('오페라글라스'),
];

// --- information panels --------------------------------------------------------------------------
const n0 = (v) => v.toLocaleString('en-US');
const L = FACTS.lockers;
const stallText = (s) => [s.women ? tr('여성 {0}', s.women) : null, s.men ? tr('남성 {0}', s.men) : null].filter(Boolean).join(' · ');

const INFO = {
  locker: {
    title: tr('보관함 · 공식 안내'),
    lead: tr('코인 로커는 관내외 합쳐 최대 {0}개입니다. 관내에는 소형만 있고, 중형과 대형은 야외(Arena Street)에만 있습니다.', n0(L.total.value)),
    leadSrc: ['faq'],
    sections: [
      {
        title: tr('관내 (LEVEL 1 · 4 · 7)'),
        rows: [
          { k: tr('위치'), v: '1A–1G · 4A, 4B · 7A, 7B', note: 'LEVEL 1 · LEVEL 4 · LEVEL 7', src: 'floor' },
          { k: tr('수량'), v: tr('{0}개', n0(L.inside.count.value)), note: tr('소형만'), src: 'press' },
          { k: tr('소형'), v: yen(SIZE.S.price), note: dims(SIZE.S), src: 'faq' },
          { k: tr('이용 시간'), v: tr('개관 시간에 따름'), src: 'faq' },
        ],
      },
      {
        title: tr('야외 (Arena Street)'),
        rows: [
          { k: tr('위치'), v: tr('Arena Street 3곳'), note: tr('아레나 동쪽 · 남동쪽(무대 뒤편) · 남쪽'), src: 'terrace' },
          { k: tr('소형'), v: `${yen(SIZE.S.price)} · ${tr('{0}개', n0(L.outside.count.S.value))}`, note: dims(SIZE.S), src: 'press' },
          { k: tr('중형'), v: `${yen(SIZE.M.price)} · ${tr('{0}개', n0(L.outside.count.M.value))}`, note: dims(SIZE.M), src: 'press' },
          { k: tr('대형'), v: `${yen(SIZE.L.price)} · ${tr('{0}개', n0(L.outside.count.L.value))}`, note: dims(SIZE.L), src: 'press' },
          { k: tr('야외 합계'), v: tr('{0}개', n0(L.outside.sum.value)), note: '1,340 + 2,064 + 516', src: 'press' },
          { k: tr('이용 시간'), v: tr('공연일 오전 10시 ~ 종연 1시간 후'), src: 'faq' },
        ],
      },
      {
        title: tr('결제 · 동전 교환'),
        rows: [
          { k: tr('결제'), v: tr('현금만'), note: tr('관내에서 현금을 쓰는 곳은 코인 로커뿐입니다'), src: 'faq' },
          { k: tr('동전 교환기'), v: tr('각 층에 있음'), note: tr('1,000엔 지폐만 가능 · 신권 사용 가능 (5,000엔 · 10,000엔 지폐 불가)'), src: 'faq' },
        ],
      },
      {
        title: tr('큰 짐 (클로크)'),
        rows: [
          { k: tr('장소'), v: 'K-Arena Shop', note: tr('Music Terrace · 숍 영업 11:00–20:00 · 화요일 휴무 (공연일은 영업)'), src: 'shop' },
          { k: tr('요금'), v: tr('1개 {0} (세금 포함)', yen(L.cloak.price)), src: 'faq' },
          { k: tr('주의'), v: tr('맡긴 뒤에는 꺼낼 수 없음'), note: tr('종연 후 1시간 안에 찾아야 함 · 정해진 수량이 차면 접수 종료'), src: 'faq' },
          { k: tr('반입'), v: tr('큰 짐은 관내 · 객석에 가져갈 수 없음'), note: tr('자세한 기준은 공연마다 다릅니다'), src: 'faq' },
        ],
      },
    ],
    gaps: [
      tr('층별 · 보관함 구역별 수량은 운영사가 공개하지 않습니다. 팬 사이트의 수치는 싣지 않았습니다.'),
      tr('야외 보관함 3곳은 공식 지도에 이름이 없고, 곳별 수량도 공개되어 있지 않습니다.'),
      tr('3D 모델에서는 야외 보관함이 있는 방이 얕게 만들어져 있습니다. 실제 방은 더 깊고, 보관함이 더 여러 줄로 놓여 있습니다. Arena Street의 폭과 바깥쪽 울타리의 높이는 도면이 아니라 사진을 보고 맞춘 것입니다.'),
      tr('동전 교환기의 위치는 공식 지도에 표시되어 있지 않습니다.'),
      tr('클로크 접수 시간은 공식 FAQ에 나와 있지 않습니다. 위에 적은 시간은 K-Arena Shop의 영업 시간입니다.'),
      tr('3D 모델의 보관함 4A · 4B는 통로 바깥쪽 끝에 놓여 있습니다. 공식 지도에서는 통로의 객석 쪽입니다.'),
    ],
    sources: ['faq', 'press', 'floor', 'terrace', 'shop'],
  },
  toilet: {
    title: tr('화장실 · 공식 안내'),
    lead: tr('아래 숫자는 공식 지도에 변기 그림과 함께 인쇄된 수(여성 / 남성)입니다. 공연에 따라 남녀 배치가 바뀔 수 있습니다.'),
    leadSrc: ['floor'],
    sections: [
      {
        title: tr('관내'),
        rows: [
          { k: 'LEVEL 1', v: tr('2곳 · 각 {0}', stallText({ women: 19, men: 4 })), note: tr('휠체어 우선 화장실 있음 · 게이트 101–102, 103–104 사이'), src: 'floor' },
          { k: 'LEVEL 3', v: tr('2곳 · 각 {0}', stallText({ women: 18, men: 6 })), note: tr('휠체어 우선 화장실 (오스토메이트 대응) · 수유실 1곳'), src: 'floor' },
          { k: 'LEVEL 4', v: tr('2곳 · 각 {0}', stallText({ women: 25, men: 4 })), src: 'floor' },
          { k: 'LEVEL 5', v: tr('휠체어 우선 화장실 2곳만'), note: tr('일반 화장실은 LEVEL 4 또는 LEVEL 7'), src: 'floor' },
          { k: 'LEVEL 7', v: tr('앞쪽 복도 2곳 · 각 {0}', stallText({ women: 19, men: 6 })), note: tr('여성 전용 2곳 (각 8) · 남성 전용 2곳 (각 4)'), src: 'floor' },
          { k: tr('관내 합계'), v: stallText(FACTS.toilets.indoorSum), note: tr('지도에 인쇄된 숫자를 더한 값'), src: 'floor' },
        ],
      },
      {
        title: tr('야외'),
        rows: [
          { k: tr('North Gate 계단 아래'), v: stallText({ women: 10, men: 4 }), note: tr('지상 1층 · 계단 양옆에 여성 · 남성이 따로 있음'), src: 'terrace' },
          { k: tr('South Entrance 쪽'), v: stallText({ women: 4, men: 2 }), note: tr('Arena Street · 흡연실 옆'), src: 'terrace' },
          { k: tr('K-Arena Shop 건물'), v: tr('휠체어 우선 화장실(기저귀 교환대) 2 · 남녀 공용 1 (지도 표기)'), note: 'Music Terrace', src: 'terrace' },
        ],
      },
      {
        title: tr('이용 안내'),
        rows: [
          { k: tr('개장 전'), v: tr('야외 화장실만 이용 가능'), note: tr('North Gate 계단 아래 · South Entrance 쪽 바깥'), src: 'faq' },
          { k: tr('개장 후'), v: tr('관내 화장실 이용 가능'), note: tr('공연 티켓을 가진 사람만'), src: 'faq' },
          { k: tr('수유실 · 휠체어 우선'), v: tr('수유실은 관내, 휠체어 우선 화장실은 관내 · 야외'), src: 'faq' },
        ],
      },
    ],
    gaps: [
      tr('소변기 수와 세면대 수는 공개되어 있지 않습니다.'),
      tr('North Gate 계단 아래 여성 화장실과 K-Arena Shop 건물의 매장 · 화장실은 3D 모델에 아직 없습니다. 그곳의 표시는 공식 지도를 읽어 옮긴 대략적인 위치입니다.'),
    ],
    sources: ['floor', 'terrace', 'faq'],
  },
  kiosk: {
    title: tr('매점 · 공식 안내'),
    lead: tr('매점은 관내 {0}곳(LEVEL 1 · 3 · 5 · 7)에 있습니다. 산 음식과 음료는 객석에 가져갈 수 있습니다.', FACTS.kiosks.count.value),
    leadSrc: ['shop'],
    sections: [
      {
        title: tr('이용 안내'),
        rows: [
          { k: tr('영업 시간'), v: tr('공연일 · 공연 시간에 따름'), src: 'shop' },
          { k: tr('결제'), v: tr('신용카드 · 전자화폐 · QR 결제'), note: tr('현금은 쓸 수 없습니다'), src: 'shop' },
          { k: tr('외국어 메뉴'), v: tr('영어 · 중국어 · 한국어'), src: 'shop' },
          { k: tr('자동판매기'), v: tr('관내에 없음'), src: 'faq' },
        ],
      },
      {
        title: tr('모든 매점 공통 메뉴'),
        text: COMMON_MENU.join(' · '),
        src: 'shopmap',
      },
      {
        title: tr('매점별 (공식 매점 지도)'),
        rows: items.filter((it) => it.cat === 'kiosk').map((it) => ({ k: it.name, v: it.detail, note: tr('이 매점 한정: {0}', it.only.join(', ')), src: 'shopmap' })),
      },
      {
        title: tr('라운지 · 바'),
        rows: [
          { k: 'Lounge 5', v: tr('LEVEL 5 · 약 {0}석', FACTS.kiosks.lounge5.seats), note: tr('핫 스낵은 옆의 매점 2곳에서만 판매'), src: 'shop' },
          { k: 'Arena Bar 7', v: tr('LEVEL 7 · {0}석', FACTS.kiosks.arenaBar7.seats), note: tr('18:00–23:00 (주문 마감 22:00) · 공연일은 공연 시간에 따름 · 현금 불가'), src: 'shop' },
        ],
      },
    ],
    gaps: [
      tr('매점 이름(1A 등)은 공식 좌석 안내 페이지의 표기이고, 플로어 맵에는 번호 없이 DRINK로만 표시됩니다.'),
      tr('가격은 여기에 싣지 않았습니다. 공식 숍 가이드의 메뉴(PDF)를 확인하세요. 공연에 따라 일부 매점은 이용할 수 없는 경우가 있습니다.'),
      tr('3D 모델의 매점 5B · 5C는 콘코스의 객석 쪽에 있습니다. 공식 지도에서는 콘코스 건너편, Lounge 5의 양 모서리입니다.'),
    ],
    sources: ['shop', 'shopmap', 'seat', 'faq'],
  },
};

/** Building LEVEL a seat is reached from (its concourse). */
function seatLevel(seat) {
  if (!seat) return null;
  if (seat.kind === 'vip' || seat.tier === 6) return 6;
  return seat.tier;
}

export const K_ARENA_FACILITIES = Object.freeze({
  venue: 'k-arena-yokohama',
  checked: CHECKED,
  sources: SOURCES,
  categories: CATEGORIES,
  groups: GROUPS,
  items: Object.freeze(items.map((it) => Object.freeze({ official: true, anchor: it.id, ...it }))),
  facts: FACTS,
  info: INFO,
  levelY: LEVEL_Y,
  seatLevel,
});

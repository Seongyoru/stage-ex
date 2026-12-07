import { language, tr } from './i18n.js';
// Interface of the facility layer: the "편의시설" block of the control panel (category
// switches, the places nearest to the current seat, the list by level), the card of the
// selected place, and the information panel of a category. Plain DOM, like ui.js.
// Everything shown comes from the venue's facility data (official facts with sources).
import { h, append, clear, icon } from './dom.js';
import { facilityIcon } from './facilities.js';

const metres = (v) => `${Math.round(v).toLocaleString(language)} m`;

function badge(def, size = 15) {
  return h('span', { class: `fac-badge fac-${def.cat}`, 'aria-hidden': 'true' }, icon(facilityIcon(def), size));
}

/** One line of official facts for a place (stall counts, sizes, what a kiosk sells). */
export function factLine(def) {
  const parts = [];
  if (def.stalls) {
    if (def.stalls.women) parts.push(tr('여성 {0}', def.stalls.women));
    if (def.stalls.men) parts.push(tr('남성 {0}', def.stalls.men));
  }
  if (def.detail) parts.push(def.detail);
  if (def.accessible && def.kind === 'toilet') parts.push(def.ostomate ? tr('휠체어 우선 (오스토메이트 대응)') : tr('휠체어 우선'));
  return parts.join(' · ');
}

function sourceLine(data, ids, prefix = tr('출처')) {
  const list = [...new Set(ids)].map((id) => data.sources[id]).filter(Boolean);
  const out = h('p', { class: 'fac-src' }, `${prefix}: `);
  list.forEach((s, i) => {
    if (i) out.append(', ');
    out.append(h('a', { href: s.url, target: '_blank', rel: 'noopener noreferrer' }, s.title));
  });
  out.append(` · ${tr('{0} 확인', data.checked)}`);
  return out;
}

const whoText = (who) => (who === 'women' ? tr('여성 화장실') : who === 'men' ? tr('남성 화장실') : null);

/**
 * The block in the control panel.
 *   app: { s, facilities, facilityData, toggleFacilityCategory(cat, on), selectFacility(id) }
 *   → { el, sync() }
 */
export function facilityBlock(app, openInfo) {
  const data = app.facilityData;
  const chips = new Map();
  const chipRow = h('div', { class: 'fac-chips', role: 'group', 'aria-label': tr('편의시설 표시') });
  for (const c of data.categories) {
    const b = h('button', { type: 'button', class: `fac-chip fac-${c.id}`, 'aria-pressed': 'false', title: tr('{0} 표시 켜기 / 끄기', c.name), onClick: () => app.toggleFacilityCategory(c.id) },
      icon(c.icon, 17), h('span', null, c.name));
    chips.set(c.id, b);
    chipRow.append(b);
  }
  const near = h('div', { class: 'fac-near', hidden: true });
  const list = h('div', { class: 'fac-list' });
  const hint = h('p', { class: 'hint tight' }, tr('종류를 켜면 3D 화면에 표시되고, 아래 목록에서 고르면 그곳으로 이동합니다.'));
  const infoRow = h('div', { class: 'fac-info-row' }, data.categories.map((c) =>
    h('button', { type: 'button', class: 'fac-info-btn', title: tr('{0} 안내', c.name), 'aria-label': tr('{0} 안내', c.name), onClick: () => openInfo(c.id) }, icon('info', 14), h('span', null, c.name))));
  const el = h('section', { class: 'pane fac-block', id: 'fac-block', 'aria-label': tr('편의시설') },
    h('h2', null, tr('편의시설')), chipRow, near, list, hint,
    h('h3', { class: 'fac-sub' }, tr('공식 정보')), infoRow,
    h('p', { class: 'fac-src' }, tr('K-Arena Yokohama 공식 사이트 · 운영사 보도자료 기준 · {0} 확인', data.checked)));

  const row = (it, extra) => {
    const d = it.def;
    const sub = [extra?.sub ?? d.where, factLine(d)].filter(Boolean).join(' · ');
    const b = h('button', { type: 'button', class: 'fac-row', disabled: !it.pos, onClick: () => app.selectFacility(d.id) },
      badge(d), h('span', { class: 'fac-row-text' }, h('b', null, extra?.title ?? d.name), sub ? h('small', null, sub) : null,
        !it.modelled ? h('small', { class: 'fac-tag' }, tr('3D 모델에 없음 · 공식 지도 기준 위치')) : null),
      extra?.right ? h('span', { class: 'fac-dist' }, extra.right) : null);
    if (app.s.fac === d.id) b.classList.add('on');
    return b;
  };

  const sync = () => {
    const s = app.s;
    const fac = app.facilities;
    for (const [id, b] of chips) b.setAttribute('aria-pressed', String(!!s.facShow[id]));

    // nearest to the current seat
    clear(near);
    const rows = s.mode === 'seat' && s.seat ? fac.nearest(s.seat) : [];
    near.hidden = rows.length === 0;
    if (rows.length) {
      append(near, [h('h3', { class: 'fac-sub' }, tr('이 좌석에서 가까운 곳')),
        rows.map((r) => row(r.it, { title: whoText(r.who) ? `${whoText(r.who)} · ${r.it.def.where}` : r.it.def.name, sub: whoText(r.who) ? r.it.def.name : r.it.def.where, right: tr('직선 {0}', metres(r.dist)) })),
        h('p', { class: 'hint tight' }, tr('좌석이 있는 층의 시설을 먼저 고르고, 그 층에 없으면 높이가 가장 가까운 층에서 고릅니다. 거리는 이 3D 모델에서 잰 직선거리(공식 수치 아님)이며, 실제로 걷는 길(게이트 · 계단)은 더 깁니다.'))]);
    }

    // list by level, for the categories that are on
    clear(list);
    const on = data.categories.filter((c) => s.facShow[c.id]).map((c) => c.id);
    hint.hidden = on.length > 0;
    for (const g of data.groups) {
      const its = fac.items.filter((it) => it.def.group === g.id && on.includes(it.def.cat));
      if (!its.length) continue;
      its.sort((a, b) => on.indexOf(a.def.cat) - on.indexOf(b.def.cat));
      append(list, [h('h3', { class: 'fac-sub' }, g.name, h('span', { class: 'view-count' }, String(its.length))), its.map((it) => row(it))]);
    }
  };
  return { el, sync };
}

/** Compact row for the seat readout: the nearest places as buttons. */
export function nearestChips(app, seat) {
  const rows = app.facilities.nearest(seat);
  if (!rows.length) return null;
  return h('div', { class: 'hud-near' },
    h('span', { class: 'hud-near-label', title: tr('이 3D 모델에서 잰 직선거리입니다(공식 수치 아님). 실제로 걷는 길은 더 깁니다.') }, tr('가까운 곳 (직선)')),
    rows.map((r) => {
      const d = r.it.def;
      const who = whoText(r.who);
      const title = `${who && !d.name.startsWith(who) ? `${who} · ` : ''}${d.name} · ${d.where} · ${tr('직선 {0}', metres(r.dist))}`;
      const text = d.cat === 'toilet' ? (r.who === 'women' ? tr('여') : r.who === 'men' ? tr('남') : '') : d.label || '';
      return h('button', { type: 'button', class: `hud-near-chip fac-${d.cat}`, title, 'aria-label': title, onClick: () => app.selectFacility(d.id) },
        icon(facilityIcon(d), 14), text ? h('b', null, text) : null, h('span', null, metres(r.dist)), r.sameLevel ? null : h('small', null, `L${d.level}`));
    }));
}

/** Readout of the selected place (goes into the HUD). */
export function facilityCard(app, it, openInfo) {
  const data = app.facilityData;
  const d = it.def;
  const s = app.s;
  const line = factLine(d);
  const place = [d.where, d.indoor ? tr('관내') : tr('야외')].join(' · ');
  const srcs = [d.src, d.moreSrc, d.menuSrc].filter(Boolean); // where the place is shown + where its facts are stated
  const canPlan = it.plan; // inside the building, or on the walk round it (Arena Street)
  return [
    h('div', { class: 'hud-main' },
      h('div', { class: 'fac-card-title' }, badge(d, 17), h('b', null, d.name), h('small', null, place)),
      line ? h('div', { class: 'fac-card-line' }, line) : null,
      d.more ? h('div', { class: 'fac-card-more' }, d.more) : null,
      it.modelled ? null : h('div', { class: 'fac-card-more warn-text' }, tr('3D 모델에 아직 없는 곳입니다. 표시는 공식 지도를 읽어 옮긴 대략적인 위치입니다.')),
      sourceLine(data, srcs)),
    h('div', { class: 'fac-actions' },
      canPlan && s.mode !== 'levels' ? h('button', { type: 'button', class: 'ghost-btn small', onClick: () => app.showFacilityPlan(d.id) }, tr('층 평면에서 보기')) : null,
      canPlan && s.mode === 'levels' ? h('button', { type: 'button', class: 'ghost-btn small', onClick: () => app.selectFacility(d.id) }, tr('가까이에서 보기')) : null,
      h('button', { type: 'button', class: 'ghost-btn small', onClick: () => openInfo(d.cat) }, tr('공식 안내')),
      s.seat ? h('button', { type: 'button', class: 'ghost-btn small', onClick: () => app.sitCurrent() }, tr('좌석으로 돌아가기')) : null,
      h('button', { type: 'button', class: 'tool', 'aria-label': tr('선택 해제'), title: tr('선택 해제'), onClick: () => app.clearFacility() }, icon('close', 16))),
  ];
}

/** Information panel of one category (dialog body). */
export function facilityInfo(data, cat) {
  const info = data.info[cat];
  const root = h('div', { class: 'doc fac-doc' });
  if (!info) return root;
  append(root, [h('p', { class: 'lead' }, info.lead), info.leadSrc ? sourceLine(data, info.leadSrc) : null]);
  for (const sec of info.sections) {
    root.append(h('h3', null, sec.title));
    if (sec.text) root.append(h('p', null, sec.text));
    if (sec.rows) {
      root.append(h('table', { class: 'facts' }, h('tbody', null, sec.rows.map((r) =>
        h('tr', null, h('th', { scope: 'row' }, r.k), h('td', null, r.v, r.note ? h('small', null, r.note) : null))))));
    }
    const ids = [...(sec.rows || []).map((r) => r.src), sec.src].filter(Boolean);
    if (ids.length) root.append(sourceLine(data, ids));
  }
  if (info.gaps?.length) {
    append(root, [h('h3', null, tr('공개되지 않은 것 · 3D 모델과 다른 점')), h('ul', { class: 'fac-gaps' }, info.gaps.map((g) => h('li', null, g)))]);
  }
  root.append(h('p', { class: 'note' }, tr('이 화면의 숫자는 모두 운영사가 공개한 자료에서 옮긴 것이고, 추정값은 싣지 않았습니다. 합계라고 적은 값은 공개된 숫자를 더한 것입니다. 화장실과 야외 보관함의 위치 설명(게이트 번호 · 방향)은 공식 지도를 보고 붙인 것으로, 공식 명칭이 아닙니다. 공연에 따라 운영이 달라질 수 있으니 방문 전에 공식 사이트를 확인하세요.')),
    sourceLine(data, info.sources, tr('전체 출처')));
  return root;
}

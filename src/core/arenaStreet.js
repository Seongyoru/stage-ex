// Arena Street: the public walk at Arena Deck level (LEVEL 3) along both flanks of the
// building and round the stage end, with the outdoor coin-locker rooms, the outdoor toilets,
// the smoking room and the ticket counter. One table of sections and stations, shared by the
// geometry (arena/exterior), the interior that has to keep clear of it (arena/structure) and
// the facility markers (site/precinct), so that the three cannot drift apart.
//
// Sources and their weight:
//  - WHAT is on the walk and in WHICH ORDER: the operator's precinct map
//    (k-arena.com/shopguide, terrace_map). Stations are fractions of the flank length read off
//    that map; the map is a diagram, so they are good to about 3 m.
//  - The SECTION (widths, heights, the screen): measured on visitors' photos taken on the walk
//    and from the street, 2023-2025. These are estimates of about +-15 %, not drawing dimensions.
//  - Locker rooms: in reality deep rooms inside the building line. The model only has the
//    depth of its flank service zone, so they are shallow here (see alcove below).
// Nothing in this file is a figure to show to visitors.
import { LEVEL_Y, ROOF_OUTLINE } from './envelope.js';
import { SPEC } from './spec.js';

const [SCX, SCZ] = ROOF_OUTLINE[0]; // stage-end corner of the house-right flank
const [SHX, SHZ] = ROOF_OUTLINE[1]; // shoulder
const T_FLANK = Math.hypot(SHX - SCX, SHZ - SCZ); // 126.39 m
const DX = (SHX - SCX) / T_FLANK;
const DZ = (SHZ - SCZ) / T_FLANK;
const r2 = (v) => Math.round(v * 100) / 100;

/**
 * Flank frame of side sg (+1 = house right = south flank, -1 = house left = east flank):
 * t = metres from the stage-end corner toward the entrance end, n = metres outward from the
 * face of the white upper volume (= the roof outline). Returns [x, z] in world metres.
 */
export const flankPoint = (sg, t, n = 0) => [sg * (SCX + DX * t + DZ * n), SCZ + DZ * t - DX * n];
/** Stage-end frame: x = world x, n = metres outward (toward -z) from the stage-end face. */
export const stagePoint = (x, n = 0) => [x, SCZ - n];
/** Plan directions of a flank: along (stage end -> entrance end) and outward normal. */
export const flankDir = (sg) => ({ along: [sg * DX, DZ], out: [sg * DZ, -DX] });

const FLANK = Object.freeze({
  recess: 2.5, // the LEVEL 3 wall stands this far behind the face of the upper volume
  out: 2.0, // the deck edge stands this far outside it: clear walk about 4.5 m
  wallEnd: r2(T_FLANK - SPEC.facade.rearWall.wallLineInsideEaveEdge_m), // 108.39: the entrance-facet wall meets the flank
  // Entrance ends (added by the geometry builder; site/precinct/layout.js takes its deck outline from them):
  // south flank: the walk meets the Arena Deck at wallEnd, the deck edge runs on at n = +out, and the
  // tall screen stops at southScreenTo, where the deck's own railing takes over;
  // east flank: the Arena Deck (East Gate end) begins at eastDeckFrom and lies outside n = +out up to
  // wallEnd, so the walk has no kerb or screen from there on.
  southScreenTo: 110.0,
  eastDeckFrom: 96.47,
});
const STAGE = Object.freeze({
  recess: 0.42, // unchanged wall line of the stage end (the backstage cores stand right behind it)
  out: 3.0, // the walk is narrower here and wholly outside the upper volume
});

// where two offset lines meet at a stage-end corner (t on the flank, may be negative)
const tAt = (nFlank, nStage) => (DX * nFlank - nStage) / DZ;
const corner = (sg, nFlank, nStage) => flankPoint(sg, tAt(nFlank, nStage), nFlank);

const ZONES = Object.freeze({
  // colour of the locker doors and of the room door; which colour is on which side is taken
  // from a visitor's walk-through video (not an operator statement)
  S: Object.freeze({ name: 'south flank', color: '#0A55AE' }), // blue
  SE: Object.freeze({ name: 'stage end', color: '#6A3D85' }), // purple
  E: Object.freeze({ name: 'east flank', color: '#C0321F' }), // red
});

/**
 * Doors and openings along the walk. side: 'S' (house-right flank, sg +1), 'E' (house-left
 * flank, sg -1) or 'SE' (stage end). at = t on a flank, world x on the stage end.
 * kind: locker | toilet | smoking | ticket | service. open = modelled standing open with the
 * room behind it; closed doors have nothing behind them.
 */
const DOORS = Object.freeze(
  [
    // south flank: locker rooms from the stage-end corner to t = 63.7, then smoking room, toilets, plain wall
    { id: 'S-locker-1', side: 'S', kind: 'locker', at: 4.2, w: 1.0, open: false },
    { id: 'S-locker-2', side: 'S', kind: 'locker', at: 23.4, w: 1.0, open: true },
    { id: 'S-locker-3', side: 'S', kind: 'locker', at: 42.6, w: 1.0, open: true },
    { id: 'S-locker-4', side: 'S', kind: 'locker', at: 62.0, w: 1.0, open: true },
    { id: 'S-smoking', side: 'S', kind: 'smoking', at: 69.4, w: 0.95, open: false },
    { id: 'S-toilet', side: 'S', kind: 'toilet', at: 80.4, w: 2.0, open: false }, // recessed double doorway; men toward the South Entrance, women toward the stage
    { id: 'S-service-1', side: 'S', kind: 'service', at: 92.9, w: 1.8, open: false },
    { id: 'S-service-2', side: 'S', kind: 'service', at: 104.1, w: 0.95, open: false },
    // east flank: locker rooms from the stage-end corner to t = 63.4, plain wall, ticket counter near the North Entrance
    { id: 'E-locker-1', side: 'E', kind: 'locker', at: 4.2, w: 1.0, open: false },
    { id: 'E-locker-2', side: 'E', kind: 'locker', at: 23.4, w: 1.0, open: true },
    { id: 'E-locker-3', side: 'E', kind: 'locker', at: 42.6, w: 1.0, open: true },
    { id: 'E-locker-4', side: 'E', kind: 'locker', at: 62.0, w: 1.0, open: true },
    { id: 'E-ticket', side: 'E', kind: 'ticket', at: 83.7, w: 3.5, open: false }, // roller shutter 3.5 x 2.3 m, service door and intercom beside it
    { id: 'E-service-1', side: 'E', kind: 'service', at: 100.0, w: 0.95, open: false },
    // stage end: one locker room behind the whole wall, three doors
    { id: 'SE-locker-1', side: 'SE', kind: 'locker', at: -15.5, w: 1.0, open: false },
    { id: 'SE-locker-2', side: 'SE', kind: 'locker', at: 0, w: 1.0, open: true },
    { id: 'SE-locker-3', side: 'SE', kind: 'locker', at: 15.5, w: 1.0, open: false },
  ].map((d) => Object.freeze(d)),
);

export const ARENA_STREET = Object.freeze({
  y: LEVEL_Y[3], // 7.27, flush with the Arena Deck
  soffitY: SPEC.facade.flankWalls.louvreBandTop_m, // 10.3: underside of the white upper volume, covers n <= 0
  tFlank: T_FLANK,
  flank: FLANK,
  stage: STAGE,
  wallT: 0.25, // thickness of the LEVEL 3 wall along the walk, inward of its face
  // darker band of paving along the walk, as a range of n on the flanks (added by the geometry
  // builder: measured on video frame aC5_f3 at 0.41-0.56 of the width from the wall; the Arena
  // Deck continues it past the charcoal end column, photo miho_03)
  band: Object.freeze([-0.75, -0.1]),
  // outer edge: concrete kerb with a black steel screen (paired flat-bar posts, wide horizontal
  // slats in the upper part, fine vertical bars below) over a white fascia band
  kerb: Object.freeze({ h: 0.15, w: 0.2 }),
  screen: Object.freeze({ h: 1.9, postPitch: 1.5, slatShare: 0.42, slats: 5, color: '#1E2023' }),
  fascia: Object.freeze({ y0: 5.3, slab: 0.35 }), // white band from y0 up to the deck level; deck slab thickness
  wall: Object.freeze({ plinthH: 0.65, panelW: 0.6, panelColor: '#C9CCCE', doorH: 2.1 }),
  // recessed doorway of a door of kind 'toilet': the leaves stand `depth` behind the wall face, in
  // a box with a shell `shell` thick (arena/exterior builds it, arena/structure steps its lining
  // back round it)
  toiletRecess: Object.freeze({ depth: 0.6, shell: 0.05 }),
  // Entrance ends (added in the repair pass): a flat white soffit lies over the forecourt in front
  // of the entrance-facet wall, from that wall out past the end column of the facade row (photos
  // fab44_5161 and miho_03 for the south end, video frame aC5_f5 for the north end). soffitY = top
  // of the mural (plinth 0.65 + picture 3.3 + frame 0.03 above the deck); the walk's own soffit
  // stays at soffitY above and meets it in a step at the mouth of the walk. beyondColumn = how far
  // the soffit runs on past the outer face of the end column. Estimated from those photos.
  forecourt: Object.freeze({ soffitY: 11.25, beyondColumn: 0.3 }),
  // locker room as modelled behind an open door: n from the wall's inner face to the back wall
  alcove: Object.freeze({ back: -4.5, halfLen: 3.2 }),
  // one locker column: four medium doors over one large one
  locker: Object.freeze({ colW: 0.39, depth: 0.65, h: 1.7, medium: 4, large: 1 }),
  zones: ZONES,
  doors: DOORS,
  /** Inner (wall side) and outer (deck edge) corner of the walk at the stage end of side sg. */
  wallCorner: (sg) => corner(sg, -FLANK.recess, -STAGE.recess),
  edgeCorner: (sg) => corner(sg, FLANK.out, STAGE.out),
  /** Flank stations (t) of those two corners: about -1.16 and -2.27. */
  tWallCorner: tAt(-FLANK.recess, -STAGE.recess),
  tEdgeCorner: tAt(FLANK.out, STAGE.out),
});

/** World [x, z] of the middle of a door on the wall face, and the plan direction it faces. */
export function doorPlace(d) {
  if (d.side === 'SE') return { p: stagePoint(d.at, -STAGE.recess), facing: [0, -1], along: [1, 0] };
  const sg = d.side === 'S' ? 1 : -1;
  const f = flankDir(sg);
  return { p: flankPoint(sg, d.at, -FLANK.recess), facing: f.out, along: f.along };
}
export const streetDoor = (id) => DOORS.find((d) => d.id === id);

/**
 * Which door stands for each facility marker of the app (ids of src/data/k-arena-facilities.js):
 * the middle door of each locker room, and the toilet doorway.
 */
export const STREET_FACILITY_DOORS = Object.freeze({
  'locker-out-S': 'S-locker-3',
  'locker-out-SE': 'SE-locker-2',
  'locker-out-E': 'E-locker-3',
  'wc-out-S': 'S-toilet',
});

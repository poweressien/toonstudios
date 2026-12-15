// Prefabs: ready-made set layouts. In a script:  "prefabs":[{"id":"classroom","at":[0,0],"face":0}]
// Coordinates below are in metres around the prefab's centre (front/entrance toward +Z); expandPrefab converts to ToonStudio units.
// [prop id, x, z, face(deg), y(m, optional)]
const U = 1.75;
export const PREFABS = {
  classroom: { about: 'School classroom: blackboard, teacher desk, 6 pupil benches facing the board', items: [
    ['blackboard-stand', 0, -3.4, 0], ['teacher-desk', 0, -2.5, 0], ['globe-desk', 0.6, -2.5, 0, 0.75], ['wall-chart-board', 2.6, -3.5, 0, 0.9], ['flag-pole', -3.4, -3.2, 0],
    ['school-bench-desk-3', -1.9, -0.7, 180], ['school-bench-desk-3', 1.9, -0.7, 180], ['school-bench-desk-3', -1.9, 0.8, 180], ['school-bench-desk-3', 1.9, 0.8, 180],
    ['school-bench-desk-3', -1.9, 2.3, 180], ['school-bench-desk-3', 1.9, 2.3, 180], ['school-bag', -2.9, 3.1, 20], ['books-stack', 0.5, -2.2, 0, 0.75]] },
  village_compound: { about: 'Village compound: round huts, house, fire, water pot, tree', items: [
    ['village-hut-round', -4, -3, 20], ['village-hut-round', 4, -3.5, -15], ['village-house-rect', 0, -6, 0], ['big-tree-shade', 6, 2, 0],
    ['three-stone-fire', -0.5, 0.5, 0], ['firewood-stack', 1.4, 0.2, 90], ['water-pot-clay', -3, 0.8, 0], ['mortar-pestle', 2.6, 1.6, 0], ['calabash-bowl', -1.8, 1.4, 0],
    ['broom-standing', 3.4, -1.5, 0], ['sleeping-mat', -1.2, 2.4, 10], ['banana-plant', -7, 1, 0], ['banana-plant', -6.2, 2.6, 0], ['cassava-plant', 7.5, -3, 0]] },
  market: { about: 'Open-air market: 4 stalls with goods, canopy, sacks, baskets', items: [
    ['market-ground-12m', 0, 0, 0], ['market-table-goods', -3.5, -2.5, 0], ['market-table-goods', 0, -2.5, 0], ['market-table-goods', 3.5, -2.5, 0],
    ['mama-put-canopy', -4, 2.5, 0], ['yam-heap', 1.5, 2.2, 0], ['pepper-tomato-pile', 3.4, 2.4, 0], ['basket-produce', 0, 3.2, 0], ['rice-sack-pile', 5, -0.2, 0],
    ['fruit-stand-cart', -1.6, 1.0, 20], ['plastic-table', -4, 2.5, 0], ['bread-tray', 2.4, -1.2, 0, 0.8]] },
  street: { about: 'City street junction with sidewalks, lamps, signals, bus stop and billboard', items: [
    ['road-junction-12m', 0, 0, 0], ['sidewalk-10m', 0, -6.8, 0], ['sidewalk-10m', 0, 6.8, 0], ['lamp-post-modern', -6.5, -6.8, 0], ['lamp-post-modern', 6.5, 6.8, 180],
    ['traffic-light', 6.5, -6.8, 0], ['road-sign-post', -6.5, 6.8, 0], ['bus-stop-shelter', 2.5, 7.4, 180], ['billboard-large', -8, -9, 0], ['trash-bin', -3, 6.8, 0], ['electric-pole', 8, 4, 0]] },
  church: { about: 'Church interior: 8 pews, pulpit, altar, cross, speakers', items: [
    ['altar-table', 0, -5, 0], ['cross-standing', 0, -5.8, 0], ['pulpit', -3, -4.6, 0], ['loudspeaker-stack', 4, -5, 0], ['loudspeaker-stack', -5, -5, 0],
    ['church-pew', -2.2, -1.8, 0], ['church-pew', 2.2, -1.8, 0], ['church-pew', -2.2, 0, 0], ['church-pew', 2.2, 0, 0], ['church-pew', -2.2, 1.8, 0], ['church-pew', 2.2, 1.8, 0], ['church-pew', -2.2, 3.6, 0], ['church-pew', 2.2, 3.6, 0]] },
  hospital_ward: { about: 'Hospital ward: 4 beds, drip stands, nightstands, wheelchair', items: [
    ['hospital-bed', -2.4, -1.8, 90], ['hospital-bed', -2.4, 0.4, 90], ['hospital-bed', 2.4, -1.8, -90], ['hospital-bed', 2.4, 0.4, -90],
    ['iv-stand', -1.2, -1.8, 0], ['iv-stand', 1.2, 0.4, 0], ['nightstand', -3.6, -0.7, 0], ['nightstand', 3.6, -0.7, 0], ['wheelchair', 0, 2.6, 180], ['hospital-signpost', 0, -3.6, 0]] },
  living_room: { about: 'Living room: sofa, armchairs, coffee table, TV, curtains, fan', items: [
    ['sofa-3seat', 0, 1.2, 180], ['armchair', -2.2, 0, 90], ['armchair', 2.2, 0, -90], ['coffee-table', 0, -0.1, 0], ['tv-stand-tv', 0, -2.6, 0],
    ['window-curtains', 3.2, -2.9, 0, 0.3], ['wall-clock', -3, -2.95, 0, 1.9], ['radio-portable', -1.1, -2.5, 0, 0.5]] },
  bedroom: { about: 'Bedroom: bed, nightstands, dresser, mirror, mat', items: [
    ['bed-double', 0, -1.4, 0], ['nightstand', -1.5, -2.4, 0], ['nightstand', 1.5, -2.4, 0], ['dresser-mirror', 3, 0, -90], ['wall-mirror', -3, -0.5, 90, 0.4], ['trunk-box', 0, 0.9, 0], ['window-curtains', 0, -3, 0, 0.3]] },
  football_pitch: { about: 'Football pitch with two goals and a ball', items: [
    ['football-pitch-lines', 0, 0, 0], ['goalpost-football', 0, -10, 0], ['goalpost-football', 0, 10, 180], ['football', 0, 0, 0]] },
  wedding_event: { about: 'Outdoor wedding/party: canopy, tables, chairs, arch, stage, speakers', items: [
    ['event-canopy-6x6', -4, 1, 0], ['event-canopy-6x6', 4, 1, 0], ['plastic-table', -4, 1, 0], ['plastic-table', 4, 1, 0], ['plastic-chair', -5, 1, 90], ['plastic-chair', -3, 1, -90], ['plastic-chair', 3, 1, 90], ['plastic-chair', 5, 1, -90],
    ['podium-stage', 0, -5, 0], ['wedding-arch-flowers', 0, -5.2, 0, 0.35], ['loudspeaker-stack', -3, -5, 20], ['loudspeaker-stack', 3, -5, -20], ['microphone-stand', 1, -4.6, 0, 0.35]] },
  office: { about: 'Office: 3 computer desks, reception counter, filing cabinet, printer, water dispenser', items: [
    ['reception-counter', 0, 3.2, 0], ['office-computer-desk', -3, -1, 180], ['office-computer-desk', 0, -1, 180], ['office-computer-desk', 3, -1, 180],
    ['filing-cabinet', -4.5, -3, 0], ['printer-copier', 4.2, -3, 0], ['water-dispenser', 4.6, 1.5, -90], ['wall-clock', 0, -3.4, 0, 2.0]] },
  construction_site: { about: 'Building site: unfinished building, scaffolding, blocks, wheelbarrow, tipper truck', items: [
    ['building-under-construction', 0, -4, 0], ['scaffolding-3m', -4, -1.5, 0], ['scaffolding-3m', 4, -1.5, 0], ['cement-block-stack', -3, 3, 0], ['wheelbarrow', 1.5, 3.2, 30], ['tipper-truck', 7, 3, 90], ['rice-sack-pile', 3.5, 2.6, 0]] },
  petrol_station: { about: 'Petrol station canopy with car and generator', items: [
    ['petrol-station-canopy', 0, 0, 0], ['pickup-truck', 0, 1.2, 90], ['generator-big', 6, -3, 0], ['trash-bin', -5, 2, 0]] },
  village_road: { about: 'Dirt road with bushes, plants and a fence', items: [
    ['road-dirt-10m', 0, 0, 0], ['bush-round', -5.5, -3, 0], ['bush-round', 5.5, 3, 0], ['banana-plant', -6, 2, 0], ['banana-plant', 6.5, -2, 0], ['maize-patch', -9, 5, 0], ['fence-wooden-4m', 6, 6, 0], ['big-tree-shade', -8, -6, 0]] },
  mosque_yard: { about: 'Small mosque with prayer mats and a tree', items: [
    ['mosque-small', 0, -4, 0], ['prayer-mat', -2, 2, 0], ['prayer-mat', 0, 2, 0], ['prayer-mat', 2, 2, 0], ['big-tree-shade', 7, 0, 0], ['water-pot-clay', 3.5, -0.5, 0]] },
  tailor_shop: { about: 'Tailor shop: sewing machine, fabric rolls, mirror, mannequin-free', items: [
    ['sewing-machine-table', -1.5, -1, 180], ['sewing-machine-table', 1.5, -1, 180], ['fabric-roll-stack', 3.4, -2.5, 0], ['wall-mirror', -3, -2.9, 0, 0.5], ['trunk-box', 3.2, 0.5, 0], ['wall-clock', 0, -3, 0, 2.0]] },
};
export function prefabList() { return Object.entries(PREFABS).map(([id, v]) => ({ id, about: v.about, parts: v.items.length })); }
// -> [{ glb, at:[x,z] (ToonStudio units), face, y (units) }]; unknown id -> null
export function expandPrefab(spec) {
  const P = PREFABS[spec.id || spec.prefab]; if (!P) return null;
  const at = spec.at || [0, 0], th = (spec.face || 0) * Math.PI / 180, c = Math.cos(th), s = Math.sin(th), k = spec.scale || 1;
  return P.items.map(([glb, x, z, f = 0, y = 0], i) => ({
    glb, id: spec.id && spec.name ? `${spec.name}_${i}` : undefined, at: [at[0] + (x * c + z * s) * U * k, at[1] + (-x * s + z * c) * U * k],
    face: (f + (spec.face || 0)), y: y * U * k, ...(k !== 1 ? { gscale: k } : {}),
  }));
}

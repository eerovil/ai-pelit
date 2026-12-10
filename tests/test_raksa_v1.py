"""Raksa v1 (#691): a building made by hand in the real order, then tested by a year of weather.

Pinned here: what the owner chose on the issue and in the chat. The order of the work, three
growing buildings, a choice and a hand job in every stage that both count, a budget, damage that is
explained and mended with the money left, up to three stars; every option is seen on the building
before it is paid for; metal roof sheets stand from the eave to the ridge, side by side, and the
ridge cap comes last."""
import shutil

import pytest

from conftest import ROOT, turn

URL = "games/raksa/v1/"
ORDER = {
    "varasto": ["maa", "perustus", "runko", "ristikot", "katto"],
    "mokki": ["maa", "perustus", "lattia", "runko", "ristikot", "katto", "seina", "ulkovuori"],
    "talo": ["maa", "perustus", "routa", "lattia", "runko", "ristikot", "katto", "seina", "hoyry", "ylapohja", "ulkovuori"],
}
# Choices that stand the whole year when the hand work is good.
SOUND = {
    "varasto": {"maa": [1, 1], "perustus": [1, 2], "runko": [1, 1], "ristikot": [1], "katto": [0, 1]},
    "mokki": {"maa": [1, 1], "perustus": [1, 2], "lattia": [1], "runko": [1, 1], "ristikot": [1], "katto": [1, 1],
              "seina": [1, 1], "ulkovuori": [1, 0]},
    "talo": {"maa": [1, 1], "perustus": [1, 1], "routa": [1, 0], "lattia": [1], "runko": [1, 1], "ristikot": [1],
             "katto": [1, 1], "seina": [1, 1], "hoyry": [2], "ylapohja": [1], "ulkovuori": [1, 0]},
}
HELPERS = r"""
// Builds `id` by the rules alone, up to `stop` stages: picks by stage (the cheapest without one), hand work q.
window.raise = (id, picks, q, stop) => {
  const b = newBuild(id), def = BUILDINGS[id];
  while (b.at < (stop == null ? def.stages.length : stop)) {
    const s = def.stages[b.at], pick = {}; Object.keys(stageDef(def, s).groups).forEach((g, i) => { pick[g] = ((picks || {})[s] || [])[i] || 0; });
    if (!payStage(b, pick)) throw new Error('no money for ' + id + ' ' + s);
    const mark = typeof q === 'object' ? (q[s] == null ? 1 : q[s]) : q, info = goodInfo(b, s);
    if (s === 'katto' && mark < 0.9) info.leaks = [{ s: 1, x: 0, bad: 1 - mark, why: 'limitys' }];     // careless sheets leak
    finishStage(b, mark, info);
  }
  return b;
};
window.at = (id, stage, picks) => { G.b = raise(id, picks, 1, BUILDINGS[id].stages.indexOf(stage)); G.pick = null; G.done = ''; show('choose'); };
window.still = () => { G.jump = true; placeCamera(0, true); W3.renderer.render(W3.scene, W3.camera); };
// The picture now, small, as numbers (the camera is left where it is).
window.shot = () => {
  W3.renderer.render(W3.scene, W3.camera); const c = document.createElement('canvas'); c.width = 120; c.height = 246;
  const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(W3.canvas, 0, 0, 120, 246); return x.getImageData(0, 0, 120, 246).data;
};
window.differ = (a, b) => { let n = 0; for (let i = 0; i < a.length; i += 4) if (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) > 24) n++; return n; };
window.run = (j, s) => { for (let i = 0; i < s * 60 && !j.over; i++) j.step(1 / 60); };
// A job done through its own finger calls, well or carelessly. Returns its score.
window.work = (j, good) => {
  const till = (f, s = 30) => { for (let i = 0; i < s * 60 && !j.over && !f(); i++) j.step(1 / 60); };
  const line = (pts, n = 24) => { j.down(pts[0]); for (let k = 1; k < pts.length; k++) for (let i = 1; i <= n; i++) {
    const p = {}; for (const a in pts[0]) p[a] = pts[k - 1][a] + (pts[k][a] - pts[k - 1][a]) * i / n; j.move(p); if (!j.over) j.step(1 / 60); } };
  const rows = (w, d, n) => { const out = []; for (let i = 0; i < n; i++) { const z = -d / 2 + d * i / (n - 1); out.push({ x: i % 2 ? w / 2 : -w / 2, z }, { x: i % 2 ? -w / 2 : w / 2, z }); } return out; };
  let guard = 0;
  if (j.kind === 'maa') {
    while (j.phase === 'kaivu' && guard++ < 20) { line(rows(j.w, j.d, 9)); j.up(); }
    till(() => j.phase === 'harava'); if (good) for (let i = 0; i < 3 && !j.over; i++) { line(rows(j.w, j.d, 9)); j.up(); } if (!j.over) j.press();
  } else if (j.kind === 'valu') {
    for (let i = 0; i < j.hand; i++) { j.down({}); till(() => j.fill[i] > (good ? 0.955 : 1.12)); j.up(); till(() => j.i > i); }
  } else if (j.kind === 'naulaus') {
    while (!j.over && guard++ < 60) { j.down({}); till(() => j.lift >= (good ? Math.min(0.9, j.want()) - 0.02 : 0.97)); j.up(); till(() => !j.swing); till(() => j.next <= 0); }
  } else if (j.kind === 'nosturi') {
    while (!j.over && guard++ < 20) { const i = j.i, x = j.aim; j.down({ x }); for (let k = 1; k <= 40; k++) { j.move({ x: x + (j.spots[i] + (good ? 0 : 0.22) - x) * k / 40 }); j.step(1 / 60); } run(j, good ? 4 : 5); j.up(); till(() => j.i > i, 5); }
  } else if (j.kind === 'katto') {
    for (let k = 0; k < SHEETS; k++) {
      const p0 = j.metal ? { x: 0, s: 0.8 } : { x: 0, s: 0 }, d = (j.want() + (good ? 0 : 0.11) - j.s) / HEAVY; line([p0, j.metal ? { x: d, s: 0.8 } : { x: 0, s: d }]); j.up(); if (!good) j.press();
      const e = j.span / 2 + 0.1; line(j.metal ? [{ x: j.cx, s: 0 }, { x: j.cx, s: j.slope }] : [{ x: -e, s: j.sheets[k] + 0.06 }, { x: e, s: j.sheets[k] + 0.06 }]); j.up(); run(j, 1);
      if (j.phase === 'ruuvi') throw new Error('screws missed');
    }
    const s = j.slope - 0.1, a = { x: j.cx - 1.9, s }, z = { x: j.cx + 1.9, s }; line([a, z]); j.up(); line([a, z]); j.up(); run(j, 20);
  } else if (j.kind === 'antura') {
    j.down({ x: -1.2, y: 0 }); while (j.phase === 'valu' && guard++ < 60) for (const x of [1.2, -1.2]) for (let i = 0; i <= 30; i++) { j.move({ x: x * (i / 15 - 1), y: 0 }); if (j.phase === 'valu') j.step(1 / 30); } j.up(); run(j, 0.2);
    if (good) for (let i = 0; i < 6 && !j.over; i++) { line([{ x: -1.25, y: 0 }, { x: 1.25, y: 0 }, { x: -1.25, y: 0 }]); j.up(); } if (!j.over) j.press();
  } else if (j.kind === 'routa') {
    const left = j.pieces.slice(), tiles = TILES[j.rows].slice(0, good ? 99 : -2);
    for (const [c, r, w, h] of tiles) {
      const p = left.splice(left.findIndex(q => (q.w === w && q.h === h) || (q.w === h && q.h === w)), 1)[0];
      for (let t = 0; t < 2 && p.w !== w; t++) { for (const q of left) if (q !== p && q.top) q.top = 0; j.down({ x: p.x, z: p.z }); if (j.sel !== p) throw new Error('took another board'); j.up(); }
      j.down({ x: p.x, z: p.z }); if (j.sel !== p) throw new Error('took another board'); j.move({ x: j.x0 + (c + w / 2) * CELL + 0.04, z: j.z0 + (r + h / 2) * CELL + 0.04 }); j.up();
    }
    if (good) run(j, 3); else j.press();
  } else if (j.kind === 'kerrokset') {
    if (!good) for (let k = 0; k < 3; k++) { const p = j.piles.find(q => q.i === 3); j.down({ x: p.x, z: p.z }); j.move({ x: 0, z: 0 }); j.up(); run(j, 0.5); }
    for (let L = 0; L < 4; L++) { const p = j.piles.find(q => q.i === L); j.down({ x: p.x, z: p.z }); j.move({ x: 0, z: 0 }); j.up(); while (j.i === L && !j.over && guard++ < 60) { line(rows(j.W, j.D, 7)); j.up(); run(j, 0.5); } }
  } else if (j.kind === 'villa') {
    while (!j.over && guard++ < 60) { const i = j.i, x = (j.bays[i].x0 + j.bays[i].x1) / 2; line([{ x, y: j.y }, { x, y: 0.42 + (good ? -0.04 : 0.14) }], 40); j.up(); run(j, 0.3); while (j.i === i && !j.over && j.puffs.length && guard++ < 200) { const p = j.puffs[0]; j.down({ x: p.x, y: p.y }); j.up(); run(j, 0.15); } till(() => j.i > i, 5); }
  } else if (j.kind === 'teippi') {
    for (const s of j.seams.slice(0, good ? 99 : 2)) { line(s.map(([x, y]) => ({ x, y })), 60); j.up(); run(j, 0.1); } if (!j.over && !j.wait) j.press(); run(j, 4);
  } else if (j.kind === 'puhallus') {
    // Well: go for the thinnest spot, as the blue shows it, twice a second. Carelessly: two passes along the edges.
    const pts = rows(j.w - 0.6, j.d - 0.6, 2), spot = () => { let m = 0; for (let i = 0; i < j.h.length; i++) if (j.h[i] < j.h[m]) m = i; return { x: (m % j.nx) / (j.nx - 1) * j.w - j.w / 2, z: Math.floor(m / j.nx) / (j.nz - 1) * j.d - j.d / 2 }; };
    if (good) { j.down(spot()); while (!j.over && guard++ < 90) { j.move(spot()); run(j, 0.5); } } else while (!j.over && guard++ < 60) line(pts, 60);
  } else if (j.kind === 'laudat') {
    while (!j.over && guard++ < 12) { const i = j.i; j.marksAt.forEach((x, k) => { if (!good && k > 1) return; j.down({ x: x + (good ? 0 : 0.08), y: j.y }); j.up(); run(j, 0.15); }); till(() => j.i > i, 9); }
  } else throw new Error(j.kind);
  return j.score();
};
"""


@pytest.fixture
def page(site, context):
    shutil.copytree(ROOT / "games" / "raksa", site.games / "raksa")
    site.build()
    pg = context.new_page()
    errors = []
    pg.on("pageerror", lambda e: errors.append(str(e)))
    pg.add_init_script("if (!localStorage.getItem('ai-pelit:raksa:stars') && location.hash !== '#uusi') localStorage.setItem('ai-pelit:raksa:stars', '{\"varasto\":1,\"mokki\":1}')")
    pg.goto(site.url + URL)
    ready(pg)
    yield pg
    assert errors == []


def ready(pg):
    pg.wait_for_function("typeof G !== 'undefined' && W3 && !document.getElementById('panel').hidden")
    pg.evaluate("() => {" + HELPERS + "}")


def screen(pg, name):
    pg.wait_for_function("n => G.screen === n", arg=name)


def spot(pg, p):
    """Where a point of the 3D world is on the screen."""
    return pg.evaluate("([x, y, z]) => { const v = new T3.Vector3(x, y, z).project(W3.camera); return [(v.x + 1) / 2 * innerWidth, (1 - v.y) / 2 * innerHeight]; }", p)


def on_roof(pg, x, s):
    return spot(pg, pg.evaluate("([x, s]) => roofAt(defOf(), 1, x, s, 0, [])", [x, s]))


def drag(pg, a, b, steps=12):
    pg.mouse.move(*a)
    pg.mouse.down()
    pg.mouse.move(*b, steps=steps)
    pg.mouse.up()


def test_three_buildings_open_one_after_another(site, context):
    shutil.copytree(ROOT / "games" / "raksa", site.games / "raksa")
    site.build()
    pg = context.new_page()
    pg.goto(site.url + URL + "#uusi")
    ready(pg)
    places = pg.locator(".place")
    assert [places.nth(i).locator("b").inner_text() for i in range(3)] == ["Pihavarasto", "Kesämökki", "Omakotitalo"]
    assert [places.nth(i).is_enabled() for i in range(3)] == [True, False, False]
    # Finishing one opens the next, whatever the stars.
    pg.evaluate("() => { G.b = raise('varasto', {}, 0); show('end'); }")
    assert pg.evaluate("load('stars', {})") == {"varasto": 0}
    pg.locator("#panel .row button").first.click()
    assert [places.nth(i).is_enabled() for i in range(3)] == [True, True, False]


def test_the_work_goes_in_the_real_order(page):
    assert page.evaluate("Object.fromEntries(Object.entries(BUILDINGS).map(([k, b]) => [k, b.stages]))") == ORDER
    # The floor's layers too: only the next one is taken.
    for bid, names in (("mokki", ["levy", "villa", "paperi", "laudat"]), ("talo", ["eriste", "verkko", "betoni", "laatat"])):
        assert page.evaluate("id => stageDef(BUILDINGS[id], 'lattia').layers.map(l => l.short)", bid) == names


@pytest.mark.parametrize("bid", list(ORDER))
def test_every_option_is_seen_on_the_building_before_paying(page, bid):
    """"Vaihtoehtoja valitessa pitää näkyä mille ne näyttää ennen päätöstä." """
    same = page.evaluate("""([id, picks]) => {
      const out = [];
      for (const s of BUILDINGS[id].stages) {
        at(id, s, picks); const money = G.b.money, stages = JSON.stringify(G.b.stages);
        G.b.money = 1e9;                         // every option may be looked at here
        Object.keys(stageDef(defOf(), s).groups).forEach((g, n) => {
          const buttons = [...document.querySelectorAll('.group')[n].querySelectorAll('button')]; let last = null;
          const camera = { ...W3.cam };
          buttons.forEach((e, i) => {
            e.disabled = false; e.click(); if (!i) { still(); Object.assign(camera, W3.cam); }
            const now = shot(); if (last) { const d = differ(last, now); if (d < 25) out.push([s, g, i, d]); } last = now;
          });
        });
        if (JSON.stringify(G.b.stages) !== stages || G.b.money !== 1e9) out.push([s, 'paid', money]);
      }
      return out; }""", [bid, SOUND[bid]])
    assert same == []


def test_metal_sheets_stand_side_by_side_and_the_ridge_cap_comes_last(page):
    """"Oikittain vaan pystyy sellaisia peltejä" and "harjapelti vielä", done by touch."""
    page.evaluate("picks => { at('varasto', 'katto', picks); }", SOUND["varasto"])
    page.locator(".group").nth(0).locator("button").nth(1).click()
    page.locator("#panel .big").click()
    screen(page, "job")
    page.wait_for_timeout(1500)                  # the camera has eased in
    assert page.evaluate("G.job.metal")
    for k in range(4):
        s, want, edge, cx, slope = page.evaluate("[G.job.s, G.job.want(), G.job.edge, G.job.cx, G.job.slope]")
        x0 = 1.0 - edge
        drag(page, on_roof(page, x0, 0.8), on_roof(page, x0 + (want - s) / 0.6, 0.8))     # sideways along the eave
        assert page.evaluate("[G.job.phase, G.job.sheets.length]") == ["ruuvi", k + 1]
        page.wait_for_timeout(250)
        drag(page, on_roof(page, cx, 0), on_roof(page, cx, slope))
        page.wait_for_function("k => G.job.phase === (k < 3 ? 'veto' : 'harja')", arg=k)
    # Each sheet reaches from the eave to the ridge, and the next one is beside it.
    sheets = page.evaluate("""() => W3.roofMeshes.children.filter(m => m.material.color && m.material.color.getHexString() === '8699a3')
      .map(m => { const b = new T3.Box3().setFromObject(m); return [b.min.x, b.max.x, Math.hypot(b.max.y - b.min.y, b.max.z - b.min.z)]; })""")
    assert len(sheets) >= 4
    assert all(up > 0.95 * slope and x1 - x0 < up for x0, x1, up in sheets)
    assert all(a[0] < b[0] < a[1] < b[1] for a, b in zip(sheets, sheets[1:]))
    top = page.evaluate("G.job.slope - 0.1")
    left, right = on_roof(page, cx - 1.8, top), on_roof(page, cx + 1.8, top)
    drag(page, left, right)
    assert page.evaluate("G.job.phase") == "harjaruuvi"
    drag(page, left, right)
    page.wait_for_function("G.job.phase === 'vesi'")
    screen(page, "ready")
    assert page.evaluate("G.b.stages.katto.q") > 0.95


@pytest.mark.parametrize("bid", list(ORDER))
def test_each_job_rewards_good_hands(page, bid):
    """Good work scores well in every job, careless work clearly less."""
    got = page.evaluate("""([id, picks]) => BUILDINGS[id].stages.map(s => [true, false].map(good => {
      const b = raise(id, picks, 1, BUILDINGS[id].stages.indexOf(s)), pick = {}; b.money = 1e9; Object.keys(stageDef(BUILDINGS[id], s).groups).forEach((g, i) => { pick[g] = picks[s][i]; });
      payStage(b, pick); const j = makeJob(b), q = work(j, good); return [s, Math.round(q * 100), j.over]; }))""", [bid, SOUND[bid]])
    for (s, good, over), (_, bad, over2) in got:
        assert over and over2, (s, "never ends")
        assert good >= (60 if s == "maa" else 80) and bad <= good - 12, (s, good, bad)


@pytest.mark.parametrize("bid", list(ORDER))
def test_choices_and_hand_work_both_count(page, bid):
    good, careless, cheap = page.evaluate("""([id, picks]) => {
      const see = b => [starsOf(b), runYear(b).map(f => f.id), b.money];
      return [see(raise(id, picks, 0.9)), see(raise(id, picks, 0.3)), see(raise(id, {}, 1))]; }""", [bid, SOUND[bid]])
    assert all(good[0].values()) and len(good[0]) == 3 and good[1] == [] and good[2] >= 0
    for worse in (careless, cheap):
        assert sum(worse[0].values()) < 3 and len(worse[1]) >= 3 and worse[2] >= 0


@pytest.mark.parametrize("bid", list(ORDER))
def test_the_money_always_reaches_the_roof_but_not_everything(page, bid):
    """The dearest choice is blocked when it would leave too little for the rest."""
    left, blocked = page.evaluate("""id => {
      const def = BUILDINGS[id], b = newBuild(id); let blocked = 0;
      for (const s of def.stages) {
        const g = stageDef(def, s).groups, pick = {}; for (const k in g) pick[k] = 0;
        for (const k in g) for (let i = g[k].options.length - 1; i > 0; i--) { if (pickCost(def, s, { ...pick, [k]: i }) <= spendable(b)) { pick[k] = i; break; } blocked++; }
        if (!payStage(b, pick)) return [-1, s]; finishStage(b, 1, goodInfo(b, s));
      }
      return [b.money, blocked]; }""", bid)
    assert left >= 0 and blocked > 0


@pytest.mark.parametrize("bid", list(ORDER))
def test_the_year_shows_the_damage_and_the_money_left_mends_it(page, bid):
    page.evaluate("id => { G.b = raise(id, {}, 0.4); saveBuild(); show('ready'); }", bid)
    page.locator("#panel .big").click()
    screen(page, "year")
    seasons = page.evaluate("""() => { const out = []; for (let t = 0; t < YEAR_TIME; t += 0.1) { G.t = t; weatherAt(t, 0.1);
      for (const e of document.querySelectorAll('#news span')) if (!out.includes(e.textContent)) out.push(e.textContent); } G.t = YEAR_TIME - 8; return out; }""")
    for name in ("Syyssateet", "Syysmyrsky", "Kova pakkanen", "Lumitalvi", "Kevään sulamisvedet"):
        assert name in seasons
    faults = page.evaluate("G.faults.map(f => [FAULTS[f.id].title, FAULTS[f.id].why])")
    assert len(faults) >= 4 and all(t in seasons for t, _ in faults)
    page.locator("#skip").click()
    screen(page, "report")
    text = page.locator("#panel").inner_text()
    assert all(t in text and why in text for t, why in faults)
    money = page.evaluate("G.b.money")
    can = page.locator(".fault button:not([disabled])")
    while can.count():
        can.first.click()
    assert page.evaluate("G.b.money") < money and page.evaluate("G.b.money") >= 0
    assert page.evaluate("runYear(G.b).length") < len(faults)
    page.get_by_text("Jätä näin").or_(page.get_by_text("Valmis", exact=True)).click()
    screen(page, "end")
    assert page.locator(".stars > div").count() == 3


def test_four_damages_in_one_season_are_all_named(page):
    page.evaluate("""picks => { G.b = raise('talo', { ...picks, katto: [1, 0], routa: [0, 0], lattia: [0], seina: [0, 0] }, 1); show('year'); }""", SOUND["talo"])
    frost, seen = page.evaluate("""() => { const seen = []; for (let t = 0; t < YEAR_TIME; t += 0.1) { G.t = t; weatherAt(t, 0.1);
      for (const e of document.querySelectorAll('#news .bad')) if (!seen.includes(e.textContent)) seen.push(e.textContent); } G.t = 0;
      return [G.faults.filter(f => FAULTS[f.id].phase === 'pakkanen').map(f => FAULTS[f.id].title), seen]; }""")
    assert len(frost) == 4 and all(t in seen for t in frost)


def test_a_repair_is_the_cheapest_one_that_holds(page):
    """Better posts and slanted boards cost less than boarding the whole frame (pull request #692)."""
    got = page.evaluate("""picks => { const b = raise('varasto', { ...picks, runko: [0, 0] }, { runko: 0.9 }), r = repairOf(b, 'tuuli');
      const all = []; for (const id in BUILDINGS) for (const q of [0.3, 0.7, 1]) { const c = raise(id, {}, q); for (const f of runYear(c)) all.push([id, f.id, repairOf(c, f.id).holds]); }
      return [r.cost, r.holds, strengths(r.after).tuuli >= 1, b.stages.runko.pick.tolpat, all]; }""", SOUND["varasto"])
    assert got[0] <= 140 and got[1:4] == [True, True, 0]
    assert len(got[4]) > 20 and all(holds for _, _, holds in got[4]), got[4]


@pytest.mark.parametrize("kate", [0, 1])
def test_a_roof_leaks_in_the_rain_only_where_the_water_test_leaked(page, kate):
    """Sheets put right after several tries are a tight roof; a seam that let water through is not (pull request #692)."""
    got = page.evaluate("""([picks, kate]) => [0, 0.06, 0.16].map(off => {
      const b = raise('varasto', picks, 1, 4); b.money = 1e4; payStage(b, { kate, alus: 0 }); const j = makeJob(b);
      const pull = to => { const p = { x: 0, s: 0 }, d = (to - j.s) / HEAVY; j.down(p); j.move(j.metal ? { x: d, s: 0 } : { x: 0, s: d }); j.up(); };
      for (let k = 0; k < SHEETS; k++) {
        for (let i = 0; i < 5; i++) pull(j.want() + 0.3 + 0.1 * (i % 2));       // five poor tries, then the one that stays
        pull(j.want() + off); if (j.phase === 'veto') j.press();
        j.driven = j.driven.map(() => true); j.swipe({ x: 0, s: 0 }, { x: 0, s: 0 });
      }
      j.phase = 'vesi'; j.step(1.6); const tight = j.hint.startsWith('Tiivis');
      finishStage(b, j.score(), j.info()); const wet = () => runYear(b).some(f => f.id === 'vuoto'), rain = wet(), q = b.stages.katto.q;
      const r = rain ? repairOf(b, 'vuoto') : null, mended = r && repair(b, 'vuoto') && !wet();
      return { off, q, tight, rain, mended, cost: r && r.cost }; })""", [SOUND["varasto"], kate])
    assert got[0]["q"] < 0.7 and got[0]["tight"] and not got[0]["rain"], got
    for leaky in got[1:]:
        assert not leaky["tight"] and leaky["rain"] and leaky["mended"] and leaky["cost"] > 0, got


def test_a_small_leak_under_good_marks_can_be_mended(page):
    got = page.evaluate("""picks => [0, 1].map(alus => { const b = raise('varasto', { ...picks, katto: [0, alus] }, 1);
      b.stages.katto.q = 0.95; b.stages.katto.info.leaks = [{ s: 1, bad: alus ? 0.5 : 0.05, why: 'limitys' }]; b.money = 1e4;
      const rain = runYear(b).map(f => f.id), done = repair(b, 'vuoto'); return [rain, done, runYear(b).length, b.stages.katto.q]; })""", SOUND["varasto"])
    assert got == [[["vuoto"], True, 0, 0.95]] * 2


def test_drawing_again_and_again_keeps_the_memory_level(page):
    """Every redraw frees what it replaces: the sawn face, the job's tools, the roof's screws (pull request #692)."""
    got = page.evaluate("""picks => {
      const made = { tex: new Set() }, seen = []; let live = 0;
      const render = () => { W3.renderer.render(W3.scene, W3.camera); W3.scene.traverse(o => {
        if (o.material && o.material.map) made.tex.add(o.material.map);
        if (o.isInstancedMesh && !o.userData.counted) { o.userData.counted = 1; live++; o.addEventListener('dispose', () => live--); } }); };
      const round = () => {
        for (const id of ['maa', 'lattia', 'katto', 'seina', 'ylapohja']) {
          at('talo', id, picks); render(); const pick = {}; Object.keys(stageDef(BUILDINGS.talo, id).groups).forEach((g, i) => { pick[g] = picks[id][i]; });
          G.b.money = 1e6; payStage(G.b, pick); beginJob(); drawJob(G.b, G.job); render();
          if (id === 'katto') for (let k = 0; k < 3; k++) { const j = G.job; j.s = j.want(); j.lay(); drawJob(G.b, j); render(); j.hang(); drawJob(G.b, j); render(); }
        }
        show('menu'); G.b = raise('talo', picks, 1); redraw(); render();
        const m = W3.renderer.info.memory; seen.push([m.geometries, m.textures, live, made.tex.size]); };
      for (let i = 0; i < 5; i++) round(); return seen; }""", SOUND["talo"])
    assert got[1] == got[2] == got[3] == got[4], got


def test_a_double_tap_buys_one_repair(page):
    page.evaluate("() => { G.b = raise('mokki', {}, 0.4); G.b.money = 1e6; show('report'); }")
    left = page.evaluate("""() => { const tap = () => document.querySelector('.fault button').click(), n = G.b.money; tap(); const one = G.b.money; tap(); return [one < n, G.b.money === one]; }""")
    assert left == [True, True]


def test_a_building_under_way_is_not_lost_by_one_tap(page):
    page.evaluate("picks => { store('stars', { varasto: 3, mokki: 3 }); G.b = raise('talo', picks, 1, 4); saveBuild(); show('menu'); }", SOUND["talo"])
    shed = page.locator(".place").first
    shed.click()
    assert page.evaluate("[G.screen, G.b.id, load('save').id]") == ["menu", "talo", "talo"]
    assert "Keskeneräinen omakotitalo häviää" in shed.inner_text()
    shed.click()
    assert page.evaluate("[G.screen, G.b.id]") == ["choose", "varasto"]


def test_a_home_opens_up_to_show_its_layers(page):
    """The frost is seen from the side, through the wall and the ground."""
    page.evaluate("picks => { G.b = raise('talo', picks, 1); show('year'); G.t = 13; weatherAt(13, 0.1); }", SOUND["talo"])
    assert page.evaluate("[YEAR[G.phase].id, W3.cut != null]") == ["pakkanen", True]


def test_progress_is_saved_after_each_stage(page):
    page.evaluate("picks => { at('mokki', 'lattia', picks); }", SOUND["mokki"])
    page.locator("#panel .big").click()
    screen(page, "job")
    page.evaluate("() => { work(G.job, true); }")
    page.wait_for_function("G.screen === 'choose' && stageId() === 'runko'")
    page.reload()
    ready(page)
    page.get_by_text("Jatka: Kesämökki").click()
    assert page.evaluate("[G.b.id, stageId(), G.b.stages.lattia.q > 0.8]") == ["mokki", "runko", True]
    # A job left halfway is not paid for.
    money = page.evaluate("G.b.money")
    page.locator("#panel .big").click()
    page.locator("#menuBtn").click()
    page.get_by_text("Jatka: Kesämökki").click()
    assert page.evaluate("[stageId(), G.b.money]") == ["runko", money]


def test_leaving_during_the_year_or_the_repairs_loses_nothing(page):
    """The year can be watched again, a paid repair stays paid and done."""
    page.evaluate("() => { G.b = raise('mokki', {}, 0.4); G.b.money = 9000; saveBuild(); show('year'); G.t = 9; }")
    page.reload()
    ready(page)
    page.get_by_text("Jatka: Kesämökki").click()
    assert page.evaluate("[G.screen, G.b.money]") == ["ready", 9000]
    page.evaluate("() => { show('report'); document.querySelector('.fault button:not([disabled])').click(); }")
    money, faults = page.evaluate("[G.b.money, runYear(G.b).length]")
    assert money < 9000
    page.reload()
    ready(page)
    page.get_by_text("Jatka: Kesämökki").click()
    assert page.evaluate("[G.screen, G.b.money, runYear(G.b).length]") == ["ready", money, faults]


@pytest.mark.parametrize("save", ["{oops", "{}", '{"id":"linna","at":2}', '{"id":"talo","at":4,"stages":{}}'])
def test_a_broken_save_starts_from_the_menu(page, save):
    page.evaluate("s => localStorage.setItem('ai-pelit:raksa:save', s)", save)
    page.reload()
    ready(page)
    assert page.evaluate("[G.screen, G.b]") == ["menu", None]
    page.locator(".place").first.click()
    assert page.evaluate("[G.screen, stageId()]") == ["choose", "maa"]


def test_a_second_finger_does_not_take_over_the_job(page):
    page.evaluate("picks => { at('varasto', 'maa', picks); }", SOUND["varasto"])
    page.locator("#panel .big").click()
    got = page.evaluate("""() => { const c = document.getElementById('g'), r = c.getBoundingClientRect(), go = (t, id, x, y) => c.dispatchEvent(new PointerEvent(t, { pointerId: id, clientX: r.left + r.width * x, clientY: r.top + r.height * y, bubbles: true, cancelable: true }));
      go('pointerdown', 1, 0.5, 0.5); const x = G.job.x; go('pointerdown', 2, 0.7, 0.5); go('pointermove', 2, 0.8, 0.5); const same = G.job.x === x && G.finger === 1; go('pointerup', 2, 0.8, 0.5); const held = G.job.held; go('pointerup', 1, 0.5, 0.5); return [same, held, G.job.held]; }""")
    assert got == [True, True, False]


def test_a_finger_counts_at_its_own_moment(page):
    """The same press and release score the same wherever the drawn frames fall (#404, pull request #692)."""
    got = page.evaluate("""picks => {
      const c = document.getElementById('g'), r = c.getBoundingClientRect(), raf = window.requestAnimationFrame; window.requestAnimationFrame = () => 0;
      const go = (type, at) => { const e = new PointerEvent(type, { pointerId: 1, clientX: r.left + r.width / 2, clientY: r.top + r.height / 2, bubbles: true, cancelable: true }); Object.defineProperty(e, 'timeStamp', { value: at }); c.dispatchEvent(e); };
      let t = performance.now() + 1000;
      const play = (id, gap, read) => {           // pressed at 30 ms, let go at 730 ms, the last frame `gap` before that
        at('varasto', id, picks); G.b.money = 1e6; const pick = {}; Object.keys(stageDef(BUILDINGS.varasto, id).groups).forEach((g, i) => { pick[g] = picks[id][i]; }); payStage(G.b, pick); beginJob();
        t += 2000; frame(t); frame(t + 730 - gap - 700); go('pointerdown', t + 30);
        for (let f = t + 730 - gap - 680; f <= t + 730 - gap + 0.01; f += 20) frame(f);
        go('pointerup', t + 730); const out = read(G.job); frame(t + 735); return [out, G.last === t + 735, G.finger]; };
      const out = [0, 7, 19, 49, 51, 99].map(gap => play('runko', gap, j => [j.lift, j.swing > 0]));
      window.requestAnimationFrame = raf; raf(frame); return out; }""", SOUND["varasto"])
    assert all(kept and finger is None and swings for (_, swings), kept, finger in got), got
    lifts = [lift for (lift, _), _, _ in got]
    assert max(lifts) - min(lifts) < 1e-6 and abs(lifts[0] - 0.7 * 0.95) < 1e-6, got


def test_a_frost_board_dropped_far_away_comes_back(page):
    """A board let go outside the picture could not be reached again (pull request #692)."""
    got = page.evaluate("""picks => { const b = raise('talo', picks, 1, 2); payStage(b, { paksuus: 1, leveys: 0 }); const j = makeJob(b), p = j.pieces[0], home = p.home.slice(), out = [];
      for (const far of [[0, 9], [8, 3], [-8, 3], [0, -9]]) { j.down({ x: p.x, z: p.z }); j.move({ x: far[0], z: far[1] }); j.up(); out.push(p.x === home[0] && p.z === home[1] && !p.at); }
      return [out, work(j, true), j.over]; }""", SOUND["talo"])
    assert got == [[True] * 4, 1, True]


def test_leaving_the_plastic_out_needs_no_taping(page):
    page.evaluate("picks => { at('talo', 'hoyry', picks); }", SOUND["talo"])
    assert page.locator("#panel .big").inner_text().startswith("Jätä pois")
    page.locator("#panel .big").click()
    assert page.evaluate("[G.screen, stageId()]") == ["choose", "ylapohja"]


def test_small_and_sideways_screens(page):
    """The button that goes on is on the screen without scrolling, and a turn keeps the job."""
    for w, h in ((360, 640), (390, 844), (740, 360)):
        turn(page, {"width": w, "height": h})
        for bid, stages in ORDER.items():
            for s in stages:
                page.evaluate("([id, s, picks]) => at(id, s, picks)", [bid, s, SOUND[bid]])
                box = page.locator("#panel .big").bounding_box()
                assert box["y"] >= 0 and box["y"] + box["height"] <= h, (w, bid, s, box)
                over = page.evaluate("""() => { const r = e => e.getBoundingClientRect(), a = r(document.getElementById('steps')), m = r(document.getElementById('menuBtn')), c = r(document.getElementById('money')); return [a.right <= m.left, c.right <= a.left]; }""")
                assert over == [True, True], (w, bid, s)
    page.evaluate("picks => { at('varasto', 'maa', picks); }", SOUND["varasto"])
    page.locator("#panel .big").click()
    page.evaluate("() => { G.job.h.fill(-0.05); }")
    dug = page.evaluate("G.job.dug()")
    turn(page, {"width": 360, "height": 740})
    assert page.evaluate("[G.screen, G.job.kind]") == ["job", "maa"] and page.evaluate("G.job.dug()") >= dug

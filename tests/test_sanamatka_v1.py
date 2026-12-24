"""Sanamatka v1 (#823): English for grades 1-9, on a journey of nine countries.

Case numbers (E1...) are the acceptance cases on the issue. The headless browser has no voices, so
a test that needs one brings its own."""
import json
import shutil

import pytest

from conftest import ROOT, turn

URL = "games/sanamatka/v1/"
KEY = "ai-pelit:sanamatka:"
SIZES = [{"width": w, "height": h} for w, h in [(360, 640), (360, 740), (390, 844), (740, 360)]]
VOICE = """
window.said = [];
window.SpeechSynthesisUtterance = function (t) { this.text = t; };
Object.defineProperty(window, 'speechSynthesis', { value: {
  getVoices: () => [{ lang: 'fi-FI', name: 'fi' }, { lang: 'en_US', name: 'us', localService: true }, { lang: 'en-GB', name: 'gb', localService: true }],
  speak(u) { window.said.push([u.text, u.voice.name, u.volume]); }, cancel() {} } });
"""
THROWS = """Object.defineProperty(window, 'speechSynthesis', { value: {
  getVoices: () => [{ lang: 'en-GB' }], speak() { throw new Error('no'); }, cancel() { throw new Error('no'); } } });"""


def open_game(site, context, script="", raw=None, **saves):
    if not (site.games / "sanamatka").exists():
        shutil.copytree(ROOT / "games" / "sanamatka", site.games / "sanamatka")
        site.build()
    page = context.new_page()
    page.add_init_script("Element.prototype.requestFullscreen = () => Promise.resolve();" + script)
    page.errors = []
    page.on("pageerror", lambda e: page.errors.append(str(e)))
    page.goto(site.url)
    keys = {KEY + k: json.dumps(v) for k, v in saves.items()} | (raw or {})
    page.evaluate("s => { for (const k in s) localStorage.setItem(k, s[k]); }", keys)
    page.goto(site.url + URL)
    return page


def play_task(page, right=True):
    """Answers the task on the screen with the fingers. Returns what kind it was."""
    k, at = page.evaluate("[round.tasks[round.at].k, round.at]")
    if k in ("opi", "saanto"):
        page.locator("#kentta .iso").tap()
    elif k == "n":
        page.wait_for_timeout(270)
        # The balloon moves, so the finger goes where it is now, once it is on the screen.
        spot = page.wait_for_function("""right => { const w = itemOf(round.g, round.tasks[round.at]).en, f = $('kentta').getBoundingClientRect();
          for (const b of document.querySelectorAll('.pallo')) { if ((b.dataset.en === w) !== right) continue;
            const r = b.getBoundingClientRect(), x = r.x + r.width / 2, y = r.y + r.height / 2;
            if (y > f.y + 15 && y < f.bottom - 15) return [x, y]; } }""", arg=right).json_value()
        page.touchscreen.tap(*spot)
    elif k == "l":
        order, extra = page.evaluate("(x => [x.orders[0], x.extra])(itemOf(round.g, round.tasks[round.at]))")
        for n, word in enumerate(order):
            if n == 0 and not right:
                bad = next(w for w in order[1:] + [extra] if w != word and not page.evaluate(
                    "w => itemOf(round.g, round.tasks[round.at]).orders.some(o => o[0] === w)", w))
                page.locator(".laatta:enabled").get_by_text(bad, exact=True).first.tap()
            page.locator(".laatta:enabled").get_by_text(word, exact=True).first.tap()
    elif k == "j":
        x = page.evaluate("itemOf(round.g, round.tasks[round.at])")
        b = page.locator(".vastaus").get_by_text(x["right"] if right else x["wrong"][0], exact=True)
        b.tap()
        if page.evaluate("round.g < 3 && Puhe.can()"):
            assert "valittu" in b.get_attribute("class")   # heard first, said on the second tap
            b.tap()
    else:
        word = page.evaluate("itemOf(round.g, round.tasks[round.at]).spell")
        if not right:
            for _ in range(2):
                page.locator(".kirjain").evaluate_all("(bs, w) => bs.find(b => !w.includes(b.textContent)).click()", word)
            assert page.locator(".kirjain.vihje").inner_text() == word[0]
        for c in word:
            page.locator(".kirjain:enabled").get_by_text(c, exact=True).first.dispatch_event("click")
    if k not in ("opi", "saanto") and not right:
        page.locator("#paneeli .iso").tap()
    page.wait_for_function("at => round.at > at || !$('loppu').hidden", arg=at)
    return k


def play_round(page, right=lambda n: True):
    kinds, n = [], 0
    while page.locator("#kierros").is_visible():
        kinds.append(play_task(page, right(n)))
        n += 1
        assert n < 60, "the round never ends"
    return kinds


def saved(page, name="matka"):
    return page.evaluate("k => JSON.parse(localStorage.getItem(k))", KEY + name)


def test_every_item_has_one_right_answer(site, context):
    """E2: nine grades, five stops each, and nothing two-sided in the whole content."""
    page = open_game(site, context)
    bad = page.evaluate(r"""() => {
      const bad = [], twice = a => a.filter((x, i) => a.indexOf(x) !== i);
      if (GRADES.map(g => g.n).join() !== '1,2,3,4,5,6,7,8,9') bad.push('grades');
      for (const g in STOPS) { if (STOPS[g].length !== 5) bad.push(g); STOPS[g].forEach((st, s) => {
        const at = `${g}.${s}`;
        for (const k of ['en', 'fi']) for (const x of twice(st.words.map(w => w[k]))) bad.push([at, 'twice', x]);
        for (const x of twice(st.words.map(w => w.pic).filter(Boolean))) bad.push([at, 'twice', x]);
        if (st.words.length < 7 || st.sentences.length !== 5 || st.talks.length !== 3 || !st.rule || !st.ask.includes('#')) bad.push([at, 'size']);
        if (st.words.some(w => !w.en || !w.fi || w.en.includes('undefined'))) bad.push([at, 'word']);
        if (g >= 3 && st.words.filter(w => w.spell).length < 3) bad.push([at, 'spelling']);
        st.words.forEach((w, i) => { for (let n = 0; n < 5; n++) { const o = others(g, { s, i }); if (o.length !== 3) { bad.push([at, 'others', w.en, o.length]); break; } } });
        for (const x of st.sentences) {
          const bag = o => o.slice().sort().join(' ');
          if (!x.fi || x.orders.some(o => bag(o) !== bag(x.orders[0])) || twice(x.texts).length) bad.push([at, 'orders', x.en]);
          if (x.orders[0].includes(x.extra) || (g >= 3) !== !!x.extra || x.extra.includes(' ')) bad.push([at, 'extra', x.en]);
        }
        for (const x of st.talks) if (!x.why || twice([x.right, ...x.wrong]).length || [x.en, x.fi, x.right, ...x.wrong].some(y => !/[.!?…]$/.test(y))) bad.push([at, 'talk', x.en]);
      }); }
      return bad; }""")
    assert bad == []
    assert page.errors == []


def test_grades_are_free_and_keep_their_own_progress(site, context):
    """E1."""
    page = open_game(site, context)
    assert page.locator(".luokka").count() == 9
    page.locator(".luokka[data-n='6']").tap()
    assert "Jamaika" in page.locator("#kartta h1").inner_text()
    page.evaluate("() => { trip.g[6].stars[0] = 2; saveTrip(trip); showMap(); }")
    page.get_by_text("🌍 Luokat").tap()
    page.locator(".luokka[data-n='1']").tap()
    assert page.locator(".pysakki.lukossa").count() == 5
    page.reload()
    assert "Lontoo" in page.locator("#kartta h1").inner_text()
    page.get_by_text("🌍 Luokat").tap()
    assert "2/18" in page.locator(".luokka[data-n='6']").inner_text()
    page.locator(".luokka[data-n='6']").tap()
    assert page.locator(".pysakki.lukossa").count() == 4
    page.locator(".s4").tap()
    assert page.locator("#kartta").is_visible() and "edellisessä" in page.locator("#viesti").inner_text()


def test_words_and_the_pattern_are_taught_before_they_are_asked(site, context):
    """E3, and E4's part: no spelling on grades 1-2. Many rounds of every stop, old misses too."""
    page = open_game(site, context)
    assert page.evaluate("""() => {
      for (const { n: g } of GRADES) for (let s = 0; s <= FINAL; s++) for (let n = 0; n < 12; n++) {
        const seen = n % 3 ? [] : STOPS[g][0].words.map((_, i) => `0.${i}`), box = n % 2 ? ['n.0.1', 'l.0.2', 'j.0.0', 'n.0.4'] : [];
        const r = buildRound(g, s, { seen, box, stars: [] }), met = new Set(seen), kinds = new Set(r.tasks.map(t => t.k));
        let rule = false, gap = 9;
        for (const t of r.tasks) {
          gap++;
          if (t.old) { if (gap < 3) return [g, s, 'old too close']; gap = 0; continue; }
          const id = `${t.s}.${t.i}`;
          if (t.k === 'opi') met.add(id);
          if (t.k === 'saanto') rule = true;
          if ('nk'.includes(t.k) && !met.has(id)) return [g, s, 'not taught', id];
          if ('lj'.includes(t.k) && s < FINAL && !rule) return [g, s, 'no rule'];
        }
        if (kinds.has('k') !== g >= 3 || !['n', 'l', 'j'].every(k => kinds.has(k))) return [g, s, [...kinds]];
      }
      return null; }""") is None


@pytest.mark.parametrize("grade", [1, 5])
def test_a_round_by_touch_opens_the_next_stop(site, context, grade):
    """E4, E6 and the voice: every game played to its end, all right."""
    page = open_game(site, context, VOICE, matka={"grade": grade, "g": {}})
    page.locator(".s0").tap()
    kinds = play_round(page)
    assert set(kinds) == {"opi", "saanto", "n", "l", "j"} | ({"k"} if grade >= 3 else set())
    assert page.locator(".tahdet").inner_text() == "★★★"
    said = page.evaluate("said")
    first = page.evaluate("g => STOPS[g][0].sentences[0].en", grade)
    assert first in [s[0] for s in said] and {s[1] for s in said} == {"gb"}
    assert saved(page)["g"][str(grade)]["stars"][:2] == [3, 0] and saved(page, "kierros") is None
    page.get_by_text("Jatka matkaa").tap()
    assert page.locator(".pysakki.lukossa").count() == 4 and page.locator(".s0 .muisto").is_visible()
    assert page.errors == []


def test_all_wrong_still_ends_and_comes_back_later(site, context):
    """E5 and E7."""
    page = open_game(site, context, matka={"grade": 4, "g": {}})
    page.locator(".s0").tap()
    total = page.evaluate("round.total")
    kinds = play_round(page, lambda n: False)
    assert len([k for k in kinds if k not in ("opi", "saanto")]) == total + 8
    assert page.locator(".tahdet").inner_text() == "★☆☆"
    book = saved(page)["g"]["4"]
    assert len(book["box"]) == total == page.locator(".kerrattavat li").count()
    page.get_by_text("Jatka matkaa").tap()
    page.locator(".s1").tap()
    old = page.evaluate("round.tasks.filter(t => t.old).map(keyOf)")
    assert len(old) == 3 and set(old) <= set(book["box"])
    page.evaluate("() => { while (!answer(round, book, true)); saveTrip(trip); }")   # all right, by the rules alone
    assert set(saved(page)["g"]["4"]["box"]) == set(book["box"]) - set(old)


def test_a_miss_is_explained_and_asked_again_in_the_round(site, context):
    """E5: the right answer, its meaning and why; three tasks later the same again."""
    page = open_game(site, context, matka={"grade": 3, "g": {}})
    page.evaluate("""() => { startRound(3, 0); round.tasks = [{ k: 'j', s: 0, i: 0 }, { k: 'l', s: 0, i: 0 }, { k: 'n', s: 0, i: 0 }, { k: 'n', s: 0, i: 1 }, { k: 'n', s: 0, i: 2 }];
      round.at = 0; round.total = 5; nextTask(); }""")
    page.get_by_text("You are welcome.", exact=True).tap()
    text = page.locator("#paneeli").inner_text()
    assert "Can I have some soup, please?" in text and "Voinko auttaa?" in text and "mitä saisi olla" in text
    page.locator("#paneeli .iso").tap()
    assert page.evaluate("round.tasks.map(t => t.k + t.i + (t.again || ''))") == ["j0", "l0", "n0", "n1", "j01", "n2"]
    for _ in range(3):
        play_task(page)
    assert "Vielä kerran" in page.locator("#kehote").inner_text()


def test_both_word_orders_are_right(site, context):
    """E2: 'Yesterday I lost my keys' is as good as 'I lost my keys yesterday'."""
    page = open_game(site, context, matka={"grade": 7, "g": {}})
    page.evaluate("() => { startRound(7, 2); round.tasks = [{ k: 'l', s: 2, i: 2 }]; round.at = 0; round.total = 1; nextTask(); }")
    for word in "yesterday I lost my keys".split():
        page.locator(".laatta:enabled").get_by_text(word, exact=True).tap()
    assert page.locator(".lause").inner_text() == "Yesterday I lost my keys."
    page.locator("#loppu").wait_for()
    assert page.locator(".tahdet").inner_text() == "★★★"


ORDERS = [
    (1, "Anna is my name."), (2, "Sunday is tomorrow."), (3, "Please, can I have an apple?"), (3, "Can I please have an apple?"),
    (4, "She is now running."), (6, "She has eaten already."), (6, "I have not yet done it."), (7, "Usually he surfs on Saturdays."),
    (7, "When I called, what were you doing?"), (7, "Before you left, had you eaten?"), (9, "The city has twice been destroyed."),
]


def test_other_right_word_orders_are_right_too(site, context):
    """E2: each of these is laid tile by tile, and none of them is a miss."""
    page = open_game(site, context, matka={"grade": 1, "g": {}})
    for grade, text in ORDERS:
        order = page.evaluate("""([g, text]) => { for (const [s, st] of STOPS[g].entries()) for (const [i, x] of st.sentences.entries()) {
          const n = x.texts.indexOf(text); if (n < 0) continue;
          startRound(g, s); round.tasks = [{ k: 'l', s, i }]; round.at = 0; round.total = 1; nextTask(); return x.orders[n]; } }""", [grade, text])
        assert order, text
        for word in order:
            page.locator(".laatta:enabled").get_by_text(word, exact=True).first.tap()
        assert page.locator(".lause").inner_text() == text
        page.locator("#loppu").wait_for()
        assert page.evaluate("round === null || round.wrong === 0"), text
        assert page.locator(".tahdet").inner_text() == "★★★", text


# Topics of the plan's table that a review found missing, and the words that carry them.
TOPICS = {2: "morning evening night", 3: "notebook schoolbag classroom", 5: "restaurant menu waiter"}


def test_the_plans_topics_are_in_their_grades(site, context):
    """E2."""
    page = open_game(site, context)
    for grade, words in TOPICS.items():
        have = page.evaluate("g => STOPS[g].flatMap(s => s.words.map(w => w.en))", grade)
        assert set(words.split()) <= set(have), grade


def test_words_fit_the_sentence_they_are_asked_in(site, context):
    """E2: no 'Where is the scissors?', and no language where a country belongs."""
    page = open_game(site, context)
    asked = page.evaluate("Object.values(STOPS).flat().flatMap(s => s.words.map(w => s.ask.replace('#', w.en)))")
    many = "scissors socks trousers gloves boots stairs ducks rabbits flowers children women men mice feet teeth".split()
    assert [a for a in asked if " is " in a and any(w in a.split("?")[0].split() for w in many)] == []
    assert [a for a in asked if "from" in a and a.split()[-1].strip(".") in ("Finnish", "Swedish", "German", "French")] == []


def test_a_capital_and_its_small_letter_are_never_both_offered(site, context):
    """E2: 'March' never comes with a wrong 'm'."""
    page = open_game(site, context)
    bad = page.evaluate("""() => { const bad = new Set();
      for (const w of Object.values(STOPS).flat().flatMap(s => s.words).filter(w => /^[A-Z]/.test(w.spell)))
        for (let n = 0; n < 200; n++) { const l = lettersOf(w.spell); if (l.includes(w.spell[0].toLowerCase()) && !w.spell.includes(w.spell[0].toLowerCase())) bad.add(w.en); }
      return [...bad]; }""")
    assert bad == []


@pytest.mark.parametrize("script", ["", THROWS, "Object.defineProperty(window, 'speechSynthesis', { value: undefined });"])
def test_without_a_voice_the_text_is_there(site, context, script):
    """E8."""
    page = open_game(site, context, script, matka={"grade": 8, "g": {}})
    page.evaluate("() => { startRound(8, 0); round.tasks = ['opi', 'saanto', 'n', 'l', 'j', 'k'].map(k => ({ k, s: 0, i: k === 'saanto' ? 0 : 1 })); nextTask(); }")
    assert play_round(page) == ["opi", "saanto", "n", "l", "j", "k"]
    page.evaluate("() => { startRound(8, 0); round.tasks = [{ k: 'n', s: 0, i: 0 }]; round.at = 0; nextTask(); }")
    assert page.locator(".kysymys .en").inner_text() == "unless" and page.locator(".kaiutin:visible").count() == 0
    assert page.errors == []


def test_the_ear_goes_first_and_the_mute_counts(site, context):
    """E8: from grade 3 the word is heard before it is read; muted, it is read at once."""
    page = open_game(site, context, VOICE, matka={"grade": 8, "g": {}})
    one = "() => { startRound(8, 0); round.tasks = [{ k: 'n', s: 0, i: 0 }]; round.at = 0; nextTask(); }"
    page.evaluate(one)
    assert page.locator(".kysymys .en").inner_text() == "Kuuntele…"
    page.get_by_text("unless", exact=True).wait_for()
    page.evaluate("localStorage.setItem('ai-pelit:_aani:mykistetty', '1')")
    count = page.evaluate("said.length")
    page.evaluate(one)
    assert page.locator(".kysymys .en").inner_text() == "unless" and page.evaluate("said.length") == count


def test_the_right_answer_blip_is_quiet(site, context):
    """#337: 0.3 at most, and every sound the game plays has a volume and is loaded."""
    page = open_game(site, context, matka={"grade": 5, "g": {}})
    page.evaluate("() => { window.played = []; AiPelitAanet.play = (n, o) => { played.push([n, o.vol]); return true; }; startRound(5, 0); round.tasks = ['n', 'l', 'j', 'k'].map(k => ({ k, s: 0, i: 0 })); nextTask(); }")
    play_round(page)
    played = dict(page.evaluate("played"))
    assert played["onnistui"] == 0.3 and {"pop", "askel", "valinta", "mitali"} <= set(played) and all(0 < v <= 0.6 for v in played.values())


def test_a_reload_keeps_the_round(site, context):
    """E9."""
    page = open_game(site, context, matka={"grade": 2, "g": {}})
    page.locator(".s0").tap()
    for _ in range(4):
        play_task(page)
    was = page.evaluate("JSON.stringify(round)")
    page.reload()
    page.get_by_text("Jatka: Skotlanti").tap()
    assert page.evaluate("JSON.stringify(round)") == was and page.locator("#kierros").is_visible()
    page.locator("#pois").tap()
    assert page.get_by_text("Jatka: Skotlanti").is_visible()


@pytest.mark.parametrize("trip,rnd", [
    ("{", "nope"), ("null", "null"), ("[]", "{}"), ('{"grade":99,"g":5}', '{"g":3,"stop":9,"tasks":[],"at":0}'),
    ('{"grade":3,"g":{"3":{"stars":"x","seen":[null,"9.9"],"box":["n.0.99","z.1.1",{}]}}}',
     '{"g":3,"stop":0,"tasks":[{"k":"n","s":0,"i":77}],"at":0,"missed":[],"total":1}')])
def test_a_broken_save_starts_clean(site, context, trip, rnd):
    """E9: and other games' saves stay as they were."""
    page = open_game(site, context, raw={KEY + "matka": trip, KEY + "kierros": rnd, "ai-pelit:muu:x": "7"})
    if page.locator("#luokat").is_visible():
        page.locator(".luokka[data-n='3']").tap()
    assert page.locator(".jatka").count() == 0
    page.locator(".s0").tap()
    play_task(page)
    assert page.errors == [] and page.evaluate("localStorage.getItem('ai-pelit:muu:x')") == "7"


FITS = """() => { const W = innerWidth, H = innerHeight, out = [];
  const seen = e => e.offsetParent && !e.closest('.pallo') && !e.closest('ul');
  const chip = [...document.querySelectorAll('#paneeli:not([hidden]) *, main:not([hidden]) *')].filter(e => seen(e) && !e.closest('svg'));
  for (const e of chip) { const r = e.getBoundingClientRect(); if (r.left < -9 || r.top < -1 || r.right > W + 9 || r.bottom > H + 1) out.push([e.className || e.id || e.tagName, e.textContent.slice(0, 30), Math.round(r.left), Math.round(r.top), Math.round(r.right), Math.round(r.bottom)]); }
  const k = $('kehote').getBoundingClientRect();
  if (!$('kierros').hidden) for (const e of $('kentta').children) { const r = e.getBoundingClientRect(); if (r.height && !e.matches('.pallo, .kehu') && r.top < k.bottom - 1) out.push(['over the prompt', e.className]); }
  if (!$('kierros').hidden) for (const p of document.querySelectorAll('.laatat, .kirjaimet, .vastaukset, .joki, .lause')) for (const q of document.querySelectorAll('.laatat, .kirjaimet, .vastaukset, .joki, .lause')) {
    if (p === q) continue; const a = p.getBoundingClientRect(), b = q.getBoundingClientRect();
    if (Math.min(a.right, b.right) - Math.max(a.left, b.left) > 2 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 2) out.push(['overlap', p.className, q.className]); }
  return out; }"""


@pytest.mark.parametrize("size", SIZES)
def test_everything_fits(site, context, size):
    """E10: every card, sentence, talk and spelling of all grades, with the voice buttons on."""
    page = open_game(site, context, VOICE)
    turn(page, size)
    page.add_style_tag(content="*{animation:none!important;transition:none!important}")
    assert page.evaluate(FITS) == []
    bad = page.evaluate("""() => { const fits = %s, bad = [];
      for (const { n: g } of GRADES) {
        trip.grade = g; trip.g[g].stars = [3, 2, 1, 0, 0, 0]; showMap(); for (const x of fits()) bad.push([g, 'map', x]);
        startRound(g, 0);
        STOPS[g].forEach((st, s) => {
          const tasks = [{ k: 'saanto', s, i: 0 }];
          for (const k of ['opi', 'l', 'j', 'n', 'k']) st[LISTS[k] || 'words'].forEach((x, i) => { if (k !== 'k' || (g >= 3 && x.spell)) tasks.push({ k, s, i, again: 1, rev: i %% 2 === 1 }); });
          for (const t of tasks) { round.tasks = [t]; round.at = 0; nextTask();
            const help = [...document.querySelectorAll('.kupla .pieni')][0]; if (help) help.click();
            if (t.k === 'l') document.querySelector('.lause').textContent = itemOf(g, t).en;
            for (const x of fits()) bad.push([g, s, t.k, t.i, x]);
            for (const b of document.querySelectorAll('.pallo .teksti')) if (b.scrollWidth > b.clientWidth + 1 || b.offsetHeight > b.parentNode.offsetHeight * 0.8) bad.push([g, s, 'balloon', b.textContent]);
            if (t.k === 'l' || t.k === 'j') { const x = itemOf(g, t); explain(x.right || x.en, x.fi, x.why || st.rule); for (const y of fits()) bad.push([g, s, 'panel', y]); }
          }
        });
        round.missed = STOPS[g][0].words.map((_, i) => `n.0.${i}`); stopTask(); showEnd(); for (const x of fits()) bad.push([g, 'end', x]);
      }
      return bad; }""" % FITS)
    assert bad == [], (len(bad), bad[:12])


def test_turning_the_phone_keeps_the_task(site, context):
    """E10: mid-bridge and mid-balloons."""
    page = open_game(site, context, matka={"grade": 5, "g": {}})
    page.evaluate("() => { startRound(5, 0); round.tasks = [{ k: 'l', s: 0, i: 0 }, { k: 'n', s: 0, i: 0 }, { k: 'n', s: 0, i: 1 }]; round.at = 0; nextTask(); }")
    page.locator(".laatta").get_by_text("turn", exact=True).tap()
    turn(page, SIZES[3])
    assert page.locator(".lankku.on").count() == 1
    for word in "left at the bank".split():
        page.locator(".laatta:enabled").get_by_text(word, exact=True).tap()
    page.wait_for_function("round.at === 1")
    turn(page, SIZES[1])
    play_task(page)
    assert page.evaluate("round.at") == 2 and page.errors == []

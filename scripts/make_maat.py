#!/usr/bin/env python3
"""Draws the countries of games/kaupungit (#1137): writes maat.js and liput.webp into a version folder.

    python3 scripts/make_maat.py <countries.geojson> <flag-icons folder> games/kaupungit/v<N>

The borders are Natural Earth 1:10m, public domain, as Sweden sees them (Crimea in Ukraine, Kosovo of its
own): github.com/nvkelso/natural-earth-vector, geojson/ne_10m_admin_0_countries_swe.geojson. The flags are
the 4x3 ones of the npm package flag-icons (MIT). Needs Playwright's Chromium and Pillow for the flags.

The countries are the 193 of the United Nations, its observers the Vatican and Palestine, and Kosovo.
"""
import io
import json
import math
import sys
from collections import defaultdict
from pathlib import Path

NIMET = dict(pari.split(":") for pari in """
FI:Suomi|SE:Ruotsi|NO:Norja|DK:Tanska|IS:Islanti|EE:Viro|LV:Latvia|LT:Liettua|GB:Iso-Britannia|IE:Irlanti|FR:Ranska
BE:Belgia|NL:Alankomaat|LU:Luxemburg|MC:Monaco|DE:Saksa|PL:Puola|CZ:Tšekki|SK:Slovakia|AT:Itävalta|CH:Sveitsi
LI:Liechtenstein|HU:Unkari|ES:Espanja|PT:Portugali|AD:Andorra|IT:Italia|VA:Vatikaani|SM:San Marino|MT:Malta
SI:Slovenia|HR:Kroatia|BA:Bosnia ja Hertsegovina|RS:Serbia|ME:Montenegro|XK:Kosovo|MK:Pohjois-Makedonia|AL:Albania
GR:Kreikka|BG:Bulgaria|CY:Kypros|RO:Romania|MD:Moldova|UA:Ukraina|BY:Valko-Venäjä|RU:Venäjä
TR:Turkki|SY:Syyria|LB:Libanon|IL:Israel|PS:Palestiina|JO:Jordania|IQ:Irak|SA:Saudi-Arabia|YE:Jemen|OM:Oman
AE:Arabiemiirikunnat|QA:Qatar|BH:Bahrain|KW:Kuwait|IR:Iran|GE:Georgia|AM:Armenia|AZ:Azerbaidžan|KZ:Kazakstan
UZ:Uzbekistan|TM:Turkmenistan|KG:Kirgisia|TJ:Tadžikistan|AF:Afganistan|PK:Pakistan|IN:Intia|NP:Nepal|BT:Bhutan
BD:Bangladesh|LK:Sri Lanka|MV:Malediivit|CN:Kiina|MN:Mongolia|KP:Pohjois-Korea|KR:Etelä-Korea|JP:Japani|MM:Myanmar
TH:Thaimaa|LA:Laos|KH:Kambodža|VN:Vietnam|MY:Malesia|SG:Singapore|BN:Brunei|ID:Indonesia|PH:Filippiinit|TL:Itä-Timor
MA:Marokko|DZ:Algeria|TN:Tunisia|LY:Libya|EG:Egypti|SD:Sudan|MR:Mauritania|SN:Senegal|GM:Gambia|GW:Guinea-Bissau
GN:Guinea|SL:Sierra Leone|LR:Liberia|CV:Kap Verde|ML:Mali|BF:Burkina Faso|NE:Niger|CI:Norsunluurannikko|GH:Ghana
TG:Togo|BJ:Benin|NG:Nigeria|TD:Tšad|CF:Keski-Afrikan tasavalta|CM:Kamerun|GQ:Päiväntasaajan Guinea|GA:Gabon
CG:Kongon tasavalta|CD:Kongon demokraattinen tasavalta|ST:São Tomé ja Príncipe|AO:Angola|ER:Eritrea|DJ:Djibouti
ET:Etiopia|SO:Somalia|SS:Etelä-Sudan|KE:Kenia|UG:Uganda|RW:Ruanda|BI:Burundi|TZ:Tansania|ZM:Sambia|MW:Malawi
MZ:Mosambik|ZW:Zimbabwe|BW:Botswana|NA:Namibia|ZA:Etelä-Afrikka|LS:Lesotho|SZ:Eswatini|MG:Madagaskar|KM:Komorit
MU:Mauritius|SC:Seychellit|CA:Kanada|US:Yhdysvallat|MX:Meksiko|GT:Guatemala|BZ:Belize|HN:Honduras|SV:El Salvador
NI:Nicaragua|CR:Costa Rica|PA:Panama|CU:Kuuba|BS:Bahama|JM:Jamaika|HT:Haiti|DO:Dominikaaninen tasavalta
KN:Saint Kitts ja Nevis|AG:Antigua ja Barbuda|DM:Dominica|LC:Saint Lucia|VC:Saint Vincent ja Grenadiinit|BB:Barbados
GD:Grenada|TT:Trinidad ja Tobago|CO:Kolumbia|VE:Venezuela|GY:Guyana|SR:Suriname|EC:Ecuador|BR:Brasilia|PE:Peru
BO:Bolivia|PY:Paraguay|CL:Chile|AR:Argentiina|UY:Uruguay|AU:Australia|NZ:Uusi-Seelanti|PG:Papua-Uusi-Guinea
SB:Salomonsaaret|VU:Vanuatu|FJ:Fidži|PW:Palau|FM:Mikronesia|MH:Marshallinsaaret|NR:Nauru|KI:Kiribati|TV:Tuvalu
WS:Samoa|TO:Tonga""".strip().replace("\n", "|").split("|"))

# Continent: its name, the map's centre (lon, lat; no lat for Mercator's projection), and the areas that are practised one at a time.
MAANOSAT = {
    "eurooppa": ("Eurooppa", (15, 52), {
        "Pohjola ja Baltia": "FI SE NO DK IS EE LV LT", "Länsi-Eurooppa": "GB IE FR BE NL LU MC",
        "Keski-Eurooppa": "DE PL CZ SK AT CH LI HU", "Etelä-Eurooppa": "ES PT AD IT VA SM MT",
        "Länsi-Balkan": "SI HR BA RS ME XK MK AL", "Itä- ja Kaakkois-Eurooppa": "GR BG CY RO MD UA BY RU"}),
    "aasia": ("Aasia", (90, None), {
        "Lähi-itä": "TR SY LB IL PS JO IQ", "Arabian niemimaa ja Iran": "SA YE OM AE QA BH KW IR",
        "Kaukasia ja Keski-Aasia": "GE AM AZ KZ UZ TM KG TJ", "Etelä-Aasia": "AF PK IN NP BT BD LK MV",
        "Itä-Aasia": "CN MN KP KR JP", "Kaakkois-Aasian manner": "MM TH LA KH VN",
        "Kaakkois-Aasian saaret": "MY SG BN ID PH TL"}),
    "afrikka": ("Afrikka", (18, 3), {
        "Pohjois-Afrikka": "MA DZ TN LY EG SD", "Läntisin Afrikka": "MR SN GM GW GN SL LR CV",
        "Guineanlahti ja Sahel": "ML BF NE CI GH TG BJ NG", "Keski-Afrikka": "TD CF CM GQ GA CG CD ST AO",
        "Afrikan sarvi": "ER DJ ET SO SS", "Itä-Afrikka": "KE UG RW BI TZ",
        "Eteläinen Afrikka": "ZM MW MZ ZW BW NA ZA LS SZ", "Intian valtameren saaret": "MG KM MU SC"}),
    "pohjois-amerikka": ("Pohjois-Amerikka", (-90, 35), {
        "Kolme suurta": "CA US MX", "Väli-Amerikka": "GT BZ HN SV NI CR PA",
        "Karibian suuret saaret": "CU BS JM HT DO", "Pikku-Antillit": "KN AG DM LC VC BB GD TT"}),
    "etela-amerikka": ("Etelä-Amerikka", (-60, -18), {
        "Pohjoisosa": "CO VE GY SR EC BR", "Eteläosa": "PE BO PY CL AR UY"}),
    "oseania": ("Oseania", (160, -12), {
        "Suuret saaret": "AU NZ PG SB VU FJ", "Pienet saarivaltiot": "PW FM MH NR KI TV WS TO"}),
}
# An area whose own countries would make the map too wide: its lowest and highest lon and lat.
NAKYMAT = {"Itä- ja Kaakkois-Eurooppa": (20, 34, 46, 62)}
# Island states whose largest island is not where the others are: where to put the dot.
PISTEET = {"KI": (173, 1.4), "MH": (171.2, 7.1), "FM": (158.2, 6.9), "TV": (179.2, -8.5), "MV": (73.5, 4.2)}
RUUTU = (330, 430)   # the map on a small phone, px
LIPPU = (96, 72)


def projection(lon0, lat0):
    """Lambert's equal-area projection around a point, in km, y downwards."""
    f0 = math.radians(lat0)

    def project(p):
        f, d = math.radians(p[1]), math.radians(p[0] - lon0)
        k = 6371 * math.sqrt(2 / max(1e-3, 1 + math.sin(f0) * math.sin(f) + math.cos(f0) * math.cos(f) * math.cos(d)))
        return k * math.cos(f) * math.sin(d), -k * (math.cos(f0) * math.sin(f) - math.sin(f0) * math.cos(f) * math.cos(d))
    return project


def mercator(lon0):
    """For Asia, so wide that north would lean far over at its edges in the other projection."""
    def project(p):
        d = (p[0] - lon0 + 180) % 360 - 180
        return 6371 * math.radians(d), -6371 * math.asinh(math.tan(math.radians(max(-80, min(83, p[1])))))
    return project


def area(a):
    return abs(sum(a[i - 1][0] * a[i][1] - a[i][0] * a[i - 1][1] for i in range(len(a)))) / 2


def box(points):
    xs, ys = zip(*points)
    return min(xs), min(ys), max(xs), max(ys)


def simplify(a, tolerance):
    """Douglas-Peucker."""
    keep, stack = {0, len(a) - 1}, [(0, len(a) - 1)]
    while stack:
        i, j = stack.pop()
        (x1, y1), (x2, y2) = a[i], a[j]
        length = math.hypot(x2 - x1, y2 - y1)
        far, at = tolerance, None
        for n in range(i + 1, j):
            x, y = a[n]
            d = abs((x2 - x1) * (y1 - y) - (x1 - x) * (y2 - y1)) / length if length else math.hypot(x - x1, y - y1)
            if d > far:
                far, at = d, n
        if at:
            keep.add(at)
            stack += [(i, at), (at, j)]
    return [a[i] for i in sorted(keep)]


def clip(a, window):
    x1, y1, x2, y2 = window
    for axis, limit, side in ((0, x1, 1), (0, x2, -1), (1, y1, 1), (1, y2, -1)):
        out = []
        for i in range(len(a)):
            p, q = a[i - 1], a[i]
            if ((p[axis] - limit) * side >= 0) != ((q[axis] - limit) * side >= 0):
                t = (limit - p[axis]) / (q[axis] - p[axis])
                out.append(tuple(limit if k == axis else p[k] + t * (q[k] - p[k]) for k in (0, 1)))
            if (q[axis] - limit) * side >= 0:
                out.append(q)
        a = out
        if not a:
            break
    return a


def label_point(a):
    """The point of a ring farthest from its edges, of a 24 x 24 grid."""
    x1, y1, x2, y2 = box(a)
    best, at = -1, None
    for i in range(1, 24):
        for j in range(1, 24):
            x, y = x1 + (x2 - x1) * i / 24, y1 + (y2 - y1) * j / 24
            inside, near = False, 1e9
            for k in range(len(a)):
                (px, py), (qx, qy) = a[k - 1], a[k]
                if (py > y) != (qy > y) and x < (qx - px) * (y - py) / (qy - py) + px:
                    inside = not inside
                length = (qx - px) ** 2 + (qy - py) ** 2
                t = max(0, min(1, ((x - px) * (qx - px) + (y - py) * (qy - py)) / length)) if length else 0
                near = min(near, math.hypot(px + t * (qx - px) - x, py + t * (qy - py) - y))
            if inside and near > best:
                best, at = near, (x, y)
    return at


def svg_path(a):
    points = [(round(x), round(y)) for x, y in a]
    steps = [f"{q[0] - p[0]} {q[1] - p[1]}" for p, q in zip(points, points[1:]) if p != q]
    return f"M{points[0][0]} {points[0][1]}l{' '.join(steps).replace(' -', '-')}z" if len(steps) > 1 else ""


def read_rings(path):
    """[(country code, outer ring?, [(lon, lat)])], and the vertices where borders meet."""
    rings, beside = [], defaultdict(set)
    for feature in json.loads(Path(path).read_text())["features"]:
        geometry = feature["geometry"]
        code = feature["properties"]["ISO_A2_EH"]
        # Clipperton, Brazil's island and Australia's far islands carry their owner's code.
        if code in NIMET and feature["properties"]["TYPE"] == "Dependency":
            code = "-99"
        for polygon in geometry["coordinates"] if geometry["type"] == "MultiPolygon" else [geometry["coordinates"]]:
            for n, ring in enumerate(polygon):
                ring = [(round(p[0], 6), round(p[1], 6)) for p in ring[:-1]]
                rings.append((code, n == 0, ring))
                for i, p in enumerate(ring):
                    beside[p] |= {ring[i - 1], ring[(i + 1) % len(ring)]}
    return rings, {p for p, others in beside.items() if len(others) > 2}


def continent(rings, joints, centre, areas):
    project = mercator(centre[0]) if centre[1] is None else projection(*centre)
    own = {c: name for name, codes in areas.items() for c in codes.split()}
    shapes = defaultdict(list)
    for code, outer, ring in rings:
        if outer and code in own:
            shapes[code].append([project(p) for p in ring])
    largest = {c: max(shapes[c], key=area) for c in own}
    spots = {c: project(PISTEET[c]) for c in own if c in PISTEET}
    views = {}
    for name, codes in areas.items():
        points = []
        for c in codes.split():   # its big parts, but not Svalbard, nor French Guiana on Europe's map
            points += [spots[c]] if c in spots else [p for a in shapes[c]
                                                      if area(a) >= .15 * area(largest[c]) and math.dist(a[0], largest[c][0]) < 5500 for p in a]
        if name in NAKYMAT:
            w, s, e, n = NAKYMAT[name]
            points = [project(p) for p in ((w, s), (e, s), (w, n), (e, n), ((w + e) / 2, s), ((w + e) / 2, n))]
        x1, y1, x2, y2 = box(points)
        pad = .04 * max(x2 - x1, y2 - y1)
        views[name] = (x1 - pad, y1 - pad, x2 + pad, y2 + pad)
    km = {name: max((x2 - x1) / RUUTU[0], (y2 - y1) / RUUTU[1]) for name, (x1, y1, x2, y2) in views.items()}   # per px
    x1, y1, x2, y2 = box([p for v in views.values() for p in (v[:2], v[2:])])
    window = (x1 - (x2 - x1) * .6, y1 - (y2 - y1) * .6, x2 + (x2 - x1) * .6, y2 + (y2 - y1) * .6)
    coarse = 1.5 * sorted(km.values())[len(km) // 2]
    tolerance = {c: max(.5, .6 * km[own[c]]) if c in own else coarse for c, _, _ in rings}
    # A border two countries share is simplified once, by the stricter one's rule, so no gap opens.
    strict = {}
    for code, _, ring in rings:
        for p in ring:
            strict[p] = min(strict.get(p, 1e9), tolerance[code])
    paths = defaultdict(str)
    for code, outer, ring in rings:
        whole = [project(p) for p in ring]
        if not clip(whole, window) or min(math.hypot(*p) for p in whole) > 9500:
            continue
        if any(math.dist(p, q) > 15000 for p, q in zip(whole, whole[1:])):   # torn apart behind the globe
            continue
        if area(whole) < (2.5 * tolerance[code]) ** 2 and not (code in own and whole == largest[code]):
            continue
        ends = [i for i, p in enumerate(ring) if p in joints]
        if len(ends) < 2:
            ends = sorted({0, max(range(len(ring)), key=lambda i: math.dist(whole[0], whole[i]))} if not ends
                          else {ends[0], (ends[0] + len(ring) // 2) % len(ring)})
        a = []
        for n, i in enumerate(ends):
            j = ends[(n + 1) % len(ends)]
            arc = ring[i:j + 1] if j > i else ring[i:] + ring[:j + 1]
            forward = arc[0] <= arc[-1]   # the same way round for both countries
            line = [project(p) for p in (arc if forward else arc[::-1])]
            line = simplify(line, min(strict[p] for p in arc))
            a += (line if forward else line[::-1])[:-1]
        a = clip(a, window)
        if len(a) > 2:
            paths[code if code in own else ""] += svg_path(a)
    places = {}
    for c, name in own.items():
        x1, y1, x2, y2 = box(largest[c])
        if c in spots or min(x2 - x1, y2 - y1) < 15 * km[name]:
            x, y = spots.get(c) or ((x1 + x2) / 2, (y1 + y2) / 2)
            places[c] = [round(x), round(y), 1]   # 1 = so small that it needs a dot
        else:
            places[c] = [round(v) for v in label_point(simplify(clip(largest[c], views[name]), 2 * km[name]))]
    # The game gives names their places in this order, so a small country's name makes way for a big one's.
    def biggest_first(codes):
        return sorted(codes.split(), key=lambda c: (len(places[c]) > 2, -area(largest[c])))
    return {"tasot": [{"nimi": n, "nakyma": [round(v) for v in views[n]], "kohteet": biggest_first(codes)} for n, codes in areas.items()],
            "paikat": places, "muodot": {c: paths[c] for c in own}, "muut": paths[""]}


def draw_flags(folder, out):
    """One picture of every flag, 14 on a row, in the order of NIMET."""
    from PIL import Image
    from playwright.sync_api import sync_playwright
    w, h = LIPPU
    pictures = "".join(f'<img src="{(Path(folder) / "flags/4x3" / (c.lower() + ".svg")).resolve().as_uri()}">' for c in NIMET)
    page_file = out.with_name("liput.tmp.html")
    page_file.write_text(f"<style>body{{margin:0;width:{14 * w}px;font-size:0;line-height:0}}img{{width:{w}px;height:{h}px}}</style>{pictures}")
    try:
        with sync_playwright() as p:
            browser = p.chromium.launch()
            page = browser.new_page(viewport={"width": 14 * w, "height": 14 * h})
            page.goto(page_file.resolve().as_uri())
            assert page.evaluate("[...document.images].every(i => i.complete && i.naturalWidth)")
            picture = page.screenshot(omit_background=True)
            browser.close()
    finally:
        page_file.unlink()
    Image.open(io.BytesIO(picture)).save(out, quality=82, method=6)


def main():
    countries, flags, folder = sys.argv[1], sys.argv[2], Path(sys.argv[3])
    rings, joints = read_rings(countries)
    lines = ["'use strict';", "// Written by scripts/make_maat.py: the countries by continent, in km around each map's centre.",
             "// Borders: Natural Earth (public domain). Flags in liput.webp: flag-icons (MIT, Panayiotis Lipiridis).",
             f"const MAIDEN_NIMET = {json.dumps(NIMET, ensure_ascii=False)};", "const MAANOSAT = {"]
    for key, (name, centre, areas) in MAANOSAT.items():
        data = {"nimi": name, **continent(rings, joints, centre, areas)}
        lines.append(f"{json.dumps(key)}: {json.dumps(data, ensure_ascii=False, separators=(',', ':'))},")
        print(name, len(data["paikat"]), "countries,", len(lines[-1]) // 1000, "kB, dots:",
              " ".join(c for c, p in data["paikat"].items() if len(p) > 2))
    (folder / "maat.js").write_text("\n".join(lines) + "\n};\n")
    draw_flags(flags, folder / "liput.webp")


if __name__ == "__main__":
    main()

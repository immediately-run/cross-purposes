#!/usr/bin/env python3
"""Turn an OpenStreetMap extract into a game map.

    python3 tools/map/build.py budapest budapest.osm.pbf src/data/budapest.json

Needs osmium, shapely and numpy. What is special about a place is in cities.py; everything here is generic.
Output is a derivative database of OpenStreetMap and stays under the ODbL (src/data/LICENSE-ODbL.md).
"""
import collections, heapq, json, math, os, pickle, sys
import numpy as np
import osmium
from shapely import transform, wkb
from shapely.geometry import LineString, Point, Polygon, box
from shapely.ops import substring, unary_union
from shapely.strtree import STRtree
from cities import CITIES

CITY = CITIES[sys.argv[1]]
S, W, N, E = CITY['bbox']
MX, MY = 111320 * math.cos(math.radians((S + N) / 2)), 110574
WIDTH, HEIGHT = (E - W) * MX, (N - S) * MY
AREA = box(0, 0, WIDTH, HEIGHT)
PROTECTED = {'place_of_worship', 'school', 'kindergarten', 'hospital', 'clinic', 'childcare', 'social_facility', 'monastery',
             'grave_yard', 'college', 'nursing_home'}
PROTECTED_BUILDING = {'church', 'chapel', 'cathedral', 'synagogue', 'school', 'kindergarten', 'hospital', 'mosque', 'temple'}
WORK = {'commercial', 'office', 'retail', 'industrial', 'farm_auxiliary'}
KINDS = {kind: values | CITY.get('kinds', {}).get(kind, set()) for kind, values in {
    'money': {'bank', 'bureau_de_change', 'jewelry', 'casino', 'mall'},
    'food': {'supermarket', 'marketplace', 'convenience', 'greengrocer', 'bakery', 'butcher'},
    'fuel': {'fuel', 'parking', 'car_rental', 'charging_station'},
    'metal': {'doityourself', 'hardware', 'car_repair', 'car', 'car_parts', 'bicycle', 'trade'},
    'comms': {'telecommunication', 'newspaper', 'it', 'post_office', 'studio'},
    'police': {'police', 'fire_station'},
    'museum': {'museum', 'gallery'},
    'gov': {'government', 'townhall', 'courthouse'},
    'hotel': {'hotel', 'hostel'},
}.items()}
ROAD = {'primary': 3, 'primary_link': 2, 'trunk': 3, 'secondary': 3, 'secondary_link': 2, 'tertiary': 2, 'tertiary_link': 1,
        'unclassified': 1, 'residential': 1, 'living_street': 1, 'pedestrian': 0, 'service': 0,
        **CITY.get('roads', {})}
KEYS = ('amenity', 'tourism', 'shop', 'office', 'railway', 'leisure', 'historic') + CITY.get('keys', ())


def read(path):
    out = collections.defaultdict(list)
    f = osmium.geom.WKBFactory()
    bounds = box(W, S, E, N)

    class Handler(osmium.SimpleHandler):
        def area(self, a):
            t = dict(a.tags)
            kind = ('buildings' if 'building' in t else
                    'water' if t.get('natural') == 'water' or t.get('waterway') == 'riverbank' else
                    'parks' if t.get('leisure') in ('park', 'garden') or t.get('landuse') in ('grass', 'forest', 'recreation_ground')
                    or t.get('natural') == 'wood' or any(t.get(k) == v for k, v in CITY.get('parks', ())) else None)
            if not kind:
                return
            try:
                g = wkb.loads(f.create_multipolygon(a), hex=True)
            except Exception:
                return
            if g.intersects(bounds):
                out[kind].append((a.orig_id(), t, g))

        def way(self, w):
            t = dict(w.tags)
            stream = 'waterway' in t and t.get('name') in CITY.get('streams', {})
            if 'highway' not in t and 'railway' not in t and not stream:
                return
            try:
                g = wkb.loads(f.create_linestring(w), hex=True)
            except Exception:
                return
            if stream:
                # A line on the map, but water on the ground.
                out['streams'].append((w.id, t, g))
            elif g.intersects(bounds):
                out['roads' if 'highway' in t else 'rail'].append((w.id, t, g, [n.ref for n in w.nodes]))

        def node(self, n):
            if n.location.valid() and W < n.location.lon < E and S < n.location.lat < N and len(n.tags):
                t = dict(n.tags)
                if any(k in t for k in ('amenity', 'railway', 'tourism', 'office', 'shop', 'historic', 'station') + CITY.get('keys', ())) or t.get('highway') == 'bus_stop':
                    out['nodes'].append((n.id, t, (n.location.lon, n.location.lat)))

    Handler().apply_file(path, locations=True)
    return out


def project(g):
    return transform(g, lambda a: np.c_[(a[:, 0] - W) * MX, (N - a[:, 1]) * MY])


def polys(g):
    return [p for p in (g.geoms if hasattr(g, 'geoms') else [g]) if p.geom_type == 'Polygon' and p.area > 1]


def ring(coords, tolerance):
    """A closed ring as whole metres, first point absolute and the rest as steps."""
    c = [(round(x), round(y)) for x, y in Polygon(coords).simplify(tolerance).exterior.coords[:-1]]
    c = [p for i, p in enumerate(c) if p != c[i - 1]]
    return delta(c) if len(c) >= 3 else None


def delta(c):
    return [c[0][0], c[0][1]] + [v for a, b in zip(c, c[1:]) for v in (b[0] - a[0], b[1] - a[1])]


def street_graph(data):
    pos, adj = {}, collections.defaultdict(dict)
    for way, t, g, refs in data['roads']:
        level = ROAD.get(t['highway'])
        if level is None or t.get('area') == 'yes' or t.get('access') in ('private', 'no') and level == 0:
            continue
        if t['highway'] == 'service' and t.get('service') in ('parking_aisle', 'driveway'):
            continue
        # A bridge goes by its own name, or by the number of its way where it has none.
        name = CITY.get('bridge_ways', {}).get(way, t.get('name'))
        bridge = CITY['bridges'].index(name) + 1 if t.get('bridge') and name in CITY['bridges'] else 0
        pts = [(x, y) for x, y, *_ in project(g).coords]
        for (a, p), (b, q) in zip(zip(refs, pts), zip(refs[1:], pts[1:])):
            if a == b or not all(4 <= v[0] <= WIDTH - 4 and 4 <= v[1] <= HEIGHT - 4 for v in (p, q)):
                continue
            pos[a], pos[b] = p, q
            if b not in adj[a] or adj[a][b][0] < level:
                adj[a][b] = adj[b][a] = (level, bridge, t.get('name', ''))
    # Largest connected part only.
    best, seen = [], set()
    for s in list(adj):
        if s in seen:
            continue
        seen.add(s); stack, part = [s], []
        while stack:
            u = stack.pop(); part.append(u)
            for v in adj[u]:
                if v not in seen:
                    seen.add(v); stack.append(v)
        if len(part) > len(best):
            best = part
    keep = set(best)
    adj = {u: dict(adj[u]) for u in keep}
    # Drop short dead ends of the smallest streets: clutter on a phone.
    changed = True
    while changed:
        changed = False
        for u in list(adj):
            if len(adj.get(u, ())) == 1:
                v, (level, *_) = next(iter(adj[u].items()))
                if level == 0 or math.dist(pos[u], pos[v]) < 12:
                    del adj[v][u]; del adj[u]; changed = True
    return pos, adj


def contract(pos, adj):
    """Join chains of two-way nodes into edges that carry their shape."""
    def is_junction(n):
        if len(adj[n]) != 2:
            return True
        (_, a), (_, b) = adj[n].items()
        return a[:2] != b[:2]
    junctions = [n for n in adj if is_junction(n)]
    index = {n: i for i, n in enumerate(junctions)}
    best = {}
    for u in junctions:
        for v in adj[u]:
            level, bridge, name = adj[u][v]
            chain, prev, cur = [u, v], u, v
            while cur not in index:
                nxt = next(x for x in adj[cur] if x != prev)
                chain.append(nxt); prev, cur = cur, nxt
            if cur == u:
                continue
            line = LineString([pos[n] for n in chain])
            key = (min(index[u], index[cur]), max(index[u], index[cur]))
            if key in best and best[key][0] <= line.length:
                continue
            if index[u] > index[cur]:
                line = LineString(line.coords[::-1])
            best[key] = (line.length, level, bridge, line, name)
    # Merge junctions closer than 14 m so that a crossing is one place, not eight.
    parent = list(range(len(junctions)))
    def find(i):
        while parent[i] != i:
            parent[i] = parent[parent[i]]; i = parent[i]
        return i
    for (a, b), (length, level, bridge, line, name) in sorted(best.items(), key=lambda kv: kv[1][0]):
        if length < 16 and not bridge:
            parent[find(b)] = find(a)
    groups = collections.defaultdict(list)
    for i in range(len(junctions)):
        groups[find(i)].append(pos[junctions[i]])
    ids = {root: k for k, root in enumerate(groups)}
    nodes = [(sum(p[0] for p in g) / len(g), sum(p[1] for p in g) / len(g)) for g in groups.values()]
    edges = {}
    for (a, b), (length, level, bridge, line, name) in best.items():
        i, j = ids[find(a)], ids[find(b)]
        if i == j:
            continue
        c = list(line.simplify(2).coords)
        c[0], c[-1] = nodes[i], nodes[j]
        if i > j:
            i, j, c = j, i, c[::-1]
        length = LineString(c).length
        # Two carriageways of one street become one wide street.
        if (i, j) not in edges or edges[i, j][0] > length:
            edges[i, j] = (length, max(level, edges.get((i, j), (0, 0))[1]), bridge, c, name)
    return nodes, split(nodes, edges) if 'split' in CITY else edges


def split(nodes, edges):
    """Give long streets without a crossing places to stand and doors to enter by."""
    out = {}
    for (a, b), (length, level, bridge, c, name) in edges.items():
        parts = 1 if bridge else max(1, round(length / CITY['split']))
        line, last = LineString(c), a
        for k in range(1, parts + 1):
            if k < parts:
                p = line.interpolate(k / parts, normalized=True)
                nodes.append((p.x, p.y)); to = len(nodes) - 1
            else:
                to = b
            piece = list(substring(line, (k - 1) / parts, k / parts, normalized=True).coords)
            i, j = min(last, to), max(last, to)
            out[i, j] = (length / parts, level, bridge, piece if last < to else piece[::-1], name)
            last = to
    return out


def main(source, target):
    cache = source + '.pickle'
    if os.path.exists(cache):
        data = pickle.load(open(cache, 'rb'))
    else:
        data = read(source); pickle.dump(dict(data), open(cache, 'wb'))

    raw_pos, adj = street_graph(data)
    nodes, edges = contract(raw_pos, adj)
    node_tree = STRtree([Point(p) for p in nodes])
    edge_items = list(edges.items())
    edge_tree = STRtree([LineString(e[3]) for _, e in edge_items])

    def shapes(kind):
        """Areas on the map in metres; a stream gets the width that cities.py gives it."""
        if kind == 'streams':
            return [project(g).buffer(CITY['streams'][t['name']] / 2) for _, t, g in data.get('streams', ())]
        return [project(g).buffer(0) for _, _, g in data[kind]]

    # ---- buildings
    buildings = []
    for _, t, g in data['buildings']:
        if t.get('building') in ('roof', 'construction', 'kiosk', 'service') or t.get('location') == 'underground':
            continue
        g = project(g)
        try:
            levels = float(t.get('building:levels', '').split(';')[0].replace(',', '.'))
        except ValueError:
            levels = 0
        for p in polys(g):
            if p.area >= 40 and AREA.contains(p.centroid):
                buildings.append({'g': p, 't': t, 'levels': levels, 'tags': set(), 'names': {t.get('name')}})
    tree = STRtree([b['g'] for b in buildings])
    for b in buildings:
        b['tags'] |= {(k, b['t'][k]) for k in KEYS if k in b['t']}
    for _, t, p in data['nodes']:
        q = project(Point(p))
        for j in tree.query(q):
            if buildings[j]['g'].covers(q):
                buildings[j]['tags'] |= {(k, t[k]) for k in KEYS if k in t}
                break
        else:
            # Where few buildings have tags, the one next to a lone point is what the point is about.
            near = [j for j in tree.query(q.buffer(CITY.get('snap', 0))) if buildings[j]['g'].area >= 40] if 'snap' in CITY else []
            if near and any(k in t for k in KEYS):
                j = min(near, key=lambda j: buildings[j]['g'].distance(q))
                buildings[j]['tags'] |= {(k, t[k]) for k in KEYS if k in t}
    for b in buildings:
        values = {v for _, v in b['tags']}
        b['protected'] = bool(values & PROTECTED) or ('office', 'diplomatic') in b['tags'] or b['t']['building'] in PROTECTED_BUILDING \
            or b['t'].get('addr:conscriptionnumber') in CITY.get('protected', ())
        b['kinds'] = {k for k, wanted in KINDS.items() if values & wanted}
        if b['t']['building'] in ('industrial', 'warehouse'):
            b['kinds'].add('metal')
        if b['t']['building'] in ('garage', 'garages', 'parking'):
            b['kinds'].add('fuel')
        known = CITY.get('known', {}).get(b['t'].get('addr:conscriptionnumber'))
        if known:
            b['kinds'] = {known}
        # Whether it really is what it plays.
        b['real'] = bool(known or any(values & wanted for wanted in KINDS.values())) and not b['protected']

    # ---- sites: a few buildings of each kind, spread out
    river = unary_union([g for g in shapes('water') if g.area > 20000] + shapes('streams'))
    def west(p):
        cut = river.intersection(LineString([(0, p.y), (WIDTH, p.y)]))
        return p.x < (cut.centroid.x if not cut.is_empty else 1700)
    def door(p):
        """The street corner a site is entered from."""
        return int(node_tree.nearest(p))
    sites, taken = [], []
    def far(p, d):
        return all(p.distance(q) >= d for q in taken)
    def add(kind, p, name, building):
        sites.append({'kind': kind, 'p': p, 'name': name, 'b': building, 'door': door(p)}); taken.append(p)

    def street(p):
        name = edge_items[int(edge_tree.nearest(p))][1][4]
        if name or 'name_within' not in CITY:
            return name
        named = [(edge_tree.geometries[k].distance(p), edge_items[k][1][4]) for k in edge_tree.query(p.buffer(CITY['name_within'])) if edge_items[k][1][4]]
        return min(named)[1] if named else ''
    def choose(among, same):
        best, score = None, 0
        for i in among:
            c = buildings[i]['g'].centroid
            if not far(c, 95) or not (60 < c.x < WIDTH - 60 and 60 < c.y < HEIGHT - 60):
                continue
            if Point(nodes[door(c)]).distance(c) > 90:
                continue
            # Farthest from its own kind, a little away from everything, and big enough to see.
            s = min([c.distance(q) for q in same] + [900]) + 0.6 * min([c.distance(q) for q in taken] + [400]) \
                + min(buildings[i]['g'].area, 2000) * 0.05
            if not buildings[i]['kinds'] and buildings[i]['t']['building'] in WORK:
                s += 300
            if s > score:
                best, score = i, s
        return best

    if 'stand_in' in CITY:
        # The few whose use is known come first, however small and close together.
        for i, b in enumerate(buildings):
            c = b['g'].centroid
            if b['real'] and far(c, 60) and Point(nodes[door(c)]).distance(c) <= 90:
                add(min(b['kinds']), c, street(c), i)
                print('real', sites[-1]['kind'], sites[-1]['name'], sorted(b['tags']))

    stations = {}
    for _, t, p in data['nodes']:
        if t.get('station') == 'subway' or t.get('railway') in ('station', 'subway_entrance', 'stop', 'halt'):
            if t.get('name') and (t.get('station') == 'subway' or t.get('railway') == 'station'):
                stations.setdefault(t['name'], []).append(project(Point(p)))
        if t.get('highway') == 'bus_stop' and t.get('name') in CITY.get('stops', {}):
            stations.setdefault(CITY['stops'][t['name']], []).append(project(Point(p)))
    lines = []
    for line, names in CITY['metro'].items():
        order = []
        for name in names:
            if name not in stations:
                print('no station', line, name); continue
            p = stations[name][0]
            near = [i for i, s in enumerate(sites) if s['kind'] == 'station' and s['name'] == name]
            if not near:
                j = [int(j) for j in tree.query(p.buffer(45)) if not buildings[j]['protected'] and buildings[j]['g'].area > 150]
                j.sort(key=lambda j: buildings[j]['g'].distance(p))
                add('station', p, name, j[0] if j else -1)
                near = [len(sites) - 1]
            order.append(near[0])
        lines.append({'name': line, 'stops': order})

    for kind, quota in CITY['quota'].items():
        pool = [i for i, b in enumerate(buildings) if kind in b['kinds'] and not b['protected'] and b['g'].area >= 150]
        for side, count in ((True, round(quota * CITY['west_share'])), (False, quota - round(quota * CITY['west_share']))):
            mine = [i for i in pool if west(buildings[i]['g'].centroid) == side]
            # Where a place has too few of a kind, ordinary buildings play the part, those people work in first.
            spare = [i for i, b in enumerate(buildings) if 'stand_in' in CITY and i not in pool and not b['protected'] and not b['kinds']
                     and b['g'].area >= CITY['stand_in'] and b['t']['building'] != 'apartments' and west(b['g'].centroid) == side]
            same = [s['p'] for s in sites if s['kind'] == kind]
            have = sum(1 for p in same if west(p) == side)
            for _ in range(count - have):
                best = choose(mine, same)
                if best is None:
                    best = choose(spare, same)
                if best is None:
                    print('short of', kind, 'west' if side else 'east'); break
                c = buildings[best]['g'].centroid
                add(kind, c, street(c), best); same.append(c)
    # Two sites must not share a door.
    used = {}
    for i, s in enumerate(sites):
        for j in sorted(range(len(nodes)), key=lambda j: math.dist(nodes[j], (s['p'].x, s['p'].y)))[:12]:
            if j not in used:
                s['door'] = j; used[j] = i; break

    # Blocks: the ordinary buildings around a site that take its colour.
    site_tree = STRtree([s['p'] for s in sites])
    out_buildings = []
    for i, b in enumerate(buildings):
        c = b['g'].centroid
        near = int(site_tree.nearest(c))
        own = next((k for k, s in enumerate(sites) if s['b'] == i), None)
        group = own if own is not None else near if c.distance(sites[near]['p']) < 105 and not b['protected'] else -1
        large, small = CITY.get('storeys', (5, 3))
        levels = b['levels'] or CITY.get('levels', {}).get(b['t']['building']) \
            or (1 if b['t']['building'] in ('garage', 'garages', 'shed') else large if b['g'].area > 180 else small)
        r = ring(b['g'].exterior.coords, 1.4)
        if r:
            out_buildings.append([round(min(levels, 20) * 3.3), group, 1 if own is not None else 2 if b['protected'] else 0] + r)

    # ---- water, parks, rail for looks
    def areas(kind, smallest, tolerance):
        found = shapes(kind) + (shapes('streams') if kind == 'water' else [])
        whole = unary_union([p for g in found for p in [g.intersection(AREA)] if p.area > smallest])
        out = []
        for p in polys(whole):
            outer = ring(p.exterior.coords, tolerance)
            holes = [ring(h.coords, tolerance) for h in p.interiors if Polygon(h).area > smallest]
            if outer:
                out.append([outer] + [h for h in holes if h])
        return out
    rail = []
    for _, t, g, _ in data['rail']:
        if t['railway'] == 'rail' and not t.get('tunnel'):
            for part in (lambda x: x.geoms if hasattr(x, 'geoms') else [x])(project(g).intersection(AREA)):
                if part.length > 60:
                    rail.append(delta([(round(x), round(y)) for x, y in part.simplify(3).coords]))
    labels = []
    for b in buildings:
        for name in b['names'] | ({b['t'].get('name:en')} if b['t'].get('name:en') else set()):
            if name in CITY['landmarks']:
                c = b['g'].centroid
                labels.append([CITY['landmarks'].pop(name), round(c.x), round(c.y)])
    for _, t, p in data['nodes']:
        for key, value, name in CITY.get('marks', ()):
            q = project(Point(p))
            if t.get(key) == value and AREA.contains(q):
                labels.append([name, round(q.x), round(q.y)])
    print('landmarks not found', list(CITY['landmarks']))

    out = {
        'name': CITY['name'], 'width': round(WIDTH), 'height': round(HEIGHT),
        'source': '© OpenStreetMap contributors, ODbL 1.0',
        'bridges': CITY['bridges'],
        'nodes': [v for p in nodes for v in (round(p[0]), round(p[1]))],
        # a, b, road level (0 lane to 3 avenue), bridge number or 0, inner points
        'edges': [[a, b, level, bridge] + [round(v) for p in c[1:-1] for v in p] for (a, b), (_, level, bridge, c, _) in edge_items],
        'sites': [[s['kind'], s['name'], round(s['p'].x), round(s['p'].y), s['door']] for s in sites],
        'metro': lines,
        'buildings': out_buildings,
        'water': areas('water', 400, 2.5), 'parks': areas('parks', 700, 3), 'rail': rail, 'labels': labels,
    }
    # One entry per line keeps diffs readable.
    text = '{\n' + ',\n'.join(f'{json.dumps(k)}:{json.dumps(v, separators=(",", ":"), ensure_ascii=False)}' for k, v in out.items()) + '\n}\n'
    open(target, 'w').write(text)
    print({k: len(v) for k, v in out.items() if isinstance(v, list)}, 'KB', len(text) // 1000)
    print(collections.Counter(s['kind'] for s in sites))


main(sys.argv[2], sys.argv[3])

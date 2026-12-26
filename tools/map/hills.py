#!/usr/bin/env python3
"""Fetch the shape of the ground for a game map.

    python3 tools/map/hills.py budapest src/data/budapest.json src/data/budapest-hills.json

Needs Pillow and numpy. Reads the open Terrain Tiles (https://registry.opendata.aws/terrain-tiles/);
who made the data is in src/data/LICENSE-hills.md. Heights are only for looks: no rule reads them.
"""
import io, json, math, sys, urllib.request
import numpy as np
from PIL import Image
from cities import CITIES

# The same corner and scale as in build.py: south, west, north, east.
S, W, N, E = CITIES[sys.argv[1]]['bbox']
MX, MY = 111320 * math.cos(math.radians((S + N) / 2)), 110574
ZOOM, STEP = 14, 40
URL = 'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{}/{}/{}.png'


def pixel(lon, lat):
    n = 256 * 2 ** ZOOM
    r = math.radians(lat)
    return (lon + 180) / 360 * n, (1 - math.asinh(math.tan(r)) / math.pi) / 2 * n


def smooth(a, times):
    for _ in range(times):
        p = np.pad(a, 1, mode='edge')
        a = (p[:-2, 1:-1] + p[2:, 1:-1] + p[1:-1, :-2] + p[1:-1, 2:] + 4 * a) / 8
    return a


def main(city, target):
    file = json.load(open(city))
    cols, rows = math.ceil(file['width'] / STEP) + 1, math.ceil(file['height'] / STEP) + 1
    x0, y0 = (int(v // 256) for v in pixel(W, N))
    x1, y1 = (int(v // 256) for v in pixel(E + 0.002, S - 0.002))
    world = np.zeros(((y1 - y0 + 1) * 256, (x1 - x0 + 1) * 256))
    for ty in range(y0, y1 + 1):
        for tx in range(x0, x1 + 1):
            rgb = np.asarray(Image.open(io.BytesIO(urllib.request.urlopen(URL.format(ZOOM, tx, ty)).read())).convert('RGB')).astype(float)
            world[(ty - y0) * 256:(ty - y0 + 1) * 256, (tx - x0) * 256:(tx - x0 + 1) * 256] = rgb[..., 0] * 256 + rgb[..., 1] + rgb[..., 2] / 256 - 32768
    # Large buildings are in the data as bumps.
    world = smooth(world, 12)
    grid = np.zeros((rows, cols))
    for r in range(rows):
        for c in range(cols):
            px, py = pixel(W + c * STEP / MX, N - r * STEP / MY)
            grid[r, c] = world[int(py) - y0 * 256, int(px) - x0 * 256]
    grid = smooth(grid, 2)
    river = np.percentile(grid, 2)
    above = np.maximum(0, grid - river)
    # The data shows roofs as much as ground: the flat side of the river lies some ten metres too high.
    heights = np.round(np.where(above < 24, above * 0.35, above - 24 * 0.65)).astype(int)
    print('river at', round(river), 'm, highest', heights.max(), 'm above it,', cols, 'x', rows)
    # Each row as steps from one point to the next, which packs well.
    steps = [[int(row[0])] + [int(b - a) for a, b in zip(row, row[1:])] for row in heights]
    open(target, 'w').write('{"step":%d,"cols":%d,"rows":[\n%s\n]}\n' % (STEP, cols, ',\n'.join(json.dumps(r, separators=(',', ':')) for r in steps)))


main(sys.argv[2], sys.argv[3])

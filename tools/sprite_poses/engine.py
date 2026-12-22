"""Pose construction for the fighter atlases.

New frames are built from the authored ones, the way a paper doll is: every limb is cut at its joint, moved and turned
as one piece, and only the edges opened by a cut receive a new outline. Cell size, foot pivot, palette and outline
colour stay those of the original art.
"""

import math
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parents[2]


def scale2x(a):
    """Scale2x: doubles pixel art rounding its steps, without creating colours."""
    p = np.pad(a, ((1, 1), (1, 1), (0, 0)), mode="edge")
    k = p.astype(np.int64)
    k[k[..., 3] == 0] = 0
    k = (k[..., 0] << 24) | (k[..., 1] << 16) | (k[..., 2] << 8) | k[..., 3]
    up, right, left, down = k[:-2, 1:-1], k[1:-1, 2:], k[1:-1, :-2], k[2:, 1:-1]
    pu, pr, pl, pd = p[:-2, 1:-1], p[1:-1, 2:], p[1:-1, :-2], p[2:, 1:-1]
    out = a.repeat(2, 0).repeat(2, 1)
    for (y, x), take, src in (
        ((0, 0), (left == up) & (left != down) & (up != right), pu),
        ((0, 1), (up == right) & (up != left) & (right != down), pr),
        ((1, 0), (down == left) & (down != right) & (left != up), pl),
        ((1, 1), (right == down) & (right != up) & (down != left), pd),
    ):
        out[y::2, x::2][take] = src[take]
    return out


def rotsprite(im, deg, scale=1.0):
    """RotSprite: enlarge 8x with Scale2x, then turn (and scale) picking the nearest pixel. Keeps lines and palette."""
    big = scale2x(scale2x(scale2x(np.asarray(im))))
    w, h = im.size
    r = math.radians(deg)
    c, s = math.cos(r), math.sin(r)
    W2, H2 = math.ceil((abs(w * c) + abs(h * s)) * scale), math.ceil((abs(w * s) + abs(h * c)) * scale)
    Y, X = np.mgrid[:H2, :W2] + 0.5
    u, v = (X - W2 / 2) / scale, (Y - H2 / 2) / scale
    ix, iy = np.floor((u * c + v * s + w / 2) * 8).astype(int), np.floor((-u * s + v * c + h / 2) * 8).astype(int)
    ok = (ix >= 0) & (iy >= 0) & (ix < w * 8) & (iy < h * 8)
    out = np.zeros((H2, W2, 4), np.uint8)
    out[ok] = big[iy[ok], ix[ok]]
    return Image.fromarray(out, "RGBA")


W, H, AX, AY = 256, 208, 128, 199
M = 64  # working margin around the cell
ORDER = [
    "idle",
    "win",
    "walk-contact",
    "walk-pass",
    "jump",
    "punch-windup",
    "punch-hit",
    "kick-hit",
    "block",
    "special-release",
    "hit",
    "down",
    "walk-down",
    "walk-up",
    "punch-recover",
    "kick-windup",
    "kick-recover",
    "crouch",
    "special-prep",
]
FINALE = {"idle": 0, "crouch": 3, "punch-hit": 5, "kick-hit": 8, "hit": 12, "down": 13, "jump": 14}
_c = {}


def cell(id, pose):
    if (id, pose) in _c:
        return _c[id, pose]
    if id in ("boss", "bribri"):
        im = Image.open(ROOT / "public/stages/finale" / f"{id}.png").convert("RGBA")
        i = FINALE[pose]
        box = ((i % 4) * 256, i // 4 * 208)
    else:
        im = Image.open(ROOT / "public/atlases" / f"{id}.png").convert("RGBA")
        box = (ORDER.index(pose) * 256, 0)
    a = np.asarray(im.crop((box[0], box[1], box[0] + W, box[1] + H))).copy()
    a[a[..., 3] < 128] = 0
    a[a[..., 3] >= 128, 3] = 255
    _c[id, pose] = a
    return a


def area(a):
    return (a[..., 3] > 0).sum()


def height(a):
    ys = np.nonzero(a[..., 3].any(1))[0]
    return ys.max() - ys.min() + 1


def crouch_scale(id):  # same formula as src/game/sprites/hd.js
    if id in ("boss", "bribri"):
        return 1.0
    i, c = cell(id, "idle"), cell(id, "crouch")
    return max(1, min(1.22, height(i) * 0.9 / height(c), max(1.1, math.sqrt(area(i) / area(c)))))


def polymask(polys):
    m = Image.new("L", (W * 4, H * 4))
    d = ImageDraw.Draw(m)
    for p in polys:
        d.polygon([(x * 4, y * 4) for x, y in p], fill=255)
    return np.asarray(m.resize((W, H), Image.BOX)) >= 128


def shift(m, dx, dy):
    o = np.zeros_like(m)
    h, w = m.shape
    o[max(0, dy) : h + min(0, dy), max(0, dx) : w + min(0, dx)] = m[
        max(0, -dy) : h + min(0, -dy), max(0, -dx) : w + min(0, -dx)
    ]
    return o


def near(m):
    return shift(m, 1, 0) | shift(m, -1, 0) | shift(m, 0, 1) | shift(m, 0, -1)


class Part:
    """Cut-out of an authored pose: `keep`/`cut` are polygons in cell coordinates, `pin` is the joint."""

    def __init__(s, id, pose, keep=None, cut=None, pin=(AX, AY), flip=False, heal=None):
        a = cell(id, pose).copy()
        solid = a[..., 3] > 0
        m = solid.copy()
        if keep:
            m &= polymask(keep)
        if cut:
            m &= ~polymask(cut)
        a[~m] = 0
        if heal:  # what the limb was hiding: neighbouring texture mirrored, row by row
            hole = polymask(heal) & ~m
            for y in range(H):
                xs = np.nonzero(hole[y])[0]
                if not len(xs):
                    continue
                x0, x1 = xs.min(), xs.max()
                L = [x for x in range(x0 - 1, max(-1, x0 - 40), -1) if m[y, x]]
                R = [x for x in range(x1 + 1, min(W, x1 + 40)) if m[y, x]]
                L, R = L[2:], R[2:]  # the first two are the outline of the removed limb
                for x in xs:
                    f = (x - x0 + 0.5) / (x1 - x0 + 1)
                    l, q = x - x0, x1 - x
                    use = (L, l) if (f < 0.5 and L) or not R else (R, q)
                    if use[0]:
                        a[y, x] = a[y, use[0][min(use[1], len(use[0]) - 1)]]
            for y in range(H):  # erase what is left of that outline on both sides of the patch
                xs = np.nonzero(hole[y])[0]
                if len(xs):
                    for x in (xs.min() - 1, xs.min() - 2, xs.max() + 1, xs.max() + 2):
                        if 0 <= x < W and m[y, x] and a[y, x, :3].astype(int).sum() < 190:
                            n = xs.min() if x < xs.min() else xs.max()
                            if a[y, n, 3]:
                                a[y, x] = a[y, n]
            m = a[..., 3] > 0
        raw = m & near(solid & ~m)  # edge opened by the cut: only this one gets a new outline
        a[raw, 3] = 254
        s.scale = crouch_scale(id) if pose == "crouch" else 1.0
        if flip:
            a = a[:, ::-1].copy()
            pin = (2 * AX - 1 - pin[0], pin[1])
        s.a, s.pin = a, pin

    def at(s, to=None, rot=0, shade=1.0, scale=1.0):
        """Image on the working canvas with the joint at `to`, turned `rot` degrees (positive leans forward)."""
        k = s.scale * scale
        px, py = s.pin
        if to is None:
            to = (AX + (px - AX) * s.scale, AY + (py - AY) * s.scale)
        ys, xs = np.nonzero(s.a[..., 3])
        r = int(max(abs(xs - px).max(), abs(ys - py).max())) + 3
        big = np.zeros((2 * r + 1, 2 * r + 1, 4), np.uint8)
        px, py = int(round(px)), int(round(py))
        y0, x0 = max(0, py - r), max(0, px - r)
        src = s.a[y0 : py + r + 1, x0 : px + r + 1]
        big[y0 - py + r : y0 - py + r + src.shape[0], x0 - px + r : x0 - px + r + src.shape[1]] = src
        im = Image.fromarray(big, "RGBA")
        if rot or k != 1:
            im = rotsprite(im, rot, k)
        out = Image.new("RGBA", (W + 2 * M, H + 2 * M))
        out.paste(im, (round(M + to[0] - im.width / 2 + 0.5), round(M + to[1] - im.height / 2 + 0.5)))
        a = np.asarray(out).copy()
        if shade != 1:
            a[..., :3] = np.clip(a[..., :3] * shade, 0, 255)
        return a


_pal = {}


def palette(id):
    if id not in _pal:
        a = np.concatenate([cell(id, p)[cell(id, p)[..., 3] > 0][:, :3] for p in ("idle", "jump", "kick-hit")])
        _pal[id] = np.unique(a, axis=0).astype(int)
    return _pal[id]


_out = {}


def outline(id):
    """The colour the artist used for the outline: the most common dark one on the silhouette."""
    if id not in _out:
        a = cell(id, "idle")
        m = a[..., 3] > 0
        edge = a[m & near(~m)][:, :3]
        u, n = np.unique(edge, axis=0, return_counts=True)
        n = n * (u.astype(int).sum(1) < 200)
        _out[id] = u[n.argmax()]
    return _out[id]


def snap_palette(a, pal):
    m = a[..., 3] > 0
    v = a[m][:, :3].astype(int)
    u, inv = np.unique(v, axis=0, return_inverse=True)
    w = np.array([2, 4, 3])
    best = np.stack([pal[(((pal - c) ** 2) * w).sum(1).argmin()] for c in u]) if len(u) else u
    a[m, :3] = best[inv.ravel()]
    return a


def components(m):
    lab = np.zeros(m.shape, int)
    n = 0
    sizes = [0]
    for y, x in zip(*np.nonzero(m)):
        if lab[y, x]:
            continue
        n += 1
        st = [(y, x)]
        lab[y, x] = n
        c = 0
        while st:
            j, i = st.pop()
            c += 1
            for dj in (-1, 0, 1):
                for di in (-1, 0, 1):
                    q, r = j + dj, i + di
                    if 0 <= q < m.shape[0] and 0 <= r < m.shape[1] and m[q, r] and not lab[q, r]:
                        lab[q, r] = n
                        st.append((q, r))
        sizes.append(c)
    return lab, np.array(sizes)


def prune(a, rounds=6):
    """Erase loose outline threads: dark pixels that touch no colour and hang by at most two neighbours."""
    for _ in range(rounds):
        solid = a[..., 3] > 0
        dark = solid & (a[..., :3].astype(int).sum(2) < 200)
        p = np.pad(solid, 1).astype(int)
        around = sum(np.roll(p, (y, x), (0, 1)) for y in (-1, 0, 1) for x in (-1, 0, 1))[1:-1, 1:-1] - 1
        loose = dark & ~near(solid & ~dark) & (around <= 2)
        if not loose.any():
            return
        a[loose] = 0


def assemble(id, layers, ground=None, cap=None, dx=0, dy=0, keep_small=False):
    out = np.zeros((H + 2 * M, W + 2 * M, 4), np.uint8)
    for a in layers:
        m = a[..., 3] > 0
        out[m] = a[m]
    solid = out[..., 3] > 0
    pal = palette(id)
    dark = outline(id)
    raw = (out[..., 3] == 254) & near(~solid)
    out[raw, :3] = dark
    out[solid, 3] = 255
    out = snap_palette(out, pal)
    prune(out)
    if not keep_small:
        solid = out[..., 3] > 0
        lab, sz = components(solid)
        out[(sz[lab] < 60) & solid] = 0
    ys, xs = np.nonzero(out[..., 3])
    if ground is not None:
        dy = ground - (ys.max() - M)
    if cap is not None:
        dy = min(0, cap - (ys.max() - M))
    x0, y0 = M - dx, M - dy
    c = out[y0 : y0 + H, x0 : x0 + W].copy()
    lost = (out[..., 3] > 0).sum() - (c[..., 3] > 0).sum()
    return c, lost


def low(a):
    return np.nonzero(a[..., 3].any(1))[0].max() - M

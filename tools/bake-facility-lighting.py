"""Relight the approved, baked Parcel Prime and BinLink sprites without changing their geometry.

Run from a game checkout with Python, NumPy, Pillow, Node, and the source git history.
--source-dir may point to an unpacked copy of the pinned original artwork.
"""
import argparse
import io
import json
from pathlib import Path
import subprocess

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
ORIGINAL_REVISION = "ef7d28795b1f044784cf27cdef8f42206d2fbe74"
MATERIALS = json.loads(subprocess.check_output(
    ["node", "-p", "JSON.stringify(require('./road-art.js').materials)"], cwd=ROOT, text=True))
NIGHT = np.array([22, 32, 74])


def rgb(value):
    return np.frombuffer(bytes.fromhex(value.lstrip("#")), dtype=np.uint8)


def original(path, source):
    data = ((source / path).read_bytes() if source else
            subprocess.check_output(["git", "show", f"{ORIGINAL_REVISION}:{path}"], cwd=ROOT))
    with Image.open(io.BytesIO(data)) as image:
        return np.array(image.convert("RGBA"))


def colour_mask(frame, *values):
    result = np.zeros(frame.shape[:2], dtype=bool)
    for value in values:
        result |= np.all(frame[:, :, :3] == rgb(value), axis=2)
    return result & (frame[:, :, 3] > 0)


def slab_layer(frame, mask, x, y):
    col, row = np.floor(x / 4), np.floor(y / 4)
    frame[mask, :3] = rgb(MATERIALS["concrete"])
    frame[mask & ((col + 3 * row) % 5 == 0), :3] = rgb(MATERIALS["slab"])
    joint = (x - col * 4 < .4) | (y - row * 4 < .4)
    frame[mask & joint, :3] = rgb(MATERIALS["joint"])


def inverse_turn(x, y, turn):
    for _ in range(turn):
        x, y = y, -x
    return x, y


def unproject_parcel(shape, turn):
    # The production orthographic generator crops (42, 40) from its 1120×660 canvas.
    py, px = np.indices(shape)
    a, b = (px + 42.5 - 560) / 2.5, (py + 40.5 - 350) / 1.25
    x, y = inverse_turn((a + b) / 2, (b - a) / 2, turn)
    return x + 104, y + 96


def parcel_concrete(frame, turn, depth):
    x, y = unproject_parcel(frame.shape[:2], turn)
    # Only ground-coloured pixels beneath the existing depth mask participate.
    # These are the authored lot edge, service pad, access path and dock apron.
    flat = ~np.any(depth[:, :, :2], axis=2)
    concrete = colour_mask(frame, "a9b4ac", "c6c2b4", "a0a6a1", "bec0b5",
                           "c5c4b7", "a5aaa2", "929a94", "939f9c")
    # The two-unit vertical side of the perimeter slab is shaded independently.
    for colour in ("a9b4ac", "c6c2b4"):
        for shade in (.68, .76, .89, .82):
            previous = bytes((rgb(colour) * shade).astype(np.uint8)).hex()
            edge = colour_mask(frame, previous) & flat
            frame[edge, :3] = np.round(rgb(MATERIALS["kerb"]) * shade).astype(np.uint8)
    slab_layer(frame, concrete & flat, x, y)
    frame[colour_mask(frame, "434d55") & flat, :3] = rgb(MATERIALS["asphalt"])
    frame[colour_mask(frame, "96988e") & flat, :3] = rgb(MATERIALS["kerb"])


def shelter_concrete(frame, turn):
    h, w = frame.shape[:2]
    # Native artwork is nearest-neighbour enlarged in 4×4 blocks. Sample each
    # block once so pavement joints stay on the same pixel grid as the bench.
    py, px = np.indices((h, w)) // 4 * 4 + 2
    a, b = (px - w / 2) * 32 / w, (py - (h - w / 2)) * 64 / w
    x, y = inverse_turn((a + b) / 2 - 8, (b - a) / 2 - 8, turn)
    concrete = colour_mask(frame, "c8c9b9", "cbc7bd", "c3bfb5")
    slab_layer(frame, concrete, x + 8, y + 8)
    frame[colour_mask(frame, "aaa79f"), :3] = rgb(MATERIALS["kerb"])


def parcel_lights(day, night, turn):
    # Real glazed panes were shaded and recoloured by the original night bake.
    # Painted carton logos, lettering and bay numbers used a full-bright paint
    # pass there. They now take ambient light the same as the cladding.
    passive = np.floor(day[:, :, :3] * [.45, .53, .65])
    changed = np.max(np.abs(night[:, :, :3] - passive), axis=2) > 3
    glass = colour_mask(day, *[bytes((rgb(c) * scale).astype(np.uint8)).hex()
                              for c in ("a1c4c5", "c0d6ce", "bdd0c8", "abc9c4")
                              for scale in (1, .68, .76, .89, .82)])
    # Project the actual small fixture boxes from Parcel Prime's source model.
    boxes = [(x - 2,y,9.8,.9,1,.45) for x,y in [(-87,33),(34,70),(86,-30),(36,83)]]
    boxes.extend((x + 2,-7.65,12.05,3.8,.4,.45) for x in (-80,-51,-22))
    boxes.extend((x,2.1,10.2,.65,.35,1.1) for x in (18.7,26.7))
    boxes.append((72.5,77.9,4.7,.9,.5,.85))
    lights = np.zeros_like(changed)
    for x,y,z,w,d,h in boxes:
        corners = []
        for u in (x,x+w):
            for v in (y,y+d):
                a,b = inverse_turn(u,v,(4-turn)%4)
                for top in (z,z+h):
                    corners.append((560+2.5*(a-b)-42,350+1.25*(a+b)-2.5*top-40))
        lo = np.floor(np.min(corners,axis=0)).astype(int)
        hi = np.ceil(np.max(corners,axis=0)).astype(int)
        lights[max(0,lo[1]):hi[1]+1,max(0,lo[0]):hi[0]+1] = True
    return changed & (glass | lights) & (day[:, :, 3] > 0)


def bake(pair, turn, source, check_only=False):
    files = [Path("model-viewer") / (pair+f"-{turn}-{n}.webp") for n in (0,1)]
    original_day, original_night = [original(f,source) for f in files]
    day = original_day.copy()
    if pair.endswith("busShelter"):
        shelter_concrete(day, turn)
        old_passive = np.floor((original_day[:, :, :3].astype(int)+NIGHT)/2+.5)
        lit = (np.max(np.abs(original_night[:, :, :3]-old_passive),axis=2)>3) & (day[:, :, 3]>0)
    else:
        depth = original(Path(f"model-viewer/facilities/parcel-depth-{turn}.png"),source)
        parcel_concrete(day, turn, depth)
        lit = parcel_lights(original_day, original_night, turn)
    if not np.array_equal(day[:, :, 3],original_night[:, :, 3]):
        raise ValueError("Day and night silhouettes do not match.")
    ambient = np.floor((day[:, :, :3].astype(int) + NIGHT)/2 + .5)
    night = day.copy()
    night[:, :, :3] = ambient.astype(np.uint8)
    night[lit, :3] = np.floor(ambient[lit]+.72*(original_night[lit,:3]-ambient[lit])+.5).astype(np.uint8)
    night[night[:, :, 3]==0] = 0
    opaque = day[:, :, 3] > 0
    if not 0 < lit.sum() < opaque.sum() * .01 or np.any(lit & ~opaque):
        raise ValueError(f"{pair} rotation {turn} has an invalid fixture mask.")
    for material in ("concrete", "slab", "joint"):
        pavement = colour_mask(day, MATERIALS[material])
        if not pavement.any() or np.any(lit & pavement):
            raise ValueError(f"{pair} rotation {turn} has missing or emissive {material}.")
    for path, pixels in zip(files,(day,night)):
        if check_only:
            with Image.open(ROOT/path) as result:
                if not np.array_equal(pixels, np.asarray(result.convert("RGBA"))):
                    raise ValueError(f"{path} differs from the shared game materials and lighting.")
        else:
            Image.fromarray(pixels).save(ROOT/path, lossless=True, method=6, exact=True)
    return int(lit.sum()), int(np.any(day != original_day, axis=2).sum())


if __name__ == "__main__":
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--source-dir',type=Path)
    parser.add_argument('--check',action='store_true',help="compare all checked-in RGBA frames to the bake")
    args=parser.parse_args()
    for group in ["facilities/parcel","sprites/warehouse","sprites/busShelter"]:
        stats=[bake(group,t,args.source_dir,args.check) for t in range(4)]
        print(group, "emissive pixels and changed ground pixels by rotation:", stats)

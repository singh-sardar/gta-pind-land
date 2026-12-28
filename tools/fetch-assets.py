"""Scarica gli asset CC0 di Poly Haven in public/ (salta quelli già presenti)."""
import json, subprocess, os
from concurrent.futures import ThreadPoolExecutor
os.chdir(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
TEX = "brown_mud_dry dry_mud_field_001 farm_soil brown_mud_02 grass_path_2 sparse_grass leafy_grass red_brick_03 brick_wall_09 worn_brick_floor plastered_wall_04 painted_plaster_wall worn_plaster_wall clay_plaster concrete_wall_007 corrugated_iron_02 bark_brown_02 bark_willow eucalyptus_bark cotton_jersey road_damaged_clean raked_dirt rough_plaster_brick_02".split()
MOD = "grass_medium_01 grass_bermuda_01 shrub_01 weed_plant_02 dandelion_01 wooden_bucket_01 metal_jug brass_pot_01 street_rat".split()
HDR = "kloofendal_48d_partly_cloudy_puresky kloppenheim_06_puresky citrus_orchard_road_puresky".split()
curl = lambda *a: subprocess.check_output(["curl", "-sfL", "--retry", "3", "-A", "asset-client/1.0", *a])
files = lambda i: json.loads(curl("https://api.polyhaven.com/files/" + i))
def jobs(kind, i):
    f = files(i)
    if kind == "t": return [(f[k]["2k"]["jpg"]["url"], f"public/textures/{i}/{n}.jpg") for k, n in (("Diffuse", "diff"), ("nor_gl", "nor"), ("arm", "arm"))]
    if kind == "h": return [(f["hdri"]["2k"]["hdr"]["url"], f"public/hdri/{i}.hdr")]
    g = f["gltf"]["1k"]["gltf"]
    return [(g["url"], f"public/models/{i}/{i}.gltf")] + [(v["url"], f"public/models/{i}/{k}") for k, v in g["include"].items()]
def get(j):
    url, dst = j
    if os.path.exists(dst): return
    assert ".." not in dst
    os.makedirs(os.path.dirname(dst), exist_ok=True)
    curl("-o", dst + ".part", url); os.rename(dst + ".part", dst)
with ThreadPoolExecutor(12) as ex:
    all_ = [j for js in ex.map(lambda a: jobs(*a), [("t", x) for x in TEX] + [("m", x) for x in MOD] + [("h", x) for x in HDR]) for j in js]
    list(ex.map(get, all_))
print("ok", len(all_), "file")

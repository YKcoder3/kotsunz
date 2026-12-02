# 作者の2つのZIPから150枚を取りこむ：python3 -I tools/import_chars_v2.py data/kotsunz_character_battle_master_v2.json assets/characters（ZIPは /mnt/user-data/uploads/ にある前提）
import zipfile, unicodedata, os, json, io, sys
from PIL import Image
J = json.load(open(sys.argv[1]))
OUT = sys.argv[2]
N = lambda s: unicodedata.normalize("NFC", s)
members = {(N(m["sourceZip"]), N(m["sourceMemberNFC"])): m for m in J["assetImport"]["members"]}
names = {c["id"]: c["name"] for c in J["characters"]}
found = {}
for z in ["コツンズ新キャラ生徒.zip", "コツンズキャラ新キャラ先生専門家校長.zip"]:
    zf = zipfile.ZipFile("/mnt/user-data/uploads/" + z)
    for i in zf.infolist():
        name = i.filename
        if not (i.flag_bits & 0x800):
            try: name = name.encode("cp437").decode("utf-8")
            except Exception: pass
        name = unicodedata.normalize("NFC", name)
        base = os.path.basename(name)
        if "__MACOSX" in name or base.startswith(".") or not base.lower().endswith(".png"): continue
        m = members.get((z, name))
        if not m: print("UNMAPPED", z, name); continue
        cid, st = m["characterId"], m["stage"]
        # 名前とS番号でも確かめる（番号だけで照合しない）
        nm = unicodedata.normalize("NFC", names[cid]).replace(" ", "")
        bb = base.replace(" ", "").replace("　", "")
        assert nm in bb and st in bb, (name, cid, st)
        im = Image.open(io.BytesIO(zf.read(i)))
        assert im.size == (m["width"], m["height"]) and im.mode == m["mode"], (name, im.size, im.mode)
        key = (cid, st); assert key not in found, key; found[key] = name
        d = os.path.join(OUT, cid); os.makedirs(d, exist_ok=True)
        for suf, mx in (("", 512), ("-s", 176)):
            r = min(1, mx / max(im.size)); sz = (max(1, round(im.size[0] * r)), max(1, round(im.size[1] * r)))
            im.resize(sz, Image.LANCZOS).save(os.path.join(d, st + suf + ".webp"), "WEBP", quality=84 if suf == "" else 80, method=6)
print("imported", len(found))
assert len(found) == 150
for c in J["characters"]:
    for s in ("S1", "S2", "S3"): assert (c["id"], s) in found, (c["id"], s)
print("nazeru:", found[("011_nazeru","S2")], found[("011_nazeru","S3")])

# data/kotsunz_character_battle_master_v2.json（ユーザー提供の正式マスター）から、アプリが読む2つのファイルを作る
#   data/kz-characters-v2.js … キャラ50系列・能力12種（画像の対応表と口癖はふくめない）
#   data/kz-gacha-rates.js   … 排出率と値段（初回だけ作る。そのあとはこのファイルを直接直して調整する）
import json, sys, os
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
J = json.load(open(os.path.join(ROOT, "data/kotsunz_character_battle_master_v2.json"), encoding="utf-8"))
chars = []
for c in J["characters"]:
    chars.append({k: c[k] for k in ("number", "id", "name", "rarity", "role", "subject", "subjectMeaning", "personality", "abilityId")})
master = {"schemaVersion": J["schemaVersion"], "masterVersion": 2,
          "rarities": [{k: r[k] for k in ("id", "label", "role", "characterCount")} for r in J["rarities"]],
          "characters": chars, "abilities": J["abilities"]}
g = J["collectionRules"]["gacha"]
rates = {"version": 1, "rarityWeights": g["rarityWeights"], "weightTotal": g["drawWeightTotal"],
         "singleCost": g["singleCostCoins"], "tenCost": g["tenCostCoins"], "tenCount": g["tenDrawCount"],
         "awakening": J["collectionRules"]["awakening"]["costs"], "initialStones": J["collectionRules"]["awakening"]["initialStones"],
         "targetSelectMs": int(J["battleRules"]["targetSelectionMaxWaitSeconds"] * 1000)}
assert sum(rates["rarityWeights"].values()) == rates["weightTotal"] == 10000
head = "// 自動生成（tools/gen_chars_v2.py）。直すときは data/kotsunz_character_battle_master_v2.json を直して作りなおす\n"
open(os.path.join(ROOT, "data/kz-characters-v2.js"), "w", encoding="utf-8").write(head + "window.KZ_CHAR_MASTER = " + json.dumps(master, ensure_ascii=False, separators=(",", ":")) + ";\n")
RP = os.path.join(ROOT, "data/kz-gacha-rates.js")
if not os.path.exists(RP): open(RP, "w", encoding="utf-8").write(
    "// ガチャとコツンのキャラ抽選の設定（ここだけ直せば排出率・値段を調整できる）。自動生成：tools/gen_chars_v2.py\n"
    "// rarityWeights は合計 weightTotal（10000）。まずレア度をこの重みで決め、同じレア度の中は均等に1系列を選ぶ\n"
    "window.KZ_GACHA_RATES = " + json.dumps(rates, ensure_ascii=False, indent=1) + ";\n")
print(len(chars), "chars", len(master["abilities"]), "abilities")

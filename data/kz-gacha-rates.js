// ガチャとコツンのキャラ抽選の設定（ここだけ直せば排出率・値段を調整できる）。自動生成：tools/gen_chars_v2.py
// awakening は被りで覚醒する数、awakeningStones は覚醒石で覚醒する数。initialStones は最初に持っている覚醒石
// rarityWeights は合計 weightTotal（10000）。まずレア度をこの重みで決め、同じレア度の中は均等に1系列を選ぶ
window.KZ_GACHA_RATES = {
 "version": 1,
 "rarityWeights": {
  "NORMAL": 9200,
  "RARE": 700,
  "SUPER_RARE": 90,
  "LEGEND": 10
 },
 "weightTotal": 10000,
 "singleCost": 100,
 "tenCost": 1000,
 "tenCount": 10,
 "awakening": {
  "S1_to_S2": 2,
  "S2_to_S3": 5
 },
 "awakeningStones": {
  "S1_to_S2": 5,
  "S2_to_S3": 10
 },
 "initialStones": 10,
 "targetSelectMs": 3000
};

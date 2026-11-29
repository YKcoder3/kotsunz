# レトロ表示（おためし）

- `?theme=retro` をURLにつけるとレトロ表示になり、そのスマホに覚えておく
- `?theme=classic` で元の表示にもどる
- つけない人は今までどおりの表示（初期設定は変えていない）

## 中身

- `styles/retro.css` は `src-main/retro/base.css` と `icons.py` から作る（build_retro.py）
- 夜空の星、クリーム色の紙ウィンドウ、ドットのふち、RPG風のコマンド窓（必殺技）
- 参考画像に似すぎないよう、木のわく・村の背景・リボンかざりは使っていない

## 素材の出典と利用条件

| 素材 | 出典 | 利用条件 |
|---|---|---|
| DotGothic16 フォント（`assets/fonts/dotgothic16/`） | Fontworks Inc.（Google Fonts で配布） | SIL Open Font License 1.1（同じフォルダの LICENSE.txt） |
| ドットのアイコン12種（CSS内のSVG） | このリポジトリで手作り（12x12のドット地図から生成） | 自作 |
| `assets/ui/logo_pixel.png` | DotGothic16 の文字をもとに自作（ふち・影・色つけ） | 自作。フォントはOFL 1.1 |
| 星の背景 | CSS内のSVGで自作 | 自作 |

キャラクターの絵は今までのものをそのまま使っている（ドット化はしていない）。

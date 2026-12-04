# vendor/ に置いている部品

外の配信元（unpkg・jsDelivr）が止まったり遅かったりしても部屋に入れるように、同じものをこのサイトに置いています。中身は npm で配られているものをそのまま（変更なし）。

| ファイル | 元 | バージョン | 利用条件 | sha256 |
|---|---|---|---|---|
| `mqtt-5.16.1.min.js` | MQTT.js（npm `mqtt` の `dist/mqtt.min.js`） https://github.com/mqttjs/MQTT.js | 5.16.1 | MIT License（Copyright (c) 2015-2016 MQTT.js contributors。全文は `mqtt-LICENSE.md`） | 75873d04a6400bbbac093b3602caf06f44ed92ee032925e1f4f21c03eba05a4e |
| `qrcode-generator-1.4.4.js` | QR Code Generator for JavaScript（npm `qrcode-generator` の `qrcode.js`） https://github.com/kazuhikoarase/qrcode-generator | 1.4.4 | MIT License（Copyright (c) 2009 Kazuhiko Arase。ファイルの先頭に記載） | 18ae399f81182bc9de916e9c77b195df20cc58d6f2d55a62b085a299f1bf1780 |

更新するときは `npm pack mqtt@<版>` などで取り出し、ファイル名の版と index.html の読みこみ、この表をそろえる。

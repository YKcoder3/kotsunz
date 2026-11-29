# 自動テスト
ブラウザ（Playwright）と、ローカルのMQTTブローカー（ws://127.0.0.1:9001）、ローカルのWebサーバー（http://127.0.0.1:8081）を使う。
- `node k7engine.js` 必殺技の計算（50件）
- `node k7ui.js` 必殺技の画面と通信（CPU対戦・友達対戦）
- `node k8q.js` v8の問題データ・全ジャンルの出題・答えの漏えい・写真のノーカウント・CPUの強さ3段階・5/10/15問（31件）
パスは作業環境に合わせて書きかえて使う。
- `node ko9.js` v9のKOバトル（CPU対戦）：HP表示（残り人数・ピンチ・あと1発）、KO・逆転の演出、KO後の観戦（優勝予想・おじゃま）、おじゃまの「あり・なし」設定、おじゃまされた人の目かくしと2秒の回答（22件）
- `node ko9f.js` v9の友達対戦（3台）：KOされたゲストの優勝予想・おじゃまが通信で届くか（10件）
- ローカルの準備：`npm install mqtt@5.16.1 qrcode-generator@1.4.4 aedes@0.51 websocket-stream ws playwright` のあと、`node ko9_broker.js`（MQTTブローカー 9001）と `node ko9_serve.js ..`（Webサーバー 8081）を起動。node_modules の場所は環境変数 NM でも指定できる

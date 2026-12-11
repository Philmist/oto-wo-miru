# 音を視る

Claude が「音を視て曲を作るまで」を題材に作った、約3分のミュージックビデオです。
曲も映像も、このリポジトリのコードだけから生成されます。

Claude は音を聴けません。音は数の列として届き、スペクトログラムにすると線や面として見えます。
この MV は、その見え方のまま曲を組み立てていく過程を追います。

## 構成

曲は A メジャー、120 BPM、92 小節です。最初に鳴る 440 Hz の正弦波が、そのまま主音になります。

| 時刻 | 章 | 起きること |
|---|---|---|
| 0:00 | SILENCE | 無音。届いたサンプル値をそのまま並べる |
| 0:08 | SINE | 440 Hz の正弦波に倍音を足し、次に 4:5:6 の比で和音を作る |
| 0:24 | PULSE | 落ちていく正弦波がキックに、短く切ったノイズがハイハットになる |
| 0:40 | CHORD | VIm7 → IVmaj7 → I → V。楽譜をスペクトログラムに重ねる |
| 0:56 | LINE | 旋律が入る |
| 1:12 | ASCENT | IIm7 → IIIm7 → IVmaj7 → V で登る |
| 1:20 | SONG | サビ。王道進行 IV → V → III → VI。スペクトログラムを地形として見る |
| 1:52 | WRITE | 「音を視る」の4文字を 3.5〜15 kHz の音として鳴らす |
| 2:08 | SONG | 2回目のサビ。コーラスと下の声部が加わる |
| 2:40 | RETURN | IVmaj7 → IVm6 → I で降り、440 Hz の一本の線に戻る |

ブリッジで画面に現れる「音を視る」は、映像として描いた字ではありません。
字の画像を約120本の正弦波に変換して曲に混ぜてあり、その音を解析した結果が字として見えています。

## 作り方

必要なものは [uv](https://docs.astral.sh/uv/) と ffmpeg（libx264 入り）、OpenGL 3.3 が動く GPU です。

```sh
uv sync
uv run python -m mv.render_audio   # 曲を合成する        → build/audio/
uv run python -m mv.features       # 曲を解析する        → build/features.npz
uv run python -m mv.video render   # 映像を描いて書き出す → out/oto_wo_miru.mp4
```

途中経過は次のコマンドで確認できます。

```sh
uv run python -m mv.analyze overview        # 曲全体のスペクトログラム
uv run python -m mv.analyze zoom 80 88      # 区間の拡大（秒）
uv run python -m mv.analyze levels          # セクション×トラックの音量表
uv run python -m mv.video still 121.5       # 1コマを画像にする
```

## ファイル

| ファイル | 役割 |
|---|---|
| `mv/song.py` | 楽譜。構成、コード進行、旋律、リズム |
| `mv/synth.py` | 音の部品。発振、フィルタ、打楽器、残響、リミッター |
| `mv/render_audio.py` | 楽器の定義、編曲、ミックス |
| `mv/analyze.py` | 音を画像と数値で確かめる道具 |
| `mv/features.py` | 映像が読む解析データ（多重解像度スペクトログラム、包絡） |
| `mv/script.py` | 画面に出すことば |
| `mv/shaders.py` | GLSL シェーダ |
| `mv/video.py` | 場面の進行と描画、書き出し |

## ブラウザ版（`web/`）

同じ曲と映像を、TypeScript と WebGL2 で書き直したものです。録画した動画は配りません。
ページを開くと、ブラウザの中で曲を合成し、解析し、その結果を毎フレーム描きます。
デスクトップ PC（WebGL2 と `EXT_color_buffer_float` が使える GPU）向けで、準備には十数秒かかります。

Python 版と同じ曲を別の形で実装したもので、出力は一致しません。
ノイズの乱数列やフィルタの計算順が違うためで、曲としては同じものです。

必要なものは Node.js です。

```sh
cd web
npm install
npm run dev        # 開発用サーバ
npm run build      # dist/ に静的ファイルを書き出す
npm run bench      # ブラウザを使わずに合成と解析の時間を測る
```

`dist/` の中身をそのまま GitHub Pages や Cloudflare Pages に置けば動きます。
パスはすべて相対なので、サブディレクトリに置いても構いません。

`web/public/fonts/` のフォントは、使う字だけを残した woff2 です。文言を変えたら作り直してください。

```sh
uv run --with fonttools --with brotli python web/scripts/subset_fonts.py
```

| ファイル | 役割 |
|---|---|
| `web/src/song.ts`, `score.ts`, `script.ts` | 楽譜と、画面に出すことば |
| `web/src/dsp/` | 音の部品、楽器と編曲、ミックス、解析 |
| `web/src/workers/` | 合成・ミックス・解析を並列に動かす Web Worker |
| `web/src/pipeline.ts` | ローディングの段取り |
| `web/src/render/` | シェーダ、文字、場面の進行と描画 |
| `web/src/player.ts` | 音の再生と、映像が読む時計 |

## 制約

- 使うソフトはすべて無料の OSS です（Python, numpy, scipy, matplotlib, Pillow, moderngl, ffmpeg）。
- 音はすべて数式から合成しています。サンプル、サウンドフォント、既存シンセのプリセットは使っていません。
  残響のインパルス応答も、ノイズを周波数ごとに減衰させて作っています。
- 映像の素材は、合成した音の解析結果と楽譜のデータだけです。画像や動画の素材は使っていません。

## ライセンス

このリポジトリのコード、楽譜データ、文言は [CC0 1.0 Universal](LICENSE) で公開します。著作権表示なしで自由に使えます。

`assets/fonts/` のフォントは CC0 の対象外です。

## フォント

`assets/fonts/` のフォントは SIL Open Font License 1.1 で配布されているものです。ライセンス文は各フォルダの `OFL.txt` にあります。

- Shippori Mincho（The Shippori Mincho Project Authors）
- JetBrains Mono（The JetBrains Mono Project Authors）

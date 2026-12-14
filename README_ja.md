# Audio Score — オーディオから楽譜へ

オーディオファイル（音楽・演奏録音など）から ML ベースのピッチ検出で五線譜を作成し、再生まで行える [kiokuflow](https://github.com/takeshy/kiokuflow) / `kiokuflow-desktop` 共通プラグインです。MIDI の読み込みや MIDI・テキスト・PDF への書き出しにも対応しています。

[English](README.md)

> Obsidian 版は専用リポジトリ [obsidian-audio-score](https://github.com/takeshy/obsidian-audio-score) で配布・開発しています。

![Morning.mid の大譜表とコード名、再生中の第2小節](docs/images/score-ja.png)

## 主な機能

- **2 種類のピッチ検出モデル：** 汎用ポリフォニック検出の **Basic Pitch**（Spotify / TensorFlow.js）と、ピアノ録音向けの **Piano Transcription**（ByteDance CRNN / ONNX Runtime Web WASM・並列ワーカー推論対応）。
- **音源分離：** **Demucs WASM**（`htdemucs_6s`）で楽曲をピアノ・ボーカル・ベース・ドラム・ギター・その他に分離し、特定パートの採譜や WAV ダウンロードができます。
- **自動音楽解析と五線譜表示：** BPM・調号（Krumhansl-Schmuckler）・音部記号・拍子量子化を自動で処理し、大譜表・コード名・簡略譜・拡大縮小・再生追従付きで描画します。
- **ピアノ音源での再生：** **再生** または小節クリックでグランドピアノ音源（強弱・自然な余韻付き）を再生し、再生中の小節をハイライトします。
- **MIDI 読み込みと各種書き出し：** Drive・ファイル選択・ドラッグ＆ドロップから `.mid` / `.midi` を読み込み可能。`.audioscore`、MIDI（Drive / ワークスペース保存またはダウンロード）、PDF、テキスト、ステム WAV の書き出しに対応しています。
- **コード分析：** 同時に鳴る音から三和音・七の和音をオフラインで判定（保存済みラベル優先）。オプションでホスト AI による **AI コード分析** も利用できます（既定オフ）。
- **多言語 UI：** 日本語・英語対応。

## インストール

1. `kiokuflow` の **Settings → Plugins**、または `kiokuflow-desktop` 0.8.1 以降の **Plugin manager** を開きます。
2. `takeshy/hub-audio-score` を入力します。
3. **Install** をクリックします。

> 両ホストは同じ GitHub Release を使用します。`kiokuflow` は `main.js` を読み込み、`kiokuflow-desktop` は `patches/kiokuflow-desktop.patch` を適用して現在のワークスペース内のファイルを読み書きします（`manifest.json` では `kiokuflow-desktop` と旧ホスト ID `gemihub-desktop` の両方に同じパッチを指定しています）。手動でのローカル配置は末尾の [開発](#開発) を参照してください。

## 使い方

### 1. オーディオまたは MIDI を開く

**プラグイン → Audio Score** を開きます。右サイドバーの **オーディオファイルを読み込む** を押すか、Drive から選ぶか、点線の枠にオーディオファイルや MIDI をドロップします。

![オーディオファイルの読み込みボタンとドロップ領域](docs/images/before_open-ja.png)

Drive のオーディオファイルを選ぶと、右サイドバーに BPM 指定・音源分離・採譜の調整・解析モデルの操作パネルが表示されます。

![Morning.wav の BPM 指定、音源分離、採譜の調整と解析モデル](docs/images/after_open-ja.png)

ファイルを開くと、中央のプレイヤーで元の録音を聴きながら右サイドバーで解析を操作できます。

![KiokuFlow のオーディオプレイヤーと右サイドバーの解析パネル](docs/images/opened-ja.png)

### 2. 音源分離（任意）と採譜

- **特定の楽器だけ採譜する：** **音源分離**（Demucs）を実行します。分離後に **Piano** を選ぶと解析モデルが自動で **Piano Transcription** に切り替わります。各パートは WAV でダウンロードできます。

![分離後に Piano を選択し、解析モデルが Piano Transcription に切り替わった状態](docs/images/separated-ja.png)

- **採譜を実行する：** 解析モデルを選び（下図では原曲を **Basic Pitch** で解析）、**解析** を押します。**中止** で解析や音源分離を止められます（対象ファイルを切り替えても中止されます）。

![Basic Pitch のピッチ検出の進捗と中止ボタン](docs/images/analyzing-ja.png)

### 3. 再生・表示・書き出し

音符を検出すると新しい `.audioscore` ファイルが自動保存されます（同名ファイルがある場合は連番が付きます）。保存したファイルを開くとメインビューに楽譜が表示されます（メインビューが開けない場合はサイドバーに表示されます）。

![Morning.wav から採譜した楽譜を開き、再生中の小節を表示](docs/images/analyzed-ja.png)

#### 再生と楽譜の読み方

- **再生：** **再生** で先頭から、五線譜の小節をクリックするとその位置から再生します。再生中の小節には色が付きます。
- **楽譜レイアウト：** 低音から高音にまたがる曲は中央のド（C4）を境に大譜表で表示します。音符の多い小節は幅が自動で広がり、五線の上に小節番号とコード名が表示されます。
- **拡大縮小と追従：** **− / ＋** で倍率を変え、倍率を押すと 100% に戻ります。**追従** をオフにすると再生しながら別の小節を先読みできます。
- **簡略譜（既定オン）：** 同じ五線で次の音が始まると前の音の余韻を短く表記し、タイを減らします。元の音価やタイを確認したい場合はオフにしてください。画面表示と PDF にのみ反映され、再生・保存済みの楽譜・MIDI 出力は変わりません。
- **AI コード分析（既定オフ）：** Audio Score の設定で有効にすると、解析後に楽譜テキストのみ（オーディオ自体は送信しません）をホストの AI モデルに送信します。モデルによっては料金が発生します。Desktop ではホストの **Use AI features** も有効な場合に限り送信します。

#### MIDI・PDF・テキストの書き出しと MuseScore Studio 連携

**PDF** や **テキスト** に書き出せるほか、**MIDI** から Drive（Desktop では現在のワークスペース）への新規保存またはダウンロードを選べます。

- 読み込んだ MIDI はテンポ・拍子変更や小節をまたぐタイを楽譜表示に反映し、書き出し時はファイル名に `_copy` を付けて元の音色・コントローラー情報・トラック構成をそのまま保持します（Audio Score 内での再生にはピアノ音源を使用します）。

![MIDI の保存先を「Drive に保存」と「ダウンロード」から選択](docs/images/midi-ja.png)

書き出した MIDI を [MuseScore Studio](https://musescore.org/) で開くと、美しく整形された楽譜と高品質なピアノ音色で再生できます。Audio Score は MuseScore Studio と組み合わせて使うことを想定しています。

![MuseScore Studio で別の MIDI ファイルを開いた例](docs/images/muse_score_studio.png)

### 4. 音源分離と採譜の調整

- **残す音源（音源分離）：** 全 6 パートまたは 1 パートを選べます。1 パートだけ残すと分離結果のメモリと一時保存容量を節約できます（Demucs 内部ではどちらの場合も 6 パートを計算します）。**分離後に続けて解析** をオンにすると選んだパート（全 6 パートの場合はピアノ）を自動採譜します。**原曲** に切り替えれば元の録音を再び試聴・解析できます。
- **採譜の調整：** 調・拍子・音域・最小音符長・最小振幅・発音位置（**演奏どおり** / 16 分音符 / 32 分音符［初期値］）を変更できます。同じ音源を開いている間は、これらの設定や BPM を変えて **解析** を押しても検出済みの音符を再利用します。モデルや検出感度を変えた場合のみ再検出します（Basic Pitch と Piano Transcription の感度は別々に保存されます）。
- **Piano Transcription：** サステインペダルの検出結果と各音の響きから音の長さを推定し、同じ鍵盤を弾き直すと新しい音符として区切ります。保存済みの楽譜に反映するには、元の録音を再度解析してください。
- **テンポ追従：** 初期設定では曲全体で一定です。自動 BPM のときに **テンポ変化を追う** をオンにすると小節単位でテンポを推定し、楽譜と MIDI に保存します。BPM を指定するとそのテンポで固定されます。

## 設定

| 設定 | デフォルト | 説明 |
| --- | --- | --- |
| 解析モデル | Basic Pitch | **Basic Pitch**（汎用）または **Piano Transcription**（ピアノ専用） |
| Onset Threshold | `0.5` | 音の立ち上がり検出感度（Basic Pitch のみ、`0`–`1`） |
| Frame Threshold | `0.3` | 音の存在判定感度（Basic Pitch のみ、`0`–`1`） |
| ピアノ専用のオンセット・フレーム閾値 | `0.3` / `0.1` | Piano Transcription の発音と持続の検出感度 |
| 最小ノート長 | `0.03秒` | これより短い音符を除外 |
| 1 小節の拍数 | `4` | 拍子記号の分子 |
| 拍の単位 | `4` | 拍子記号の分母 |
| BPM 指定 | `0` | `4`〜`300` BPM（`0` = 自動検出） |
| 音域 | 全て | 全て / 低音カット（C3+）/ メロディのみ（C4–C7） |
| 最小振幅 | `0` | 振幅しきい値（`0` = 無効） |
| 残す音源 | 全 6 パート | 全パートまたは 1 パート |
| AI コード分析 | オフ | 楽譜テキストをホストの AI モデルに送信 |

## 外部アセットとキャッシュ

オーディオや楽譜は端末内で処理します（AI コード分析を有効にした場合のみ楽譜テキストをホスト AI へ送信します）。外部アセットは初回利用時にダウンロードし、端末の IndexedDB にキャッシュします。

| アセット | 目安サイズ | 取得元 | 備考 |
| --- | --- | --- | --- |
| Salamander Grand Piano 音源 | 約 2 MB | `tonejs.github.io`（KiokuFlow アセット API 経由） | 初回再生時に取得し、以降は別の曲もオフラインで再利用。取得不可時は合成音で再生。楽譜や録音を外部送信しません。 |
| Basic Pitch モデル & TensorFlow.js | 約 10 MB | 公開 CDN | 汎用ピッチ検出用。 |
| `demucs_onnx_simd.wasm` | 約 5 MB | Google Cloud Storage | Demucs WASM バイナリ（ORT minimal, SIMD）。 |
| `htdemucs_6s.ort.gz` | 約 63 MB | Google Cloud Storage | Demucs モデル重み（gzip ORT FlatBuffer）。 |
| `piano_transcription.ort.gz` | 約 134 MB | Google Cloud Storage | ピアノ転写モデル（gzip ORT FlatBuffer）。 |

ピアノ音源は Alexander Holm 氏の [Salamander Grand Piano](https://github.com/Tonejs/audio/blob/master/salamander/README)（[CC BY 3.0](https://creativecommons.org/licenses/by/3.0/)）です。再生時に端末内で音高・音量・余韻を調整します。

## アーキテクチャと解析パイプライン

### 解析パイプライン

1. **デコード** — Web Audio API で入力ファイルをデコード
2. **分離** *(オプション)* — Demucs で選択ステムを分離
3. **検出** — Basic Pitch または Piano Transcription でノートを抽出
4. **BPM** — 複数の発音間隔と強弱からテンポを推定
5. **量子化** — 発音位置を維持、または 16 分・32 分音符単位に補正
6. **調判定** — 音の長さや強さで重み付けした音高分布に対する Krumhansl-Schmuckler アルゴリズム
7. **小節分割** — 拍子記号とダウンビートオフセットによる小節分配
8. **レンダリング** — Canvas 五線譜上に記譜法に沿って描画

### ソース構成

```
src/
├── main.ts                           # プラグインエントリポイント
├── types.ts                          # 共有型定義 (DetectedNote, ScoreData 等)
├── i18n.ts                           # 国際化 (en/ja)
├── core/
│   ├── basicPitchDetector.ts         # Spotify basic-pitch (TF.js CDN)
│   ├── pianoTranscriptionService.ts  # ByteDance CRNN (ORT Web WASM)
│   ├── demucsService.ts              # Demucs WASM 音源分離
│   ├── musicTheory.ts                # BPM、調、量子化、小節分割
│   ├── noteSegmenter.ts              # DetectedNote[] → ScoreData パイプライン
│   ├── midiImport.ts                 # Standard MIDI File インポートパーサ
│   ├── midiExport.ts                 # Standard MIDI File エクスポート
│   ├── aiService.ts                  # Gemini AI（コード分析）
│   ├── scoreParser.ts                # スコアテキスト形式パーサ
│   └── player.ts                     # Web Audio 再生
├── ui/
│   ├── ScorePanel.tsx                # サイドバーパネル（操作 + 結果）
│   ├── MainView.tsx                  # メインビュー（五線譜レンダリング）
│   ├── SettingsPanel.tsx             # 設定ダイアログ
│   ├── ScoreRenderer.ts              # Canvas ベース楽譜レンダラ
│   └── pdfExport.ts                  # jsPDF による PDF 生成
└── storage/
    └── idb.ts                        # IndexedDB キャッシュ（モデル、一時データ）
```

## 開発

```bash
npm install
npm run dev      # ウォッチモード
npm run build    # 型チェック + プロダクションビルド + desktop パッチ生成
npm test         # vitest 実行
```

### 手動ローカルデプロイ

```bash
cp main.js styles.css manifest.json ~/pkg/kiokuflow/data/plugins/audio-score/
```

## サードパーティライセンス

| コンポーネント | 作者 | コードライセンス | モデル/重みライセンス |
| --- | --- | --- | --- |
| [Basic Pitch](https://github.com/spotify/basic-pitch) | Spotify | Apache 2.0 | Apache 2.0 |
| [Piano Transcription](https://github.com/bytedance/piano_transcription) | ByteDance | MIT | CC BY 4.0 |
| [Demucs / htdemucs](https://github.com/adefossez/demucs) | Meta (Facebook Research) | MIT | 研究目的のみ |
| [ONNX Runtime Web](https://github.com/microsoft/onnxruntime) | Microsoft | MIT | — |
| [TensorFlow.js](https://github.com/tensorflow/tfjs) | Google | Apache 2.0 | — |

**注意:** Demucs モデル重み（`htdemucs_6s`）は MUSDB18-HQ で訓練されており、研究目的での使用を意図しています。Piano Transcription モデル重みは CC BY 4.0 でライセンスされており、ByteDance への帰属表示が必要です。

## ライセンス

MIT

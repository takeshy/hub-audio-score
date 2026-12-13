# Audio Score - 音声から楽譜へ

音声ファイルから楽譜を自動生成する [kiokuflow](https://github.com/takeshy/kiokuflow)／kiokuflow-desktop共通プラグインです。MLベースのピッチ検出により、検出されたノートを五線譜上にレンダリングし、再生もサポートします。


[English](README.md)

Obsidian 版は専用リポジトリ [obsidian-audio-score](https://github.com/takeshy/obsidian-audio-score) で配布・開発しています。

![Morning.mid の大譜表とコード名、再生中の第2小節](docs/images/score-ja.png)

## 機能

- **2種類のピッチ検出モデル**
  - **Basic Pitch** (Spotify) — TensorFlow.js による汎用ポリフォニック検出
  - **Piano Transcription** (ByteDance CRNN) — ONNX Runtime Web WASM によるピアノ専用検出（並列ワーカー推論対応）
- **音源分離** — Demucs WASM (htdemucs_6s) により解析前にステム分離（ピアノ、ボーカル、ベース、ドラム、ギター、その他）
- **自動音楽解析** — BPM検出、調号判定（Krumhansl-Schmuckler）、音部記号選択、拍子量子化
- **五線譜レンダリング** — Canvas ベースの楽譜表示（符頭、臨時記号、加線、小節線）
- **スコア再生** — グランドピアノの録音を使い、音の強弱と余韻を反映して再生。小節クリックでその位置から再生開始、再生中は現在の小節がハイライト表示
- **MIDIインポート** — `.mid` / `.midi` ファイルをファイル選択、ドラッグ＆ドロップ、Driveから読み込んで楽譜表示
- **エクスポート** — MIDI（Driveに保存またはダウンロード）、PDF、テキストスコア、ステムWAVダウンロード
- **オフラインのコード判定** — 同時に鳴る音から三和音や七の和音を識別し、保存済みのコード名があれば優先して表示
- **AIコード分析** — 設定で有効にすると、ホストのAIが楽譜テキストからコードを判定
- **多言語UI** — 日本語・英語

## インストール

1. kiokuflow の **Settings > Plugins**、またはkiokuflow-desktop 0.8.1以降のPlugin managerを開く
2. `takeshy/hub-audio-score` を入力
3. **Install** をクリック

両ホストが同じGitHub Releaseを使用します。kiokuflowは`main.js`を読み込み、kiokuflow-desktopは`patches/kiokuflow-desktop.patch`を適用して、現在のワークスペース内のファイルを読み書きします。`manifest.json`では、現在のホストID `kiokuflow-desktop` と旧ホストID `gemihub-desktop` の両方に同じパッチを指定しています。

## 使い方

1. **プラグイン** から **Audio Score** を開きます。右サイドバーの **音声ファイルを読み込む** を押すか、点線の枠に音声ファイルや MIDI をドロップします。

![音声ファイルの読み込みボタンとドロップ領域](docs/images/before_open-ja.png)

2. Drive の音声ファイルを選ぶと、右サイドバーで BPM の指定、音源分離、解析モデルの選択ができます。

![Morning.wav の BPM 指定、音源分離、採譜の調整と解析モデル](docs/images/after_open-ja.png)

3. 音声ファイルを開くと、中央のプレイヤーで元の音声を確認できます。

![KiokuFlow の音声プレイヤーと右サイドバーの解析パネル](docs/images/opened-ja.png)

4. 特定の楽器だけを採譜したい場合は、**音源分離** を実行します。分離後に **Piano** を選ぶと、解析モデルが **Piano Transcription** に切り替わります。各パートは WAV でダウンロードできます。

![分離後に Piano を選択し、解析モデルが Piano Transcription に切り替わった状態](docs/images/separated-ja.png)

5. 解析モデルを選び、**解析** を押します。下図では分離前の音声を **Basic Pitch** で採譜しています。解析や音源分離は **中止** ボタンで停止できます。音源を切り替えたときも処理を中止します。

![Basic Pitch のピッチ検出の進捗と中止ボタン](docs/images/analyzing-ja.png)

6. 解析で音符を検出すると、新しい `.audioscore` ファイルが保存されます。同名のファイルがある場合は連番が付きます。保存したファイルを開くと、下図のようにメインビューに楽譜が表示されます。メインビューが開かないときはサイドバーに表示されます。**再生** で先頭から、小節をクリックするとその位置から再生できます。PDF やテキストにも書き出せます。

   AIコード分析の初期設定はオフです。Audio Scoreの設定で有効にすると、解析後に楽譜テキストをホストのAIモデルに送信します。モデルによっては料金が発生します。音声はAIに送信しません。Desktopではホストの **Use AI features** も有効な場合に限り送信します。

![Morning.wav から採譜した楽譜を開き、再生中の小節を表示](docs/images/analyzed-ja.png)

7. **MIDI** からDrive（Desktopでは現在のワークスペース）への新規保存かダウンロードを選びます。読み込んだMIDIは、ファイル名に `_copy` を付けて元データをそのまま出力します。楽譜表示には途中のテンポ・拍子変更や小節をまたぐタイが反映されます。再生にはピアノ音源を使い、出力ファイルには元の音色、コントローラー情報、トラック構成を保持します。

![MIDI の保存先を「Drive に保存」と「ダウンロード」から選択](docs/images/midi-ja.png)

8. エクスポートした MIDI を [MuseScore Studio](https://musescore.org/) で開くと、美しく整形された楽譜と高品質なピアノ音色で再生できます。Audio Score は MuseScore Studio と組み合わせて使うことを前提としています

![MuseScore Studio で別の MIDI ファイルを開いた例](docs/images/muse_score_studio.png)

### 音源分離と採譜の調整

**残す音源** で全6パートか1パートを選べます。1パートだけ残すと、分離結果のメモリと一時保存容量を節約できます。Demucs はどちらの場合も6パートを計算します。**分離後に続けて解析** をオンにすると、選んだパートを採譜します。全6パートの場合はピアノを採譜します。分離後も **原曲** に切り替えて試聴・解析できます。

**採譜の調整** で調・拍子・音域・最小音符長・最小振幅を変更できます。発音位置は演奏どおり、16分音符、32分音符（初期値）から選べます。同じ音源を開いている間は、これらの設定や BPM を変えて **解析** を押しても、検出済みの音符を再利用します。モデルや検出感度を変えると再検出します。Basic Pitch とピアノ専用モデルの感度は別々に設定できます。

**Piano Transcription** は、サステインペダルの検出結果と各音の響きから音の長さを推定します。同じ鍵盤を弾き直すと新しい音符になります。保存済みの楽譜に反映するには、元の録音を再度解析してください。

テンポは初期設定では曲全体で一定です。自動 BPM のときに **テンポ変化を追う** をオンにすると、小節単位でテンポを推定し、楽譜と MIDI に保存します。BPM を指定すると、そのテンポで固定します。

## 楽譜の読み方

音域が広く低音と高音にまたがる曲は、中央のド（C4）を境に大譜表で表示します。音符の多い小節には広めの幅を取り、小節番号とコード名を五線の上に表示します。**− / ＋** で拡大・縮小し、倍率を押すと 100% に戻ります。**追従** をオフにすると、再生しながら別の小節を読めます。

既定の **簡略譜** では、同じ五線で次の音が始まると前の音の余韻を短く表記し、タイを減らします。元の音価やタイを確認するにはオフにします。PDF にもこの設定が反映されます。再生、保存済みの楽譜、MIDI 出力は変わりません。

## アーキテクチャ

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
│   ├── ScoreRenderer.ts             # Canvas ベース楽譜レンダラ
│   └── pdfExport.ts                 # jsPDF による PDF 生成
└── storage/
    └── idb.ts                        # IndexedDB キャッシュ（モデル、一時データ）
```

## 解析パイプライン

1. **デコード** — Web Audio API で入力ファイルをデコード
2. **分離**（オプション） — Demucs で選択ステムを分離
3. **検出** — Basic Pitch または Piano Transcription でノート抽出
4. **BPM** — 複数の発音間隔と強弱からテンポを推定
5. **量子化** — 発音位置を維持、または16分・32分音符単位に補正
6. **調判定** — 音の長さや強さで重み付けした音高分布に対する Krumhansl-Schmuckler アルゴリズム
7. **小節分割** — 拍子記号とダウンビートオフセットによるノートの小節分配
8. **レンダリング** — Canvas 五線譜上に正しい記譜法で描画

## 設定

| 設定 | デフォルト | 説明 |
|---|---|---|
| 解析モデル | Basic Pitch | Basic Pitch（汎用）または Piano Transcription（ピアノ専用） |
| Onset Threshold | 0.5 | 音の立ち上がり検出感度、Basic Pitch のみ (0-1) |
| Frame Threshold | 0.3 | 音の存在判定感度、Basic Pitch のみ (0-1) |
| 最小ノート長 | 0.03秒 | これより短いノートを除外 |
| 1小節の拍数 | 4 | 拍子記号の分子 |
| 拍の単位 | 4 | 拍子記号の分母 |
| BPM指定 | 0 | 4〜300 BPMを指定（0 = 自動検出） |
| AIコード分析 | オフ | 楽譜テキストをホストのAIモデルに送信 |
| 音域 | 全て | 全て / 低音カット (C3+) / メロディのみ (C4-C7) |
| 最小振幅 | 0 | 振幅しきい値（0 = 無効） |
| 残す音源 | 全6パート | 全パートまたは1パート |
| ピアノ専用のオンセット・フレーム閾値 | 0.3 / 0.1 | 発音と持続の検出感度 |

## 外部アセット

楽譜の初回再生時に、KiokuFlow のアセット API を通して `tonejs.github.io` から約2 MBのピアノ音源を取得し、端末の IndexedDB に保存します。保存後は別の曲の再生にも同じ音源を使います。音源を取得できないときは合成音で再生します。再生のために楽譜や録音を配布元に送信することはありません。

音源は Alexander Holm 氏の [Salamander Grand Piano](https://github.com/Tonejs/audio/blob/master/salamander/README)（[CC BY 3.0](https://creativecommons.org/licenses/by/3.0/)）です。再生時に音高・音量・余韻を調整します。

大容量モデルファイルは GCS でホストされ、初回使用時にダウンロードされます。以降は IndexedDB にキャッシュされます。

| アセット | サイズ | 説明 |
|---|---|---|
| `demucs_onnx_simd.wasm` | 約5 MB | Demucs WASM バイナリ（ORT minimal, SIMD） |
| `htdemucs_6s.ort.gz` | 約63 MB | Demucs モデル重み（gzip ORT FlatBuffer） |
| `piano_transcription.ort.gz` | 約134 MB | ピアノ転写モデル（gzip ORT FlatBuffer） |

Basic Pitch モデル（約10 MB）と TensorFlow.js は公開 CDN から読み込まれます。

## 開発

```bash
npm install
npm run dev      # ウォッチモード
npm run build    # 型チェック + プロダクションビルド
npm test         # vitest 実行
```

### デプロイ

```bash
cp main.js styles.css manifest.json ~/pkg/kiokuflow/data/plugins/audio-score/
```

## サードパーティライセンス

本プラグインは以下のサードパーティモデル・ライブラリを使用しています:

| コンポーネント | 作者 | コードライセンス | モデル/重みライセンス |
|---|---|---|---|
| [Basic Pitch](https://github.com/spotify/basic-pitch) | Spotify | Apache 2.0 | Apache 2.0 |
| [Piano Transcription](https://github.com/bytedance/piano_transcription) | ByteDance | MIT | CC BY 4.0 |
| [Demucs / htdemucs](https://github.com/adefossez/demucs) | Meta (Facebook Research) | MIT | 研究目的のみ |
| [ONNX Runtime Web](https://github.com/microsoft/onnxruntime) | Microsoft | MIT | — |
| [TensorFlow.js](https://github.com/tensorflow/tfjs) | Google | Apache 2.0 | — |

**注意:** Demucs モデル重み（htdemucs_6s）は MUSDB18-HQ で訓練されており、研究目的での使用を意図しています。Piano Transcription モデル重みは CC BY 4.0 でライセンスされており、ByteDance への帰属表示が必要です。

## ライセンス

MIT

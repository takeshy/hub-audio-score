import * as React from "react";
import { t, type Translations } from "../i18n";
import { isDesktop } from "../host";
import { Dialog } from "./Dialog";
import openJa from "../../docs/images/before_open-ja.png";
import openEn from "../../docs/images/before_open.png";
import analyzeJa from "../../docs/images/after_open-ja.png";
import analyzeEn from "../../docs/images/after_open.png";
import playJa from "../../docs/images/analyzed-ja.png";
import playEn from "../../docs/images/analyzed.png";
import settingsJa from "../../docs/images/settings-ja.png";
import settingsEn from "../../docs/images/settings.png";

interface Topic {
  label: string;
  title: string;
  image: string;
  alt: string;
  steps: [string, string][];
}

function topics(i: Translations, ja: boolean): Topic[] {
  const open = isDesktop ? i.loadFromWorkspace : i.loadFromDrive;
  const save = isDesktop ? i.saveWorkspace : i.saveDrive;
  return ja ? [
    {
      label: "開く", title: "オーディオや楽譜を開く", image: openJa,
      alt: "右側の楽譜パネルのファイル選択ボタンとドロップ領域",
      steps: [
        ["ファイルを検索", "「" + open + "」でファイル名やフォルダ名を入力します。保存済みの .audioscore や MIDI は開くとすぐに演奏できます。"],
        ["端末のファイル", "「端末から開く」でファイルを選ぶか、点線の枠にドロップします。"],
        ["楽譜に戻る", "パネルのファイル名を押すと、その曲の操作に戻ります。別のノートを開いても直前の曲が選択されたままです。"],
      ],
    },
    {
      label: "採譜", title: "録音から楽譜を作る", image: analyzeJa,
      alt: "BPM 指定、音源分離、採譜の調整と解析モデル",
      steps: [
        ["まずは自動検出", "BPM 指定を空欄にして Basic Pitch で「解析」を押します。モデルは同梱されているので、端末の録音はオフラインで採譜できます。"],
        ["楽器を選ぶ", "「残す音源」を選んで「音源分離」を押すと、特定の楽器を試聴・採譜できます。「WAV」でその音源を保存できます。ピアノ専用モデルと音源分離は初回にダウンロードが必要です。"],
        ["中止する", "別の曲に移ったりパネルを閉じたりしても解析は続きます。「中止」で処理を止めます。ファイル名の横の × で曲を閉じると、解析も止まります。"],
      ],
    },
    {
      label: "再生・保存", title: "小節を選んで聴く", image: playJa,
      alt: "再生中の小節が色付きで表示された楽譜と書き出しボタン",
      steps: [
        ["再生位置", "「再生」で先頭から、小節を押すとその位置から演奏します。初回に約 2 MB のピアノ音源を取得し、取得できない場合は合成音を使います。"],
        ["表示を調整", "− と ＋ で拡大縮小します。「追従」を切ると再生中も自由にスクロールできます。「簡略譜」を切ると画面と PDF に元の音価とタイを表示します。"],
        ["書き出す", "音符が検出されると .audioscore が自動保存されます。MIDI・テキスト・PDF は「" + save + "」と「ダウンロード」を選べます。同名の保存ファイルには連番が付きます。"],
      ],
    },
    {
      label: "設定", title: "採譜結果を調整する", image: settingsJa,
      alt: "検出感度、拍子、音域、解析モデル、AI コード分析の設定",
      steps: [
        ["曲ごとの調整", "テンポが合わない場合は BPM を入力します。「採譜の調整」で調や拍子、発音位置を変更して再解析すると、検出済みの音符を再利用できます。"],
        ["音が抜けるとき", "Audio Score の設定でオンセット閾値を少し下げます。短い音を拾いすぎるときは最小音符長を上げます。"],
        ["設定を反映", "「保存」を押し、元の録音を再解析します。AI コード分析を有効にすると楽譜テキストをホスト AI に送信します。"],
      ],
    },
  ] : [
    {
      label: "Open", title: "Open audio or sheet music", image: openEn,
      alt: "File selection buttons and drop area in the score panel",
      steps: [
        ["Find a file", "Choose " + open + " and search by file or folder name. Saved .audioscore and MIDI files are ready to play immediately."],
        ["Device files", "Choose Open from device or drop a file inside the dashed border."],
        ["Return to a score", "Select its name in the panel. Opening an unrelated note keeps the last score selected."],
      ],
    },
    {
      label: "Analyze", title: "Transcribe a recording", image: analyzeEn,
      alt: "BPM override, source separation, transcription options and model selector",
      steps: [
        ["Start with Basic Pitch", "Leave BPM Override blank and choose Analyze. The bundled model can transcribe device recordings offline."],
        ["Isolate an instrument", "Select a track under Keep tracks and run Source Separation. Listen to the result, transcribe it or save it with WAV. Separation and the piano model require an initial download."],
        ["Cancel a job", "Analysis continues when you switch tracks or close the sidebar. Choose Cancel to stop it, or × beside the filename to close that source."],
      ],
    },
    {
      label: "Play & save", title: "Listen from any measure", image: playEn,
      alt: "The current measure highlighted during playback and the export buttons",
      steps: [
        ["Choose a starting point", "Select Play to start from the beginning or select any bar. The first playback loads about 2 MB of piano samples. A synthesized sound is available offline if needed."],
        ["Adjust the view", "Use − and + to zoom. Turn off Follow to scroll freely or turn off Simplify to see original durations and ties on screen and in the PDF."],
        ["Export", "Detected notes are saved to an .audioscore file. For MIDI, Text or PDF, choose " + save + " or Download. Existing files are preserved with numbered filenames."],
      ],
    },
    {
      label: "Settings", title: "Fine-tune the transcription", image: settingsEn,
      alt: "Detection thresholds, meter, range, model selection and AI chord analysis",
      steps: [
        ["Adjust a song", "Enter a BPM to correct the tempo. Change the key, meter or note timing under Transcription options and analyze again to reuse detected notes."],
        ["Missing notes", "In Audio Score settings, lower Onset Threshold slightly. Raise Min Note Duration to remove short stray notes."],
        ["Apply changes", "Save your settings and analyze the recording again. Enabling AI chord analysis sends the score text to the host AI."],
      ],
    },
  ];
}

export function Guide({ i, close }: { i: Translations; close(): void }) {
  const ja = i === t("ja");
  const [index, setIndex] = React.useState(0);
  const [zoom, setZoom] = React.useState(false);
  const pages = topics(i, ja);
  const page = pages[index];
  const zoomLabel = zoom ? (ja ? "元に戻す" : "Fit image") : (ja ? "拡大" : "Enlarge");
  return <Dialog i={i} title={ja ? "Audio Score の使い方" : "Audio Score user guide"} close={close} wide>
    <div className="audio-score-guide-nav">
      {pages.map((topic, n) => <button key={n} aria-pressed={index === n}
        className="audio-score-btn" onClick={() => { setIndex(n); setZoom(false); }}>{topic.label}</button>)}
    </div>
    <div key={index} className="audio-score-guide-body">
      <h3>{page.title}</h3>
      {isDesktop && <small>{ja ? "画像は KiokuFlow Web 版です。" : "Screenshots show KiokuFlow Web."}</small>}
      <div className="audio-score-guide-frame" key={String(zoom)}>
        <button aria-label={zoomLabel} aria-pressed={zoom} onClick={() => setZoom(!zoom)}>
          <img alt={page.alt} src={page.image} />
          <span>{zoomLabel}</span>
        </button>
      </div>
      <dl>{page.steps.map(([name, detail]) =>
        <React.Fragment key={name}><dt>{name}</dt><dd>{detail}</dd></React.Fragment>)}</dl>
    </div>
  </Dialog>;
}

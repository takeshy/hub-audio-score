# Audio Score — Audio to Sheet Music

A shared [kiokuflow](https://github.com/takeshy/kiokuflow) and `kiokuflow-desktop` plugin that transcribes audio recordings into playable sheet music using on-device ML pitch detection, with MIDI import and MIDI/text/PDF export.

[日本語](README_ja.md)

> Looking for the Obsidian version? See [obsidian-audio-score](https://github.com/takeshy/obsidian-audio-score).

![Morning.mid on a grand staff with chord names and measure 2 highlighted](docs/images/score.png)

## Features

- **Two pitch detection models:** bundled **Basic Pitch** (Spotify, TensorFlow.js) for offline polyphonic transcription, and **Piano Transcription** (ByteDance CRNN, ONNX Runtime Web WASM with parallel workers) for piano recordings.
- **Source separation:** Isolate piano, vocals, bass, drums, guitar, or other instruments with **Demucs WASM** (`htdemucs_6s`) before transcribing or downloading stems as WAV.
- **Automatic music analysis & staff notation:** Detects BPM, key signature (Krumhansl-Schmuckler), clef, and beat quantization, and renders treble, bass, or grand staff notation with chord names, simplified ties, zoom, and auto-scroll.
- **Sampled piano playback:** Click **Play** or any measure to hear sampled grand piano with dynamics and natural releases while the active measure is highlighted.
- **MIDI import and export** — Open MIDI and saved scores from Drive, the workspace or your device. Save or download MIDI, PDF, text and separated WAV tracks.
- **Chord analysis:** Identifies common triads and seventh chords offline (preserving saved labels), with optional host **AI chord analysis** (off by default).
- **Bilingual UI:** English and Japanese.

## Installation

1. Open **Settings → Plugins** in `kiokuflow`, or open the **Plugin manager** in `kiokuflow-desktop` 0.8.1+.
2. Enter `takeshy/hub-audio-score`.
3. Select **Install**.

> Both hosts share the same GitHub Release: `kiokuflow` loads `main.js`, while `kiokuflow-desktop` applies `patches/kiokuflow-desktop.patch` to read and write files in the active Workspace (the manifest maps both `kiokuflow-desktop` and legacy `gemihub-desktop` to the same patch). For manual local deployment, see [Development](#development) at the end.

## Quick start

### 1. Open audio, MIDI or a saved score

Open **Plugins → Audio Score**. The **User guide** in the right sidebar includes offline instructions and screenshots. Click an image to enlarge it.

- Choose **Open from Drive** or **Open from workspace** and search by filename or folder. On Desktop versions with a file context menu, right-click a workspace file and select **Open in Audio Score**.
- Choose **Open from device** or drop a recording, MIDI file or `.audioscore` file into the dashed area. Saved scores and MIDI files open directly for playback and export.
- Select a filename in the sidebar to return to that source. Opening an unrelated note keeps your last selection.

![Drive and device file pickers and drop area](docs/images/before_open.png)

Selecting an audio file reveals the tempo, source separation, transcription options, and model controls in the sidebar:

![Tempo, source separation, transcription options and model selection for Morning.wav](docs/images/after_open.png)

Opening the file in the main pane lets you listen to the original recording in the audio player alongside the analysis controls:

![KiokuFlow audio player with the analysis panel in the right sidebar](docs/images/opened.png)

### 2. Separate instruments (optional) & transcribe

- **Isolate one instrument:** Run **Source Separation** (Demucs) to split the mix into stems. Selecting **Piano** automatically switches the model to **Piano Transcription**, and any stem can be downloaded as a WAV file.

![Piano stem selected with the Piano Transcription model](docs/images/separated.png)

- **Transcribe:** Choose a model (for example **Basic Pitch** on the original mix) and select **Analyze**. Analysis continues when you switch files or hide the sidebar. Choose **Cancel** to stop the job, or **×** beside the filename to close that source and release its audio buffers.

![Pitch detection progress and Cancel button in Basic Pitch](docs/images/analyzing.png)

### 3. Play, view, and export

When transcription finishes, Audio Score saves a new `.audioscore` file (adding a numbered suffix if the name exists). Open it to view the score in the main pane (or in the sidebar if the main view is unavailable).

![Playing the score transcribed from Morning.wav with the current measure highlighted](docs/images/analyzed.png)

#### Playback & reading the score

- **Play:** Select **Play** to start from bar 1, or click any measure on the staff to start there. The active measure is highlighted.
- **Staff layout:** Wide-range pieces use a grand staff split at middle C (C4). Dense measures expand automatically, with bar numbers and chord names above the staff.
- **Zoom & scroll:** Use **− / +** to zoom, click the percentage to reset to 100%, and turn off **Follow** to read ahead while listening.
- **Simplify (on by default):** Shortens overlapping notes at the next attack on the same staff to reduce ties. Turn it off to see the original written durations and ties. Applies to the on-screen staff and PDF export only—playback, saved scores, and MIDI export stay unchanged.
- **AI chord analysis (off by default):** Enabling this in Audio Score settings sends only the transcribed score text (never the audio) to the host AI model after analysis. Usage may incur host AI charges. On Desktop, it also requires **Use AI features** to be enabled.

#### Exporting MIDI, PDF, text & using MuseScore Studio

Choose **MIDI**, **PDF**, **Text** or a separated track’s **WAV** button, then save to Drive (the active workspace on Desktop) or download to your device. Host saves use the source folder when available, or the root for device imports. If a name is already taken, Audio Score adds a number.

- Imported MIDI files preserve tempo and meter changes, display ties across barlines, and export as an exact copy with a `_copy` suffix (retaining original instruments, controllers, and tracks; playback in Audio Score uses piano samples).

![MIDI export dialog with Save to Drive and Download buttons](docs/images/midi.png)

Open the exported MIDI in [MuseScore Studio](https://musescore.org/) for engraved notation and high-quality piano playback—Audio Score is designed to pair cleanly with MuseScore Studio.

![A different MIDI file open in MuseScore Studio](docs/images/muse_score_studio.png)

### 4. Separation & transcription options

- **Keep tracks (Source Separation):** Keep all six tracks or a single instrument to reduce memory and temporary storage (Demucs still computes all six stems internally). Enable **Analyze after separation** to transcribe the selected track (or piano if keeping all six). Select **Original** to return to the full mix.
- **Transcription options:** Adjust key, meter, pitch range, minimum note duration, minimum amplitude, and note timing (**As played**, 16th, or 32nd-note grid by default). While the audio stays open, clicking **Analyze** after changing these options or BPM reuses the already detected notes. Changing the model or sensitivity reruns detection (Basic Pitch and Piano Transcription have separate thresholds).
- **Piano Transcription:** Uses detected sustain pedal and each note's decay to estimate durations, starting a new note when the same key is struck again. To update a saved score, re-analyze the original recording.
- **Tempo tracking:** Tempo is fixed by default. With automatic BPM, enable **Follow tempo** to estimate tempo per measure and save changes in both the score and MIDI. Enter a BPM to lock it.

## Settings

| Setting | Default | Description |
| --- | --- | --- |
| Analysis Model | Basic Pitch | **Basic Pitch** (general) or **Piano Transcription** (piano) |
| Onset Threshold | `0.5` | Note onset sensitivity, Basic Pitch only (`0`–`1`) |
| Frame Threshold | `0.3` | Note presence sensitivity, Basic Pitch only (`0`–`1`) |
| Piano onset / frame thresholds | `0.3` / `0.1` | Attack and sustain sensitivity for Piano Transcription |
| Min Note Duration | `0.03s` | Filter out notes shorter than this duration |
| Beats Per Measure | `4` | Time signature numerator |
| Beat Unit | `4` | Time signature denominator |
| BPM Override | `0` | `4`–`300` BPM, or `0` for automatic detection |
| Pitch Range | All | All / Cut Bass (C3+) / Melody Only (C4–C7) |
| Min Amplitude | `0` | Amplitude threshold (`0` = off) |
| Keep tracks | All six tracks | Keep all six tracks or one instrument |
| AI chord analysis | Off | Send score text to the configured host AI model |

## External assets & caching

Basic Pitch, TensorFlow.js, the worker scripts and the illustrated guide ship with the plugin. You can transcribe a device recording offline. Audio processing runs locally. Scores are saved through the host, and optional AI chord analysis sends score text to the host AI. Additional assets are fetched on first use and cached in IndexedDB. Both WASM binaries are checked against the SHA-256 digests in `manifest.json` before every use.

| Asset | Approx. size | Source | Notes |
| --- | --- | --- | --- |
| Salamander Grand Piano samples | ~2 MB | `tonejs.github.io` (via KiokuFlow asset API) | Downloaded on first playback and cached offline across scores. Falls back to a synthesized tone if unavailable. No score or audio is sent to the host. |
| `ort-wasm-simd-threaded.wasm` | ~12 MB | jsDelivr | Runtime for Piano Transcription. |
| `demucs_onnx_simd.wasm` | ~1 MB | Google Cloud Storage | Demucs WASM binary (ORT minimal, SIMD). |
| `htdemucs_6s.ort.gz` | ~63 MB | Google Cloud Storage | Demucs model weights (gzip ORT FlatBuffer). |
| `piano_transcription.ort.gz` | ~134 MB | Google Cloud Storage | Piano Transcription model (gzip ORT FlatBuffer). |

Piano samples are [Salamander Grand Piano by Alexander Holm](https://github.com/Tonejs/audio/blob/master/salamander/README) ([CC BY 3.0](https://creativecommons.org/licenses/by/3.0/)). Playback adjusts pitch, level, and release locally.

## Architecture & analysis pipeline

### Analysis pipeline

1. **Decode** — Web Audio API decodes the input file
2. **Separate** *(optional)* — Demucs isolates the selected stem
3. **Detect** — Basic Pitch or Piano Transcription extracts notes
4. **BPM** — Estimate tempo from inter-onset intervals and strengths
5. **Quantize** — Keep onset times or snap to a 16th- or 32nd-note grid
6. **Key** — Krumhansl-Schmuckler algorithm on pitch classes weighted by duration and amplitude
7. **Measures** — Partition notes by time signature and downbeat offset
8. **Render** — Draw on a canvas staff with proper notation

### Source structure

```
src/
├── main.ts                           # Plugin entry point
├── types.ts                          # Shared types (DetectedNote, ScoreData, etc.)
├── i18n.ts                           # Internationalization (en/ja)
├── core/
│   ├── basicPitchDetector.ts         # Bundled Spotify Basic Pitch and TensorFlow.js
│   ├── pianoTranscriptionService.ts  # ByteDance CRNN via ORT Web WASM
│   ├── demucsService.ts              # Demucs WASM source separation
│   ├── musicTheory.ts                # BPM, key, quantization, measures
│   ├── noteSegmenter.ts              # DetectedNote[] → ScoreData pipeline
│   ├── midiImport.ts                 # Standard MIDI File import parser
│   ├── midiExport.ts                 # Standard MIDI File export
│   ├── aiService.ts                  # Gemini AI (chord analysis)
│   ├── scoreParser.ts                # Score text format parser
│   └── player.ts                     # Web Audio playback
├── ui/
│   ├── Workspace.tsx                 # Open files and background analysis
│   ├── Guide.tsx                     # Offline illustrated guide
│   ├── ScorePanel.tsx                # Sidebar panel (controls + results)
│   ├── MainView.tsx                  # Main view (staff rendering)
│   ├── SettingsPanel.tsx             # Settings dialog
│   ├── ScoreRenderer.ts              # Canvas-based staff renderer
│   └── pdfExport.ts                  # PDF generation via pdf-lib
└── storage/
    └── idb.ts                        # IndexedDB cache (models, temp data)
```

## Development

```bash
npm install
npm run dev      # Watch mode
npm run build    # Type-check + production bundle + desktop patch
npm test         # Run vitest
```

### Manual local deploy

```bash
cp main.js styles.css manifest.json ~/pkg/kiokuflow/data/plugins/audio-score/
```

## Third-party licenses

| Component | Author | Code License | Model/Weights License |
| --- | --- | --- | --- |
| [pdf-lib](https://pdf-lib.js.org/) | Andrew Dillon | MIT | — |
| [Basic Pitch](https://github.com/spotify/basic-pitch) | Spotify | Apache 2.0 | Apache 2.0 |
| [Piano Transcription](https://github.com/bytedance/piano_transcription) | ByteDance | MIT | CC BY 4.0 |
| [Demucs / htdemucs](https://github.com/adefossez/demucs) | Meta (Facebook Research) | MIT | Research use only |
| [ONNX Runtime Web](https://github.com/microsoft/onnxruntime) | Microsoft | MIT | — |
| [TensorFlow.js](https://github.com/tensorflow/tfjs) | Google | Apache 2.0 | — |

**Note:** The Demucs model weights (`htdemucs_6s`) are trained on MUSDB18-HQ and are intended for research purposes only. The Piano Transcription model weights are licensed under CC BY 4.0 and require attribution to ByteDance.

## License

MIT

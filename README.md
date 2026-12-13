# Audio Score - Audio to Sheet Music

A shared [kiokuflow](https://github.com/takeshy/kiokuflow) and kiokuflow-desktop plugin that converts audio files into sheet music using ML-based pitch detection. Detected notes are rendered on a musical staff with playback support.

[Japanese / 日本語](README_ja.md)

The Obsidian plugin is maintained in [obsidian-audio-score](https://github.com/takeshy/obsidian-audio-score).

![Morning.mid on a grand staff with chord names and measure 2 highlighted](docs/images/score.png)

## Features

- **Two pitch detection models**
  - **Basic Pitch** (Spotify) — general-purpose polyphonic detection via TensorFlow.js
  - **Piano Transcription** (ByteDance CRNN) — piano-optimized detection via ONNX Runtime Web WASM with parallel worker inference
- **Source separation** — Demucs WASM (htdemucs_6s) isolates individual stems (piano, vocals, bass, drums, guitar, other) before analysis
- **Automatic music analysis** — BPM detection, key signature (Krumhansl-Schmuckler), clef selection, beat quantization
- **Staff notation rendering** — canvas-based display with note heads, accidentals, ledger lines, and measure bars
- **Score playback** — hear sampled grand piano with dynamics and natural note releases. Click a measure to start there and follow the highlight as the score plays.
- **MIDI import** — open `.mid` / `.midi` files via file picker, drag & drop, or Drive to display as sheet music
- **Export** — MIDI (save to Drive or download), PDF, plain text score, stem WAV download
- **Offline chord names** — identify common triads and seventh chords from sounding notes. Saved chord labels take precedence.
- **AI chord analysis** — opt in to send score text to the host AI after analysis
- **Bilingual UI** — English and Japanese

## Installation

1. Go to **Settings > Plugins** in kiokuflow, or open the Plugin manager in kiokuflow-desktop 0.8.1+
2. Enter `takeshy/hub-audio-score`
3. Click **Install**

Both hosts use the same GitHub Release. kiokuflow loads `main.js`. kiokuflow-desktop applies `patches/kiokuflow-desktop.patch` to read and write files in the active Workspace. The manifest maps both the current `kiokuflow-desktop` host ID and the legacy `gemihub-desktop` host ID to the same patch.

## Usage

1. Open **Plugins → Audio Score**. In the right sidebar, choose **Load Audio File** or drop an audio or MIDI file into the dashed box.

![Load Audio File button and drop area](docs/images/before_open.png)

2. Select an audio file in Drive to show the tempo, source separation and model controls in the sidebar.

![Tempo, source separation, transcription options and model selection for Morning.wav](docs/images/after_open.png)

3. Open the audio file to listen to the original recording in the player alongside the controls.

![KiokuFlow audio player with the analysis panel in the right sidebar](docs/images/opened.png)

4. To transcribe one instrument, run **Source Separation**. Selecting **Piano** switches the model to **Piano Transcription**. You can download each stem as a WAV file.

![Piano stem selected with the Piano Transcription model](docs/images/separated.png)

5. Select a model and click **Analyze**. This example uses **Basic Pitch** on the original recording. Use **Cancel** to stop analysis or separation. Changing the source also cancels the current job.

![Pitch detection progress and Cancel button in Basic Pitch](docs/images/analyzing.png)

6. When Audio Score detects notes, it saves a new `.audioscore` file and adds a number if the name is taken. Open the saved file to see the score in the main view as shown below. If the main view is unavailable, the score appears in the sidebar. Choose **Play** to start at the beginning or click a measure to start there. You can also export PDF or text.

   AI chord analysis is off by default. Enabling it in Audio Score settings sends the transcribed score text to the host model after analysis. The host may charge for this request. The audio stays local. Desktop also respects **Use AI features**.

![Playing the score transcribed from Morning.wav with the current measure highlighted](docs/images/analyzed.png)

7. Click **MIDI** to save a new file to Drive (the active Workspace on Desktop) or download it. Imported MIDI is exported as an exact copy with a `_copy` suffix. The score viewer uses tempo and meter changes and shows ties across measures. Playback uses piano samples. Original instruments, controllers and tracks are preserved in the copy.

![MIDI export dialog with Save to Drive and Download buttons](docs/images/midi.png)

8. Open the exported MIDI in [MuseScore Studio](https://musescore.org/) for beautifully engraved notation and high-quality piano playback. Audio Score is designed to be used together with MuseScore Studio for the best results

![A different MIDI file open in MuseScore Studio](docs/images/muse_score_studio.png)

### Separation and transcription options

Under **Keep tracks**, select all six tracks or one instrument. Keeping one track reduces memory and temporary storage for the results. Demucs still computes all six tracks. Enable **Analyze after separation** to transcribe the selected instrument, or piano if you kept all six. Select **Original** to listen to or transcribe the full recording again.

Open **Transcription options** to adjust key, meter, pitch range, minimum note duration and amplitude. Keep the original onset times or snap them to sixteenth or thirty-second notes (default). While the audio stays open, choosing **Analyze** again after these edits or a BPM change reuses the detected notes. Changing the model or its sensitivity runs detection again. Basic Pitch and Piano Transcription have separate thresholds.

**Piano Transcription** uses the detected sustain pedal and the sound of each note to estimate how long it rings. Striking the same key again starts a new note. To update a saved score, analyze the original recording again.

Tempo is fixed by default. With automatic BPM, enable **Follow tempo** to estimate tempo per measure and save changes in both the score and MIDI. Enter a BPM to lock the tempo.

## Reading the score

Scores spanning low and high registers use a grand staff split at middle C (C4). Dense measures get more space, with bar numbers and chord names above the staff. Use **− / +** to zoom and select the percentage to reset to 100%. Turn **Follow** off to read ahead while listening.

**Simplify** is on by default. It shortens overlapping notes at the next attack on the same staff to reduce ties. Turn it off to see the original written durations and ties. This setting also applies to the PDF. Playback, saved scores and MIDI exports stay unchanged.

## Architecture

```
src/
├── main.ts                           # Plugin entry point
├── types.ts                          # Shared types (DetectedNote, ScoreData, etc.)
├── i18n.ts                           # Internationalization (en/ja)
├── core/
│   ├── basicPitchDetector.ts         # Spotify basic-pitch via TF.js CDN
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
│   ├── ScorePanel.tsx                # Sidebar panel (controls + results)
│   ├── MainView.tsx                  # Main view (staff rendering)
│   ├── SettingsPanel.tsx             # Settings dialog
│   ├── ScoreRenderer.ts             # Canvas-based staff renderer
│   └── pdfExport.ts                 # PDF generation via jsPDF
└── storage/
    └── idb.ts                        # IndexedDB cache (models, temp data)
```

## Analysis Pipeline

1. **Decode** — Web Audio API decodes the input file
2. **Separate** (optional) — Demucs isolates the selected stem
3. **Detect** — Basic Pitch or Piano Transcription extracts notes
4. **BPM** — estimate tempo from intervals between attacks and their strengths
5. **Quantize** — keep onset times or snap to a sixteenth or thirty-second note grid
6. **Key** — Krumhansl-Schmuckler algorithm on pitch classes weighted by duration and amplitude
7. **Measures** — partition notes by time signature and downbeat offset
8. **Render** — draw on canvas staff with proper notation

## Settings

| Setting | Default | Description |
|---|---|---|
| Analysis Model | Basic Pitch | Basic Pitch (general) or Piano Transcription (piano) |
| Onset Threshold | 0.5 | Note onset sensitivity, Basic Pitch only (0-1) |
| Frame Threshold | 0.3 | Note presence sensitivity, Basic Pitch only (0-1) |
| Min Note Duration | 0.03s | Filter out notes shorter than this |
| Beats Per Measure | 4 | Time signature numerator |
| Beat Unit | 4 | Time signature denominator |
| BPM Override | 0 | 4–300 BPM, or 0 for automatic detection |
| AI chord analysis | Off | Send score text to the configured host model |
| Pitch Range | All | all / cut bass (C3+) / melody only (C4-C7) |
| Min Amplitude | 0 | Amplitude threshold (0 = off) |
| Keep tracks | All six tracks | Keep all tracks or one instrument |
| Piano onset and frame thresholds | 0.3 / 0.1 | Attack and sustain sensitivity |

## External Assets

On first score playback, the plugin downloads about 2 MB of piano samples from `tonejs.github.io` through the KiokuFlow asset API. The samples are stored in IndexedDB on this device for offline reuse across scores. If they are unavailable, playback uses a synthesized tone. Playback sends no score or recording to the sample host.

The recordings are [Salamander Grand Piano by Alexander Holm](https://github.com/Tonejs/audio/blob/master/salamander/README) ([CC BY 3.0](https://creativecommons.org/licenses/by/3.0/)). Playback adjusts pitch, level and release.

Large model files are hosted on GCS and downloaded on first use, then cached in IndexedDB.

| Asset | Size | Description |
|---|---|---|
| `demucs_onnx_simd.wasm` | ~5 MB | Demucs WASM binary (ORT minimal, SIMD) |
| `htdemucs_6s.ort.gz` | ~63 MB | Demucs model weights (gzip ORT FlatBuffer) |
| `piano_transcription.ort.gz` | ~134 MB | Piano transcription model (gzip ORT FlatBuffer) |

Basic Pitch model (~10 MB) and TensorFlow.js are loaded from public CDNs.

## Development

```bash
npm install
npm run dev      # Watch mode
npm run build    # Type-check + production bundle
npm test         # Run vitest
```

### Deploy

```bash
cp main.js styles.css manifest.json ~/pkg/kiokuflow/data/plugins/audio-score/
```

## Third-Party Licenses

This plugin uses the following third-party models and libraries:

| Component | Author | Code License | Model/Weights License |
|---|---|---|---|
| [Basic Pitch](https://github.com/spotify/basic-pitch) | Spotify | Apache 2.0 | Apache 2.0 |
| [Piano Transcription](https://github.com/bytedance/piano_transcription) | ByteDance | MIT | CC BY 4.0 |
| [Demucs / htdemucs](https://github.com/adefossez/demucs) | Meta (Facebook Research) | MIT | Research use only |
| [ONNX Runtime Web](https://github.com/microsoft/onnxruntime) | Microsoft | MIT | — |
| [TensorFlow.js](https://github.com/tensorflow/tfjs) | Google | Apache 2.0 | — |

**Note:** The Demucs model weights (htdemucs_6s) are trained on MUSDB18-HQ and are intended for research purposes only. The Piano Transcription model weights are licensed under CC BY 4.0 and require attribution to ByteDance.

## License

MIT

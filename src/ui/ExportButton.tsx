import * as React from "react";
import { exportScoreToMidi } from "../core/midiExport";
import { isDesktop } from "../host";
import type { Translations } from "../i18n";
import { createOutput, type OutputDrive } from "../storage/output";
import type { ScoreData } from "../types";
import { Dialog } from "./Dialog";
import { scoreToText } from "./ScoreRenderer";

interface ExportProps {
  i: Translations;
  drive: OutputDrive;
}

export function ExportButton({ i, drive, label, path, mime, build }: ExportProps & {
  label: string;
  path: string;
  mime: string;
  build(): string | ArrayBuffer | Promise<ArrayBuffer>;
}) {
  const [open, setOpen] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const [message, setMessage] = React.useState("");
  const [error, setError] = React.useState("");
  React.useEffect(() => {
    if (!message) return;
    const timer = window.setTimeout(() => setMessage(""), 3500);
    return () => window.clearTimeout(timer);
  }, [message]);

  async function save(download: boolean) {
    setOpen(false);
    setBusy(true);
    setMessage("");
    setError("");
    try {
      const data = await build();
      let name: string;
      if (download) {
        name = path.split("/").pop()!;
        const url = URL.createObjectURL(new Blob([data], { type: mime }));
        const link = document.createElement("a");
        link.href = url;
        link.download = name;
        link.click();
        window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      } else {
        name = (await createOutput(drive, path, data)).name;
      }
      setMessage(i.saved + " · " + name);
    } catch (err) {
      setError(i.exportError + " · " + String(err));
    } finally {
      setBusy(false);
    }
  }

  return <>
    <button className="audio-score-btn" disabled={busy} onClick={() => setOpen(true)}>
      {label}{busy && "…"}
    </button>
    {message && <span role="status" className="audio-score-ai-msg">{message}</span>}
    {error && <span role="alert" className="audio-score-ai-error">{error}</span>}
    {open && <Dialog i={i} title={label} close={() => setOpen(false)}>
      <div className="audio-score-modal-buttons">
        <button className="audio-score-btn mod-cta" onClick={() => void save(false)}>
          {isDesktop ? i.saveWorkspace : i.saveDrive}
        </button>
        <button className="audio-score-btn" onClick={() => void save(true)}>{i.download}</button>
      </div>
    </Dialog>}
  </>;
}

export function ScoreExports({ score, base, ...props }: ExportProps & { score: ScoreData; base: string }) {
  return <>
    <ExportButton {...props} label={props.i.textExport} path={base + ".txt"}
      mime="text/plain;charset=utf-8" build={() => scoreToText(score)} />
    <ExportButton {...props} label={props.i.midiExport} path={base + (score.sourceMidi ? "_copy" : "") + ".mid"}
      mime="audio/midi" build={() => exportScoreToMidi(score).slice().buffer} />
  </>;
}

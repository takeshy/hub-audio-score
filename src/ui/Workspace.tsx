import * as React from "react";
import { createPortal } from "react-dom";
import { createRoot } from "react-dom/client";
import { audioType, isDesktop, scoreExtension, supportedFile, type SourceFile } from "../host";
import { t, type Translations } from "../i18n";
import { getState, setState } from "../store";
import { Dialog } from "./Dialog";
import { Guide } from "./Guide";
import { ScorePanel, type PluginAPI } from "./ScorePanel";

interface SidebarProps {
  api: PluginAPI;
  language?: string;
  fileId?: string;
  filePath?: string;
  fileName?: string;
  fileContent?: string;
}

interface Source {
  key: string;
  fileName: string;
  fileId?: string;
  fileContent?: string;
  mimeType?: string;
  localFile?: File;
}

/**
 * KiokuFlow unmounts its sidebar when the user changes panels. Keep one React
 * root per plugin and move its container, so only closing a source or unloading
 * the plugin tears down that source's audio, settings and pending jobs.
 */
export class ScoreWorkspace {
  private container = document.createElement("div");
  private root = createRoot(document.createElement("div"));
  private sources: Source[] = [];
  private current?: Source;
  private deviceId = 0;
  private language?: string;
  private attached = false;
  private popup = false;
  private disposed = false;
  private lastHostFile?: string;

  constructor(private api: PluginAPI) {
    this.container.className = "audio-score-container";
    this.language = api.language;
  }

  Sidebar = ({ language, fileId, filePath, fileName, fileContent }: SidebarProps) => {
    const slot = React.useRef<HTMLDivElement>(null);
    React.useLayoutEffect(() => {
      slot.current!.appendChild(this.container);
      this.popup = false;
      this.attached = true;
      setState({ sidebarVisible: true });
      return () => {
        this.container.remove();
        this.attached = false;
        setState({ sidebarVisible: false });
        this.render();
      };
    }, []);
    React.useLayoutEffect(() => {
      this.language = language ?? this.api.language;
      const id = filePath ?? fileId;
      const path = filePath || fileName;
      if (id && path && supportedFile(path)) {
        const changed = this.lastHostFile !== id;
        const previous = this.sources.find(source => source.fileId === id);
        if (changed || previous) {
          const source = this.hostSource({ id, name: path });
          if (scoreExtension.test(path)) source.fileContent = fileContent;
          if (changed) this.current = source;
        }
      }
      this.lastHostFile = id;
      this.render();
    }, [language, fileId, filePath, fileName, fileContent]);
    return <div className="audio-score-sidebar-slot" ref={slot} />;
  };

  private hostSource(file: SourceFile) {
    let source = this.sources.find(item => item.fileId === file.id);
    if (!source) {
      source = { key: "host:" + file.id, fileId: file.id, fileName: file.name };
      this.sources.push(source);
    }
    source.fileName = file.name;
    source.mimeType = file.mimeType ?? source.mimeType;
    return source;
  }

  private select = (source: Source) => {
    this.current = source;
    this.render();
    if (source.fileId) this.api.selectFile?.(source.fileId, source.fileName, source.mimeType || audioType(source.fileName));
  };

  open(file: SourceFile) {
    // The Desktop file menu can be invoked while another sidebar is open.
    this.popup = !this.attached && !scoreExtension.test(file.name);
    this.select(this.hostSource(file));
  }

  private close(source: Source) {
    const index = this.sources.indexOf(source);
    this.sources.splice(index, 1);
    if (this.current === source) this.current = this.sources[index] ?? this.sources[index - 1];
    this.render();
  }

  private attachPopup = (slot: HTMLDivElement | null) => {
    if (slot) slot.appendChild(this.container);
  };

  private render() {
    if (this.disposed) return;
    const i = t(this.language);
    const visible = this.attached || this.popup;
    if (!this.current) setState({ score: null, chordAnnotations: [], exportBase: "", scoreSource: undefined });
    const panel = <div className="audio-score-panel">
      {visible && <Picker i={i} api={this.api}
        choose={file => this.open(file)}
        device={file => {
          const source = { key: "device:" + ++this.deviceId, fileName: file.name, localFile: file };
          this.sources.push(source);
          this.select(source);
        }} />}
      {visible && this.sources.length > 0 && <div className="audio-score-sources">
        {this.sources.map(source => <div className="audio-score-source-header" key={source.key}>
          <button className="audio-score-source-name" title={source.fileName}
            aria-pressed={source === this.current} onClick={() => this.select(source)}>{source.fileName}</button>
          <button className="audio-score-btn audio-score-btn-sm" aria-label={i.close + " " + source.fileName}
            onClick={() => this.close(source)}>×</button>
        </div>)}
      </div>}
      {this.sources.map(({ key, ...source }) =>
        <ScorePanel key={key} {...source} api={this.api} language={this.language}
          selected={this.current?.key === key} visible={visible} />)}
    </div>;
    this.root.render(<>
      {createPortal(panel, this.container)}
      {this.popup && <Dialog i={i} title={i.pluginName} close={() => {
        this.popup = false;
        this.render();
      }}>
        <div ref={this.attachPopup} />
      </Dialog>}
    </>);
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    getState().playback?.handle.stop();
    this.root.unmount();
    this.container.remove();
    this.sources = [];
    this.current = undefined;
    setState({ score: null, chordAnnotations: [], exportBase: "", scoreSource: undefined, sidebarVisible: false });
  }
}

function Picker({ i, api, choose, device }: {
  i: Translations; api: PluginAPI; choose(file: SourceFile): void; device(file: File): void;
}) {
  const [modal, setModal] = React.useState<"guide" | "files" | null>(null);
  const input = React.useRef<HTMLInputElement>(null);
  const close = () => setModal(null);
  const label = isDesktop ? i.loadFromWorkspace : i.loadFromDrive;
  return <>
    <div className="audio-score-header">
      <h2>{i.pluginName}</h2>
      <button className="audio-score-btn audio-score-btn-sm" onClick={() => setModal("guide")}>{i.guide}</button>
    </div>
    <div className="audio-score-input-section"
      onDragOver={e => { e.preventDefault(); e.stopPropagation(); }}
      onDrop={e => {
        e.preventDefault();
        e.stopPropagation();
        const file = e.dataTransfer.files[0];
        if (file) device(file);
      }}>
      {(api.drive.searchFiles || api.drive.listFiles) &&
        <button className="audio-score-btn mod-cta audio-score-load-btn" onClick={() => setModal("files")}>
          {label}
        </button>}
      <input ref={input} type="file" hidden accept="audio/*,.mid,.midi,.audioscore"
        onChange={e => {
          const file = e.currentTarget.files?.[0];
          if (file) device(file);
          e.currentTarget.value = "";
        }} />
      <button className="audio-score-btn audio-score-load-btn" onClick={() => input.current?.click()}>
        {i.loadFile}
      </button>
      <p className="audio-score-hint">{i.orDragDrop}</p>
    </div>
    {modal === "guide" && <Guide i={i} close={close} />}
    {modal === "files" && <Dialog i={i} title={label} close={close} wide>
      <FileSearch i={i} drive={api.drive} choose={file => { close(); choose(file); }} />
    </Dialog>}
  </>;
}

function FileSearch({ i, drive, choose }: {
  i: Translations; drive: PluginAPI["drive"]; choose(file: SourceFile): void;
}) {
  const [files, setFiles] = React.useState<SourceFile[]>();
  const [error, setError] = React.useState("");
  const [query, setQuery] = React.useState("");
  React.useEffect(() => {
    let cancelled = false;
    const request = drive.searchFiles ? drive.searchFiles("") : drive.listFiles!();
    void request.then(items => {
      if (cancelled) return;
      setFiles(items.filter((item): item is SourceFile => !!item.id && supportedFile(item.name))
        .sort((a, b) => a.name.localeCompare(b.name)));
    }).catch(err => { if (!cancelled) setError(String(err)); });
    return () => { cancelled = true; };
  }, [drive]);
  const terms = query.trim().toLowerCase().split(/\s+/);
  const results = files?.filter(file => terms.every(word => file.name.toLowerCase().includes(word)));
  return <div className="audio-score-search">
    <input type="search" className="audio-score-input" placeholder={i.search} aria-label={i.search}
      value={query} onChange={event => setQuery(event.currentTarget.value)} />
    <div className="audio-score-results">
      {error || (!results ? i.loading : results.length === 0 ? i.noFiles : results.map(file =>
        <button key={file.id} className="audio-score-btn" onClick={() => choose(file)}>{file.name}</button>))}
    </div>
  </div>;
}

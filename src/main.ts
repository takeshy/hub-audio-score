/**
 * Audio Score - Audio to Sheet Music Plugin for kiokuflow
 *
 * Analyzes audio files using ML-based pitch detection and
 * renders detected notes as sheet music on a canvas staff.
 */

import { ScoreWorkspace } from "./ui/Workspace";
import type { PluginAPI as ScoreAPI } from "./ui/ScorePanel";
import { SettingsPanel } from "./ui/SettingsPanel";
import { MainView } from "./ui/MainView";
import { adaptPluginAPI, audioScoreMainViewLocation, supportedFile } from "./host";
import { t } from "./i18n";

interface FileTarget {
  scope: string;
  path: string;
  isDirectory: boolean;
}

interface PluginAPI extends ScoreAPI {
  registerView(view: {
    id: string;
    name: string;
    icon?: string;
    location: "sidebar" | "main";
    extensions?: string[];
    component: unknown;
  }): void;
  registerSettingsTab(tab: {
    component: unknown;
  }): void;
  fileTree?: {
    registerContextMenuItem(action: {
      id: string;
      label: string;
      when(target: FileTarget): boolean;
      onClick(target: FileTarget): void;
    }): () => void;
  };
}

class AudioScorePlugin {
  private workspace?: ScoreWorkspace;
  private removeAction?: () => void;

  onload(hostAPI: PluginAPI): void {
    const api = adaptPluginAPI(hostAPI);
    const workspace = this.workspace = new ScoreWorkspace(api);
    this.removeAction = api.fileTree?.registerContextMenuItem?.({
      id: "audio-score-open",
      label: t(api.language).openInScore,
      when: file => file.scope === "workspace" && !file.isDirectory && supportedFile(file.path),
      onClick: file => workspace.open({ id: file.path, name: file.path }),
    });
    api.registerView({
      id: "audio-score",
      name: "Audio Score",
      location: "sidebar",
      component: workspace.Sidebar,
    });

    api.registerView({
      id: "audio-score-main",
      name: "Audio Score",
      location: audioScoreMainViewLocation,
      extensions: [".audioscore", ".mid", ".midi"],
      component: MainView,
    });

    api.registerSettingsTab({
      component: SettingsPanel,
    });
  }

  onunload(): void {
    this.removeAction?.();
    this.workspace?.dispose();
    this.workspace = undefined;
  }
}

module.exports = AudioScorePlugin;

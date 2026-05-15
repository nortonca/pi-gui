import { useEffect, useState } from "react";
import type { RuntimeSnapshot } from "@pi-gui/session-driver/runtime-types";
import type { ModelSettingsScopeMode } from "./desktop-state";
import type { RuntimeDiagnostics } from "./ipc";
import { SettingsGroup, SettingsInfoRow, SettingsRow } from "./settings-utils";

interface SettingsGeneralSectionProps {
  readonly runtime?: RuntimeSnapshot;
  readonly runtimeDiagnostics?: RuntimeDiagnostics;
  readonly modelSettingsScopeMode: ModelSettingsScopeMode;
  readonly integratedTerminalShell: string;
  readonly onSetModelSettingsScopeMode: (mode: ModelSettingsScopeMode) => void;
  readonly onSetIntegratedTerminalShell: (shellPath: string) => void;
  readonly onToggleSkillCommands: (enabled: boolean) => void;
  readonly onRevealRuntimeFolder: () => void;
  readonly onImportExternalRuntimeSettings: () => void;
}

export function SettingsGeneralSection({
  runtime,
  runtimeDiagnostics,
  modelSettingsScopeMode,
  integratedTerminalShell,
  onSetModelSettingsScopeMode,
  onSetIntegratedTerminalShell,
  onToggleSkillCommands,
  onRevealRuntimeFolder,
  onImportExternalRuntimeSettings,
}: SettingsGeneralSectionProps) {
  const connectedCount = runtime?.providers.filter((p) => p.hasAuth).length ?? 0;
  const [terminalShellDraft, setTerminalShellDraft] = useState(integratedTerminalShell);

  useEffect(() => {
    setTerminalShellDraft(integratedTerminalShell);
  }, [integratedTerminalShell]);

  const commitTerminalShellDraft = () => {
    if (terminalShellDraft !== integratedTerminalShell) {
      onSetIntegratedTerminalShell(terminalShellDraft);
    }
  };

  return (
    <>
      <SettingsGroup title="General">
        <SettingsInfoRow
          label="Connected providers"
          value={connectedCount > 0 ? String(connectedCount) : "None"}
        />
        <SettingsInfoRow label="Discovered skills" value={String(runtime?.skills.length ?? 0)} />
        <SettingsRow title="Model settings scope" description="Choose whether model defaults apply everywhere or per repo.">
          <div className="settings-pill-row">
            <button
              className={`settings-pill${modelSettingsScopeMode === "app-global" ? " settings-pill--active" : ""}`}
              type="button"
              aria-pressed={modelSettingsScopeMode === "app-global"}
              onClick={() => onSetModelSettingsScopeMode("app-global")}
            >
              App global
            </button>
            <button
              className={`settings-pill${modelSettingsScopeMode === "per-repo" ? " settings-pill--active" : ""}`}
              type="button"
              aria-pressed={modelSettingsScopeMode === "per-repo"}
              onClick={() => onSetModelSettingsScopeMode("per-repo")}
            >
              Per repo
            </button>
          </div>
        </SettingsRow>
        <SettingsRow title="Enable skill slash commands" description="Keep skill slash commands available in the composer.">
          <input
            aria-label="Enable skill slash commands"
            checked={runtime?.settings.enableSkillCommands ?? true}
            type="checkbox"
            onChange={(event) => onToggleSkillCommands(event.target.checked)}
          />
        </SettingsRow>
        <SettingsRow title="Shell of integrated terminal" description="Leave blank to use your default login shell.">
          <input
            aria-label="Shell of integrated terminal"
            className="settings-text-input"
            placeholder="/bin/zsh"
            spellCheck={false}
            type="text"
            value={terminalShellDraft}
            onBlur={commitTerminalShellDraft}
            onChange={(event) => setTerminalShellDraft(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.currentTarget.blur();
              }
            }}
          />
        </SettingsRow>
      </SettingsGroup>

      <SettingsGroup title="Bundled runtime" description="pi-gui owns this Pi runtime state inside app data.">
        <SettingsInfoRow label="Runtime directory" value={runtimeDiagnostics?.runtimeDir ?? "Loading"} />
        <SettingsInfoRow label="Pi runtime version" value={runtimeDiagnostics?.piRuntimeVersion ?? "Loading"} />
        <SettingsInfoRow label="Auth file" value={runtimeDiagnostics?.authFile ?? "Loading"} />
        <SettingsInfoRow label="Settings file" value={runtimeDiagnostics?.settingsFile ?? "Loading"} />
        <SettingsInfoRow label="Session directory" value={runtimeDiagnostics?.sessionDir ?? "Loading"} />
        <SettingsRow title="Runtime folder" description="Reveal the app-owned runtime files in Finder.">
          <button className="button button--secondary" type="button" onClick={onRevealRuntimeFolder}>
            Reveal
          </button>
        </SettingsRow>
        <SettingsRow
          title="Import Pi CLI settings"
          description={
            runtimeDiagnostics?.importCandidateAvailable
              ? `Copy auth.json, settings.json, and models.json from ${runtimeDiagnostics.importCandidatePath}.`
              : "No standalone Pi CLI settings folder was found."
          }
        >
          <button
            className="button button--secondary"
            disabled={!runtimeDiagnostics?.importCandidateAvailable}
            type="button"
            onClick={onImportExternalRuntimeSettings}
          >
            Import
          </button>
        </SettingsRow>
      </SettingsGroup>

      <SettingsGroup title="Shortcuts">
        <SettingsInfoRow label="New thread" value="Cmd+Shift+O" />
        <SettingsInfoRow label="Open settings" value="Cmd+," />
        <SettingsInfoRow label="Toggle terminal" value="Cmd+J" />
        <SettingsInfoRow label="New terminal tab" value="Cmd+T" />
        <SettingsInfoRow label="Send message" value="Enter" />
        <SettingsInfoRow label="New line" value="Shift+Enter" />
      </SettingsGroup>
    </>
  );
}

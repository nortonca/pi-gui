import type { MouseEvent as ReactMouseEvent } from "react";
import type { AppView, SessionRecord, WorkspaceRecord, WorktreeRecord } from "./desktop-state";
import { DiffIcon, FolderIcon, TerminalIcon } from "./icons";
import { getDesktopShortcutLabel, type PiDesktopApi } from "./ipc";
import type { WorkspaceMenuState } from "./hooks/use-workspace-menu";
import { SidebarToggleButton } from "./sidebar-toggle-button";

interface TopbarProps {
  readonly activeView: AppView;
  readonly rootWorkspace: WorkspaceRecord | undefined;
  readonly selectedWorkspace: WorkspaceRecord | undefined;
  readonly selectedSession: SessionRecord | undefined;
  readonly selectedSessionTitle: string | undefined;
  readonly selectedWorktree: WorktreeRecord | undefined;
  readonly activeWorktrees: readonly WorktreeRecord[];
  readonly workspaces: readonly WorkspaceRecord[];
  readonly wsMenu: WorkspaceMenuState;
  readonly sidebarCollapsed: boolean;
  readonly sidebarToggleShortcutLabel: string;
  readonly onToggleSidebar: () => void;
  readonly onOpenWorkspacePicker: () => void;
  readonly api: PiDesktopApi;
  readonly terminalAvailable: boolean;
  readonly terminalVisible: boolean;
  readonly onToggleTerminal: () => void;
  readonly showDiffPanel: boolean;
  readonly onToggleDiffPanel: () => void;
}

export function Topbar(props: TopbarProps) {
  const {
    activeView,
    rootWorkspace,
    selectedWorkspace,
    selectedSession,
    selectedSessionTitle,
    selectedWorktree,
    activeWorktrees,
    workspaces,
    wsMenu,
    sidebarCollapsed,
    sidebarToggleShortcutLabel,
    onToggleSidebar,
    onOpenWorkspacePicker,
    api,
    terminalAvailable,
    terminalVisible,
    onToggleTerminal,
    showDiffPanel,
    onToggleDiffPanel,
  } = props;
  const terminalShortcut = getDesktopShortcutLabel(api.platform, "J");
  const diffShortcut = getDesktopShortcutLabel(api.platform, "D");

  const handleDoubleClick = (event: ReactMouseEvent<HTMLElement>) => {
    const target = event.target;
    if (!(target instanceof HTMLElement)) {
      return;
    }

    if (target.closest(".topbar__actions")) {
      return;
    }

    void api.toggleWindowMaximize();
  };

  return (
    <header className="topbar" data-testid="topbar" onDoubleClick={handleDoubleClick}>
      <div className="topbar__left">
        <div className="topbar__traffic-gutter" aria-hidden="true" />
        {sidebarCollapsed ? (
          <SidebarToggleButton
            collapsed={true}
            shortcutLabel={sidebarToggleShortcutLabel}
            onToggle={onToggleSidebar}
          />
        ) : null}
      </div>

      <div className="topbar__center">
        <div className="topbar__title">
          <span className="topbar__label">[workspace]</span>
          <span className="topbar__workspace">
            {rootWorkspace ? rootWorkspace.name : "Open a folder to begin"}
          </span>
          {selectedWorkspace && activeView === "threads" ? (
            <>
              <span className="topbar__separator">/</span>
              <div className="environment-picker" ref={wsMenu.environmentMenuRef}>
                <button
                  aria-expanded={wsMenu.environmentMenuOpen}
                  aria-haspopup="menu"
                  className="environment-picker__button"
                  type="button"
                  onClick={() => wsMenu.setEnvironmentMenuOpen((current) => !current)}
                >
                  {selectedWorkspace.kind === "worktree" ? selectedWorktree?.name ?? selectedWorkspace.name : "Local"}
                </button>
                {wsMenu.environmentMenuOpen && rootWorkspace ? (
                  <div className="workspace-menu environment-picker__menu">
                    <button
                      className="workspace-menu__item"
                      type="button"
                      onClick={() => wsMenu.selectWorkspace(rootWorkspace.id)}
                    >
                      Local
                    </button>
                    {activeWorktrees.map((worktree) => {
                      const linkedWorkspace = workspaces.find(
                        (workspace) => workspace.id === worktree.linkedWorkspaceId,
                      );
                      const worktreeSelectable = Boolean(linkedWorkspace) && worktree.status === "ready";
                      return (
                        <button
                          className="workspace-menu__item"
                          key={worktree.id}
                          type="button"
                          disabled={!worktreeSelectable}
                          onClick={() => {
                            if (worktreeSelectable && linkedWorkspace) {
                              wsMenu.selectWorkspace(linkedWorkspace.id);
                            }
                          }}
                        >
                          {worktree.name}
                          {!worktreeSelectable ? ` (${worktree.status !== "ready" ? worktree.status : "unavailable"})` : ""}
                        </button>
                      );
                    })}
                  </div>
                ) : null}
              </div>
            </>
          ) : null}
          {selectedWorkspace && activeView === "threads" && selectedSession ? (
            <>
              <span className="topbar__separator">/</span>
              <span className="topbar__session">{selectedSessionTitle ?? selectedSession.title}</span>
            </>
          ) : activeView === "new-thread" && rootWorkspace ? (
            <>
              <span className="topbar__separator">/</span>
              <span className="topbar__session">New thread</span>
            </>
          ) : null}
        </div>
      </div>

      <div className="topbar__actions" aria-label="[status] controls">
        <span className="topbar__status-label">[status]</span>
        <div className="shortcut-tooltip-wrap topbar__tooltip-wrap">
          <button
            aria-label="Toggle terminal"
            className={`icon-button topbar__icon ${terminalVisible ? "icon-button--active" : ""}`}
            type="button"
            disabled={!terminalAvailable}
            onClick={onToggleTerminal}
          >
            <TerminalIcon />
          </button>
          <span className="shortcut-tooltip topbar__tooltip" role="tooltip">
            <span>Toggle terminal</span>
            <kbd>{terminalShortcut}</kbd>
          </span>
        </div>
        <div className="shortcut-tooltip-wrap topbar__tooltip-wrap">
          <button
            aria-label="Toggle changes"
            className={`icon-button topbar__icon ${showDiffPanel ? "icon-button--active" : ""}`}
            type="button"
            onClick={onToggleDiffPanel}
          >
            <DiffIcon />
          </button>
          <span className="shortcut-tooltip topbar__tooltip" role="tooltip">
            <span>Toggle changes</span>
            <kbd>{diffShortcut}</kbd>
          </span>
        </div>
        <button
          aria-label="Add folder"
          className="icon-button topbar__icon"
          type="button"
          onClick={onOpenWorkspacePicker}
        >
          <FolderIcon />
        </button>
      </div>
    </header>
  );
}

import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { FileIcon, FolderIcon, PlusIcon, RefreshIcon } from "./icons";
import type {
  FilePickerEntry,
  FilePickerMode,
  FilePickerRoot,
  PiDesktopApi,
} from "./ipc";

const ROW_HEIGHT = 36;
const OVERSCAN = 8;

interface FilePickerModalProps {
  readonly api: PiDesktopApi;
  readonly mode: FilePickerMode;
  readonly title: string;
  readonly confirmLabel: string;
  readonly initialPath?: string;
  readonly onCancel: () => void;
  readonly onConfirm: (paths: readonly string[]) => void;
}

export function FilePickerModal({
  api,
  mode,
  title,
  confirmLabel,
  initialPath,
  onCancel,
  onConfirm,
}: FilePickerModalProps) {
  const [roots, setRoots] = useState<readonly FilePickerRoot[]>([]);
  const [currentPath, setCurrentPath] = useState(initialPath || "");
  const [pathDraft, setPathDraft] = useState(initialPath || "");
  const [entries, setEntries] = useState<readonly FilePickerEntry[]>([]);
  const [selectedPaths, setSelectedPaths] = useState<ReadonlySet<string>>(() => new Set());
  const [activeIndex, setActiveIndex] = useState(0);
  const [query, setQuery] = useState("");
  const [showHidden, setShowHidden] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | undefined>();
  const [scrollTop, setScrollTop] = useState(0);
  const [creatingFolder, setCreatingFolder] = useState(false);
  const [newFolderName, setNewFolderName] = useState("");
  const pathInputRef = useRef<HTMLInputElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);

  const canSelectFolders = mode === "openFolder" || mode === "openFileOrFolder";
  const canSelectFiles = mode === "openFile" || mode === "openFiles" || mode === "openFileOrFolder";
  const multiple = mode === "openFiles";

  const loadDirectory = useCallback(async (nextPath: string) => {
    setLoading(true);
    setError(undefined);
    const listing = await api.filePickerListDirectory(nextPath, { showHidden });
    setCurrentPath(listing.path);
    setPathDraft(listing.path);
    setEntries(listing.entries);
    setActiveIndex(0);
    setScrollTop(0);
    setLoading(false);
    setError(listing.error);
  }, [api, showHidden]);

  useEffect(() => {
    let active = true;
    void api.filePickerGetRoots().then((nextRoots) => {
      if (!active) return;
      setRoots(nextRoots);
      const startPath = initialPath || nextRoots.find((root) => root.kind === "home")?.path || nextRoots[0]?.path || "/";
      void loadDirectory(startPath);
    });
    return () => {
      active = false;
    };
  }, [api, initialPath, loadDirectory]);

  useEffect(() => {
    if (currentPath) {
      void loadDirectory(currentPath);
    }
  }, [showHidden]);

  const filteredEntries = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    if (!normalized) {
      return entries;
    }
    return entries.filter((entry) => entry.name.toLowerCase().includes(normalized));
  }, [entries, query]);

  const selectedEntries = useMemo(
    () => filteredEntries.filter((entry) => selectedPaths.has(entry.path)),
    [filteredEntries, selectedPaths],
  );

  const activeEntry = filteredEntries[Math.min(activeIndex, Math.max(0, filteredEntries.length - 1))];
  const selectionPaths = selectedEntries.map((entry) => entry.path);
  const folderSelection = canSelectFolders && selectedPaths.has(currentPath) ? [currentPath] : [];
  const confirmPaths = selectionPaths.length > 0 ? selectionPaths : folderSelection;
  const canConfirm = confirmPaths.length > 0 || (mode === "openFolder" && Boolean(currentPath));

  const startIndex = Math.max(0, Math.floor(scrollTop / ROW_HEIGHT) - OVERSCAN);
  const visibleCount = Math.ceil(390 / ROW_HEIGHT) + OVERSCAN * 2;
  const visibleEntries = filteredEntries.slice(startIndex, startIndex + visibleCount);
  const topPadding = startIndex * ROW_HEIGHT;
  const bottomPadding = Math.max(0, (filteredEntries.length - startIndex - visibleEntries.length) * ROW_HEIGHT);

  function isSelectable(entry: FilePickerEntry): boolean {
    return (entry.kind === "directory" && canSelectFolders) || (entry.kind === "file" && canSelectFiles);
  }

  function selectEntry(entry: FilePickerEntry) {
    if (!isSelectable(entry)) {
      if (entry.kind === "directory") {
        void loadDirectory(entry.path);
      }
      return;
    }
    setSelectedPaths((current) => {
      const next = new Set(multiple ? current : []);
      if (multiple && next.has(entry.path)) {
        next.delete(entry.path);
      } else {
        next.add(entry.path);
      }
      return next;
    });
  }

  function activateEntry(entry: FilePickerEntry) {
    if (entry.kind === "directory" && mode !== "openFolder") {
      void loadDirectory(entry.path);
      return;
    }
    if (isSelectable(entry)) {
      onConfirm([entry.path]);
    }
  }

  async function submitPathDraft() {
    const resolved = await api.filePickerResolvePath(pathDraft);
    if (!resolved.path || !resolved.exists || !resolved.kind) {
      setError(resolved.error ?? "Path does not exist");
      return;
    }
    if (resolved.kind === "directory") {
      if (canSelectFolders && mode === "openFolder") {
        setSelectedPaths(new Set([resolved.path]));
      }
      await loadDirectory(resolved.path);
      return;
    }
    if (canSelectFiles) {
      onConfirm([resolved.path]);
    } else {
      setError("Select a folder");
    }
  }

  async function createFolder() {
    const resolved = await api.filePickerCreateDirectory(currentPath, newFolderName);
    if (!resolved.path || !resolved.exists || resolved.kind !== "directory") {
      setError(resolved.error ?? "Could not create folder");
      return;
    }
    setCreatingFolder(false);
    setNewFolderName("");
    setSelectedPaths(new Set([resolved.path]));
    await loadDirectory(currentPath);
  }

  function confirmSelection() {
    if (confirmPaths.length > 0) {
      onConfirm(confirmPaths);
      return;
    }
    if (mode === "openFolder" && currentPath) {
      onConfirm([currentPath]);
    }
  }

  function handleKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === "Escape") {
      event.preventDefault();
      onCancel();
      return;
    }
    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "l") {
      event.preventDefault();
      pathInputRef.current?.focus();
      pathInputRef.current?.select();
      return;
    }
    if ((event.metaKey || event.ctrlKey) && event.key === "ArrowUp") {
      event.preventDefault();
      const parentPath = parentOf(currentPath);
      if (parentPath) void loadDirectory(parentPath);
      return;
    }
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActiveIndex((index) => Math.min(filteredEntries.length - 1, index + 1));
      return;
    }
    if (event.key === "ArrowUp") {
      event.preventDefault();
      setActiveIndex((index) => Math.max(0, index - 1));
      return;
    }
    if (event.key === "Enter" && document.activeElement !== pathInputRef.current) {
      event.preventDefault();
      if (activeEntry) {
        if (activeEntry.kind === "directory" && !isSelectable(activeEntry)) {
          void loadDirectory(activeEntry.path);
        } else {
          selectEntry(activeEntry);
        }
      } else {
        confirmSelection();
      }
    }
  }

  return (
    <div className="modal-backdrop file-picker-backdrop" role="presentation">
      <div
        aria-label={title}
        aria-modal="true"
        className="file-picker"
        data-testid="file-picker-modal"
        role="dialog"
        tabIndex={-1}
        onKeyDown={handleKeyDown}
      >
        <header className="file-picker__header">
          <div>
            <div className="file-picker__eyebrow">Filesystem</div>
            <h2>{title}</h2>
          </div>
          <button className="icon-button" type="button" aria-label="Close picker" onClick={onCancel}>
            X
          </button>
        </header>

        <div className="file-picker__body">
          <aside className="file-picker__roots" aria-label="Locations">
            {roots.map((root) => (
              <button
                className={`file-picker__root ${currentPath === root.path ? "file-picker__root--active" : ""}`}
                key={root.id}
                type="button"
                onClick={() => void loadDirectory(root.path)}
              >
                <FolderIcon />
                <span>{root.label}</span>
              </button>
            ))}
          </aside>

          <section className="file-picker__main">
            <div className="file-picker__toolbar">
              <button className="button button--secondary" type="button" onClick={() => parentOf(currentPath) && void loadDirectory(parentOf(currentPath) as string)}>
                Up
              </button>
              <button className="button button--secondary" type="button" onClick={() => void loadDirectory(currentPath)}>
                <RefreshIcon />
                Refresh
              </button>
              <button className="button button--secondary" type="button" onClick={() => setCreatingFolder(true)}>
                <PlusIcon />
                Folder
              </button>
              <label className="file-picker__toggle">
                <input checked={showHidden} type="checkbox" onChange={(event) => setShowHidden(event.target.checked)} />
                <span>Hidden</span>
              </label>
            </div>

            <form className="file-picker__path" onSubmit={(event) => { event.preventDefault(); void submitPathDraft(); }}>
              <input
                ref={pathInputRef}
                aria-label="Path"
                value={pathDraft}
                onChange={(event) => setPathDraft(event.target.value)}
              />
              <button className="button button--secondary" type="submit">Go</button>
            </form>

            <div className="file-picker__breadcrumbs" aria-label="Breadcrumbs">
              {buildBreadcrumbs(currentPath).map((crumb) => (
                <button key={crumb.path} type="button" onClick={() => void loadDirectory(crumb.path)}>
                  {crumb.label}
                </button>
              ))}
            </div>

            {creatingFolder ? (
              <form className="file-picker__create" onSubmit={(event) => { event.preventDefault(); void createFolder(); }}>
                <input
                  autoFocus
                  aria-label="New folder name"
                  placeholder="New folder name"
                  value={newFolderName}
                  onChange={(event) => setNewFolderName(event.target.value)}
                />
                <button className="button button--primary" type="submit">Create</button>
                <button className="button button--secondary" type="button" onClick={() => setCreatingFolder(false)}>Cancel</button>
              </form>
            ) : null}

            <input
              ref={searchInputRef}
              aria-label="Search current folder"
              className="file-picker__search"
              placeholder="Search current folder"
              value={query}
              onChange={(event) => {
                setQuery(event.target.value);
                setActiveIndex(0);
              }}
            />

            {error ? <div className="file-picker__error">{error}</div> : null}

            <div
              ref={listRef}
              className="file-picker__list"
              role="listbox"
              onScroll={(event) => setScrollTop(event.currentTarget.scrollTop)}
            >
              {loading ? <div className="file-picker__status">Loading...</div> : null}
              <div style={{ height: topPadding }} />
              {visibleEntries.map((entry, offset) => {
                const absoluteIndex = startIndex + offset;
                const selectable = isSelectable(entry);
                const selected = selectedPaths.has(entry.path);
                return (
                  <button
                    aria-selected={selected}
                    className={`file-picker__row ${absoluteIndex === activeIndex ? "file-picker__row--active" : ""} ${selected ? "file-picker__row--selected" : ""}`}
                    disabled={Boolean(entry.error)}
                    key={entry.path}
                    role="option"
                    type="button"
                    onClick={() => {
                      setActiveIndex(absoluteIndex);
                      selectEntry(entry);
                    }}
                    onDoubleClick={() => activateEntry(entry)}
                  >
                    {entry.kind === "directory" ? <FolderIcon /> : <FileIcon />}
                    <span className="file-picker__name">{entry.name}</span>
                    <span className="file-picker__meta">{entry.error ?? (selectable ? "" : "Open")}</span>
                  </button>
                );
              })}
              <div style={{ height: bottomPadding }} />
              {!loading && filteredEntries.length === 0 ? <div className="file-picker__status">No items</div> : null}
            </div>
          </section>
        </div>

        <footer className="file-picker__footer">
          <span>{confirmPaths[0] ?? (mode === "openFolder" ? currentPath : "No selection")}</span>
          <div>
            <button className="button button--secondary" type="button" onClick={onCancel}>Cancel</button>
            <button className="button button--primary" type="button" disabled={!canConfirm} onClick={confirmSelection}>
              {confirmLabel}
            </button>
          </div>
        </footer>
      </div>
    </div>
  );
}

function parentOf(inputPath: string): string | undefined {
  if (!inputPath || inputPath === "/") {
    return undefined;
  }
  const normalized = inputPath.replace(/\/+$/, "");
  const index = normalized.lastIndexOf("/");
  return index <= 0 ? "/" : normalized.slice(0, index);
}

function buildBreadcrumbs(inputPath: string): Array<{ readonly label: string; readonly path: string }> {
  if (!inputPath) {
    return [];
  }
  const parts = inputPath.split("/").filter(Boolean);
  const crumbs = [{ label: "/", path: "/" }];
  let cursor = "";
  for (const part of parts) {
    cursor += `/${part}`;
    crumbs.push({ label: part, path: cursor });
  }
  return crumbs;
}

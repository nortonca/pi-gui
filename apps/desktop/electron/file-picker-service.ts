import { mkdir, readdir, realpath, stat, lstat } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import type {
  FilePickerDirectoryListing,
  FilePickerEntry,
  FilePickerEntryKind,
  FilePickerListOptions,
  FilePickerResolvedPath,
  FilePickerRoot,
} from "../src/ipc";

const DIRECTORY_CACHE_TTL_MS = 4_000;
const DIRECTORY_CACHE_LIMIT = 80;

const directoryCache = new Map<string, { readonly timestamp: number; readonly listing: FilePickerDirectoryListing }>();

function expandHome(inputPath: string): string {
  const trimmed = inputPath.trim();
  if (trimmed === "~") {
    return os.homedir();
  }
  if (trimmed.startsWith("~/")) {
    return path.join(os.homedir(), trimmed.slice(2));
  }
  return trimmed;
}

function normalizeInputPath(inputPath: string): string {
  const expanded = expandHome(inputPath);
  return path.isAbsolute(expanded) ? path.normalize(expanded) : path.resolve(os.homedir(), expanded);
}

function kindFromStats(stats: Awaited<ReturnType<typeof stat>>): FilePickerEntryKind {
  if (stats.isDirectory()) {
    return "directory";
  }
  if (stats.isFile()) {
    return "file";
  }
  return "other";
}

function errorMessage(error: unknown): string {
  if (error && typeof error === "object" && "code" in error && typeof error.code === "string") {
    if (error.code === "EACCES" || error.code === "EPERM") {
      return "Permission denied";
    }
    if (error.code === "ENOENT") {
      return "Path no longer exists";
    }
    if (error.code === "ENOTDIR") {
      return "Not a folder";
    }
  }
  return error instanceof Error ? error.message : "Unable to read path";
}

function cacheKey(directoryPath: string, options: FilePickerListOptions | undefined): string {
  return `${directoryPath}\0${options?.showHidden ? "hidden" : "visible"}`;
}

function rememberListing(key: string, listing: FilePickerDirectoryListing): FilePickerDirectoryListing {
  directoryCache.set(key, { timestamp: Date.now(), listing });
  if (directoryCache.size > DIRECTORY_CACHE_LIMIT) {
    const firstKey = directoryCache.keys().next().value;
    if (firstKey) {
      directoryCache.delete(firstKey);
    }
  }
  return listing;
}

export async function filePickerResolvePath(inputPath: string): Promise<FilePickerResolvedPath> {
  const normalized = normalizeInputPath(inputPath);
  try {
    const linkStats = await lstat(normalized);
    const symlink = linkStats.isSymbolicLink();
    const targetStats = symlink ? await stat(normalized) : linkStats;
    return {
      input: inputPath,
      path: normalized,
      realPath: symlink ? await realpath(normalized).catch(() => undefined) : normalized,
      kind: kindFromStats(targetStats),
      exists: true,
      hidden: path.basename(normalized).startsWith("."),
      symlink,
    };
  } catch (error) {
    return {
      input: inputPath,
      path: normalized,
      exists: false,
      error: errorMessage(error),
    };
  }
}

export async function filePickerListDirectory(
  directoryPath: string,
  options?: FilePickerListOptions,
): Promise<FilePickerDirectoryListing> {
  const normalized = normalizeInputPath(directoryPath);
  const key = cacheKey(normalized, options);
  const cached = directoryCache.get(key);
  if (cached && Date.now() - cached.timestamp < DIRECTORY_CACHE_TTL_MS) {
    return cached.listing;
  }

  try {
    const directoryStats = await stat(normalized);
    if (!directoryStats.isDirectory()) {
      return rememberListing(key, { path: normalized, parentPath: path.dirname(normalized), entries: [], error: "Not a folder" });
    }

    const dirents = await readdir(normalized, { withFileTypes: true });
    const visibleDirents = options?.showHidden ? dirents : dirents.filter((entry) => !entry.name.startsWith("."));
    const entries = await Promise.all(
      visibleDirents.map(async (dirent): Promise<FilePickerEntry> => {
        const entryPath = path.join(normalized, dirent.name);
        const hidden = dirent.name.startsWith(".");
        const symlink = dirent.isSymbolicLink();
        try {
          const entryStats = symlink ? await stat(entryPath) : await lstat(entryPath);
          return {
            name: dirent.name,
            path: entryPath,
            kind: kindFromStats(entryStats),
            sizeBytes: entryStats.isFile() ? entryStats.size : undefined,
            modifiedAt: entryStats.mtime.toISOString(),
            hidden,
            symlink,
          };
        } catch (error) {
          return {
            name: dirent.name,
            path: entryPath,
            kind: dirent.isDirectory() ? "directory" : dirent.isFile() ? "file" : "other",
            hidden,
            symlink,
            error: errorMessage(error),
          };
        }
      }),
    );

    const sorted = entries.sort((left, right) => {
      if (left.kind === "directory" && right.kind !== "directory") return -1;
      if (left.kind !== "directory" && right.kind === "directory") return 1;
      return left.name.localeCompare(right.name, undefined, { sensitivity: "base", numeric: true });
    });

    return rememberListing(key, {
      path: normalized,
      parentPath: path.dirname(normalized) === normalized ? undefined : path.dirname(normalized),
      entries: sorted,
    });
  } catch (error) {
    return rememberListing(key, {
      path: normalized,
      parentPath: path.dirname(normalized) === normalized ? undefined : path.dirname(normalized),
      entries: [],
      error: errorMessage(error),
    });
  }
}

export async function filePickerCreateDirectory(parentPath: string, name: string): Promise<FilePickerResolvedPath> {
  const trimmedName = name.trim();
  if (!trimmedName || trimmedName === "." || trimmedName === ".." || trimmedName.includes("/") || trimmedName.includes("\\")) {
    return { input: name, exists: false, error: "Use a single folder name" };
  }

  const targetPath = path.join(normalizeInputPath(parentPath), trimmedName);
  try {
    await mkdir(targetPath, { recursive: true });
    directoryCache.clear();
    return filePickerResolvePath(targetPath);
  } catch (error) {
    return { input: name, path: targetPath, exists: false, error: errorMessage(error) };
  }
}

export async function filePickerGetRoots(workspacePaths: readonly string[]): Promise<readonly FilePickerRoot[]> {
  const roots: FilePickerRoot[] = [
    { id: "filesystem:/", label: "Macintosh HD", path: "/", kind: "filesystem" },
    { id: "home", label: "Home", path: os.homedir(), kind: "home" },
    { id: "desktop", label: "Desktop", path: path.join(os.homedir(), "Desktop"), kind: "desktop" },
    { id: "documents", label: "Documents", path: path.join(os.homedir(), "Documents"), kind: "documents" },
    { id: "downloads", label: "Downloads", path: path.join(os.homedir(), "Downloads"), kind: "downloads" },
  ];

  if (process.platform === "darwin") {
    try {
      const volumes = await readdir("/Volumes", { withFileTypes: true });
      for (const volume of volumes) {
        if (volume.isDirectory() || volume.isSymbolicLink()) {
          const volumePath = path.join("/Volumes", volume.name);
          roots.push({ id: `volume:${volumePath}`, label: volume.name, path: volumePath, kind: "volume" });
        }
      }
    } catch {
      // Root is already available; unreadable volume lists should not break the picker.
    }
  }

  for (const workspacePath of workspacePaths) {
    roots.push({
      id: `workspace:${workspacePath}`,
      label: path.basename(workspacePath) || workspacePath,
      path: workspacePath,
      kind: "workspace",
    });
  }

  const seen = new Set<string>();
  return roots.filter((root) => {
    if (seen.has(root.path)) {
      return false;
    }
    seen.add(root.path);
    return true;
  });
}

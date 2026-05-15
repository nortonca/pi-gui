import { constants } from "node:fs";
import { access, copyFile, mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { homedir } from "node:os";

export interface RuntimeDiagnostics {
  readonly runtimeDir: string;
  readonly piRuntimeVersion: string;
  readonly authFile: "present" | "missing";
  readonly settingsFile: "present" | "missing";
  readonly sessionDir: "present" | "missing";
  readonly importCandidatePath?: string;
  readonly importCandidateAvailable: boolean;
}

export interface RuntimeImportResult {
  readonly copiedFiles: readonly string[];
  readonly skippedFiles: readonly string[];
}

const RUNTIME_BOOTSTRAP_VERSION = 1;
const PI_RUNTIME_VERSION = "0.74.0";
const RUNTIME_DIRECTORIES = ["sessions", "skills", "extensions", "prompts", "themes"] as const;
const IMPORTABLE_RUNTIME_FILES = ["auth.json", "settings.json", "models.json"] as const;

export async function bootstrapRuntimeHome(runtimeDir: string): Promise<void> {
  await mkdir(runtimeDir, { recursive: true });
  await Promise.all(RUNTIME_DIRECTORIES.map((directory) => mkdir(join(runtimeDir, directory), { recursive: true })));
  await writeJsonIfMissing(join(runtimeDir, "auth.json"), {});
  await seedOpenAiAuthFromEnv(join(runtimeDir, "auth.json"));
  await writeJsonIfMissing(join(runtimeDir, "settings.json"), {
    defaultThinkingLevel: "medium",
    enableSkillCommands: true,
  });
  await writeJsonIfMissing(join(runtimeDir, "runtime-state.json"), {
    version: RUNTIME_BOOTSTRAP_VERSION,
    createdAt: new Date().toISOString(),
  });
}

export async function getRuntimeDiagnostics(runtimeDir: string): Promise<RuntimeDiagnostics> {
  const importCandidatePath = defaultExternalPiAgentDir();
  return {
    runtimeDir,
    piRuntimeVersion: PI_RUNTIME_VERSION,
    authFile: (await pathExists(join(runtimeDir, "auth.json"))) ? "present" : "missing",
    settingsFile: (await pathExists(join(runtimeDir, "settings.json"))) ? "present" : "missing",
    sessionDir: (await pathExists(join(runtimeDir, "sessions"))) ? "present" : "missing",
    importCandidatePath,
    importCandidateAvailable: importCandidatePath !== runtimeDir && (await pathExists(importCandidatePath)),
  };
}

export async function importExternalRuntimeSettings(
  runtimeDir: string,
  sourceDir = defaultExternalPiAgentDir(),
  options: { readonly overwrite: boolean },
): Promise<RuntimeImportResult> {
  await mkdir(runtimeDir, { recursive: true });
  const copiedFiles: string[] = [];
  const skippedFiles: string[] = [];

  for (const fileName of IMPORTABLE_RUNTIME_FILES) {
    const sourcePath = join(sourceDir, fileName);
    const targetPath = join(runtimeDir, fileName);
    if (!(await pathExists(sourcePath))) {
      skippedFiles.push(fileName);
      continue;
    }
    if (!options.overwrite && (await pathExists(targetPath))) {
      skippedFiles.push(fileName);
      continue;
    }
    await copyFile(sourcePath, targetPath);
    copiedFiles.push(fileName);
  }

  return { copiedFiles, skippedFiles };
}

export function defaultExternalPiAgentDir(): string {
  return join(homedir(), ".pi", "agent");
}

async function writeJsonIfMissing(filePath: string, value: unknown): Promise<void> {
  try {
    await readFile(filePath, "utf8");
  } catch (error) {
    if (!isMissingPathError(error)) {
      throw error;
    }
    await writeFile(filePath, `${JSON.stringify(value, null, 2)}\n`, "utf8");
  }
}

async function seedOpenAiAuthFromEnv(authFilePath: string): Promise<void> {
  const apiKey = process.env.PI_APP_OPENAI_API_KEY?.trim() || process.env.OPENAI_API_KEY?.trim();
  if (!apiKey) {
    return;
  }

  const auth = await readJsonRecord(authFilePath);
  const currentOpenAi = readJsonRecordValue(auth.openai);
  if (currentOpenAi.type === "api_key" && currentOpenAi.key === apiKey) {
    return;
  }

  auth.openai = {
    ...currentOpenAi,
    type: "api_key",
    key: apiKey,
  };
  await writeFile(authFilePath, `${JSON.stringify(auth, null, 2)}\n`, "utf8");
}

async function readJsonRecord(filePath: string): Promise<Record<string, unknown>> {
  try {
    const source = await readFile(filePath, "utf8");
    const parsed = JSON.parse(source) as unknown;
    return readJsonRecordValue(parsed);
  } catch (error) {
    if (isMissingPathError(error)) {
      return {};
    }
    throw error;
  }
}

function readJsonRecordValue(value: unknown): Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value) ? { ...value } : {};
}

async function pathExists(filePath: string): Promise<boolean> {
  try {
    await access(filePath, constants.F_OK);
    return true;
  } catch {
    return false;
  }
}

function isMissingPathError(error: unknown): boolean {
  return typeof error === "object" && error !== null && "code" in error && error.code === "ENOENT";
}

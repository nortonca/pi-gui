import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

const ENV_CANDIDATES = [
  path.resolve(__dirname, "..", "..", ".env.local"),
  path.resolve(__dirname, "..", "..", "..", ".env.local"),
] as const;

export function loadDesktopLocalEnv(): void {
  for (const filePath of ENV_CANDIDATES) {
    if (!existsSync(filePath)) {
      continue;
    }
    applyEnvFile(readFileSync(filePath, "utf8"));
  }
}

function applyEnvFile(source: string): void {
  for (const rawLine of source.split(/\r?\n/u)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) {
      continue;
    }
    const separatorIndex = line.indexOf("=");
    if (separatorIndex <= 0) {
      continue;
    }
    const key = line.slice(0, separatorIndex).trim();
    if (!key || process.env[key] !== undefined) {
      continue;
    }
    const rawValue = line.slice(separatorIndex + 1).trim();
    process.env[key] = unwrapEnvValue(rawValue);
  }
}

function unwrapEnvValue(value: string): string {
  if (value.length >= 2) {
    const first = value[0];
    const last = value[value.length - 1];
    if ((first === "\"" && last === "\"") || (first === "'" && last === "'")) {
      return value.slice(1, -1);
    }
  }
  return value;
}

import { readFileSync, writeFileSync, existsSync } from "node:fs";

export function readPackageJson(): Record<string, unknown> {
  if (!existsSync("package.json")) {
    throw new Error("package.json not found");
  }

  const content = readFileSync("package.json", "utf-8");
  return JSON.parse(content);
}

export function writePackageJson(pkg: Record<string, unknown>): void {
  writeFileSync("package.json", JSON.stringify(pkg, null, 2) + "\n");
}

export function updatePackageJson(
  updates: Partial<Record<string, unknown>>,
): void {
  const pkg = readPackageJson();
  const updated = { ...pkg, ...updates };
  writePackageJson(updated);
}

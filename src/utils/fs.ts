import {
  existsSync,
  mkdirSync,
  readFileSync,
  writeFileSync,
  copyFileSync,
  unlinkSync,
} from "node:fs";
import { join } from "node:path";

export { existsSync, unlinkSync };

export function ensureDir(dir: string): void {
  if (!existsSync(dir)) {
    mkdirSync(dir, { recursive: true });
  }
}

export function fileExists(path: string): boolean {
  return existsSync(path);
}

export function readFile(path: string): string {
  return readFileSync(path, "utf-8");
}

export function writeFile(path: string, content: string): void {
  writeFileSync(path, content);
}

export function copyFile(source: string, dest: string): void {
  copyFileSync(source, dest);
}

export function deleteFile(path: string): void {
  if (existsSync(path)) {
    unlinkSync(path);
  }
}

export function joinPath(...parts: string[]): string {
  return join(...parts);
}

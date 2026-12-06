// Obsidian bridge: writes the daily-note block into the chosen vault folder (File System Access API, desktop Chromium).
import { kv } from "../core/idb.js";
import { mergeNote } from "../domain/note.js";

export function createVault() {
  const db = typeof indexedDB === "undefined" ? null : kv("lockin-vault");
  let handle = null;
  const supported = () => typeof window !== "undefined" && "showDirectoryPicker" in window;

  async function load() { try { handle = (await db?.get("dir")) ?? null; } catch { handle = null; } return handle?.name ?? null; }
  async function connect() {
    handle = await window.showDirectoryPicker({ mode: "readwrite", id: "lockin-vault" });
    await db?.set("dir", handle);
    return handle.name;
  }
  async function disconnect() { handle = null; try { await db?.del("dir"); } catch { /* ignore */ } }
  async function ensurePermission(interactive) {
    if (!handle) return false;
    const opts = { mode: "readwrite" };
    if ((await handle.queryPermission(opts)) === "granted") return true;
    return interactive ? (await handle.requestPermission(opts)) === "granted" : false;
  }
  /** Returns "ok", "needs-permission" or "not-connected". Throws on real I/O errors. */
  async function writeDay({ day, folder, block, interactive = false }) {
    if (!handle) return "not-connected";
    if (!(await ensurePermission(interactive))) return "needs-permission";
    let dir = handle;
    for (const part of folder.split("/")) dir = await dir.getDirectoryHandle(part, { create: true });
    const file = await dir.getFileHandle(`${day}.md`, { create: true });
    const existing = await (await file.getFile()).text();
    const merged = mergeNote(existing, block, day);
    if (merged !== existing) { const w = await file.createWritable(); await w.write(merged); await w.close(); }
    return "ok";
  }
  return { supported, load, connect, disconnect, writeDay, name: () => handle?.name ?? null, connected: () => !!handle };
}

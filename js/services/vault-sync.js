// Connects the event spine to the vault: after a session, update today's daily note.
import { renderBlock } from "../domain/note.js";
import { download } from "./files.js";

export function createVaultSync({ app, vault, bus }) {
  const blockFor = day => { const s = app.read(); return renderBlock({ day, sessions: s.sessions, tasks: s.tasks, goal: s.settings.goal }); };
  async function syncDay({ day = app.read().today, interactive = false } = {}) {
    const s = app.read().settings, block = blockFor(day);
    if (!block) return "empty";
    try {
      const status = await vault.writeDay({ day, folder: s.vaultFolder, block, interactive });
      if (status === "needs-permission") bus.emit("toast", { message: "Obsidian needs permission again: open Settings → Integrations → Sync now." });
      return status;
    } catch (error) {
      bus.emit("toast", { message: `Obsidian sync failed: ${error.message}` });
      return "error";
    }
  }
  function downloadDay(day = app.read().today) {
    const block = blockFor(day);
    if (!block) return false;
    download(`${day}.md`, `# ${day}\n\n${block}\n`, "text/markdown");
    return true;
  }
  bus.on("session:completed", () => { if (app.read().settings.obsidian && vault.connected()) syncDay(); });
  return { syncDay, downloadDay };
}

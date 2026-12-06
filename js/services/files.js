export function download(name, text, type = "application/json") {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = Object.assign(document.createElement("a"), { href: url, download: name });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
/** Opens a hidden <input type=file>, resolves with the chosen file (or null if cancelled). */
export const pickFile = input => new Promise(res => {
  input.value = "";
  input.onchange = () => res(input.files?.[0] ?? null);
  input.oncancel = () => res(null);
  input.click();
});

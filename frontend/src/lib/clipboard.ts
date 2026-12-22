/**
 * Copy text that takes a network call to produce.
 *
 * Safari only allows a clipboard write while it is still handling the tap, and
 * an `await` before `writeText` ends that. It does accept a write whose contents
 * are a promise, so the write starts inside the tap and the text follows.
 */
export async function copyTextFrom(produce: () => Promise<string>): Promise<void> {
  const clipboard = navigator.clipboard as Clipboard | undefined;
  if (!clipboard) throw new Error("clipboard unavailable");
  const text = produce();
  if (typeof ClipboardItem === "undefined" || typeof clipboard.write !== "function") {
    await clipboard.writeText(await text);
    return;
  }
  // The caller hears why the text failed, not that the clipboard item did.
  const write = clipboard.write([
    new ClipboardItem({ "text/plain": text.then((s) => new Blob([s], { type: "text/plain" })) }),
  ]);
  const [made, wrote] = await Promise.allSettled([text, write]);
  if (made.status === "rejected") throw made.reason;
  if (wrote.status === "rejected") throw wrote.reason;
}

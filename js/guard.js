// Checks every tutor reply against the catalog. The model is told to copy Japanese only from
// tool results; this is the page's own check that it did. A reply holding Japanese that is not
// in the catalog gets a visible warning, whatever the model claims about where it came from.
import { Study } from "./study.js";

export class ReplyGuard {
  static WARNING_CLASS = "hk-unchecked";
  static SETTLE_MS = 600;

  constructor(root) {
    this.root = root;
    this.timer = null;
  }

  /** Watch the assistant panel; replies stream in, so wait until the text settles. */
  start() {
    const observer = new MutationObserver(() => {
      clearTimeout(this.timer);
      this.timer = setTimeout(() => this.checkAll(), ReplyGuard.SETTLE_MS);
    });
    observer.observe(this.root, { childList: true, subtree: true, characterData: true });
    this.checkAll();
  }

  checkAll() {
    for (const bubble of this.root.querySelectorAll(".ns-msg.bot")) {
      this.check(bubble);
    }
  }

  check(bubble) {
    const existing = bubble.querySelector(`:scope > .${ReplyGuard.WARNING_CLASS}`);
    const own = existing ? existing.textContent : "";
    const text = bubble.textContent.replace(own, "");
    const unknown = Study.uncheckedJapanese(text);
    const message = unknown.length === 0 ? "" : ReplyGuard.message(unknown);
    if (own === message) {
      return;
    }
    if (existing) {
      existing.remove();
    }
    if (message) {
      const note = document.createElement("p");
      note.className = ReplyGuard.WARNING_CLASS;
      note.setAttribute("role", "note");
      note.textContent = message;
      bubble.append(note);
    }
  }

  static message(unknown) {
    const shown = unknown.slice(0, 4).join(", ");
    return `Not checked by Hitokoto: ${shown}. This Japanese is not in the catalog on this page. The assistant wrote it itself, so do not rely on it.`;
  }
}

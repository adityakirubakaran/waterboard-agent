/**
 * Pulls the "answer" text out of the model's JSON while it is still being written, so the chat can show the
 * answer word by word instead of waiting for the whole reply. The model writes {"status": ..., "answer": "...",
 * ...} with "answer" second, so the text starts arriving right after the status.
 *
 * Excerpt ids like [E3] are dropped as they stream (the final answer is cleaned the same way); a "[" that could
 * be the start of one is held back until the next piece shows whether it is.
 */
export class AnswerStream {
  private buf = "";
  private start = -1; // index in buf where the answer string's characters begin
  private pos = 0; // next index of buf to decode
  private done = false;
  private pending = ""; // decoded text not yet emitted (may end in a partial [E12])

  /** Feed the next piece of raw model output; returns the newly available answer text ("" if none). */
  push(piece: string): string {
    if (this.done) return "";
    this.buf += piece;
    if (this.start < 0) {
      const m = /"answer"\s*:\s*"/.exec(this.buf);
      if (!m) return "";
      this.start = m.index + m[0].length;
      this.pos = this.start;
    }
    let out = "";
    while (this.pos < this.buf.length) {
      const ch = this.buf[this.pos];
      if (ch === '"') {
        this.done = true;
        this.pos++;
        break;
      }
      if (ch === "\\") {
        const next = this.buf[this.pos + 1];
        if (next === undefined) break; // wait for the rest of the escape
        if (next === "u") {
          const hex = this.buf.slice(this.pos + 2, this.pos + 6);
          if (hex.length < 4) break;
          out += String.fromCharCode(parseInt(hex, 16));
          this.pos += 6;
          continue;
        }
        out += next === "n" ? "\n" : next === "t" ? "\t" : next === "r" ? "" : next === "b" || next === "f" ? "" : next;
        this.pos += 2;
        continue;
      }
      out += ch;
      this.pos++;
    }
    return this.emit(out);
  }

  /** True once the closing quote of the answer has been read. */
  get finished(): boolean {
    return this.done;
  }

  private emit(add: string): string {
    this.pending += add;
    let text = this.pending.replace(/\s?\[E\d+(?:\s*,\s*E?\d+)*\]/g, "");
    let hold = "";
    if (!this.done) {
      // hold back a possible "[E12" and any trailing space that might come before one
      const m = /\s?\[(E\d*(?:\s*,\s*E?\d*)*)?$|\s+$/.exec(text);
      if (m) {
        hold = text.slice(m.index);
        text = text.slice(0, m.index);
      }
    }
    this.pending = hold;
    return text;
  }
}

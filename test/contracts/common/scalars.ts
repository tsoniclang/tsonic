import { compare, trim, whiteSpace } from "./text/scalars";
import { at16, offset16, byteCount, characterCount } from "./text/units";

function checks(): boolean {
    if (compare("", "") !== 0 || compare("", "z") !== -1 || compare("ab", "a") !== 1) throw new Error("prefix");
    if (compare("😀", "\uE000") !== 1 || compare("é", "e\u0301") !== 1) throw new Error("scalar");
    if (trim("\u0085\t x \u3000") !== "x" || trim("\uFEFF") !== "\uFEFF") throw new Error("space");
    if (trim("\u2000\u2001\u200A") !== "" || trim("") !== "") throw new Error("all spaces");
    if (trim("\u00A0😀 \t a\n") !== "😀 \t a") throw new Error("middle");
    if (whiteSpace(0x200B) || whiteSpace(0x180E) || !whiteSpace(0x205F)) throw new Error("boundary");
    const text = "a😀b";
    const start = at16(text, 0);
    if (start === null || start !== text.start || at16(text, 2) !== null) throw new Error("surrogate");
    const b = at16(text, 3);
    if (b === null || (b.code ?? 0) !== 98 || offset16("a" + "😀b", b) !== 3) throw new Error("offset");
    const end = at16(text, 4);
    if (end === null || end !== text.end || at16(text, 5) !== null) throw new Error("end");
    if (offset16(text, end) !== 4 || offset16("", "".start) !== 0) throw new Error("units");
    if (byteCount("aé海😀") !== 10 || characterCount("aé海😀") !== 4) throw new Error("width");
    try { offset16("x", "y".start); }
    catch { return true; }
    throw new Error("foreign position accepted");
}

const verified = comptime(checks());
export function main(): void {
    if (!verified || !checks()) throw new Error("scalar text");
}

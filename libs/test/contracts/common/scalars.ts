import { code, at16, byteCount, characterCount, end as textEnd, offset16, start as textStart } from "common:text";
import { compare, trim, whiteSpace } from "./text/scalars";

function checks(): boolean {
    if (compare("", "") !== 0 || compare("", "z") !== -1 || compare("ab", "a") !== 1) {
        throw new Error("prefix");
    }
    if (compare("😀", "\uE000") !== 1 || compare("é", "e\u0301") !== 1) {
        throw new Error("scalar");
    }
    if (trim("\u0085\t x \u3000") !== "x" || trim("\uFEFF") !== "\uFEFF") {
        throw new Error("space");
    }
    if (trim("\u2000\u2001\u200A") !== "" || trim("") !== "") {
        throw new Error("all spaces");
    }
    if (trim("\u00A0😀 \t a\n") !== "😀 \t a") {
        throw new Error("middle");
    }
    if (whiteSpace(0x200b) || whiteSpace(0x180e) || !whiteSpace(0x205f)) {
        throw new Error("boundary");
    }
    const text = "a😀b";
    const start = text.at16(0);
    if (start === null || start.compare(text.textStart()) !== 0 || text.at16(2) !== null) {
        throw new Error("surrogate");
    }
    const b = text.at16(3);
    if (b === null || (text.code(b) ?? 0) !== 98 || ("a" + "😀b").offset16(b) !== 3) {
        throw new Error("offset");
    }
    const end = text.at16(4);
    if (end === null || end.compare(text.textEnd()) !== 0 || text.at16(5) !== null) {
        throw new Error("end");
    }
    if (text.offset16(end) !== 4 || "".offset16("".textStart()) !== 0) {
        throw new Error("units");
    }
    if ("aé海😀".byteCount() !== 10 || "aé海😀".characterCount() !== 4) {
        throw new Error("width");
    }
    try {
        "😀".offset16("y".textEnd());
    } catch {
        return true;
    }
    throw new Error("interior position accepted");
}

const verified = comptime(checks());
export function main(): void {
    if (!verified || !checks()) {
        throw new Error("scalar text");
    }
}

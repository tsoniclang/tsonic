import {
    next,
    previous,
    start,
    end,
    at8,
    at16,
    offset8,
    offset16,
    byteCount,
    characterCount,
    fromCode,
    fromBytes,
    toBytes,
    slice,
    join,
    split,
    trim,
    replaceAll,
    toUppercase,
    toLowercase,
    find,
    findLast,
    parseInt128,
    parseUint128,
    parseInt32,
    parseFloat16,
    parseBfloat16,
    parseFloat32,
    parseFloat64,
} from "common:text";

function positions(): void {
    const text = "a😀b";
    const p = text.at8(5);
    const q = ("a" + "😀b").at16(3);
    if (p === null || q === null || p.compare(q) !== 0 || text.slice(q) !== "b") {
        throw new Error("Equal texts");
    }
    if (text.at8(2) !== null || text.at16(2) !== null || text.at16(5) !== null) {
        throw new Error("Interior unit");
    }
    if (text.offset16(p) !== 3 || text.offset8(q) !== 5 || text.byteCount() !== 6) {
        throw new Error("Widths");
    }
    if (text.characterCount() !== 3 || text.previous(text.start()) !== null || text.next(text.end()) !== null) {
        throw new Error("Boundaries");
    }
    try {
        text.slice("too long".end());
    } catch (e) {
        if (e.message === "The position is not at the start of a character of this text") {
            return;
        }
        throw move(e);
    }
    throw new Error("Past-end position");
}

function numbers(): void {
    const decimal = parseInt32("+0010");
    if (decimal === null || decimal !== 10 || parseInt32(" 1") !== null) {
        throw new Error("Decimal syntax");
    }
    if (
        parseInt128("-170141183460469231731687303715884105728") === null ||
        parseUint128("340282366920938463463374607431768211456") !== null
    ) {
        throw new Error("Width");
    }
    const half = parseFloat16("1.00048828125");
    const bfloat = parseBfloat16("1.00390625");
    const single = parseFloat32("16777217");
    if (
        half === null ||
        half !== 1.0 ||
        bfloat === null ||
        bfloat !== 1.0 ||
        single === null ||
        single !== 16777216.0 ||
        parseFloat64("1e309") !== null
    ) {
        throw new Error("Rounding");
    }
    const zero = parseFloat64("-0");
    if (zero === null || !(1.0 / zero < 0.0)) {
        throw new Error("Signed zero");
    }
}

function sigma(text: string, expected: string): void {
    if (text.toLowercase() !== expected) {
        throw new Error("Final sigma in " + text);
    }
}

function contexts(): void {
    sigma("", "");
    sigma("Σ", "σ");
    sigma("ΑΣ", "ας");
    sigma("ΑΣΑ", "ασα");
    sigma("Α.Σ", "α.ς");
    sigma("Α.Σ.", "α.ς.");
    sigma("ΑΣ.Α", "ασ.α");
    sigma("ΑΣ'' Α", "ας'' α");
    sigma("\u0301Σ", "\u0301σ");
    sigma("Α\u0301Σ\u0301", "α\u0301ς\u0301");
    sigma("ΣΣ", "σς");
    sigma("😀Σ", "😀σ");
    sigma("𐐀Σ", "𐐨ς");
    sigma("Σ𐐀", "σ𐐨");
    sigma("ʓΣ", "ʓς");
    sigma("ʔΣ", "ʔσ");
    sigma("ʕΣ", "ʕσ");
    sigma("ʖΣ", "ʖς");
}

export function main(): void {
    contexts();
    positions();
    numbers();
    const bytes = "😀".toBytes();
    const invalid: uint8[] = [0xed, 0xa0, 0x80];
    const decoded = fromBytes(bytes);
    if (decoded === null || decoded !== "😀" || fromBytes(invalid) !== null || fromCode(0xd800) !== null) {
        throw new Error("UTF");
    }
    const pieces = ",a,,".split(",");
    if (pieces.len() !== 4 || join(pieces, ":") !== ":a::" || "aaa".replaceAll("aa", "X") !== "Xa") {
        throw new Error("Split");
    }
    if ("\u0085ß ".trim().toUppercase() !== "SS" || "ΟΣ".toLowercase() !== "ος") {
        throw new Error("Case");
    }
    const p = "ababa".findLast("aba");
    if (p === null || "ababa".offset8(p) !== 2 || "ababa".find("aba", p) === null) {
        throw new Error("Search");
    }
}

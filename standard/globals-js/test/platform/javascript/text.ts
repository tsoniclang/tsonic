import { TextEncoder, URLSearchParams, console } from "js:globals";
export function main(): void {
    const encoder = new TextEncoder();
    let bytes: uint8[] = [99, 99, 99, 99, 99];
    const result = encoder.encodeInto("A€😀", bytes);
    if (result.written !== 4 || result.read !== 2) throw new Error("counts");
    let backing: uint8[] = [170, 0, 0, 0, 0, 221];
    const slice = encoder.encodeInto("A€", backing.slice(1, 5));
    if (slice.read !== 2 || slice.written !== 4) throw new Error("encodeInto counts");
    let params = new URLSearchParams("😀=a&\uE000=b&😀=c");
    params.sort();
    const sorted = params.values();
    if (sorted.count !== 3 || sorted[0] !== "a" || sorted[1] !== "c" || sorted[2] !== "b") throw new Error("UTF-16 order");
    console.log("UTF-16 consumed");
}

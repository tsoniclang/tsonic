import { TextEncoder } from "js:text";
import { URLSearchParams } from "js:url";
import { console } from "js:console";
export function main(): void {
    const encoder = new TextEncoder();
    let target: uint8[] = [7, 8, 9, 10, 11, 12, 13];
    const short = encoder.encodeInto("a😀b", target.slice(1, 5));
    if (short.read !== 1 || short.written !== 1 || target[2] !== 9) {
        throw new Error("split scalar");
    }
    const exact = encoder.encodeInto("a😀b", target.slice(1, 6));
    if (exact.read !== 3 || exact.written !== 5 || target[0] !== 7 || target[5] !== 128 || target[6] !== 13) {
        throw new Error("UTF-16 count");
    }
    if (encoder.encodeInto("a", target.slice(1, 1)).written !== 0) {
        throw new Error("empty");
    }
    let bytes: uint8[] = [99, 99, 99, 99, 99];
    const result = encoder.encodeInto("A€😀", bytes);
    if (result.written !== 4 || result.read !== 2) {
        throw new Error("counts");
    }
    let backing: uint8[] = [170, 0, 0, 0, 0, 221];
    const slice = encoder.encodeInto("A€", backing.slice(1, 5));
    if (slice.read !== 2 || slice.written !== 4) {
        throw new Error("encodeInto counts");
    }
    let params = new URLSearchParams("😀=a&\uE000=b&😀=c");
    params.sort();
    const sorted = params.values();
    if (sorted.len() !== 3 || sorted[0] !== "a" || sorted[1] !== "c" || sorted[2] !== "b") {
        throw new Error("UTF-16 order");
    }
    console.log("UTF-16 consumed");
}

import { TextEncoder } from "js:text";
import { console } from "js:console";
export function main(): void {
    const encoder = new TextEncoder();
    let bytes: uint8[] = [99, 99, 99, 99, 99];
    const result = encoder.encodeInto("A€😀", bytes);
    if (result.written !== 4) throw new Error("counts");
    if (bytes[0] !== 65 || bytes[1] !== 226 || bytes[2] !== 130 || bytes[3] !== 172 || bytes[4] !== 99) throw new Error("bytes");
    console.log("range ok");
}

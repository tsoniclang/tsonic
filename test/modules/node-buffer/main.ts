import { Buffer, isAscii, isUtf8 } from "node:buffer";

export function main(): void {
    const data = Buffer.from("café");
    if (Buffer.byteLength("café") !== 5 || data.count !== 5) throw new Error("length");
    if (!isUtf8(data.slice(0)) || isAscii(data.slice(0))) throw new Error("encoding");
}

import { Readable, ReadableSource } from "node:stream";
import { bytes, text } from "node:stream/consumers";

export async function main(): Task<void> {
    const result = await text(Readable.from("abc"));
    if (result !== "abc") {
        throw new Error("text");
    }
    const data = await bytes(Readable.from("abc"));
    if (data.len() !== 3) {
        throw new Error("bytes");
    }
}

// The checker validates these calls without executing host operations.

function checkBytes(source: owned<ReadableSource>): void {
    bytes(move(source));
}
function checkText(source: owned<ReadableSource>): void {
    text(move(source));
}

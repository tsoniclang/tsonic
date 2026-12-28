import { Readable } from "node:stream";
import { text, bytes } from "node:stream/consumers";

export async function main(): Task<void> {
    const result = await text(Readable.from("abc"));
    if (result !== "abc") throw new Error("text");
    const data = await bytes(Readable.from("abc"));
    if (data.count !== 3) throw new Error("bytes");
}

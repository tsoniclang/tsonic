import { ReadableStream } from "js:streams";

export function main(): void {
    const stream = new ReadableStream();
    if (stream.locked()) throw new Error("locked");
}

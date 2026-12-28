import { Readable, PassThrough } from "node:stream";
import { createInterface } from "node:readline";
import { createInterface as promiseInterface } from "node:readline/promises";

function readers(close: boolean): void {
    const lines = createInterface(Readable.from("input"), new PassThrough());
    const questions = promiseInterface(Readable.from("answer"), new PassThrough());
    lines.setPrompt("line>");
    questions.setPrompt("ask>");
    if (lines.getPrompt() !== "line>" || questions.getPrompt() !== "ask>") throw new Error("prompt");
    if (lines.isClosed() || questions.isClosed()) throw new Error("early close");
    if (!close) return;
    lines.close();
    questions.close();
    if (!lines.isClosed() || !questions.isClosed()) throw new Error("close");
}

export function main(): void {
    readers(false);
    readers(true);
}

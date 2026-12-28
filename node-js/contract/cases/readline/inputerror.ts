import { createInterface, ReadLineOptions } from "node:readline";
import { createInterface as createPromiseInterface } from "node:readline/promises";
import { PassThrough, ReadableSource } from "node:stream";
import { stdout } from "node:process";

class FailingSource implements ReadableSource {
    async read(): Task<uint8[] | null> {
        throw new Error("input failed");
    }

    close(): void {}
}

export async function main(): Task<void> {
    const questionOutput = new PassThrough();
    const questionSink = copy(questionOutput);
    let questionOptions = new ReadLineOptions(new FailingSource());
    questionOptions.output = move(questionOutput);
    const asker = createPromiseInterface(move(questionOptions));
    try {
        await asker.question("Q? ");
        throw new Error("question succeeded");
    } catch (error) {
        if (error.message !== "input failed") throw move(error);
    }
    if (!asker.isClosed()) throw new Error("question still open");
    asker.close();
    questionSink.close();

    const linesOutput = new PassThrough();
    const linesSink = copy(linesOutput);
    let linesOptions = new ReadLineOptions(new FailingSource());
    linesOptions.output = move(linesOutput);
    const reader = createInterface(move(linesOptions));
    try {
        for await (const line of reader.lines()) {
            throw new Error("unexpected line " + line);
        }
        throw new Error("lines succeeded");
    } catch (error) {
        if (error.message !== "input failed") throw move(error);
    }
    if (!reader.isClosed()) throw new Error("lines still open");
    reader.close();
    linesSink.close();
    stdout().write("question failed\nlines failed\n");
}

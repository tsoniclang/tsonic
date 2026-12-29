import { Interface, ReadLineOptions, createInterface } from "node:readline";
import { PassThrough, Readable, ReadableSource } from "node:stream";

export function main(): void {
    const input = Readable.from("line");
    const output = new PassThrough();
    const lines = createInterface(move(input), move(output));
    lines.setPrompt("p>");
    if (lines.getPrompt() !== "p>") {
        throw new Error("prompt");
    }
    lines.close();
}

// The checker validates these calls without executing host operations.

function observe<T>(value: T): void {}

function checkInterfaceLines(subject: Interface): void {
    subject.lines();
}
function checkInterfaceQuestion(subject: Interface, query: string): void {
    subject.question(query);
}
function checkInterfacePrompt(subject: Interface): void {
    subject.prompt();
}
function checkInterfaceSetPrompt(subject: Interface, prompt: string): void {
    subject.setPrompt(prompt);
}
function checkInterfaceGetPrompt(subject: Interface): void {
    subject.getPrompt();
}
function checkInterfaceWrite(subject: Interface, data: string): void {
    subject.write(data);
}
function checkInterfacePause(subject: Interface): void {
    subject.pause();
}
function checkInterfaceResume(subject: Interface): void {
    subject.resume();
}
function checkInterfaceClose(subject: Interface): void {
    subject.close();
}
function checkInterfaceIsClosed(subject: Interface): void {
    subject.isClosed();
}

function checkReadLineOptionsFields(subject: ReadLineOptions): void {
    observe(subject.input);
    observe(subject.output);
    observe(subject.prompt);
    observe(subject.terminal);
    observe(subject.historySize);
    observe(subject.removeHistoryDuplicates);
    observe(subject.crlfDelay);
    observe(subject.tabSize);
}

function checkReadLineOptionsConstruction(input: owned<ReadableSource>): void {
    new ReadLineOptions(move(input));
}
function checkCreateInterface(options: owned<ReadLineOptions>): void {
    createInterface(move(options));
}

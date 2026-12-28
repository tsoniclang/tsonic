import { AsyncSequence } from "lang:sequences";
import type { ReadableSource, WritableSink } from "./stream/contracts";
import { InterfaceHandle, ReadLineOptions, createReadlineHandle } from "./readline/handles";

export { ReadLineOptions } from "./readline/handles";

export class Interface {
    private readonly handle: InterfaceHandle;

    constructor(handle: owned<InterfaceHandle>) {
        this.handle = move(handle);
    }

    lines(): AsyncSequence<string> {
        return this.handle.lines();
    }

    question(query: string, callback: owned<(answer: string) => void>): void {
        this.handle.askCallback(query, move(callback));
    }

    prompt(preserveCursor: boolean): void {
        this.handle.prompt(preserveCursor);
    }

    prompt(): void {
        this.handle.prompt(false);
    }

    setPrompt(prompt: string): void {
        this.handle.setPrompt(prompt);
    }

    getPrompt(): string {
        return this.handle.getPrompt();
    }

    write(data: string): void {
        this.handle.write(data);
    }

    pause(): void {
        this.handle.pause();
    }

    resume(): void {
        this.handle.resume();
    }

    close(): void {
        this.handle.close();
    }

    isClosed(): boolean {
        return this.handle.isClosed();
    }
}

export function createInterface(input: owned<ReadableSource>, output: owned<WritableSink>): Interface {
    let options = new ReadLineOptions(move(input));
    options.output = move(output);
    return createInterface(move(options));
}

export function createInterface(options: owned<ReadLineOptions>): Interface {
    return new Interface(createReadlineHandle(move(options)));
}

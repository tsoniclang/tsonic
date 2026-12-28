import { keep } from "../events/kept.mjs";
import { createInterface } from "node:readline";
import { Readable, Writable } from "node:stream";

// Node's editor emits both line events and display updates while processing
// a chunk. Its streams never retain an application source or sink.
export class Editor {
    #input = new Readable({ read() {} });
    #display = "";
    #output = new Writable({
        write: (chunk, encoding, done) => {
            this.#display += chunk.toString();
            done();
        }
    });
    #lines = [];
    #editor;

    constructor(options) {
        const { prompt, terminal, historySize, removeHistoryDuplicates, crlfDelay, tabSize } = options;
        this.#editor = createInterface({
            input: this.#input,
            output: this.#output,
            prompt: prompt ?? undefined,
            terminal: terminal ?? undefined,
            historySize: historySize ?? undefined,
            removeHistoryDuplicates: removeHistoryDuplicates ?? undefined,
            crlfDelay: crlfDelay ?? undefined,
            tabSize: tabSize ?? undefined
        });
        this.#editor.on("line", line => this.#lines.push(line));
    }

    #takeLines() {
        const lines = this.#lines;
        this.#lines = [];
        return lines;
    }

    read(data = null) {
        if (data === null) this.#input.emit("end");
        else this.#input.emit("data", data);
        return this.#takeLines();
    }

    write(text) {
        this.#editor.write(text);
        return this.#takeLines();
    }

    output() {
        const text = this.#display;
        this.#display = "";
        return text;
    }

    closed() { return this.#editor.closed === true; }
    prompt(preserveCursor) { this.#editor.prompt(preserveCursor); }
    getPrompt() { return this.#editor.getPrompt(); }
    setPrompt(text) { this.#editor.setPrompt(text); }

    close() {
        this.#editor.close();
        this.#input.destroy();
        this.#output.destroy();
    }
}

export function invokeLater(callback, answer) {
    const call = keep(callback);
    queueMicrotask(() => {
        try { call(answer); }
        finally { call.end(); }
    });
}

export function reportUncaught(message) {
    queueMicrotask(() => {
        throw new Error(message);
    });
}

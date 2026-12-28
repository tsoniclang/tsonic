import { Copyable } from "lang:capabilities";
import { drop } from "lang:classes";
import { AsyncSequence } from "lang:sequences";
import { Mutex } from "lang:threads";
import { Wake } from "common:tasks/completion";
import { Reader, CLOSE_MESSAGE } from "./engine";
import { invokeLater } from "./platform";
import { Input } from "./input";

type Reply = { line: Mutex<string | null>, signal: Wake };
type Answer = { callback: (answer: string) => void };

class LineGuard {
    readonly handle: InterfaceHandle;

    constructor(handle: owned<InterfaceHandle>) {
        this.handle = move(handle);
    }

    @drop
    release(this: mut<LineGuard>): void {
        try {
            this.handle.input.value.reader.value.iterating.store(false);
            this.handle.pause();
        } catch {
        }
    }
}

export class InterfaceHandle implements Copyable {
    readonly input: Shared<Input>;

    constructor(reader: owned<Reader>) {
        this.input = new Shared<Input>(new Input(move(reader)));
    }

    askCallback(query: string, callback: owned<(answer: string) => void>): void {
        this.input.value.reader.value.checkOpen(true);
        const slot = new Shared<Answer>({ callback: move(callback) });
        this.input.value.reader.value.request(move((line: string | null): void => {
            if (line !== null) {
                const current = copy(slot);
                invokeLater(move((text: string): void => {
                    current.value.callback(text);
                }), line);
            }
        }));
        this.query(query);
    }

    askTask(query: string): Task<string> {
        return question(copy(this), copy(query));
    }

    query(query: string): void {
        this.input.value.reader.value.answer();
        if (this.isClosed()) return;
        const editor = copy(this.input.value.reader.value.editor);
        const prior = editor.getPrompt();
        editor.setPrompt(query);
        try {
            this.prompt(false);
        } finally {
            editor.setPrompt(prior);
        }
    }

    close(): void {
        this.input.value.reader.value.finish(CLOSE_MESSAGE);
        this.pause();
    }

    getPrompt(): string {
        return this.input.value.reader.value.editor.getPrompt();
    }

    isClosed(): boolean {
        return this.input.value.reader.value.ended.value.load();
    }

    lines(): AsyncSequence<string> {
        this.input.value.reader.value.checkOpen(true);
        if (this.input.value.reader.value.iterating.load()) {
            throw new Error("ERR_INVALID_STATE: A lines sequence is already active");
        }
        this.input.value.reader.value.iterating.store(true);
        const guard = new LineGuard(copy(this));
        this.resume();
        return lineSequence(move(guard));
    }

    pause(): void { this.input.value.pause(); }

    prompt(preserveCursor: boolean): void {
        if (this.isClosed()) return;
        this.input.value.reader.value.editor.prompt(preserveCursor);
        this.input.value.reader.value.render();
        this.resume();
    }

    resume(): void { this.input.value.resume(); }

    setPrompt(text: string): void {
        this.input.value.reader.value.editor.setPrompt(text);
    }

    write(data: string): void {
        this.input.value.reader.value.checkOpen(false);
        const lines = this.input.value.reader.value.editor.write(data);
        this.input.value.reader.value.deliver(move(lines));
        if (!this.input.value.reader.value.wantsInput()) this.pause();
        else this.resume();
    }
}

async function question(handle: owned<InterfaceHandle>, query: owned<string>): Task<string> {
    handle.input.value.reader.value.checkOpen(true);
    const reader = copy(handle.input.value.reader);
    const result = new Shared<Reply>({ line: new Mutex<string | null>(null), signal: new Wake() });
    const slot = copy(result);
    const id = reader.value.request(move((line: string | null): void => {
        {
            using guard = slot.value.line.lock();
            guard.value = copy(line);
        }
        slot.value.signal.wake();
    }));
    try {
        handle.query(query);
        await result.value.signal.wait();
        using guard = result.value.line.lock();
        const line = guard.value;
        if (line !== null) return copy(line);
        using queue = reader.value.queue.lock();
        throw new Error(queue.value.error ?? CLOSE_MESSAGE);
    } finally {
        reader.value.cancel(id);
        if (!reader.value.wantsInput()) handle.pause();
    }
}

async function* lineSequence(guard: owned<LineGuard>): AsyncSequence<string> {
    const reader = copy(guard.handle.input.value.reader);
    while (true) {
        const line = reader.value.take();
        if (line !== null) yield line;
        else if (reader.value.ended.value.load()) return;
        else await reader.value.available.wait();
    }
}

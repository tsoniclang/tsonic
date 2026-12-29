import { Mutex } from "common:mutex";
import { Rc } from "common:rc";
import { Clone } from "lang:capabilities";
import { drop } from "lang:classes";
import { AsyncSequence } from "lang:sequences";

import { Wake } from "common:tasks/completion";
import { Reader, CLOSE_MESSAGE } from "./engine";
import { Input } from "./input";

type Reply = { line: Mutex<string | null>; signal: Wake };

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
        } catch {}
    }
}

export class InterfaceHandle implements Clone {
    readonly input: Rc<Input>;

    constructor(reader: owned<Reader>) {
        this.input = new Rc<Input>(new Input(move(reader)));
    }

    askTask(query: string): Task<string> {
        return question(this.clone(), query.clone());
    }

    query(query: string): void {
        this.input.value.reader.value.answer();
        if (this.isClosed()) {
            return;
        }
        const editor = this.input.value.reader.value.editor.clone();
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
        const guard = new LineGuard(this.clone());
        this.resume();
        return lineSequence(move(guard));
    }

    pause(): void {
        this.input.value.pause();
    }

    prompt(preserveCursor: boolean): void {
        if (this.isClosed()) {
            return;
        }
        this.input.value.reader.value.editor.prompt(preserveCursor);
        this.input.value.reader.value.render();
        this.resume();
    }

    resume(): void {
        this.input.value.resume();
    }

    setPrompt(text: string): void {
        this.input.value.reader.value.editor.setPrompt(text);
    }

    write(data: string): void {
        this.input.value.reader.value.checkOpen(false);
        const lines = this.input.value.reader.value.editor.write(data);
        this.input.value.reader.value.deliver(move(lines));
        if (!this.input.value.reader.value.wantsInput()) {
            this.pause();
        } else {
            this.resume();
        }
    }
}

async function question(handle: owned<InterfaceHandle>, query: owned<string>): Task<string> {
    handle.input.value.reader.value.checkOpen(true);
    const reader = handle.input.value.reader.clone();
    const result = new Rc<Reply>({ line: new Mutex<string | null>(null), signal: new Wake() });
    const slot = result.clone();
    const id = reader.value.request(
        move((line: string | null): void => {
            {
                let guard = slot.value.line.lock();
                guard.value = line.clone();
            }
            slot.value.signal.wake();
        }),
    );
    try {
        handle.query(query);
        await result.value.signal.wait();
        let guard = result.value.line.lock();
        const line = guard.value;
        if (line !== null) {
            return line.clone();
        }
        let queue = reader.value.queue.lock();
        throw new Error(queue.value.error ?? CLOSE_MESSAGE);
    } finally {
        reader.value.cancel(id);
        if (!reader.value.wantsInput()) {
            handle.pause();
        }
    }
}

async function* lineSequence(guard: owned<LineGuard>): AsyncSequence<string> {
    const reader = guard.handle.input.value.reader.clone();
    while (true) {
        const line = reader.value.take();
        if (line !== null) {
            yield line;
        } else if (reader.value.ended.value.load()) {
            return;
        } else {
            await reader.value.available.wait();
        }
    }
}

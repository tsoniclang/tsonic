import { drop } from "lang:classes";
import { Mutex, Atomic } from "lang:threads";
import { uncaught as reportError } from "common:tasks";
import type { ReadableSource } from "../stream/contracts";
import { Wake } from "common:tasks/completion";
import { Question, Lines, Writer, send } from "./state";
import { Editor } from "./platform";

export { Writer } from "./state";

export const CLOSE_MESSAGE: string = "ERR_USE_AFTER_CLOSE: readline was closed";

const HIGH_WATER: uint32 = 1024;

export class Reader {
    private readonly input: origins<ReadableSource, input>;
    private readonly output: Shared<Writer> | null;
    readonly editor: Editor;
    readonly queue: Mutex<Lines>;
    readonly available: Wake;
    readonly paused: Atomic<boolean>;
    readonly reading: Atomic<boolean>;
    readonly drained: Wake;
    readonly iterating: Atomic<boolean>;
    readonly ended: Shared<Atomic<boolean>>;

    constructor(input: owned<ReadableSource>, output: owned<Shared<Writer> | null>, editor: Editor) {
        this.input = move(input);
        this.output = move(output);
        this.editor = editor;
        this.queue = new Mutex<Lines>(new Lines());
        this.available = new Wake();
        this.paused = new Atomic<boolean>(false);
        this.reading = new Atomic<boolean>(false);
        this.drained = new Wake();
        this.iterating = new Atomic<boolean>(false);
        this.ended = new Shared<Atomic<boolean>>(new Atomic<boolean>(false));
    }

    @drop
    release(this: mut<Reader>): void {
        this.ended.value.store(true);
        try { this.editor.close(); } catch (error) { reportError(move(error)); }
    }

    read(): Task<uint8[] | null> {
        return this.input.read();
    }

    checkOpen(reading: boolean): void {
        if (!this.ended.value.load()) return;
        using guard = this.queue.lock();
        if (!reading || guard.value.count() === 0) throw new Error(CLOSE_MESSAGE);
    }

    render(): void {
        const text = this.editor.output();
        const output = copy(this.output);
        if (output !== null) send(move(output), move(text), this.ended);
    }

    deliver(lines: owned<string[]>): void {
        this.render();
        if (lines.count !== 0) {
            using guard = this.queue.lock();
            if (guard.value.count() === 0) {
                guard.value.items = move(lines);
                guard.value.first = 0;
            } else {
                const start = guard.value.first;
                const end = guard.value.items.count;
                guard.value.items = [...guard.value.items.slice(start, end), ...lines];
                guard.value.first = 0;
            }
        }
        if (this.editor.closed()) this.finish(null);
        else this.answer();
    }

    request(reply: owned<(line: string | null) => void>): uint64 {
        using guard = this.queue.lock();
        guard.value.next += 1;
        const request: Question = { id: guard.value.next, answer: move(reply) };
        guard.value.requests.add(move(request));
        return guard.value.next;
    }

    cancel(id: uint64): void {
        using guard = this.queue.lock();
        for (let i: uint32 = 0; i < guard.value.requests.count; i += 1) {
            if (guard.value.requests[i].id === id) {
                guard.value.requests.remove(i);
                return;
            }
        }
    }

    answer(): void {
        while (true) {
            let request: Question;
            let answer: string | null;
            {
                using guard = this.queue.lock();
                if (guard.value.requests.count === 0 || (guard.value.count() === 0 && !this.ended.value.load())) break;
                request = guard.value.requests.remove(0);
                if (guard.value.count() === HIGH_WATER) this.drained.wake();
                answer = guard.value.take();
            }
            request.answer(answer);
        }
        if (this.iterating.load()) this.available.wake();
    }

    wantsInput(): boolean {
        using guard = this.queue.lock();
        return this.iterating.load() || guard.value.requests.count !== 0;
    }

    full(): boolean {
        using guard = this.queue.lock();
        return guard.value.count() >= HIGH_WATER;
    }

    take(): string | null {
        using guard = this.queue.lock();
        const count = guard.value.count();
        if (count === HIGH_WATER) this.drained.wake();
        if (count === 0 && guard.value.error !== null) throw new Error(guard.value.error);
        return guard.value.take();
    }

    finish(error: string | null): void {
        if (this.ended.value.load()) return;
        this.ended.value.store(true);
        this.editor.close();
        {
            using guard = this.queue.lock();
            guard.value.error = copy(error);
        }
        this.drained.wake();
        this.answer();
    }
}

// The task holds only the reader so the input owner can pause or close it.
export async function pump(reader: owned<Shared<Reader>>): Task<void> {
    try {
        while (!reader.value.ended.value.load() && reader.value.wantsInput()) {
            if (reader.value.paused.load() || reader.value.full()) {
                await reader.value.drained.wait();
                continue;
            }
            const chunk = await reader.value.read();
            while (reader.value.paused.load() && !reader.value.ended.value.load()) {
                await reader.value.drained.wait();
            }
            if (reader.value.ended.value.load()) return;
            const lines = reader.value.editor.read(move(chunk));
            reader.value.deliver(move(lines));
        }
    } catch (error) {
        reader.value.finish(error.message);
    } finally {
        reader.value.reading.store(false);
    }
}

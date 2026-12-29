import { Atomic } from "common:atomic";
import { Mutex } from "common:mutex";
import { replace } from "common:ownership";
import { Rc } from "common:rc";
import { isEmpty, join, toBytes } from "common:text";
import type { WritableSink } from "../stream/contracts";
import { isPrematureClose, destroyedMessage } from "../stream/state";
import { observeTask, reportUncaught } from "./platform";

export type Question = { id: uint64; answer: (line: string | null) => void };

export class Lines {
    items: string[];
    first: uint32;
    requests: Question[];
    next: uint64;
    error: string | null;

    constructor() {
        this.items = [];
        this.first = 0;
        this.requests = [];
        this.next = 0;
        this.error = null;
    }

    count(): uint32 {
        return this.items.len() - this.first;
    }

    take(this: mut<Lines>): string | null {
        if (this.count() === 0) {
            return null;
        }
        const line = replace(this.items[this.first], "");
        this.first += 1;
        return move(line);
    }
}

class OutputQueue {
    entries: string[];
    active: boolean;

    constructor() {
        this.entries = [];
        this.active = false;
    }
}

// Rendering is synchronous. A sink may still be writing the previous prompt.
export class Writer {
    readonly sink: origins<WritableSink, sink>;
    readonly queue: Rc<Mutex<OutputQueue>>;

    constructor(sink: owned<WritableSink>) {
        this.sink = move(sink);
        this.queue = new Rc<Mutex<OutputQueue>>(new Mutex<OutputQueue>(new OutputQueue()));
    }
}

export function send(writer: owned<Rc<Writer>>, text: owned<string>, ended: Rc<Atomic<boolean>>): void {
    if (text.isEmpty()) {
        return;
    }
    const queue = writer.value.queue.clone();
    {
        let guard = queue.value.lock();
        guard.value.entries.push(move(text));
        if (guard.value.active) {
            return;
        }
        guard.value.active = true;
    }
    const finished = ended.clone();
    const task = flush(move(writer));
    observeTask(
        move(task),
        move((error: Error): void => {
            {
                let guard = queue.value.lock();
                guard.value.entries.clear();
                guard.value.active = false;
            }
            if (finished.value.load() && (isPrematureClose(error.message) || error.message === destroyedMessage())) {
                return;
            }
            reportUncaught(error.message);
        }),
    );
}

async function flush(writer: owned<Rc<Writer>>): Task<void> {
    while (true) {
        let text = "";
        {
            let guard = writer.value.queue.value.lock();
            if (guard.value.entries.len() === 0) {
                guard.value.active = false;
                return;
            }
            text = guard.value.entries.join("");
            guard.value.entries.clear();
        }
        await writer.value.sink.write(text.toBytes());
    }
}

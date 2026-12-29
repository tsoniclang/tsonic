import { Mutex } from "common:mutex";
import { replace } from "common:ownership";
import { Rc } from "common:rc";
import { AsyncSequence } from "lang:sequences";

import { Wake } from "common:tasks/completion";
import { ReadableSource } from "./contracts";
import { prematureCloseMessage } from "./state";

class PullState {
    pending: boolean;
    done: boolean;
    errorText: string | null;
    item: uint8[] | null;
    pumpTask: Task<void> | null;

    constructor() {
        this.pending = false;
        this.done = false;
        this.errorText = null;
        this.item = null;
        this.pumpTask = null;
    }
}

function closed(state: Rc<Mutex<PullState>>): boolean {
    let guard = state.value.lock();
    return guard.value.errorText !== null;
}

async function pump(
    source: owned<AsyncSequence<uint8[]>>,
    state: Rc<Mutex<PullState>>,
    readerWake: Wake,
    pumpWake: Wake,
): Task<void> {
    const live = state.clone();
    const reader = readerWake.clone();
    const demand = pumpWake.clone();
    try {
        await demand.wait();
        if (closed(live)) {
            return;
        }
        for await (const item of move(source)) {
            {
                let guard = live.value.lock();
                if (guard.value.errorText !== null) {
                    return;
                }
                guard.value.item = move(item);
            }
            reader.wake();
            await demand.wait();
            if (closed(live)) {
                return;
            }
        }
        {
            let guard = live.value.lock();
            guard.value.done = true;
        }
    } catch (error) {
        let guard = live.value.lock();
        if (guard.value.errorText === null) {
            guard.value.errorText = error.message;
        }
    }
    reader.wake();
}

// Only ReadableCore calls read and close. It enforces one reader and closes once.
// A canceled read leaves its outstanding request for the next reader.
export class SequenceSource implements ReadableSource {
    private readonly state: Rc<Mutex<PullState>>;
    private readonly readerWake: Wake;
    private readonly pumpWake: Wake;

    constructor(source: owned<AsyncSequence<uint8[]>>) {
        const state = new Rc<Mutex<PullState>>(new Mutex<PullState>(new PullState()));
        const reader = new Wake();
        const demand = new Wake();
        const task = pump(move(source), state, reader, demand);
        {
            let guard = state.value.lock();
            guard.value.pumpTask = move(task);
        }
        this.state = move(state);
        this.readerWake = move(reader);
        this.pumpWake = move(demand);
    }

    async read(): Task<uint8[] | null> {
        const state = this.state.clone();
        const reader = this.readerWake.clone();
        const demand = this.pumpWake.clone();
        while (true) {
            let request = false;
            {
                let guard = state.value.lock();
                const errorText = guard.value.errorText;
                if (errorText !== null) {
                    throw new Error(errorText);
                }
                if (guard.value.item !== null) {
                    guard.value.pending = false;
                    return replace(guard.value.item, null);
                }
                if (guard.value.done) {
                    return null;
                }
                if (!guard.value.pending) {
                    guard.value.pending = true;
                    request = true;
                }
            }
            if (request) {
                demand.wake();
            }
            await reader.wait();
        }
    }

    close(): void {
        let pending: Task<void> | null = null;
        {
            let guard = this.state.value.lock();
            pending = replace(guard.value.pumpTask, null);
            guard.value.item = null;
            guard.value.errorText = prematureCloseMessage();
        }
        try {
            pending = null;
        } finally {
            this.pumpWake.wake();
            this.readerWake.wake();
        }
    }
}

import { AsyncSequence } from "lang:sequences";
import { Mutex } from "lang:threads";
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

function closed(state: Shared<Mutex<PullState>>): boolean {
    using guard = state.value.lock();
    return guard.value.errorText !== null;
}

async function pump(
    source: owned<AsyncSequence<uint8[]>>,
    state: Shared<Mutex<PullState>>,
    readerWake: Wake,
    pumpWake: Wake
): Task<void> {
    const live = copy(state);
    const reader = copy(readerWake);
    const demand = copy(pumpWake);
    try {
        await demand.wait();
        if (closed(live)) return;
        for await (const item of move(source)) {
            {
                using guard = live.value.lock();
                if (guard.value.errorText !== null) return;
                guard.value.item = move(item);
            }
            reader.wake();
            await demand.wait();
            if (closed(live)) return;
        }
        {
            using guard = live.value.lock();
            guard.value.done = true;
        }
    } catch (error) {
        using guard = live.value.lock();
        if (guard.value.errorText === null) guard.value.errorText = copy(error.message);
    }
    reader.wake();
}

// Only ReadableCore calls read and close. It enforces one reader and closes once.
// A canceled read leaves its outstanding request for the next reader.
export class SequenceSource implements ReadableSource {
    private readonly state: Shared<Mutex<PullState>>;
    private readonly readerWake: Wake;
    private readonly pumpWake: Wake;

    constructor(source: owned<AsyncSequence<uint8[]>>) {
        const state = new Shared<Mutex<PullState>>(new Mutex<PullState>(new PullState()));
        const reader = new Wake();
        const demand = new Wake();
        const task = pump(move(source), state, reader, demand);
        {
            using guard = state.value.lock();
            guard.value.pumpTask = move(task);
        }
        this.state = move(state);
        this.readerWake = move(reader);
        this.pumpWake = move(demand);
    }

    async read(): Task<uint8[] | null> {
        const state = copy(this.state);
        const reader = copy(this.readerWake);
        const demand = copy(this.pumpWake);
        while (true) {
            let request = false;
            {
                using guard = state.value.lock();
                if (guard.value.errorText !== null) throw new Error(copy(guard.value.errorText));
                if (guard.value.item !== null) {
                    guard.value.pending = false;
                    return replace(guard.value.item, null);
                }
                if (guard.value.done) return null;
                if (!guard.value.pending) {
                    guard.value.pending = true;
                    request = true;
                }
            }
            if (request) demand.wake();
            await reader.wait();
        }
    }

    close(): void {
        let pending: Task<void> | null = null;
        {
            using guard = this.state.value.lock();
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

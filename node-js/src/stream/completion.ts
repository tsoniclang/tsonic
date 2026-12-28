import { Copyable } from "lang:capabilities";
import { Mutex } from "lang:threads";
import { Wake } from "common:tasks/completion";
import { chooseError, wakeAll, WaiterSet, WaitTicket } from "./state";

class CompletionState {
    readDone: boolean;
    writeDone: boolean;
    errorText: string | null;
    waiters: WaiterSet;

    constructor(readRequired: boolean, writeRequired: boolean) {
        this.readDone = !readRequired;
        this.writeDone = !writeRequired;
        this.errorText = null;
        this.waiters = new WaiterSet();
    }
}

export class Completion implements Copyable {
    private readonly state: Shared<Mutex<CompletionState>>;

    constructor(readRequired: boolean, writeRequired: boolean) {
        this.state = new Shared<Mutex<CompletionState>>(
            new Mutex<CompletionState>(new CompletionState(readRequired, writeRequired))
        );
    }

    completeRead(): void {
        this.complete(true);
    }

    completeWrite(): void {
        this.complete(false);
    }

    private complete(reading: boolean): void {
        let wakes: Wake[] = [];
        {
            using guard = this.state.value.lock();
            if (reading) guard.value.readDone = true;
            else guard.value.writeDone = true;
            if (guard.value.readDone && guard.value.writeDone) wakes = guard.value.waiters.drain();
        }
        wakeAll(move(wakes));
    }

    fail(message: string): void {
        const state = copy(this.state);
        let wakes: Wake[] = [];
        {
            using guard = state.value.lock();
            guard.value.errorText = chooseError(guard.value.errorText, message);
            guard.value.readDone = true;
            guard.value.writeDone = true;
            wakes = guard.value.waiters.drain();
        }
        wakeAll(move(wakes));
    }

    async finished(): Task<void> {
        const state = copy(this.state);
        while (true) {
            let ticket: WaitTicket | null = null;
            {
                using guard = state.value.lock();
                if (guard.value.errorText !== null) throw new Error(copy(guard.value.errorText));
                if (!guard.value.readDone || !guard.value.writeDone) ticket = guard.value.waiters.add();
            }
            if (ticket === null) return;
            const pending = copy(ticket);
            try {
                await pending.wake.wait();
            } finally {
                using guard = state.value.lock();
                guard.value.waiters.remove(pending.id);
            }
        }
    }
}

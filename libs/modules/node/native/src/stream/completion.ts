import { Mutex } from "common:mutex";
import { Rc } from "common:rc";
import { Clone } from "lang:capabilities";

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

export class Completion implements Clone {
    private readonly state: Rc<Mutex<CompletionState>>;

    constructor(readRequired: boolean, writeRequired: boolean) {
        this.state = new Rc<Mutex<CompletionState>>(
            new Mutex<CompletionState>(new CompletionState(readRequired, writeRequired)),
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
            let guard = this.state.value.lock();
            if (reading) {
                guard.value.readDone = true;
            } else {
                guard.value.writeDone = true;
            }
            if (guard.value.readDone && guard.value.writeDone) {
                wakes = guard.value.waiters.drain();
            }
        }
        wakeAll(move(wakes));
    }

    fail(message: string): void {
        const state = this.state.clone();
        let wakes: Wake[] = [];
        {
            let guard = state.value.lock();
            const chosen = chooseError(guard.value.errorText, message);
            guard.value.errorText = chosen;
            guard.value.readDone = true;
            guard.value.writeDone = true;
            wakes = guard.value.waiters.drain();
        }
        wakeAll(move(wakes));
    }

    async finished(): Task<void> {
        const state = this.state.clone();
        while (true) {
            let ticket: WaitTicket | null = null;
            {
                let guard = state.value.lock();
                const errorText = guard.value.errorText;
                if (errorText !== null) {
                    throw new Error(errorText);
                }
                if (!guard.value.readDone || !guard.value.writeDone) {
                    ticket = guard.value.waiters.add();
                }
            }
            if (ticket === null) {
                return;
            }
            const pending = ticket.clone();
            try {
                await pending.wake.wait();
            } finally {
                let guard = state.value.lock();
                guard.value.waiters.remove(pending.id);
            }
        }
    }
}

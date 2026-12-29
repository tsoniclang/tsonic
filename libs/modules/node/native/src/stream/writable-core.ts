import { Mutex } from "common:mutex";
import { Rc } from "common:rc";
import { Clone } from "lang:capabilities";

import { Wake } from "common:tasks/completion";
import { Completion } from "./completion";
import { StreamCompletion, WritableSink } from "./contracts";
import { WritableEndpoint } from "./endpoint";
import { appendWakes, chooseError, prematureCloseMessage, wakeAll, WaiterSet, WaitTicket, WriteQueue } from "./state";

class WriteState {
    queue: WriteQueue;
    closed: boolean;
    writeEnded: boolean;
    errorText: string | null;
    writeWaiters: WaiterSet;

    constructor() {
        this.queue = new WriteQueue();
        this.closed = false;
        this.writeEnded = false;
        this.errorText = null;
        this.writeWaiters = new WaiterSet();
    }
}

function reserve(state: Rc<Mutex<WriteState>>, ending: boolean): WaitTicket | null {
    let guard = state.value.lock();
    const closed = guard.value.closed;
    const failure = guard.value.errorText.clone();
    return guard.value.queue.reserve(ending, closed, failure);
}

async function waitForTurn(state: Rc<Mutex<WriteState>>, ticket: WaitTicket): Task<void> {
    const live = state.clone();
    const id = ticket.id;
    const wake = ticket.wake.clone();
    while (true) {
        {
            let guard = live.value.lock();
            const errorText = guard.value.errorText;
            if (errorText !== null) {
                throw new Error(errorText);
            }
            if (guard.value.queue.tickets.isFirst(id)) {
                return;
            }
        }
        await wake.wait();
    }
}

async function waitWriteEnded(state: Rc<Mutex<WriteState>>): Task<void> {
    const live = state.clone();
    while (true) {
        let ticket: WaitTicket | null = null;
        {
            let guard = live.value.lock();
            const errorText = guard.value.errorText;
            if (errorText !== null) {
                throw new Error(errorText);
            }
            if (!guard.value.writeEnded) {
                ticket = guard.value.writeWaiters.add();
            }
        }
        if (ticket === null) {
            return;
        }
        const pending = ticket.clone();
        try {
            await pending.wake.wait();
        } finally {
            let guard = live.value.lock();
            guard.value.writeWaiters.remove(pending.id);
        }
    }
}

export class WritableCore implements WritableSink, StreamCompletion, Clone {
    private readonly state: Rc<Mutex<WriteState>>;
    private readonly endpoint: Rc<WritableEndpoint>;
    private readonly completion: Completion;

    constructor(sink: owned<WritableSink>, completion: Completion) {
        this.state = new Rc<Mutex<WriteState>>(new Mutex<WriteState>(new WriteState()));
        this.endpoint = new Rc<WritableEndpoint>(new WritableEndpoint(move(sink)));
        this.completion = completion.clone();
    }

    write(data: owned<uint8[]>): Task<void> {
        return this.submit(move(data));
    }

    end(): Task<void> {
        return this.submit(null);
    }

    private async submit(data: owned<uint8[] | null>): Task<void> {
        const state = this.state.clone();
        const endpoint = this.endpoint.clone();
        const completion = this.completion.clone();
        const ending = data === null;
        const ticket = reserve(state, ending);
        if (ticket === null) {
            await waitWriteEnded(state);
            return;
        }
        const pending = ticket.clone();
        // Only a queued data write can leave without affecting the stream.
        let responsible = ending;
        let settled = false;
        let failure: string | null = null;
        try {
            await waitForTurn(state, pending);
            responsible = true;
            if (data === null) {
                await endpoint.value.end();
            } else {
                await endpoint.value.write(move(data));
            }
            {
                let guard = state.value.lock();
                const errorText = guard.value.errorText;
                if (errorText !== null) {
                    throw new Error(errorText);
                }
                if (ending) {
                    guard.value.writeEnded = true;
                }
            }
            settled = true;
        } catch (error) {
            failure = error.message;
        } finally {
            let wakes: Wake[] = [];
            {
                let guard = state.value.lock();
                if (failure !== null) {
                    const chosen = chooseError(guard.value.errorText, failure);
                    guard.value.errorText = chosen;
                } else if (responsible && !settled && guard.value.errorText === null) {
                    guard.value.errorText = prematureCloseMessage();
                }
                if (guard.value.errorText !== null) {
                    failure = guard.value.errorText.clone();
                    wakes = guard.value.queue.tickets.drain();
                } else {
                    wakes = guard.value.queue.tickets.leave(pending.id);
                }
                if (failure !== null || guard.value.writeEnded) {
                    const others = guard.value.writeWaiters.drain();
                    appendWakes(wakes, move(others));
                }
            }
            if (failure !== null) {
                completion.fail(failure);
            } else if (ending) {
                completion.completeWrite();
            }
            wakeAll(move(wakes));
        }
        if (failure !== null) {
            throw new Error(move(failure));
        }
    }

    close(): void {
        const state = this.state.clone();
        const endpoint = this.endpoint.clone();
        const completion = this.completion.clone();
        let errorText: string | null = null;
        let wakes: Wake[] = [];
        {
            let guard = state.value.lock();
            if (guard.value.closed) {
                return;
            }
            guard.value.closed = true;
            if (guard.value.errorText === null && !guard.value.writeEnded) {
                guard.value.errorText = prematureCloseMessage();
            }
            if (guard.value.errorText !== null) {
                errorText = guard.value.errorText.clone();
            }
            const gateWakes = guard.value.queue.tickets.drain();
            appendWakes(wakes, move(gateWakes));
            const waiting = guard.value.writeWaiters.drain();
            appendWakes(wakes, move(waiting));
        }
        if (errorText !== null) {
            completion.fail(errorText);
        }
        wakeAll(move(wakes));
        try {
            endpoint.value.close();
        } catch (error) {
            const message = error.message;
            let chosen = message;
            {
                let guard = state.value.lock();
                chosen = chooseError(guard.value.errorText, message);
                guard.value.errorText = chosen.clone();
            }
            completion.fail(chosen);
            throw new Error(move(chosen));
        }
    }

    finished(): Task<void> {
        const completion = this.completion.clone();
        return completion.finished();
    }

    writableEnded(): boolean {
        let guard = this.state.value.lock();
        return guard.value.queue.requested;
    }

    isClosed(): boolean {
        const state = this.state.clone();
        let guard = state.value.lock();
        return guard.value.closed;
    }
}

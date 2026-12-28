import { Copyable } from "lang:capabilities";
import { Mutex } from "lang:threads";
import { Wake } from "common:tasks/completion";
import { Completion } from "./completion";
import { StreamCompletion, WritableSink } from "./contracts";
import { WritableEndpoint } from "./endpoint";
import {
    appendWakes,
    chooseError,
    prematureCloseMessage,
    wakeAll,
    WaiterSet,
    WaitTicket,
    WriteQueue
} from "./state";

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

function reserve(state: Shared<Mutex<WriteState>>, ending: boolean): WaitTicket | null {
    using guard = state.value.lock();
    const closed = guard.value.closed;
    const failure = copy(guard.value.errorText);
    return guard.value.queue.reserve(ending, closed, failure);
}

async function waitForTurn(state: Shared<Mutex<WriteState>>, ticket: WaitTicket): Task<void> {
    const live = copy(state);
    const id = ticket.id;
    const wake = copy(ticket.wake);
    while (true) {
        {
            using guard = live.value.lock();
            if (guard.value.errorText !== null) throw new Error(copy(guard.value.errorText));
            if (guard.value.queue.tickets.isFirst(id)) return;
        }
        await wake.wait();
    }
}

async function waitWriteEnded(state: Shared<Mutex<WriteState>>): Task<void> {
    const live = copy(state);
    while (true) {
        let ticket: WaitTicket | null = null;
        {
            using guard = live.value.lock();
            if (guard.value.errorText !== null) throw new Error(copy(guard.value.errorText));
            if (!guard.value.writeEnded) ticket = guard.value.writeWaiters.add();
        }
        if (ticket === null) return;
        const pending = copy(ticket);
        try {
            await pending.wake.wait();
        } finally {
            using guard = live.value.lock();
            guard.value.writeWaiters.remove(pending.id);
        }
    }
}

export class WritableCore implements WritableSink, StreamCompletion, Copyable {
    private readonly state: Shared<Mutex<WriteState>>;
    private readonly endpoint: Shared<WritableEndpoint>;
    private readonly completion: Completion;

    constructor(sink: owned<WritableSink>, completion: Completion) {
        this.state = new Shared<Mutex<WriteState>>(new Mutex<WriteState>(new WriteState()));
        this.endpoint = new Shared<WritableEndpoint>(new WritableEndpoint(move(sink)));
        this.completion = copy(completion);
    }

    write(data: owned<uint8[]>): Task<void> {
        return this.submit(move(data));
    }

    end(): Task<void> {
        return this.submit(null);
    }

    private async submit(data: owned<uint8[] | null>): Task<void> {
        const state = copy(this.state);
        const endpoint = copy(this.endpoint);
        const completion = copy(this.completion);
        const ending = data === null;
        const ticket = reserve(state, ending);
        if (ticket === null) {
            await waitWriteEnded(state);
            return;
        }
        const pending = copy(ticket);
        // Only a queued data write can leave without affecting the stream.
        let responsible = ending;
        let settled = false;
        let failure: string | null = null;
        try {
            await waitForTurn(state, pending);
            responsible = true;
            if (data === null) await endpoint.value.end();
            else await endpoint.value.write(move(data));
            {
                using guard = state.value.lock();
                if (guard.value.errorText !== null) throw new Error(copy(guard.value.errorText));
                if (ending) guard.value.writeEnded = true;
            }
            settled = true;
        } catch (error) {
            failure = copy(error.message);
        } finally {
            let wakes: Wake[] = [];
            {
                using guard = state.value.lock();
                if (failure !== null) {
                    guard.value.errorText = chooseError(guard.value.errorText, failure);
                } else if (responsible && !settled && guard.value.errorText === null) {
                    guard.value.errorText = prematureCloseMessage();
                }
                if (guard.value.errorText !== null) {
                    failure = copy(guard.value.errorText);
                    wakes = guard.value.queue.tickets.drain();
                } else {
                    wakes = guard.value.queue.tickets.leave(pending.id);
                }
                if (failure !== null || guard.value.writeEnded) {
                    const others = guard.value.writeWaiters.drain();
                    appendWakes(wakes, move(others));
                }
            }
            if (failure !== null) completion.fail(failure);
            else if (ending) completion.completeWrite();
            wakeAll(move(wakes));
        }
        if (failure !== null) throw new Error(move(failure));
    }

    close(): void {
        const state = copy(this.state);
        const endpoint = copy(this.endpoint);
        const completion = copy(this.completion);
        let errorText: string | null = null;
        let wakes: Wake[] = [];
        {
            using guard = state.value.lock();
            if (guard.value.closed) {
                return;
            }
            guard.value.closed = true;
            if (guard.value.errorText === null && !guard.value.writeEnded) {
                guard.value.errorText = prematureCloseMessage();
            }
            if (guard.value.errorText !== null) {
                errorText = copy(guard.value.errorText);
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
            const message = copy(error.message);
            let chosen = message;
            {
                using guard = state.value.lock();
                chosen = chooseError(guard.value.errorText, message);
                guard.value.errorText = copy(chosen);
            }
            completion.fail(chosen);
            throw new Error(move(chosen));
        }
    }

    finished(): Task<void> {
        const completion = copy(this.completion);
        return completion.finished();
    }

    writableEnded(): boolean {
        using guard = this.state.value.lock();
        return guard.value.queue.requested;
    }

    isClosed(): boolean {
        const state = copy(this.state);
        using guard = state.value.lock();
        return guard.value.closed;
    }
}

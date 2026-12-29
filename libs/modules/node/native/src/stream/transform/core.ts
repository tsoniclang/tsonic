import { Mutex } from "common:mutex";
import { Rc } from "common:rc";
import { drop } from "lang:classes";

import { Wake } from "common:tasks/completion";
import { TransformEndpoint } from "../endpoint";
import {
    appendWakes,
    busyReadMessage,
    destroyedMessage,
    isPrematureClose,
    prematureCloseMessage,
    wakeAll,
    WaitTicket,
    chooseError,
} from "../state";
import { reserve, stop, TransformDefinition, TransformState, waitForSpace, waitForTurn, waitWriteEnded } from "./state";

function completeTurn(state: mut<TransformState>, id: uint64, settled: boolean, ending: boolean): Wake[] {
    let wakes = state.queue.tickets.leave(id);
    if (settled) {
        const readers = state.outputWaiters.drain();
        appendWakes(wakes, move(readers));
    }
    if (ending) {
        const writers = state.writeWaiters.drain();
        appendWakes(wakes, move(writers));
        if (state.complete()) {
            const finished = state.finishWaiters.drain();
            appendWakes(wakes, move(finished));
        }
    }
    return move(wakes);
}

export class TransformEngine implements TransformEndpoint {
    private readonly state: Rc<Mutex<TransformState>>;
    private readonly definition: Rc<TransformDefinition>;

    constructor(definition: owned<TransformDefinition>, highWaterMark: uint32) {
        this.state = new Rc<Mutex<TransformState>>(new Mutex<TransformState>(new TransformState(highWaterMark)));
        this.definition = new Rc<TransformDefinition>(move(definition));
    }

    write(data: owned<uint8[]>): Task<void> {
        return this.submit(move(data));
    }

    end(): Task<void> {
        return this.submit(null);
    }

    private async submit(data: owned<uint8[] | null>): Task<void> {
        const state = this.state.clone();
        const definition = this.definition.clone();
        const ending = data === null;
        const ticket = reserve(state, ending);
        if (ticket === null) {
            await waitWriteEnded(state);
            return;
        }
        const pending = ticket.clone();
        let responsible = ending;
        let settled = false;
        let failure: string | null = null;
        try {
            await waitForTurn(state, pending);
            responsible = true;
            let result: uint8[] | null = null;
            if (data === null) {
                result = await definition.value.applyFlush();
            } else {
                await waitForSpace(state);
                result = await definition.value.apply(move(data));
            }
            {
                let guard = state.value.lock();
                const errorText = guard.value.errorText;
                if (errorText !== null) {
                    throw new Error(errorText);
                }
                if (result !== null) {
                    guard.value.output.push(move(result));
                }
                if (ending) {
                    guard.value.writeDone = true;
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
                    wakes = stop(guard.value);
                } else {
                    wakes = completeTurn(guard.value, pending.id, settled, ending);
                }
            }
            wakeAll(move(wakes));
        }
        if (failure !== null) {
            throw new Error(move(failure));
        }
    }

    async read(): Task<uint8[] | null> {
        const state = this.state.clone();
        {
            let guard = state.value.lock();
            if (guard.value.readBusy) {
                throw new Error(busyReadMessage());
            }
            const errorText = guard.value.errorText;
            if (errorText !== null) {
                let text = errorText;
                if (guard.value.closed && isPrematureClose(text)) {
                    text = destroyedMessage();
                }
                throw new Error(move(text));
            }
            if (guard.value.complete()) {
                return null;
            }
            guard.value.readBusy = true;
        }
        try {
            while (true) {
                let chunk: uint8[] | null = null;
                let wakes: Wake[] = [];
                let ticket: WaitTicket | null = null;
                {
                    let guard = state.value.lock();
                    const errorText = guard.value.errorText;
                    if (errorText !== null) {
                        throw new Error(errorText);
                    }
                    if (!guard.value.output.isEmpty()) {
                        chunk = guard.value.output.take();
                        wakes = guard.value.spaceWaiters.drain();
                        if (guard.value.complete()) {
                            const finished = guard.value.finishWaiters.drain();
                            appendWakes(wakes, move(finished));
                        }
                    } else if (!guard.value.writeDone) {
                        ticket = guard.value.outputWaiters.add();
                    }
                }
                if (ticket === null) {
                    wakeAll(move(wakes));
                    return move(chunk);
                }
                const pending = ticket.clone();
                try {
                    await pending.wake.wait();
                } finally {
                    let guard = state.value.lock();
                    guard.value.outputWaiters.remove(pending.id);
                }
            }
        } finally {
            let guard = state.value.lock();
            guard.value.readBusy = false;
        }
    }

    @drop
    release(this: mut<TransformEngine>): void {
        try {
            this.close();
        } catch {}
    }

    close(): void {
        const state = this.state.clone();
        let wakes: Wake[] = [];
        {
            let guard = state.value.lock();
            if (guard.value.closed) {
                return;
            }
            guard.value.closed = true;
            if (guard.value.errorText === null && !guard.value.complete()) {
                guard.value.errorText = prematureCloseMessage();
            }
            wakes = stop(guard.value);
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
                if (!guard.value.complete()) {
                    ticket = guard.value.finishWaiters.add();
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
                guard.value.finishWaiters.remove(pending.id);
            }
        }
    }

    isClosed(): boolean {
        const state = this.state.clone();
        let guard = state.value.lock();
        return guard.value.closed;
    }
}

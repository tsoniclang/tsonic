import { Mutex } from "common:mutex";
import { Rc } from "common:rc";
import { Wake } from "common:tasks/completion";
import { appendWakes, ByteQueue, WriteQueue, WaiterSet, WaitTicket } from "../state";

type ChunkTransform = (chunk: owned<uint8[]>) => Task<uint8[]>;
type FlushCallback = (() => Task<uint8[]>) | null;

export class TransformDefinition {
    private readonly transform: origins<ChunkTransform, transform>;
    private readonly flush: origins<FlushCallback, flush>;

    constructor(transform: owned<ChunkTransform>, flush: owned<FlushCallback>) {
        this.transform = move(transform);
        this.flush = move(flush);
    }

    apply(chunk: owned<uint8[]>): Task<uint8[]> {
        return this.transform(move(chunk));
    }

    async applyFlush(): Task<uint8[] | null> {
        if (this.flush === null) {
            return null;
        }
        const pending = this.flush();
        const chunk = await move(pending);
        return move(chunk);
    }
}

export class TransformState {
    queue: WriteQueue;
    output: ByteQueue;
    outputWaiters: WaiterSet;
    spaceWaiters: WaiterSet;
    writeWaiters: WaiterSet;
    finishWaiters: WaiterSet;
    closed: boolean;
    readBusy: boolean;
    writeDone: boolean;
    errorText: string | null;
    highWaterMark: uint32;

    constructor(highWaterMark: uint32) {
        this.queue = new WriteQueue();
        this.output = new ByteQueue();
        this.outputWaiters = new WaiterSet();
        this.spaceWaiters = new WaiterSet();
        this.writeWaiters = new WaiterSet();
        this.finishWaiters = new WaiterSet();
        this.closed = false;
        this.readBusy = false;
        this.writeDone = false;
        this.errorText = null;
        this.highWaterMark = highWaterMark;
    }

    complete(): boolean {
        return this.writeDone && this.output.isEmpty();
    }
}

export function reserve(state: Rc<Mutex<TransformState>>, ending: boolean): WaitTicket | null {
    let guard = state.value.lock();
    const closed = guard.value.closed;
    const failure = guard.value.errorText.clone();
    return guard.value.queue.reserve(ending, closed, failure);
}

export async function waitForTurn(state: Rc<Mutex<TransformState>>, ticket: WaitTicket): Task<void> {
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

export async function waitWriteEnded(state: Rc<Mutex<TransformState>>): Task<void> {
    const live = state.clone();
    while (true) {
        let ticket: WaitTicket | null = null;
        {
            let guard = live.value.lock();
            const errorText = guard.value.errorText;
            if (errorText !== null) {
                throw new Error(errorText);
            }
            if (!guard.value.writeDone) {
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

export async function waitForSpace(state: Rc<Mutex<TransformState>>): Task<void> {
    const live = state.clone();
    while (true) {
        let ticket: WaitTicket | null = null;
        {
            let guard = live.value.lock();
            const errorText = guard.value.errorText;
            if (errorText !== null) {
                throw new Error(errorText);
            }
            if (guard.value.output.backpressured(guard.value.highWaterMark)) {
                ticket = guard.value.spaceWaiters.add();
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
            guard.value.spaceWaiters.remove(pending.id);
        }
    }
}

export function stop(state: mut<TransformState>): Wake[] {
    let wakes: Wake[] = [];
    state.output.clear();
    const a = state.outputWaiters.drain();
    appendWakes(wakes, move(a));
    const b = state.spaceWaiters.drain();
    appendWakes(wakes, move(b));
    const c = state.writeWaiters.drain();
    appendWakes(wakes, move(c));
    const d = state.finishWaiters.drain();
    appendWakes(wakes, move(d));
    const e = state.queue.tickets.drain();
    appendWakes(wakes, move(e));
    return move(wakes);
}

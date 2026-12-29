import { Mutex } from "common:mutex";
import { replace } from "common:ownership";
import { Rc } from "common:rc";
import { Completion } from "./completion";
import { ReadableSource, StreamStage, WritableSink } from "./contracts";
import { Duplex } from "./duplex";
import { Transfers, transfer } from "./pipeline";
import { chooseError, prematureCloseMessage } from "./state";

class Status {
    closed: boolean;
    readDone: boolean;
    writeDone: boolean;
    error: string | null;

    constructor() {
        this.closed = false;
        this.readDone = false;
        this.writeDone = false;
        this.error = null;
    }
}

// Transfer i drains stage i into stage i + 1. No transfer owns its task.
class Stages implements Transfers {
    private readonly items: origins<StreamStage[], items>;
    private readonly completion: Completion;
    private readonly status: Mutex<Status>;

    constructor(items: owned<StreamStage[]>, completion: Completion) {
        this.items = move(items);
        this.completion = completion.clone();
        this.status = new Mutex<Status>(new Status());
    }

    links(): uint32 {
        return this.items.len() - 1;
    }
    read(link: uint32): Task<uint8[] | null> {
        return this.items[link].read();
    }
    write(link: uint32, data: owned<uint8[]>): Task<void> {
        return this.items[link + 1].write(move(data));
    }
    end(link: uint32): Task<void> {
        return this.items[link + 1].end();
    }

    writeFirst(data: owned<uint8[]>): Task<void> {
        return this.items[0].write(move(data));
    }
    endFirst(): Task<void> {
        return this.items[0].end();
    }

    check(): void {
        let guard = this.status.lock();
        const errorText = guard.value.error;
        if (errorText !== null) {
            throw new Error(errorText);
        }
        if (guard.value.closed) {
            throw new Error(prematureCloseMessage());
        }
    }

    complete(reading: boolean): boolean {
        let guard = this.status.lock();
        if (reading) {
            guard.value.readDone = true;
        } else {
            guard.value.writeDone = true;
        }
        return guard.value.readDone && guard.value.writeDone;
    }

    fail(message: string): void {
        this.close(message);
    }

    close(cause: string | null): void {
        {
            let guard = this.status.lock();
            if (guard.value.closed) {
                return;
            }
            guard.value.closed = true;
            guard.value.error = cause.clone();
        }
        // Stage code may wake other readers. Never hold a guard across it.
        let failure = cause.clone();
        let next = this.items.len();
        while (next > 0) {
            next -= 1;
            try {
                this.items[next].close();
            } catch (error) {
                failure = chooseError(failure, error.message);
            }
        }
        if (failure !== null) {
            {
                let guard = this.status.lock();
                guard.value.error = failure.clone();
            }
            this.completion.fail(failure);
            if (cause === null) {
                throw new Error(move(failure));
            }
        }
    }
}

async function pump(stages: owned<Rc<Stages>>): Task<void> {
    try {
        await transfer(stages.clone());
    } catch (error) {
        stages.value.fail(error.message);
    }
}

class Pending {
    task: Task<void> | null;

    constructor(stages: owned<Rc<Stages>>) {
        this.task = null;
        if (stages.value.links() > 0) {
            this.task = pump(move(stages));
        }
    }
}

// Only the outer endpoints hold this owner. Closing either endpoint releases
// the transfer task outside the lock, even if a stage fails to close.
class Composition {
    readonly stages: Rc<Stages>;
    private readonly pending: Mutex<Pending>;

    constructor(stages: owned<Rc<Stages>>) {
        this.pending = new Mutex<Pending>(new Pending(stages.clone()));
        this.stages = move(stages);
    }

    close(): void {
        let task: Task<void> | null = null;
        {
            let guard = this.pending.lock();
            task = replace(guard.value.task, null);
        }
        this.stages.value.close(null);
    }
}

class Port implements ReadableSource, WritableSink {
    private readonly owner: Rc<Composition>;

    constructor(owner: owned<Rc<Composition>>) {
        this.owner = move(owner);
    }

    async read(): Task<uint8[] | null> {
        const owner = this.owner.clone();
        const stages = owner.value.stages.clone();
        stages.value.check();
        try {
            const data = await stages.value.read(stages.value.links());
            stages.value.check();
            if (data === null && stages.value.complete(true)) {
                owner.value.close();
            }
            return move(data);
        } catch (error) {
            stages.value.fail(error.message);
            stages.value.check();
            throw move(error);
        }
    }

    async write(data: owned<uint8[]>): Task<void> {
        const stages = this.owner.value.stages.clone();
        stages.value.check();
        try {
            await stages.value.writeFirst(move(data));
            stages.value.check();
        } catch (error) {
            stages.value.fail(error.message);
            stages.value.check();
            throw move(error);
        }
    }

    async end(): Task<void> {
        const owner = this.owner.clone();
        const stages = owner.value.stages.clone();
        stages.value.check();
        try {
            await stages.value.endFirst();
            stages.value.check();
            if (stages.value.complete(false)) {
                owner.value.close();
            }
        } catch (error) {
            stages.value.fail(error.message);
            stages.value.check();
            throw move(error);
        }
    }

    close(): void {
        this.owner.value.close();
    }
}

export function compose(first: owned<StreamStage>, ...others: owned<StreamStage[]>): Duplex {
    const items: StreamStage[] = [move(first), ...move(others)];
    const completion = new Completion(true, true);
    const stages = new Rc<Stages>(new Stages(move(items), completion));
    const owner = new Rc<Composition>(new Composition(move(stages)));
    return new Duplex(new Port(owner.clone()), new Port(move(owner)), completion);
}

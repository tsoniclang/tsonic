import { Mutex } from "lang:threads";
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
        this.completion = copy(completion);
        this.status = new Mutex<Status>(new Status());
    }

    links(): uint32 { return this.items.count - 1; }
    read(link: uint32): Task<uint8[] | null> { return this.items[link].read(); }
    write(link: uint32, data: owned<uint8[]>): Task<void> { return this.items[link + 1].write(move(data)); }
    end(link: uint32): Task<void> { return this.items[link + 1].end(); }

    writeFirst(data: owned<uint8[]>): Task<void> { return this.items[0].write(move(data)); }
    endFirst(): Task<void> { return this.items[0].end(); }

    check(): void {
        using guard = this.status.lock();
        if (guard.value.error !== null) throw new Error(copy(guard.value.error));
        if (guard.value.closed) throw new Error(prematureCloseMessage());
    }

    complete(reading: boolean): boolean {
        using guard = this.status.lock();
        if (reading) guard.value.readDone = true;
        else guard.value.writeDone = true;
        return guard.value.readDone && guard.value.writeDone;
    }

    fail(message: string): void {
        this.close(message);
    }

    close(cause: string | null): void {
        {
            using guard = this.status.lock();
            if (guard.value.closed) return;
            guard.value.closed = true;
            guard.value.error = copy(cause);
        }
        // Stage code may wake other readers. Never hold a guard across it.
        let failure = copy(cause);
        let next = this.items.count;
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
                using guard = this.status.lock();
                guard.value.error = copy(failure);
            }
            this.completion.fail(failure);
            if (cause === null) throw new Error(move(failure));
        }
    }
}

async function pump(stages: owned<Shared<Stages>>): Task<void> {
    try {
        await transfer(copy(stages));
    } catch (error) {
        stages.value.fail(error.message);
    }
}

class Pending {
    task: Task<void> | null;

    constructor(stages: owned<Shared<Stages>>) {
        this.task = null;
        if (stages.value.links() > 0) this.task = pump(move(stages));
    }
}

// Only the outer endpoints hold this owner. Closing either endpoint releases
// the transfer task outside the lock, even if a stage fails to close.
class Composition {
    readonly stages: Shared<Stages>;
    private readonly pending: Mutex<Pending>;

    constructor(stages: owned<Shared<Stages>>) {
        this.pending = new Mutex<Pending>(new Pending(copy(stages)));
        this.stages = move(stages);
    }

    close(): void {
        let task: Task<void> | null = null;
        {
            using guard = this.pending.lock();
            task = replace(guard.value.task, null);
        }
        this.stages.value.close(null);
    }
}

class Port implements ReadableSource, WritableSink {
    private readonly owner: Shared<Composition>;

    constructor(owner: owned<Shared<Composition>>) {
        this.owner = move(owner);
    }

    async read(): Task<uint8[] | null> {
        const owner = copy(this.owner);
        const stages = copy(owner.value.stages);
        stages.value.check();
        try {
            const data = await stages.value.read(stages.value.links());
            stages.value.check();
            if (data === null && stages.value.complete(true)) owner.value.close();
            return move(data);
        } catch (error) {
            stages.value.fail(error.message);
            stages.value.check();
            throw move(error);
        }
    }

    async write(data: owned<uint8[]>): Task<void> {
        const stages = copy(this.owner.value.stages);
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
        const owner = copy(this.owner);
        const stages = copy(owner.value.stages);
        stages.value.check();
        try {
            await stages.value.endFirst();
            stages.value.check();
            if (stages.value.complete(false)) owner.value.close();
        } catch (error) {
            stages.value.fail(error.message);
            stages.value.check();
            throw move(error);
        }
    }

    close(): void { this.owner.value.close(); }
}

export function compose(first: owned<StreamStage>, ...others: owned<StreamStage[]>): Duplex {
    const items: StreamStage[] = [move(first), ...move(others)];
    const completion = new Completion(true, true);
    const stages = new Shared<Stages>(new Stages(move(items), completion));
    const owner = new Shared<Composition>(new Composition(move(stages)));
    return new Duplex(new Port(copy(owner)), new Port(move(owner)), completion);
}

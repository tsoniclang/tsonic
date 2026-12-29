import { Arc } from "common:arc";
import { Atomic } from "common:atomic";
import { executor, process, slot, spawn, thread } from "common:threads";
import { drop } from "lang:classes";
import { stdout } from "node:process";

class Local {
    private readonly drops: Arc<Atomic<uint32>>;
    constructor(drops: owned<Arc<Atomic<uint32>>>) {
        this.drops = move(drops);
    }
    @drop
    release(this: mut<Local>): void {
        this.drops.value.fetchAdd(1);
    }
}

class Resident {
    readonly bit: uint32;
    private readonly retired: Arc<Atomic<uint32>>;
    constructor(bit: uint32, retired: owned<Arc<Atomic<uint32>>>) {
        this.bit = bit;
        this.retired = move(retired);
    }

    @drop
    release(this: mut<Resident>): void {
        // A lost release leaves the transcript incomplete. Do not open a console slot here.
        const old = this.retired.value.fetchAdd(this.bit);
        try {
            if (old + this.bit === 3) {
                stdout().write("retired\n");
            } else if (old !== 0) {
                stdout().write("duplicate\n");
            }
        } catch {
            // A failed write also fails the exact stdout expectation.
        }
    }
}

function fail(): Local {
    throw new Error("factory");
}

function child(count: Arc<Atomic<uint32>>): void {
    let failed = false;
    try {
        slot<Local>(thread, fail);
    } catch (error) {
        if (error.message !== "factory") {
            throw move(error);
        }
        failed = true;
    }
    if (!failed) {
        throw new Error("silent initialization failure");
    }
    const saved = count.clone();
    slot<Local>(
        thread,
        move(() => new Local(saved.clone())),
    );
    slot<Local>(thread, fail);
    if (count.value.load() !== 0) {
        throw new Error("released before thread exit");
    }
}

export function main(): void {
    const drops = new Arc<Atomic<uint32>>(new Atomic<uint32>(0));
    const a = drops.clone();
    const b = drops.clone();
    const first = spawn(() => child(a));
    const second = spawn(() => child(b));
    move(first).join();
    move(second).join();
    if (drops.value.load() !== 2) {
        throw new Error("thread slot survived join");
    }

    const retired = new Arc<Atomic<uint32>>(new Atomic<uint32>(0));
    const proc = retired.clone();
    const loop = retired.clone();
    slot<Resident>(
        process,
        move(() => new Resident(1, proc.clone())),
    );
    slot<Resident>(
        executor,
        move(() => new Resident(2, loop.clone())),
    );
    if (retired.value.load() !== 0) {
        throw new Error("lifetime ended with the local handle");
    }
}

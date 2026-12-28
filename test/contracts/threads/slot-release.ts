import { slot, thread, process, executor, spawn } from "common:threads";
import { Atomic } from "lang:threads";
import { drop } from "lang:classes";
import { stdout } from "node:process";

class Local {
    private readonly drops: Shared<Atomic<uint32>>;
    constructor(drops: owned<Shared<Atomic<uint32>>>) { this.drops = move(drops); }
    @drop
    release(this: mut<Local>): void { this.drops.value.fetchAdd(1); }
}

class Resident {
    readonly bit: uint32;
    private readonly retired: Shared<Atomic<uint32>>;
    constructor(bit: uint32, retired: owned<Shared<Atomic<uint32>>>) {
        this.bit = bit;
        this.retired = move(retired);
    }

    @drop
    release(this: mut<Resident>): void {
        // A lost release leaves the transcript incomplete. Do not open a console slot here.
        const old = this.retired.value.fetchAdd(this.bit);
        try {
            if (old + this.bit === 3) stdout().write("retired\n");
            else if (old !== 0) stdout().write("duplicate\n");
        } catch {
            // A failed write also fails the exact stdout expectation.
        }
    }
}

function fail(): Local { throw new Error("factory"); }

function child(count: Shared<Atomic<uint32>>): void {
    let failed = false;
    try { slot<Local>(thread, fail); }
    catch (error) {
        if (error.message !== "factory") throw move(error);
        failed = true;
    }
    if (!failed) throw new Error("silent initialization failure");
    const saved = copy(count);
    slot<Local>(thread, move(() => new Local(copy(saved))));
    slot<Local>(thread, fail);
    if (count.value.load() !== 0) throw new Error("released before thread exit");
}

export function main(): void {
    const drops = new Shared<Atomic<uint32>>(new Atomic<uint32>(0));
    const a = copy(drops);
    const b = copy(drops);
    const first = spawn<void>(() => child(a));
    const second = spawn<void>(() => child(b));
    move(first).join();
    move(second).join();
    if (drops.value.load() !== 2) throw new Error("thread slot survived join");

    const retired = new Shared<Atomic<uint32>>(new Atomic<uint32>(0));
    const proc = copy(retired);
    const loop = copy(retired);
    slot<Resident>(process, move(() => new Resident(1, copy(proc))));
    slot<Resident>(executor, move(() => new Resident(2, copy(loop))));
    if (retired.value.load() !== 0) throw new Error("lifetime ended with the local handle");
}

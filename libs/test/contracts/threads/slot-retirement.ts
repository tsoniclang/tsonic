import { slot, executor, thread, spawn } from "common:threads";
import { Arc } from "common:arc";
import { Atomic } from "common:atomic";
import { drop } from "lang:classes";
import { stdout } from "node:process";

class PlainEnd {
    readonly n: Arc<Atomic<uint32>>;
    constructor(n: Arc<Atomic<uint32>>) {
        this.n = n.clone();
    }
    @drop release(this: mut<PlainEnd>): void {
        this.n.value.fetchAdd(1);
    }
}

class LocalEnd {
    readonly n: Arc<Atomic<uint32>>;
    constructor(n: Arc<Atomic<uint32>>) {
        this.n = n.clone();
    }
    @drop release(this: mut<LocalEnd>): void {
        try {
            slot<uint32>(executor, (): uint32 => 0);
        } catch {}
        this.n.value.fetchAdd(2);
        try {
            stdout().write("local end\n");
        } catch {}
    }
}

function install(n: Arc<Atomic<uint32>>): void {
    const a = n.clone();
    const b = n.clone();
    slot<PlainEnd>(
        thread,
        move(() => new PlainEnd(a)),
    );
    slot<LocalEnd>(
        executor,
        move(() => new LocalEnd(b)),
    );
    if (n.value.load() !== 0) {
        throw new Error("early retirement");
    }
}

export function main(): void {
    const worker = new Arc<Atomic<uint32>>(new Atomic<uint32>(0));
    const copy = worker.clone();
    const task = spawn(() => install(copy));
    move(task).join();
    if (worker.value.load() !== 3) {
        throw new Error("worker retirement");
    }
    const root = new Arc<Atomic<uint32>>(new Atomic<uint32>(0));
    install(root);
}

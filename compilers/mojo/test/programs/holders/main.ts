import { spawn } from "common:threads";
import { checkWorker, markCaller } from "./worker.js";
import { print } from "./console.js";
import { Arc } from "common:arc";
import { Atomic } from "common:atomic";
import { Mutex } from "common:mutex";
import { drop } from "lang:classes";
import { sleep } from "./later.js";

interface Read {
    read(): int32;
}

class Token implements Read {
    value: int32;
    ends: Arc<Atomic<int32>>;

    constructor(value: int32, ends: Arc<Atomic<int32>>) {
        this.value = value;
        this.ends = ends.clone();
    }

    read(): int32 {
        return this.value;
    }
    @drop end(this: mut<Token>): void {
        this.ends.value.store(this.ends.value.load() + 1);
    }
}

// Each worker makes the holder on its own stack. No function or loan crosses to it.
function exercise(which: int32, n: int32, ends: Arc<Atomic<int32>>): int32 {
    if (which === 0) {
        const item = new Token(n, ends);
        const read = (): int32 => item.value;
        return read();
    }
    if (which === 1) {
        const item = new Token(n, ends);
        const read = move((): int32 => item.value);
        return read();
    }
    if (which === 2) {
        const item = new Token(n, ends);
        const loan: borrow<Token> = item;
        return loan.value;
    }
    if (which === 3) {
        const item = new Token(n, ends);
        return item.value;
    }
    if (which === 4) {
        const reader: Read = new Token(n, ends);
        return reader.read();
    }
    const gate = new Mutex<Token>(new Token(0, ends));
    {
        let held = gate.lock();
        held.value.value = n;
    }
    let again = gate.lock();
    return again.value.value;
}

export async function run(which: owned<int32>): Task<int32> {
    const ends = new Arc<Atomic<int32>>(new Atomic<int32>(0));
    await sleep(0);
    const value = exercise(which, which + 4, ends);
    return value * 10 + ends.value.load();
}

async function exerciseOnWorker(which: owned<int32>): Task<void> {
    checkWorker();
    const answer = await run(which);
    print(`${answer}`);
}

export function main(): void {
    markCaller();
    for (let i: int32 = 0; i < 6; i += 1) {
        const which = i;
        const job = spawn(
            move((): void => {
                exerciseOnWorker(which);
            }),
        );
        move(job).join();
    }
}

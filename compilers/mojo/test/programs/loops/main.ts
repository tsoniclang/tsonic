import { spawn } from "common:threads";
import { checkWorker, markCaller } from "./worker.js";
import { Arc } from "common:arc";
import { Atomic } from "common:atomic";
import { print } from "./console.js";
import { AsyncSequence } from "lang:sequences";
import { sleep, twice } from "./later.js";

async function* parts(count: owned<int32>): AsyncSequence<int32> {
    for (let i: int32 = 0; i < count; i += 1) {
        await sleep(1);
        yield await twice(i);
    }
}

export async function sum(count: int32): Task<int32> {
    let result: int32 = 0;
    for await (const part of parts(count)) {
        result += part;
    }
    return result;
}

export async function wrong(names: string[]): Task<string> {
    return names[1];
}

async function compute(count: owned<int32>, result: owned<Arc<Atomic<int32>>>): Task<void> {
    checkWorker();
    const value = await sum(count);
    result.value.store(value);
}

export async function main(): Task<void> {
    markCaller();
    const first = new Arc<Atomic<int32>>(new Atomic<int32>(0));
    const second = new Arc<Atomic<int32>>(new Atomic<int32>(0));
    const one = first.clone();
    const two = second.clone();
    const a = spawn(
        move((): void => {
            compute(20, move(one));
        }),
    );
    const b = spawn(
        move((): void => {
            compute(21, move(two));
        }),
    );
    move(a).join();
    move(b).join();
    print(`${first.value.load()} ${second.value.load()}`);
    print(await wrong(["only one"]));
}

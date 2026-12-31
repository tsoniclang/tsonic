import { Sequence, AsyncSequence } from "lang:sequences";
import { Wake } from "common:tasks/completion";
import { drop } from "lang:classes";
import { closed as channelClosed, print, refused, sleep, twice } from "./later.js";

class Trace {
    readonly name: string;

    constructor(name: string) {
        this.name = name;
    }
    @drop end(this: mut<Trace>): void {
        print(`end of ${this.name}`);
    }
}

async function ended(value: int32): Task<int32> {
    return value;
}

// Every task has ended when it is waited for, so nothing goes through the loop.
async function many(): Task<int32> {
    let sum: int32 = 0;
    for (let i: int32 = 0; i < 1_000_000; i += 1) {
        sum = (sum % 1000) + (await ended(i % 7));
    }
    return sum;
}

async function slow(name: owned<string>, time: uint32): Task<string> {
    const trace = new Trace(`${name} (body)`);
    print(`${name} begins`);
    await sleep(time);
    print(`${name} goes on after ${trace.name}`);
    return `${name} done`;
}

// 1,000 tasks that wait for each other, each inside the one before.
async function deep(count: int32): Task<int32> {
    if (count === 0) {
        await sleep(1);
        return 0;
    }
    return (await deep(count - 1)) + 1;
}

async function closed(): Task<void> {
    const waiting = slow("closed", 60_000);
    const other = slow("taken", 1);
    print(await move(other));
    print("leaves with a task that waits");
}

async function* steps(count: owned<int32>): AsyncSequence<int32> {
    const trace = new Trace("steps");
    for (let i: int32 = 0; i < count; i += 1) {
        await sleep(1);
        yield i * i;
    }
    print(`all of ${trace.name}`);
}

function* names(): Sequence<string> {
    const trace = new Trace("names");
    yield "one";
    yield "two";
    print(`all of ${trace.name}`);
}

async function loops(): Task<void> {
    for await (const step of steps(3)) {
        print(`step ${step}`);
    }
    for await (const step of steps(100)) {
        if (step === 4) {
            break;
        }
    }
    for (const name of names()) {
        print(name);
    }
    for (const name of names()) {
        break;
    }
    const unused = names();
}

async function failures(): Task<void> {
    print(`closed: ${await channelClosed()}`);
    try {
        print(`${await refused()}`);
    } catch (error) {
        print(`caught: ${error.message}`);
    }
    try {
        await failing();
    } catch (error) {
        print(`caught: ${error.message}`);
    } finally {
        print("finally");
    }
}

async function failing(): Task<void> {
    const trace = new Trace("failing");
    await sleep(1);
    throw new Error(`from ${trace.name}`);
}

// After the timer, the current poll already owns the continuation.
// Delivery goes to the retained child before await takes its registration.
async function deliveredBeforeTakeover(): Task<void> {
    const signal = new Wake();
    const pending = signal.wait();
    await sleep(1);
    signal.wake();
    await move(pending);
}

export async function main(): Task<void> {
    await deliveredBeforeTakeover();
    print(`${await many()}`);
    print(`${await deep(1000)}`);
    print(await slow("first", 2));
    print(`${await twice(21)}`);
    await closed();
    await loops();
    await failures();
}

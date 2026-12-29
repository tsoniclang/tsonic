import { AsyncSequence } from "lang:sequences";
import { drop } from "lang:classes";
// A handler of a library fails while tasks, a sequence and a loop over it wait. Everything is closed before the failure is reported.
import { fail, print, sleep } from "./later.js";

class Trace {
    name: string;
    constructor(name: string) {
        this.name = name;
    }
    @drop end(this: mut<Trace>): void {
        print(`end of ${this.name}`);
    }
}

async function* numbers(): AsyncSequence<int32> {
    const trace = new Trace("numbers");
    try {
        yield 1;
        await sleep(60000);
        yield 2;
    } finally {
        print("numbers cleanup");
    }
}

async function inner(): Task<int32> {
    let sum = 0;
    try {
        for await (const number of numbers()) {
            print(`${number}`);
            sum += number;
        }
    } catch (error) {
        print("not here");
    } finally {
        print("inner cleanup");
    }
    return sum;
}

export async function main(): Task<void> {
    const trace = new Trace("main");
    const other = inner();
    fail(1);
    try {
        await sleep(60000);
    } finally {
        print("main cleanup");
    }
    print(`${await move(other)}`);
}

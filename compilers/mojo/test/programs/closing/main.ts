import { Sequence, AsyncSequence } from "lang:sequences";
import { drop } from "lang:classes";
import { print, sleep } from "./later.js";

class Mark {
    readonly name: string;

    constructor(name: string) {
        this.name = name;
    }
    @drop end(this: mut<Mark>): void {
        print(`end of ${this.name}`);
    }
}

// Only a cleanup that is written can fail.
function cleanup(name: string, bad: boolean): void {
    print(`cleanup of ${name}`);
    if (bad) {
        throw new Error(`${name} failed`);
    }
}

async function inner(bad: boolean): Task<Mark> {
    const mark = new Mark("inner");
    try {
        await sleep(60_000);
        print(mark.name);
        return new Mark("never");
    } finally {
        cleanup("inner", bad);
    }
}

async function outer(first: boolean, second: boolean): Task<Mark> {
    const mark = new Mark("outer");
    try {
        return await inner(first);
    } catch (error) {
        print(`a handler never sees the close: ${mark.name}`);
        return new Mark("never");
    } finally {
        cleanup("outer", second);
    }
}

async function ended(): Task<Mark> {
    return new Mark("result");
}

function* items(input: owned<Mark>, bad: owned<boolean>): Sequence<Mark> {
    const mark = new Mark("items");
    print(`${input.name} goes in`);
    try {
        yield new Mark("item");
        print(mark.name);
    } finally {
        cleanup("items", bad);
    }
}

async function* later(input: owned<Mark>, bad: owned<boolean>): AsyncSequence<Mark> {
    const mark = new Mark("later");
    print(`${input.name} goes in`);
    try {
        await sleep(1);
        yield new Mark("item");
        print(mark.name);
    } finally {
        cleanup("later", bad);
    }
}

// Closes something in the state with this number.
async function close(state: int32, bad: boolean): Task<void> {
    if (state === 0) {
        const unused = items(new Mark("input"), bad);
    } else if (state === 1) {
        const unused = later(new Mark("input"), bad);
    } else if (state === 2) {
        const waiting = outer(bad, false);
    } else if (state === 3) {
        const waiting = outer(bad, bad);
    } else if (state === 4) {
        for (const item of items(new Mark("input"), bad)) {
            break;
        }
    } else if (state === 5) {
        for await (const item of later(new Mark("input"), bad)) {
            break;
        }
    } else {
        const over = ended();
    }
}

async function tried(state: int32, bad: boolean): Task<void> {
    print(`state ${state}, ${bad ? "with" : "without"} an error`);
    try {
        await close(state, bad);
    } catch (error) {
        print(`caught: ${error.message}`);
    }
}

export async function main(): Task<void> {
    for (let state: int32 = 0; state < 7; state += 1) {
        await tried(state, false);
        await tried(state, true);
    }
    // The program ends with an error, and a task that waits is closed with another one, which is the last.
    const waiting = outer(false, true);
    throw new Error("the first error");
}

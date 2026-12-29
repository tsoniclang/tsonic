import { Atomic } from "common:atomic";
import { scope } from "common:threads";
function first(completed: Atomic<uint32>, ready: Atomic<boolean>, fail: boolean): void {
    while (!ready.load()) {}
    completed.fetchAdd(1);
    if (fail) {
        throw new Error("first worker");
    }
}

function second(completed: Atomic<uint32>, ready: Atomic<boolean>, fail: boolean): void {
    completed.fetchAdd(1);
    ready.store(true);
    if (fail) {
        throw new Error("second worker");
    }
}

function run(workerFails: boolean, bodyFails: boolean, expected: string): void {
    const completed = new Atomic<uint32>(0);
    const ready = new Atomic<boolean>(false);
    try {
        scope(group => {
            group.spawn(() => first(completed, ready, workerFails));
            group.spawn(() => second(completed, ready, workerFails));
            if (bodyFails) {
                throw new Error("body");
            }
        });
    } catch (error) {
        if (error.message !== expected) {
            throw move(error);
        }
        if (completed.load() !== 2) {
            throw new Error("caught before joining");
        }
        return;
    }
    throw new Error("scope lost a failure");
}

export function main(): void {
    run(true, false, "first worker");
    run(false, true, "body");
    run(true, true, "first worker");
}

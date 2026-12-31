import { scope } from "common:threads";
import { Send, Sync, ThreadBound } from "lang:capabilities";
import { UnsafeCell, enclose } from "lang:cell";
import { Unsafe } from "lang:unsafe";

// The method reads the number through the whole object.
class Held<T> implements Unsafe<Send, Send<T>>, Unsafe<Sync, Send<T>> {
    readonly data: UnsafeCell<T>;
    readonly number: int32;
    constructor(value: owned<T>, number: int32) {
        this.data = enclose(move(value));
        this.number = number;
    }
    read(): int32 {
        return this.number;
    }
}

class Local implements ThreadBound {
    readonly number: int32;
    constructor(number: int32) {
        this.number = number;
    }
}

function check(number: int32): void {
    if (number !== 7) {
        throw new Error("wrong number");
    }
}

// Refuse the other thread, because the arrow lends the whole object and the condition of its promise fails.
export function main(): void {
    const held = new Held<Local>(new Local(1), 7);
    scope(group => {
        group.spawn(() => check(held.read()));
    });
}

import { scope } from "common:threads";
import { Send, Sync, ThreadBound } from "lang:capabilities";
import { UnsafeCell, enclose } from "lang:cell";
import { Unsafe } from "lang:unsafe";

// The cell belongs to the thread that made it. The other thread reads only the number.
class Held<T> implements Unsafe<Send, Send<T>>, Unsafe<Sync, Send<T>> {
    readonly data: UnsafeCell<T>;
    readonly number: int32;
    constructor(value: owned<T>, number: int32) {
        this.data = enclose(move(value));
        this.number = number;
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

// The arrow borrows only the number, which any thread can read. The condition on the whole object is not asked.
export function main(): void {
    const held = new Held<Local>(new Local(1), 7);
    scope(group => {
        group.spawn(() => check(held.number));
    });
}

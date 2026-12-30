import { Send, Sync, ThreadBound } from "lang:capabilities";
import { UnsafeCell, enclose } from "lang:cell";
import { Unsafe } from "lang:unsafe";

// Only its creator touches the cell. The other thread reads the number.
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

// The condition of the promise fails, so the value stays in its own thread. There it works.
export function main(): void {
    const held = new Held<Local>(new Local(1), 7);
    check(held.number);
}

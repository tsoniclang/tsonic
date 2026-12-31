import { scope } from "common:threads";
import { Send, Sync } from "lang:capabilities";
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

class Plain {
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

export function main(): void {
    const held = new Held<Plain>(new Plain(1), 7);
    scope(group => {
        group.spawn(() => check(held.number));
    });
}

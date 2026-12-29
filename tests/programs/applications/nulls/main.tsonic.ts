import { print } from "./console.js";

class Count {
    n: uint32;
    constructor() {
        this.n = 0;
    }
}

// A function that gives only `null` runs also where its result becomes a union.
function note(count: mut<Count>, by: uint32): null {
    count.n += by;
    return null;
}

function text(count: mut<Count>, absent: boolean): string | null {
    if (absent) {
        return note(count, 3);
    }
    return "text";
}

function several(count: mut<Count>): uint32 | boolean | null {
    return note(count, 40);
}

function chosen(count: mut<Count>, absent: boolean): uint32 | string | null {
    return absent ? note(count, 500) : "chosen";
}

export function main(): void {
    let count = new Count();
    const first = text(count, true);
    const second = several(count);
    const third = chosen(count, true);
    print(`${count.n} ${first === null} ${second === null} ${third === null}`);
}

// A function of a library as a value, an owned list and its slice, and a constant without a name that is lent.
import { drop } from "lang:classes";
import { comptime } from "lang:comptime";
import { print } from "./console.js";

class R {
    n: int32;
    next: R[];
    constructor(n: int32) {
        this.n = n;
        this.next = [];
    }
    value(): int32 {
        return this.n;
    }
    @drop end(this: mut<R>): void {
        print(`end ${this.n}`);
    }
}
class Plain {
    n: int32;
    constructor(n: int32) {
        this.n = n;
    }
    value(): int32 {
        return this.n;
    }
    @drop end(this: mut<Plain>): void {
        print(`plain ${this.n}`);
    }
}

function each(rows: string[], f: (x: string) => void): void {
    for (const row of rows) {
        f(row);
    }
}
function owned1(x: owned<int32[]>): uint32 {
    return x.len();
}
function seen(x: Slice<int32>): int32 {
    return x[0];
}
function names(): string[] {
    return ["one", "two"];
}
function second(rows: string[]): string {
    return rows[1];
}

function captured(): (() => int32)[] {
    const first = new R(1);
    const plain = new Plain(2);
    const last = new R(3);
    const other = new Plain(4);
    let result: (() => int32)[] = [];
    result.push(move(() => first.value() + plain.value() + last.value() + other.value()));
    return move(result);
}

export function main(): void {
    each(["a", "b"], print);
    const say: (x: string) => void = print;
    say(second(comptime(names())));
    say(second(comptime(names())));
    let rows: int32[] = [5, 6, 7];
    print(`${seen(rows.slice(1))} ${seen(rows)} ${owned1(move(rows))}`);
    const all = captured();
    print(`${all[0]()}`);
}

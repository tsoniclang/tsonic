// A stored union is read as a wider one, beside an object with an open change and another part of its owner.
import { Copy } from "lang:capabilities";
class Log {
    count: uint32;
    constructor() {
        this.count = 0;
    }
}
class Changer {
    private log: mut<Log, log>;
    private other: mut<Log, other>;
    constructor(log: mut<Log>, other: mut<Log>) {
        this.log = log;
        this.other = other;
    }
    add(this: mut<Changer>, n: uint32): void {
        this.log.count += n;
        this.other.count += 1;
    }
    seen(): uint32 {
        return this.log.count;
    }
}
class First implements Copy {
    readonly text: string;
    constructor(text: string) {
        this.text = text;
    }
}
class Second implements Copy {
    readonly count: uint32;
    constructor() {
        this.count = 2;
    }
}
class Third implements Copy {
    readonly n: uint32;
    constructor(n: uint32) {
        this.n = n;
    }
}
class Invocation implements Copy {
    readonly name: string;
    readonly base: string | null;
    constructor(name: owned<string>, base: owned<string | null>) {
        this.name = name;
        this.base = base;
    }
}
class Apply implements Copy {
    readonly invocation: Invocation;
    readonly target: First | Second | Third;
    constructor(invocation: Invocation, target: First | Second | Third) {
        this.invocation = invocation;
        this.target = target;
    }
}
function mode(
    changer: Changer,
    rows: string[],
    call: Invocation,
    target: First | Second | Third | null,
): boolean | null {
    if (is<First>(target)) {
        return target.text === call.name && call.base === null;
    }
    if (is<Second>(target)) {
        return target.count === rows.len() + changer.seen();
    }
    return null;
}
function discard(changer: mut<Changer>, rows: mut<string[]>): void {
    changer.add(1);
    rows.push("z");
}
function replay(changer: mut<Changer>, rows: mut<string[]>, apply: Apply | null): boolean {
    const writing = apply === null ? false : mode(changer, rows, apply.invocation, apply.target);
    discard(changer, rows);
    if (writing === null) {
        changer.add(1);
    }
    return (writing ?? true) && (apply === null || apply.invocation.base === null);
}
export function main(): void {
    let log = new Log();
    let other = new Log();
    let changer = new Changer(log, other);
    let rows: string[] = [];
    const a = replay(changer, rows, null);
    const b = replay(changer, rows, new Apply(new Invocation("c", null), new First("c")));
    const c = replay(changer, rows, new Apply(new Invocation("c", null), new Second()));
    const d = replay(changer, rows, new Apply(new Invocation("c", null), new Third(1)));
    if (a || !b || c || !d || rows.len() !== 4) {
        throw new Error("replay");
    }
}

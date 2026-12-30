class Box {
    value: int32 | string | null;
    constructor() {
        this.value = null;
    }
}

class Leaf {
    readonly n: int32;
    constructor(n: int32) {
        this.n = n;
    }
    @drop close(this: mut<Leaf>): void {}
}

// Only the union with null is in the cycle.
class Branch {
    readonly next: (Leaf | Branch | null)[];
    constructor(next: owned<Leaf | Branch | null>) {
        this.next = [move(next)];
    }
}

function last<T>(xs: mut<T[]>): T | null {
    return xs.pop();
}

function popped(xs: owned<(int32 | string)[]>): int32 | string | null {
    return xs.pop();
}

function first(xs: owned<(int32 | string)[1]>): int32 | string | null {
    const [x] = move(xs);
    return x;
}

function shown(value: int32 | string | null): string {
    return value === null ? "none" : is<string>(value) ? value : `${value}`;
}

function present(value: int32 | string): string {
    return is<string>(value) ? value : `${value + 1}`;
}

function narrowed(value: int32 | string | null): string {
    return value === null ? "none" : present(value);
}

function depth(branch: Branch): int32 {
    const next: borrow<Leaf | Branch | null> = branch.next[0];
    if (next === null) {
        return 0;
    }
    return is<Leaf>(next) ? next.n : depth(next) + 100;
}

function total(): int32 {
    let trees: (Leaf | Branch)[] = [new Leaf(1), new Branch(new Branch(new Leaf(20)))];
    const taken = trees.pop();
    return taken !== null && is<Branch>(taken) ? depth(taken) : 0;
}

export function run(): string {
    let xs: (int32 | string)[] = [1, "two", 3];
    let box = new Box();
    box.value = last(xs);
    const taken = popped(move(xs));
    const one: (int32 | string)[1] = ["one"];
    const only = first(move(one));
    const sum = total();
    return `${shown(box.value)} ${narrowed(box.value)} ${shown(taken)} ${narrowed(only)} ${narrowed(null)} ${sum}`;
}

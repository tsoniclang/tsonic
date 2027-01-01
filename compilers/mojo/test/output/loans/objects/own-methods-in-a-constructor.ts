// A constructor calls a reading and a changing method of its own object, which holds two loans for change.
class Rows {
    n: int32;
    constructor(n: int32) {
        this.n = n;
    }
}
class Fallible {
    left: mut<Rows, left>;
    right: mut<Rows, right>;
    any: boolean;
    steps: int32;
    constructor(left: mut<Rows>, right: mut<Rows>) {
        this.left = left;
        this.right = right;
        this.any = false;
        this.steps = 0;
        if (this.slot(1) && !this.slot(7)) {
            this.any = true;
        }
        this.flag(2);
        this.flag(3);
    }
    slot(n: int32): boolean {
        return this.left.n === n || this.right.n === n;
    }
    flag(this: mut<Fallible>, n: int32): void {
        this.steps += n;
        join(this.left, this.right);
    }
}
function join(a: mut<Rows>, b: mut<Rows>): void {
    a.n += b.n;
}
export function main(): void {
    let left = new Rows(1);
    let right = new Rows(2);
    {
        const made = new Fallible(left, right);
        if (!made.any || made.steps !== 5) {
            throw new Error("made");
        }
    }
    if (left.n !== 5) {
        throw new Error("left");
    }
}

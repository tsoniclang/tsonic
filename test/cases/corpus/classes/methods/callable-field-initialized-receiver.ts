class Holder {
    step: (v: int32) => int32;
    value: int32;
    constructor(n: int32) {
        this.step = next;
        this.value = n;
        this.value = (this).run();
    }
    run(): int32 { return this.step(this.value); }
}
function next(v: int32): int32 { return v + 1; }
export function run(x: int32): int32 { const holder = new Holder(x); return holder.value; }
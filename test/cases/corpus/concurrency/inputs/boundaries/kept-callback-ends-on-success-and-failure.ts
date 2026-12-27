import { keep, callKept, record, drain } from "./boundary";
class Held {
    n: int32;
    constructor(n: int32) { this.n = n; }
    get(): int32 { return this.n; }
    @drop end(this: mut<Held>): void { record(10); }
}
function save(n: int32): void {
    const held = new Held(n);
    keep(move((): int32 => {
        if (held.get() < 0) throw new Error("call");
        return held.get();
    }));
}
export function run(n: int32): int32 {
    save(n);
    if (drain() !== 0) return -1;
    let result: int32;
    try { result = callKept(); } catch { result = 1; }
    return result + drain();
}
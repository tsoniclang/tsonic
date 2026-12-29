import { Arc } from "common:arc";
class P {
    n: int32;
    m: int32;
    constructor(n: int32) { this.n = n; this.m = n + 1; }
}
function take(s: owned<Arc<P>>): int32 {
    const read = move((): int32 => {
        const n = s.value.n;
        const again = s.clone();
        return n * 10 + again.value.m;
    });
    return read();
}
export function run(): int32 { return take(new Arc<P>(new P(4))); }
// Generated conditions 414, short condition 117 and write 85
class K { n: int32; constructor(n: int32) { this.n = n; } }
class P { n: int32; constructor(n: int32) { this.n = n; } }

class Other { n: int32; constructor(n: int32) { this.n = n; } }
type U = K | P | Other | null;
class Holder {
    value: U;
    constructor(n: int32) { this.value = new P(n); }
    change(this: mut<Holder>): void {
        if (is<K>(this.value) || is<K>(this.value)) this.value = new Other(9);
    }
}
function test(value: U): int32 {
    let n: int32 = 0;
    if (is<K>(value) ? is<K>(value) : is<K>(value)) n += 1;
    if (!is<K>(value) && !is<K>(value) && value !== null) n += 2;
    return n;
}
export function run(): int32 {
    let holder = new Holder(2);
    holder.change();
    return test(holder.value) + (is<P>(holder.value) ? 10 : 0);
}

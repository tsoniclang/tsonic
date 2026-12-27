interface I<X> {}
interface Show { show(): int32; }
class Good<T> implements I<T>, Show {
    n: int32;
    constructor(n: int32) { this.n = n; }
    show(): int32 { return this.n; }
}
type Erased<R extends Show & I<string>> = boolean;
function apply<T extends I<string> & Show>(x: T, enabled: Erased<T>): int32 {
    return enabled ? x.show() : 0;
}
export function run(n: int32): int32 { return apply(new Good<string>(n), true); }
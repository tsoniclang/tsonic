interface Reader { use<T extends Clone>(value: T): origins<T, value>; }
class Read implements Reader { use<U extends Clone>(value: U): origins<U, value> { return value.clone(); } }
function apply<X extends Reader>(r: X, n: int32): int32 { return r.use(n); }
export function run(n: int32): int32 { return apply(new Read(), n); }
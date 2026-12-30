import { typefn } from "lang:comptime";

class Pair<A, B> {}
class Store<T, H extends typefn<1>> {}
type Nested<A> = Store<A, Pair<A, _>>;

function make<F extends typefn<[A: _]>, A>(x: owned<F<A>>): F<A> {
    return move(x);
}
function first(x: Store<int32, Pair<int32, _>>): int32 {
    return 3;
}
function second(x: Store<string, Pair<string, _>>): int32 {
    return 4;
}
export function run(): int32 {
    const x = make<Nested, int32>(new Store<int32, Pair<int32, _>>());
    const y = make<Nested, string>(new Store<string, Pair<string, _>>());
    return first(x) + second(y);
}

import { typefn } from "lang:comptime";

class Use<F extends typefn<1>> {
    apply<T>(x: owned<F<T>>): origins<F<T>, x> {
        return move(x);
    }
}
class Pair<A, B> {
    swap<C>(x: Use<Pair<_, A>>, value: owned<Pair<C, A>>): Pair<C, A> {
        return x.apply<C>(move(value));
    }
}
function one(x: Pair<string, int32>): int32 { return 3; }
function two(x: Pair<int32, string>): int32 { return 4; }

export function run(): int32 {
    const p = new Pair<int32, string>();
    const q = new Pair<string, int32>();
    return one(p.swap<string>(new Use<Pair<_, int32>>(), new Pair<string, int32>())) +
        two(q.swap<int32>(new Use<Pair<_, string>>(), new Pair<int32, string>()));
}

type Flip<L, R> = Pair<R, L>;
type First = Flip<Pair<string, boolean>, string>;
class Pair<A, B> {}
class Other<A, B> {}
type Second = Pair<string, Pair<string, boolean>>;
type Third = Other<string, Pair<string, boolean>>;
type Fourth = Pair<Pair<string, boolean>, string>;
function select(x: First): int32 { return 1; }
function select(x: Third): int32 { return 2; }
function select(x: Fourth): int32 { return 3; }
export function run(): int32 {
    const a: Second = new Pair<string, Pair<string, boolean>>();
    const b = new Other<string, Pair<string, boolean>>();
    const c = new Pair<Pair<string, boolean>, string>();
    return 100 * select(a) + 10 * select(b) + select(c);
}
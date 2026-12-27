const seed: int8 = 7;
class View { n: borrow<int8, x>; constructor(x: int8) { this.n = x; } }
function* one(): Sequence<View> { yield new View(seed); }
type Item = Sequence<View>;
function apply<T>(f: (x: owned<T>) => T, value: owned<T>): origins<T, value> { return f(move(value)); }
function identity(x: owned<Item>): Item { return move(x); }
export function run(): int32 {
    const input: Item = one();
    const first = apply<Item>(identity, move(input));
    const result = apply<Item>((x) => move(x), move(first));
    for (const value of move(result)) return int32(value.n);
    return 0;
}
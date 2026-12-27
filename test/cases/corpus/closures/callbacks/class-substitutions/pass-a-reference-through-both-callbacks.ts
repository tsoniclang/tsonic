@reference class R { n: int32; constructor(n: int32) { this.n = n; } }
type Item = R;
function apply<T>(f: (x: owned<T>) => T, value: owned<T>): origins<T, value> { return f(move(value)); }
function identity(x: owned<Item>): Item { return move(x); }
export function run(): int32 {
    const input: Item = new R(7);
    const first = apply<Item>(identity, move(input));
    const result = apply<Item>((x) => move(x), move(first));
    return result.n;
}
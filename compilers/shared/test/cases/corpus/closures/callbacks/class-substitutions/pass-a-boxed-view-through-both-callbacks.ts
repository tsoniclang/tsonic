const seed: int8 = 7;
class View { n: borrow<int8, x>; constructor(x: int8) { this.n = x; } }
class Box<T> { item: T; constructor(item: owned<T>) { this.item = move(item); } }
type Item = Box<View>;
function apply<T>(f: (x: owned<T>) => T, value: owned<T>): origins<T, value> { return f(move(value)); }
function identity(x: owned<Item>): Item { return move(x); }
export function run(): int32 {
    const input: Item = new Box<View>(new View(seed));
    const first = apply<Item>(identity, move(input));
    const result = apply<Item>((x) => move(x), move(first));
    return int32(result.item.n);
}
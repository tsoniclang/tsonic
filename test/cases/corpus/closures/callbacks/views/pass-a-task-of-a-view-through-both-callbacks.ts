const seed: int8 = 7;
class View { n: borrow<int8, x>; constructor(x: int8) { this.n = x; } }
async function read(): Task<View> { return new View(seed); }
type Item = Task<View>;
function apply<T>(f: (x: owned<T>) => T, value: owned<T>): origins<T, value> { return f(move(value)); }
function identity(x: owned<Item>): Item { return move(x); }
export async function run(): Task<int32> {
    const input: Item = read();
    const first = apply<Item>(identity, move(input));
    const result = apply<Item>((x) => move(x), move(first));
    const value = await move(result);
    return int32(value.n);
}
async function seven(): Task<int32> { return 7; }
type Item = Task<int32>;
function apply<T>(f: (x: owned<T>) => T, value: owned<T>): origins<T, value> { return f(move(value)); }
function identity(x: owned<Item>): Item { return move(x); }
export async function run(): Task<int32> {
    const input: Item = seven();
    const first = apply<Item>(identity, move(input));
    const result = apply<Item>((x) => move(x), move(first));
    return await move(result);
}
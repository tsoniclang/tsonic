import { Index } from "common:index";
type Item = Index<4>;
function apply<T>(f: (x: owned<T>) => T, value: owned<T>): origins<T, value> { return f(move(value)); }
function identity(x: owned<Item>): Item { return move(x); }
export function run(): int32 {
    const index = Index.from<4>(uint32(2));
    if (index === null) return 0;
    const values: int32[4] = [1, 4, 7, 9];
    const input: Item = index;
    const first = apply<Item>(identity, move(input));
    const result = apply<Item>((x) => move(x), move(first));
    return values[result];
}
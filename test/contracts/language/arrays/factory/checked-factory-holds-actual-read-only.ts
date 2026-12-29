import { Index } from "common:index";
function touch(first: mut<uint32>, second: Index<2> | null): uint32 {
    first += 1;
    if (second === null) return first;
    const numbers: uint32[2] = [3, 7];
    return 10 * first + second.of(numbers);
}
export function run(input: uint32): uint32 {
    let value: uint32 = 5;
    return touch(value, Index.from<2>(input));
}
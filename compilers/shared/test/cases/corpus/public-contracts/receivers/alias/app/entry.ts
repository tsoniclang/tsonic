import { pair as withDigit } from "vendor";

function next(n: mut<int32>): int32 {
    n += 1;
    return n;
}
export function run(): int32 {
    let n: int32 = 0;
    const result = next(n).withDigit(next(n));
    return result * 10 + n;
}

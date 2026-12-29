import { later } from "./turn";
export async function run(n: owned<int32>): Task<int32> {
    let sum: int32 = 0;
    for (let i: int32 = 0; i < 3; i += 1) {
        const value = n + i;
        const g = move((): int32 => value);
        await later();
        sum += g();
    }
    return sum;
}
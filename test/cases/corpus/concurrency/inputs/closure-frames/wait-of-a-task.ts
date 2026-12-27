import { later } from "./turn";
export async function run(n: owned<int32>): Task<int32> {
    const g = move((): int32 => n);
    await later();
    return g() + 1;
}
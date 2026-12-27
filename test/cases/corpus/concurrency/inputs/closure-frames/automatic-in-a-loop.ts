import { later } from "./turn";
export async function run(n: int32): Task<string> {
    let result = "";
    for (let i: int32 = 0; i < 2; i += 1) {
        const word = `a string long enough to own storage: ${n + i}`;
        const g = move((): string => word);
        await later();
        result += g();
    }
    return result;
}
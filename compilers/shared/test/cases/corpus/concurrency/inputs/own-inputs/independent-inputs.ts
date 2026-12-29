import { later } from "./turn";
async function read(n: int32, text: string): Task<int32> {
    await later();
    return text === "é" ? n + 1 : 0;
}
export async function run(): Task<int32> {
    let n: int32 = 7;
    let s = "é";
    const job = read(n, s);
    n = 4;
    s = "z";
    return await move(job) + n;
}

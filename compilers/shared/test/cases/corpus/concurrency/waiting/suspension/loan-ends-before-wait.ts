import { later } from "./turn";
async function pause(): Task<int32> { await later(); return 2; }
async function read(xs: int32[]): Task<int32> {
    const x = xs[0];
    const y = await pause();
    return x + y;
}
export async function run(): Task<int32> {
    let xs: int32[] = [7];
    const pending = read(xs);
    xs[0] = 9;
    return (await move(pending)) * 10 + xs[0];
}
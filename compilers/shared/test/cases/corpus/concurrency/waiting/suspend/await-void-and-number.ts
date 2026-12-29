import { later } from "./turn";
async function answer(): Task<int32> { await later(); return 17; }
export async function run(): Task<int32> {
    await later();
    const n = await answer();
    return n;
}
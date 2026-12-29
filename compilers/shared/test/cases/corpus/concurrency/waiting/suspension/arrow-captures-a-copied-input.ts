import { later } from "./turn";
async function pause():Task<int32> { await later(); return 2; }
async function f(x:int32):Task<int32> {
    const cb = ():int32 => x;
    const y = await pause();
    return cb()+y;
}
export async function run(): Task<int32> { return await f(5); }
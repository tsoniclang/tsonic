import { later } from "./turn";
async function pause(): Task<int32> { await later(); return 3; }
export async function run(): Task<int32> {
    const m = new Mutex<int32>(1);
    { using g = m.lock(); g.value += 1; }
    const n = await pause();
    using g = m.lock();
    return g.value + n;
}
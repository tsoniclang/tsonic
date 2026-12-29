import { Mutex } from "common:mutex";
async function next(): Task<int32> { return 1; }

export async function main(): Task<void> {
    const state = new Mutex<int32>(0);
    let guard = state.lock();
    const value = await next();
    guard.value = value;
}

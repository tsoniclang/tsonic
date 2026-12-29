import { Mutex } from "common:mutex";
async function tick(): Task<void> {}
export async function run(m: owned<Mutex<int32>>): Task<void> { { let g = m.lock(); } await tick(); }
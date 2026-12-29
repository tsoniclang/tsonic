import { Mutex } from "common:mutex";
async function pause(): Task<void> {}
export async function run(l: owned<Mutex<int32[]>>): Task<void> { let g = l.lock(); for (const n of g.value) await pause(); }
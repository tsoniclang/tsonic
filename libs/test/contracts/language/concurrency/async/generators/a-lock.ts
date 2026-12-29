import { Mutex } from "common:mutex";
async function* rows(): AsyncSequence<int32> { yield 1; }
export async function run(all: owned<Mutex<int32>>): Task<void> { let held = all.lock(); for await (const n of rows()) {} }
import { Mutex } from "common:mutex";
function* plain(): Sequence<int32> { yield 2; }
export async function* run(all: owned<Mutex<int32>>): AsyncSequence<int32> { let held = all.lock(); yield* plain(); }
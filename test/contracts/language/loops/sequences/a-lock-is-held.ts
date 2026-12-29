import { Mutex } from "common:mutex";
function* inner(): Sequence<int32> { yield 1; }
export function* run(lock: owned<Mutex<int32>>): Sequence<int32> { let held = lock.lock(); yield* inner(); }
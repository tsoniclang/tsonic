function* inner(): Sequence<int32> { yield 1; }
export function* run(lock: owned<Mutex<int32>>): Sequence<int32> { using held = lock.lock(); yield* inner(); }
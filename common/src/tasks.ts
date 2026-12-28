// Register this wait during entry and detach it once on delivery or close.
export declare function suspend(
    register: owned<(resume: owned<(error: owned<Error | null>) => void>) => void>,
    detach: owned<() => void>
): Task<void>;

// Dropping the stop function leaves the task with its background owner.
export declare function background(task: owned<Task<void>>): () => void;

// Offer the original report on this thread without unwinding the dispatch loop.
export declare function uncaught(error: Error): void;

// Drain in insertion order before the next timer callback.
export declare function microtask(callback: owned<() => void>): void;

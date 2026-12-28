type Register = (resume: owned<(error: owned<Error | null>) => void>) => void;
type Detach = () => void;
type Referenced = () => boolean;

// Register during entry and detach once on delivery or close. The optional
// question belongs to the owner and can change its answer while pending.
export declare function suspend(register: owned<Register>, detach: owned<Detach>): Task<void>;
export declare function suspend(register: owned<Register>, detach: owned<Detach>, referenced: owned<Referenced>): Task<void>;

// Dropping the stop function leaves the task with its background owner.
export declare function background(task: owned<Task<void>>): () => void;

// Offer the original report on this thread without unwinding the dispatch loop.
export declare function uncaught(error: owned<Error>): void;

// Drain in insertion order before the next timer callback.
export declare function microtask(callback: owned<() => void>): void;

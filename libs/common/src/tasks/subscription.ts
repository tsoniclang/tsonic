import { attr, native } from "lang:attributes";
export type Register = (resume: owned<(error: owned<Error | null>) => void>) => void;
type Detach = () => void;
type Referenced = () => boolean;

// Register during entry and detach once on delivery or close. The optional
// question belongs to the owner and can change its answer while pending.
attr(
    native({
        runtime: "task.suspend",
        thread: "program",
        executor: "caller",
        requires: "nothing",
        reenters: true,
        fails: true,
        failslater: true,
        failsclose: true,
    }),
    {
        register: native({ keeps: false, calls: ["during"], accepts: "native" }),
        detach: native({ keeps: true, calls: ["later"], accepts: "native" }),
    },
);
export declare function suspend(register: owned<Register>, detach: owned<Detach>): Task<void>;
attr(
    native({
        runtime: "task.suspend",
        thread: "program",
        executor: "caller",
        requires: "nothing",
        reenters: true,
        fails: true,
        failslater: true,
        failsclose: true,
    }),
    {
        register: native({ keeps: false, calls: ["during"], accepts: "native" }),
        detach: native({ keeps: true, calls: ["later"], accepts: "native" }),
        referenced: native({ keeps: true, calls: ["later", "repeated"], accepts: "native" }),
    },
);
export declare function suspend(
    register: owned<Register>,
    detach: owned<Detach>,
    referenced: owned<Referenced>,
): Task<void>;

// Dropping the stop function leaves the task with its background owner.
attr(
    native({
        runtime: "task.background",
        thread: "program",
        executor: "caller",
        requires: "nothing",
        reenters: false,
        fails: true,
    }),
    {
        task: native({ keeps: true }),
    },
);
export declare function background(task: owned<Task<void>>): () => void;

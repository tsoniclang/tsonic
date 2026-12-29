import { Send } from "lang:capabilities";
import { once } from "lang:ownership";
import { Handle, start } from "platform:threads";
import { dispatch } from "./notice";
import { Arc } from "../arc";
import { Mutex } from "../mutex";
import { replace } from "../ownership";

type Job<T> = once<() => T> & Send;
type Work<T> = { run: Job<void>; finish: Job<T> };

class Completion {
    failure: Error | null;
    constructor() {
        this.failure = null;
    }

    check(this: mut<Completion>): void {
        const error = replace(this.failure, null);
        if (error !== null) {
            throw move(error);
        }
    }
}

type Result<T> = { status: Completion; slot: { value: T } | null };

// The job runs without a guard. Only its publication and the one
// extraction hold the grant. The native worker never sees a payload.
function execute<T extends Send>(owner: Arc<Mutex<Result<T>>>, job: owned<Job<T>>): void {
    try {
        const value = job();
        let guard = owner.value.lock();
        guard.value.slot = { value: move(value) };
    } catch (error) {
        let guard = owner.value.lock();
        guard.value.status.failure = move(error);
    }
}

function extract<T extends Send>(owner: Arc<Mutex<Result<T>>>): T {
    let guard = owner.value.lock();
    guard.value.status.check();
    const slot = replace(guard.value.slot, null);
    if (slot === null) {
        throw new Error("The job did not publish a result");
    }
    const { value } = move(slot);
    return move(value);
}

function returning<T extends Send>(job: owned<Job<T>>): Work<T> {
    const owner = new Arc<Mutex<Result<T>>>(new Mutex<Result<T>>({ status: new Completion(), slot: null }));
    const worker = owner.clone();
    return {
        run: move((): void => {
            execute<T>(worker, move(job));
        }),
        finish: move((): T => extract<T>(owner)),
    };
}

function action(job: owned<Job<void>>): Work<void> {
    const owner = new Arc<Mutex<Completion>>(new Mutex<Completion>(new Completion()));
    const worker = owner.clone();
    return {
        run: move((): void => {
            try {
                job();
            } catch (error) {
                let guard = worker.value.lock();
                guard.value.failure = move(error);
            }
        }),
        finish: move((): void => {
            let guard = owner.value.lock();
            guard.value.check();
        }),
    };
}

export class Thread<T extends Send> {
    private pending: { handle: Handle; finish: Job<T> } | null;

    constructor(work: owned<Work<T>>) {
        const { run, finish } = move(work);
        this.pending = { handle: start(move(run)), finish: move(finish) };
    }

    join(this: owned<Thread<T>>): T {
        const pending = replace(this.pending, null);
        if (pending === null) {
            throw new Error("Missing thread handle");
        }
        const { handle, finish } = move(pending);
        move(handle).join();
        return finish();
    }
}

export function spawn(job: owned<Job<void>>): Thread<void> {
    return new Thread<void>(action(move(job)));
}

export function spawn<T extends Send>(job: owned<Job<T>>): Thread<T> {
    return new Thread<T>(returning<T>(move(job)));
}

export async function pooled(job: owned<Job<void>>): Task<void> {
    const { run, finish } = action(move(job));
    await dispatch(move(run));
    finish();
}

export async function pooled<T extends Send>(job: owned<Job<T>>): Task<T> {
    const { run, finish } = returning<T>(move(job));
    await dispatch(move(run));
    return finish();
}

import { install } from "common:tasks/install";
import { suspend, microtask } from "common:tasks";
import { Rc } from "common:rc";
import { Cell } from "common:cell";
function turn(): Task<void> {
    return suspend(
        (resume: owned<(error: owned<Error | null>) => void>): void => {
            microtask(
                move((): void => {
                    resume(null);
                }),
            );
        },
        (): void => {},
    );
}
export async function main(): Task<void> {
    await installations();
    const count = new Rc<Cell<uint32>>(new Cell<uint32>(0));
    const detached = count.clone();
    const work = suspend(
        (resume: owned<(error: owned<Error | null>) => void>): void => {
            resume(null);
        },
        move((): void => {
            detached.value.set(detached.value.get() + 1);
        }),
    );
    await move(work);
    if (count.value.get() !== 1) {
        throw new Error("Detach");
    }
    await turn();
}

// The same owner handles multiple subscriptions. A stop revokes exactly one ticket.
function watch(count: Rc<Cell<uint32>>, ready: boolean, repeated: boolean): origins<() => void, never> {
    const detached = count.clone();
    const delivered = count.clone();
    return install(
        move((resume: owned<(error: owned<Error | null>) => void>): void => {
            if (ready) {
                resume(null);
                if (repeated) {
                    resume(new Error("late"));
                }
            }
        }),
        move((): void => {
            detached.value.set(detached.value.get() + 1);
        }),
        null,
        move((error: owned<Error | null>): void => {
            if (error !== null || delivered.value.get() !== 1) {
                throw new Error("delivery before detach or wrong outcome");
            }
            delivered.value.set(2);
        }),
    );
}

async function installations(): Task<void> {
    const failed = new Rc<Cell<uint32>>(new Cell<uint32>(0));
    const marker = failed.clone();
    let caught = false;
    try {
        const stop = install(
            (resume: owned<(error: owned<Error | null>) => void>): void => {
                resume(null);
                throw new Error("registration");
            },
            move((): void => {
                marker.value.set(1);
            }),
            null,
            (error: owned<Error | null>): void => {
                throw new Error("failed registration delivered");
            },
        );
        stop();
    } catch (error) {
        caught = error.message === "registration";
    }
    if (!caught || failed.value.get() !== 0) {
        throw new Error("registration cleanup");
    }

    const pending = new Rc<Cell<uint32>>(new Cell<uint32>(0));
    const cancel = watch(pending, false, false);
    cancel();
    cancel();
    const queued = new Rc<Cell<uint32>>(new Cell<uint32>(0));
    const other = new Rc<Cell<uint32>>(new Cell<uint32>(0));
    const revoke = watch(queued, true, false);
    const later = watch(other, true, true);
    if (queued.value.get() !== 0 || other.value.get() !== 0) {
        throw new Error("inline resumption");
    }
    revoke();
    await turn();
    later();
    if (pending.value.get() !== 1 || queued.value.get() !== 1 || other.value.get() !== 2 || failed.value.get() !== 0) {
        throw new Error("subscription lifetime");
    }
}

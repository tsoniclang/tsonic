import { once } from "lang:ownership";
import { beginMain, endMain, run } from "./loop";
import { enter } from "./entry";
import { start } from "./drive";

export { Executor } from "platform:loop";

type Action = once<() => void>;
type AsyncAction = once<() => Task<void>>;

function synchronous(main: owned<Action>): void {
    beginMain();
    let failure: Error | null = null;
    try {
        main();
    } catch (error) {
        failure = move(error);
    }
    endMain(move(failure));
}

async function complete(main: owned<AsyncAction>): Task<void> {
    let failure: Error | null = null;
    try {
        await main();
    } catch (error) {
        failure = move(error);
    }
    endMain(move(failure));
}

function asynchronous(main: owned<AsyncAction>): void {
    beginMain();
    // Statement transfer starts the task on the executor supplied by enter.
    try {
        complete(move(main));
    } catch (error) {
        endMain(move(error));
    }
}

// A worker drains only its own executor. It has no program exit status.
export function worker(job: owned<Action>): void {
    enter(
        move((): void => {
            synchronous(move(job));
            run();
        }),
    );
}

export function launch(main: owned<Action>): void {
    start(
        move((): void => {
            synchronous(move(main));
        }),
    );
}

export function launch(main: owned<AsyncAction>): void {
    start(
        move((): void => {
            asynchronous(move(main));
        }),
    );
}

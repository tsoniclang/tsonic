import { once } from "lang:ownership";
import { unsafe } from "lang:unsafe";
import { Executor, endthread } from "platform:loop";
import { beginMain, endMain, run } from "./loop";

type Action = once<() => void>;
type AsyncAction = once<() => Task<void>>;

// All shutdown steps run. A later failure cannot replace the first one.
function drive(body: owned<Action>): void {
    let first: Error | null = null;
    try {
        let executor = unsafe(() => new Executor());
        try {
            unsafe(() => executor.enter(move(body)));
        } catch (error) {
            first = move(error);
        } finally {
            try { unsafe(() => executor.close()); }
            catch (error) { if (first === null) first = move(error); }
        }
    } catch (error) {
        if (first === null) first = move(error);
    } finally {
        try { unsafe(() => endthread()); }
        catch (error) { if (first === null) first = move(error); }
    }
    if (first !== null) throw move(first);
}

function synchronous(main: owned<Action>): void {
    beginMain();
    let failure: Error | null = null;
    try { main(); }
    catch (error) { failure = move(error); }
    endMain(move(failure));
    run();
}

async function complete(main: owned<AsyncAction>): Task<void> {
    let failure: Error | null = null;
    try { await main(); }
    catch (error) { failure = move(error); }
    endMain(move(failure));
}

function asynchronous(main: owned<AsyncAction>): void {
    beginMain();
    // Statement transfer starts the task on the executor supplied by enter.
    try { complete(move(main)); }
    catch (error) { endMain(move(error)); }
    run();
}

export function launch(main: owned<Action>): void {
    drive(move((): void => { synchronous(move(main)); }));
}

export function launch(main: owned<AsyncAction>): void {
    drive(move((): void => { asynchronous(move(main)); }));
}

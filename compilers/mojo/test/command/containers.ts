import { Arc } from "common:arc";
import { Atomic } from "common:atomic";
import { log, Registry, submit } from "./edge";

type Action = () => void;

class Owner {
    readonly run: Action;
    constructor(run: owned<Action>) {
        this.run = move(run);
    }
}

function action(n: int32): Action {
    const state = new Arc<Atomic<int32>>(new Atomic<int32>(n));
    return move((): void => {
        log(state.value.load());
    });
}

function optional(fn: owned<Action | null>): void {
    if (fn !== null) {
        fn();
    }
}

export function main(): void {
    const first = new Arc<Owner>(new Owner(action(1)));
    first.value.run();
    optional(action(2));
    const list: Action[] = [action(3)];
    for (const item of list) {
        item();
    }
    const held = action(4);
    const run = move((): void => {
        held();
    });
    run();
    const row: { run: Action } = { run: action(5) };
    row.run();
    let registry = new Registry();
    submit(registry, (): void => {});
}

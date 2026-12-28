import { condition, scope } from "common:threads";
import { Mutex } from "lang:threads";

class State {
    ready: boolean;
    constructor() { this.ready = false; }
}

export function main(): void {
    const state = new Mutex<State>(new State());
    const changed = condition<State>(state);
    scope(group => {
        group.spawn(() => {
            using g = state.lock();
            g.value.ready = true;
            changed.signal();
        });
        using g = state.lock();
        while (!g.value.ready) changed.wait(g);
    });

    const other = new Mutex<State>(new State());
    using wrong = other.lock();
    try { changed.wait(wrong); }
    catch {
        // A mismatched identity fails before unlocking.
        wrong.value.ready = true;
        return;
    }
    throw new Error("accepted a guard from a different mutex");
}

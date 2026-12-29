import { Mutex, Condvar } from "common:mutex";
import { scope } from "common:threads";
class State {
    ready: boolean;
    constructor() {
        this.ready = false;
    }
}

export function main(): void {
    const state = new Mutex<State>(new State());
    const changed = new Condvar();
    scope(group => {
        let g = state.lock();
        group.spawn(() => {
            let writer = state.lock();
            writer.value.ready = true;
            changed.notifyOne();
        });
        while (!g.value.ready) {
            changed.wait(g);
        }
    });

    const other = new Mutex<State>(new State());
    let wrong = other.lock();
    try {
        changed.wait(wrong);
    } catch (e) {
        if (e.message !== "The condition belongs to another mutex") {
            throw move(e);
        }
        // A mismatched identity fails before unlocking.
        wrong.value.ready = true;
        return;
    }
    throw new Error("accepted a guard from a different mutex");
}

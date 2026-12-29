import { Mutex, Condvar } from "common:mutex";
import { scope } from "common:threads";
class State {
    waiting: uint32;
    open: boolean;
    entered: uint32;
    constructor() {
        this.waiting = 0;
        this.open = false;
        this.entered = 0;
    }
}

function arrive(state: Mutex<State>, ready: Condvar, gate: Condvar): void {
    let g = state.lock();
    g.value.waiting += 1;
    if (g.value.waiting === 3) {
        ready.notifyOne();
    }
    while (!g.value.open) {
        gate.wait(g);
    }
    g.value.entered += 1;
}

export function main(): void {
    const state = new Mutex<State>(new State());
    const ready = new Condvar();
    const gate = new Condvar();
    scope(group => {
        group.spawn(() => arrive(state, ready, gate));
        group.spawn(() => arrive(state, ready, gate));
        group.spawn(() => arrive(state, ready, gate));
        let g = state.lock();
        // The last increment is protected until that worker registers its wait.
        while (g.value.waiting !== 3) {
            ready.wait(g);
        }
        g.value.open = true;
        gate.notifyAll();
    });
    let finalState = state.lock();
    if (finalState.value.entered !== 3) {
        throw new Error("missed broadcast");
    }
}

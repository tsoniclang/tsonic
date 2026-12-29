import { drop } from "lang:classes";
import { AbortController, AbortSignal } from "js:abort";
import { console } from "js:console";

class Note {
    readonly name: string;

    constructor(name: string) {
        this.name = name;
    }

    show(): void { console.log("called " + this.name); }

    @drop
    release(this: mut<Note>): void {
        try { console.log("released " + this.name); } catch {}
    }
}

function checkAbortController(): void {
    let controller = new AbortController();
    let controllerCopy = controller.clone();
    const signalCopy = controller.signal.clone();
    controllerCopy.abort("stop");
    if (!controller.signal.aborted()) throw new Error("original signal not aborted");
    if (!signalCopy.aborted()) throw new Error("signal copy not aborted");
    if ((controller.signal.reason() ?? "") !== "stop") throw new Error("original reason mismatch");
    if ((signalCopy.reason() ?? "") !== "stop") throw new Error("signal copy reason mismatch");
}

function remainingSignal(): AbortSignal {
    const source = new AbortController();
    return source.signal.clone();
}

export function main(): void {
    let remaining = remainingSignal();
    if (remaining.aborted()) throw new Error("controller release aborted the signal");
    let watch = remaining.onAbort((): void => { throw new Error("unexpected abort"); });
    if (watch.isClosed()) throw new Error("closed with signal owner");
    watch.close();
    checkAbortController();
    let controller = new AbortController();
    let signal = controller.signal.clone();
    const skipped = new Note("removed");
    let token = signal.onAbort(move((): void => { skipped.show(); }));
    token.close();
    token.close();
    const active = new Note("fired");
    let fired = signal.onAbort(move((): void => { active.show(); }));
    controller.abort();
    controller.abort();
    fired.close();
    const late = new Note("late");
    signal.onAbort(move((): void => { late.show(); }));
}

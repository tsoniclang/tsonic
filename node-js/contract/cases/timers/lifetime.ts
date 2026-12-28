import { drop } from "lang:classes";
import { clearImmediate, setImmediate, setInterval, setTimeout } from "node:timers";
import { setImmediate as turn } from "node:timers/promises";
import { stdout } from "node:process";

class Note {
    private readonly label: string;
    constructor(label: string) { this.label = label; }

    show(): void { stdout().write("called " + this.label + "\n"); }

    @drop
    release(this: mut<Note>): void {
        try { stdout().write("released " + this.label + "\n"); } catch {}
    }
}

export async function main(): Task<void> {
    const cancelled = new Note("timeout");
    const timer = setTimeout(move((): void => { cancelled.show(); }), 20000);
    timer.close();
    timer.close();
    await turn();
    const repeated = new Note("interval");
    const interval = setInterval(move((): void => { repeated.show(); }), 20000);
    interval.close();
    await turn();
    const detached = new Note("immediate");
    const early = setImmediate(move((): void => { detached.show(); }));
    clearImmediate(early);
    await turn();
    const run = new Note("once");
    const live = setImmediate(move((): void => { run.show(); }));
    await turn();
    live.close();
}

import { drop } from "lang:classes";
import { onSignal } from "node:process";
import { stdout } from "node:process";

class Trace {
    private readonly label: string;

    constructor(label: string) {
        this.label = label;
    }

    touch(): void {}

    @drop
    release(this: mut<Trace>): void {
        try { stdout().write(this.label + "\n"); } catch {}
    }
}

export function main(): void {
    const signalOwner = new Trace("signal");
    const signalLink = onSignal("SIGWINCH", move((): void => { signalOwner.touch(); }));
    stdout().write("ready\n");
    signalLink.close();
    signalLink.close();
    stdout().write("done\n");
}

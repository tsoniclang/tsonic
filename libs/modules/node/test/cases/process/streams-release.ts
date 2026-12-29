import { drop } from "lang:classes";
import { stdin } from "node:process";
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
    const output = stdout();
    const input = stdin();
    const resizeOwner = new Trace("resize");
    const resizeLink = output.onResize(move((): void => { resizeOwner.touch(); }));
    const drainOwner = new Trace("drain");
    const drainLink = output.onDrain(move((): void => { drainOwner.touch(); }));
    const writeOwner = new Trace("write");
    const writeLink = output.onError(move((error: Error): void => { writeOwner.touch(); }));
    const readOwner = new Trace("read");
    const readLink = input.onError(move((error: Error): void => { readOwner.touch(); }));
    stdout().write("ready\n");
    resizeLink.close();
    resizeLink.close();
    drainLink.close();
    drainLink.close();
    writeLink.close();
    writeLink.close();
    readLink.close();
    readLink.close();
    stdout().write("done\n");
}

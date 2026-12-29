import { drop } from "lang:classes";
import { onWarning, onUncaughtException, onUnhandledRejection } from "node:process";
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
    const warningOwner = new Trace("warning");
    const warningLink = onWarning(move((error: Error, kind: string, code: string | null, detail: string | null): void => { warningOwner.touch(); }));
    const exceptionOwner = new Trace("exception");
    const exceptionLink = onUncaughtException(move((message: string, code: string): void => { exceptionOwner.touch(); }));
    const rejectionOwner = new Trace("rejection");
    const rejectionLink = onUnhandledRejection(move((message: string): void => { rejectionOwner.touch(); }));
    stdout().write("ready\n");
    warningLink.close();
    warningLink.close();
    exceptionLink.close();
    exceptionLink.close();
    rejectionLink.close();
    rejectionLink.close();
    stdout().write("done\n");
}

import type { ImplicitlyCopyable } from "../platform/core.js";

// Replacing a location also invalidates facts about its contents.
class Write implements ImplicitlyCopyable {
    private readonly modifies: boolean;
    private readonly replaces: boolean;

    constructor(modifies: boolean, replaces: boolean) {
        this.modifies = modifies || replaces;
        this.replaces = replaces;
    }

    name(): string { return this.replaces ? "Replace" : this.modifies ? "Contents" : "None"; }
    changes(): boolean { return this.modifies; }
    whole(): boolean { return this.replaces; }

    exceeds(other: Write): boolean {
        return (this.modifies && !other.modifies) || (this.replaces && !other.replaces);
    }
}

export const read = new Write(false, false);
export const payload = new Write(true, false);
export const whole = new Write(true, true);
export type { Write };

// The value that a contract names, or null.
export function writeNamed(name: string): Write | null {
    if (name === read.name()) return read;
    if (name === payload.name()) return payload;
    return name === whole.name() ? whole : null;
}

class Callback implements ImplicitlyCopyable {
    private readonly calls: boolean;
    private readonly retained: boolean;

    constructor(calls: boolean, retained: boolean) {
        this.calls = calls || retained;
        this.retained = retained;
    }

    invokes(): boolean { return this.calls; }
    retains(): boolean { return this.retained; }
    name(): string { return this.retained ? "Retained" : this.calls ? "DuringCall" : "Never"; }
}

export const noCallback = new Callback(false, false);
export const duringCall = new Callback(true, false);
export const retainedCall = new Callback(true, true);
export type { Callback };

export function callbackNamed(name: string): Callback | null {
    if (name === noCallback.name()) return noCallback;
    if (name === duringCall.name()) return duringCall;
    return name === retainedCall.name() ? retainedCall : null;
}

export class OperationEffects implements ImplicitlyCopyable {
    readonly mayFail: boolean;
    readonly independent: boolean;
    readonly reentrant: boolean;
    readonly obligation: string | null;
    readonly unsafe: boolean;

    constructor(mayFail: boolean, independent: boolean, reentrant: boolean, obligation: string | null,
        unsafeParameter: boolean) {
        this.mayFail = mayFail;
        this.independent = independent;
        this.reentrant = reentrant;
        this.obligation = obligation;
        this.unsafe = unsafeParameter || obligation !== null;
    }
}

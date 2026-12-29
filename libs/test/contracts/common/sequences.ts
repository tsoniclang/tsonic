import { Admitted, Busy, Exhausted, Requests } from "./sequences/requests";

function admit(owner: mut<Requests>): void {
    const answer = owner.request();
    switch (answer) {
        case is<Admitted>:
            return;
        default:
            throw new Error("missing request");
    }
}

function exhausted(owner: mut<Requests>): void {
    const answer = owner.request();
    switch (answer) {
        case is<Exhausted>:
            return;
        default:
            throw new Error("producer reopened");
    }
}

function paused(owner: mut<Requests>): void {
    const answer = owner.request();
    switch (answer) {
        case is<Busy>:
            return;
        default:
            throw new Error("prefetch");
    }
}

function delivered(suspended: boolean): void {
    let owner = new Requests();
    for (let i: uint32 = 0; i < 2; i += 1) {
        admit(owner);
        if (suspended) {
            paused(owner);
        }
        if (!owner.item()) {
            throw new Error("lost reply");
        }
    }
    admit(owner);
    if (!owner.finish() || owner.close()) {
        throw new Error("exhaustion");
    }
    exhausted(owner);
}

function closed(): boolean {
    let cold = new Requests();
    let releases: uint32 = 0;
    if (cold.close()) {
        releases += 1;
    }
    if (cold.close()) {
        releases += 1;
    }
    if (releases !== 1) {
        throw new Error("cold inputs");
    }
    exhausted(cold);
    let pending = new Requests();
    admit(pending);
    paused(pending);
    if (!pending.close() || pending.item() || pending.close()) {
        throw new Error("late answer");
    }
    exhausted(pending);
    let delivered = new Requests();
    admit(delivered);
    if (!delivered.item() || !delivered.close() || delivered.close()) {
        throw new Error("after delivery");
    }
    let failure = new Requests();
    admit(failure);
    if (!failure.finish() || failure.close()) {
        throw new Error("after failure");
    }
    exhausted(failure);
    return true;
}

const verified = comptime(closed());

export function main(): void {
    if (!verified || !closed()) {
        throw new Error("close");
    }
    delivered(false);
    delivered(true);
    let owner = new Requests();
    admit(owner);
    let log = "";
    try {
        if (owner.close()) {
            log += "unread";
            try {
                throw new Error("end");
            } finally {
                log += ",frame";
            }
        }
    } catch (e) {
        log += "," + e.message;
    }
    if (owner.close() || owner.item() || log !== "unread,frame,end") {
        throw new Error(log);
    }
}

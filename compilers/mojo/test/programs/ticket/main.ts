import { Arc } from "common:arc";
import { Atomic } from "common:atomic";
import { microtask, suspend } from "common:tasks";
import { drop, finish } from "lang:classes";
import { Sequence } from "lang:sequences";
import { print } from "./console.js";

class Ticket {
    readonly serial: int32;

    constructor(serial: int32) {
        this.serial = serial;
    }

    @drop end(this: mut<Ticket>): void {
        print(`end ${this.serial}`);
    }
}

class Ending {
    readonly fail: boolean;

    constructor(fail: boolean) {
        this.fail = fail;
    }

    @finish end(this: owned<Ending>): void {
        print("E");
        if (this.fail) {
            throw new Error("E_error");
        }
    }
}

function* unopened(owner: owned<Ending>): Sequence<int32> {
    yield 1;
}

class HeldTicket {
    readonly ticket: Ticket;
    readonly ending: boolean;
    readonly fail: boolean;

    constructor(ticket: owned<Ticket>, ending: boolean, fail: boolean) {
        this.ticket = move(ticket);
        this.ending = ending;
        this.fail = fail;
    }

    @finish end(this: owned<HeldTicket>): void {
        if (this.ending) {
            print("endTicket");
            const source = unopened(new Ending(this.fail));
        }
    }
}

type Count = Arc<Atomic<int32>>;
type Resume = (error: owned<Error | null>) => void;

async function tick(mode: owned<string>, active: owned<Count>): Task<void> {
    print("tick");
    if (mode === "ready") {
        return;
    }
    const start = active.clone();
    await suspend(
        move((resume: owned<Resume>): void => {
            start.value.store(1);
            if (mode !== "close") {
                const fails = mode === "delivery";
                microtask(
                    move((): void => {
                        if (fails) {
                            resume(new Error("delivery failed"));
                        } else {
                            resume(null);
                        }
                    }),
                );
            }
        }),
        move((): void => {
            active.value.store(0);
        }),
    );
}

async function run(ticket: owned<HeldTicket>, mode: owned<string>, active: owned<Count>): Task<void> {
    let remaining: int32 = mode === "empty" || mode === "end" ? 0 : 3;
    try {
        while (true) {
            print(`more ${remaining}`);
            if (remaining === 0) {
                return;
            }
            remaining -= 1;
            print("check");
            if (mode === "check") {
                throw new Error("check failed");
            }
            await tick(mode, active.clone());
        }
    } finally {
        print("record");
    }
}

async function exercise(mode: owned<string>, ending: owned<boolean>): Task<void> {
    const live = new Arc<Atomic<int32>>(new Atomic<int32>(0));
    try {
        const value = new HeldTicket(new Ticket(7), ending, mode !== "empty");
        if (mode === "close") {
            {
                const pending = run(move(value), mode, live.clone());
                print(`waiting ${live.value.load()}`);
            }
            print(`closed ${live.value.load()}`);
        } else {
            await run(move(value), mode, live.clone());
            print("returned");
        }
    } catch (failure) {
        print(`failed ${failure.message}`);
    }
    if (live.value.load() !== 0) {
        throw new Error("ticket still registered");
    }
}

export async function main(): Task<void> {
    const ordinary: string[] = ["empty", "ready", "queued", "check", "delivery", "close"];
    for (const mode of ordinary) {
        await exercise(mode, false);
    }
    const ending: string[] = ["empty", "end", "check", "close"];
    for (const mode of ending) {
        await exercise(mode, true);
    }
}

import { drop } from "lang:classes";
import { Mutex } from "../mutex";
import { spawn } from "../threads";
import { end, find, slice, start } from "../text";
import { damaged } from "platform:diagnostics";
import type { Endpoint } from "platform:io";
import { type Plan, type Request, channelLease, request } from "platform:child_process/plan";
import { start as launch } from "platform:child_process/spawn";
import { collect, sendSignal, monitor, endpoints, type Files } from "platform:child_process/system";

export type { Plan } from "platform:child_process/plan";

export type Launch = {
    handle: Handle;
    pid: int32;
    exit: Endpoint;
    input: Endpoint | null;
    output: Endpoint | null;
    error: Endpoint | null;
};

function reapAbandoned(pid: int32): void {
    try {
        collect(pid, true);
    } catch {
        damaged("Unable to reap an abandoned child. Its owner has already ended.");
    }
}

class Child {
    private readonly pid: int32;
    private status: int32 | null;
    private taken: boolean;

    constructor(pid: int32) {
        this.pid = pid;
        this.status = null;
        this.taken = false;
    }

    finished(this: mut<Child>): boolean {
        if (this.status === null) {
            this.status = collect(this.pid, false);
        }
        return this.status !== null;
    }

    signal(this: mut<Child>, number: int32): boolean {
        if (this.finished()) {
            return false;
        }
        return sendSignal(this.pid, number);
    }

    take(this: mut<Child>): int32 {
        if (this.taken) {
            throw new Error("ECHILD: Already collected");
        }
        if (!this.finished()) {
            throw new Error("EAGAIN: Child is still running");
        }
        const result = this.status;
        if (result === null) {
            throw new Error("ECHILD: Missing child status");
        }
        this.taken = true;
        return result;
    }

    @drop
    release(this: mut<Child>): void {
        if (this.status !== null) {
            return;
        }
        const pid = this.pid;
        try {
            spawn(() => reapAbandoned(pid));
        } catch {
            reapAbandoned(pid);
        }
    }
}

export class Handle {
    private readonly child: Mutex<Child>;

    constructor(child: owned<Child>) {
        this.child = new Mutex<Child>(move(child));
    }

    signal(number: int32): boolean {
        let guard = this.child.lock();
        return guard.value.signal(number);
    }

    reap(): int32 {
        let guard = this.child.lock();
        return guard.value.take();
    }
}

function environmentPair(entry: string): { name: string; value: string } {
    const split = entry.find("=");
    if (split === null) {
        throw new Error("EINVAL: Invalid environment entry");
    }
    return { name: entry.slice(entry.start(), split), value: entry.slice(split.next() ?? entry.end()) };
}

export function startFiles(plan: Request): { handle: Handle; files: Files } {
    const { pid, input, output, error } = launch(plan, environmentPair);
    let child = new Child(pid);
    let finished = (): boolean => child.finished();
    const exit = monitor(pid, finished);
    const files: Files = { pid, exit: move(exit), input: move(input), output: move(output), error: move(error) };
    return { handle: new Handle(move(child)), files: move(files) };
}

export function startChild(plan: owned<Plan>): Launch {
    const lease = channelLease(plan);
    const { handle, files } = startFiles(request(move(plan), lease));
    const { pid, exit, input, output, error } = endpoints(move(files));
    return { handle: move(handle), pid, exit, input, output, error };
}

export function signalChild(handle: Handle, number: int32): boolean {
    return handle.signal(number);
}

export function reapChild(handle: Handle): int32 {
    return handle.reap();
}

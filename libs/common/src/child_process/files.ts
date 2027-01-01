import { drop } from "lang:classes";
import { spawn } from "../threads";
import { next, end, find, slice, start } from "../text";
import { damaged } from "platform:diagnostics";
import { type Request } from "platform:child_process/plan";
import { start as launch } from "platform:child_process/spawn";
import { collect, sendSignal, monitor, type Files } from "platform:child_process/system";

function reapAbandoned(pid: int32): void {
    try {
        collect(pid, true);
    } catch {
        damaged("Unable to reap an abandoned child. Its owner has already ended.");
    }
}

export class Child {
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

function environmentPair(entry: string): { name: string; value: string } {
    const split = entry.find("=");
    if (split === null) {
        throw new Error("EINVAL: Invalid environment entry");
    }
    return { name: entry.slice(entry.start(), split), value: entry.slice(entry.next(split) ?? entry.end()) };
}

export function startFiles(plan: Request): { child: Child; files: Files } {
    const { pid, input, output, error } = launch(plan, environmentPair);
    let child = new Child(pid);
    let finished = (): boolean => child.finished();
    const exit = monitor(pid, finished);
    const files: Files = { pid, exit: move(exit), input: move(input), output: move(output), error: move(error) };
    return { child: move(child), files: move(files) };
}

import { Send, Sync } from "lang:capabilities";
import { Mutex } from "../mutex";
import { replace } from "../ownership";
import { type File, intoDescriptor } from "platform:io";
import { type Request } from "platform:child_process/plan";
import { type Files, type Ports, endpoints } from "platform:child_process/system";
import { Handle as Child, startFiles, signalChild as signal, reapChild as reap } from "./system";

export type { Request } from "platform:child_process/plan";
export type { Ports } from "platform:child_process/system";
export type Numbers = {
    pid: int32;
    exit: int32;
    input: int32 | null;
    output: int32 | null;
    error: int32 | null;
};

export class Handle implements Send, Sync {
    readonly child: Child;
    private readonly pending: Mutex<Files | null>;

    constructor(plan: owned<Request>) {
        const { handle, files } = startFiles(plan);
        this.child = move(handle);
        this.pending = new Mutex<Files | null>(move(files));
    }

    private take(): Files {
        let guard = this.pending.lock();
        const files = replace(guard.value, null);
        if (files === null) {
            throw new Error("EBADF: Child ports already claimed");
        }
        return move(files);
    }

    ports(): Ports {
        return endpoints(this.take());
    }

    numbers(): Numbers {
        const { pid, exit, input, output, error } = this.take();
        return {
            pid,
            exit: intoDescriptor(move(exit)),
            input: transfer(move(input)),
            output: transfer(move(output)),
            error: transfer(move(error)),
        };
    }
}

export function begin(plan: owned<Request>): Handle {
    return new Handle(move(plan));
}

export function ports(handle: Handle): Ports {
    return handle.ports();
}

function transfer(file: owned<File | null>): int32 | null {
    if (file === null) {
        return null;
    }
    return intoDescriptor(move(file));
}

export function numbers(handle: Handle): Numbers {
    return handle.numbers();
}

export function signalChild(handle: Handle, number: int32): boolean {
    return signal(handle.child, number);
}

export function reapChild(handle: Handle): int32 {
    return reap(handle.child);
}

export function retireChild(handle: owned<Handle>): void {
    // Scope exit closes unclaimed files and reaps an abandoned child.
}

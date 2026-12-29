import type { Endpoint } from "platform:io";
import {
    Handle as NativeHandle,
    startChild as launch,
    signalChild as hostSignal,
    reapChild as hostReap,
} from "platform:child_process/system";

export type Plan = {
    file: string;
    args: string[];
    cwd: string | null;
    path: string;
    environment: string[] | null;
    stdin: string;
    stdout: string;
    stderr: string;
    detached: boolean;
    channel: Endpoint | null;
};
export type Launch = {
    handle: Handle;
    pid: int32;
    exit: Endpoint;
    input: Endpoint | null;
    output: Endpoint | null;
    error: Endpoint | null;
};

export class Handle {
    private readonly child: NativeHandle;

    private constructor(child: owned<NativeHandle>) {
        this.child = move(child);
    }

    static start(plan: owned<Plan>): Launch {
        const { handle, pid, exit, input, output, error } = launch(move(plan));
        return { handle: new Handle(move(handle)), pid, exit, input, output, error };
    }

    signal(number: int32): boolean {
        return hostSignal(this.child, number);
    }

    reap(): int32 {
        return hostReap(this.child);
    }
}

export function startChild(plan: owned<Plan>): Launch {
    return Handle.start(move(plan));
}

export function signalChild(handle: Handle, number: int32): boolean {
    return handle.signal(number);
}

export function reapChild(handle: Handle): int32 {
    return handle.reap();
}

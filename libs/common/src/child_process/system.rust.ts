import { Mutex } from "../mutex";
import type { Endpoint } from "platform:io";
import { type Plan, channelLease, request } from "platform:child_process/plan";
import { endpoints } from "platform:child_process/system";
import { Child, startFiles } from "./files";

export type { Plan } from "platform:child_process/plan";

export type Launch = {
    handle: Handle;
    pid: int32;
    exit: Endpoint;
    input: Endpoint | null;
    output: Endpoint | null;
    error: Endpoint | null;
};

export class Handle {
    private readonly child: Mutex<Child>;

    private constructor(child: owned<Child>) {
        this.child = new Mutex<Child>(move(child));
    }

    static start(plan: owned<Plan>): Launch {
        const lease = channelLease(plan);
        const { child, files } = startFiles(request(move(plan), lease));
        const { pid, exit, input, output, error } = endpoints(move(files));
        return { handle: new Handle(move(child)), pid, exit, input, output, error };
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

export function startChild(plan: owned<Plan>): Launch {
    return Handle.start(move(plan));
}

export function signalChild(handle: Handle, number: int32): boolean {
    return handle.signal(number);
}

export function reapChild(handle: Handle): int32 {
    return handle.reap();
}

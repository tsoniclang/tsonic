import { SafeFileHandle } from "Microsoft.Win32.SafeHandles";
import { startChild as start, Handle } from "service:transfer";
import { Endpoint, Lease } from "../io";
import { install } from "../transfer";

export { Handle, signalChild, reapChild } from "service:transfer";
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

function channelLease(channel: Endpoint | null): Lease | null {
    return channel === null ? null : channel.acquire();
}

export function startChild(plan: owned<Plan>): Launch {
    const lease = channelLease(plan.channel);
    const channel: int32 | null = lease === null ? null : lease.descriptor();
    const { file, args, cwd, path, environment, stdin, stdout, stderr, detached } = move(plan);
    let files: SafeFileHandle[] = [];
    let ports: Endpoint[] = [];
    files.reserve(4);
    ports.reserve(4);
    const { handle, pid, exit, input, output, error } = start({
        file,
        args: move(args),
        cwd,
        path,
        environment: move(environment),
        stdin,
        stdout,
        stderr,
        detached,
        channel,
    });
    files.push(new SafeFileHandle(int64(exit), true));
    if (input !== null) {
        files.push(new SafeFileHandle(int64(input), true));
    }
    if (output !== null) {
        files.push(new SafeFileHandle(int64(output), true));
    }
    if (error !== null) {
        files.push(new SafeFileHandle(int64(error), true));
    }
    install(files, ports);
    const afterInput: uint32 = input === null ? 1 : 2;
    return {
        handle: move(handle),
        pid,
        exit: ports[0],
        input: input === null ? null : ports[1],
        output: output === null ? null : ports[afterInput],
        error: error === null ? null : ports[output === null ? afterInput : afterInput + 1],
    };
}

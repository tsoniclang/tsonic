import { File } from "std::fs";
import { Error as IoError, pipe } from "std::io";
import { Command, Stdio, id } from "std::process";
import { fcntl, F_DUPFD_CLOEXEC, F_GETFL, F_SETFL, O_NONBLOCK, dup2, setsid } from "libc";
import { Endpoint } from "../io";

export type Plan = {
    file: string, args: string[], cwd: string | null, path: string, environment: string[] | null,
    stdin: string, stdout: string, stderr: string, detached: boolean, channel: Endpoint | null
};

export type Started = {
    pid: int32, input: File | null, output: File | null, error: File | null
};

export function duplicate(source: int32): File {
    const fd = unsafe(() => fcntl(source, F_DUPFD_CLOEXEC, 4));
    if (fd < 0) throw IoError.last_os_error();
    return unsafe(() => File.from_raw_fd(fd));
}

type Stream = { child: Stdio, parent: File | null };

function stream(mode: string, input: boolean): Stream {
    if (mode === "inherit") return { child: Stdio.inherit(), parent: null };
    if (mode === "ignore") return { child: Stdio.null(), parent: null };
    if (mode !== "pipe") throw new Error("EINVAL: Invalid child stream mode");
    const pair = pipe();
    const reader = pair.first.as_raw_fd();
    const writer = pair.second.as_raw_fd();
    const child = Stdio.from(duplicate(input ? reader : writer));
    const parent = duplicate(input ? writer : reader);
    const fd = parent.as_raw_fd();
    const flags = unsafe(() => fcntl(fd, F_GETFL));
    if (flags < 0) throw IoError.last_os_error();
    if (unsafe(() => fcntl(fd, F_SETFL, flags | O_NONBLOCK)) < 0) throw IoError.last_os_error();
    return { child: move(child), parent: move(parent) };
}

function channelFile(channel: Endpoint | null): File | null {
    if (channel === null) return null;
    const lease = channel.acquire();
    return duplicate(lease.descriptor());
}

function prepare(command: mut<Command>, plan: Plan, channel: File | null): void {
    for (const arg of plan.args) command.arg(arg);
    const cwd = plan.cwd;
    if (cwd !== null) command.current_dir(cwd);
    const environment = plan.environment;
    if (environment === null) throw new Error("EINVAL: Missing child environment");
    command.env_clear();
    for (const entry of environment) {
        const split = entry.find("=");
        if (split === null) throw new Error("EINVAL: Invalid environment entry");
        command.env(entry.slice(entry.start, split), entry.slice(split.next() ?? entry.end));
    }
    if (channel !== null) {
        command.env("TSONIC_PARENT_PID", `${id()}`);
        command.env("TSONIC_PARENT_FD", "3");
    }
    const source: int32 = channel === null ? -1 : channel.as_raw_fd();
    const detached = plan.detached;
    if (source < 0 && !detached) return;
    // Only scalar captures. The native callback must return io::Error directly.
    unsafe(() => {
        command.pre_exec(() => {
            if (detached && setsid() < 0) throw IoError.last_os_error();
            if (source >= 0 && dup2(source, 3) < 0) throw IoError.last_os_error();
        });
    });
}

export function start(plan: Plan): Started | string {
    let command = new Command(plan.file);
    const channel = channelFile(plan.channel);
    prepare(command, plan, channel);
    let input = stream(plan.stdin, true);
    let output = stream(plan.stdout, false);
    let error = stream(plan.stderr, false);
    command.stdin(move(input.child));
    command.stdout(move(output.child));
    command.stderr(move(error.child));
    try {
        const child = command.spawn();
        return {
            pid: int32(child.id()), input: move(input.parent),
            output: move(output.parent), error: move(error.parent)
        };
    } catch (failure) {
        return failure.message;
    }
}

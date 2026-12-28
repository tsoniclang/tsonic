import { File } from "std::fs";
import { OwnedFd } from "std::os::fd";
import { Error as IoError, pipe } from "std::io";
import { Command, Stdio, id } from "std::process";
import { fcntl, F_GETFL, F_SETFL, O_NONBLOCK, dup2, setsid } from "libc";
import { Endpoint } from "../io";
import { duplicate } from "../descriptor/duplicate";

export type Plan = {
    file: string, args: string[], cwd: string | null, path: string, environment: string[] | null,
    stdin: string, stdout: string, stderr: string, detached: boolean, channel: Endpoint | null
};

export type Started = {
    pid: int32, input: File | null, output: File | null, error: File | null
};

function install(command: mut<Command>, target: int32, value: owned<Stdio>): void {
    if (target === 0) command.stdin(move(value));
    else if (target === 1) command.stdout(move(value));
    else command.stderr(move(value));
}

function stream(command: mut<Command>, mode: string, target: int32): File | null {
    if (mode === "inherit" || mode === "ignore") {
        install(command, target, mode === "inherit" ? Stdio.inherit() : Stdio.null());
        return null;
    }
    if (mode !== "pipe") throw new Error("EINVAL: Invalid child stream mode");
    const input = target === 0;
    const { first, second } = pipe();
    const reader = File.from(OwnedFd.from(move(first)));
    const writer = File.from(OwnedFd.from(move(second)));
    if (input) return connect(command, target, move(reader), move(writer));
    return connect(command, target, move(writer), move(reader));
}

function connect(command: mut<Command>, target: int32, child: owned<File>, parent: owned<File>): File {
    const fd = parent.as_raw_fd();
    const flags = unsafe(() => fcntl(fd, F_GETFL));
    if (flags < 0) throw IoError.last_os_error();
    if (unsafe(() => fcntl(fd, F_SETFL, flags | O_NONBLOCK)) < 0) throw IoError.last_os_error();
    install(command, target, Stdio.from(move(child)));
    return move(parent);
}

function channelFile(channel: Endpoint | null): File | null {
    if (channel === null) return null;
    const lease = channel.acquire();
    // Keep any low duplicates occupied until dup2 has a distinct source.
    let low: File[] = [];
    while (true) {
        const file = duplicate(lease.file().as_fd());
        if (file.as_raw_fd() > 3) return move(file);
        low.add(move(file));
    }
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
    unsafe(() => command.pre_exec(() => {
        if (detached && unsafe(() => setsid()) < 0) throw IoError.last_os_error();
        if (source >= 0 && unsafe(() => dup2(source, 3)) < 0) throw IoError.last_os_error();
    }));
}

export function start(plan: Plan): Started {
    let command = new Command(plan.file);
    const channel = channelFile(plan.channel);
    prepare(command, plan, channel);
    const input = stream(command, plan.stdin, 0);
    const output = stream(command, plan.stdout, 1);
    const error = stream(command, plan.stderr, 2);
    const child = command.spawn();
    return { pid: int32(child.id()), input: move(input), output: move(output), error: move(error) };
}

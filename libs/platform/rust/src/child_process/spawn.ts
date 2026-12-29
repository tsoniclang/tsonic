import { unsafe } from "lang:unsafe";
import { File } from "std::fs";
import { OwnedFd } from "std::os::fd";
import { Error as IoError, pipe } from "std::io";
import { Command, Stdio, id } from "std::process";
import { fcntl, F_GETFL, F_SETFL, O_NONBLOCK } from "libc";
import { prepare } from "../native";
import { Request } from "./plan";
import { aboveChannel } from "../descriptor/duplicate";

export type Started = {
    pid: int32;
    input: File | null;
    output: File | null;
    error: File | null;
};

function install(command: mut<Command>, target: int32, value: owned<Stdio>): void {
    if (target === 0) {
        command.stdin(move(value));
    } else if (target === 1) {
        command.stdout(move(value));
    } else {
        command.stderr(move(value));
    }
}

function stream(command: mut<Command>, mode: string, target: int32): File | null {
    if (mode === "inherit" || mode === "ignore") {
        install(command, target, mode === "inherit" ? Stdio.inherit() : Stdio.null());
        return null;
    }
    if (mode !== "pipe") {
        throw new Error("EINVAL: Invalid child stream mode");
    }
    const input = target === 0;
    const { first, second } = pipe();
    const reader = File.from(OwnedFd.from(move(first)));
    const writer = File.from(OwnedFd.from(move(second)));
    if (input) {
        return connect(command, target, move(reader), move(writer));
    }
    return connect(command, target, move(writer), move(reader));
}

function connect(command: mut<Command>, target: int32, child: owned<File>, parent: owned<File>): File {
    const fd = parent.as_raw_fd();
    const flags = unsafe(() => fcntl(fd, F_GETFL));
    if (flags < 0) {
        throw IoError.last_os_error();
    }
    const nonblocking: int32 = flags | O_NONBLOCK;
    if (unsafe(() => fcntl(fd, F_SETFL, nonblocking)) < 0) {
        throw IoError.last_os_error();
    }
    install(command, target, Stdio.from(move(child)));
    return move(parent);
}

function channelFile(channel: int32 | null): File | null {
    if (channel === null) {
        return null;
    }
    return aboveChannel(channel);
}

type Split = (entry: string) => { name: string; value: string };

function configure(command: mut<Command>, plan: Request, channel: File | null, split: Split): void {
    for (const arg of plan.args) {
        command.arg(arg);
    }
    const cwd = plan.cwd;
    if (cwd !== null) {
        command.current_dir(cwd);
    }
    const environment: borrow<string[] | null> = plan.environment;
    if (environment === null) {
        throw new Error("EINVAL: Missing child environment");
    }
    command.env_clear();
    for (const entry of environment) {
        const { name, value } = split(entry);
        command.env(name, value);
    }
    if (channel !== null) {
        command.env("TSONIC_PARENT_PID", `${id()}`);
        command.env("TSONIC_PARENT_FD", "3");
    }
}

function spawn(command: mut<Command>, channel: File | null, detached: boolean): int32 {
    const source: int32 = channel === null ? -1 : channel.as_raw_fd();
    if (source >= 0 || detached) {
        // The borrowed close-on-exec duplicate stays open above 3 through this command's only spawn.
        unsafe(() => prepare(command, source, detached));
    }
    const child = command.spawn();
    return int32(child.id());
}

export function start(plan: Request, split: Split): Started {
    let command = new Command(plan.file);
    const channel = channelFile(plan.channel);
    configure(command, plan, channel, split);
    const input = stream(command, plan.stdin, 0);
    const output = stream(command, plan.stdout, 1);
    const error = stream(command, plan.stderr, 2);
    const pid = spawn(command, channel, plan.detached);
    return { pid, input: move(input), output: move(output), error: move(error) };
}

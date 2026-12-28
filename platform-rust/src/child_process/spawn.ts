import { File } from "std::fs";
import { CString } from "std::ffi";
import { Error as IoError, pipe } from "std::io";
import { zeroed } from "std::mem";
import { id } from "std::process";
import {
    fcntl, F_DUPFD_CLOEXEC, F_GETFL, F_SETFL, O_NONBLOCK, O_RDONLY, O_WRONLY,
    posix_spawn, posix_spawn_file_actions_t, posix_spawn_file_actions_init,
    posix_spawn_file_actions_destroy, posix_spawn_file_actions_adddup2,
    posix_spawn_file_actions_addchdir_np, posix_spawn_file_actions_addopen,
    posix_spawnattr_t, posix_spawnattr_init, posix_spawnattr_destroy, posix_spawnattr_setflags,
    POSIX_SPAWN_SETSID, ENOENT, ENOTDIR, EACCES, ENOEXEC, E2BIG, EAGAIN, ENOMEM, EPERM,
    ELOOP, ENAMETOOLONG, ETXTBSY, EBADF, EMFILE, ENFILE
} from "libc";
import { linux } from "../system/host";
import { Endpoint } from "../io";

export type Plan = {
    file: string, args: string[], cwd: string | null, path: string, environment: string[] | null,
    stdin: string, stdout: string, stderr: string, detached: boolean, channel: Endpoint | null
};

export type Started = {
    pid: int32, input: File | null, output: File | null, error: File | null
};

function problem(code: int32): string {
    if (code === ENOENT) return "ENOENT";
    if (code === ENOTDIR) return "ENOTDIR";
    if (code === EACCES) return "EACCES";
    if (code === ENOEXEC) return "ENOEXEC";
    if (code === E2BIG) return "E2BIG";
    if (code === EAGAIN) return "EAGAIN";
    if (code === ENOMEM) return "ENOMEM";
    if (code === EPERM) return "EPERM";
    if (code === ELOOP) return "ELOOP";
    if (code === ENAMETOOLONG) return "ENAMETOOLONG";
    if (code === ETXTBSY) return "ETXTBSY";
    if (code === EBADF) return "EBADF";
    if (code === EMFILE) return "EMFILE";
    if (code === ENFILE) return "ENFILE";
    return IoError.from_raw_os_error(code).to_string();
}

function check(code: int32): void {
    if (code !== 0) throw IoError.from_raw_os_error(code);
}

export function duplicate(source: int32): File {
    const fd = unsafe(() => fcntl(source, F_DUPFD_CLOEXEC, 4));
    if (fd < 0) throw IoError.last_os_error();
    return unsafe(() => File.from_raw_fd(fd));
}

function redirect(
    actions: mut<posix_spawn_file_actions_t>, children: mut<File[]>, source: int32, target: int32
): void {
    const file = duplicate(source);
    const fd = file.as_raw_fd();
    check(unsafe(() => posix_spawn_file_actions_adddup2(actions, fd, target)));
    children.add(move(file));
}

function stream(
    actions: mut<posix_spawn_file_actions_t>, children: mut<File[]>, mode: string, target: int32
): File | null {
    if (mode === "inherit") return null;
    if (mode === "ignore") {
        const name = new CString("/dev/null");
        const flags = target === 0 ? O_RDONLY : O_WRONLY;
        check(unsafe(() => posix_spawn_file_actions_addopen(actions, target, name, flags, 0)));
        return null;
    }
    if (mode !== "pipe") throw new Error("EINVAL: Invalid child stream mode");
    const pair = pipe();
    const reader = pair.first.as_raw_fd();
    const writer = pair.second.as_raw_fd();
    redirect(actions, children, target === 0 ? reader : writer, target);
    const parent = duplicate(target === 0 ? writer : reader);
    const fd = parent.as_raw_fd();
    const flags = unsafe(() => fcntl(fd, F_GETFL));
    if (flags < 0) throw IoError.last_os_error();
    if (unsafe(() => fcntl(fd, F_SETFL, flags | O_NONBLOCK)) < 0) throw IoError.last_os_error();
    return move(parent);
}

function executable(
    plan: Plan, actions: posix_spawn_file_actions_t, attributes: posix_spawnattr_t, output: mut<int32>
): int32 {
    let argv: CString[] = [];
    argv.add(new CString(plan.file));
    for (const arg of plan.args) argv.add(new CString(arg));
    let env: CString[] = [];
    const supplied = plan.environment;
    if (supplied === null) throw new Error("EINVAL: Missing child environment");
    for (const entry of supplied) env.add(new CString(entry));
    if (plan.channel !== null) {
        env.add(new CString(`TSONIC_PARENT_PID=${id()}`));
        env.add(new CString("TSONIC_PARENT_FD=3"));
    }
    // The argv and envp loans each include one trailing null pointer.
    if (plan.file.contains("/")) {
        const file = new CString(plan.file);
        return unsafe(() => posix_spawn(output, file, actions, attributes, argv.slice(), env.slice()));
    }
    let denied = false;
    for (const prefix of plan.path.split(":")) {
        const file = new CString(prefix === "" ? plan.file : prefix + "/" + plan.file);
        const result = unsafe(() => posix_spawn(output, file, actions, attributes, argv.slice(), env.slice()));
        if (result === EACCES) denied = true;
        else if (result !== ENOENT && result !== ENOTDIR) return result;
    }
    return denied ? EACCES : ENOENT;
}

export function start(plan: Plan): Started | string {
    let actions = unsafe(() => zeroed<posix_spawn_file_actions_t>());
    check(unsafe(() => posix_spawn_file_actions_init(actions)));
    try {
        let attributes = unsafe(() => zeroed<posix_spawnattr_t>());
        check(unsafe(() => posix_spawnattr_init(attributes)));
        try {
            const directory = plan.cwd;
            if (directory !== null) {
                const cwd = new CString(directory);
                check(unsafe(() => posix_spawn_file_actions_addchdir_np(actions, cwd)));
            }
            if (plan.detached) {
                const flag: int16 = linux() ? POSIX_SPAWN_SETSID : 0x0400;
                check(unsafe(() => posix_spawnattr_setflags(attributes, flag)));
            }
            let children: File[] = [];
            const input = stream(actions, children, plan.stdin, 0);
            const output = stream(actions, children, plan.stdout, 1);
            const error = stream(actions, children, plan.stderr, 2);
            const channel = plan.channel;
            if (channel !== null) {
                const lease = channel.acquire();
                redirect(actions, children, lease.descriptor(), 3);
            }
            let pid: int32 = 0;
            const code = executable(plan, actions, attributes, pid);
            if (code !== 0) return problem(code);
            return { pid, input: move(input), output: move(output), error: move(error) };
        } finally {
            unsafe(() => { posix_spawnattr_destroy(attributes); });
        }
    } finally {
        unsafe(() => { posix_spawn_file_actions_destroy(actions); });
    }
}

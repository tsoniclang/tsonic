import { Copyable } from "lang:capabilities";
import { drop } from "lang:classes";
import { Mutex } from "lang:threads";
import { unsafe } from "lang:unsafe";
import { File } from "std::fs";
import { Error as IoError, pipe } from "std::io";
import { zeroed } from "std::mem";
import { Builder } from "std::thread";
import {
    waitpid,
    kill, EINTR, ECHILD, ESRCH, WNOHANG, WIFEXITED, WEXITSTATUS, WIFSIGNALED, WTERMSIG,
    syscall, SYS_pidfd_open, kqueue, kevent, kevent_, timespec, fcntl, F_SETFD, FD_CLOEXEC,
    EVFILT_PROC, EV_ADD, EV_ONESHOT, NOTE_EXIT
} from "libc";
import { linux, damaged } from "../system/host";
import { adopt, Endpoint } from "../io";
import { OwnedFd } from "std::os::fd";
import { start } from "./spawn";
import { Plan, Request, channelLease, request } from "./plan";

export type { Plan } from "./plan";

export type Launch = {
    handle: Handle, pid: int32, exit: Endpoint,
    input: Endpoint | null, output: Endpoint | null, error: Endpoint | null
};

function collect(pid: int32, blocking: boolean): int32 | null {
    const flags = blocking ? 0 : WNOHANG;
    let status: int32[1] = [0];
    while (true) {
        const result = unsafe(() => waitpid(pid, status.slice(0), flags));
        if (result === 0 && !blocking) return null;
        if (result < 0) {
            const error = IoError.last_os_error();
            const code = error.raw_os_error();
            if (code === null) throw move(error);
            if (code === EINTR) continue;
            if (blocking && code === ECHILD) return null;
            throw move(error);
        }
        if (result !== pid) throw new Error("Unexpected child identity");
        if (WIFEXITED(status[0])) return WEXITSTATUS(status[0]);
        if (WIFSIGNALED(status[0])) return -WTERMSIG(status[0]);
    }
}

function reapAbandoned(pid: int32): void {
    try { collect(pid, true); }
    catch { damaged("Unable to reap an abandoned child. Its owner has already ended."); }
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
        if (this.status === null) this.status = collect(this.pid, false);
        return this.status !== null;
    }

    signal(this: mut<Child>, number: int32): boolean {
        if (this.finished()) return false;
        const pid = this.pid;
        if (unsafe(() => kill(pid, number)) === 0) return true;
        const error = IoError.last_os_error();
        const code = error.raw_os_error();
        if (code === null) throw move(error);
        if (code === ESRCH) return false;
        throw move(error);
    }

    take(this: mut<Child>): int32 {
        if (this.taken) throw new Error("ECHILD: Already collected");
        if (!this.finished()) throw new Error("EAGAIN: Child is still running");
        const result = this.status;
        if (result === null) throw new Error("ECHILD: Missing child status");
        this.taken = true;
        return result;
    }

    @drop
    release(this: mut<Child>): void {
        if (this.status !== null) return;
        const pid = this.pid;
        try {
            new Builder().spawn(move((): int32 => { reapAbandoned(pid); return pid; }));
        } catch {
            reapAbandoned(pid);
        }
    }
}

export class Handle implements Copyable {
    private readonly child: Shared<Mutex<Child>>;

    constructor(child: owned<Child>) {
        this.child = new Shared<Mutex<Child>>(new Mutex<Child>(move(child)));
    }

    signal(number: int32): boolean {
        using guard = this.child.value.lock();
        return guard.value.signal(number);
    }

    reap(): int32 {
        using guard = this.child.value.lock();
        return guard.value.take();
    }
}

function exited(): File {
    const { first, second } = pipe();
    // The writer ends here. EOF stays readable.
    return File.from(OwnedFd.from(move(first)));
}

function monitor(pid: int32, child: mut<Child>): File {
    if (linux()) {
        const result = unsafe(() => syscall(SYS_pidfd_open, pid, 0));
        if (result < 0) {
            const error = IoError.last_os_error();
            const code = error.raw_os_error();
            if (code === null) throw move(error);
            if (code === ESRCH && child.finished()) return exited();
            throw move(error);
        }
        return unsafe(() => File.from_raw_fd(int32(result)));
    } else {
        const fd = unsafe(() => kqueue());
        if (fd < 0) throw IoError.last_os_error();
        const file = unsafe(() => File.from_raw_fd(fd));
        if (unsafe(() => fcntl(fd, F_SETFD, FD_CLOEXEC)) < 0) throw IoError.last_os_error();
        let event = unsafe(() => zeroed<kevent>());
        event.ident = uint64(pid);
        event.filter = EVFILT_PROC;
        event.flags = EV_ADD | EV_ONESHOT;
        event.fflags = NOTE_EXIT;
        const zero = unsafe(() => zeroed<timespec>());
        let none: kevent[] = [];
        if (unsafe(() => kevent_(fd, [event], 1, none.slice(0), 0, zero)) < 0) {
            const error = IoError.last_os_error();
            const code = error.raw_os_error();
            if (code === null) throw move(error);
            if (code === ESRCH && child.finished()) return exited();
            throw move(error);
        }
        if (child.finished()) return exited();
        return move(file);
    }
}

function adoptOptional(file: owned<File | null>): Endpoint | null {
    if (file === null) return null;
    return adopt(move(file));
}

export type Files = {
    pid: int32, exit: File, input: File | null, output: File | null, error: File | null
};
export type Ports = {
    pid: int32, exit: Endpoint, input: Endpoint | null, output: Endpoint | null, error: Endpoint | null
};

export function startFiles(plan: Request): { handle: Handle, files: Files } {
    const { pid, input, output, error } = start(plan);
    let child = new Child(pid);
    const exit = monitor(pid, child);
    const files: Files = { pid, exit: move(exit), input: move(input), output: move(output), error: move(error) };
    return { handle: new Handle(move(child)), files: move(files) };
}

export function endpoints(files: owned<Files>): Ports {
    const { pid, exit, input, output, error } = move(files);
    return {
        pid, exit: adopt(move(exit)), input: adoptOptional(move(input)),
        output: adoptOptional(move(output)), error: adoptOptional(move(error))
    };
}

export function startChild(plan: owned<Plan>): Launch {
    const lease = channelLease(plan);
    const { handle, files } = startFiles(request(move(plan), lease));
    const { pid, exit, input, output, error } = endpoints(move(files));
    return { handle: move(handle), pid, exit, input, output, error };
}

export function signalChild(handle: Handle, number: int32): boolean { return handle.signal(number); }

export function reapChild(handle: Handle): int32 { return handle.reap(); }

import { unsafe } from "lang:unsafe";
import { File } from "std::fs";
import { Error as IoError, pipe } from "std::io";
import { zeroed } from "std::mem";
import {
    waitpid,
    kill,
    EINTR,
    ECHILD,
    ESRCH,
    WNOHANG,
    WIFEXITED,
    WEXITSTATUS,
    WIFSIGNALED,
    WTERMSIG,
    syscall,
    SYS_pidfd_open,
    kqueue,
    kevent,
    kevent_,
    timespec,
    fcntl,
    F_SETFD,
    FD_CLOEXEC,
    EVFILT_PROC,
    EV_ADD,
    EV_ONESHOT,
    NOTE_EXIT,
} from "libc";
import { linux } from "../system/host";
import { adopt, Endpoint } from "../io";
import { OwnedFd } from "std::os::fd";

export function collect(pid: int32, blocking: boolean): int32 | null {
    const flags = blocking ? 0 : WNOHANG;
    let status: int32[1] = [0];
    while (true) {
        const result = unsafe(() => waitpid(pid, status.slice(0), flags));
        if (result === 0 && !blocking) {
            return null;
        }
        if (result < 0) {
            const error = IoError.last_os_error();
            const code = error.raw_os_error();
            if (code === null) {
                throw move(error);
            }
            if (code === EINTR) {
                continue;
            }
            if (blocking && code === ECHILD) {
                return null;
            }
            throw move(error);
        }
        if (result !== pid) {
            throw new Error("Unexpected child identity");
        }
        if (WIFEXITED(status[0])) {
            return WEXITSTATUS(status[0]);
        }
        if (WIFSIGNALED(status[0])) {
            return -WTERMSIG(status[0]);
        }
    }
}

export function sendSignal(pid: int32, number: int32): boolean {
    if (unsafe(() => kill(pid, number)) === 0) {
        return true;
    }
    const error = IoError.last_os_error();
    const code = error.raw_os_error();
    if (code === null) {
        throw move(error);
    }
    if (code === ESRCH) {
        return false;
    }
    throw move(error);
}

function exited(): File {
    const { first, second } = pipe();
    // The writer ends here. EOF stays readable.
    return File.from(OwnedFd.from(move(first)));
}

export function monitor(pid: int32, finished: mut<() => boolean>): File {
    if (linux()) {
        const result = unsafe(() => syscall(SYS_pidfd_open, pid, 0));
        if (result < 0) {
            const error = IoError.last_os_error();
            const code = error.raw_os_error();
            if (code === null) {
                throw move(error);
            }
            if (code === ESRCH && finished()) {
                return exited();
            }
            throw move(error);
        }
        return unsafe(() => File.from_raw_fd(int32(result)));
    } else {
        const fd = unsafe(() => kqueue());
        if (fd < 0) {
            throw IoError.last_os_error();
        }
        const file = unsafe(() => File.from_raw_fd(fd));
        if (unsafe(() => fcntl(fd, F_SETFD, FD_CLOEXEC)) < 0) {
            throw IoError.last_os_error();
        }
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
            if (code === null) {
                throw move(error);
            }
            if (code === ESRCH && finished()) {
                return exited();
            }
            throw move(error);
        }
        if (finished()) {
            return exited();
        }
        return move(file);
    }
}

function adoptOptional(file: owned<File | null>): Endpoint | null {
    if (file === null) {
        return null;
    }
    return adopt(move(file));
}

export type Files = {
    pid: int32;
    exit: File;
    input: File | null;
    output: File | null;
    error: File | null;
};
export type Ports = {
    pid: int32;
    exit: Endpoint;
    input: Endpoint | null;
    output: Endpoint | null;
    error: Endpoint | null;
};

export function endpoints(files: owned<Files>): Ports {
    const { pid, exit, input, output, error } = move(files);
    return {
        pid,
        exit: adopt(move(exit)),
        input: adoptOptional(move(input)),
        output: adoptOptional(move(output)),
        error: adoptOptional(move(error)),
    };
}

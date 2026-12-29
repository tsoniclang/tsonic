import { Map } from "../collections";
import { linux } from "platform:system/host";

export function systemSignals(): Map<string, int32> {
    return signals(linux());
}
export function systemErrors(): Map<string, int32> {
    return errors(linux());
}

// Preserve insertion order for the canonical name of an alias.
export function signals(onLinux: boolean): Map<string, int32> {
    let result = new Map<string, int32>();
    result.reserve(34);
    result.set("SIGHUP", 1);
    result.set("SIGINT", 2);
    result.set("SIGQUIT", 3);
    result.set("SIGILL", 4);
    result.set("SIGTRAP", 5);
    result.set("SIGABRT", 6);
    result.set("SIGIOT", 6);
    result.set("SIGBUS", onLinux ? 7 : 10);
    result.set("SIGFPE", 8);
    result.set("SIGKILL", 9);
    result.set("SIGUSR1", onLinux ? 10 : 30);
    result.set("SIGSEGV", 11);
    result.set("SIGUSR2", onLinux ? 12 : 31);
    result.set("SIGPIPE", 13);
    result.set("SIGALRM", 14);
    result.set("SIGTERM", 15);
    result.set("SIGCHLD", onLinux ? 17 : 20);
    if (onLinux) {
        result.set("SIGSTKFLT", 16);
    }
    result.set("SIGCONT", onLinux ? 18 : 19);
    result.set("SIGSTOP", onLinux ? 19 : 17);
    result.set("SIGTSTP", onLinux ? 20 : 18);
    result.set("SIGTTIN", 21);
    result.set("SIGTTOU", 22);
    result.set("SIGURG", onLinux ? 23 : 16);
    result.set("SIGXCPU", 24);
    result.set("SIGXFSZ", 25);
    result.set("SIGVTALRM", 26);
    result.set("SIGPROF", 27);
    result.set("SIGWINCH", 28);
    result.set("SIGIO", onLinux ? 29 : 23);
    if (onLinux) {
        result.set("SIGPOLL", 29);
    }
    if (onLinux) {
        result.set("SIGPWR", 30);
    }
    if (!onLinux) {
        result.set("SIGINFO", 29);
    }
    result.set("SIGSYS", onLinux ? 31 : 12);
    return move(result);
}

export function errors(onLinux: boolean): Map<string, int32> {
    let result = new Map<string, int32>();
    result.reserve(79);
    result.set("E2BIG", 7);
    result.set("EACCES", 13);
    result.set("EADDRINUSE", onLinux ? 98 : 48);
    result.set("EADDRNOTAVAIL", onLinux ? 99 : 49);
    result.set("EAFNOSUPPORT", onLinux ? 97 : 47);
    result.set("EAGAIN", onLinux ? 11 : 35);
    result.set("EALREADY", onLinux ? 114 : 37);
    result.set("EBADF", 9);
    result.set("EBADMSG", onLinux ? 74 : 94);
    result.set("EBUSY", 16);
    result.set("ECANCELED", onLinux ? 125 : 89);
    result.set("ECHILD", 10);
    result.set("ECONNABORTED", onLinux ? 103 : 53);
    result.set("ECONNREFUSED", onLinux ? 111 : 61);
    result.set("ECONNRESET", onLinux ? 104 : 54);
    result.set("EDEADLK", onLinux ? 35 : 11);
    result.set("EDESTADDRREQ", onLinux ? 89 : 39);
    result.set("EDOM", 33);
    result.set("EDQUOT", onLinux ? 122 : 69);
    result.set("EEXIST", 17);
    result.set("EFAULT", 14);
    result.set("EFBIG", 27);
    result.set("EHOSTUNREACH", onLinux ? 113 : 65);
    result.set("EIDRM", onLinux ? 43 : 90);
    result.set("EILSEQ", onLinux ? 84 : 92);
    result.set("EINPROGRESS", onLinux ? 115 : 36);
    result.set("EINTR", 4);
    result.set("EINVAL", 22);
    result.set("EIO", 5);
    result.set("EISCONN", onLinux ? 106 : 56);
    result.set("EISDIR", 21);
    result.set("ELOOP", onLinux ? 40 : 62);
    result.set("EMFILE", 24);
    result.set("EMLINK", 31);
    result.set("EMSGSIZE", onLinux ? 90 : 40);
    result.set("EMULTIHOP", onLinux ? 72 : 95);
    result.set("ENAMETOOLONG", onLinux ? 36 : 63);
    result.set("ENETDOWN", onLinux ? 100 : 50);
    result.set("ENETRESET", onLinux ? 102 : 52);
    result.set("ENETUNREACH", onLinux ? 101 : 51);
    remainingErrors(result, onLinux);
    return move(result);
}

function remainingErrors(result: mut<Map<string, int32>>, onLinux: boolean): void {
    result.set("ENFILE", 23);
    result.set("ENOBUFS", onLinux ? 105 : 55);
    result.set("ENODATA", onLinux ? 61 : 96);
    result.set("ENODEV", 19);
    result.set("ENOENT", 2);
    result.set("ENOEXEC", 8);
    result.set("ENOLCK", onLinux ? 37 : 77);
    result.set("ENOLINK", onLinux ? 67 : 97);
    result.set("ENOMEM", 12);
    result.set("ENOMSG", onLinux ? 42 : 91);
    result.set("ENOPROTOOPT", onLinux ? 92 : 42);
    result.set("ENOSPC", 28);
    result.set("ENOSR", onLinux ? 63 : 98);
    result.set("ENOSTR", onLinux ? 60 : 99);
    result.set("ENOSYS", onLinux ? 38 : 78);
    result.set("ENOTCONN", onLinux ? 107 : 57);
    result.set("ENOTDIR", 20);
    result.set("ENOTEMPTY", onLinux ? 39 : 66);
    result.set("ENOTSOCK", onLinux ? 88 : 38);
    result.set("ENOTSUP", onLinux ? 95 : 45);
    result.set("ENOTTY", 25);
    result.set("ENXIO", 6);
    result.set("EOPNOTSUPP", onLinux ? 95 : 102);
    result.set("EOVERFLOW", onLinux ? 75 : 84);
    result.set("EPERM", 1);
    result.set("EPIPE", 32);
    result.set("EPROTO", onLinux ? 71 : 100);
    result.set("EPROTONOSUPPORT", onLinux ? 93 : 43);
    result.set("EPROTOTYPE", onLinux ? 91 : 41);
    result.set("ERANGE", 34);
    result.set("EROFS", 30);
    result.set("ESPIPE", 29);
    result.set("ESRCH", 3);
    result.set("ESTALE", onLinux ? 116 : 70);
    result.set("ETIME", onLinux ? 62 : 101);
    result.set("ETIMEDOUT", onLinux ? 110 : 60);
    result.set("ETXTBSY", 26);
    result.set("EWOULDBLOCK", onLinux ? 11 : 35);
    result.set("EXDEV", 18);
}

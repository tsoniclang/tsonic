import { cString, decodeUtf8 } from "../text";
import { unsafe } from "lang:unsafe";
import { File, OpenOptions } from "std::fs";
import { Error as IoError } from "std::io";
import { size_of, zeroed } from "std::mem";
import {
    read,
    inotify_init1,
    inotify_add_watch,
    inotify_rm_watch,
    kqueue,
    fcntl,
    kevent_,
    inotify_event,
    IN_NONBLOCK,
    IN_CLOEXEC,
    IN_MODIFY,
    IN_ATTRIB,
    IN_CREATE,
    IN_DELETE,
    IN_MOVED_FROM,
    IN_MOVED_TO,
    IN_MOVE_SELF,
    IN_DELETE_SELF,
    IN_UNMOUNT,
    IN_IGNORED,
    IN_Q_OVERFLOW,
    IN_ONLYDIR,
    IN_DONT_FOLLOW,
    IN_ISDIR,
    kevent,
    timespec,
    EVFILT_VNODE,
    EV_ADD,
    EV_CLEAR,
    EV_ERROR,
    NOTE_DELETE,
    NOTE_RENAME,
    NOTE_REVOKE,
    NOTE_WRITE,
    NOTE_EXTEND,
    NOTE_ATTRIB,
    NOTE_LINK,
    O_EVTONLY,
    O_NOFOLLOW,
    F_SETFD,
    FD_CLOEXEC,
    EINVAL,
    EAGAIN,
    EWOULDBLOCK,
    EINTR,
    NAME_MAX,
} from "libc";
import { address, copyPrefix } from "../pointers";
import { linux } from "../system/host";

export type Subscription = { key: int32; owner: File | null };
export type Event = {
    key: int32;
    name: string;
    rename: boolean;
    lost: boolean;
    detached: boolean;
    subtree: boolean;
};

export function notifications(): File {
    let fd: int32;
    if (linux()) {
        fd = unsafe(() => inotify_init1(IN_NONBLOCK | IN_CLOEXEC));
    } else {
        fd = unsafe(() => kqueue());
    }
    if (fd < 0) {
        throw IoError.last_os_error();
    }
    const file = unsafe(() => File.from_raw_fd(fd));
    if (!linux()) {
        if (unsafe(() => fcntl(fd, F_SETFD, FD_CLOEXEC)) < 0) {
            throw IoError.last_os_error();
        }
    }
    return move(file);
}

export function subscribe(fd: int32, path: string, directory: boolean, root: boolean): Subscription {
    if (linux()) {
        const text = cString(path);
        let mask = IN_ATTRIB | IN_MODIFY | IN_MOVE_SELF | IN_DELETE_SELF;
        if (!root) {
            mask |= IN_DONT_FOLLOW;
        }
        if (directory) {
            mask |= IN_ONLYDIR | IN_CREATE | IN_DELETE | IN_MOVED_TO | IN_MOVED_FROM;
        }
        const key = unsafe(() => inotify_add_watch(fd, text, mask));
        if (key < 0) {
            throw IoError.last_os_error();
        }
        return { key, owner: null };
    } else {
        let options = new OpenOptions();
        options.read(true);
        options.custom_flags(root ? O_EVTONLY : O_EVTONLY | O_NOFOLLOW);
        const owner = options.open(path);
        const key = owner.as_raw_fd();
        let change = unsafe(() => zeroed<kevent>());
        change.ident = uint64(key);
        change.filter = EVFILT_VNODE;
        change.flags = EV_ADD | EV_CLEAR;
        change.fflags = NOTE_DELETE | NOTE_RENAME | NOTE_REVOKE | NOTE_WRITE | NOTE_EXTEND | NOTE_ATTRIB | NOTE_LINK;
        const zero = unsafe(() => zeroed<timespec>());
        let none: kevent[] = [];
        if (unsafe(() => kevent_(fd, [change], 1, none.slice(0), 0, zero)) < 0) {
            throw IoError.last_os_error();
        }
        return { key, owner: move(owner) };
    }
}

export function unsubscribe(fd: int32, key: int32): void {
    if (linux()) {
        if (unsafe(() => inotify_rm_watch(fd, key)) < 0) {
            const error = IoError.last_os_error();
            // A deleted inode can already have been removed by the kernel.
            const code = error.raw_os_error();
            if (code === null) {
                throw move(error);
            }
            if (code !== EINVAL) {
                throw move(error);
            }
        }
    }
}

function eventName(bytes: uint8[], start: uint32, end: uint32): string {
    if (start === end) {
        return "";
    }
    let last = start;
    while (last < end && bytes[last] !== 0) {
        last += 1;
    }
    if (last === end) {
        throw new Error("EIO: Unterminated filesystem event");
    }
    return decodeUtf8(bytes.slice(start, last), "EINVAL: Filesystem event name is not UTF-8");
}

export function nextEvent(fd: int32): Event | null {
    if (linux()) {
        const header = uint32(size_of<inotify_event>());
        const maximum = header + uint32(NAME_MAX) + 1;
        let bytes: uint8[] = [];
        bytes.resize(maximum, 0);
        let capacity = header;
        while (true) {
            const count = unsafe(() => read(fd, bytes.slice(0, capacity), uint64(capacity)));
            if (count < 0) {
                const error = IoError.last_os_error();
                const code = error.raw_os_error();
                if (code === null) {
                    throw move(error);
                }
                if (code === EAGAIN || code === EWOULDBLOCK) {
                    return null;
                }
                if (code === EINTR) {
                    continue;
                }
                if (code !== EINVAL || capacity === maximum) {
                    throw move(error);
                }
                // Grow by at most one header, so a second event never fits.
                capacity = capacity + header > maximum ? maximum : capacity + header;
                continue;
            }
            if (count < int64(header) || count > int64(capacity)) {
                throw new Error("EIO: Short inotify event");
            }
            let row: inotify_event[1] = [unsafe(() => zeroed<inotify_event>())];
            const target = unsafe(() => address<inotify_event>(row.slice(0)));
            const source = unsafe(() => address<uint8>(bytes.slice(0, header)));
            unsafe(() => copyPrefix<uint8>(target.cast<uint8>(), source, header));
            const item: borrow<inotify_event> = row[0];
            if (item.len !== uint32(count) - header) {
                throw new Error("EIO: Invalid inotify length");
            }
            const flags = item.mask;
            if ((flags & IN_Q_OVERFLOW) !== 0) {
                throw new Error("ENOSPC: Filesystem watch overflow");
            }
            if ((flags & IN_UNMOUNT) !== 0) {
                throw new Error("ESTALE: Watched filesystem unmounted");
            }
            return {
                key: item.wd,
                name: eventName(bytes, header, uint32(count)),
                rename:
                    (flags & (IN_CREATE | IN_DELETE | IN_MOVED_FROM | IN_MOVED_TO | IN_MOVE_SELF | IN_DELETE_SELF)) !==
                    0,
                lost: (flags & (IN_MOVE_SELF | IN_DELETE_SELF | IN_IGNORED)) !== 0,
                detached: (flags & IN_IGNORED) !== 0,
                subtree: (flags & IN_ISDIR) !== 0,
            };
        }
    } else {
        const zero = unsafe(() => zeroed<timespec>());
        let events: kevent[1] = [unsafe(() => zeroed<kevent>())];
        const none: kevent[] = [];
        while (true) {
            const count = unsafe(() => kevent_(fd, none.slice(0), 0, events.slice(0), 1, zero));
            if (count < 0) {
                const error = IoError.last_os_error();
                const code = error.raw_os_error();
                if (code === null) {
                    throw move(error);
                }
                if (code === EINTR) {
                    continue;
                }
                throw move(error);
            }
            if (count === 0) {
                return null;
            }
            const item = events[0];
            if ((item.flags & EV_ERROR) !== 0) {
                throw IoError.from_raw_os_error(int32(item.data));
            }
            if ((item.fflags & NOTE_REVOKE) !== 0) {
                throw new Error("ESTALE: Watched entry revoked");
            }
            const lost = (item.fflags & (NOTE_DELETE | NOTE_RENAME)) !== 0;
            return {
                key: int32(item.ident),
                name: "",
                rename: lost,
                lost,
                detached: false,
                subtree: (item.fflags & NOTE_WRITE) !== 0,
            };
        }
    }
}

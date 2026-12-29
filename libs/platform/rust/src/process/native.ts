import { Send, Sync } from "lang:capabilities";
import { drop } from "lang:classes";
import { UnsafeCell, enclose, access } from "lang:cell";
import { Lock } from "../threads";
import { Unsafe, unsafe } from "lang:unsafe";
import { Error as IoError } from "std::io";
import { zeroed } from "std::mem";
import {
    isatty,
    ioctl,
    winsize,
    TIOCGWINSZ,
    termios,
    tcgetattr,
    tcsetattr,
    cfmakeraw,
    TCSANOW,
    VMIN,
    VTIME,
    EINTR,
    ENOTTY,
    EBADF,
    EINVAL,
} from "libc";

export type Terminal = { size: uint32 | null };

export function terminal(fd: int32): Terminal | null {
    if (unsafe(() => isatty(fd)) === 0) {
        const error = IoError.last_os_error();
        const code = error.raw_os_error();
        if (code === null) {
            throw move(error);
        }
        if (code === ENOTTY || code === EBADF || code === EINVAL) {
            return null;
        }
        throw move(error);
    }
    let value = unsafe(() => zeroed<winsize>());
    // TIOCGWINSZ writes one winsize through the trailing argument.
    if (unsafe(() => ioctl(fd, TIOCGWINSZ, value)) < 0) {
        const error = IoError.last_os_error();
        const code = error.raw_os_error();
        if (code === null) {
            throw move(error);
        }
        if (code === ENOTTY || code === EINVAL) {
            return { size: null };
        }
        throw move(error);
    }
    if (value.ws_col === 0 || value.ws_row === 0) {
        return { size: null };
    }
    return { size: uint32(value.ws_col) | (uint32(value.ws_row) << 16) };
}

function apply(value: termios): void {
    while (unsafe(() => tcsetattr(0, TCSANOW, value)) < 0) {
        const error = IoError.last_os_error();
        const code = error.raw_os_error();
        if (code === null || code !== EINTR) {
            throw move(error);
        }
    }
}

class Attributes {
    private original: termios | null;
    constructor() {
        this.original = null;
    }

    restore(this: mut<Attributes>): void {
        if (this.original === null) {
            return;
        }
        apply(this.original);
        this.original = null;
    }

    update(this: mut<Attributes>, enabled: boolean | null): boolean {
        if (enabled !== null && !enabled) {
            this.restore();
            return false;
        }
        let current = unsafe(() => zeroed<termios>());
        if (unsafe(() => tcgetattr(0, current)) < 0) {
            const error = IoError.last_os_error();
            const code = error.raw_os_error();
            if (code === null) {
                throw move(error);
            }
            if (enabled === null && code === ENOTTY) {
                return false;
            }
            throw move(error);
        }
        let raw = current.clone();
        unsafe(() => cfmakeraw(raw));
        if (enabled === null) {
            return (
                raw.c_lflag === current.c_lflag &&
                raw.c_iflag === current.c_iflag &&
                raw.c_oflag === current.c_oflag &&
                raw.c_cflag === current.c_cflag &&
                raw.c_cc[uint32(VMIN)] === current.c_cc[uint32(VMIN)] &&
                raw.c_cc[uint32(VTIME)] === current.c_cc[uint32(VTIME)]
            );
        }
        apply(raw);
        if (this.original === null) {
            this.original = move(current);
        }
        return true;
    }

    @drop
    release(this: mut<Attributes>): void {
        // Explicit disable reports failure. Slot teardown has no caller.
        try {
            this.restore();
        } catch {}
    }
}

// One nonrecursive grant guards the plain attributes. No borrow survives leave or reaches final restoration.
export class TerminalState implements Unsafe<Send>, Unsafe<Sync> {
    private readonly lock: Lock;
    private readonly attributes: UnsafeCell<Attributes>;

    constructor() {
        this.lock = new Lock();
        this.attributes = enclose(new Attributes());
    }

    update(enabled: boolean | null): boolean {
        if (!this.lock.enter()) {
            throw new Error("Recursive terminal mode change");
        }
        try {
            // No reference to the attributes survives the held grant.
            return unsafe(() => access(this.attributes)).update(enabled);
        } finally {
            unsafe(() => this.lock.leave());
        }
    }
}

export function terminalState(): TerminalState {
    return new TerminalState();
}

export function updateRawMode(state: TerminalState, enabled: boolean | null): boolean {
    return state.update(enabled);
}

export function retireTerminal(state: owned<TerminalState>): void {
    // Dropping the removed owner restores the original attributes.
}

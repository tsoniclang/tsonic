import { types } from "node:util";
import { constants } from "node:os";
import { stderr, exit } from "node:process";

const numbers = {
    ENOENT: 1, ENOTDIR: 2, EACCES: 3, EPERM: 3, EEXIST: 4, EISDIR: 5, ENOTEMPTY: 6,
    EINVAL: 7, EROFS: 8, EXDEV: 9, EMLINK: 10, EBUSY: 11, ETXTBSY: 11, ENAMETOOLONG: 12, ENOSPC: 13,
    EMFILE: 14, ENFILE: 15, ENOBUFS: 16, ENOMEM: 17, EAFNOSUPPORT: 18, EADDRNOTAVAIL: 19,
    ECONNREFUSED: 20, EAGAIN: 21, EWOULDBLOCK: 21, EPIPE: 22
};

const errno = new Map();
for (const [name, value] of Object.entries(numbers)) {
    const code = constants.errno[name];
    if (code !== undefined) errno.set(code, value);
}

export class Fault {
    #code;
    #name;

    constructor(raw) {
        this.#code = Number.isInteger(raw) && (raw | 0) === raw ? raw : null;
        this.#name = typeof raw === "string" ? raw.toWellFormed() : null;
    }

    kind() {
        if (this.#code !== null) return errno.get(Math.abs(this.#code)) ?? 0;
        return Object.hasOwn(numbers, this.#name) ? numbers[this.#name] : 0;
    }

    code() { return this.#code; }
    name() { return this.#name; }
}

// A retained cause can be any thrown value. Never invoke accessors or
// proxy traps while the delivery machinery reads a stored failure.
function field(object, key) {
    if (object == null || types.isProxy(object)) return undefined;
    return Object.getOwnPropertyDescriptor(object, key)?.value;
}

export function fault(error) {
    const saved = field(field(error, "report"), "detail");
    if (saved != null) return new Fault(field(saved, "nativeCode"));
    if (types.isProxy(error)) return new Fault(null);
    const code = field(error, "code");
    if (code != null) return new Fault(code);
    if (Object.hasOwn(error, "cause")) {
        return new Fault(code === undefined ? field(field(error, "cause"), "code") : null);
    }
    return field(error, "kind") == null ? null : new Fault(null);
}

export function claim(error) {
    if (error.report.offered) return false;
    error.report.offered = true;
    return true;
}

export function damaged(text) {
    try {
        stderr.write(text + "\n");
    } finally {
        exit(1);
    }
}

export function stack() { return new Error().stack ?? ""; }

import { isEmpty } from "common:text";
export class MakeDirectoryOptions {
    recursive: boolean | null;

    constructor() {
        this.recursive = null;
    }
}

export class RmOptions {
    force: boolean | null;
    recursive: boolean | null;

    constructor() {
        this.force = null;
        this.recursive = null;
    }
}

export class ReadDirectoryOptions {
    recursive: boolean | null;

    constructor() {
        this.recursive = null;
    }
}

export class ReadDirectoryEntriesOptions {
    recursive: boolean | null;

    constructor() {
        this.recursive = null;
    }
}

export class CopyOptions {
    recursive: boolean | null;
    dereference: boolean | null;
    force: boolean | null;
    errorOnExist: boolean | null;
    preserveTimestamps: boolean | null;
    verbatimSymlinks: boolean | null;

    constructor() {
        this.recursive = null;
        this.dereference = null;
        this.force = null;
        this.errorOnExist = null;
        this.preserveTimestamps = null;
        this.verbatimSymlinks = null;
    }
}

export type CopySettings = {
    recursive: boolean;
    dereference: boolean;
    force: boolean;
    errorOnExist: boolean;
    preserveTimestamps: boolean;
    verbatimSymlinks: boolean;
};

export function copySettings(options: CopyOptions): CopySettings {
    const dereference = options.dereference ?? false;
    const verbatimSymlinks = options.verbatimSymlinks ?? false;
    if (dereference && verbatimSymlinks) {
        throw new Error("ERR_INVALID_ARG_VALUE: dereference and verbatimSymlinks cannot both be true");
    }
    return {
        recursive: options.recursive ?? false,
        dereference: dereference,
        force: options.force ?? true,
        errorOnExist: options.errorOnExist ?? false,
        preserveTimestamps: options.preserveTimestamps ?? false,
        verbatimSymlinks: verbatimSymlinks,
    };
}

export class OpenOptions {
    flags: string;
    mode: uint32 | null;

    constructor(flags: string) {
        this.flags = flags;
        this.mode = null;
    }
}

export class WatchOptions {
    persistent: boolean | null;
    recursive: boolean | null;

    constructor() {
        this.persistent = null;
        this.recursive = null;
    }
}

export class StreamOptions {
    flags: string | null;
    encoding: string | null;
    start: int64 | null;
    end: int64 | null;
    highWaterMark: uint32 | null;
    autoClose: boolean | null;

    constructor() {
        this.flags = null;
        this.encoding = null;
        this.start = null;
        this.end = null;
        this.highWaterMark = null;
        this.autoClose = null;
    }
}

export class WriteStreamOptions {
    flags: string | null;
    encoding: string | null;
    mode: uint32 | null;
    highWaterMark: uint32 | null;
    autoClose: boolean | null;
    start: int64 | null;

    constructor() {
        this.flags = null;
        this.encoding = null;
        this.mode = null;
        this.highWaterMark = null;
        this.autoClose = null;
        this.start = null;
    }
}

export class GlobOptions {
    cwd: string | null;
    exclude: string[] | null;

    constructor() {
        this.cwd = null;
        this.exclude = null;
    }
}

export class StatOptions {
    throwIfNoEntry: boolean | null;

    constructor() {
        this.throwIfNoEntry = null;
    }
}

export function validateTextEncoding(name: string): void {
    if (name.isEmpty()) {
        throw new Error("ERR_INVALID_ARG_VALUE: Empty encoding selects bytes");
    }
}

export function validateTime(value: float64): void {
    if (value !== value || value > 1.7976931348623157e308 || value < -1.7976931348623157e308) {
        throw new Error("ERR_INVALID_ARG_VALUE: The time in seconds must be finite");
    }
}

import { Copy } from "lang:capabilities";

// No descriptor, waker or borrowed storage crosses this boundary.
export class FileRequest implements Copy {
    readonly path: string;
    readonly flags: uint32;
    readonly mode: uint32;

    constructor(path: string, flags: string, mode: uint32) {
        this.path = path;
        this.flags = openFlags(flags);
        this.mode = mode;
    }
}

function openFlags(flags: string): uint32 {
    if (flags === "r") {
        return 1;
    }
    if (flags === "r+") {
        return 3;
    }
    if (flags === "rs" || flags === "sr") {
        return 65;
    }
    if (flags === "rs+" || flags === "sr+") {
        return 67;
    }
    if (flags === "w") {
        return 14;
    }
    if (flags === "w+") {
        return 15;
    }
    if (flags === "wx" || flags === "xw") {
        return 46;
    }
    if (flags === "wx+" || flags === "xw+") {
        return 47;
    }
    if (flags === "a") {
        return 22;
    }
    if (flags === "a+") {
        return 23;
    }
    if (flags === "ax" || flags === "xa") {
        return 54;
    }
    if (flags === "ax+" || flags === "xa+") {
        return 55;
    }
    if (flags === "as" || flags === "sa") {
        return 86;
    }
    if (flags === "as+" || flags === "sa+") {
        return 87;
    }
    throw new Error("ERR_INVALID_ARG_VALUE: Invalid flags " + flags);
}

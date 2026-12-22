import { invalidRange, isUint32, type mut, type uint32 } from "../platform/core.js";
import { createNames, findName, internName, nameAt, nameCount, type Names } from "../platform/names.js";

export class TextIndex {
    private names: Names;
    private readonly limit: uint32;

    constructor(limit: uint32) {
        if (!isUint32(limit)) invalidRange("Invalid text index limit");
        this.names = createNames();
        this.limit = limit;
    }

    count(): uint32 {
        return nameCount(this.names);
    }

    lookup(key: string): uint32 | null {
        return findName(this.names, key);
    }

    key(index: uint32): string {
        return nameAt(this.names, index);
    }

    intern(this: mut<TextIndex>, key: string): uint32 | null {
        if (this.count() === this.limit) return this.lookup(key);
        return internName(this.names, key);
    }
}

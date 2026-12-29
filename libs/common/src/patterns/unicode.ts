import { includes, words } from "../text/tables";
import { rangeData, foldData, foldIndex } from "./data";

// Immutable constant data is shared by all active searches.
const ranges = words(rangeData);

export class Unicode {
    private readonly entries: uint32[];
    readonly groups: uint32[];

    constructor() {
        this.entries = words(foldIndex);
        this.groups = words(foldData);
    }

    group(c: uint32): uint32 | null {
        let first: uint32 = 0;
        let end = this.entries.len() / 2;
        while (first < end) {
            const i = first + (end - first) / 2;
            const key = this.entries[2 * i];
            if (c < key) {
                end = i;
            } else if (c > key) {
                first = i + 1;
            } else {
                return this.entries[2 * i + 1];
            }
        }
        return null;
    }

    canonical(c: uint32): uint32 {
        const index = this.group(c);
        return index === null ? c : this.groups[index + 1];
    }

    contains(offset: uint32, c: uint32): boolean {
        return includes(ranges, offset, c);
    }
}

export const unicode = new Unicode();

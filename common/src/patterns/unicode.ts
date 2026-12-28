import { includes, words } from "../text/tables";
import { aliases, locations, rangeData, foldData } from "./data";

function names(): Map<string, uint32> {
    const offsets = words(locations);
    let table = new Map<string, uint32>();
    let i: uint32 = 0;
    for (const key of aliases.split(" ")) {
        table.set(key, offsets[i]);
        i += 1;
    }
    return move(table);
}

function classes(groups: Slice<uint32>): Map<uint32, uint32> {
    let table = new Map<uint32, uint32>();
    let start: uint32 = 0;
    while (start < groups.count) {
        const end = start + 1 + groups[start];
        for (let i = start + 1; i < end; i += 1) table.set(groups[i], start);
        start = end;
    }
    return move(table);
}

export class Unicode {
    private readonly properties: Map<string, uint32>;
    private readonly ranges: uint32[];
    private readonly folds: Map<uint32, uint32>;
    readonly groups: uint32[];

    constructor() {
        this.properties = names();
        this.ranges = words(rangeData);
        const groups = words(foldData);
        this.folds = classes(groups);
        this.groups = move(groups);
    }

    group(c: uint32): uint32 | null { return this.folds.get(c); }

    canonical(c: uint32): uint32 {
        const index = this.group(c);
        return index === null ? c : this.groups[index + 1];
    }

    contains(name: string, c: uint32): boolean {
        const offset = this.properties[name];
        return includes(this.ranges, offset, c);
    }
}

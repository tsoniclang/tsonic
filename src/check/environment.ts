import type { NodeId } from "../model/ids.js";
import { move, type borrow, type ImplicitlyCopyable, type owned, type uint32 } from "../platform/core.js";
import { rowAt, rowCount, type List } from "../platform/list.js";
import { PairIndex } from "../platform/pair-index.js";

export class Capture implements ImplicitlyCopyable {
    readonly root: NodeId;
    readonly site: NodeId;
    readonly depth: uint32;
    readonly writes: boolean;

    constructor(root: NodeId, site: NodeId, depth: uint32, writes: boolean) {
        this.root = root;
        this.site = site;
        this.depth = depth;
        this.writes = writes;
    }
}

export class CapturePlan {
    private readonly entries: List<Capture>;
    private readonly uses: PairIndex;
    readonly writes: boolean;

    constructor(entries: owned<List<Capture>>, uses: owned<PairIndex>, writes: boolean) {
        this.entries = move(entries);
        this.uses = move(uses);
        this.writes = writes;
    }

    count(): uint32 { return rowCount(this.entries); }
    at(position: owned<uint32>): borrow<Capture> { return rowAt(this.entries, position); }

    position(occurrence: NodeId): uint32 | null {
        return this.uses.lookup(occurrence.index(), 0);
    }
}

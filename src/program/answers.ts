import { Id } from "../base/id.js";
import { PairIndex } from "../base/pair-index.js";
import type { Constant } from "../core/constant.js";
import { type ModuleConstantId, ModuleConstantKey } from "../core/key.js";
import { type mut, type uint32 } from "../platform/core.js";
import { appendRow, createList, type List, rowAt, rowCount } from "../platform/list.js";
import type { NodeId } from "../syntax/node.js";
import { unwritten } from "../typing/context.js";

// A private body asks the machine for a value. Its executable counterpart gets the completed constant.
export class Answers {
    private sites: PairIndex;
    private values: List<ModuleConstantId | Constant>;

    constructor() {
        this.sites = new PairIndex();
        this.values = createList<ModuleConstantId | Constant>();
    }

    reserve(this: mut<Answers>, site: NodeId, position: uint32): void {
        this.add(site, new Id<ModuleConstantKey>(position));
    }

    add(this: mut<Answers>, site: NodeId, value: ModuleConstantId | Constant): void {
        this.sites.insert(site.position, 0, rowCount(this.values));
        appendRow(this.values, value);
    }

    at(site: NodeId): ModuleConstantId | Constant {
        const position = this.sites.lookup(site.position, 0);
        if (position === null) return unwritten(site);
        return rowAt(this.values, position);
    }
}

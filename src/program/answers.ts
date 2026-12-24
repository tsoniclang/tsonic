import { Id } from "../base/id.js";
import { PairIndex } from "../base/pair-index.js";
import type { Constant } from "../core/constant.js";
import { Keys } from "../instances/keys.js";
import { type InstanceKey, type InstanceId, type ModuleConstantId, ModuleConstantKey } from "../core/key.js";
import { Error, type mut, type uint32 } from "../platform/core.js";
import { appendRow, createList, type List, rowAt, rowCount } from "../platform/list.js";
import type { NodeId } from "../syntax/node.js";
import { Made } from "./made.js";

// A private body asks the machine for a value. Its executable counterpart gets the completed constant.
export class Answers {
    private keys: Keys;
    private roots: PairIndex;
    private sites: PairIndex;
    private values: List<ModuleConstantId | Constant>;
    // The functions that `code` made. A private body has none.
    made: Made;

    constructor() {
        this.keys = new Keys();
        this.roots = new PairIndex();
        this.sites = new PairIndex();
        this.values = createList<ModuleConstantId | Constant>();
        this.made = new Made();
    }

    reserve(this: mut<Answers>, site: NodeId, position: uint32, root: InstanceId, key: InstanceKey | null): void {
        this.roots.insert(root.position, 0, position);
        this.add(site, new Id<ModuleConstantKey>(position), key);
    }

    operand(id: InstanceId): uint32 | null { return this.roots.lookup(id.position, 0); }

    add(this: mut<Answers>, site: NodeId, value: ModuleConstantId | Constant, key: InstanceKey | null): void {
        const owner: uint32 = key === null ? 0 : this.keys.intern(key).position + 1;
        this.sites.insert(site.position, owner, rowCount(this.values));
        appendRow(this.values, value);
    }

    has(site: NodeId, key: InstanceKey | null): boolean {
        const owner = key === null ? null : this.keys.lookup(key);
        if (key !== null && owner === null) return false;
        return this.sites.lookup(site.position, owner === null ? 0 : owner.position + 1) !== null;
    }

    at(site: NodeId, key: InstanceKey | null): ModuleConstantId | Constant {
        const owner = key === null ? null : this.keys.lookup(key);
        if (key !== null && owner === null) throw new Error("Missing answers of an application");
        const position = this.sites.lookup(site.position, owner === null ? 0 : owner.position + 1);
        if (position === null) throw new Error("Missing answer of a request");
        return rowAt(this.values, position);
    }
}

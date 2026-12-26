import type { Bindings } from "../../names/resolution/scopes.js";
import { noArguments } from "../../types/rows/type-rows.js";
import type { NumericBits } from "../../platform/bits.js";
import { Id } from "../../base/identity/id.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import type { Constant, ConstantId } from "../../core/storage/constant.js";
import { Keys } from "../../instances/keys.js";
import { InstanceKey, type InstanceId, type ModuleConstantId, ModuleConstantKey } from "../../core/storage/key.js";
import { Error, type mut, type uint32 } from "../../platform/core.js";
import { appendRow, createList, type List, rowAt, rowCount } from "../../platform/list.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import { Made } from "../rows/made.js";

export function answerKey(bindings: Bindings, node: NodeId, key: InstanceKey): InstanceKey {
    const member = bindings.memberAt(node);
    if (member === null || !bindings.definition(member).same(node)) return key;
    return new InstanceKey(member, key.owner, noArguments, null);
}

// A private body asks the machine for a value. Its executable counterpart gets the completed constant.
export class Answers {
    private keys: Keys;
    private roots: PairIndex;
    private sites: PairIndex;
    private values: List<ModuleConstantId | ConstantId | Constant>;
    // The numbers of requests that have run, by the position of the request.
    private known: PairIndex;
    private numbers: List<NumericBits>;
    // The functions that `code` made. A private body has none.
    made: Made;

    constructor() {
        this.keys = new Keys();
        this.roots = new PairIndex();
        this.sites = new PairIndex();
        this.values = createList<ModuleConstantId | ConstantId | Constant>();
        this.known = new PairIndex();
        this.numbers = createList<NumericBits>();
        this.made = new Made();
    }

    reserve(this: mut<Answers>, site: NodeId, position: uint32, root: InstanceId, key: InstanceKey | null): void {
        this.roots.insert(root.position, 0, position);
        this.add(site, new Id<ModuleConstantKey>(position), key);
    }

    learn(this: mut<Answers>, position: uint32, bits: NumericBits): void {
        if (this.known.insert(position, 0, rowCount(this.numbers)) === null) appendRow(this.numbers, bits);
    }

    number(position: uint32): NumericBits | null {
        const row = this.known.lookup(position, 0);
        return row === null ? null : rowAt(this.numbers, row);
    }

    operand(id: InstanceId): uint32 | null { return this.roots.lookup(id.position, 0); }

    add(this: mut<Answers>, site: NodeId, value: ModuleConstantId | ConstantId | Constant, key: InstanceKey | null): void {
        const owner: uint32 = key === null ? 0 : this.keys.intern(key).position + 1;
        this.sites.insert(site.position, owner, rowCount(this.values));
        appendRow(this.values, value);
    }

    has(site: NodeId, key: InstanceKey | null): boolean {
        const owner = key === null ? null : this.keys.lookup(key);
        if (key !== null && owner === null) return false;
        return this.sites.lookup(site.position, owner === null ? 0 : owner.position + 1) !== null;
    }

    at(site: NodeId, key: InstanceKey | null): ModuleConstantId | ConstantId | Constant {
        const owner = key === null ? null : this.keys.lookup(key);
        if (key !== null && owner === null) throw new Error("Missing answers of an application");
        const position = this.sites.lookup(site.position, owner === null ? 0 : owner.position + 1);
        if (position === null) throw new Error("Missing answer of a request");
        return rowAt(this.values, position);
    }
}

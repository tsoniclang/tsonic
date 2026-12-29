import { IdList } from "../../base/identity/list.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import type { InstanceKey } from "../../core/storage/key.js";
import { Keys } from "../../instances/keys.js";
import { type ImplicitlyCopyable, move, type mut, type uint32 } from "../../platform/core.js";
import { appendRow, createList, type List, rowAt, rowCount } from "../../platform/list.js";
import type { Node, NodeId, NodeList } from "../../syntax/nodes/node.js";
import type { TypeId } from "../../types/rows/type-rows.js";

// The function that `code` has made for one application, with its closed function type.
export class MadeFunction implements ImplicitlyCopyable {
    readonly key: InstanceKey;
    readonly form: TypeId;

    constructor(key: InstanceKey, form: TypeId) {
        this.key = key;
        this.form = form;
    }
}

// From a place of `code`, with the instance of the function around it, to the made function. The instance is null if that
// function is not generic. Texts with an equal content at two places give two functions.
export class Made {
    private keys: Keys;
    private rows: PairIndex;
    private functions: List<MadeFunction>;
    // The places in the order of the texts among the files.
    private sites: IdList<Node>;

    constructor() {
        this.keys = new Keys();
        this.rows = new PairIndex();
        this.functions = createList<MadeFunction>();
        this.sites = new IdList<Node>();
    }

    add(this: mut<Made>, site: NodeId, owner: InstanceKey | null, made: MadeFunction): void {
        const around: uint32 = owner === null ? 0 : this.keys.intern(owner).position + 1;
        this.rows.insert(site.position, around, rowCount(this.functions));
        appendRow(this.functions, made);
        this.sites.append(site);
    }

    find(site: NodeId, owner: InstanceKey | null): MadeFunction | null {
        const known = owner === null ? null : this.keys.lookup(owner);
        if (owner !== null && known === null) {
            return null;
        }
        const row = this.rows.lookup(site.position, known === null ? 0 : known.position + 1);
        return row === null ? null : rowAt(this.functions, row);
    }

    places(): NodeList {
        let places = new IdList<Node>();
        for (let i: uint32 = 0; i < this.sites.count(); i += 1) {
            places.append(this.sites.at(i));
        }
        return move(places);
    }
}

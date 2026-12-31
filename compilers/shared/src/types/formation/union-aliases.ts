import { PairIndex } from "../../base/identity/pair-index.js";
import type { TypeId, UnionUse } from "../rows/type-rows.js";
import type { mut } from "../../platform/core.js";
import { type List, createList, appendRow, rowAt, rowCount } from "../../platform/list.js";

export class UnionAliases {
    private positions: PairIndex;
    private uses: List<UnionUse>;

    constructor() {
        this.positions = new PairIndex();
        this.uses = createList<UnionUse>();
    }

    record(this: mut<UnionAliases>, type: TypeId, usage: UnionUse): void {
        const position = this.positions.insert(type.position, 0, rowCount(this.uses));
        if (position === null) {
            appendRow(this.uses, usage);
        } else {
            const prior = rowAt(this.uses, position);
            if (!prior.declaration.same(usage.declaration) || prior.actuals.domain !== usage.actuals.domain) {
                this.positions.insert(type.position, 1, 1);
            }
        }
    }

    application(type: TypeId): UnionUse | null {
        const index = this.positions.lookup(type.position, 0);
        return index === null || this.positions.lookup(type.position, 1) !== null ? null : rowAt(this.uses, index);
    }
}

import { Id } from "../../base/identity/id.js";
import { type Uint32Vector, zeros } from "../../base/identity/uint32-vector.js";
import { Cleanup } from "../../core/storage/layout.js";
import { type borrow, is, type uint32 } from "../../platform/core.js";
import { type Call, elementUse } from "../../core/operations/call.js";
import type { Types } from "../../types/formation/formation.js";
import { insideAt } from "../../types/domains/domains.js";
import type { TypeId, TypeRow } from "../../types/rows/type-rows.js";
import type { Program } from "../rows/program.js";
import type { TypeContents } from "../types/type-contents.js";
import type { Selection } from "./selection/selection.js";

// The call itself releases these values, even when it only borrows the collection.
export function releasedElement(types: Types, call: Call): TypeId | null {
    const target = elementUse(call.target);
    if (target === null || !target.operation.effect.elements.releases) return null;
    const at = insideAt(types.kind(target.type));
    return at === null ? null : types.argument(target.type, at);
}

// The writer adds physical work. Only the published ownership edges
// propagate that work. No writer mark can affect failure or recursion.
export class Releasing {
    private readonly contents: borrow<TypeContents, selected>;
    private active: Uint32Vector;

    constructor(program: Program, selected: Selection, own: Uint32Vector) {
        this.contents = selected.contents;
        this.active = zeros(program.types.count());
        for (let i: uint32 = 0; i < program.types.count(); i += 1) {
            const type = new Id<TypeRow>(i);
            if (program.types.open(type)) continue;
            if (own.at(i) !== 0 || this.contents.visible(type) || is<Cleanup>(program.cleanup(type))) {
                this.active.replace(i, 1);
            }
        }
        this.contents.owned().spread(this.active);
    }

    has(type: TypeId): boolean { return this.active.at(type.position) !== 0; }

    // A particular supplier or close can have a more precise action answer.
    throws(type: TypeId): boolean { return this.contents.throws(type); }
    hookThrows(type: TypeId): boolean { return this.contents.hookThrows(type); }
    group(type: TypeId): uint32 | null { return this.contents.group(type); }
}

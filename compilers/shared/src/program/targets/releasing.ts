import { Id } from "../../base/identity/id.js";
import { type Uint32Vector, zeros } from "../../base/identity/uint32-vector.js";
import { type borrow, type uint32 } from "../../platform/core.js";
import type { TypeId, TypeRow } from "../../types/rows/type-rows.js";
import type { Program } from "../rows/program.js";
import type { TypeContents } from "../types/type-contents.js";
import type { Failures } from "./selection/failures.js";
import type { Selection } from "./selection/selection.js";

// The writer adds physical work. Only the published ownership edges
// propagate that work. No writer mark can affect failure or recursion.
export class Releasing {
    private readonly contents: borrow<TypeContents, selected>;
    private readonly failures: borrow<Failures, selected>;
    private active: Uint32Vector;

    constructor(program: Program, selected: Selection, own: Uint32Vector) {
        this.contents = selected.contents;
        this.failures = selected.failures;
        this.active = zeros(program.types.count());
        for (let i: uint32 = 0; i < program.types.count(); i += 1) {
            const type = new Id<TypeRow>(i);
            if (program.types.open(type)) {
                continue;
            }
            if (own.at(i) !== 0 || selected.ends.visible(type)) {
                this.active.replace(i, 1);
            }
        }
        selected.ends.spread(this.contents, this.active);
    }

    has(type: TypeId): boolean {
        return this.active.at(type.position) !== 0;
    }

    // A particular supplier or close can have a more precise action answer.
    throws(type: TypeId): boolean {
        return this.failures.release(type);
    }
    hookThrows(type: TypeId): boolean {
        const hook = this.contents.fallibleHook(type);
        return hook !== null && this.failures.body(hook.position);
    }
    group(type: TypeId): uint32 | null {
        return this.contents.group(type);
    }
}

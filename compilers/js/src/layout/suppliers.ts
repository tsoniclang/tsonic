import { Id } from "@base/identity/id";
import { type Uint32Vector, zeros } from "@base/identity/uint32-vector";
import { type borrow, Error, is, move, type uint32 } from "@platform/core";
import type { ClosureKey } from "@core/storage/key";
import type { Program } from "@program/rows/program";
import type { Selection } from "@program/targets/publication/select";
import type { Dispatch } from "@program/targets/selection/dispatch";
import type { Releasing } from "@program/targets/releasing";
import type { TypeId, TypeRow } from "@types/rows/type-rows";

// A consuming body ends its own captures. A repeatable body leaves them in
// its environment, also if a consuming type delivers it. The call ends them then.
export class Suppliers {
    private readonly repeatable: Uint32Vector;

    constructor(program: Program, selection: Selection, releasing: Releasing) {
        const dispatch: borrow<Dispatch> = selection.facts.dispatch;
        let repeatable = zeros(program.types.count());
        for (let i: uint32 = 0; i < repeatable.count(); i += 1) {
            const type = new Id<TypeRow>(i);
            if (selection.facts.outside.gives(type) && releasing.has(type)) {
                repeatable.replace(i, 1);
            }
        }
        for (let i: uint32 = 0; i < dispatch.count(); i += 1) {
            const link = dispatch.callable(i);
            if (link === null || !is<uint32>(link.supplier)) {
                continue;
            }
            const body = selection.facts.bodies.identity(link.supplier);
            if (!is<Id<ClosureKey>>(body)) {
                continue;
            }
            const own = program.closure(body).type;
            if (!program.callableOnce(own) && releasing.has(own)) {
                if (selection.facts.needsExecutorRelease(own) && !selection.facts.needsExecutorRelease(link.type)) {
                    throw new Error("The end of a consumed environment has no caller executor");
                }
                repeatable.replace(link.type.position, 1);
            }
        }
        this.repeatable = move(repeatable);
    }

    ends(type: TypeId): boolean {
        return this.repeatable.at(type.position) !== 0;
    }
}

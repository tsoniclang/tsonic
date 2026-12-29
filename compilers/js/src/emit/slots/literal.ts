import { Uint32Vector, zeros } from "@base/identity/uint32-vector";
import { Begin, Complete } from "@core/operations/build";
import { Leave, ReturnExit } from "@core/operations/control";
import type { Operation, OperationId } from "@core/operations/operation";
import type { SlotId } from "@core/storage/slot";
import type { Verified } from "@core/bodies/verified";
import { type borrow, is, type mut, type uint32 } from "@platform/core";
import { construction, type Construction } from "@program/reads/construction";
import type { Outline } from "@program/rows/outline";
import type { ActionReads } from "./actions.js";
import type { Levels } from "./levels.js";
import type { Source } from "../frame/source.js";

// The object whose construction ends with the operation, or null. A return ends the one of a constructor. In another
// function it gives the result, which nothing builds.
export function finished(operation: Operation): SlotId | null {
    if (is<Complete>(operation)) {
        return operation.object;
    }
    if (!is<Leave>(operation)) {
        return null;
    }
    const exit = operation.exit;
    return is<ReturnExit>(exit) ? exit.value : null;
}

// The shared construction fixes the stores and their order. JS decides whether
// their expressions can stay open until the literal is emitted.
export class Literals {
    // Zero outside a literal, one inside. A reordered Complete holds the
    // starting offset in fields plus two.
    private parts: Uint32Vector;
    private fields: Uint32Vector;

    constructor(source: Source, needs: ActionReads, levels: Levels, outline: Outline) {
        const code: borrow<Verified> = source.code;
        const allOperations = code.body.operationCount();
        this.parts = zeros(allOperations);
        this.fields = new Uint32Vector(allOperations);
        for (let id = code.nextReached(0); id !== null; id = code.nextReached(id.position + 1)) {
            const open = code.body.row(id).operation;
            if (!is<Begin>(open) || source.layout.classes.maker(open.type) !== null) {
                continue;
            }
            const group = construction(source.program, code, outline, id);
            if (group === null || levels.guardedAt(group.complete)) {
                continue;
            }
            const block = levels.operation(group.complete).block;
            const start = levels.operation(id).block;
            if (!levels.opens(start, block) && !levels.opens(block, start)) {
                continue;
            }
            if (needs.at(id, open.result)) {
                continue;
            }
            let moved = false;
            let visible = true;
            for (let i: uint32 = 0; i < group.count(); i += 1) {
                const store = group.at(i);
                // A value saved inside a try must still be visible at Complete.
                if (
                    !levels.opens(levels.operation(store.operation).block, block) ||
                    needs.at(store.operation, open.result)
                ) {
                    visible = false;
                    break;
                }
                if (store.field !== i) {
                    moved = true;
                }
            }
            if (visible && (!moved || source.layout.shapes.object(open.type).form === null)) {
                this.mark(id, group, moved);
            }
        }
    }

    has(id: OperationId): boolean {
        return this.parts.at(id.position) !== 0;
    }
    reordered(end: OperationId): boolean {
        return this.parts.at(end.position) > 1;
    }
    fieldAt(end: OperationId, index: uint32): uint32 {
        return this.fields.at(this.parts.at(end.position) - 2 + index);
    }

    private mark(this: mut<Literals>, begin: OperationId, group: Construction, moved: boolean): void {
        this.parts.replace(begin.position, 1);
        this.parts.replace(group.complete.position, moved ? this.fields.count() + 2 : 1);
        for (let i: uint32 = 0; i < group.count(); i += 1) {
            const store = group.at(i);
            this.parts.replace(store.operation.position, 1);
            if (moved) {
                this.fields.append(store.field);
            }
        }
    }
}

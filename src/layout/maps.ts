import { Id } from "@base/identity/id";
import { type Uint32Vector, zeros } from "@base/identity/uint32-vector";
import type { Verified } from "@core/bodies/verified";
import { Call, BuiltInTarget } from "@core/operations/call";
import { Find } from "@core/operations/compute";
import { Advance, Entry } from "@core/operations/control";
import { type borrow, is, type uint32 } from "@platform/core";
import type { Program } from "@program/rows/program";
import type { Releasing } from "@program/targets/releasing";
import type { Selection } from "@program/targets/selection/selection";
import type { SharedOwners } from "@program/targets/shared-owners";
import { type BuiltIn, builtClear, builtCount, builtFound, builtGet, builtMap, builtPut, builtReserve } from "@types/builtins/operations";
import type { TypeId, TypeRow } from "@types/rows/type-rows";
import { formBigInt, formBoolean, formNumber, formString, MapShape, type Shapes } from "./model/shape.js";

function simple(shapes: Shapes, type: TypeId): boolean {
    const form = shapes.form(type);
    return form.same(formNumber) || form.same(formBigInt) || form.same(formBoolean) || form.same(formString);
}

function direct(operation: BuiltIn): boolean {
    return operation.same(builtMap) || operation.same(builtPut) || operation.same(builtGet) || operation.same(builtCount)
        || operation.same(builtClear) || operation.same(builtReserve) || operation.same(builtFound);
}

// EntryStep always gets its cell from a Find or a traversal request.
export class Maps {
    private values: Uint32Vector;

    constructor(program: Program, selected: Selection, shapes: Shapes, owners: SharedOwners, releasing: Releasing) {
        this.values = zeros(program.types.count());
        for (let i: uint32 = 0; i < program.types.count(); i += 1) {
            const type = new Id<TypeRow>(i);
            if (!shapes.closed(type)) continue;
            const shape = shapes.at(type);
            if (!is<MapShape>(shape)) continue;
            const value = shape.value;
            if (value === null || !simple(shapes, value) || !simple(shapes, program.types.argument(type, 0))) continue;
            if (releasing.has(type) || owners.reached(type) || selected.outside.crosses(type)) continue;
            this.values.replace(i, 1);
        }
        for (let body: uint32 = 0; body < selected.bodies.count; body += 1) {
            if (!selected.index.body(body)) continue;
            const code: borrow<Verified> = selected.bodies.code(program, body);
            for (let id = code.nextReached(0); id !== null; id = code.nextReached(id.position + 1)) {
                const op = code.body.row(id).operation;
                if (is<Find>(op) && (op.fails || op.misses)) this.values.replace(code.body.place(op.map).type.position, 0);
                if (is<Advance>(op) && is<Entry>(op.item)) this.values.replace(code.body.slot(op.source).type.position, 0);
                if (!is<Call>(op)) continue;
                const target = op.target;
                if (is<BuiltInTarget>(target) && !direct(target.operation)) this.values.replace(target.type.position, 0);
            }
        }
    }

    plain(type: TypeId): boolean { return this.values.at(type.position) !== 0; }
}

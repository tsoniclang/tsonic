// The arrows of functions with parameters.
import type { Id } from "../../base/identity/id.js";
import type { Body, TemplateTypes } from "../../core/bodies/body.js";
import { type ClosureKey, InstanceKey } from "../../core/storage/key.js";
import { type borrow, is, type uint32 } from "../../platform/core.js";
import { rowAt, rowCount } from "../../platform/list.js";
import type { Program } from "../rows/program.js";

// Whether the arrow has the same types in every application: nothing in it names a parameter.
export function independent(program: Program, id: Id<ClosureKey>): boolean {
    const body: borrow<Body> = program.closure(id).code.body;
    const open: borrow<TemplateTypes | null> = body.rows.template;
    if (open === null) {
        return false;
    }
    for (let i: uint32 = 0; i < open.slots.count(); i += 1) {
        if (program.types.open(open.slots.at(i))) {
            return false;
        }
    }
    for (let i: uint32 = 0; i < open.expressions.count(); i += 1) {
        if (program.types.open(open.expressions.at(i))) {
            return false;
        }
    }
    for (let i: uint32 = 0; i < rowCount(open.calls); i += 1) {
        const call = rowAt(open.calls, i);
        if (call === null) {
            continue;
        }
        if (!is<InstanceKey>(call)) {
            return false;
        }
        const owner = call.owner;
        if (owner !== null && program.types.open(owner)) {
            return false;
        }
        for (let j: uint32 = 0; j < call.actuals.count; j += 1) {
            if (program.types.open(program.types.argument(call.actuals, j))) {
                return false;
            }
        }
    }
    return true;
}

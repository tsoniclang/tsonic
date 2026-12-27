import { fits } from "../../base/order/range.js";
import { Id } from "../../base/identity/id.js";
import { Circles } from "../../base/order/circles.js";
import { Graph } from "../../base/order/graph.js";
import { AggregateConstant, CallableConstant, type Constant, FilledConstant, StaticConstant } from "../../core/storage/constant.js";
import { InstanceKey } from "../../core/storage/key.js";
import type { CallSignature } from "../../core/storage/signature.js";
import { is, type mut, type uint32 } from "../../platform/core.js";
import { OpenNumber } from "../../types/builtins/open-numbers.js";
import type { TypeId } from "../../types/rows/type-rows.js";
import type { ProgramRows } from "../rows/program.js";

// Only value containment must be acyclic. A callable can invoke itself, and
// the type of an aggregate can refer to itself through an indirection.
function components(rows: ProgramRows, graph: mut<Graph>, from: uint32, value: AggregateConstant): boolean {
    if (!fits(value.components.first, value.components.count, rows.pool.count())) return false;
    for (let i: uint32 = 0; i < value.components.count; i += 1) {
        const to = rows.pool.at(value.components, i);
        if (to.position >= rows.constants.count()) return false;
        graph.connect(from, to.position);
    }
    return true;
}

function changes(rows: ProgramRows, graph: mut<Graph>, from: uint32, value: FilledConstant): boolean {
    if (!fits(value.changes.first, value.changes.count, rows.pool.count())) return false;
    let last: uint32 = 0;
    for (let i: uint32 = 0; i < value.changes.count; i += 1) {
        const id = rows.pool.at(value.changes, i);
        if (id.position >= rows.changes.count()) return false;
        const change = rows.changes.at(id);
        if (i !== 0 && change.position <= last) return false;
        last = change.position;
        if (change.value.position >= rows.constants.count()) return false;
        graph.connect(from, change.value.position);
    }
    return true;
}

export function validValueGraph(rows: ProgramRows): boolean {
    const n = rows.constants.count();
    let graph = new Graph(n);
    for (let i: uint32 = 0; i < n; i += 1) {
        const value = rows.constants.at(new Id<Constant>(i));
        if (is<StaticConstant>(value) || is<OpenNumber>(value)) return false;
        if (is<AggregateConstant>(value) && !components(rows, graph, i, value)) return false;
        if (is<FilledConstant>(value) && !changes(rows, graph, i, value)) return false;
        if (is<CallableConstant>(value)) {
            const target = value.target;
            if (is<Id<InstanceKey>>(target)) {
                if (target.position >= rows.instances.count()) return false;
            } else if (target.position >= rows.externals.count()) return false;
        }
    }
    const circles = new Circles(graph);
    for (let i: uint32 = 0; i < n; i += 1) if (circles.of(i) !== null) return false;
    return true;
}

// Input zero changes type from the interface to its implementing type.
// All modes, the other input types and the complete result contract agree.
export function matchesRequirement(rows: ProgramRows, seen: TypeId, concrete: TypeId,
    required: CallSignature, actual: CallSignature): boolean {
    if (!required.receiver || !actual.receiver || required.inputs.count === 0) return false;
    if (required.inputs.count !== actual.inputs.count || !required.result.same(actual.result)) return false;
    if (!fits(required.inputs.first, required.inputs.count, rows.pool.count())) return false;
    if (!fits(actual.inputs.first, actual.inputs.count, rows.pool.count())) return false;
    if (!required.content.same(actual.content) || !required.origins.same(actual.origins)) return false;
    for (let i: uint32 = 0; i < required.inputs.count; i += 1) {
        const a = rows.pool.at(required.inputs, i);
        const b = rows.pool.at(actual.inputs, i);
        if (a.position >= rows.inputs.count() || b.position >= rows.inputs.count()) return false;
        const need = rows.inputs.at(a);
        const got = rows.inputs.at(b);
        if (!need.content.same(got.content)) return false;
        if (i === 0) {
            if (!need.type.same(seen) || !got.type.same(concrete)) return false;
        } else if (!need.type.same(got.type)) return false;
    }
    return true;
}

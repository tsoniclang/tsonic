import { Id } from "../../base/identity/id.js";
import { Graph } from "../../base/order/graph.js";
import { IdList } from "../../base/identity/list.js";
import { type Uint32Vector, zeros } from "../../base/identity/uint32-vector.js";
import type { BodyRows } from "../../core/bodies/body.js";
import { functionInput, visitFills, type FillSink } from "../../core/bodies/fillers.js";
import { ClosureBuild } from "../../core/operations/build.js";
import type { OperationId, OperationRow } from "../../core/operations/operation.js";
import type { ModuleConstantKey } from "../../core/storage/key.js";
import type { Taken } from "../../core/storage/place.js";
import { CaptureSlot, InputSlot, type Slot, type SlotId } from "../../core/storage/slot.js";
import { is, move, type mut, type uint32 } from "../../platform/core.js";
import { appendRow, createList, rowCount, type List } from "../../platform/list.js";
import { namedFunction, type FunctionSource } from "../rows/function-source.js";
import type { ProgramRows } from "../rows/program.js";

class Writes implements FillSink {
    edges: Graph;
    aliases: Uint32Vector;

    constructor(count: uint32) {
        this.edges = new Graph(count);
        this.aliases = zeros(count);
    }

    fill(this: mut<Writes>, slot: SlotId, by: OperationId, alias: boolean): void {
        if (alias) {
            this.aliases.replace(slot.position, by.position + 1);
        } else {
            this.edges.connect(slot.position, by.position);
        }
    }
}

// Unlike a fixed argument, a transferred function may have several
// identities. The proof must account for all of them. A failing write
// retains its operation so the transfer can point back to that supplier.
export function functionSources(
    program: ProgramRows,
    rows: BodyRows,
    value: Taken,
    known: (slot: SlotId) => boolean,
): List<FunctionSource> | OperationId | null {
    let result = createList<FunctionSource>();
    if (!is<Id<Slot>>(value)) {
        const named = namedFunction(program, value);
        if (named === null) {
            return null;
        }
        appendRow<FunctionSource>(result, named);
        return move(result);
    }
    const count = rows.slots.count();
    let writes = new Writes(count);
    visitFills(rows, writes);
    let pending = new IdList<Slot>();
    let seen = zeros(count);
    pending.append(value);
    while (pending.count() !== 0) {
        const slot = pending.pop();
        const at = slot.position;
        if (seen.at(at) !== 0) {
            continue;
        }
        seen.replace(at, 1);
        if (known(slot)) {
            appendRow<FunctionSource>(result, slot);
            continue;
        }
        const alias = writes.aliases.at(at);
        if (alias !== 0) {
            return new Id<OperationRow>(alias - 1);
        }
        if (is<InputSlot | CaptureSlot>(rows.slots.at(slot).role)) {
            appendRow<FunctionSource>(result, slot);
        } else if (writes.edges.first(at) === 0) {
            return null;
        }
        for (let edge = writes.edges.first(at); edge !== 0; edge = writes.edges.next(edge)) {
            const id = new Id<OperationRow>(writes.edges.target(edge));
            const operation = rows.operations.at(id).operation;
            if (is<ClosureBuild>(operation)) {
                appendRow<FunctionSource>(result, id);
                continue;
            }
            const source = functionInput(rows, operation);
            if (source === null) {
                return id;
            }
            if (is<Id<Slot>>(source)) {
                pending.append(source);
                continue;
            }
            const key = is<Id<ModuleConstantKey>>(source) ? program.moduleConstants.at(source).value : source;
            const named = namedFunction(program, key);
            if (named === null) {
                return id;
            }
            appendRow<FunctionSource>(result, named);
        }
    }
    if (rowCount(result) === 0) {
        return null;
    }
    return move(result);
}

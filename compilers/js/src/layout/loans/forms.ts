import type { Body } from "@core/bodies/body";
import type { LoanFlow } from "@program/loans/flow";
import type { CallSignature } from "@core/storage/signature";
import type { Program } from "@program/rows/program";
import { Id } from "@base/identity/id";
import { type Uint32Vector, zeros } from "@base/identity/uint32-vector";
import { Borrow } from "@core/operations/transfer";
import { FieldStep } from "@core/storage/place";
import type { SlotId } from "@core/storage/slot";
import type { InstanceId, InstanceKey } from "@core/storage/key";
import type { Selection } from "@program/targets/selection/selection";
import { stepAt } from "../model/place.js";
import { temporary } from "./place.js";
import { type borrow, is, move, type uint32 } from "@platform/core";
import { replaceable } from "../model/shape.js";

// Public and indirect signatures retain their address convention.
export function takesPlace(program: Program, signature: CallSignature, position: uint32): boolean {
    const input = program.input(program.at(signature.inputs, position));
    return replaceable(program.types, input.type, input.content.local());
}

export function returnsPlace(program: Program, signature: CallSignature): boolean {
    return replaceable(program.types, signature.result, signature.content.local());
}

// Only a selected internal change parameter and its prepared reborrows
// can dispense with the key. All other address consumers seed the same
// selected graph, including callbacks, member slots and returned loans.
export class ObjectInputs {
    private readonly flow: borrow<LoanFlow, selected>;
    private readonly objects: Uint32Vector;

    constructor(program: Program, selected: Selection) {
        const flow: borrow<LoanFlow> = selected.loans;
        this.flow = flow;
        const count = flow.nodes.count();
        let objects = zeros(count);
        for (let i: uint32 = 0; i < selected.bodies.count; i += 1) {
            if (!selected.index.body(i)) {
                continue;
            }
            const code = selected.bodies.code(program, i);
            const body: borrow<Body> = code.body;
            if (i < selected.bodies.instances && !selected.index.entry(new Id<InstanceKey>(i))) {
                for (let j: uint32 = 0; j < body.inputs.count; j += 1) {
                    const slot = body.at(body.inputs, j);
                    const value = body.slot(slot);
                    if (value.content.mutable() && program.classLayout(value.type) !== null) {
                        objects.replace(flow.nodes.slot(i, slot), 1);
                    }
                }
            }
            for (let op = code.nextReached(0); op !== null; op = code.nextReached(op.position + 1)) {
                const row = body.row(op).operation;
                if (!is<Borrow>(row) || !row.access.mutable() || !temporary(body, row.result)) {
                    continue;
                }
                if (program.classLayout(body.slot(row.result).type) !== null) {
                    objects.replace(flow.nodes.slot(i, row.result), 1);
                }
            }
        }
        let addresses = zeros(count);
        for (let node: uint32 = 0; node < count; node += 1) {
            if (objects.at(node) === 0 || flow.replaced(node)) {
                addresses.replace(node, 1);
            }
        }
        // A field has its own base. An arm, a reborrow of the whole
        // target and an edge without an explicit path do not prove that.
        let stops = flow.crossings();
        for (let i: uint32 = 0; i < flow.edgeCount(); i += 1) {
            const path = flow.edge(i).place;
            if (path === null || path.steps === 0) {
                continue;
            }
            const rows: borrow<Body> = selected.bodies.code(program, path.body).body;
            const place = rows.place(path.place);
            for (let step = place.steps.count - path.steps; step < place.steps.count; step += 1) {
                if (is<FieldStep>(stepAt(rows, place, step))) {
                    stops.replace(i, 1);
                }
            }
        }
        flow.towardsOrigins(addresses, stops);
        for (let node: uint32 = 0; node < count; node += 1) {
            if (addresses.at(node) !== 0) {
                objects.replace(node, 0);
            }
        }
        this.objects = move(objects);
    }

    node(body: uint32, slot: SlotId): uint32 {
        return this.flow.nodes.slot(body, slot);
    }

    direct(body: uint32, slot: SlotId): boolean {
        return this.objects.at(this.node(body, slot)) !== 0;
    }

    at(program: Program, id: InstanceId, position: uint32): boolean {
        const body: borrow<Body> = program.instance(id).code.body;
        return this.direct(id.position, body.at(body.inputs, position));
    }
}

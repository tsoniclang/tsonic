import type { Id } from "@base/identity/id";
import { type Uint32Vector, zeros } from "@base/identity/uint32-vector";
import type { ClosureId, InstanceId } from "@core/storage/key";
import type { PlaceId } from "@core/storage/place";
import type { SlotId } from "@core/storage/slot";
import type { Field } from "@core/storage/layout";
import { appendRow, createList, type List, rowAt } from "@platform/list";
import type { Program } from "@program/rows/program";
import type { TypeId } from "@types/rows/type-rows";
import { move, type uint32 } from "@platform/core";
import type { BodyList } from "@program/rows/body-list";
import { LoanFlow } from "@program/loans/flow";
import { LoanEdges } from "./edges.js";
import { LoanForms } from "./forms.js";
import { PlaceLoans } from "./place.js";
import type { Shapes } from "../model/shape.js";

// The answers about loans for change. The numbers are those of the nodes of `LoanFlow`.
export class Loans {
    private readonly flow: LoanFlow;
    private readonly forms: LoanForms;
    private readonly edges: LoanEdges;
    private readonly boxes: Uint32Vector;
    // By body.
    private readonly names: List<PlaceLoans>;

    constructor(program: Program, shapes: Shapes, bodies: BodyList) {
        let names = createList<PlaceLoans>();
        for (let body: uint32 = 0; body < bodies.count; body += 1) {
            appendRow(names, new PlaceLoans(bodies.code(program, body)));
        }
        const flow = new LoanFlow(program, bodies);
        let edges = new LoanEdges(program, shapes, bodies, flow, names);
        const forms = new LoanForms(program, bodies, flow, edges);
        let boxes = zeros(flow.nodes.slots.count);
        for (let position: uint32 = 0; position < edges.slots.count(); position += 1) {
            const edge = flow.edge(edges.slots.at(position));
            if (forms.addressed.at(edge.to) !== 0) boxes.replace(edge.from, 1);
        }
        this.edges = move(edges);
        this.forms = move(forms);
        this.boxes = move(boxes);
        this.names = move(names);
        this.flow = move(flow);
    }

    // The place that the loan in the slot only names, or null.
    named(body: uint32, slot: SlotId): PlaceId | null { return rowAt(this.names, body).at(slot); }

    slot(body: uint32, slot: SlotId): uint32 { return this.flow.nodes.slots.at(body, slot); }

    result(program: Program, bodies: BodyList, body: uint32): uint32 { return this.flow.nodes.slots.result(program, bodies, body); }

    field(field: Id<Field>): uint32 { return this.flow.nodes.field(field); }

    // The inputs of a function, of a function type and of a function in an interface. What code outside the program defines is one node.
    input(program: Program, bodies: BodyList, id: InstanceId, position: uint32): uint32 {
        return this.flow.nodes.slots.listed(program, bodies, bodies.instance(id), false, position);
    }
    capture(program: Program, bodies: BodyList, id: ClosureId, position: uint32): uint32 {
        return this.flow.nodes.slots.listed(program, bodies, bodies.closure(id), true, position);
    }
    functionInput(type: TypeId, position: uint32): uint32 { return this.flow.nodes.functionInput(type, position); }
    functionResult(program: Program, type: TypeId): uint32 { return this.flow.nodes.functionResult(program, type); }
    outside(): uint32 { return this.flow.nodes.outside; }

    // The result follows the inputs. With no delivery the member belongs to outside code.
    member(type: TypeId, member: uint32, position: uint32): uint32 { return this.flow.nodes.member(type, member, position); }

    // The loan inside a value of an interface. Null if no class is seen through it.
    view(type: TypeId): uint32 | null { return this.flow.nodes.view(type); }

    // Whether the loan is a base and a key. Otherwise it is the object itself.
    addressed(node: uint32): boolean { return this.forms.addressed.at(node) !== 0; }

    // The key if it is always the same, and null if it is passed with the base.
    key(node: uint32): string | null { return this.edges.keys.name(this.forms.keys.at(node)); }

    // Whether a closure replaces the whole referent of the loan in this capture, so that it assigns the place itself.
    replaced(node: uint32): boolean { return this.forms.assigned.at(node) !== 0; }

    // Whether an array with one element holds the slot.
    boxed(body: uint32, slot: SlotId): boolean { return this.boxes.at(this.slot(body, slot)) !== 0; }
}

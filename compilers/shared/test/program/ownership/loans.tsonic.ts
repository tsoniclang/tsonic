import { Id } from "../../../src/base/identity/id.js";
import { Uint32Vector, zeros } from "../../../src/base/identity/uint32-vector.js";
import type { Body } from "../../../src/core/bodies/body.js";
import { Call } from "../../../src/core/operations/call.js";
import { InterfaceBuild, Join } from "../../../src/core/operations/build.js";
import type { ClassLayout, Field } from "../../../src/core/storage/layout.js";
import type { InstanceKey } from "../../../src/core/storage/key.js";
import type { OperationRow } from "../../../src/core/operations/operation.js";
import type { Slot } from "../../../src/core/storage/slot.js";
import { Borrow, Copy, Write } from "../../../src/core/operations/transfer.js";
import { type borrow, is, move, type uint32 } from "../../../src/platform/core.js";
import type { Entry } from "../../../src/program/rows/boundary.js";
import { BodyList } from "../../../src/program/rows/body-list.js";
import { LoanFlow } from "../../../src/program/loans/flow.js";
import { LoanSources } from "../../../src/program/loans/sources.js";
import { LentPlace, SameLoan } from "../../../src/program/loans/table.js";
import { Outline } from "../../../src/program/rows/outline.js";
import type { Program } from "../../../src/program/rows/program.js";
import { TypeContents } from "../../../src/program/types/type-contents.js";
import { textOfInstance, textOfType } from "../../../src/program/types/type-text.js";
import { kindCallable } from "../../../src/types/domains/domains.js";
import type { TypeRow } from "../../../src/types/rows/type-rows.js";

export function bodyCount(program: Program): uint32 {
    return new BodyList(program).count;
}
export function entryCount(program: Program): uint32 {
    return program.rows.entries.count();
}
export function entryName(program: Program, position: uint32): string {
    return program.rows.entries.at(new Id<Entry>(position)).name;
}
// Null for an arrow.
export function bodyText(program: Program, body: uint32): string | null {
    return body < program.rows.instances.count() ? textOfInstance(program, new Id<InstanceKey>(body)) : null;
}
export function slotCount(program: Program, body: uint32): uint32 {
    return new BodyList(program).code(program, body).body.rows.slots.count();
}
export function slotText(program: Program, body: uint32, slot: uint32): string | null {
    const code: borrow<Body> = new BodyList(program).code(program, body).body;
    const name = code.rows.slots.at(new Id<Slot>(slot)).name;
    return name === null ? null : name.text;
}

export function loanFlow(program: Program): LoanFlow {
    return new LoanFlow(program, new BodyList(program));
}
export function slotNode(flow: LoanFlow, body: uint32, slot: uint32): uint32 {
    return flow.nodes.slot(body, new Id<Slot>(slot));
}
export function resultNode(program: Program, flow: LoanFlow, body: uint32): uint32 {
    return flow.nodes.slots.result(program, new BodyList(program), body);
}
export function outsideNode(flow: LoanFlow): uint32 {
    return flow.nodes.outside;
}
export function nodeCount(flow: LoanFlow): uint32 {
    return flow.nodes.count();
}
// The arrows of `ast` parameters that the program still has.
export function quotationCount(program: Program): uint32 {
    return program.types.quoted.rows.count();
}
export function typeCount(program: Program): uint32 {
    return program.types.count();
}
// Null for a type that no value of a closed program has.
export function typeText(program: Program, type: uint32): string | null {
    const id = new Id<TypeRow>(type);
    return program.types.open(id) || program.types.at(id).patterned ? null : textOfType(program, id);
}
// Null for what is no function type.
export function parameterCount(program: Program, type: uint32): uint32 | null {
    const id = new Id<TypeRow>(type);
    return program.types.kind(id).same(kindCallable) ? program.types.parameterCount(id) : null;
}
// The result comes after the inputs.
export function functionNode(flow: LoanFlow, type: uint32, position: uint32): uint32 {
    return flow.nodes.functionInput(new Id<TypeRow>(type), position);
}
export function viewNode(flow: LoanFlow, type: uint32): uint32 | null {
    return flow.nodes.view(new Id<TypeRow>(type));
}
export function releasedNode(flow: LoanFlow, type: uint32): uint32 | null {
    return flow.nodes.released(new Id<TypeRow>(type));
}

export function requiresFinish(program: Program, position: uint32): boolean {
    return program.rows.classes.at(new Id<ClassLayout>(position)).requiresFinish;
}
export function classCount(program: Program): uint32 {
    return program.rows.classes.count();
}
export function className(program: Program, position: uint32): string {
    return program.rows.classes.at(new Id<ClassLayout>(position)).name;
}
export function fieldCount(program: Program, position: uint32): uint32 {
    return program.rows.classes.at(new Id<ClassLayout>(position)).fields.count;
}
export function fieldName(program: Program, position: uint32, field: uint32): string {
    return program.rows.fields.at(
        program.rows.pool.at<Field>(program.rows.classes.at(new Id<ClassLayout>(position)).fields, field),
    ).name;
}
export function fieldNode(program: Program, flow: LoanFlow, position: uint32, field: uint32): uint32 {
    return flow.nodes.field(
        program.rows.pool.at<Field>(program.rows.classes.at(new Id<ClassLayout>(position)).fields, field),
    );
}

export function replaced(flow: LoanFlow, node: uint32): boolean {
    return flow.replaced(node);
}
export function changed(flow: LoanFlow, node: uint32): boolean {
    return flow.changed(node);
}
export function owned(flow: LoanFlow, node: uint32): boolean {
    return flow.owned(node);
}

// The edges that go to a node.
export function edgesTo(flow: LoanFlow, node: uint32): Uint32Vector {
    let found = new Uint32Vector(0xffff_ffff);
    for (let edge = flow.firstTo(node); edge !== 0; edge = flow.nextTo(edge)) {
        found.append(edge - 1);
    }
    return move(found);
}
export function lentSteps(flow: LoanFlow, node: uint32): Uint32Vector {
    let found = new Uint32Vector(0xffff_ffff);
    for (let edge = flow.firstFrom(node); edge !== 0; edge = flow.nextFrom(edge)) {
        const relation = flow.edge(edge - 1).relation;
        if (is<LentPlace>(relation)) {
            found.append(relation.steps);
        }
    }
    return move(found);
}

export function beginning(flow: LoanFlow, edge: uint32): uint32 {
    return flow.edge(edge).from;
}
// `lends` for an edge with a place, else `same`, `part`, or `crossing part`.
export function kindOf(flow: LoanFlow, edge: uint32): string {
    const row = flow.edge(edge);
    const relation = row.relation;
    if (is<LentPlace>(relation)) {
        return "lends";
    }
    return is<SameLoan>(relation) ? "same" : row.crosses() ? "crossing part" : "part";
}

// Whether something that comes from the node, in the same object, is compared.
export function comparedLater(flow: LoanFlow, node: uint32): boolean {
    const marks = reached(flow, node, false, false);
    for (let other: uint32 = 0; other < marks.count(); other += 1) {
        if (marks.at(other) !== 0 && flow.compared(other)) {
            return true;
        }
    }
    return false;
}

export function changedLater(flow: LoanFlow, node: uint32): boolean {
    const marks = reached(flow, node, false, false);
    for (let other: uint32 = 0; other < marks.count(); other += 1) {
        if (marks.at(other) !== 0 && flow.changed(other)) {
            return true;
        }
    }
    return false;
}

// What one loan comes from, or what comes from it. `crossing` follows also the edges into another object.
export function reached(flow: LoanFlow, node: uint32, origins: boolean, crossing: boolean): Uint32Vector {
    let marks = zeros(flow.nodes.count());
    marks.replace(node, 1);
    const stops = crossing ? zeros(flow.edgeCount()) : flow.crossings();
    if (origins) {
        flow.towardsOrigins(marks, stops);
    } else {
        let uses = new Uint32Vector(flow.nodes.count());
        uses.append(node);
        for (let position: uint32 = 0; position < uses.count(); position += 1) {
            for (let edge = flow.firstFrom(uses.at(position)); edge !== 0; edge = flow.nextFrom(edge)) {
                if (stops.at(edge - 1) !== 0) {
                    continue;
                }
                const target = flow.edge(edge - 1).to;
                if (marks.at(target) !== 0) {
                    continue;
                }
                marks.replace(target, 1);
                uses.append(target);
            }
        }
    }
    return move(marks);
}
export function marked(marks: Uint32Vector, node: uint32): boolean {
    return marks.at(node) !== 0;
}

// The edges point to nodes and to steps that exist, and every reached borrow has its edge.
export function sound(program: Program, flow: LoanFlow): boolean {
    const bodies = new BodyList(program);
    for (let position: uint32 = 0; position < flow.edgeCount(); position += 1) {
        const edge = flow.edge(position);
        const place = edge.relation;
        if (edge.from >= flow.nodes.count() || edge.to >= flow.nodes.count()) {
            return false;
        }
        if (!is<LentPlace>(place)) {
            continue;
        }
        const code: borrow<Body> = bodies.code(program, place.body).body;
        if (place.steps > code.rows.places.at(place.place).steps.count) {
            return false;
        }
    }
    for (let body: uint32 = 0; body < bodies.count; body += 1) {
        const code = bodies.code(program, body);
        for (let id = code.nextReached(0); id !== null; id = code.nextReached(id.position + 1)) {
            const operation = code.body.row(id).operation;
            if (is<Borrow>(operation) && !lends(flow, body, operation)) {
                return false;
            }
            if (is<InterfaceBuild>(operation) && !shows(flow, code.body, body, operation)) {
                return false;
            }
        }
    }
    return true;
}

// Whether the flow has the edge of this borrow, with its body, its place and its result.
function lends(flow: LoanFlow, body: uint32, borrowed: Borrow): boolean {
    const result = flow.nodes.slot(body, borrowed.result);
    for (let position: uint32 = 0; position < flow.edgeCount(); position += 1) {
        const edge = flow.edge(position);
        const place = edge.relation;
        if (is<LentPlace>(place) && edge.to === result && place.body === body && place.place.same(borrowed.place)) {
            return true;
        }
    }
    return false;
}

// Whether the value lends its object, and an edge says so, or has it itself, and the mark says so.
function shows(flow: LoanFlow, code: Body, body: uint32, build: InterfaceBuild): boolean {
    const view = flow.nodes.view(code.rows.slots.at(build.result).type);
    if (view === null) {
        return false;
    }
    const value = build.value;
    if (code.rows.slots.at(value).content.owned()) {
        return flow.owned(view);
    }
    const result = flow.nodes.slot(body, build.result);
    return connected(flow, flow.nodes.slot(body, value), result) && connected(flow, result, view);
}

function connected(flow: LoanFlow, from: uint32, to: uint32): boolean {
    for (let edge = flow.firstTo(to); edge !== 0; edge = flow.nextTo(edge)) {
        const row = flow.edge(edge - 1);
        if (row.from === from && is<SameLoan>(row.relation)) {
            return true;
        }
    }
    return false;
}

export function loanSources(program: Program, body: uint32): LoanSources {
    return new LoanSources(program, new TypeContents(program), new BodyList(program).code(program, body));
}
export function refers(sources: LoanSources, slot: uint32, other: uint32): boolean {
    const found = sources.of(new Id<Slot>(slot));
    for (let position: uint32 = 0; position < found.count(); position += 1) {
        if (found.at(position).position === other) {
            return true;
        }
    }
    return false;
}
export function lastUses(program: Program, sources: LoanSources, body: uint32): Uint32Vector {
    const code = new BodyList(program).code(program, body);
    const outline = new Outline(code.body);
    return sources.lastUses(code, outline);
}
export function lastOperations(program: Program, sources: LoanSources, body: uint32): Uint32Vector {
    const code = new BodyList(program).code(program, body);
    const outline = new Outline(code.body);
    return sources.lastOperations(code, outline);
}

// Count the distinct reads before the final consumer. A copy can still
// supply a later store, concatenation or call through an intermediate.
export function copiesBeforeLast(program: Program, sources: LoanSources, body: uint32, slot: uint32): uint32 {
    const code = new BodyList(program).code(program, body);
    const last = lastOperations(program, sources, body).at(slot);
    let copies: uint32 = 0;
    for (let i: uint32 = 0; i + 1 < last; i += 1) {
        const op = code.body.row(new Id<OperationRow>(i)).operation;
        if (is<Copy>(op)) {
            const root = code.body.place(op.place).root;
            if (is<Id<Slot>>(root) && root.position === slot) {
                copies += 1;
            }
        }
    }
    return copies;
}

export function lastConsumer(program: Program, sources: LoanSources, body: uint32, slot: uint32): string {
    const code = new BodyList(program).code(program, body);
    const last = lastOperations(program, sources, body).at(slot);
    if (last === 0) {
        return "none";
    }
    const op = code.body.row(new Id<OperationRow>(last - 1)).operation;
    if (is<Write>(op)) {
        return "store";
    }
    if (is<Join>(op)) {
        return "join";
    }
    return is<Call>(op) ? "call" : "other";
}
export function size(rows: Uint32Vector): uint32 {
    return rows.count();
}
export function value(rows: Uint32Vector, position: uint32): uint32 {
    return rows.at(position);
}

// The size of the block of the scope of a slot.
export function blockSize(program: Program, body: uint32, slot: uint32): uint32 {
    const code: borrow<Body> = new BodyList(program).code(program, body).body;
    const outline = new Outline(code);
    return outline.size(outline.scope(code.rows.slots.at(new Id<Slot>(slot)).scope));
}

export function onlyAlias(program: Program): string | null {
    return program.aliases() === 1 ? program.alias(0).name : null;
}

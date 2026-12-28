import { Graph } from "../../base/order/graph.js";
import { Id } from "../../base/identity/id.js";
import { type Uint32Vector, zeros } from "../../base/identity/uint32-vector.js";
import type { Body } from "../../core/bodies/body.js";
import { ClosureBuild } from "../../core/operations/build.js";
import { BuiltInTarget, Call, SlotTarget, ValueTarget } from "../../core/operations/call.js";
import { AggregateConstant, CallableConstant, type Constant, FilledConstant } from "../../core/storage/constant.js";
import { Background, Advance, Await, Produce, Yield } from "../../core/operations/control.js";
import { type DeliveryKey, type ExternalId, ExternalKey, InstanceKey } from "../../core/storage/key.js";
import { type ClassLayout, type Cleanup, type InterfaceLayout, partType, type Requirement } from "../../core/storage/layout.js";
import type { Operation } from "../../core/operations/operation.js";
import type { Taken } from "../../core/storage/place.js";
import { wholeSlot } from "../../core/bodies/fillers.js";
import { Value } from "../../core/bodies/ways.js";
import { type Action, Lose, RunEnd, type Work } from "../../core/bodies/release.js";
import { endType } from "../../core/bodies/uses.js";
import type { Slot } from "../../core/storage/slot.js";
import type { Verified } from "../../core/bodies/verified.js";
import { type borrow, type ImplicitlyCopyable, is, move, type mut, type owned, type uint32 } from "../../platform/core.js";
import { kindAsyncSequence, kindCallable, kindTask, produces } from "../../types/domains/domains.js";
import type { TypeId, TypeRow } from "../../types/rows/type-rows.js";
import { nativeWalks } from "./control/frames.js";
import type { Selection } from "./selection/selection.js";
import type { DemandIndex } from "../rows/demand.js";
import { BodyList } from "../rows/body-list.js";
import { Operands } from "../rows/operands.js";
import { Outside } from "../types/outside.js";
import type { Program } from "../rows/program.js";
import { releasedElement, TypeContents } from "../types/type-contents.js";

// The numbers of the nodes: first the bodies, then for each type its release and the call of a function value, then the
// constants, the external functions and the requirements of the interfaces.
export class Nodes implements ImplicitlyCopyable {
    private readonly bodies: uint32;
    private readonly types: uint32;
    private readonly constants: uint32;
    private readonly externals: uint32;
    private readonly perType: uint32;
    readonly native: uint32;
    readonly count: uint32;

    constructor(program: Program, bodies: BodyList) {
        const types = program.types.count();
        this.bodies = bodies.count;
        this.perType = types;
        this.types = bodies.count + types * 2;
        this.constants = this.types + program.values();
        this.externals = this.constants + program.externals();
        this.native = this.externals + program.rows.requirements.count();
        this.count = this.native + 1;
    }

    release(type: TypeId): uint32 { return this.bodies + type.position; }
    value(type: TypeId): uint32 { return this.bodies + this.perType + type.position; }
    constant(id: Id<Constant>): uint32 { return this.types + id.position; }
    external(id: ExternalId): uint32 { return this.constants + id.position; }
    requirement(id: Id<Requirement>): uint32 { return this.externals + id.position; }
}

// One for each body and for the release of each type that reaches something.
export class Reached {
    private readonly marks: Uint32Vector;
    private readonly nodes: Nodes;

    constructor(marks: owned<Uint32Vector>, nodes: Nodes) {
        this.marks = move(marks);
        this.nodes = nodes;
    }

    // Whether the body can come there, by the number of `BodyList`.
    body(number: uint32): boolean { return this.marks.at(number) !== 0; }
    // Whether the release of a value of the type can.
    release(type: TypeId): boolean { return this.marks.at(this.nodes.release(type)) !== 0; }
    // Whether one of the functions can that a value of this function type can be.
    value(type: TypeId): boolean { return this.marks.at(this.nodes.value(type)) !== 0; }
    // The same for the functions that fulfil this requirement of an interface.
    requirement(id: Id<Requirement>): boolean { return this.marks.at(this.nodes.requirement(id)) !== 0; }
}

// A grant describes the complete holder, never a field or other value of its type.
function nativeEnd(code: Verified, work: Work, walks: Uint32Vector): boolean {
    if (is<RunEnd>(work)) {
        const slot = wholeSlot(code.body, code.release(work.step).place);
        return slot !== null && walks.at(slot.position) !== 0;
    }
    return is<Lose>(work) && is<Value>(work.result) && walks.at(work.result.slot.position) !== 0;
}

// Who calls and releases what in the whole program. An edge goes from what is used to who uses it.
export class Callers {
    private readonly nodes: Nodes;
    private graph: Graph;
    // One where code runs that nobody knows. It counts as code that reaches everything.
    private unknown: Uint32Vector;
    // One for a body that is a task, and for one that gets a task from a library.
    private starts: Uint32Vector;

    constructor(program: Program, scope: BodyList | Selection) {
        const nodes = new Nodes(program, is<BodyList>(scope) ? scope : scope.bodies);
        this.nodes = nodes;
        this.graph = new Graph(nodes.count);
        this.unknown = zeros(nodes.count);
        this.starts = zeros(nodes.count);
        if (is<BodyList>(scope)) {
            const parts = new TypeContents(program);
            this.unknowns(program, new Outside(program, scope, parts, null));
            this.build(program, scope, parts, null);
        } else {
            this.unknowns(program, scope.outside);
            this.build(program, scope.bodies, scope.contents, scope.index);
        }
    }

    private build(this: mut<Callers>, program: Program, bodies: BodyList, parts: TypeContents, selected: DemandIndex | null): void {
        const contents = new CallContents(program, parts);
        this.releases(program, bodies, selected);
        this.constants(program, selected);
        this.values(program, selected);
        this.externals(program, contents, selected);
        let operands = new Operands();
        for (let body: uint32 = 0; body < bodies.count; body += 1) {
            if (selected !== null && !selected.body(body)) continue;
            const code = bodies.code(program, body);
            const rows: borrow<Body> = code.body;
            let walks: Uint32Vector | null = null;
            for (let id = code.nextReached(0); id !== null; id = code.nextReached(id.position + 1)) {
                const operation = rows.row(id).operation;
                if (is<Advance>(operation) && is<Produce>(operation.item)) {
                    if (walks === null) walks = nativeWalks(program, bodies, body);
                    if (!operation.item.waits && walks.at(operation.source.position) !== 0) this.graph.connect(this.nodes.native, body);
                    else this.unknown.replace(body, 1);
                } else this.operation(program, rows, body, operation);
                if (is<ClosureBuild>(operation)) this.arrow(rows, bodies, operation);
                this.read(program, operands, rows, body, operation);
            }
            this.released(program, bodies, code, body, walks);
        }
    }

    // Who can start a task.
    startsTask(): Reached { return this.reached(this.starts, this.unknown); }

    // Who reads one of the constants or calls one of the external functions. Each list has one for a row that counts.
    uses(constants: Uint32Vector, externals: Uint32Vector): Reached {
        let begins = zeros(this.graph.count());
        for (let row: uint32 = 0; row < constants.count(); row += 1) if (constants.at(row) !== 0) begins.replace(this.nodes.constant(new Id<Constant>(row)), 1);
        for (let row: uint32 = 0; row < externals.count(); row += 1) if (externals.at(row) !== 0) begins.replace(this.nodes.external(new Id<ExternalKey>(row)), 1);
        for (let i: uint32 = 0; i < begins.count(); i += 1) {
            if (begins.at(i) === 0) continue;
            // Native code can use native objects without calling a program body.
            begins.replace(this.nodes.native, 1);
            return this.reached(begins, this.unknown);
        }
        return new Reached(move(begins), this.nodes);
    }

    private reached(begins: Uint32Vector, unknown: Uint32Vector): Reached {
        let marks = zeros(this.graph.count());
        for (let node: uint32 = 0; node < marks.count(); node += 1) if (begins.at(node) !== 0 || unknown.at(node) !== 0) marks.replace(node, 1);
        this.graph.spread(marks);
        return new Reached(move(marks), this.nodes);
    }

    private releases(this: mut<Callers>, program: Program, bodies: BodyList, selected: DemandIndex | null): void {
        for (let position: uint32 = 0; position < program.types.count(); position += 1) {
            const type = new Id<TypeRow>(position);
            if (selected !== null && !selected.release(type)) continue;
            const kind = program.types.kind(type);
            if (produces(kind)) this.unknown.replace(this.nodes.release(type), 1);
        }
        for (let position: uint32 = 0; position < program.rows.classes.count(); position += 1) {
            const layout = program.rows.classes.at(new Id<ClassLayout>(position));
            if (selected !== null && !selected.release(layout.type)) continue;
            if (layout.form.category === null) continue;
            const release = this.nodes.release(layout.type);
            if (layout.form.external === null) this.unknown.replace(release, 1);
            else this.graph.connect(this.nodes.native, release);
        }
        for (let position: uint32 = 0; position < program.rows.cleanups.count(); position += 1) {
            const cleanup = program.rows.cleanups.at(new Id<Cleanup>(position));
            if (selected !== null && !selected.release(cleanup.type)) continue;
            const to = this.nodes.release(cleanup.type);
            if (cleanup.hook !== null) this.graph.connect(bodies.instance(cleanup.hook), to);
            for (let part: uint32 = 0; part < cleanup.parts.count; part += 1) {
                this.graph.connect(this.nodes.release(partType(program.part(program.at(cleanup.parts, part)))), to);
            }
        }
    }

    private constants(this: mut<Callers>, program: Program, selected: DemandIndex | null): void {
        for (let position: uint32 = 0; position < program.values(); position += 1) {
            const id = new Id<Constant>(position);
            if (selected !== null && !selected.constant(id)) continue;
            const row = program.value(id);
            const to = this.nodes.constant(id);
            if (is<AggregateConstant>(row)) {
                for (let part: uint32 = 0; part < row.components.count; part += 1) {
                    this.graph.connect(this.nodes.constant(program.at(row.components, part)), to);
                }
            } else if (is<FilledConstant>(row)) {
                for (let part: uint32 = 0; part < row.changes.count; part += 1) {
                    this.graph.connect(this.nodes.constant(program.component(program.at(row.changes, part)).value), to);
                }
            } else if (is<CallableConstant>(row)) {
                const target = row.target;
                this.graph.connect(is<Id<InstanceKey>>(target) ? target.position : this.nodes.external(target), this.nodes.value(row.type));
            }
        }
    }

    // What a call can come to that finds its function in a value.
    private values(this: mut<Callers>, program: Program, selected: DemandIndex | null): void {
        for (let position: uint32 = 0; position < program.deliveries(); position += 1) {
            const id = new Id<DeliveryKey>(position);
            if (selected !== null && !selected.delivery(id)) continue;
            const delivery = program.delivery(id);
            this.graph.connect(this.nodes.release(delivery.concrete), this.nodes.release(delivery.seen));
            for (let slot: uint32 = 0; slot < delivery.functions.count; slot += 1) {
                this.graph.connect(program.at(delivery.functions, slot).position, this.nodes.requirement(program.requirementAt(delivery.seen, slot)));
            }
        }
    }

    // A value that comes from outside can be any function.
    private unknowns(this: mut<Callers>, program: Program, outside: Outside): void {
        for (let position: uint32 = 0; position < program.types.count(); position += 1) {
            const type = new Id<TypeRow>(position);
            if (outside.retained(type)) {
                this.graph.connect(this.nodes.release(type), this.nodes.native);
                if (program.types.kind(type).same(kindCallable)) this.graph.connect(this.nodes.value(type), this.nodes.native);
            }
            if (!outside.gives(type) || !program.types.kind(type).same(kindCallable)) continue;
            this.unknown.replace(this.nodes.value(type), 1);
            this.unknown.replace(this.nodes.release(type), 1);
        }
        for (let position: uint32 = 0; position < program.rows.interfaces.count(); position += 1) {
            const layout = program.rows.interfaces.at(new Id<InterfaceLayout>(position));
            const received = outside.gives(layout.type);
            const kept = outside.retained(layout.type);
            if (!received && !kept) continue;
            if (received) this.unknown.replace(this.nodes.release(layout.type), 1);
            for (let slot: uint32 = 0; slot < layout.requirements.count; slot += 1) {
                const node = this.nodes.requirement(program.at(layout.requirements, slot));
                if (received) this.unknown.replace(node, 1);
                if (kept) this.graph.connect(node, this.nodes.native);
            }
        }
    }

    private arrow(this: mut<Callers>, rows: Body, bodies: BodyList, arrow: ClosureBuild): void {
        const type = rows.slot(arrow.result).type;
        this.graph.connect(bodies.closure(arrow.body), this.nodes.value(type));
        for (let position: uint32 = 0; position < arrow.captures.count; position += 1) {
            const value = rows.capture(rows.at(arrow.captures, position)).value;
            if (rows.slot(value).content.owned()) {
                this.graph.connect(this.nodes.release(rows.slot(value).type), this.nodes.release(type));
            }
        }
    }

    private read(this: mut<Callers>, program: Program, operands: mut<Operands>, rows: Body, body: uint32, operation: Operation): void {
        operands.read(rows, operation);
        for (let position: uint32 = 0; position < operands.values.count(); position += 1) {
            this.graph.connect(this.nodes.constant(operands.values.at(position)), body);
        }
        for (let position: uint32 = 0; position < operands.globals.count(); position += 1) {
            const global = program.constant(operands.globals.at(position));
            this.graph.connect(this.nodes.constant(global.value), body);
        }
    }

    private released(this: mut<Callers>, program: Program, bodies: BodyList, code: Verified, body: uint32, walks: Uint32Vector | null): void {
        for (let i: uint32 = 0; i < code.actionCount(); i += 1) {
            const work = code.action(new Id<Action>(i)).work;
            if (is<RunEnd>(work) && code.release(work.step).plain) continue;
            const type = endType(code.body, code.facts, work);
            if (type === null) continue;
            if (walks !== null && nativeEnd(code, work, walks)) this.graph.connect(this.nodes.native, body);
            else this.graph.connect(this.nodes.release(type), body);
        }
        const form = bodies.form(program, body);
        if (!form.waits) return;
        this.starts.replace(body, 1);
        // A result that nobody received.
        const result = code.body.result;
        if (result !== null && result.content.owned()) this.graph.connect(this.nodes.release(result.type), body);
    }

    private operation(this: mut<Callers>, program: Program, rows: Body, body: uint32, operation: Operation): void {
        if (is<Call>(operation)) this.call(program, rows, body, operation);
        else if (is<Background>(operation)) this.starts.replace(body, 1);
        else if (is<Await>(operation)) this.unknown.replace(body, 1);
        else if (is<Yield>(operation)) {
            // An item that nobody took.
            const value = operation.value;
            if (is<Id<Slot>>(value) && rows.slot(value).content.owned()) this.graph.connect(this.nodes.release(rows.slot(value).type), body);
        }
    }

    private call(this: mut<Callers>, program: Program, rows: Body, body: uint32, call: Call): void {
        const target = call.target;
        if (is<Id<InstanceKey>>(target)) this.graph.connect(target.position, body);
        else if (is<Id<ExternalKey>>(target)) this.graph.connect(this.nodes.external(target), body);
        else if (is<ValueTarget>(target)) this.value(valueType(program, rows, target.callee), body);
        else if (is<SlotTarget>(target)) {
            const type = valueType(program, rows, rows.taken(rows.at(call.inputs, 0)));
            if (type !== null) this.graph.connect(this.nodes.requirement(program.requirementAt(type, target.position)), body);
        }
        else if (is<BuiltInTarget>(target)) {
            const element = releasedElement(program.types, call);
            if (element !== null) this.graph.connect(this.nodes.release(element), body);
            if (target.operation.effect.calls) {
                const last = rows.taken(rows.at(call.inputs, call.inputs.count - 1));
                this.value(valueType(program, rows, last), body);
            }
        }
    }

    // A call of a function value.
    private value(this: mut<Callers>, type: TypeId | null, body: uint32): void {
        if (type !== null) this.graph.connect(this.nodes.value(type), body);
    }

    // A library can call the functions that it gets, and release what it is given.
    private externals(this: mut<Callers>, program: Program, contents: CallContents, selected: DemandIndex | null): void {
        for (let row: uint32 = 0; row < program.externals(); row += 1) {
            const id = new Id<ExternalKey>(row);
            if (selected !== null && !selected.external(id)) continue;
            const node = this.nodes.external(id);
            const signature = program.external(id).signature;
            if (contents.starts(signature.result)) this.starts.replace(node, 1);
            for (let position: uint32 = 0; position < signature.inputs.count; position += 1) {
                const input = program.input(program.at(signature.inputs, position));
                if (contents.calls(input.type)) this.unknown.replace(node, 1);
                if (input.content.owned()) this.graph.connect(this.nodes.release(input.type), node);
            }
        }
    }
}

// Null for a constant that is no function.
function valueType(program: Program, rows: Body, value: Taken): TypeId | null {
    if (is<Id<Slot>>(value)) return rows.slot(value).type;
    const constant = program.value(value);
    return is<CallableConstant>(constant) ? constant.type : null;
}

// What a value of a type brings with it.
class CallContents {
    private readonly contents: borrow<TypeContents, contents>;
    private tasks: Uint32Vector;

    constructor(program: Program, contents: TypeContents) {
        this.tasks = zeros(program.types.count());
        for (let position: uint32 = 0; position < program.types.count(); position += 1) {
            const kind = program.types.kind(new Id<TypeRow>(position));
            if (kind.same(kindTask) || kind.same(kindAsyncSequence)) this.tasks.replace(position, 1);
        }
        contents.named().spread(this.tasks);
        this.contents = contents;
    }

    calls(type: TypeId): boolean { return this.contents.functions(type) || this.contents.interfaces(type); }
    starts(type: TypeId): boolean { return this.tasks.at(type.position) !== 0; }
}

export function startsTask(program: Program, selection: Selection): Reached {
    const callers = new Callers(program, selection);
    return callers.startsTask();
}

export function uses(program: Program, selection: Selection, constants: Uint32Vector, externals: Uint32Vector): Reached {
    let values = zeros(constants.count());
    let providers = zeros(externals.count());
    for (let i: uint32 = 0; i < values.count(); i += 1) {
        if (selection.index.constant(new Id<Constant>(i))) values.replace(i, constants.at(i));
    }
    for (let i: uint32 = 0; i < providers.count(); i += 1) {
        if (selection.index.external(new Id<ExternalKey>(i))) providers.replace(i, externals.at(i));
    }
    const callers = new Callers(program, selection);
    return callers.uses(values, providers);
}

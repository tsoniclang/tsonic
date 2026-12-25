import { Graph } from "../../base/order/graph.js";
import { Id } from "../../base/identity/id.js";
import { type Uint32Vector, zeros } from "../../base/identity/uint32-vector.js";
import type { BodyRows } from "../../core/bodies/body.js";
import { ClosureBuild } from "../../core/operations/build.js";
import { BuiltInTarget, Call, elementUse, SlotTarget, ValueTarget } from "../../core/operations/call.js";
import { AggregateConstant, CallableConstant, type Constant, FilledConstant } from "../../core/storage/constant.js";
import { Advance, Await, Yield } from "../../core/operations/control.js";
import { type DeliveryKey, type ExternalId, ExternalKey, InstanceKey } from "../../core/storage/key.js";
import { type ClassLayout, type Cleanup, type InterfaceLayout, partType, type Requirement } from "../../core/storage/layout.js";
import type { Operation, OperationRow } from "../../core/operations/operation.js";
import type { Taken } from "../../core/storage/place.js";
import { Release, type ReleaseStep } from "../../core/bodies/release.js";
import type { Slot } from "../../core/storage/slot.js";
import type { Verified } from "../../core/bodies/verified.js";
import { appendRow, createList } from "../../platform/list.js";
import { type borrow, Error, type ImplicitlyCopyable, is, move, type mut, type owned, type uint32 } from "../../platform/core.js";
import { kindAsyncSequence, kindCallable, kindTask, produces } from "../../types/domains/domains.js";
import type { TypeId, TypeRow } from "../../types/rows/type-rows.js";
import type { BodyList } from "../rows/body-list.js";
import type { Entry } from "../rows/boundary.js";
import { Operands } from "../rows/operands.js";
import { Reach } from "./reach.js";
import { Outside } from "./outside.js";
import type { Program } from "../rows/program.js";
import { TypeContents } from "../types/type-contents.js";

// The numbers of the nodes: first the bodies, then for each type its release and the call of a function value, then the
// constants, the external functions and the requirements of the interfaces.
export class Nodes implements ImplicitlyCopyable {
    private readonly bodies: uint32;
    private readonly types: uint32;
    private readonly constants: uint32;
    private readonly externals: uint32;
    private readonly perType: uint32;
    readonly count: uint32;

    constructor(program: Program, bodies: BodyList) {
        const types = program.types.count();
        this.bodies = bodies.count;
        this.perType = types;
        this.types = bodies.count + types * 2;
        this.constants = this.types + program.rows.constants.count();
        this.externals = this.constants + program.rows.externals.count();
        this.count = this.externals + program.rows.requirements.count();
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

// Who calls and releases what in the whole program. An edge goes from what is used to who uses it.
export class Callers {
    private readonly nodes: Nodes;
    private graph: Graph;
    // One where code runs that nobody knows. It counts as code that reaches everything.
    private unknown: Uint32Vector;
    // One for a body that is a task, and for one that gets a task from a library.
    private starts: Uint32Vector;

    constructor(program: Program, bodies: BodyList) {
        const nodes = new Nodes(program, bodies);
        this.nodes = nodes;
        this.graph = new Graph(nodes.count);
        this.unknown = zeros(nodes.count);
        this.starts = zeros(nodes.count);
        const contents = new CallContents(program);
        this.releases(program, bodies);
        this.constants(program);
        this.values(program);
        this.unknowns(program, new Outside(program, bodies, contents.contents));
        this.externals(program, contents);
        let operands = new Operands();
        for (let body: uint32 = 0; body < bodies.count; body += 1) {
            const code = bodies.code(program, body);
            const rows: borrow<BodyRows> = code.body.rows;
            for (let position: uint32 = 0; position < rows.operations.count(); position += 1) {
                const operation = rows.operations.at(new Id<OperationRow>(position)).operation;
                this.operation(program, rows, body, operation);
                if (is<ClosureBuild>(operation)) this.arrow(rows, bodies, operation);
                this.read(program, operands, rows, body, operation);
            }
            this.released(program, bodies, code, body);
        }
    }

    // What one entry can invoke. A body must both be available from this entry and have a path of calls or releases.
    invoked(program: Program, bodies: BodyList, entry: Entry): Uint32Vector {
        let entries = createList<Entry>();
        appendRow(entries, entry);
        const available = new Reach(program, entries);
        let included = zeros(bodies.count);
        for (let i: uint32 = 0; i < available.bodies.count(); i += 1) included.replace(available.bodies.at(i), 1);
        let calls = new Graph(this.graph.count());
        for (let node: uint32 = 0; node < this.graph.count(); node += 1) {
            if (node < bodies.count && included.at(node) === 0) continue;
            for (let edge = this.graph.first(node); edge !== 0; edge = this.graph.next(edge)) {
                calls.connect(this.graph.target(edge), node);
            }
        }
        let marks = zeros(calls.count());
        marks.replace(bodies.instance(entry.instance), 1);
        calls.spread(marks);
        marks.truncate(bodies.count);
        return move(marks);
    }

    // Who can start a task.
    startsTask(): Reached { return this.reached(this.starts, this.unknown); }

    // Who reads one of the constants or calls one of the external functions. Each list has one for a row that counts.
    uses(constants: Uint32Vector, externals: Uint32Vector): Reached {
        let begins = zeros(this.graph.count());
        for (let row: uint32 = 0; row < constants.count(); row += 1) if (constants.at(row) !== 0) begins.replace(this.nodes.constant(new Id<Constant>(row)), 1);
        for (let row: uint32 = 0; row < externals.count(); row += 1) if (externals.at(row) !== 0) begins.replace(this.nodes.external(new Id<ExternalKey>(row)), 1);
        return this.reached(begins, this.unknown);
    }

    private reached(begins: Uint32Vector, unknown: Uint32Vector): Reached {
        let marks = zeros(this.graph.count());
        for (let node: uint32 = 0; node < marks.count(); node += 1) if (begins.at(node) !== 0 || unknown.at(node) !== 0) marks.replace(node, 1);
        this.graph.spread(marks);
        return new Reached(move(marks), this.nodes);
    }

    private releases(this: mut<Callers>, program: Program, bodies: BodyList): void {
        for (let position: uint32 = 0; position < program.types.count(); position += 1) {
            const type = new Id<TypeRow>(position);
            const kind = program.types.kind(type);
            if (produces(kind)) this.unknown.replace(this.nodes.release(type), 1);
        }
        for (let position: uint32 = 0; position < program.rows.classes.count(); position += 1) {
            const layout = program.rows.classes.at(new Id<ClassLayout>(position));
            // What a library does when it releases its value is not known.
            if (layout.form.category !== null) this.unknown.replace(this.nodes.release(layout.type), 1);
        }
        for (let position: uint32 = 0; position < program.rows.cleanups.count(); position += 1) {
            const cleanup = program.rows.cleanups.at(new Id<Cleanup>(position));
            const to = this.nodes.release(cleanup.type);
            if (cleanup.hook !== null) this.graph.connect(bodies.instance(cleanup.hook), to);
            for (let part: uint32 = 0; part < cleanup.parts.count; part += 1) {
                this.graph.connect(this.nodes.release(partType(program.rows.parts.at(program.rows.pool.at(cleanup.parts, part)))), to);
            }
        }
    }

    private constants(this: mut<Callers>, program: Program): void {
        for (let position: uint32 = 0; position < program.rows.constants.count(); position += 1) {
            const id = new Id<Constant>(position);
            const row = program.rows.constants.at(id);
            const to = this.nodes.constant(id);
            if (is<AggregateConstant>(row)) {
                for (let part: uint32 = 0; part < row.components.count; part += 1) {
                    this.graph.connect(this.nodes.constant(program.rows.pool.at(row.components, part)), to);
                }
            } else if (is<FilledConstant>(row)) {
                for (let part: uint32 = 0; part < row.changes.count; part += 1) {
                    this.graph.connect(this.nodes.constant(program.rows.changes.at(program.rows.pool.at(row.changes, part)).value), to);
                }
            } else if (is<CallableConstant>(row)) {
                const target = row.target;
                this.graph.connect(is<Id<InstanceKey>>(target) ? target.position : this.nodes.external(target), this.nodes.value(row.type));
            }
        }
    }

    // What a call can come to that finds its function in a value.
    private values(this: mut<Callers>, program: Program): void {
        for (let position: uint32 = 0; position < program.rows.deliveries.count(); position += 1) {
            const delivery = program.rows.deliveries.at(new Id<DeliveryKey>(position));
            this.graph.connect(this.nodes.release(delivery.concrete), this.nodes.release(delivery.seen));
            for (let slot: uint32 = 0; slot < delivery.functions.count; slot += 1) {
                this.graph.connect(program.rows.pool.at(delivery.functions, slot).position, this.nodes.requirement(requirementAt(program, delivery.seen, slot)));
            }
        }
    }

    // A value that comes from outside can be any function.
    private unknowns(this: mut<Callers>, program: Program, outside: Outside): void {
        for (let position: uint32 = 0; position < program.types.count(); position += 1) {
            const type = new Id<TypeRow>(position);
            if (!outside.gives(type) || !program.types.kind(type).same(kindCallable)) continue;
            this.unknown.replace(this.nodes.value(type), 1);
            this.unknown.replace(this.nodes.release(type), 1);
        }
        for (let position: uint32 = 0; position < program.rows.interfaces.count(); position += 1) {
            const layout = program.rows.interfaces.at(new Id<InterfaceLayout>(position));
            if (!outside.gives(layout.type)) continue;
            this.unknown.replace(this.nodes.release(layout.type), 1);
            for (let slot: uint32 = 0; slot < layout.requirements.count; slot += 1) {
                this.unknown.replace(this.nodes.requirement(program.rows.pool.at(layout.requirements, slot)), 1);
            }
        }
    }

    private arrow(this: mut<Callers>, rows: BodyRows, bodies: BodyList, arrow: ClosureBuild): void {
        const type = rows.slots.at(arrow.result).type;
        this.graph.connect(bodies.closure(arrow.body), this.nodes.value(type));
        for (let position: uint32 = 0; position < arrow.captures.count; position += 1) {
            const value = rows.captures.at(rows.pool.at(arrow.captures, position)).value;
            if (is<Id<Slot>>(value) && rows.slots.at(value).content.owned()) {
                this.graph.connect(this.nodes.release(rows.slots.at(value).type), this.nodes.release(type));
            }
        }
    }

    private read(this: mut<Callers>, program: Program, operands: mut<Operands>, rows: BodyRows, body: uint32, operation: Operation): void {
        operands.read(rows, operation);
        for (let position: uint32 = 0; position < operands.values.count(); position += 1) {
            this.graph.connect(this.nodes.constant(operands.values.at(position)), body);
        }
        for (let position: uint32 = 0; position < operands.globals.count(); position += 1) {
            const global = program.rows.moduleConstants.at(operands.globals.at(position));
            this.graph.connect(this.nodes.constant(global.value), body);
        }
    }

    private released(this: mut<Callers>, program: Program, bodies: BodyList, code: Verified, body: uint32): void {
        for (let position: uint32 = 0; position < code.facts.releases.count(); position += 1) {
            const step = code.facts.releases.at(new Id<ReleaseStep>(position));
            if (is<Release>(step) && !step.plain) this.graph.connect(this.nodes.release(step.type), body);
        }
        const form = bodies.form(program, body);
        if (!form.waits) return;
        this.starts.replace(body, 1);
        // A result that nobody received.
        const result = code.body.result;
        if (result !== null && result.content.owned()) this.graph.connect(this.nodes.release(result.type), body);
    }

    private operation(this: mut<Callers>, program: Program, rows: BodyRows, body: uint32, operation: Operation): void {
        if (is<Call>(operation)) this.call(program, rows, body, operation);
        else if (is<Await | Advance>(operation)) this.unknown.replace(body, 1);
        else if (is<Yield>(operation)) {
            // An item that nobody took.
            const value = operation.value;
            if (is<Id<Slot>>(value) && rows.slots.at(value).content.owned()) this.graph.connect(this.nodes.release(rows.slots.at(value).type), body);
        }
    }

    private call(this: mut<Callers>, program: Program, rows: BodyRows, body: uint32, call: Call): void {
        const target = call.target;
        if (is<Id<InstanceKey>>(target)) this.graph.connect(target.position, body);
        else if (is<Id<ExternalKey>>(target)) this.graph.connect(this.nodes.external(target), body);
        else if (is<ValueTarget>(target)) this.value(valueType(program, rows, target.callee), body);
        else if (is<SlotTarget>(target)) {
            const type = valueType(program, rows, rows.taken.at(rows.pool.at(call.inputs, 0)));
            if (type !== null) this.graph.connect(this.nodes.requirement(requirementAt(program, type, target.position)), body);
        }
        else if (is<BuiltInTarget>(target)) {
            const elements = elementUse(target);
            if (elements !== null && elements.operation.effect.elements.releases) this.graph.connect(this.nodes.release(elements.type), body);
            if (target.operation.effect.calls) {
                const last = rows.taken.at(rows.pool.at(call.inputs, call.inputs.count - 1));
                this.value(valueType(program, rows, last), body);
            }
        }
    }

    // A call of a function value.
    private value(this: mut<Callers>, type: TypeId | null, body: uint32): void {
        if (type !== null) this.graph.connect(this.nodes.value(type), body);
    }

    // A library can call the functions that it gets, and release what it is given.
    private externals(this: mut<Callers>, program: Program, contents: CallContents): void {
        for (let row: uint32 = 0; row < program.rows.externals.count(); row += 1) {
            const id = new Id<ExternalKey>(row);
            const node = this.nodes.external(id);
            const signature = program.rows.externals.at(id).signature;
            if (contents.starts(signature.result)) this.starts.replace(node, 1);
            for (let position: uint32 = 0; position < signature.inputs.count; position += 1) {
                const input = program.rows.inputs.at(program.rows.pool.at(signature.inputs, position));
                if (contents.calls(input.type)) this.unknown.replace(node, 1);
                if (input.content.owned()) this.graph.connect(this.nodes.release(input.type), node);
            }
        }
    }
}

// The row of the function at this position of an interface.
export function requirementAt(program: Program, type: TypeId, position: uint32): Id<Requirement> {
    const layout = program.rows.interfaceLayout(type);
    if (layout === null) throw new Error("Missing interface layout");
    return program.rows.pool.at(layout.requirements, position);
}

// Null for a constant that is no function.
function valueType(program: Program, rows: BodyRows, value: Taken): TypeId | null {
    if (is<Id<Slot>>(value)) return rows.slots.at(value).type;
    const constant = program.rows.constants.at(value);
    return is<CallableConstant>(constant) ? constant.type : null;
}

// What a value of a type brings with it.
class CallContents {
    readonly contents: TypeContents;
    private tasks: Uint32Vector;

    constructor(program: Program) {
        const contents = new TypeContents(program);
        this.tasks = zeros(program.types.count());
        for (let position: uint32 = 0; position < program.types.count(); position += 1) {
            const kind = program.types.kind(new Id<TypeRow>(position));
            if (kind.same(kindTask) || kind.same(kindAsyncSequence)) this.tasks.replace(position, 1);
        }
        contents.owned().spread(this.tasks);
        this.contents = move(contents);
    }

    calls(type: TypeId): boolean { return this.contents.functions(type) || this.contents.interfaces(type); }
    starts(type: TypeId): boolean { return this.tasks.at(type.position) !== 0; }
}

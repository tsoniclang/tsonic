import { boundReceiver, roleTaskBackground } from "../../../source/facts.js";
import { cloneOf, MachineTarget } from "../../../core/operations/machine.js";
import { Graph } from "../../../base/order/graph.js";
import { Id } from "../../../base/identity/id.js";
import { Uint32Vector, zeros } from "../../../base/identity/uint32-vector.js";
import type { Body } from "../../../core/bodies/body.js";
import { ClosureBuild } from "../../../core/operations/build.js";
import { Call, releasedElement, SlotTarget, ValueTarget } from "../../../core/operations/call.js";
import { AggregateConstant, type Constant, FilledConstant } from "../../../core/storage/constant.js";
import { Background, Advance, Await, Produce, Yield } from "../../../core/operations/control.js";
import {
    ClosureKey,
    type DeliveryKey,
    type ExternalId,
    ExternalKey,
    type InstanceId,
    InstanceKey,
} from "../../../core/storage/key.js";
import {
    type ClassLayout,
    type Cleanup,
    type InterfaceLayout,
    partType,
    type Requirement,
} from "../../../core/storage/layout.js";
import type { Operation } from "../../../core/operations/operation.js";
import { Dispatch, Nodes, valueType } from "./dispatch.js";
import { wholeSlot } from "../../../core/bodies/fillers.js";
import { Value } from "../../../core/bodies/ways.js";
import { type Action, Lose, RunEnd, type Work } from "../../../core/bodies/release.js";
import { endType } from "../../../core/bodies/accesses.js";
import type { Slot } from "../../../core/storage/slot.js";
import type { Verified } from "../../../core/bodies/verified.js";
import { type borrow, is, move, type mut, type owned, type uint32 } from "../../../platform/core.js";
import { kindAsyncSequence, kindCallable, kindTask, produces } from "../../../types/domains/domains.js";
import type { TypeId, TypeRow } from "../../../types/rows/type-rows.js";
import type { DemandIndex } from "../../rows/demand.js";
import { BodyList } from "../../rows/body-list.js";
import { Operands } from "../../rows/operands.js";
import { Outside } from "../../types/outside.js";
import type { Program } from "../../rows/program.js";
import { TypeContents } from "../../types/type-contents.js";

// One for each body and for the release of each type that reaches something.
export class Reached {
    private readonly marks: Uint32Vector;
    private readonly nodes: Nodes;

    constructor(marks: owned<Uint32Vector>, nodes: Nodes) {
        this.marks = move(marks);
        this.nodes = nodes;
    }

    any(): boolean {
        for (let i: uint32 = 0; i < this.marks.count(); i += 1) {
            if (this.marks.at(i) !== 0) {
                return true;
            }
        }
        return false;
    }

    // Whether the body can come there, by the number of `BodyList`.
    body(number: uint32): boolean {
        return this.marks.at(number) !== 0;
    }
    // Whether the release of a value of the type can.
    release(type: TypeId): boolean {
        return this.marks.at(this.nodes.release(type)) !== 0;
    }
    // Whether one of the functions can that a value of this function type can be.
    value(type: TypeId): boolean {
        return this.marks.at(this.nodes.value(type)) !== 0;
    }
    external(id: ExternalId): boolean {
        return this.marks.at(this.nodes.external(id)) !== 0;
    }
    // The same for the functions that fulfil this requirement of an interface.
    requirement(id: Id<Requirement>): boolean {
        return this.marks.at(this.nodes.requirement(id)) !== 0;
    }
}

// A grant describes the complete holder, never a field or other value of its type.
function nativeEnd(code: Verified, work: Work, walks: Uint32Vector): boolean {
    if (is<RunEnd>(work)) {
        const slot = wholeSlot(code.body, code.release(work.step).place);
        return slot !== null && walks.at(slot.position) !== 0;
    }
    return is<Lose>(work) && is<Value>(work.result) && walks.at(work.result.slot.position) !== 0;
}

// The same body numbering and supplier set must be used throughout a query.
export class CallScope {
    readonly callerDemand: boolean;
    readonly bodies: borrow<BodyList, bodies>;
    readonly parts: borrow<TypeContents, parts>;
    readonly dispatch: borrow<Dispatch, dispatch>;
    readonly outside: borrow<Outside, outside>;

    constructor(bodies: BodyList, parts: TypeContents, dispatch: Dispatch, outside: Outside, callerDemand: boolean) {
        this.callerDemand = callerDemand;
        this.bodies = bodies;
        this.parts = parts;
        this.dispatch = dispatch;
        this.outside = outside;
    }
}

type Walks = (program: Program, bodies: BodyList, body: uint32) => Uint32Vector;

function constantNode(nodes: Nodes, selected: DemandIndex | null, id: Id<Constant>): uint32 {
    return nodes.count + (selected === null ? id.position : selected.constantPosition(id));
}

// Who calls and releases what in the whole program. An edge goes from what is used to who uses it.
export class Invocations {
    private readonly nodes: Nodes;
    private graph: Graph;
    // One where code runs that nobody knows. It counts as code that reaches everything.
    private unknown: Uint32Vector;
    // One for a body that is a task, and for one that gets a task from a library.
    private starts: Uint32Vector;

    private executor: Uint32Vector;
    private readonly frame: InstanceId | null;

    constructor(program: Program, scope: CallScope, selected: DemandIndex | null, walks: Walks | null) {
        const nodes = scope.dispatch.nodes;
        this.nodes = nodes;
        const values = selected === null ? program.values() : selected.constantCount();
        this.graph = new Graph(nodes.count + values);
        this.unknown = zeros(nodes.count);
        this.starts = zeros(nodes.count);
        this.executor = zeros(nodes.count);
        this.frame = scope.callerDemand && selected !== null ? selected.driver.frame : null;
        this.deliveries(scope.dispatch);
        // Native reachability includes every retained callback. A platform release does
        // not inherit the caller executor of unrelated work retained by the host.
        if (!scope.callerDemand) {
            this.unknowns(program, scope.outside);
        }
        this.build(program, scope, selected, walks);
        this.externals(program, new CallContents(program, scope.parts), selected, scope.callerDemand);
    }

    // Restrict the ordinary invocation graph to the concrete instance numbers.
    // Each edge contributes once, even for two calls to the same function.
    inputOrder(instances: uint32, order: mut<Uint32Vector>): uint32 {
        let pending = zeros(instances);
        for (let from: uint32 = 0; from < instances; from += 1) {
            for (let edge = this.graph.first(from); edge !== 0; edge = this.graph.next(edge)) {
                const caller = this.graph.target(edge);
                if (caller < instances) {
                    const prior = pending.at(caller);
                    pending.replace(caller, prior + 1);
                }
            }
        }
        for (let i: uint32 = 0; i < instances; i += 1) {
            if (pending.at(i) === 0) {
                order.append(i);
            }
        }
        for (let i: uint32 = 0; i < order.count(); i += 1) {
            for (let edge = this.graph.first(order.at(i)); edge !== 0; edge = this.graph.next(edge)) {
                const caller = this.graph.target(edge);
                if (caller < instances) {
                    const left = pending.at(caller) - 1;
                    pending.replace(caller, left);
                    if (left === 0) {
                        order.append(caller);
                    }
                }
            }
        }
        const ordered = order.count();
        for (let i: uint32 = 0; i < instances; i += 1) {
            if (pending.at(i) !== 0) {
                order.append(i);
            }
        }
        return ordered;
    }

    // Unknown foreign work is not by itself a request for an executor ABI.
    executorDemand(): Reached {
        let marks = zeros(this.graph.count());
        for (let node: uint32 = 0; node < this.nodes.count; node += 1) {
            if (this.executor.at(node) !== 0) {
                marks.replace(node, 1);
            }
        }
        this.graph.spread(marks);
        return new Reached(move(marks), this.nodes);
    }

    private deliveries(this: mut<Invocations>, dispatch: Dispatch): void {
        for (let i: uint32 = 0; i < dispatch.count(); i += 1) {
            this.graph.connect(dispatch.source(i), dispatch.target(i));
        }
    }

    // The writer supplies poll and end. Each invokes the work on its owner.
    // Their ordinary indirect callers already use the checked value nodes.
    private frameInputs(this: mut<Invocations>, program: Program, work: uint32): void {
        const frame = this.frame;
        if (frame === null) {
            return;
        }
        const inputs = program.instance(frame).signature.inputs;
        for (let i: uint32 = 0; i < 2; i += 1) {
            const input = program.input(program.at(inputs, i));
            this.graph.connect(work, this.nodes.value(input.type));
        }
    }

    private build(
        this: mut<Invocations>,
        program: Program,
        scope: CallScope,
        selected: DemandIndex | null,
        nativeWalks: Walks | null,
    ): void {
        const bodies: borrow<BodyList> = scope.bodies;
        this.releases(program, bodies, selected, scope.callerDemand);
        this.constants(program, selected);
        this.values(program, selected);
        let operands = new Operands();
        for (let body: uint32 = 0; body < bodies.count; body += 1) {
            if (selected !== null && !selected.body(body)) {
                continue;
            }
            const code = bodies.code(program, body);
            const rows: borrow<Body> = code.body;
            const form = bodies.form(program, body);
            const waits = form.waits;
            // Close can resume a producer even before the first suspension.
            // The caller need not have a separate release action for its result.
            if (scope.callerDemand && (form.yields || waits)) {
                const produced =
                    body < bodies.instances
                        ? program.instance(new Id<InstanceKey>(body)).signature.result
                        : program.closure(new Id<ClosureKey>(body - bodies.instances)).signature.result;
                this.graph.connect(body, this.nodes.release(produced));
            }
            let drives = waits;
            let walks: Uint32Vector | null = null;
            for (let id = code.nextReached(0); id !== null; id = code.nextReached(id.position + 1)) {
                const operation = rows.row(id).operation;
                if (is<Background>(operation) || (selected !== null && selected.retainsTask(body, id))) {
                    drives = true;
                    this.executor.replace(body, 1);
                }
                if (is<Advance>(operation) && is<Produce>(operation.item)) {
                    if (scope.callerDemand) {
                        this.graph.connect(this.nodes.release(rows.slot(operation.source).type), body);
                    }
                    if (operation.item.waits) {
                        this.executor.replace(body, 1);
                    }
                    if (walks === null && nativeWalks !== null) {
                        walks = nativeWalks(program, bodies, body);
                    }
                    if (!operation.item.waits && walks !== null && walks.at(operation.source.position) !== 0) {
                        this.graph.connect(this.nodes.native, body);
                    } else {
                        this.unknown.replace(body, 1);
                    }
                } else if (selected !== null && is<Call>(operation)) {
                    this.call(program, rows, body, selected.call(body, id, operation), scope);
                } else {
                    this.operation(program, rows, body, operation);
                }
                if (is<ClosureBuild>(operation)) {
                    this.arrow(rows, operation);
                }
                operands.read(rows, operation);
                this.read(program, operands, body, selected);
            }
            this.released(code, body, walks, waits);
            if (drives) {
                this.frameInputs(program, body);
            }
        }
    }

    // Who can start a task.
    startsTask(): Reached {
        return this.reached(this.starts, this.unknown);
    }

    // Who reads one of the constants or calls one of the external functions. Each list has one for a row that counts.
    uses(constants: Uint32Vector, externals: Uint32Vector, selected: DemandIndex | null): Reached {
        let begins = zeros(this.graph.count());
        const count = selected === null ? constants.count() : selected.constantCount();
        for (let row: uint32 = 0; row < count; row += 1) {
            const position = selected === null ? row : selected.constantAt(row).position;
            if (position < constants.count() && constants.at(position) !== 0) {
                begins.replace(this.nodes.count + row, 1);
            }
        }
        for (let row: uint32 = 0; row < externals.count(); row += 1) {
            if (externals.at(row) !== 0) {
                begins.replace(this.nodes.external(new Id<ExternalKey>(row)), 1);
            }
        }
        for (let i: uint32 = 0; i < begins.count(); i += 1) {
            if (begins.at(i) === 0) {
                continue;
            }
            // Native code can use native objects without calling a program body.
            begins.replace(this.nodes.native, 1);
            return this.reached(begins, this.unknown);
        }
        return new Reached(move(begins), this.nodes);
    }

    private reached(begins: Uint32Vector, unknown: Uint32Vector): Reached {
        let marks = zeros(this.graph.count());
        for (let node: uint32 = 0; node < begins.count(); node += 1) {
            if (begins.at(node) !== 0 || (node < unknown.count() && unknown.at(node) !== 0)) {
                marks.replace(node, 1);
            }
        }
        this.graph.spread(marks);
        return new Reached(move(marks), this.nodes);
    }

    private releases(
        this: mut<Invocations>,
        program: Program,
        bodies: BodyList,
        selected: DemandIndex | null,
        callerDemand: boolean,
    ): void {
        for (let position: uint32 = 0; position < program.types.count(); position += 1) {
            const type = new Id<TypeRow>(position);
            if (selected !== null && !selected.release(type)) {
                continue;
            }
            const kind = program.types.kind(type);
            if (produces(kind)) {
                this.unknown.replace(this.nodes.release(type), 1);
            }
        }
        for (let position: uint32 = 0; position < program.rows.classes.count(); position += 1) {
            const layout = program.rows.classes.at(new Id<ClassLayout>(position));
            if (selected !== null && !selected.release(layout.type)) {
                continue;
            }
            if (layout.form.category === null) {
                continue;
            }
            const release = this.nodes.release(layout.type);
            if (layout.form.external === null) {
                this.unknown.replace(release, 1);
            } else {
                this.graph.connect(this.nodes.native, release);
            }
        }
        for (let position: uint32 = 0; position < program.rows.cleanups.count(); position += 1) {
            const cleanup = program.rows.cleanups.at(new Id<Cleanup>(position));
            const demanded = selected === null || selected.release(cleanup.type);
            // A writer can need the close signature of a container whose
            // elements are released by a machine operation such as clear.
            if (!demanded && !callerDemand) {
                continue;
            }
            const to = this.nodes.release(cleanup.type);
            if (demanded && cleanup.hook !== null) {
                this.graph.connect(bodies.instance(cleanup.hook), to);
            }
            for (let part: uint32 = 0; part < cleanup.parts.count; part += 1) {
                this.graph.connect(this.nodes.release(partType(program.part(program.at(cleanup.parts, part)))), to);
            }
        }
    }

    private constants(this: mut<Invocations>, program: Program, selected: DemandIndex | null): void {
        const values = selected === null ? program.values() : selected.constantCount();
        for (let position: uint32 = 0; position < values; position += 1) {
            const id = selected === null ? new Id<Constant>(position) : selected.constantAt(position);
            const row = program.value(id);
            const to = this.nodes.count + position;
            if (is<AggregateConstant>(row)) {
                for (let part: uint32 = 0; part < row.components.count; part += 1) {
                    this.graph.connect(constantNode(this.nodes, selected, program.at(row.components, part)), to);
                }
            } else if (is<FilledConstant>(row)) {
                for (let part: uint32 = 0; part < row.changes.count; part += 1) {
                    this.graph.connect(
                        constantNode(this.nodes, selected, program.component(program.at(row.changes, part)).value),
                        to,
                    );
                }
            }
        }
    }

    // What a call can come to that finds its function in a value.
    private values(this: mut<Invocations>, program: Program, selected: DemandIndex | null): void {
        for (let position: uint32 = 0; position < program.deliveries(); position += 1) {
            const id = new Id<DeliveryKey>(position);
            if (selected !== null && !selected.delivery(id)) {
                continue;
            }
            const delivery = program.delivery(id);
            this.graph.connect(this.nodes.release(delivery.concrete), this.nodes.release(delivery.seen));
        }
    }

    // A value that comes from outside can be any function.
    private unknowns(this: mut<Invocations>, program: Program, outside: Outside): void {
        for (let position: uint32 = 0; position < program.types.count(); position += 1) {
            const type = new Id<TypeRow>(position);
            if (outside.retained(type)) {
                this.graph.connect(this.nodes.release(type), this.nodes.native);
                if (program.types.kind(type).same(kindCallable)) {
                    this.graph.connect(this.nodes.value(type), this.nodes.native);
                }
            }
            if (!outside.gives(type) || !program.types.kind(type).same(kindCallable)) {
                continue;
            }
            this.unknown.replace(this.nodes.value(type), 1);
            this.unknown.replace(this.nodes.release(type), 1);
        }
        for (let position: uint32 = 0; position < program.rows.interfaces.count(); position += 1) {
            const layout = program.rows.interfaces.at(new Id<InterfaceLayout>(position));
            const received = outside.gives(layout.type);
            const kept = outside.retained(layout.type);
            if (!received && !kept) {
                continue;
            }
            if (received) {
                this.unknown.replace(this.nodes.release(layout.type), 1);
            }
            for (let slot: uint32 = 0; slot < layout.requirements.count; slot += 1) {
                const node = this.nodes.requirement(program.at(layout.requirements, slot));
                if (received) {
                    this.unknown.replace(node, 1);
                }
                if (kept) {
                    this.graph.connect(node, this.nodes.native);
                }
            }
        }
    }

    private arrow(this: mut<Invocations>, rows: Body, arrow: ClosureBuild): void {
        const type = rows.slot(arrow.result).type;
        for (let position: uint32 = 0; position < arrow.captures.count; position += 1) {
            const value = rows.capture(rows.at(arrow.captures, position)).value;
            if (rows.slot(value).content.owned()) {
                this.graph.connect(this.nodes.release(rows.slot(value).type), this.nodes.release(type));
            }
        }
    }

    private read(
        this: mut<Invocations>,
        program: Program,
        operands: Operands,
        body: uint32,
        selected: DemandIndex | null,
    ): void {
        for (let position: uint32 = 0; position < operands.values.count(); position += 1) {
            this.graph.connect(constantNode(this.nodes, selected, operands.values.at(position)), body);
        }
        for (let position: uint32 = 0; position < operands.globals.count(); position += 1) {
            const global = program.constant(operands.globals.at(position));
            this.graph.connect(constantNode(this.nodes, selected, global.value), body);
        }
    }

    private released(
        this: mut<Invocations>,
        code: Verified,
        body: uint32,
        walks: Uint32Vector | null,
        waits: boolean,
    ): void {
        for (let i: uint32 = 0; i < code.actionCount(); i += 1) {
            const work = code.action(new Id<Action>(i)).work;
            if (is<RunEnd>(work) && code.release(work.step).plain) {
                continue;
            }
            const type = endType(code.body, code.facts, work);
            if (type === null) {
                continue;
            }
            if (walks !== null && nativeEnd(code, work, walks)) {
                this.graph.connect(this.nodes.native, body);
            } else {
                this.graph.connect(this.nodes.release(type), body);
            }
        }
        if (!waits) {
            return;
        }
        this.starts.replace(body, 1);
        // A result that nobody received.
        const result = code.body.result;
        if (result !== null && result.content.owned()) {
            this.graph.connect(this.nodes.release(result.type), body);
        }
    }

    private operation(this: mut<Invocations>, program: Program, rows: Body, body: uint32, operation: Operation): void {
        if (is<Call>(operation)) {
            this.call(program, rows, body, operation, null);
        } else if (is<Background>(operation)) {
            this.starts.replace(body, 1);
        } else if (is<Await>(operation)) {
            this.unknown.replace(body, 1);
            this.executor.replace(body, 1);
        } else if (is<Yield>(operation)) {
            // An item that nobody took.
            const value = operation.value;
            if (is<Id<Slot>>(value) && rows.slot(value).content.owned()) {
                this.graph.connect(this.nodes.release(rows.slot(value).type), body);
            }
        }
    }

    private call(
        this: mut<Invocations>,
        program: Program,
        rows: Body,
        body: uint32,
        call: Call,
        scope: CallScope | null,
    ): void {
        const target = call.target;
        if (is<Id<InstanceKey>>(target)) {
            this.graph.connect(target.position, body);
        } else if (is<Id<ExternalKey>>(target)) {
            this.graph.connect(this.nodes.external(target), body);
        } else if (is<ValueTarget>(target)) {
            if (scope !== null && scope.callerDemand) {
                const closure = scope.dispatch.directClosure(body, target);
                if (closure !== null) {
                    this.graph.connect(scope.bodies.closure(closure), body);
                    return;
                }
            }
            this.value(valueType(program, rows, target.callee), body);
        } else if (is<SlotTarget>(target)) {
            const type = valueType(program, rows, rows.taken(rows.at(call.inputs, 0)));
            if (type !== null) {
                this.graph.connect(this.nodes.requirement(program.requirementAt(type, target.position)), body);
            }
        } else if (is<MachineTarget>(target)) {
            const element = releasedElement(program.types, call.target);
            if (element !== null) {
                this.graph.connect(this.nodes.release(element), body);
            }
            const clone = cloneOf(target.operation);
            if (clone !== null) {
                this.graph.connect(clone.position, body);
            }
        }
    }

    // A call of a function value.
    private value(this: mut<Invocations>, type: TypeId | null, body: uint32): void {
        if (type !== null) {
            this.graph.connect(this.nodes.value(type), body);
        }
    }

    // A library can call the functions that it gets, and release what it is given.
    private externals(
        this: mut<Invocations>,
        program: Program,
        contents: CallContents,
        selected: DemandIndex | null,
        callerDemand: boolean,
    ): void {
        for (let row: uint32 = 0; row < program.externals(); row += 1) {
            const id = new Id<ExternalKey>(row);
            if (selected !== null && !selected.external(id)) {
                continue;
            }
            const node = this.nodes.external(id);
            const external = program.external(id);
            if (external.rules.effects.needsExecutor) {
                this.executor.replace(node, 1);
            }
            const signature = external.signature;
            if (callerDemand && produces(program.types.kind(signature.result))) {
                this.graph.connect(node, this.nodes.release(signature.result));
            }
            const background = roleTaskBackground.same(external.rules.effects.runtime);
            if (background) {
                this.frameInputs(program, node);
            }
            if (background || contents.starts(signature.result)) {
                this.starts.replace(node, 1);
            }
            for (let position: uint32 = 0; position < signature.inputs.count; position += 1) {
                const input = program.input(program.at(signature.inputs, position));
                const rule = external.rules.input(position);
                // The operation keeps the value and runs nothing of the program before it returns: no end and no call.
                const kept = rule.retained && !external.rules.effects.reenters;
                // A new context satisfies the call edge. Rejected jobs can still end in the caller.
                if (input.content.owned() && !kept) {
                    this.graph.connect(this.nodes.release(input.type), node);
                }
                if (kept && rule.calls.stated && !rule.calls.later) {
                    continue;
                }
                const region = rule.bound;
                if (callerDemand && (rule.executor !== null || (region !== null && region.same(boundReceiver)))) {
                    continue;
                }
                const immediate = rule.calls.stated && !rule.calls.later && !rule.retained;
                if (
                    (immediate || rule.calls.foreign) &&
                    input.content.owned() &&
                    program.types.kind(input.type).same(kindCallable)
                ) {
                    this.value(input.type, node);
                } else if (contents.calls(input.type)) {
                    if (program.types.kind(input.type).same(kindCallable)) {
                        this.value(input.type, node);
                    }
                    this.unknown.replace(node, 1);
                }
            }
        }
    }
}

// What a value of a type brings with it.
class CallContents {
    private readonly contents: borrow<TypeContents, contents>;
    private tasks: Uint32Vector;

    constructor(program: Program, contents: TypeContents) {
        this.tasks = zeros(program.types.count());
        for (let position: uint32 = 0; position < program.types.count(); position += 1) {
            const kind = program.types.kind(new Id<TypeRow>(position));
            if (kind.same(kindTask) || kind.same(kindAsyncSequence)) {
                this.tasks.replace(position, 1);
            }
        }
        contents.named().spread(this.tasks);
        this.contents = contents;
    }

    calls(type: TypeId): boolean {
        return this.contents.functions(type) || this.contents.interfaces(type);
    }
    starts(type: TypeId): boolean {
        return this.tasks.at(type.position) !== 0;
    }
}

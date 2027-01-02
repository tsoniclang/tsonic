import type { PublishedExpression } from "../control/bodies.js";
import { Id } from "../../../base/identity/id.js";
import { IdList } from "../../../base/identity/list.js";
import { PairIndex } from "../../../base/identity/pair-index.js";
import type { Body } from "../../../core/bodies/body.js";
import { FunctionValue, Call, Cast } from "../../../core/bodies/expressions.js";
import type { Child } from "../../../core/bodies/links.js";
import { type BodyStamps, ExpressionRef, type Point, StatementRef } from "../../../core/bodies/structure.js";
import type { ClosureId, ClosureKey, InstanceKey, ModuleConstantId } from "../../../core/storage/key.js";
import type { Field } from "../../../core/storage/layout.js";
import { Input } from "../../../core/storage/signature.js";
import {
    type borrow,
    type ImplicitlyCopyable,
    Error,
    is,
    move,
    type mut,
    type owned,
    type uint32,
} from "../../../platform/core.js";
import { appendRow, createList, type List, rowAt, rowCount } from "../../../platform/list.js";
import { type Assembly, type Program } from "../../rows/program.js";
import { type Choice, entriesOf, Facts, loanBoundaries, SelectionIssue } from "../selection/facts.js";
import type { DeviceEnvironment } from "../selection/demand.js";
import { Suppliers } from "../selection/suppliers.js";
import { TaskFields } from "../selection/task-fields.js";
import { ReadyTasks } from "../selection/ready.js";
import { Device, type Domain, Host, type SelectedBody, type Invocation, type Target } from "../control/bodies.js";
import { Uint32Vector, zeros } from "../../../base/identity/uint32-vector.js";
import { Graph } from "../../../base/order/graph.js";
import { ReturnValue, type StatementKind } from "../../../core/bodies/statements.js";
import { Widen } from "../../../core/operations/build.js";
import {
    ArmStep,
    ElementStep,
    FieldStep,
    type Place,
    type PlaceId,
    SharedStep,
    stepType,
    TargetStep,
} from "../../../core/storage/place.js";
import { roleImplicitCopy } from "../../../core/storage/origin.js";
import { type Action, RunEnd } from "../../../core/bodies/release.js";
import {
    type Use as ProofUse,
    type Verified,
    useEnd,
    useTake,
    useChange,
    useLend,
    usePut,
    useRead,
} from "../../../core/bodies/verified.js";
import { Compare } from "../../../core/operations/compute.js";
import { OperationRow } from "../../../core/operations/operation.js";
import { compareIdentity, compareExternal, PlainSubject } from "../../../types/domains/operators.js";
import { Unpack } from "../../../core/operations/parts.js";
import { Copy } from "../../../core/operations/transfer.js";
import { isTemporary, type Slot } from "../../../core/storage/slot.js";
import { kindUnion } from "../../../types/domains/domains.js";
import type { TypeId, TypeRow } from "../../../types/rows/type-rows.js";
import { CopyValue, Lend, MoveValue, type Use, type Suspension, type ItemDelivery } from "../control/events.js";
import { Frames } from "../control/frames.js";
import { Observations } from "./observations.js";
import { publishBody } from "./publish.js";

export { ById, ByName, type Choice, SelectionIssue } from "../selection/facts.js";
export type { Entry } from "../../rows/boundary.js";
export type { Demand, Subject, Source } from "../../rows/demand.js";
export type { DeviceCapture, DeviceEnvironment, DeviceSupplier, SelectedKernels } from "../selection/demand.js";

function key(domain: Domain): uint32 {
    return is<Host>(domain) ? 0 : 1;
}

function include(positions: mut<PairIndex>, id: ClosureId): void {
    const next = positions.count();
    positions.insert(id.position, 0, next);
}

// A closed capture signature belongs to the closure. A body number also
// distinguishes device bindings and would duplicate or omit environments.
class Environments {
    private readonly positions: PairIndex;
    private readonly rows: List<List<Input>>;

    constructor(program: Program, facts: Facts, bodies: List<SelectedBody>) {
        let positions = new PairIndex();
        for (let i: uint32 = 0; i < rowCount(bodies); i += 1) {
            const body = rowAt(bodies, i);
            const id = body.id;
            if (is<Id<ClosureKey>>(id)) {
                include(positions, id);
            }
            // Ordinary closures already have host code. A device-only
            // function value can be constructed without any invocation.
            if (program.kernels.exclusive.count() !== 0 && is<Host>(body.domain)) {
                const proof = is<Id<ClosureKey>>(id) ? facts.bodies.closure(id) : facts.bodies.instance(id);
                const tree = facts.bodies.code(program, proof).body.structure();
                for (let j: uint32 = 0; j < rowCount(tree.expressions); j += 1) {
                    const row = rowAt(tree.expressions, j);
                    if (is<FunctionValue<Child>>(row.kind)) {
                        const fn = row.kind.functionId;
                        if (is<Id<ClosureKey>>(fn) && body.expression(new ExpressionRef(body.owner, j)).reachable) {
                            include(positions, fn);
                        }
                    }
                }
            }
        }
        const layouts: borrow<List<DeviceEnvironment>> = facts.kernels.environments;
        for (let i: uint32 = 0; i < rowCount(layouts); i += 1) {
            const nested = rowAt(layouts, i).closure;
            if (nested !== null) {
                include(positions, nested);
            }
        }
        let rows = createList<List<Input>>();
        for (let i: uint32 = 0; i < positions.count(); i += 1) {
            const body: borrow<Body> = program.closure(new Id<ClosureKey>(positions.leftAt(i))).code.body;
            let fields = createList<Input>();
            for (let j: uint32 = 0; j < body.captures.count; j += 1) {
                const slot = body.slot(body.at(body.captures, j));
                appendRow(fields, new Input(slot.type, slot.content));
            }
            appendRow(rows, move(fields));
        }
        this.positions = move(positions);
        this.rows = move(rows);
    }

    fields(id: ClosureId): borrow<List<Input>, this> {
        const at = this.positions.lookup(id.position, 0);
        if (at === null) {
            throw new Error("Closure environment was not selected");
        }
        return rowAt(this.rows, at);
    }
}

const unresolved: uint32 = 1;
const stored: uint32 = 2;
const taken: uint32 = 4;
const plain: uint32 = 8;
const lent: uint32 = 16;
const smaller: uint32 = 32;

export class UnionSupply implements ImplicitlyCopyable {
    readonly whole: boolean;
    readonly moved: boolean;
    readonly copied: boolean;
    readonly lent: boolean;
    readonly narrower: boolean;
    readonly unknown: boolean;
    readonly escapes: boolean;

    private readonly classes: uint32;
    constructor(classes: uint32, escapes: boolean) {
        this.classes = classes;
        this.whole = (classes & stored) !== 0;
        this.moved = (classes & taken) !== 0;
        this.copied = (classes & plain) !== 0;
        this.lent = (classes & lent) !== 0;
        this.narrower = (classes & smaller) !== 0;
        this.unknown = (classes & unresolved) !== 0;
        this.escapes = escapes;
    }
    join(other: UnionSupply): UnionSupply {
        return new UnionSupply(this.classes | other.classes, this.escapes || other.escapes);
    }
}

function narrower(sources: mut<PairIndex>, at: uint32, type: TypeId): uint32 {
    sources.insert(at, type.position, 0);
    return smaller;
}

function payload(program: Program, body: SelectedBody, use: Use, sources: mut<PairIndex>, at: uint32): uint32 {
    const expression = body.expression(use.expression);
    if (program.types.kind(expression.type).same(kindUnion)) {
        return narrower(sources, at, expression.type);
    }
    if (is<MoveValue>(use.access)) {
        return taken;
    }
    if (is<CopyValue>(use.access)) {
        return plain;
    }
    return is<Lend>(use.access) ? lent : unresolved;
}

function direct(facts: Facts, call: Invocation): uint32 | null {
    if (!is<Host>(call.domain)) {
        return null;
    }
    const target: borrow<Target> = call.target;
    if (is<Id<InstanceKey>>(target)) {
        return facts.bodies.instance(target);
    }
    return is<Id<ClosureKey>>(target) ? facts.bodies.closure(target) : null;
}

// The converted value may have acquired a temporary just to satisfy the
// callee's read mode. Use the operand selected at that conversion.
function convertedAt(program: Program, body: SelectedBody, point: Point, sources: mut<PairIndex>, at: uint32): uint32 {
    const ref = point.node;
    if (!is<ExpressionRef>(ref)) {
        return unresolved;
    }
    const row = body.expression(new ExpressionRef(body.owner, ref.position));
    const kind: borrow<PublishedExpression> = row.kind;
    if (is<Cast<Use>>(kind)) {
        return payload(program, body, kind.value, sources, at);
    }
    if (is<Call<Use, Invocation>>(kind)) {
        const receiver: borrow<Use | null> = kind.receiver;
        if (receiver !== null && receiver.convert !== null && receiver.convert.phase === point.phase) {
            return payload(program, body, receiver, sources, at);
        }
        for (let i: uint32 = 0; i < rowCount(kind.inputs); i += 1) {
            const use = rowAt(kind.inputs, i);
            if (use.convert !== null && use.convert.phase === point.phase) {
                return payload(program, body, use, sources, at);
            }
        }
    }
    return unresolved;
}

// A nonzero place result terminates this path. Zero denotes an exact reborrow.
function source(program: Program, facts: Facts, position: uint32, type: TypeId, tracked: boolean): uint32 {
    const edge = facts.loans.edge(position);
    const place = edge.place();
    if (place === null) {
        return edge.same() ? 0 : unresolved;
    }
    const owner: borrow<Body> = facts.bodies.code(program, place.body).body;
    const row = owner.place(place.place);
    if (!row.type.same(type)) {
        return unresolved;
    }
    if (row.steps.count === 0) {
        const root = row.root;
        return is<Id<Slot>>(root) && (!owner.slot(root).content.owned() || (tracked && isTemporary(owner.slot(root))))
            ? 0
            : stored;
    }
    if (place.steps === 0) {
        return 0;
    }
    const last = owner.step(owner.at(row.steps, row.steps.count - 1));
    return is<ElementStep>(last) || facts.loans.terminalField(program, place.body, owner.rows, place.place) !== null
        ? stored
        : unresolved;
}

// Only union positions take part in the fixed point. Locations index the
// selected loans; the extra arcs are direct returns of computed owners.
class Origins {
    private positions: Uint32Vector;
    private nodes: Uint32Vector;
    private types: Uint32Vector;
    private classes: Uint32Vector;
    private forward: Graph;
    private widened: PairIndex;
    private sources: PairIndex;

    constructor(count: uint32) {
        this.positions = zeros(count);
        this.nodes = new Uint32Vector(count);
        this.types = new Uint32Vector(count);
        this.classes = new Uint32Vector(count);
        this.forward = new Graph(0);
        this.widened = new PairIndex();
        this.sources = new PairIndex();
    }

    private include(this: mut<Origins>, node: uint32, type: TypeId): void {
        if (this.positions.at(node) === 0) {
            this.nodes.append(node);
            this.positions.replace(node, this.nodes.count());
            this.types.append(type.position);
            this.classes.append(0);
            this.forward.addNode();
        }
    }

    private add(this: mut<Origins>, at: uint32, bits: uint32): void {
        const value = this.classes.at(at) | bits;
        this.classes.replace(at, value);
    }

    fields(this: mut<Origins>, program: Program, facts: Facts): PairIndex {
        let fields = new PairIndex();
        for (let i: uint32 = 0; i < program.rows.fields.count(); i += 1) {
            const field = new Id<Field>(i);
            const row = program.field(field);
            if (!row.content.owned() && program.types.kind(row.type).same(kindUnion)) {
                const node = facts.loans.nodes.field(field);
                this.include(node, row.type);
                fields.insert(i, 0, this.index(node));
            }
        }
        return move(fields);
    }

    // Replace the transient slot numbers by indexes into the common answer rows.
    bindings(this: mut<Origins>, program: Program, facts: Facts, slots: mut<PairIndex>): void {
        for (let i: uint32 = 0; i < slots.count(); i += 1) {
            const number = slots.leftAt(i);
            const id = new Id<Slot>(slots.valueAt(i));
            const node = facts.loans.nodes.slot(number, id);
            this.include(node, facts.bodies.code(program, number).body.slot(id).type);
            slots.replaceAt(i, this.index(node));
        }
    }

    signature(
        this: mut<Origins>,
        program: Program,
        facts: Facts,
        selected: SelectedBody,
        positions: mut<PairIndex>,
    ): void {
        const number = selected.number;
        const body: borrow<Body> = facts.bodies.code(program, number).body;
        const result = selected.signature.result;
        if (program.types.kind(result.type).same(kindUnion)) {
            const node = facts.loans.nodes.slots.result(program, facts.bodies, number);
            this.include(node, result.type);
            positions.insert(number, 0, this.index(node));
        }
        for (let i: uint32 = 0; i < body.inputs.count; i += 1) {
            const id = body.at(body.inputs, i);
            const slot = body.slot(id);
            if (slot.content.read() && program.types.kind(slot.type).same(kindUnion)) {
                positions.insert(number, i + 1, this.index(facts.loans.nodes.slot(number, id)));
            }
        }
    }

    // An implicit copy behind a read does not establish a new stored
    // source. A named local, a field or an explicit copy does.
    private copied(this: mut<Origins>, facts: Facts, owner: Body, number: uint32, op: Copy): void {
        if (!isTemporary(owner.slot(op.result))) {
            return;
        }
        const place = owner.place(op.place);
        const root = place.root;
        if (!is<Id<Slot>>(root) || place.steps.count !== 1 || !is<TargetStep>(owner.step(owner.at(place.steps, 0)))) {
            return;
        }
        const input = this.positions.at(facts.loans.nodes.slot(number, root));
        if (input === 0 || this.types.at(input - 1) !== place.type.position) {
            return;
        }
        const node = facts.loans.nodes.slot(number, op.result);
        this.include(node, place.type);
        this.forward.connect(input - 1, this.positions.at(node) - 1);
    }

    // A widened loan carries a payload, even when the original loan names a
    // whole field. That field is of the source type, not the destination type.
    private conversions(this: mut<Origins>, program: Program, facts: Facts, selected: SelectedBody): void {
        const number = selected.number;
        const code = facts.bodies.code(program, number);
        for (let id = code.nextReached(0); id !== null; id = code.nextReached(id.position + 1)) {
            const row = code.body.row(id);
            const op = row.operation;
            if (is<Copy>(op) && row.origin.role.same(roleImplicitCopy)) {
                this.copied(facts, code.body, number, op);
                continue;
            }
            if (!is<Widen>(op) || op.from.same(op.to) || !program.types.kind(op.to).same(kindUnion)) {
                continue;
            }
            const node = facts.loans.nodes.slot(number, op.result);
            const slot = code.body.slot(op.result);
            if (slot.content.owned()) {
                if (!isTemporary(slot)) {
                    continue;
                }
                this.include(node, op.to);
            } else {
                const input = op.value;
                if (is<Id<Slot>>(input)) {
                    this.widened.insert(facts.loans.nodes.slot(number, input), node, 1);
                }
            }
            const index = this.positions.at(node) - 1;
            const point = rowAt(code.body.structure().links, id.position).point;
            const bits = program.types.kind(op.from).same(kindUnion)
                ? narrower(this.sources, index, op.from)
                : convertedAt(program, selected, point, this.sources, index);
            this.add(index, bits);
        }
    }

    private delivery(this: mut<Origins>, program: Program, body: SelectedBody, use: Use, at: uint32): void {
        const value = body.expression(use.expression);
        const expected = this.types.at(at);
        if (value.type.position !== expected) {
            const bits = payload(program, body, use, this.sources, at);
            this.add(at, bits);
            return;
        }
        const kind: borrow<PublishedExpression> = value.kind;
        if (is<Cast<Use>>(kind) && body.expression(kind.value.expression).type.position !== expected) {
            const bits = payload(program, body, kind.value, this.sources, at);
            this.add(at, bits);
        } else if (use.mode.owned()) {
            this.add(at, stored);
        }
    }

    private argumentsOf(
        this: mut<Origins>,
        program: Program,
        facts: Facts,
        body: SelectedBody,
        call: Call<Use, Invocation>,
    ): void {
        const target = direct(facts, call.target);
        if (target === null) {
            return;
        }
        const first: uint32 = call.receiver === null ? 0 : 1;
        const owner: borrow<Body> = facts.bodies.code(program, target).body;
        for (let i: uint32 = 0; i < owner.inputs.count; i += 1) {
            const slot = owner.at(owner.inputs, i);
            if (!owner.slot(slot).content.read()) {
                continue;
            }
            const index = this.positions.at(facts.loans.nodes.slot(target, slot));
            if (index === 0) {
                continue;
            }
            if (i === 0 && call.receiver !== null) {
                this.delivery(program, body, call.receiver, index - 1);
            } else if (i >= first && i - first < rowCount(call.inputs)) {
                this.delivery(program, body, rowAt(call.inputs, i - first), index - 1);
            } else {
                this.add(index - 1, unresolved);
            }
        }
    }

    private returned(this: mut<Origins>, program: Program, facts: Facts, body: SelectedBody, use: Use): void {
        const at = this.positions.at(facts.loans.nodes.slots.result(program, facts.bodies, body.number)) - 1;
        const value = body.expression(use.expression);
        const call: borrow<PublishedExpression> = value.kind;
        if (use.mode.owned() && value.type.position === this.types.at(at) && is<Call<Use, Invocation>>(call)) {
            const target = direct(facts, call.target);
            if (target !== null) {
                const node = facts.loans.nodes.slots.result(program, facts.bodies, target);
                const index = this.positions.at(node);
                if (index !== 0 && this.types.at(index - 1) === this.types.at(at)) {
                    this.forward.connect(index - 1, at);
                    return;
                }
            }
            this.add(at, unresolved);
            return;
        }
        this.delivery(program, body, use, at);
    }

    uses(this: mut<Origins>, program: Program, facts: Facts, body: SelectedBody): void {
        const tree = facts.bodies.code(program, body.number).body.structure();
        this.conversions(program, facts, body);
        for (let i: uint32 = 0; i < rowCount(tree.expressions); i += 1) {
            const value = body.expression(new ExpressionRef(body.owner, i));
            if (value.reachable && is<Call<Use, Invocation>>(value.kind)) {
                this.argumentsOf(program, facts, body, value.kind);
            }
        }
        const result = this.positions.at(facts.loans.nodes.slots.result(program, facts.bodies, body.number));
        if (result === 0) {
            return;
        }
        for (let i: uint32 = 0; i < rowCount(tree.statements); i += 1) {
            const statement = body.statement(new StatementRef(body.owner, i));
            const kind: borrow<StatementKind<Use, Suspension, ItemDelivery>> = statement.kind;
            if (statement.reachable && is<ReturnValue<Use>>(kind) && kind.value !== null) {
                this.returned(program, facts, body, kind.value);
            }
        }
    }

    private edge(this: mut<Origins>, program: Program, facts: Facts, position: uint32, at: uint32): void {
        const edge = facts.loans.edge(position);
        const type = new Id<TypeRow>(this.types.at(at));
        const bits = source(program, facts, position, type, this.positions.at(edge.from) !== 0);
        if (bits !== 0) {
            this.add(at, bits);
            return;
        }
        if (edge.same() && this.widened.lookup(edge.from, edge.to) !== null) {
            return;
        }
        if (
            this.positions.at(edge.from) === 0 &&
            edge.from >= facts.loans.nodes.slots.count &&
            edge.from !== facts.loans.nodes.outside &&
            edge.same()
        ) {
            // Function and interface positions join actuals with implementations.
            // Keep their known deliveries as well as the unknown caller.
            this.include(edge.from, type);
            const added = this.positions.at(edge.from) - 1;
            this.add(added, unresolved);
        }
        const index = this.positions.at(edge.from);
        if (index !== 0 && this.types.at(index - 1) === type.position) {
            this.forward.connect(index - 1, at);
        } else {
            this.add(at, unresolved);
        }
    }

    private spread(this: mut<Origins>): void {
        let pending = new Uint32Vector(this.nodes.count());
        let queued = zeros(this.nodes.count());
        for (let i: uint32 = 0; i < this.nodes.count(); i += 1) {
            if (this.classes.at(i) !== 0) {
                queued.replace(i, 1);
                pending.append(i);
            }
        }
        while (pending.count() !== 0) {
            const at = pending.pop();
            queued.replace(at, 0);
            const bits = this.classes.at(at);
            for (let edge = this.forward.first(at); edge !== 0; edge = this.forward.next(edge)) {
                const next = this.forward.target(edge);
                const before = this.classes.at(next);
                if ((before | bits) !== before) {
                    this.add(next, bits);
                    if (queued.at(next) === 0) {
                        queued.replace(next, 1);
                        pending.append(next);
                    }
                }
            }
        }
    }

    solve(this: mut<Origins>, program: Program, facts: Facts): void {
        const outside = loanBoundaries(program, facts);
        for (let i: uint32 = 0; i < this.nodes.count(); i += 1) {
            const node = this.nodes.at(i);
            if (outside.at(node) !== 0 || facts.loans.owned(node)) {
                this.add(i, unresolved);
            }
            for (let cursor = facts.loans.firstTo(node); cursor !== 0; cursor = facts.loans.nextTo(cursor)) {
                this.edge(program, facts, cursor - 1, i);
            }
        }
        this.spread();
        // A source-free cycle can also feed a node with a known supplier.
        let changed = false;
        for (let i: uint32 = 0; i < this.nodes.count(); i += 1) {
            if (this.classes.at(i) === 0) {
                this.add(i, unresolved);
                changed = true;
            }
        }
        if (changed) {
            this.spread();
        }
    }

    index(node: uint32): uint32 {
        const at = this.positions.at(node);
        if (at === 0) {
            throw new Error("Unregistered union supplier");
        }
        return at - 1;
    }

    // PairIndex enumerates insertions in order. Each narrower source
    // crosses each outgoing link at most once, even in a forwarding cycle.
    narrowerTypes(this: mut<Origins>): Graph {
        let result = new Graph(this.nodes.count());
        for (let i: uint32 = 0; i < this.sources.count(); i += 1) {
            const at = this.sources.leftAt(i);
            const type = this.sources.rightAt(i);
            result.connect(at, type);
            for (let edge = this.forward.first(at); edge !== 0; edge = this.forward.next(edge)) {
                this.sources.insert(this.forward.target(edge), type, 0);
            }
        }
        return move(result);
    }

    answers(facts: Facts): List<UnionSupply> {
        let results = createList<UnionSupply>();
        for (let i: uint32 = 0; i < this.nodes.count(); i += 1) {
            appendRow(results, new UnionSupply(this.classes.at(i), facts.lifetimes.escapes(this.nodes.at(i))));
        }
        return move(results);
    }
}

function selected(facts: Facts, body: SelectedBody): boolean {
    return is<Host>(body.domain) && body.number < facts.bodies.count;
}

// Resolve the binding order while Homes still owns the mapping. Synthetic
// saves follow the declared bindings and are not indexed by declaration.
function unionBindings(view: Observations, bindings: mut<PairIndex>): void {
    const slots: borrow<Uint32Vector> = view.homes.slots;
    for (let i: uint32 = 0; i < slots.count(); i += 1) {
        const id = new Id<Slot>(slots.at(i));
        const slot = view.code.body.slot(id);
        if (!slot.content.owned() && view.program.types.kind(slot.type).same(kindUnion)) {
            bindings.insert(view.number, i, id.position);
        }
    }
}

export class UnionSuppliers {
    private readonly positions: PairIndex;
    private readonly answers: List<UnionSupply>;
    private readonly sources: Graph;
    private readonly bindings: PairIndex;
    private readonly captures: PairIndex;
    private readonly fields: PairIndex;

    constructor(program: Program, facts: Facts, bodies: List<SelectedBody>, bindings: owned<PairIndex>) {
        let origins = new Origins(facts.loans.nodes.count());
        const fields = origins.fields(program, facts);
        origins.bindings(program, facts, bindings);
        let positions = new PairIndex();
        let captures = new PairIndex();
        for (let i: uint32 = 0; i < rowCount(bodies); i += 1) {
            const body = rowAt(bodies, i);
            if (!selected(facts, body)) {
                continue;
            }
            origins.signature(program, facts, body, positions);
            const id = body.id;
            if (is<Id<ClosureKey>>(id)) {
                for (let j: uint32 = 0; j < rowCount(body.signature.captures); j += 1) {
                    const ref = rowAt(body.signature.captures, j);
                    const index = bindings.lookup(body.number, ref.position);
                    if (index !== null) {
                        captures.insert(id.position, j, index);
                    }
                }
            }
        }
        for (let i: uint32 = 0; i < rowCount(bodies); i += 1) {
            const body = rowAt(bodies, i);
            if (selected(facts, body)) {
                origins.uses(program, facts, body);
            }
        }
        origins.solve(program, facts);
        this.positions = move(positions);
        this.answers = origins.answers(facts);
        this.sources = origins.narrowerTypes();
        this.bindings = move(bindings);
        this.captures = move(captures);
        this.fields = move(fields);
    }

    private answer(index: uint32 | null): UnionSupply | null {
        return index === null ? null : rowAt(this.answers, index);
    }

    input(body: uint32, position: uint32): UnionSupply | null {
        return this.answer(this.positions.lookup(body, position + 1));
    }

    narrowerSources(body: uint32, position: uint32): IdList<TypeRow> {
        let sources = new IdList<TypeRow>();
        const at = this.positions.lookup(body, position + 1);
        if (at !== null) {
            for (let edge = this.sources.first(at); edge !== 0; edge = this.sources.next(edge)) {
                sources.append(new Id<TypeRow>(this.sources.target(edge)));
            }
        }
        return move(sources);
    }

    binding(body: uint32, position: uint32): UnionSupply | null {
        return this.answer(this.bindings.lookup(body, position));
    }

    capture(closure: ClosureId, position: uint32): UnionSupply | null {
        return this.answer(this.captures.lookup(closure.position, position));
    }

    field(id: Id<Field>): UnionSupply | null {
        return this.answer(this.fields.lookup(id.position, 0));
    }

    result(body: uint32): UnionSupply | null {
        return this.answer(this.positions.lookup(body, 0));
    }
}

export class FieldExtraction implements ImplicitlyCopyable {
    readonly taken: boolean;
    readonly ended: boolean;
    readonly unknown: boolean;

    constructor(taken: boolean, ended: boolean, unknown: boolean) {
        this.taken = taken;
        this.ended = ended;
        this.unknown = unknown;
    }
}

export class StorageObservations {
    readonly independent: PairIndex;
    readonly taken: PairIndex;
    readonly ended: PairIndex;

    readonly placeFields: PairIndex;
    readonly placeArms: PairIndex;

    constructor(
        independent: owned<PairIndex>,
        taken: owned<PairIndex>,
        ended: owned<PairIndex>,
        placeFields: owned<PairIndex>,
        placeArms: owned<PairIndex>,
    ) {
        this.placeFields = move(placeFields);
        this.placeArms = move(placeArms);
        this.independent = move(independent);
        this.taken = move(taken);
        this.ended = move(ended);
    }
}

// Walk back to the storage that owns this part. A dereference or index
// separates the affected owner from the handle used to reach it.
// A null installing flag tracks extraction alone. Otherwise record which
// projections need a place, excluding a constructor’s initial field write.
function recordPath(
    view: Observations,
    place: PlaceId,
    fields: mut<PairIndex>,
    arms: mut<PairIndex>,
    installing: boolean | null,
): void {
    const body: borrow<Body> = view.code.body;
    const path = body.place(place);
    const root = path.root;
    for (let i = path.steps.count; i > 0; i -= 1) {
        const step = body.step(body.at(path.steps, i - 1));
        if (is<TargetStep | ElementStep>(step)) {
            return;
        }
        if (i === 1 && (installing === null || (installing === true && path.steps.count === 1)) && is<Id<Slot>>(root)) {
            const receiver = view.selected.bodies.form(view.program, view.number).receiver;
            if (receiver !== null && receiver.same(root)) {
                return;
            }
        }
        const type =
            i > 1
                ? stepType(body.step(body.at(path.steps, i - 2)))
                : is<Id<Slot>>(root)
                  ? body.slot(root).type
                  : view.program.constant(root).type;
        if (is<FieldStep>(step)) {
            fields.insert(type.position, installing === null ? step.position : step.position + 1, 1);
        } else if (is<ArmStep>(step)) {
            if (installing !== null) {
                arms.insert(type.position, step.type.position, 1);
            }
        } else if (is<SharedStep>(step)) {
            for (let j: uint32 = 0; j < step.fields.count; j += 1) {
                const item = body.member(body.at(step.fields, j));
                const position = item.position;
                if (installing !== null) {
                    arms.insert(type.position, item.member.position, 1);
                    // Zero covers every position when a member is unresolved.
                    fields.insert(item.member.position, position === null ? 0 : position + 1, 1);
                } else if (position !== null) {
                    fields.insert(item.member.position, position, 1);
                }
            }
        }
    }
}

function needsPlace(view: Observations, use: ProofUse): boolean {
    if (use.action.same(useChange) || use.action.same(usePut)) {
        return true;
    }
    if (use.action.same(useLend)) {
        const slot = use.recipient;
        const facts: borrow<Facts> = view.selected;
        if (
            use.access.mutable() ||
            !is<Id<Slot>>(slot) ||
            !is<Host>(view.domain) ||
            view.number >= facts.bodies.count
        ) {
            return true;
        }
        const node = facts.loans.nodes.slot(view.number, slot);
        return facts.lifetimes.escapes(node) || facts.storage.requiresPlace(node);
    }
    const site = use.site;
    if (use.action.same(useRead) && is<Id<OperationRow>>(site)) {
        const op = view.code.body.row(site).operation;
        if (is<Compare>(op)) {
            const subject = op.subject;
            return is<PlainSubject>(subject) && (subject.same(compareIdentity) || subject.same(compareExternal));
        }
    }
    return false;
}

function observeStorage(
    view: Observations,
    taken: mut<PairIndex>,
    ended: mut<PairIndex>,
    fields: mut<PairIndex>,
    arms: mut<PairIndex>,
): void {
    const code: borrow<Verified> = view.code;
    for (let i: uint32 = 0; i < code.useCount(); i += 1) {
        const use = code.use(new Id<ProofUse>(i));
        const place = use.subject;
        if (!is<Id<Place>>(place) || code.body.place(place).steps.count === 0) {
            continue;
        }
        if (use.action.same(useTake)) {
            recordPath(view, place, taken, arms, null);
        } else if (use.action.same(useEnd)) {
            const site = use.site;
            if (is<Id<Action>>(site)) {
                const work = code.action(site).work;
                if (is<RunEnd>(work) && code.release(work.step).construction) {
                    continue;
                }
            }
            recordPath(view, place, ended, arms, null);
        } else if (needsPlace(view, use)) {
            recordPath(view, place, fields, arms, use.action.same(usePut));
        }
    }
    for (let i: uint32 = 0; i < view.movedPlaces.count(); i += 1) {
        recordPath(view, new Id<Place>(view.movedPlaces.at(i)), taken, arms, null);
    }
    for (let id = code.nextReached(0); id !== null; id = code.nextReached(id.position + 1)) {
        const op = code.body.row(id).operation;
        if (is<Unpack>(op)) {
            const owner = code.body.slot(op.value).type;
            for (let position: uint32 = 0; position < op.parts.count; position += 1) {
                taken.insert(owner.position, position, 1);
            }
        }
    }
}

export class Selection {
    readonly facts: Facts;
    readonly unions: UnionSuppliers;
    private readonly positions: PairIndex;
    private readonly rows: List<SelectedBody>;
    private readonly frames: Frames;
    private readonly environments: Environments;

    private readonly storage: StorageObservations;

    constructor(
        program: Program,
        facts: owned<Facts>,
        bodies: owned<List<SelectedBody>>,
        storage: owned<StorageObservations>,
        unions: owned<UnionSuppliers>,
    ) {
        this.storage = move(storage);
        let positions = new PairIndex();
        for (let i: uint32 = 0; i < rowCount(bodies); i += 1) {
            const row = rowAt(bodies, i);
            const number = row.number;
            const reached = is<Host>(row.domain)
                ? number < facts.bodies.count
                    ? facts.index.body(number)
                    : facts.kernels.hostInstance(number) !== null
                : number < facts.kernels.devices.count();
            if (!reached || positions.insert(number, key(row.domain), i) !== null) {
                throw new Error("Invalid or duplicate selected body");
            }
        }
        this.positions = move(positions);
        this.frames = new Frames(program, facts.bodies);
        this.environments = new Environments(program, facts, bodies);
        this.unions = move(unions);
        this.facts = move(facts);
        this.rows = move(bodies);
    }

    independentInput(body: uint32, position: uint32): boolean {
        return this.storage.independent.lookup(body + 1, position) !== null;
    }

    fieldExtraction(type: TypeId, position: uint32): FieldExtraction {
        const taken = this.storage.taken.lookup(type.position, position) !== null;
        const ended = this.storage.ended.lookup(type.position, position) !== null;
        return new FieldExtraction(taken, ended, this.facts.outside.crosses(type));
    }

    fieldNeedsPlace(owner: TypeId, position: uint32): boolean {
        const fields: borrow<PairIndex> = this.storage.placeFields;
        return (
            this.facts.outside.crosses(owner) ||
            fields.lookup(owner.position, 0) !== null ||
            fields.lookup(owner.position, position + 1) !== null
        );
    }

    armNeedsPlace(union: TypeId, member: TypeId): boolean {
        return (
            this.facts.outside.crosses(union) || this.storage.placeArms.lookup(union.position, member.position) !== null
        );
    }

    independentField(field: Id<Field>): boolean {
        return this.storage.independent.lookup(0, field.position) !== null;
    }

    frameCircle(body: uint32): uint32 | null {
        return this.frames.circle(body);
    }

    environment(id: ClosureId): borrow<List<Input>, this> {
        return this.environments.fields(id);
    }

    constantLoanEscapes(id: ModuleConstantId): boolean {
        return this.facts.lifetimes.escapes(this.facts.loans.nodes.constant(id));
    }

    body(number: uint32, domain: Domain): borrow<SelectedBody, this> {
        const index = this.positions.lookup(number, key(domain));
        if (index === null) {
            throw new Error("Body was not selected in this domain");
        }
        return rowAt(this.rows, index);
    }
}

function recordReads(program: Program, facts: mut<Facts>, rank: uint32, body: SelectedBody): void {
    const id = body.id;
    if (!is<Id<InstanceKey>>(id) || body.canSuspend) {
        return;
    }
    const inputs = program.instance(id).signature.inputs;
    const receiver = body.signature.receiver;
    const offset: uint32 = receiver === null ? 0 : 1;
    for (let i: uint32 = 0; i < inputs.count; i += 1) {
        const ref = receiver !== null && i === 0 ? receiver : rowAt(body.signature.parameters, i - offset);
        if (body.binding(ref).storage.readOnlyInput) {
            facts.recordRead(rank, program.at(inputs, i));
        }
    }
}

function publish(program: Program, facts: owned<Facts>, stamps: mut<BodyStamps>): Selection | SelectionIssue {
    const ready = new ReadyTasks(program, facts.bodies);
    const suppliers = new Suppliers(program, facts);
    const issue = suppliers.kernels.issue;
    if (issue !== null) {
        return issue;
    }
    const fields = new TaskFields(program, facts);
    let rows = createList<SelectedBody>();
    let taken = new PairIndex();
    let ended = new PairIndex();
    let placeFields = new PairIndex();
    let placeArms = new PairIndex();
    let bindings = new PairIndex();
    for (let pass: uint32 = 0; pass < 2; pass += 1) {
        const domain: Domain = pass === 0 ? new Host() : new Device();
        const count = pass === 0 ? facts.bodies.count + facts.kernels.additionalHosts() : facts.kernels.devices.count();
        for (let rank: uint32 = 0; rank < count; rank += 1) {
            const i = pass === 0 ? facts.publicationOrder(rank) : rank;
            if (pass === 0 && i < facts.bodies.count && !facts.index.body(i)) {
                continue;
            }
            const stamp = stamps.next();
            const view = new Observations(program, facts, i, domain, stamp);
            observeStorage(view, taken, ended, placeFields, placeArms);
            if (pass === 0 && i < facts.bodies.count) {
                unionBindings(view, bindings);
            }
            const body = publishBody(view, ready, suppliers, fields, facts.storage);
            if (is<SelectionIssue>(body)) {
                return body;
            }
            if (pass === 0 && rank < facts.bodies.instances) {
                recordReads(program, facts, rank, body);
            }
            appendRow(rows, move(body));
        }
    }
    const independent = suppliers.independent(program, facts);
    const storage = new StorageObservations(
        move(independent),
        move(taken),
        move(ended),
        move(placeFields),
        move(placeArms),
    );
    const unions = new UnionSuppliers(program, facts, rows, move(bindings));
    return new Selection(program, move(facts), move(rows), move(storage), move(unions));
}

function selectedWith(
    assembly: mut<Assembly>,
    choices: List<Choice>,
    explicitFrames: boolean,
): Selection | SelectionIssue {
    const entries = entriesOf(assembly.program, choices);
    if (is<SelectionIssue>(entries)) {
        return entries;
    }
    const facts = new Facts(assembly.program, move(entries), explicitFrames);
    const issue = facts.issue;
    if (issue !== null) {
        return issue;
    }
    return publish(assembly.program, move(facts), assembly.stamps);
}

export function select(assembly: mut<Assembly>, choices: List<Choice>): Selection | SelectionIssue {
    return selectedWith(assembly, choices, false);
}

export function selectWithFrameStorage(assembly: mut<Assembly>, choices: List<Choice>): Selection | SelectionIssue {
    return selectedWith(assembly, choices, true);
}

import type { Verified } from "@core/bodies/verified";
import type { Instance } from "@core/bodies/function";
import { Id } from "@base/identity/id";
import { PairIndex } from "@base/identity/pair-index";
import { type Uint32Vector, zeros } from "@base/identity/uint32-vector";
import type { Body } from "@core/bodies/body";
import { Fillers } from "@core/bodies/fillers";
import { Call } from "@core/operations/call";
import { Bound } from "@core/operations/compute";
import type { OperationId, OperationRow } from "@core/operations/operation";
import { CallableConstant, type Constant, ScalarConstant } from "@core/storage/constant";
import type { InstanceId, InstanceKey } from "@core/storage/key";
import { ElementStep, TargetStep } from "@core/storage/place";
import type { Slot, SlotId } from "@core/storage/slot";
import { type borrow, type ImplicitlyCopyable, is, type mut, type uint32 } from "@platform/core";
import { appendRow, createList, type List, rowAt, rowCount } from "@platform/list";
import { attrCname } from "@program/rows/attributes";
import type { Program } from "@program/rows/program";
import { kindArray, kindList } from "@types/domains/domains";
import type { TypeId } from "@types/rows/type-rows";
import { concat } from "../platform/format.js";
import type { OutputOrder } from "./exports.js";
import type { HostInstances } from "./kernels.js";
import { Positions, returnedPosition } from "./position.js";
import type { TakenNames } from "./taken.js";

// One signature per collection type and pair of input positions. The actual indices belong to the call.
export class ElementForm implements ImplicitlyCopyable {
    readonly owner: TypeId;
    readonly first: uint32;
    readonly second: uint32;

    constructor(owner: TypeId, first: uint32, second: uint32) {
        this.owner = owner;
        this.first = first;
        this.second = second;
    }

    projects(position: uint32): boolean { return position === this.first || position === this.second; }
}

// A pair of projected arguments, or a returned position when no arguments change.
export class ElementVariant implements ImplicitlyCopyable {
    readonly name: string;
    readonly pair: ElementForm | null;

    constructor(name: string, pair: ElementForm | null) {
        this.name = name;
        this.pair = pair;
    }
}

class Element implements ImplicitlyCopyable {
    readonly owner: SlotId;
    readonly index: uint32;
    readonly position: uint32;
    readonly slot: SlotId;

    constructor(owner: SlotId, index: uint32, position: uint32, slot: SlotId) {
        this.owner = owner;
        this.index = index;
        this.position = position;
        this.slot = slot;
    }
}

// Only a direct element loan of the very same root. An acknowledged operation has its own semantics.
function element(program: Program, rows: Body, fillers: Fillers, call: Call, position: uint32): Element | null {
    const value = rows.taken(rows.at(call.inputs, position));
    if (!is<Id<Slot>>(value)) return null;
    const loan = fillers.loan(value);
    if (loan === null || !loan.access.mutable()) return null;
    const place = rows.place(loan.place);
    const root = place.root;
    if (!is<Id<Slot>>(root)) return null;
    const steps = place.steps;
    if (steps.count !== 1 && !(steps.count === 2 && is<TargetStep>(rows.step(rows.at(steps, 0))))) return null;
    const step = rows.step(rows.at(steps, steps.count - 1));
    if (!is<ElementStep>(step) || !is<Id<Constant>>(step.index)) return null;
    if (step.bound !== null) {
        const check = rows.row(new Id<OperationRow>(step.bound)).operation;
        if (!is<Bound>(check) || check.acknowledged) return null;
    }
    const kind = program.types.kind(rows.slot(root).type);
    if (!kind.same(kindList) && !kind.same(kindArray)) return null;
    const index = program.value(step.index);
    return is<ScalarConstant>(index) ? new Element(root, index.value.bits.low, position, value) : null;
}

// Avoid constructing a producer table in a body without any candidate calls.
function changesTwo(program: Program, item: Instance): boolean {
    const inputs = item.signature.inputs;
    let first = false;
    for (let i: uint32 = 0; i < inputs.count; i += 1) {
        if (!program.input(program.at(inputs, i)).content.mutable()) continue;
        if (first) return true;
        first = true;
    }
    return false;
}

class Pair implements ImplicitlyCopyable {
    readonly first: Element;
    readonly second: Element;
    constructor(first: Element, second: Element) {
        this.first = first;
        this.second = second;
    }
}

function pair(program: Program, rows: Body, fillers: Fillers, op: Call): Pair | null {
    let first: Element | null = null;
    let second: Element | null = null;
    for (let i: uint32 = 0; i < op.inputs.count; i += 1) {
        const value = element(program, rows, fillers, op, i);
        if (value === null) continue;
        if (first === null) first = value;
        else if (second !== null || !first.owner.same(value.owner) || first.index === value.index) return null;
        else second = value;
    }
    return first === null || second === null ? null : new Pair(first, second);
}

export class ElementCalls {
    positions: Positions;
    private forms: List<ElementVariant>;
    private calls: PairIndex;
    private loans: PairIndex;
    private variants: PairIndex;
    private regular: Uint32Vector;

    constructor(program: Program, order: OutputOrder, names: mut<TakenNames>, hosts: HostInstances) {
        this.forms = createList<ElementVariant>();
        this.positions = new Positions(program);
        this.calls = new PairIndex();
        this.loans = new PairIndex();
        this.variants = new PairIndex();
        this.regular = zeros(program.instances());
        for (let i: uint32 = 0; i < order.bodies.count(); i += 1) {
            this.visit(program, order, order.bodies.at(i), names, hosts);
        }
        if (rowCount(this.forms) === 0) return;
        for (let i: uint32 = 0; i < program.values(); i += 1) {
            const value = program.value(new Id<Constant>(i));
            if (is<CallableConstant>(value) && is<Id<InstanceKey>>(value.target)) this.regular.replace(value.target.position, 1);
        }
    }

    private visit(this: mut<ElementCalls>, program: Program, order: OutputOrder, body: uint32, names: mut<TakenNames>, hosts: HostInstances): void {
        const code: borrow<Verified> = order.selection.bodies.code(program, body);
        const rows: borrow<Body> = code.body;
        const form = order.selection.bodies.form(program, body);
        const ordinary = form.waits || form.yields || hosts.at(body, 0) !== null;
        if (form.waits || form.yields) this.positions.collect(program, body, code);
        let fillers: Fillers | null = null;
        for (let op = code.nextReached(0); op !== null; op = code.nextReached(op.position + 1)) {
            const call = rows.row(op).operation;
            if (!is<Call>(call) || !is<Id<InstanceKey>>(call.target)) continue;
            const target = call.target;
            const item: borrow<Instance> = program.instance(target);
            if (this.positions.holder(body, op) !== null) {
                const index = this.positionForm(program, target, names);
                this.calls.insert(body, op.position, index);
                // The call installs the saved position directly, outside the nested expression stack.
                if (call.result !== null) this.loans.insert(body, call.result.position, index);
                if (order.selection.index.entry(target) || program.attributes.find(item.origin, attrCname) !== null) this.regular.replace(target.position, 1);
                continue;
            }
            if (ordinary || call.inputs.count < 2 || item.application.owner !== null || item.form.waits || item.form.yields ||
                !item.signature.content.owned() || !changesTwo(program, item) || hosts.at(target.position, 0) !== null ||
                program.attributes.find(item.origin, attrCname) !== null) {
                this.regular.replace(target.position, 1);
                continue;
            }
            if (fillers === null) fillers = new Fillers(rows);
            const both = pair(program, rows, fillers, call);
            if (both === null || order.selection.index.entry(target)) this.regular.replace(target.position, 1);
            if (both === null) continue;
            const type = rows.slot(both.first.owner).type;
            const index = this.intern(program, target, type, both, names);
            this.calls.insert(body, op.position, index);
            this.loans.insert(body, both.first.slot.position, index);
            this.loans.insert(body, both.second.slot.position, index);
        }
    }

    // The ordinary form keeps the ordinary call, even if the same body also forwards a position.
    private positionForm(this: mut<ElementCalls>, program: Program, target: InstanceId, names: mut<TakenNames>): uint32 {
        const known = this.at(target, 0);
        if (known !== null) return known;
        const item: borrow<Instance> = program.instance(target);
        const name = names.free(item.module.position, concat(item.name, "_position"));
        const index = rowCount(this.forms);
        appendRow(this.forms, new ElementVariant(name, null));
        this.variants.insert(target.position, 0, index);
        const code: borrow<Verified> = item.code;
        for (let id = code.nextReached(0); id !== null; id = code.nextReached(id.position + 1)) {
            const path = returnedPosition(code, id);
            if (path === null || path.forward === null) continue;
            const call = code.body.row(path.forward).operation;
            if (is<Call>(call) && is<Id<InstanceKey>>(call.target)) this.positionForm(program, call.target, names);
        }
        return index;
    }

    private intern(this: mut<ElementCalls>, program: Program, target: InstanceId, type: TypeId, pair: Pair, names: mut<TakenNames>): uint32 {
        const first = pair.first.position;
        const second = pair.second.position;
        for (let i: uint32 = 0; ; i += 1) {
            const found = this.at(target, i);
            if (found === null) {
                const item: borrow<Instance> = program.instance(target);
                const name = names.free(item.module.position, concat(item.name, "_elements"));
                const next = rowCount(this.forms);
                appendRow<ElementVariant>(this.forms, new ElementVariant(name, new ElementForm(type, first, second)));
                this.variants.insert(target.position, i, next);
                return next;
            }
            const form = this.form(found).pair;
            if (form !== null && form.first === first && form.second === second && form.owner.same(type)) return found;
        }
    }

    ordinary(id: InstanceId): boolean { return this.regular.at(id.position) !== 0 || this.at(id, 0) === null; }
    count(): uint32 { return rowCount(this.forms); }
    form(index: uint32): ElementVariant { return rowAt(this.forms, index); }
    at(id: InstanceId, i: uint32): uint32 | null { return this.variants.lookup(id.position, i); }
    selected(body: uint32, op: OperationId): uint32 | null { return this.calls.lookup(body, op.position); }
    loan(body: uint32, slot: SlotId): boolean { return this.loans.lookup(body, slot.position) !== null; }
}

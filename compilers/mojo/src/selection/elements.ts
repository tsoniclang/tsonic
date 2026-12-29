import type { Verified } from "@core/bodies/verified";
import type { Instance } from "@core/bodies/function";
import { Id } from "@base/identity/id";
import { Graph } from "@base/order/graph";
import { PairIndex } from "@base/identity/pair-index";
import { type Uint32Vector, zeros } from "@base/identity/uint32-vector";
import type { Body } from "@core/bodies/body";
import { Fillers } from "@core/bodies/fillers";
import { listLen, ListAction, MachineTarget, Resize } from "@core/operations/machine";
import { Call, ValueTarget } from "@core/operations/call";
import { Borrow, Pin, Write } from "@core/operations/transfer";
import { Bound } from "@core/operations/compute";
import type { OperationId, OperationRow } from "@core/operations/operation";
import { CallableConstant, type Constant, ScalarConstant } from "@core/storage/constant";
import { Unpack } from "@core/operations/parts";
import type { DeliveryKey, InstanceId, InstanceKey } from "@core/storage/key";
import { ElementStep, TargetStep } from "@core/storage/place";
import { InputSlot, isLocal, isTemporary, type Slot, type SlotId } from "@core/storage/slot";
import { type borrow, type ImplicitlyCopyable, is, move, type mut, type uint32 } from "@platform/core";
import { appendRow, createList, type List, rowAt, rowCount } from "@platform/list";
import { attrCname } from "@program/rows/attributes";
import { jointActivation } from "@program/targets/control/storage";
import type { Program } from "@program/rows/program";
import type { Selection } from "@program/targets/selection/selection";
import { kindArray, kindBoolean, kindList, kindVoid } from "@types/domains/domains";
import type { TypeId } from "@types/rows/type-rows";
import { concat } from "../platform/format.js";
import type { OutputOrder } from "./exports.js";
import type { HostInstances } from "./kernels.js";
import { Positions } from "./position.js";
import { returnedPosition } from "./paths.js";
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

    projects(position: uint32): boolean {
        return position === this.first || position === this.second;
    }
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
    if (!is<Id<Slot>>(value)) {
        return null;
    }
    const loan = fillers.loan(value);
    if (loan === null || !loan.access.mutable()) {
        return null;
    }
    const place = rows.place(loan.place);
    const root = place.root;
    if (!is<Id<Slot>>(root)) {
        return null;
    }
    const steps = place.steps;
    if (steps.count !== 1 && !(steps.count === 2 && is<TargetStep>(rows.step(rows.at(steps, 0))))) {
        return null;
    }
    const step = rows.step(rows.at(steps, steps.count - 1));
    if (!is<ElementStep>(step)) {
        return null;
    }
    let key = step.index;
    if (is<Id<Slot>>(key)) {
        if (!isTemporary(rows.slot(key))) {
            return null;
        }
        const by = fillers.source(key);
        if (by === null) {
            return null;
        }
        const write = rows.row(by).operation;
        if (!is<Write>(write) || !is<Id<Constant>>(write.value)) {
            return null;
        }
        key = write.value;
    }
    if (step.bound !== null) {
        const check = rows.row(new Id<OperationRow>(step.bound)).operation;
        if (!is<Bound>(check) || check.acknowledged) {
            return null;
        }
    }
    const kind = program.types.kind(rows.slot(root).type);
    if (!kind.same(kindList) && !kind.same(kindArray)) {
        return null;
    }
    const index = program.value(key);
    return is<ScalarConstant>(index) ? new Element(root, index.value.bits.word3, position, value) : null;
}

// Avoid constructing a producer table in a body without any candidate calls.
function changesTwo(program: Program, item: Instance): boolean {
    const inputs = item.signature.inputs;
    let first = false;
    for (let i: uint32 = 0; i < inputs.count; i += 1) {
        if (!program.input(program.at(inputs, i)).content.mutable()) {
            continue;
        }
        if (first) {
            return true;
        }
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
        if (value === null) {
            continue;
        }
        if (first === null) {
            first = value;
        } else if (second !== null || !first.owner.same(value.owner) || first.index === value.index) {
            return null;
        } else {
            second = value;
        }
    }
    return first === null || second === null ? null : new Pair(first, second);
}

function directPair(program: Program, rows: Body, fillers: Fillers, call: Call, item: Instance): Pair | null {
    const both = pair(program, rows, fillers, call);
    if (both === null || !item.signature.receiver) {
        return both;
    }
    const self = rows.taken(rows.at(call.inputs, 0));
    if (!is<Id<Slot>>(self)) {
        return null;
    }
    const loan = fillers.lent(self);
    const root = loan === null ? self : rows.place(loan.place).root;
    if (!is<Id<Slot>>(root) || root.same(both.first.owner)) {
        return null;
    }
    return both;
}

// An ordinary checked subscript first reads the list length. That temporary is
// consumed by Len before the bound and never lends any element.
function lengthRead(selection: Selection, body: uint32, code: Verified, id: OperationId, op: Borrow): boolean {
    if (!op.access.read() || !isTemporary(code.body.slot(op.result))) {
        return false;
    }
    const next = code.nextReached(id.position + 1);
    if (next === null) {
        return false;
    }
    const call = code.body.row(next).operation;
    if (!is<Call>(call)) {
        return false;
    }
    const target = selection.index.target(body, next, call);
    if (!is<MachineTarget>(target)) {
        return false;
    }
    const action = target.operation;
    if (!is<ListAction>(action) || is<Resize>(action.action) || !action.action.same(listLen)) {
        return false;
    }
    const input = code.body.taken(code.body.at(call.inputs, 0));
    return is<Id<Slot>>(input) && input.same(op.result);
}

// §14.1. Swapping with the last position can affect a third element. Count even a
// read loan, and pins of elements. A pin of the list itself protects its identity.
function claims(selection: Selection, body: uint32, code: Verified): Uint32Vector {
    const rows: borrow<Body> = code.body;
    let counts = zeros(rows.slotCount());
    for (let id = code.nextReached(0); id !== null; id = code.nextReached(id.position + 1)) {
        const op = rows.row(id).operation;
        const selected = is<Pin>(op) ? op.place : is<Borrow>(op) ? op.place : null;
        if (selected === null) {
            continue;
        }
        const place = rows.place(selected);
        const root = place.root;
        if (!is<Id<Slot>>(root)) {
            continue;
        }
        const whole =
            place.steps.count === 0 || (place.steps.count === 1 && is<TargetStep>(rows.step(rows.at(place.steps, 0))));
        if (whole && (is<Pin>(op) || (is<Borrow>(op) && lengthRead(selection, body, code, id, op)))) {
            continue;
        }
        const count = counts.at(root.position);
        counts.replace(root.position, count + 1);
    }
    return move(counts);
}

function temporaryPair(program: Program, rows: Body, target: ValueTarget, both: Pair, counts: Uint32Vector): boolean {
    const root = both.first.owner;
    if (counts.at(root.position) !== 2) {
        return false;
    }
    const owner = rows.slot(root);
    if (!program.types.kind(owner.type).same(kindList)) {
        return false;
    }
    if (!(is<InputSlot>(owner.role) && owner.content.mutable()) && !(isLocal(owner) && owner.content.owned())) {
        return false;
    }
    const callee = target.callee;
    if (!is<Id<Slot>>(callee)) {
        return false;
    }
    const type = rows.slot(callee).type;
    if (!program.types.parameterAccess(type, 0).mutable() || !program.types.parameterAccess(type, 1).mutable()) {
        return false;
    }
    if (!program.types.resultBinding(type).access.value()) {
        return false;
    }
    const result = program.types.kind(program.types.resultType(type));
    return result.numeric() || result.same(kindBoolean) || result.same(kindVoid);
}

// Direct calls alone do not account for addresses taken by constants and deliveries.
export function separate(program: Program): Uint32Vector {
    let blocked = zeros(program.instances());
    for (let i: uint32 = 0; i < program.values(); i += 1) {
        const value = program.value(new Id<Constant>(i));
        if (is<CallableConstant>(value) && is<Id<InstanceKey>>(value.target)) {
            blocked.replace(value.target.position, 1);
        }
    }
    for (let i: uint32 = 0; i < program.deliveries(); i += 1) {
        const functions = program.delivery(new Id<DeliveryKey>(i)).functions;
        for (let k: uint32 = 0; k < functions.count; k += 1) {
            blocked.replace(program.at(functions, k).position, 1);
        }
    }
    return move(blocked);
}

export class ElementCalls {
    positions: Positions;
    private forms: List<ElementVariant>;
    private calls: PairIndex;
    private loans: PairIndex;
    private indirect: PairIndex;
    private variants: PairIndex;
    private forwarded: PairIndex;
    private regular: Uint32Vector;
    private unpacked: Uint32Vector;

    constructor(program: Program, order: OutputOrder, names: mut<TakenNames>, hosts: HostInstances) {
        this.forms = createList<ElementVariant>();
        this.positions = new Positions(program);
        this.calls = new PairIndex();
        this.loans = new PairIndex();
        this.indirect = new PairIndex();
        this.variants = new PairIndex();
        this.regular = separate(program);
        this.forwarded = new PairIndex();
        this.unpacked = zeros(program.types.count());
        // Identify complete producer chains first, independent of body order.
        for (let i: uint32 = 0; i < order.bodies.count(); i += 1) {
            const body = order.bodies.at(i);
            const form = order.selection.bodies.form(program, body);
            if (!form.waits && !form.yields) {
                continue;
            }
            const code: borrow<Verified> = order.selection.bodies.code(program, body);
            this.positions.collect(program, order.selection, body, code);
            for (let op = code.nextReached(0); op !== null; op = code.nextReached(op.position + 1)) {
                if (this.positions.holder(body, op) === null) {
                    continue;
                }
                const call = code.body.row(op).operation;
                const target = is<Call>(call) ? order.selection.index.target(body, op, call) : null;
                if (is<Id<InstanceKey>>(target)) {
                    this.positionForm(program, order.selection, target, names);
                }
            }
        }
        this.visit(program, order, names, hosts);
    }

    unpacks(type: TypeId): boolean {
        return this.unpacked.at(type.position) !== 0;
    }

    private visit(
        this: mut<ElementCalls>,
        program: Program,
        order: OutputOrder,
        names: mut<TakenNames>,
        hosts: HostInstances,
    ): void {
        let dependencies = new Graph(program.instances());
        for (let step: uint32 = 0; step < order.bodies.count(); step += 1) {
            const body = order.bodies.at(step);
            const code: borrow<Verified> = order.selection.bodies.code(program, body);
            const rows: borrow<Body> = code.body;
            const form = order.selection.bodies.form(program, body);
            const ordinary = form.waits || form.yields || hosts.at(body, 0) !== null;

            let fillers: Fillers | null = null;
            let counts: Uint32Vector | null = null;
            for (let op = code.nextReached(0); op !== null; op = code.nextReached(op.position + 1)) {
                const call = rows.row(op).operation;
                if (is<Unpack>(call)) {
                    this.unpacked.replace(rows.slot(call.value).type.position, 1);
                }
                if (!is<Call>(call)) {
                    continue;
                }
                const target = order.selection.index.target(body, op, call);
                if (is<ValueTarget>(target) && target.known === null && !ordinary && call.inputs.count === 2) {
                    if (fillers === null) {
                        fillers = new Fillers(rows);
                    }
                    const change = pair(program, rows, fillers, call);
                    if (change === null) {
                        continue;
                    }
                    if (counts === null) {
                        counts = claims(order.selection, body, code);
                    }
                    if (!temporaryPair(program, rows, target, change, counts)) {
                        continue;
                    }
                    this.indirect.insert(body, op.position, 1);
                    this.loans.insert(body, change.first.slot.position, 1);
                    this.loans.insert(body, change.second.slot.position, 1);
                    continue;
                }
                if (!is<Id<InstanceKey>>(target)) {
                    continue;
                }
                const item: borrow<Instance> = program.instance(target);
                if (
                    order.selection.index.entry(target) ||
                    program.attributes.find(item.origin, attrCname) !== null ||
                    hosts.at(target.position, 0) !== null
                ) {
                    this.regular.replace(target.position, 1);
                }
                if (this.forwarded.lookup(body, op.position) !== null) {
                    dependencies.connect(body, target.position);
                    continue;
                }
                if (this.positions.holder(body, op) !== null) {
                    const index = this.positionForm(program, order.selection, target, names);
                    this.calls.insert(body, op.position, index);
                    // The call installs the saved position directly, outside the nested expression stack.
                    if (call.result !== null) {
                        this.loans.insert(body, call.result.position, index);
                    }
                    continue;
                }
                if (
                    ordinary ||
                    call.inputs.count < 2 ||
                    item.form.receiver !== null ||
                    item.form.waits ||
                    item.form.yields ||
                    !item.signature.content.owned() ||
                    !changesTwo(program, item) ||
                    hosts.at(target.position, 0) !== null ||
                    program.attributes.find(item.origin, attrCname) !== null
                ) {
                    this.regular.replace(target.position, 1);
                    continue;
                }
                if (fillers === null) {
                    fillers = new Fillers(rows);
                }
                const both = directPair(program, rows, fillers, call, item);
                if (
                    both !== null &&
                    rows.slot(both.first.owner).content.owned() &&
                    !jointActivation(code, fillers, op, both.first.position, both.second.position)
                ) {
                    this.regular.replace(target.position, 1);
                    continue;
                }
                if (both === null || order.selection.index.entry(target)) {
                    this.regular.replace(target.position, 1);
                }
                if (both === null) {
                    continue;
                }
                const type = rows.slot(both.first.owner).type;
                const index = this.intern(program, target, type, both, names);
                this.calls.insert(body, op.position, index);
                this.loans.insert(body, both.first.slot.position, index);
                this.loans.insert(body, both.second.slot.position, index);
            }
        }
        dependencies.spread(this.regular);
    }

    // The ordinary form keeps the ordinary call, even if the same body also forwards a position.
    private positionForm(
        this: mut<ElementCalls>,
        program: Program,
        selection: Selection,
        target: InstanceId,
        names: mut<TakenNames>,
    ): uint32 {
        const known = this.at(target, 0);
        if (known !== null) {
            return known;
        }
        const item: borrow<Instance> = program.instance(target);
        const name = names.free(item.module.position, concat(item.name, "_position"));
        const index = rowCount(this.forms);
        appendRow(this.forms, new ElementVariant(name, null));
        this.variants.insert(target.position, 0, index);
        const code: borrow<Verified> = item.code;
        for (let id = code.nextReached(0); id !== null; id = code.nextReached(id.position + 1)) {
            const path = returnedPosition(selection, selection.bodies.instance(target), code, id);
            if (path === null || path.forward === null) {
                continue;
            }
            if (this.forwarded.lookup(target.position, path.grant.position) === null) {
                this.forwarded.insert(target.position, path.grant.position, 1);
            }
            const callee = path.callee;
            if (callee !== null) {
                this.positionForm(program, selection, callee, names);
            }
        }
        return index;
    }

    private intern(
        this: mut<ElementCalls>,
        program: Program,
        target: InstanceId,
        type: TypeId,
        pair: Pair,
        names: mut<TakenNames>,
    ): uint32 {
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
            if (form !== null && form.first === first && form.second === second && form.owner.same(type)) {
                return found;
            }
        }
    }

    ordinary(id: InstanceId): boolean {
        return this.regular.at(id.position) !== 0 || this.at(id, 0) === null;
    }
    count(): uint32 {
        return rowCount(this.forms);
    }
    form(index: uint32): ElementVariant {
        return rowAt(this.forms, index);
    }
    at(id: InstanceId, i: uint32): uint32 | null {
        return this.variants.lookup(id.position, i);
    }
    selected(body: uint32, op: OperationId): uint32 | null {
        return this.calls.lookup(body, op.position);
    }
    hasLoans(): boolean {
        return this.loans.count() !== 0;
    }
    split(body: uint32, op: OperationId): boolean {
        return this.indirect.lookup(body, op.position) !== null;
    }
    loan(body: uint32, slot: SlotId): boolean {
        return this.loans.lookup(body, slot.position) !== null;
    }
}

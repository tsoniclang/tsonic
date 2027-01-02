import { PairIndex } from "../../../base/identity/pair-index.js";
import { Id } from "../../../base/identity/id.js";
import { Uint32Vector, zeros } from "../../../base/identity/uint32-vector.js";
import { Graph } from "../../../base/order/graph.js";
import type { Body } from "../../../core/bodies/body.js";
import type { Frame } from "../../../core/bodies/release.js";
import { usePut, type Verified } from "../../../core/bodies/verified.js";
import { ArrayBuild, ArrayFill, InterfaceBuild } from "../../../core/operations/build.js";
import { Call, externalOfTarget, SlotTarget, ValueTarget } from "../../../core/operations/call.js";
import { Advance, Element } from "../../../core/operations/control.js";
import type { OperationId } from "../../../core/operations/operation.js";
import { Borrow, Copy, Move, Pin, Unpin, Write } from "../../../core/operations/transfer.js";
import { CallableConstant, storedType } from "../../../core/storage/constant.js";
import { type ExternalId, ExternalKey, type InstanceKey } from "../../../core/storage/key.js";
import type { Field } from "../../../core/storage/layout.js";
import { ElementStep, type Place, type PlaceId, TargetStep, type Taken } from "../../../core/storage/place.js";
import {
    CaptureSlot,
    InputSlot,
    isLocal,
    isLoop,
    isResult,
    isTemporary,
    type Slot,
} from "../../../core/storage/slot.js";
import {
    type borrow,
    type ImplicitlyCopyable,
    is,
    move,
    type mut,
    type owned,
    type uint32,
} from "../../../platform/core.js";
import {
    listAppend,
    listAppendOwned,
    listClear,
    listInsert,
    listLen,
    ListAction,
    MachineTarget,
    ReplaceValue,
    slicePart,
    listPop,
    listPush,
    listRemove,
    listReserve,
    Resize,
    SliceAction,
    listSwap,
} from "../../../core/operations/machine.js";
import { rolePointerAddress } from "../../../source/facts.js";
import {
    kindArray,
    kindBoolean,
    kindCallable,
    kindChar,
    kindList,
    kindSlice,
    kindString,
} from "../../../types/domains/domains.js";
import type { ResultBinding } from "../../../types/rows/origins.js";
import type { TypeId, TypeRow } from "../../../types/rows/type-rows.js";
import { valueType } from "./dispatch.js";
import { LentPart, LentPlace, SameLoan } from "../../loans/table.js";
import type { LoanFlow, LoanScope } from "../../loans/flow.js";
import type { LoanNodes } from "../../loans/nodes.js";
import type { Program } from "../../rows/program.js";
import type { Dispatch } from "./dispatch.js";

// Part 24 §3. Only a proved list position can have an empty set of needs.
const list: uint32 = 1;
const unknown: uint32 = 2;
const lengthChange: uint32 = 4;
const capacity: uint32 = 8;
const removal: uint32 = 16;
const readProjection: uint32 = 32;
const changeProjection: uint32 = 64;

export class StorageScope {
    readonly scope: borrow<LoanScope, scope>;
    readonly loans: borrow<LoanFlow, loans>;
    readonly dispatch: borrow<Dispatch, dispatch>;

    constructor(scope: LoanScope, loans: LoanFlow, dispatch: Dispatch) {
        this.scope = scope;
        this.loans = loans;
        this.dispatch = dispatch;
    }
}

export class StorageNeeds implements ImplicitlyCopyable {
    // The storage of all bindings with this number has one representation.
    readonly group: uint32;
    readonly lengthChange: boolean;
    readonly capacity: boolean;
    readonly removal: boolean;
    readonly readProjection: boolean;
    readonly changeProjection: boolean;

    readonly readInput: boolean;

    private readonly bits: uint32;
    constructor(group: uint32, bits: uint32, readInput: boolean) {
        this.bits = bits;
        this.group = group;
        this.readInput = readInput;
        this.lengthChange = (bits & lengthChange) !== 0;
        this.capacity = (bits & capacity) !== 0;
        this.removal = (bits & removal) !== 0;
        this.readProjection = (bits & readProjection) !== 0;
        this.changeProjection = (bits & changeProjection) !== 0;
    }
    join(other: StorageNeeds): StorageNeeds {
        return new StorageNeeds(this.group, this.bits | other.bits, this.readInput || other.readInput);
    }
}

const needsBacking: uint32 = 1;
const needsAddress: uint32 = 2;
const replacesWhole: uint32 = 4;
const storesLoan: uint32 = 8;
const lendsToInterface: uint32 = 16;
const lastingPlace: uint32 = 32;

export class LoanNeeds implements ImplicitlyCopyable {
    readonly stored: boolean;
    readonly interfaceLoan: boolean;

    readonly node: uint32;
    private readonly bits: uint32;
    constructor(bits: uint32, node: uint32) {
        this.bits = bits;
        this.node = node;
        this.stored = (bits & storesLoan) !== 0;
        this.interfaceLoan = (bits & lendsToInterface) !== 0;
    }
    join(other: LoanNeeds): LoanNeeds {
        return new LoanNeeds(this.bits | other.bits, this.node);
    }
}

export class StorageUses {
    private readonly groups: Uint32Vector;
    private readonly marks: Uint32Vector;

    private readonly readInputs: PairIndex;
    private readonly locations: Uint32Vector;

    constructor(
        groups: owned<Uint32Vector>,
        marks: owned<Uint32Vector>,
        readInputs: owned<PairIndex>,
        locations: owned<Uint32Vector>,
    ) {
        this.groups = move(groups);
        this.marks = move(marks);
        this.readInputs = move(readInputs);
        this.locations = move(locations);
    }

    needs(body: uint32, node: uint32): StorageNeeds | null {
        const group = this.groups.at(node);
        const bits = this.marks.at(group);
        return (bits & (list | unknown)) === list
            ? new StorageNeeds(group, bits, this.readInputs.lookup(body, group) !== null)
            : null;
    }

    sameGroup(left: uint32, right: uint32): boolean {
        return this.groups.at(left) === this.groups.at(right);
    }

    replaces(node: uint32): boolean {
        return (this.locations.at(node) & replacesWhole) !== 0;
    }

    requiresAddress(node: uint32): boolean {
        return (this.locations.at(node) & needsAddress) !== 0;
    }

    loans(node: uint32): LoanNeeds {
        return new LoanNeeds(this.locations.at(node), node);
    }

    requiresPlace(node: uint32): boolean {
        return (this.locations.at(node) & (lastingPlace | storesLoan | needsAddress | lendsToInterface)) !== 0;
    }

    requiresBacking(node: uint32): boolean {
        return (this.locations.at(node) & needsBacking) !== 0;
    }
}

// A view has a one-way link to the actual. Whole owners must agree even
// when different writes or different callers supply the same position.
class Groups {
    private parents: mut<Uint32Vector, parents>;
    private marks: mut<Uint32Vector, marks>;

    constructor(parents: mut<Uint32Vector>, marks: mut<Uint32Vector>) {
        const count = parents.count();
        this.parents = parents;
        this.marks = marks;
        for (let i: uint32 = 0; i < count; i += 1) {
            this.parents.replace(i, i);
        }
    }

    private root(this: mut<Groups>, node: uint32): uint32 {
        let current = node;
        while (current !== this.parents.at(current)) {
            const next = this.parents.at(this.parents.at(current));
            this.parents.replace(current, next);
            current = next;
        }
        return current;
    }

    join(this: mut<Groups>, a: uint32, b: uint32): void {
        const left = this.root(a);
        const right = this.root(b);
        if (left < right) {
            this.parents.replace(right, left);
        } else if (left > right) {
            this.parents.replace(left, right);
        }
    }

    mark(this: mut<Groups>, node: uint32, bits: uint32): void {
        const value = this.marks.at(node) | bits;
        this.marks.replace(node, value);
    }

    close(this: mut<Groups>, loans: LoanFlow): void {
        const count = this.parents.count();
        for (let i: uint32 = 0; i < count; i += 1) {
            const root = this.root(i);
            this.parents.replace(i, root);
            const bits = this.marks.at(i);
            this.mark(root, bits);
        }
        // Reuse the checked loan links, reversed between groups. A saved
        // projection invalidates the owner even across several reborrows.
        let links = new Graph(count);
        let pending = new Uint32Vector(0xffff_ffff);
        for (let i: uint32 = 0; i < loans.edgeCount(); i += 1) {
            const edge = loans.edge(i);
            const from = this.parents.at(edge.from);
            const to = this.parents.at(edge.to);
            if (from === to) {
                continue;
            }
            if (edge.to >= loans.nodes.outside || edge.from >= loans.nodes.outside) {
                this.mark(from, unknown);
                this.mark(to, unknown);
            } else {
                links.connect(to, from);
            }
        }
        for (let i: uint32 = 0; i < count; i += 1) {
            if (links.first(i) !== 0 && this.marks.at(i) !== 0) {
                pending.append(i);
            }
        }
        while (pending.count() !== 0) {
            const group = pending.pop();
            for (let edge = links.first(group); edge !== 0; edge = links.next(edge)) {
                const actual = links.target(edge);
                const before = this.marks.at(actual);
                const bits = this.marks.at(group);
                this.mark(actual, (before & list) === 0 ? bits & unknown : bits);
                if (before !== this.marks.at(actual)) {
                    pending.append(actual);
                }
            }
        }
    }
}

function receiver(target: MachineTarget): uint32 {
    const op = target.operation;
    if (is<SliceAction>(op)) {
        return slicePart.same(op.action) ? readProjection : changeProjection;
    }
    if (!is<ListAction>(op)) {
        return unknown;
    }
    const action = op.action;
    if (listLen.same(action) || listSwap.same(action)) {
        return 0;
    }
    if (listReserve.same(action)) {
        return capacity;
    }
    if (listPush.same(action) || listInsert.same(action)) {
        return lengthChange;
    }
    if (listAppend.same(action) || listAppendOwned.same(action)) {
        return lengthChange | capacity;
    }
    if (listPop.same(action) || listRemove.same(action) || listClear.same(action) || is<Resize>(action)) {
        return lengthChange | removal;
    }
    return unknown;
}

function replacesArgument(program: Program, external: ExternalId, position: uint32): boolean {
    const input = program.external(external).rules.input(position);
    return input.normal.whole() || input.failure.whole();
}

// A value returned by an external supplier may keep an actual in
// one of its fields. Returning the loan itself is a transfer instead.
function storedInput(binding: ResultBinding, receiver: boolean, row: uint32): uint32 | null {
    const origin = binding.at(row);
    if (!binding.access.value() || origin.carried || origin.access.value()) {
        return null;
    }
    const parameter = origin.parameter;
    return parameter === null ? 0 : receiver ? parameter + 1 : parameter;
}

function keyedScalar(program: Program, type: TypeId): boolean {
    const kind = program.types.kind(type);
    return kind.numeric() || kind.same(kindBoolean) || kind.same(kindChar) || kind.same(kindString);
}

// A keyed scalar field has one representation for every instance.
// Even a read-only use must retain the actual location.
function keyed(program: Program, type: TypeId): uint32 {
    return keyedScalar(program, type) ? storesLoan | needsAddress : storesLoan;
}

function storedOrigins(program: Program, type: TypeId, nodes: LoanNodes, stored: mut<Uint32Vector>): void {
    const binding = program.types.resultBinding(type);
    for (let i: uint32 = 0; i < binding.count(); i += 1) {
        const position = storedInput(binding, false, i);
        if (position !== null) {
            stored.replace(
                nodes.functionInput(type, position),
                keyed(program, program.types.parameterType(type, position)),
            );
        }
    }
}

// Outside is a shared sink. Keep each effect on the callable input.
function boundaryEffects(program: Program, selected: StorageScope, stored: mut<Uint32Vector>): Uint32Vector {
    const nodes: borrow<LoanNodes> = selected.loans.nodes;
    let writes = zeros(nodes.count());
    for (let i: uint32 = 0; i < program.types.count(); i += 1) {
        const type = new Id<TypeRow>(i);
        if (
            !selected.scope.outside.gives(type) ||
            program.types.open(type) ||
            !program.types.kind(type).same(kindCallable)
        ) {
            continue;
        }
        storedOrigins(program, type, nodes, stored);
        for (let j: uint32 = 0; j < program.types.parameterCount(type); j += 1) {
            const input = program.types.input(type, j);
            if (input.access.mutable() && !program.types.kind(input.type).same(kindSlice)) {
                writes.replace(nodes.functionInput(type, j), 1);
            }
        }
    }
    for (let i: uint32 = 0; i < selected.scope.index.constantCount(); i += 1) {
        const id = selected.scope.index.constantAt(i);
        const value = program.value(id);
        if (is<CallableConstant>(value) && is<Id<ExternalKey>>(value.target)) {
            storedOrigins(program, value.type, nodes, stored);
            for (let j: uint32 = 0; j < program.types.parameterCount(value.type); j += 1) {
                if (replacesArgument(program, value.target, j)) {
                    writes.replace(nodes.functionInput(value.type, j), 1);
                }
            }
        }
    }
    if (selected.dispatch.callableCount() !== 0) {
        let links = new Graph(nodes.count());
        for (let i: uint32 = 0; i < selected.dispatch.callableCount(); i += 1) {
            const from = selected.dispatch.supplierType(i);
            const to = selected.dispatch.seenType(i);
            for (let j: uint32 = 0; j < program.types.parameterCount(to); j += 1) {
                links.connect(nodes.functionInput(from, j), nodes.functionInput(to, j));
            }
        }
        links.spread(writes);
        links.spread(stored);
    }
    return move(writes);
}

const onReplacement: uint32 = 1;
const byLocation: uint32 = 2;

// Storage may follow a projection. Address and whole replacement
// concern only the referent itself.
class Referents {
    private address: Uint32Vector;
    replaced: Uint32Vector;
    stored: Uint32Vector;
    interfaces: Uint32Vector;

    readonly boundary: Uint32Vector;

    constructor(program: Program, selected: StorageScope) {
        const loans: borrow<LoanFlow> = selected.loans;
        const count = loans.nodes.count();
        let stored = zeros(count);
        this.boundary = boundaryEffects(program, selected, stored);
        this.stored = move(stored);
        let replaced = zeros(count);
        for (let i: uint32 = 0; i < count; i += 1) {
            if (loans.replaced(i)) {
                replaced.replace(i, 1);
            }
        }
        this.address = zeros(count);
        this.interfaces = zeros(count);
        this.replaced = move(replaced);
    }

    // A later direct use cannot cancel an existing location requirement.
    requireAddress(this: mut<Referents>, node: uint32, fixed: boolean): void {
        if (fixed || this.address.at(node) === 0) {
            this.address.replace(node, fixed ? byLocation : onReplacement);
        }
    }

    close(this: mut<Referents>, loans: LoanFlow, program: Program): void {
        let stops = zeros(loans.edgeCount());
        let outside = zeros(loans.edgeCount());
        for (let i: uint32 = 0; i < loans.edgeCount(); i += 1) {
            const edge = loans.edge(i);
            const relation = edge.relation;
            if (edge.to === loans.nodes.outside || edge.from === loans.nodes.outside) {
                outside.replace(i, 1);
                stops.replace(i, 1);
            } else if (is<LentPart>(relation) || (is<LentPlace>(relation) && !relation.whole)) {
                stops.replace(i, 1);
            }
        }
        // First find every whole replacement. Only a loan crossing a
        // boundary needs an address for that replacement. A write inside
        // a capturing closure can use its shared home directly.
        loans.towardsOrigins(this.replaced, stops);
        for (let i: uint32 = 0; i < program.rows.fields.count(); i += 1) {
            const id = new Id<Field>(i);
            const field = program.rows.fields.at(id);
            if (!field.content.owned()) {
                this.stored.replace(loans.nodes.field(id), keyed(program, field.type));
            }
        }
        for (let i: uint32 = 0; i < this.address.count(); i += 1) {
            const access = this.address.at(i);
            const fixed = access === byLocation || (this.stored.at(i) & needsAddress) !== 0;
            const write = access === onReplacement && this.replaced.at(i) !== 0;
            this.address.replace(i, fixed || write ? 1 : 0);
        }
        loans.towardsOrigins(this.stored, outside);
        loans.towardsOrigins(this.interfaces, outside);
        loans.towardsOrigins(this.address, stops);
    }

    needs(node: uint32): uint32 {
        const address: uint32 = this.address.at(node) === 0 ? 0 : needsAddress;
        const stored: uint32 = this.stored.at(node) === 0 ? 0 : storesLoan;
        const replaced: uint32 = this.replaced.at(node) === 0 ? 0 : replacesWhole;
        const lent: uint32 = this.interfaces.at(node) === 0 ? 0 : lendsToInterface;
        return address | stored | replaced | lent;
    }
}

class Lists {
    private readonly program: borrow<Program, program>;
    private readonly selected: borrow<StorageScope, selected>;
    private readonly number: uint32;
    private readonly code: borrow<Verified, program>;

    constructor(program: Program, selected: StorageScope, number: uint32) {
        this.program = program;
        this.selected = selected;
        this.number = number;
        this.code = selected.scope.bodies.code(program, number);
    }

    private node(slot: Taken): uint32 | null {
        if (!is<Id<Slot>>(slot) || !this.program.types.kind(this.code.body.slot(slot).type).same(kindList)) {
            return null;
        }
        return this.selected.loans.nodes.slot(this.number, slot);
    }

    private root(place: PlaceId): uint32 | null {
        const root = this.code.body.place(place).root;
        return is<Id<Slot>>(root) ? this.node(root) : null;
    }

    private transfer(groups: mut<Groups>, place: PlaceId, value: Taken, change: boolean): void {
        const node = this.root(place);
        const other = this.node(value);
        if (node === null) {
            if (other !== null) {
                groups.mark(other, unknown);
            }
            return;
        }
        const path = this.code.body.place(place).steps;
        let first: uint32 = 0;
        if (path.count !== 0 && is<TargetStep>(this.code.body.step(this.code.body.at(path, 0)))) {
            first = 1;
        }
        if (first === path.count && other !== null) {
            groups.join(node, other);
            return;
        }
        if (other !== null) {
            groups.mark(other, unknown);
        }
        if (first === path.count || !is<ElementStep>(this.code.body.step(this.code.body.at(path, first)))) {
            groups.mark(node, unknown);
        } else if (change && first + 1 < path.count) {
            groups.mark(node, changeProjection);
        }
    }

    private loan(groups: mut<Groups>, op: Borrow): void {
        this.transfer(groups, op.place, op.result, op.access.mutable());
        const node = this.root(op.place);
        if (node === null || this.node(op.result) !== null) {
            return;
        }
        if (!isTemporary(this.code.body.slot(op.result))) {
            groups.mark(node, unknown);
        } else {
            groups.mark(node, op.access.mutable() ? changeProjection : readProjection);
        }
    }

    private parameter(called: uint32, position: uint32): uint32 {
        return this.selected.loans.nodes.slots.listed(
            this.program,
            this.selected.scope.bodies,
            called,
            false,
            position,
        );
    }

    private mayReplace(call: Call, position: uint32, slot: Id<Slot>, referents: Referents): boolean {
        const target = call.target;
        const external = externalOfTarget(target);
        if (external !== null) {
            return replacesArgument(this.program, external, position);
        }
        const body: borrow<Body> = this.code.body;
        if (is<ValueTarget>(target) && target.known === null) {
            const type = valueType(this.program, body, target.callee);
            if (type !== null) {
                return referents.boundary.at(this.selected.loans.nodes.functionInput(type, position)) !== 0;
            }
            return !this.program.types.kind(body.slot(slot).type).same(kindSlice);
        }
        if (is<SlotTarget>(target) && position !== 0) {
            const receiver = body.taken(body.at(call.inputs, 0));
            const type = valueType(this.program, body, receiver);
            return (
                (type === null || this.selected.scope.outside.gives(type)) &&
                !this.program.types.kind(body.slot(slot).type).same(kindSlice)
            );
        }
        return false;
    }

    private externalStores(call: Call, external: ExternalId, stored: mut<Uint32Vector>): void {
        const signature = this.program.external(external).signature;
        const binding = this.program.types.binding(signature.origins);
        for (let i: uint32 = 0; i < binding.count(); i += 1) {
            const position = storedInput(binding, signature.receiver, i);
            if (position !== null) {
                const value = this.code.body.taken(this.code.body.at(call.inputs, position));
                if (is<Id<Slot>>(value)) {
                    const node = this.selected.loans.nodes.slot(this.number, value);
                    stored.replace(node, keyed(this.program, this.code.body.slot(value).type));
                }
            }
        }
    }

    private call(groups: mut<Groups>, call: Call, lasting: mut<Uint32Vector>, referents: mut<Referents>): void {
        const target = call.target;
        const body: borrow<Body> = this.code.body;
        const external = externalOfTarget(target);
        if (external !== null) {
            this.externalStores(call, external, referents.stored);
        }
        for (let i: uint32 = 0; i < call.inputs.count; i += 1) {
            const value = body.taken(body.at(call.inputs, i));
            if (!is<Id<Slot>>(value)) {
                if (is<Id<InstanceKey>>(target)) {
                    const type = storedType(this.program.value(value));
                    if (this.program.types.kind(type).same(kindList)) {
                        groups.mark(this.parameter(this.selected.scope.bodies.instance(target), i), unknown);
                    }
                }
                continue;
            }
            if (body.slot(value).content.mutable()) {
                const node = this.selected.loans.nodes.slot(this.number, value);
                if (i !== 0 || !is<MachineTarget>(target) || !is<ReplaceValue>(target.operation)) {
                    const boundary =
                        external !== null ||
                        is<SlotTarget>(target) ||
                        (is<ValueTarget>(target) && target.known === null);
                    referents.requireAddress(
                        node,
                        boundary && !this.program.types.kind(body.slot(value).type).same(kindSlice),
                    );
                }
                if (this.mayReplace(call, i, value, referents)) {
                    referents.replaced.replace(node, 1);
                }
            }
            if (i === 0) {
                if (
                    external !== null &&
                    rolePointerAddress.same(this.program.external(external).rules.effects.runtime)
                ) {
                    lasting.replace(this.selected.loans.nodes.slot(this.number, value), 1);
                }
            }
            const actual = this.node(value);
            if (actual === null) {
                continue;
            }
            if (is<MachineTarget>(target) && i === 0) {
                groups.mark(actual, receiver(target));
            } else if (is<Id<InstanceKey>>(target)) {
                const called = this.selected.scope.bodies.instance(target);
                const parameter = this.parameter(called, i);
                const content = body.slot(value).content;
                const form = this.selected.scope.bodies.form(this.program, called);
                if (!content.owned() && (form.waits || form.yields)) {
                    groups.mark(actual, unknown);
                    groups.mark(parameter, unknown);
                } else if (content.read()) {
                    groups.mark(actual, readProjection);
                } else {
                    // Moving the owner into a frame cannot change its representation.
                    groups.join(actual, parameter);
                }
            } else {
                groups.mark(actual, unknown);
            }
        }
        const result = call.result;
        if (result !== null) {
            const node = this.node(result);
            if (node !== null) {
                groups.mark(node, unknown);
            }
        }
    }

    // Any unclassified use of a whole list invalidates the proof. An
    // ArrayBuild establishes its result but can also take nested lists.
    private uses(groups: mut<Groups>, id: OperationId, known: boolean, creating: boolean): void {
        const uses = this.code.uses(id);
        for (let i: uint32 = 0; i < uses.count; i += 1) {
            const use = this.code.use(this.code.at(uses, i));
            const subject = use.subject;
            const node = is<Id<Place>>(subject) ? this.root(subject) : this.node(subject);
            if (node !== null) {
                groups.mark(node, known || (creating && use.action.same(usePut)) ? list : unknown);
            }
        }
    }

    // The iteration binding receives the current element directly from
    // the loop holder. A further loan of it still follows the usual links.
    private iteration(node: uint32): boolean {
        const loans: borrow<LoanFlow> = this.selected.loans;
        const write = loans.firstTo(node);
        if (write === 0 || loans.nextTo(write) !== 0) {
            return false;
        }
        const edge = loans.edge(write - 1);
        if (!is<SameLoan>(edge.relation)) {
            return false;
        }
        const borrowEdge = loans.firstTo(edge.from);
        if (borrowEdge === 0 || loans.nextTo(borrowEdge) !== 0) {
            return false;
        }
        const place = loans.edge(borrowEdge - 1).relation;
        if (!is<LentPlace>(place) || place.body !== this.number) {
            return false;
        }
        const root = this.code.body.place(place.place).root;
        return is<Id<Slot>>(root) && isLoop(this.code.body.slot(root));
    }

    // A view may outlive this evaluation even when it has no local name.
    // Seed actual frame occupants, not every read inside a suspending body.
    private occupant(root: Id<Slot>, lasting: mut<Uint32Vector>, stored: mut<Uint32Vector>): void {
        const node = this.selected.loans.nodes.slot(this.number, root);
        lasting.replace(node, 1);
        const slot = this.code.body.slot(root);
        if (!slot.content.owned()) {
            stored.replace(node, keyed(this.program, slot.type));
        }
    }

    private surviving(place: PlaceId, lasting: mut<Uint32Vector>, stored: mut<Uint32Vector>): void {
        const root = this.code.body.place(place).root;
        if (is<Id<Slot>>(root)) {
            this.occupant(root, lasting, stored);
        }
    }

    private frames(lasting: mut<Uint32Vector>, stored: mut<Uint32Vector>): void {
        const code: borrow<Verified> = this.code;
        for (let i: uint32 = 0; i < code.frameRowCount(); i += 1) {
            const frame = code.frameRow(new Id<Frame>(i));
            const outstanding = frame.outstanding;
            if (outstanding !== null) {
                this.occupant(outstanding, lasting, stored);
            }
            for (let j: uint32 = 0; j < frame.live.count; j += 1) {
                const item = code.livePlace(code.at(frame.live, j));
                if (!item.owner || item.stableAddress) {
                    this.surviving(item.place, lasting, stored);
                }
                for (let k: uint32 = 0; k < item.supports.count; k += 1) {
                    this.surviving(code.support(code.at(item.supports, k)).backing, lasting, stored);
                }
            }
        }
    }

    scan(
        groups: mut<Groups>,
        boundary: boolean,
        lasting: mut<Uint32Vector>,
        locations: mut<Uint32Vector>,
        referents: mut<Referents>,
    ): void {
        const code: borrow<Verified> = this.code;
        const activation =
            code.frameRowCount() !== 0 || this.selected.scope.bodies.form(this.program, this.number).yields;
        for (let i: uint32 = 0; i < code.body.slotCount(); i += 1) {
            const slot = new Id<Slot>(i);
            const node = this.selected.loans.nodes.slot(this.number, slot);
            const row = code.body.slot(slot);
            const kind = this.program.types.kind(row.type);
            // The activation receives its inputs even before the first wait.
            if (activation && is<InputSlot>(row.role) && kind.same(kindSlice)) {
                lasting.replace(node, 1);
            }
            if (kind.same(kindList) || kind.same(kindArray) || kind.same(kindSlice)) {
                locations.replace(node, needsBacking);
            }
            if (is<CaptureSlot>(row.role) && !row.content.owned()) {
                referents.stored.replace(node, 1);
            }
            if (row.content.mutable() && (is<InputSlot>(row.role) || isLocal(row) || isResult(row))) {
                const input = boundary && is<InputSlot>(row.role) && !kind.same(kindSlice);
                const local = isLocal(row) && keyedScalar(this.program, row.type);
                referents.requireAddress(node, input || local);
            }
            if (!row.content.owned() || kind.same(kindSlice)) {
                if (is<CaptureSlot>(row.role) || isResult(row) || this.selected.loans.compared(node)) {
                    lasting.replace(node, 1);
                }
            }
            if (is<CaptureSlot>(row.role) || isResult(row) || (boundary && is<InputSlot>(row.role))) {
                groups.mark(node, unknown);
            } else if (isLocal(row) && !row.content.owned() && !this.iteration(node)) {
                groups.mark(node, unknown);
            } else if (is<InputSlot>(row.role) && this.node(slot) !== null) {
                groups.mark(node, list);
            }
        }
        this.frames(lasting, referents.stored);
        for (let id = code.nextReached(0); id !== null; id = code.nextReached(id.position + 1)) {
            const op = code.body.row(id).operation;
            let known = true;
            if (is<Borrow>(op)) {
                this.loan(groups, op);
            } else if (is<Move>(op)) {
                this.transfer(groups, op.place, op.result, true);
            } else if (is<Write>(op)) {
                this.transfer(groups, op.place, op.value, true);
            } else if (is<Call>(op)) {
                this.call(groups, this.selected.scope.index.call(this.number, id, op), lasting, referents);
            } else if (is<InterfaceBuild>(op)) {
                // The borrowed object supplies the view. Using the same
                // interface elsewhere does not connect unrelated loans.
                if (!op.access.owned()) {
                    referents.interfaces.replace(this.selected.loans.nodes.slot(this.number, op.value), 1);
                }
                known = false;
            } else if (is<Copy>(op)) {
                known = this.node(op.result) === null;
            } else if (!is<Pin | Unpin>(op) && !(is<Advance>(op) && is<Element>(op.item))) {
                known = false;
            }
            this.uses(groups, id, known, is<ArrayBuild | ArrayFill>(op));
            const live = code.live(id);
            for (let i: uint32 = 0; i < live.count; i += 1) {
                const place = code.livePlace(code.at(live, i));
                const root = code.body.place(place.place).root;
                if (is<Id<Slot>>(root) && !place.owner) {
                    groups.mark(this.selected.loans.nodes.slot(this.number, root), unknown);
                }
            }
        }
    }
}

export function storage(program: Program, selected: StorageScope): StorageUses {
    const nodes: borrow<LoanNodes> = selected.loans.nodes;
    let parents = zeros(nodes.count());
    let marks = zeros(nodes.count());
    let groups = new Groups(parents, marks);
    let referents = new Referents(program, selected);
    let locations = zeros(nodes.count());
    let lasting = zeros(nodes.count());
    for (let i: uint32 = 0; i < selected.scope.bodies.count; i += 1) {
        if (selected.scope.index.body(i)) {
            const entry = i < selected.scope.bodies.instances && selected.scope.index.entry(new Id<InstanceKey>(i));
            new Lists(program, selected, i).scan(
                groups,
                entry || selected.dispatch.indirectCaller(i),
                lasting,
                locations,
                referents,
            );
        }
    }
    groups.close(selected.loans);
    // Input membership is local to a body even for an owner shared with a
    // different body. Inspect the final partition after every union.
    let inputs = new PairIndex();
    for (let i: uint32 = 0; i < selected.scope.bodies.count; i += 1) {
        if (!selected.scope.index.body(i)) {
            continue;
        }
        const body: borrow<Body> = selected.scope.bodies.code(program, i).body;
        for (let j: uint32 = 0; j < body.inputs.count; j += 1) {
            const slot = body.at(body.inputs, j);
            const formal = body.slot(slot);
            if (formal.content.read() && program.types.kind(formal.type).same(kindList)) {
                inputs.insert(i, parents.at(nodes.slot(i, slot)), 1);
            }
        }
    }
    // Slots beyond the local space include fields and unknown external
    // consumers. A release borrows only for the duration of the hook.
    // Keep its edges in the walk from actual consumers of the receiver.
    const loans: borrow<LoanFlow> = selected.loans;
    for (let i: uint32 = 0; i < loans.edgeCount(); i += 1) {
        const edge = loans.edge(i);
        if (edge.to >= nodes.outside && !nodes.isRelease(edge.to)) {
            lasting.replace(edge.from, 1);
        }
        if (edge.to > nodes.outside) {
            referents.requireAddress(edge.to, false);
        }
    }
    loans.towardsOrigins(lasting, zeros(loans.edgeCount()));
    referents.close(loans, program);
    for (let i: uint32 = 0; i < nodes.count(); i += 1) {
        const backing: uint32 = lasting.at(i) !== 0 ? locations.at(i) | lastingPlace : 0;
        locations.replace(i, backing | referents.needs(i));
    }
    return new StorageUses(move(parents), move(marks), move(inputs), move(locations));
}

// The selected graph can be much larger than the set of shared loans.
// Give only these nodes an adjacency list. Keep their original numbers
// for walking incoming edges without copying the selected graph.
export class LoanPeers {
    private positions: PairIndex;
    private peers: Graph;

    constructor() {
        this.positions = new PairIndex();
        this.peers = new Graph(0);
    }

    private position(this: mut<LoanPeers>, node: uint32): uint32 {
        const index = this.positions.count();
        const prior = this.positions.insert(node, 0, index);
        if (prior !== null) {
            return prior;
        }
        this.peers.addNode();
        return index;
    }

    join(this: mut<LoanPeers>, a: uint32 | null, b: uint32 | null): void {
        if (a === null || b === null || a === b) {
            return;
        }
        const x = this.position(a);
        const y = this.position(b);
        this.peers.connect(x, y);
        this.peers.connect(y, x);
    }

    private raise(storage: StorageUses, loans: LoanFlow, changes: mut<PairIndex>, node: uint32, bit: uint32): void {
        if (node === loans.nodes.outside) {
            return;
        }
        const prior = storage.loans(node);
        if (bit === 0 ? !prior.stored : !prior.interfaceLoan) {
            changes.insert(node, bit, 1);
        }
    }

    private spread(storage: StorageUses, loans: LoanFlow, changes: mut<PairIndex>, index: uint32, bit: uint32): void {
        for (let e = this.peers.first(index); e !== 0; e = this.peers.next(e)) {
            this.raise(storage, loans, changes, this.positions.leftAt(this.peers.target(e)), bit);
        }
    }

    close(storage: StorageUses, loans: LoanFlow): PairIndex {
        let changes = new PairIndex();
        for (let i: uint32 = 0; i < this.positions.count(); i += 1) {
            const prior = storage.loans(this.positions.leftAt(i));
            if (prior.stored) {
                this.spread(storage, loans, changes, i, 0);
            }
            if (prior.interfaceLoan) {
                this.spread(storage, loans, changes, i, 1);
            }
        }
        // PairIndex preserves insertion order. An insertion queues a new bit
        // exactly once even if a loan and a requirement both lead back to it.
        for (let i: uint32 = 0; i < changes.count(); i += 1) {
            const node = changes.leftAt(i);
            const bit = changes.rightAt(i);
            const index = this.positions.lookup(node, 0);
            if (index !== null) {
                this.spread(storage, loans, changes, index, bit);
            }
            for (let e = loans.firstTo(node); e !== 0; e = loans.nextTo(e)) {
                this.raise(storage, loans, changes, loans.edge(e - 1).from, bit);
            }
        }
        return move(changes);
    }
}

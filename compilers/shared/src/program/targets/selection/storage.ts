import { PairIndex } from "../../../base/identity/pair-index.js";
import { Id } from "../../../base/identity/id.js";
import { Uint32Vector, zeros } from "../../../base/identity/uint32-vector.js";
import { Graph } from "../../../base/order/graph.js";
import type { Body } from "../../../core/bodies/body.js";
import type { Frame } from "../../../core/bodies/release.js";
import { usePut, type Verified } from "../../../core/bodies/verified.js";
import { ArrayBuild, ArrayFill } from "../../../core/operations/build.js";
import { Call, externalOfTarget } from "../../../core/operations/call.js";
import { Advance, Element } from "../../../core/operations/control.js";
import type { OperationId } from "../../../core/operations/operation.js";
import { Borrow, Copy, Move, Pin, Unpin, Write } from "../../../core/operations/transfer.js";
import { storedType } from "../../../core/storage/constant.js";
import type { InstanceKey } from "../../../core/storage/key.js";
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
import { kindArray, kindList, kindSlice } from "../../../types/domains/domains.js";
import type { LoanFlow } from "../../loans/flow.js";
import type { LoanNodes } from "../../loans/nodes.js";
import type { Program } from "../../rows/program.js";
import type { Facts } from "./facts.js";

// Part 24 §3. Only a proved list position can have an empty set of needs.
const list: uint32 = 1;
const unknown: uint32 = 2;
const lengthChange: uint32 = 4;
const capacity: uint32 = 8;
const removal: uint32 = 16;
const readProjection: uint32 = 32;
const changeProjection: uint32 = 64;

export class StorageNeeds implements ImplicitlyCopyable {
    readonly lengthChange: boolean;
    readonly capacity: boolean;
    readonly removal: boolean;
    readonly readProjection: boolean;
    readonly changeProjection: boolean;

    readonly readInput: boolean;

    constructor(bits: uint32, readInput: boolean) {
        this.readInput = readInput;
        this.lengthChange = (bits & lengthChange) !== 0;
        this.capacity = (bits & capacity) !== 0;
        this.removal = (bits & removal) !== 0;
        this.readProjection = (bits & readProjection) !== 0;
        this.changeProjection = (bits & changeProjection) !== 0;
    }
}

const needsBacking: uint32 = 1;
const needsAddress: uint32 = 2;
const replacesWhole: uint32 = 4;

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
            ? new StorageNeeds(bits, this.readInputs.lookup(body, group) !== null)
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

// These two demands apply to a whole referent. Unlike list backing,
// neither can travel from a projected element to the container.
class Referents {
    address: Uint32Vector;
    actuals: Uint32Vector;
    replaced: Uint32Vector;

    constructor(loans: LoanFlow) {
        const count = loans.nodes.count();
        let address = zeros(count);
        let replaced = zeros(count);
        for (let i: uint32 = 0; i < count; i += 1) {
            if (loans.compared(i)) {
                address.replace(i, 1);
            }
            if (loans.replaced(i)) {
                replaced.replace(i, 1);
            }
        }
        this.address = move(address);
        this.actuals = new Uint32Vector(0xffff_ffff);
        this.replaced = move(replaced);
    }

    close(this: mut<Referents>, loans: LoanFlow): void {
        let stops = zeros(loans.edgeCount());
        for (let i: uint32 = 0; i < loans.edgeCount(); i += 1) {
            const edge = loans.edge(i);
            const place = edge.place;
            if (
                edge.to === loans.nodes.outside ||
                edge.from === loans.nodes.outside ||
                (!edge.same && (place === null || place.steps !== 0))
            ) {
                stops.replace(i, 1);
            }
        }
        // Replacement can arrive through another call. A direct write in
        // a closure, without a call handoff, still needs no address.
        loans.towardsOrigins(this.replaced, stops);
        for (let i: uint32 = 0; i < this.actuals.count(); i += 1) {
            const node = this.actuals.at(i);
            if (this.replaced.at(node) !== 0) {
                this.address.replace(node, 1);
            }
        }
        loans.towardsOrigins(this.address, stops);
    }

    needs(node: uint32): uint32 {
        const address: uint32 = this.address.at(node) === 0 ? 0 : needsAddress;
        return this.replaced.at(node) === 0 ? address : address | replacesWhole;
    }
}

class Lists {
    private readonly program: borrow<Program, program>;
    private readonly selected: borrow<Facts, selected>;
    private readonly number: uint32;
    private readonly code: borrow<Verified, program>;

    constructor(program: Program, selected: Facts, number: uint32) {
        this.program = program;
        this.selected = selected;
        this.number = number;
        this.code = selected.bodies.code(program, number);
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
        return this.selected.loans.nodes.slots.listed(this.program, this.selected.bodies, called, false, position);
    }

    private call(groups: mut<Groups>, call: Call, lasting: mut<Uint32Vector>, referents: mut<Referents>): void {
        const target = call.target;
        const body: borrow<Body> = this.code.body;
        for (let i: uint32 = 0; i < call.inputs.count; i += 1) {
            const value = body.taken(body.at(call.inputs, i));
            if (!is<Id<Slot>>(value)) {
                if (is<Id<InstanceKey>>(target)) {
                    const type = storedType(this.program.value(value));
                    if (type !== null && this.program.types.kind(type).same(kindList)) {
                        groups.mark(this.parameter(this.selected.bodies.instance(target), i), unknown);
                    }
                }
                continue;
            }
            const external = externalOfTarget(target);
            if (body.slot(value).content.mutable()) {
                const node = this.selected.loans.nodes.slot(this.number, value);
                referents.actuals.append(node);
                if (external !== null) {
                    const input = this.program.external(external).rules.input(i);
                    if (input.normal.whole() || input.failure.whole()) {
                        referents.replaced.replace(node, 1);
                    }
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
                const called = this.selected.bodies.instance(target);
                const parameter = this.parameter(called, i);
                const content = body.slot(value).content;
                const form = this.selected.bodies.form(this.program, called);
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
        if (!edge.same) {
            return false;
        }
        const borrowEdge = loans.firstTo(edge.from);
        if (borrowEdge === 0 || loans.nextTo(borrowEdge) !== 0) {
            return false;
        }
        const place = loans.edge(borrowEdge - 1).place;
        if (place === null || place.body !== this.number) {
            return false;
        }
        const root = this.code.body.place(place.place).root;
        return is<Id<Slot>>(root) && isLoop(this.code.body.slot(root));
    }

    // A view may outlive this evaluation even when it has no local name.
    // Seed actual frame occupants, not every read inside a suspending body.
    private surviving(place: PlaceId, lasting: mut<Uint32Vector>): void {
        const root = this.code.body.place(place).root;
        if (is<Id<Slot>>(root)) {
            lasting.replace(this.selected.loans.nodes.slot(this.number, root), 1);
        }
    }

    private frames(lasting: mut<Uint32Vector>): void {
        const code: borrow<Verified> = this.code;
        for (let i: uint32 = 0; i < code.frameRowCount(); i += 1) {
            const frame = code.frameRow(new Id<Frame>(i));
            const outstanding = frame.outstanding;
            if (outstanding !== null) {
                lasting.replace(this.selected.loans.nodes.slot(this.number, outstanding), 1);
            }
            for (let j: uint32 = 0; j < frame.live.count; j += 1) {
                const item = code.livePlace(code.at(frame.live, j));
                if (!item.owner || item.stableAddress) {
                    this.surviving(item.place, lasting);
                }
                for (let k: uint32 = 0; k < item.supports.count; k += 1) {
                    this.surviving(code.support(code.at(item.supports, k)).backing, lasting);
                }
            }
        }
    }

    scan(
        groups: mut<Groups>,
        boundary: boolean,
        lasting: mut<Uint32Vector>,
        owners: mut<Uint32Vector>,
        referents: mut<Referents>,
    ): void {
        const code: borrow<Verified> = this.code;
        for (let i: uint32 = 0; i < code.body.slotCount(); i += 1) {
            const slot = new Id<Slot>(i);
            const node = this.selected.loans.nodes.slot(this.number, slot);
            const row = code.body.slot(slot);
            const kind = this.program.types.kind(row.type);
            if (kind.same(kindList) || kind.same(kindArray)) {
                owners.replace(node, 1);
            }
            if (!row.content.owned() && isResult(row)) {
                referents.address.replace(node, 1);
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
        this.frames(lasting);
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
                this.call(groups, this.selected.index.call(this.number, id, op), lasting, referents);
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

export function storage(program: Program, selected: Facts): StorageUses {
    const nodes: borrow<LoanNodes> = selected.loans.nodes;
    let parents = zeros(nodes.count());
    let marks = zeros(nodes.count());
    let groups = new Groups(parents, marks);
    let referents = new Referents(selected.loans);
    let owners = zeros(nodes.count());
    let lasting = zeros(nodes.count());
    for (let i: uint32 = 0; i < selected.bodies.count; i += 1) {
        if (selected.index.body(i)) {
            const entry = i < selected.bodies.instances && selected.index.entry(new Id<InstanceKey>(i));
            new Lists(program, selected, i).scan(
                groups,
                entry || selected.indirectCaller(i),
                lasting,
                owners,
                referents,
            );
        }
    }
    groups.close(selected.loans);
    // Input membership is local to a body even for an owner shared with a
    // different body. Inspect the final partition after every union.
    let inputs = new PairIndex();
    for (let i: uint32 = 0; i < selected.bodies.count; i += 1) {
        if (!selected.index.body(i)) {
            continue;
        }
        const body: borrow<Body> = selected.bodies.code(program, i).body;
        for (let j: uint32 = 0; j < body.inputs.count; j += 1) {
            const slot = body.at(body.inputs, j);
            const formal = body.slot(slot);
            if (formal.content.read() && program.types.kind(formal.type).same(kindList)) {
                inputs.insert(i, parents.at(nodes.slot(i, slot)), 1);
            }
        }
    }
    // Slots beyond the local space include fields and unknown external
    // consumers. Retain the incoming origin even for an open list group.
    const loans: borrow<LoanFlow> = selected.loans;
    for (let i: uint32 = 0; i < loans.edgeCount(); i += 1) {
        const edge = loans.edge(i);
        if (edge.to >= nodes.outside) {
            lasting.replace(edge.from, 1);
        }
    }
    loans.towardsOrigins(lasting, zeros(loans.edgeCount()));
    referents.close(loans);
    for (let i: uint32 = 0; i < nodes.count(); i += 1) {
        const backing: uint32 = lasting.at(i) !== 0 && owners.at(i) !== 0 ? needsBacking : 0;
        owners.replace(i, backing | referents.needs(i));
    }
    return new StorageUses(move(parents), move(marks), move(inputs), move(owners));
}

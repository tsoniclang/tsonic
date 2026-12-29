import type { StorageUses } from "../selection/storage.js";
import { Id } from "../../../base/identity/id.js";
import { Outline, Spot } from "../../rows/outline.js";
import { Uint32Vector, zeros } from "../../../base/identity/uint32-vector.js";
import {
    Call as Invoke,
    Cast,
    Element as AtIndex,
    Field,
    type ExpressionKind,
    Member,
    Projection,
    Read,
    SharedField,
    TypeTest,
} from "../../../core/bodies/expressions.js";
import { filled, Fillers, wholeSlot } from "../../../core/bodies/fillers.js";
import { type Child, type Pause, OpenScalar, OpenQuotation } from "../../../core/bodies/links.js";
import {
    Conditional,
    type Frame,
    frameError,
    frameExhausted,
    frameRequest,
    Replace,
    type Support as ProofSupport,
} from "../../../core/bodies/release.js";
import { Choose, Cursor, type StatementKind, Traversal } from "../../../core/bodies/statements.js";
import {
    Acquire,
    BindingRef,
    type BodyStamp,
    Check,
    ExpressionRef,
    SelectPlace,
    type Phase,
    Point,
    ScopeRef,
    StatementRef,
} from "../../../core/bodies/structure.js";
import { PointUses } from "../../../core/bodies/uses.js";
import {
    Thread,
    Use as ProofUse,
    useChange,
    useEnd,
    useLend,
    usePut,
    useRead,
    useTake,
    type Verified,
} from "../../../core/bodies/verified.js";
import { Unpack } from "../../../core/operations/parts.js";
import { ClosureBuild } from "../../../core/operations/build.js";
import { Call, type Target } from "../../../core/operations/call.js";
import { Bound } from "../../../core/operations/compute.js";
import { ListAction, MachineTarget, listInsert, listLen } from "../../../core/operations/machine.js";
import { Advance, Element, Loop, Scalar } from "../../../core/operations/control.js";
import type { OperationId, OperationRow } from "../../../core/operations/operation.js";
import { Borrow, Copy, Move, Write } from "../../../core/operations/transfer.js";
import {
    ArmStep,
    ElementStep,
    FieldStep,
    Place,
    type PlaceId,
    SharedStep,
    TargetStep,
    type Step,
} from "../../../core/storage/place.js";
import {
    InputSlot,
    isLocal,
    isResult,
    isTemporary,
    Slot,
    type SlotId,
    SlotUse,
    constantSlot,
} from "../../../core/storage/slot.js";
import { type borrow, Error, is, move, type mut, type origins, type uint32 } from "../../../platform/core.js";
import { appendRow, createList, editRow, type List, rowAt, rowCount } from "../../../platform/list.js";
import { readPassing, type TypeId } from "../../../types/rows/type-rows.js";
import { type Program, siteOf } from "../../rows/program.js";
import type { Facts } from "../selection/facts.js";
import type { KernelLinks } from "../selection/kernel-links.js";
import { Binding, DeclarationSite, Device, type Domain, Lifetime, Sharing, Storage } from "./bodies.js";
import {
    type Access,
    type Activation,
    ArmPath,
    Backing,
    type Component,
    CopyValue,
    type Delivery,
    Deferred,
    Deref,
    ErrorDelivery,
    ExhaustedDelivery,
    FieldPath,
    Immediate,
    ItemDelivery,
    Lend,
    Location,
    MeasuredLength,
    MoveValue,
    Operand,
    PendingValues,
    RequestDelivery,
    Resumption,
    SavedIndex,
    SelectOnly,
    Simultaneous,
    Support,
    Use,
    UsePoints,
    ValueDelivery,
} from "./events.js";
import { directCalls, directSubjects, jointActivation, slotOf, wholeBacking } from "./storage.js";

// Bind the checked slots once. Some homes belong to the verifier and
// have no source declaration. Keep these after the source bindings.
class Homes {
    readonly slots: Uint32Vector;
    readonly scopes: Uint32Vector;
    private readonly positions: Uint32Vector;

    constructor(code: Verified) {
        const tree = code.body.structure();
        const count = code.body.slotCount();
        let slots = new Uint32Vector(count);
        let positions = zeros(count);
        let scopes = zeros(code.body.scopeCount());
        for (let i: uint32 = 0; i < rowCount(tree.scopes); i += 1) {
            const scope = rowAt(tree.scopes, i);
            scopes.replace(scope.proof.position, i + 1);
        }
        for (let i: uint32 = 0; i < rowCount(tree.bindings); i += 1) {
            const local = rowAt(tree.bindings, i);
            const slot = local.slot.position;
            if (positions.at(slot) !== 0 || local.binding.position !== i) {
                throw new Error("Inconsistent binding index");
            }
            slots.append(slot);
            positions.replace(slot, i + 1);
        }
        for (let i: uint32 = 0; i < count; i += 1) {
            if (positions.at(i) === 0) {
                slots.append(i);
                positions.replace(i, slots.count());
            }
        }
        this.slots = move(slots);
        this.positions = move(positions);
        this.scopes = move(scopes);
    }

    binding(owner: BodyStamp, slot: SlotId): BindingRef {
        return new BindingRef(owner, this.positions.at(slot.position) - 1);
    }

    scope(owner: BodyStamp, slot: Slot): ScopeRef {
        const position = this.scopes.at(slot.scope.position);
        if (position === 0) {
            throw new Error("An observation has no enclosing scope");
        }
        return new ScopeRef(owner, position - 1);
    }
}

class State {
    address: boolean;
    captured: boolean;
    captureInput: boolean;
    changed: boolean;
    conditional: boolean;
    partial: boolean;
    suspended: boolean;
    escapes: boolean;
    written: boolean;
    rights: List<ProofSupport>;
    demands: uint32;

    constructor() {
        this.address = false;
        this.captured = false;
        this.captureInput = false;
        this.changed = false;
        this.conditional = false;
        this.partial = false;
        this.suspended = false;
        this.escapes = false;
        this.written = false;
        this.rights = createList<ProofSupport>();
        this.demands = 0;
    }
}

// The capture grant travels with the closure. Keeping that closure in
// a local is not an independent loan of its captured binding.
function captureGrant(code: Verified, states: List<State>, right: ProofSupport): boolean {
    const grant = right.grant;
    if (grant === null) {
        return false;
    }
    const op = code.body.row(grant).operation;
    return is<Borrow>(op) && rowAt(states, op.result.position).captureInput;
}

function storageFacts(code: Verified, selected: Facts, number: uint32, points: PointUses): List<State> {
    let states = createList<State>();
    for (let i: uint32 = 0; i < code.body.slotCount(); i += 1) {
        const slot = new Id<Slot>(i);
        const node = selected.loans.nodes.slot(number, slot);
        let state = new State();
        state.written = selected.loans.changed(node) || selected.loans.replaced(node);
        appendRow(states, move(state));
    }
    for (let id = code.nextReached(0); id !== null; id = code.nextReached(id.position + 1)) {
        inspectOperation(code, id, states);
    }
    for (let i: uint32 = 0; i < code.supportCount(); i += 1) {
        const right = code.support(new Id<ProofSupport>(i));
        const at = slotOf(code, right.at);
        const backing = slotOf(code, right.backing);
        if (at !== null) {
            appendRow(editRow(states, at.position).rights, right);
        }
        if (backing === null || at === null || at.same(backing)) {
            continue;
        }
        const destination = code.body.slot(at);
        const returned = isResult(destination);
        if (returned) {
            editRow(states, backing.position).escapes = true;
        }
        // Support keeps the backing alive. Only a whole binding whose
        // address is observable needs a stable home of its own.
        if (
            right.through.count === 0 &&
            wholeSlot(code.body, right.backing) !== null &&
            !captureGrant(code, states, right) &&
            (returned || isLocal(destination) || selected.loans.compared(selected.loans.nodes.slot(number, at)))
        ) {
            editRow(states, backing.position).address = true;
        }
    }
    for (let i: uint32 = 0; i < code.useCount(); i += 1) {
        const key = new Id<ProofUse>(i);
        const use = code.use(key);
        // Include saved selectors and dependent backings in the same demand count.
        // A later end has a use of its own, even when it runs on a failed exit.
        if (!use.action.same(usePut) && points.valid) {
            const needed = points.supporting(key);
            for (let k: uint32 = 0; k < needed.count(); k += 1) {
                editRow(states, needed.at(k).position).demands += 1;
            }
        }
        const source = slotOf(code, use.subject);
        if (source === null) {
            continue;
        }
        const target = use.recipient;
        if (use.action.same(useTake) && !use.access.owned()) {
            const slot = is<Id<Slot> | Id<Place>>(target) ? slotOf(code, target) : null;
            const stored = slot !== null && (isLocal(code.body.slot(slot)) || isResult(code.body.slot(slot)));
            // StorageUses resolves call arguments after whole replacement has propagated.
            if (stored || is<Thread>(target)) {
                for (let j: uint32 = 0; j < use.support.count; j += 1) {
                    const right = code.support(code.at(use.support, j));
                    const whole = wholeSlot(code.body, right.backing);
                    if (right.through.count === 0 && whole !== null && !whole.same(source)) {
                        editRow(states, whole.position).address = true;
                    }
                }
            }
        }
        const subject = use.subject;
        if (
            is<Id<Place>>(subject) &&
            code.body.place(subject).steps.count !== 0 &&
            (use.action.same(useTake) || use.action.same(useEnd))
        ) {
            editRow(states, source.position).partial = true;
        }
    }
    for (let i: uint32 = 0; i < code.frameRowCount(); i += 1) {
        const frame = code.frameRow(new Id<Frame>(i));
        frameStorage(code, frame, states);
    }
    return move(states);
}

function inspectOperation(code: Verified, id: OperationId, states: mut<List<State>>): void {
    const op = code.body.row(id).operation;
    if (is<ClosureBuild>(op)) {
        for (let j: uint32 = 0; j < op.captures.count; j += 1) {
            const capture = code.body.capture(code.body.at(op.captures, j));
            editRow(states, capture.value.position).captureInput = true;
            const slot = slotOf(code, capture.source);
            if (slot !== null) {
                let state: mut<State> = editRow(states, slot.position);
                state.captured = true;
            }
        }
    }
    if (is<Write>(op)) {
        const target = slotOf(code, op.place);
        if (target !== null) {
            let state: mut<State> = editRow(states, target.position);
            state.written = true;
            if (state.captured) {
                state.changed = true;
            }
            const starts = code.starts(id);
            for (let j: uint32 = 0; j < starts.count; j += 1) {
                const start = code.at(starts, j);
                if (is<Replace>(code.start(start).site) && is<Conditional>(code.replaced(start))) {
                    state.conditional = true;
                }
            }
        }
    }
    const live = code.live(id);
    for (let j: uint32 = 0; j < live.count; j += 1) {
        const place = code.livePlace(code.at(live, j));
        const slot = slotOf(code, place.place);
        if (slot !== null) {
            let state: mut<State> = editRow(states, slot.position);
            if (place.stableAddress) {
                state.address = true;
            }
            if (place.parts !== null) {
                state.partial = true;
            }
        }
    }
}

function frameStorage(code: Verified, frame: Frame, states: mut<List<State>>): void {
    const offer = frame.ready;
    if (offer !== null) {
        editRow(states, offer.position).suspended = true;
    }
    const outstanding = frame.outstanding;
    if (outstanding !== null) {
        editRow(states, outstanding.position).suspended = true;
    }
    for (let i: uint32 = 0; i < frame.live.count; i += 1) {
        const item = code.livePlace(code.at(frame.live, i));
        const slot = slotOf(code, item.place);
        if (slot !== null) {
            editRow(states, slot.position).suspended = true;
        }
        for (let j: uint32 = 0; j < item.indices.count; j += 1) {
            editRow(states, code.at(item.indices, j).position).suspended = true;
        }
        for (let j: uint32 = 0; j < item.supports.count; j += 1) {
            const right = code.support(code.at(item.supports, j));
            const backing = slotOf(code, right.backing);
            if (backing !== null) {
                editRow(states, backing.position).suspended = true;
            }
        }
    }
}

function access(code: Verified, use: ProofUse, program: Program, type: TypeId): Access | null {
    if (use.action.same(usePut) || use.action.same(useChange)) {
        return new SelectOnly();
    }
    if (use.action.same(useLend) || (use.action.same(useTake) && !use.access.owned())) {
        return new Lend();
    }
    const subject = use.subject;
    if (is<Id<Slot>>(subject) && !code.body.slot(subject).content.owned()) {
        return new Lend();
    }
    if (use.action.same(useTake)) {
        return new MoveValue();
    }
    if (use.action.same(useRead)) {
        return program.implicit(type) ? new CopyValue() : new Lend();
    }
    return null;
}

function component(view: Observations, step: Step): Component {
    if (is<FieldStep>(step)) {
        return new FieldPath(step.position, step.type);
    }
    if (is<SharedStep>(step)) {
        let members = createList<Member>();
        for (let i: uint32 = 0; i < step.fields.count; i += 1) {
            const item = view.code.body.member(view.code.body.at(step.fields, i));
            appendRow(members, new Member(item.member, item.position));
        }
        return new SharedField(step.name, step.type, move(members));
    }
    if (is<ElementStep>(step)) {
        const index = step.index;
        return new SavedIndex(is<Id<Slot>>(index) ? view.binding(index) : index, step.type, step.bound);
    }
    if (is<ArmStep>(step)) {
        return new ArmPath(step.type);
    }
    return new Deref(step.type);
}

function translated(view: Observations, right: ProofSupport, last: boolean): Support {
    let part = createList<Component>();
    const place = view.code.body.place(right.at);
    for (let i: uint32 = 0; i < place.steps.count; i += 1) {
        appendRow(part, component(view, view.code.body.step(view.code.body.at(place.steps, i))));
    }
    const backing = view.location(right.backing);
    const reborrow = right.grant !== null && !right.needsParent && right.through.count === 0;
    return new Support(move(part), move(backing), right.access, last, reborrow);
}

function addLive(rows: mut<List<BindingRef>>, marks: mut<Uint32Vector>, id: BindingRef): void {
    if (marks.at(id.position) === 0) {
        marks.replace(id.position, 1);
        appendRow(rows, id);
    }
}

function deliveries(code: Verified, frame: Frame): List<Delivery> {
    let rows = createList<Delivery>();
    for (let i: uint32 = 0; i < frame.deliveries.count; i += 1) {
        const kind = code.delivery(code.at(frame.deliveries, i)).kind;
        if (kind.same(frameRequest)) {
            appendRow<Delivery>(rows, new RequestDelivery());
        } else if (kind.same(frameError)) {
            appendRow<Delivery>(rows, new ErrorDelivery());
        } else if (kind.same(frameExhausted)) {
            appendRow<Delivery>(rows, new ExhaustedDelivery());
        } else {
            appendRow<Delivery>(rows, new ValueDelivery());
        }
    }
    return move(rows);
}

// A take of the result slot says nothing about whether the operand
// copied or consumed its source. A destructive load has its own take.
function consumesPlace(code: Verified, id: OperationId, operation: Move): boolean {
    const source = code.body.place(operation.place);
    const root = source.root;
    if (!is<Id<Slot>>(root) || !code.body.slot(root).content.owned()) {
        return false;
    }
    for (let i: uint32 = 0; i < source.steps.count; i += 1) {
        if (is<TargetStep>(code.body.step(code.body.at(source.steps, i)))) {
            return false;
        }
    }
    const uses = code.uses(id);
    for (let i: uint32 = 0; i < uses.count; i += 1) {
        const use = code.use(code.at(uses, i));
        const subject = use.subject;
        const result = use.recipient;
        if (is<Id<Place>>(subject) && subject.same(operation.place)) {
            return (
                use.action.same(useTake) && use.access.owned() && is<Id<Slot>>(result) && result.same(operation.result)
            );
        }
    }
    return false;
}

// No separate load is needed for a retained binding or a slot
// already delivered by decomposition of its owned source.
function retainedTake(code: Verified, makers: Fillers, ref: ExpressionRef, slot: SlotId): boolean {
    const tree = code.body.structure();
    const expression = rowAt(tree.expressions, ref.position);
    const kind: borrow<ExpressionKind<Child, Target, Pause> | OpenScalar | OpenQuotation> = expression.kind;
    if (is<Read>(kind)) {
        return is<BindingRef>(kind.root) && rowAt(tree.bindings, kind.root.position).slot.same(slot);
    }
    if (!is<Projection<Child>>(kind) || !is<Field>(kind.part)) {
        return false;
    }
    const source = makers.only(slot);
    const base = rowAt(tree.expressions, kind.base.expression.position);
    if (!is<Unpack>(source) || !is<Read>(base.kind) || !is<BindingRef>(base.kind.root)) {
        return false;
    }
    return (
        code.body.slot(source.value).content.owned() &&
        rowAt(tree.bindings, base.kind.root.position).slot.same(source.value) &&
        kind.part.position < source.parts.count &&
        code.body.at(source.parts, kind.part.position).same(slot)
    );
}

function modeOf(program: Program, code: Verified, points: PointUses, makers: Fillers, child: Child): Access | null {
    const tree = code.body.structure();
    const ref = child.expression;
    const take = child.take;
    const parent = take.node;
    if (
        is<StatementRef>(parent) &&
        is<SelectPlace>(rowAt(rowAt(tree.statements, parent.position).site.phases, take.phase))
    ) {
        return new SelectOnly();
    }
    if (
        is<ExpressionRef>(parent) &&
        is<SelectPlace>(rowAt(rowAt(tree.expressions, parent.position).site.phases, take.phase))
    ) {
        return new SelectOnly();
    }
    const expression = rowAt(tree.expressions, ref.position);
    const at = points.observed(ref);
    const kind: borrow<ExpressionKind<Child, Target, Pause> | OpenScalar | OpenQuotation> = expression.kind;
    const load = is<Read>(kind) || is<Projection<Child>>(kind);
    if (load) {
        const phases: borrow<List<Phase>> = expression.site.phases;
        for (let j: uint32 = 0; j <= at.phase; j += 1) {
            const index = at.phase - j;
            if (j !== 0 && !is<Acquire>(rowAt(phases, index))) {
                continue;
            }
            const point = new Point(ref, index);
            for (let i: uint32 = 0; i < points.count(point); i += 1) {
                const id = points.operation(point, i);
                const op = code.body.row(id).operation;
                if (is<Copy>(op)) {
                    return new CopyValue();
                }
                if (is<Move>(op)) {
                    return consumesPlace(code, id, op) ? new MoveValue() : null;
                }
                if (is<Borrow>(op)) {
                    return new Lend();
                }
            }
        }
    }
    const ids = points.takes(ref);
    if (ids.count() !== 0) {
        const use = code.use(ids.at(0));
        const subject = use.subject;
        if (is<Id<Slot>>(subject)) {
            const maker = makers.only(subject);
            if (is<Copy>(maker)) {
                return new CopyValue();
            }
        }
        const action = access(code, use, program, expression.type);
        if (load && is<MoveValue>(action) && (!is<Id<Slot>>(subject) || !retainedTake(code, makers, ref, subject))) {
            return null;
        }
        return action;
    }
    if (!child.mode.owned()) {
        return new Lend();
    }
    if (program.implicit(expression.type)) {
        return new CopyValue();
    }
    // An owned result can be delivered directly into its destination,
    // including at resume. A place still needs a verified load.
    if (load || is<OpenScalar>(kind) || is<OpenQuotation>(kind)) {
        return null;
    }
    return new MoveValue();
}

function insertion(target: Target): boolean {
    return is<MachineTarget>(target) && is<ListAction>(target.operation) && listInsert.same(target.operation.action);
}

export class Observations {
    readonly program: borrow<Program, program>;
    readonly selected: borrow<Facts, selected>;
    readonly number: uint32;
    readonly selectedNumber: uint32;
    readonly domain: Domain;
    readonly owner: BodyStamp;
    readonly code: borrow<Verified, program>;
    readonly points: PointUses;
    readonly unresolved: ExpressionRef | null;
    private readonly subjects: Uint32Vector;
    private readonly modes: List<Access>;
    private readonly homes: Homes;
    private readonly states: List<State>;
    private readonly makers: origins<Fillers, program>;
    private readonly outline: Outline;

    constructor(program: Program, selected: Facts, selectedNumber: uint32, domain: Domain, owner: BodyStamp) {
        const host = selected.kernels.hostInstance(selectedNumber);
        const number = is<Device>(domain)
            ? rowAt(program.kernels.devices, selected.kernels.devices.at(selectedNumber).position).body
            : host === null
              ? selectedNumber
              : rowAt(program.kernels.hosts, host).body;
        const code = selected.bodies.code(program, number);
        this.program = program;
        this.selected = selected;
        this.number = number;
        this.selectedNumber = selectedNumber;
        this.domain = domain;
        this.owner = owner;
        this.code = code;
        const points = new PointUses(code);
        const makers = new Fillers(code.body);
        const tree = code.body.structure();
        let modes = createList<Access>();
        let unresolved: ExpressionRef | null = null;
        if (points.valid) {
            for (let i: uint32 = 0; i < rowCount(tree.expressions); i += 1) {
                const ref = new ExpressionRef(tree.owner, i);
                const action = modeOf(program, code, points, makers, points.edge(ref));
                if (action === null) {
                    unresolved = ref;
                    break;
                }
                appendRow<Access>(modes, action);
            }
        }
        this.unresolved = unresolved;
        this.modes = move(modes);
        this.subjects = directSubjects(code, points);
        this.points = move(points);
        this.homes = new Homes(code);
        this.makers = move(makers);
        this.outline = new Outline(code.body);
        this.states = storageFacts(code, selected, number, this.points);
    }

    point(at: Point): Point {
        this.points.count(at);
        const id = at.node;
        if (is<StatementRef>(id)) {
            return new Point(new StatementRef(this.owner, id.position), at.phase);
        }
        return new Point(new ExpressionRef(this.owner, id.position), at.phase);
    }

    binding(slot: SlotId): BindingRef {
        return this.homes.binding(this.owner, slot);
    }

    location(id: PlaceId): Location {
        const place = this.code.body.place(id);
        let path = createList<Component>();
        for (let i: uint32 = 0; i < place.steps.count; i += 1) {
            appendRow(path, component(this, this.code.body.step(this.code.body.at(place.steps, i))));
        }
        const root = place.root;
        return new Location(is<Id<Slot>>(root) ? this.binding(root) : root, move(path));
    }

    // Only a length invocation belonging to the check's expression needs
    // publication. A precomputed pattern count already has its own home.
    measured(check: Point, length: PlaceId): MeasuredLength | null {
        const owner = check.node;
        if (!is<ExpressionRef>(owner)) {
            return null;
        }
        const slot = wholeSlot(this.code.body, length);
        if (slot === null) {
            throw new Error("Expected a whole bound length");
        }
        const maker = this.makers.source(slot);
        if (maker === null) {
            throw new Error("Missing bound length producer");
        }
        const tree = this.code.body.structure();
        const at = tree.link(maker).point;
        const node = at.node;
        const call = this.code.body.row(maker).operation;
        if (
            !is<ExpressionRef>(node) ||
            node.position !== owner.position ||
            at.phase >= check.phase ||
            !is<Call>(call) ||
            !is<MachineTarget>(call.target) ||
            !is<ListAction>(call.target.operation) ||
            !listLen.same(call.target.operation.action)
        ) {
            throw new Error("Length is not the verified observation of this collection");
        }
        const row = rowAt(tree.expressions, owner.position);
        let base: ExpressionRef;
        if (is<Projection<Child>>(row.kind) && is<AtIndex<Child>>(row.kind.part)) {
            base = row.kind.base.expression;
        } else if (is<Invoke<Child, Target>>(row.kind) && insertion(row.kind.target)) {
            base = rowAt(row.kind.inputs, 0).expression;
        } else {
            throw new Error("Missing collection for measured length");
        }
        return new MeasuredLength(this.local(base), this.point(at), this.binding(slot));
    }

    private indexSave(check: Point): BindingRef | null {
        for (let i: uint32 = 0; i < this.points.count(check); i += 1) {
            const op = this.code.body.row(this.points.operation(check, i)).operation;
            if (is<Bound>(op) && is<Id<Place>>(op.index)) {
                const slot = wholeSlot(this.code.body, op.index);
                if (slot === null) {
                    throw new Error("Expected a whole bound index");
                }
                return this.binding(slot);
            }
        }
        return null;
    }

    read(expression: ExpressionRef, root: BindingRef): BindingRef {
        const direct = this.subjects.at(expression.position);
        if (direct !== 0) {
            const original = this.code.body.place(new Id<Place>(direct - 1)).root;
            if (!is<Id<Slot>>(original)) {
                throw new Error("Missing direct switch binding");
            }
            return this.binding(original);
        }
        return this.binding(rowAt(this.code.body.structure().bindings, root.position).slot);
    }

    place(expression: ExpressionRef): Location | null {
        const direct = this.subjects.at(expression.position);
        const id = direct === 0 ? this.points.place(expression) : new Id<Place>(direct - 1);
        return id === null ? null : this.location(id);
    }

    private selectors(place: PlaceId | null): List<BindingRef> {
        let selectors = createList<BindingRef>();
        if (place !== null) {
            const steps = this.code.body.place(place).steps;
            for (let j: uint32 = 0; j < steps.count; j += 1) {
                const step = this.code.body.step(this.code.body.at(steps, j));
                if (is<ElementStep>(step)) {
                    const index = step.index;
                    if (is<Id<Slot>>(index)) {
                        appendRow(selectors, this.binding(index));
                    }
                }
            }
        }
        return move(selectors);
    }

    private supports(slot: SlotId): List<Support> {
        let result = createList<Support>();
        const state = rowAt(this.states, slot.position);
        for (let i: uint32 = 0; i < rowCount(state.rights); i += 1) {
            appendRow(result, translated(this, rowAt(state.rights, i), false));
        }
        return move(result);
    }

    private declaration(slot: SlotId, position: uint32, kernels: KernelLinks): DeclarationSite {
        const supplier = is<Device>(this.domain) ? kernels.capture(this.selectedNumber, slot) : null;
        const tree = this.code.body.structure();
        const home = this.code.body.slot(slot);
        const name = home.name;
        const scope = this.homes.scope(this.owner, home);
        const root = rowAt(tree.statements, tree.root.position).site.origin;
        let origin = name === null ? root : name.origin;
        let declaration: StatementRef | null = null;
        if (position < rowCount(tree.bindings)) {
            const local = rowAt(tree.bindings, position);
            const declared = local.declaration;
            if (declared !== null) {
                declaration = new StatementRef(this.owner, declared.position);
                origin = rowAt(tree.statements, declared.position).site.origin;
            }
            return new DeclarationSite(siteOf(this.program, origin), declaration, local.name, scope, supplier);
        }
        return new DeclarationSite(
            siteOf(this.program, origin),
            null,
            name === null ? null : name.text,
            scope,
            supplier,
        );
    }

    bindings(storage: StorageUses, kernels: KernelLinks): List<Binding> {
        let result = createList<Binding>();
        const direct = directCalls(this.code, this.makers);
        for (let i: uint32 = 0; i < this.homes.slots.count(); i += 1) {
            const slot = new Id<Slot>(this.homes.slots.at(i));
            const row = this.code.body.slot(slot);
            const state = rowAt(this.states, slot.position);
            const node = this.selected.loans.nodes.slot(this.number, slot);
            const replaces = is<InputSlot>(row.role) && row.content.mutable() && storage.replaces(node);
            const sharing = new Sharing(
                state.address || storage.requiresAddress(node),
                state.captured && state.changed,
                state.captured,
                state.changed,
                replaces,
            );
            const lifetime = new Lifetime(
                state.conditional,
                state.partial,
                state.suspended,
                state.escapes,
                direct.at(slot.position) !== 0,
            );
            const required = new Storage(
                sharing,
                lifetime,
                this.supports(slot),
                storage.needs(this.number, node),
                storage.requiresBacking(node),
            );
            const role = row.role;
            const written = state.written || (row.content.owned() && storage.replaces(node));
            const mutable = row.content.mutable() || (written && (!is<SlotUse>(role) || !role.same(constantSlot)));
            appendRow(
                result,
                new Binding(this.declaration(slot, i, kernels), row.type, row.content, mutable, move(required)),
            );
        }
        if (this.selected.needsExecutor(this.number) && !is<Device>(this.domain)) {
            const executor = this.selected.driver.executor;
            if (executor === null) {
                throw new Error("Missing executor for selected demand");
            }
            const tree = this.code.body.structure();
            const root = rowAt(tree.statements, tree.root.position);
            const scope = new ScopeRef(this.owner, this.homes.scopes.at(this.code.body.rootScope.position) - 1);
            const source = new DeclarationSite(siteOf(this.program, root.site.origin), null, null, scope, null);
            const sharing = new Sharing(true, false, false, false, false);
            const lifetime = new Lifetime(false, false, this.code.frameRowCount() !== 0, false, false);
            const required = new Storage(sharing, lifetime, createList<Support>(), null, false);
            appendRow(result, new Binding(source, executor, readPassing, false, move(required)));
        }
        return move(result);
    }

    resumption(frame: Frame, context: uint32): Resumption {
        let live = createList<BindingRef>();
        let marks = zeros(this.homes.slots.count());
        let support = createList<Support>();
        for (let i: uint32 = 0; i < frame.live.count; i += 1) {
            const item = this.code.livePlace(this.code.at(frame.live, i));
            const slot = slotOf(this.code, item.place);
            if (slot !== null) {
                addLive(live, marks, this.binding(slot));
            }
            for (let j: uint32 = 0; j < item.indices.count; j += 1) {
                addLive(live, marks, this.binding(this.code.at(item.indices, j)));
            }
            for (let j: uint32 = 0; j < item.supports.count; j += 1) {
                const right = this.code.support(this.code.at(item.supports, j));
                const backing = slotOf(this.code, right.backing);
                if (backing !== null) {
                    addLive(live, marks, this.binding(backing));
                }
                appendRow(support, translated(this, right, false));
            }
        }
        const request = frame.outstanding;
        const pending = request === null ? null : this.binding(request);
        const ready = frame.ready;
        const offer = ready === null ? null : this.binding(ready);
        if (offer !== null) {
            addLive(live, marks, offer);
        }
        if (pending !== null) {
            addLive(live, marks, pending);
        }
        const values = new PendingValues(pending, offer);
        return new Resumption(values, context, move(live), move(support), deliveries(this.code, frame));
    }

    private local(id: ExpressionRef): ExpressionRef {
        return new ExpressionRef(this.owner, id.position);
    }

    private finalUse(key: Id<ProofUse>): boolean {
        const use = this.code.use(key);
        const site = use.site;
        if (!is<Id<OperationRow>>(site) || use.until.count !== 0) {
            return false;
        }
        let block = this.outline.spot(site).block;
        while (block !== 0) {
            const parent = new Id<OperationRow>(this.outline.owner(block) - 1);
            if (is<Loop>(this.code.body.row(parent).operation)) {
                return false;
            }
            block = this.outline.spot(parent).block;
        }
        const support = this.points.supporting(key);
        for (let i: uint32 = 0; i < support.count(); i += 1) {
            const slot = support.at(i);
            const state = rowAt(this.states, slot.position);
            if (state.demands !== 1 || state.suspended || state.captured || state.escapes || state.partial) {
                return false;
            }
        }
        return true;
    }

    // A new value needs an address before it can be lent. A mutable
    // loan itself prevents Fillers from treating this home as unchanged.
    private producedHome(ref: ExpressionRef, slot: SlotId | null): BindingRef | null {
        if (slot === null || !isTemporary(this.code.body.slot(slot))) {
            return null;
        }
        const end = this.points.observed(ref);
        for (let i: uint32 = 0; i <= end.phase; i += 1) {
            const at = new Point(ref, i);
            for (let j: uint32 = 0; j < this.points.count(at); j += 1) {
                const id = this.points.operation(at, j);
                const result = filled(this.code.body, this.code.body.row(id).operation);
                if (result !== null && result.same(slot) && this.code.reached(id)) {
                    return this.binding(slot);
                }
            }
        }
        return null;
    }

    // Only the first computed operand can own the address. A selector
    // never supplies it, even when it has the same type as the base.
    private selectedHome(ref: ExpressionRef): BindingRef | null {
        const tree = this.code.body.structure();
        const input = rowAt(tree.expressions, ref.position);
        if (is<Read | Projection<Child> | Cast<Child>>(input.kind)) {
            return null;
        }
        let current = ref;
        let place = this.points.place(current);
        while (place === null) {
            const parent = this.points.parent(current);
            if (!is<ExpressionRef>(parent)) {
                return null;
            }
            const row = rowAt(tree.expressions, parent.position);
            const base = is<Projection<Child>>(row.kind)
                ? row.kind.base
                : is<Cast<Child>>(row.kind)
                  ? row.kind.value
                  : null;
            if (base === null || base.expression.position !== current.position) {
                return null;
            }
            current = parent;
            place = this.points.place(current);
        }
        const root = this.code.body.place(place).root;
        return is<Id<Slot>>(root) ? this.producedHome(ref, root) : null;
    }

    private saved(use: ProofUse): BindingRef | null {
        const site = use.site;
        const slot = use.subject;
        if (!is<Id<OperationRow>>(site) || !is<Id<Slot>>(slot)) {
            return null;
        }
        const maker = this.makers.source(slot);
        if (maker === null) {
            return null;
        }
        return this.requiresSave(maker, site, slot) ? this.binding(slot) : null;
    }

    updateSave(old: Point, compute: Point, saved: BindingRef | null): BindingRef | null {
        if (saved === null) {
            throw new Error("Missing verified update snapshot");
        }
        const slot = rowAt(this.code.body.structure().bindings, saved.position).slot;
        if (this.points.count(compute) === 0) {
            return rowAt(this.states, slot.position).suspended ? this.binding(slot) : null;
        }
        const from = this.points.operation(old, 0);
        const to = this.points.operation(compute, 0);
        return this.requiresSave(from, to, slot) ? this.binding(slot) : null;
    }

    private requiresSave(maker: OperationId, site: OperationId, slot: SlotId): boolean {
        const from = this.outline.spot(maker);
        const to = this.outline.spot(site);
        if (from.block !== to.block || to.position <= from.position || rowAt(this.states, slot.position).suspended) {
            return true;
        }
        for (let i = from.position + 1; i < to.position; i += 1) {
            const next = this.outline.operation(this.code.body, new Spot(from.block, i));
            if (!this.code.reached(next)) {
                continue;
            }
            const op = this.code.body.row(next).operation;
            if (this.code.fails(next) || !this.code.completes(next) || !is<Copy | Borrow>(op)) {
                return true;
            }
        }
        return false;
    }

    private activation(child: Child, use: ProofUse): Activation {
        const subject = use.subject;
        const site = use.site;
        const parent = this.points.parent(child.expression);
        if (
            !is<Id<Slot>>(subject) ||
            !is<Id<OperationRow>>(site) ||
            !is<ExpressionRef>(parent) ||
            this.makers.waitingLoan(subject) === null
        ) {
            return new Immediate();
        }
        const op = this.code.body.row(site).operation;
        const row = rowAt(this.code.body.structure().expressions, parent.position);
        const kind: borrow<ExpressionKind<Child, Target, Pause> | OpenQuotation | OpenScalar> = row.kind;
        if (!is<Call>(op) || !is<Invoke<Child, Target>>(kind)) {
            return new Immediate();
        }
        const offset: uint32 = kind.receiver === null ? 0 : 1;
        let index = op.inputs.count;
        for (let i: uint32 = 0; i < op.inputs.count; i += 1) {
            const slot = this.code.body.taken(this.code.body.at(op.inputs, i));
            if (is<Id<Slot>>(slot) && slot.same(subject)) {
                index = i;
            }
        }
        if (index === op.inputs.count) {
            return new Immediate();
        }
        let joint = createList<ExpressionRef>();
        for (let i: uint32 = 0; i < op.inputs.count; i += 1) {
            if (index === i || jointActivation(this.code, this.makers, site, index, i)) {
                const receiver = kind.receiver;
                const ref =
                    i === 0 && receiver !== null ? receiver.expression : rowAt(kind.inputs, i - offset).expression;
                appendRow(joint, this.local(ref));
            }
        }
        if (rowCount(joint) > 1) {
            return new Simultaneous(move(joint));
        }
        if (index + 1 < op.inputs.count) {
            return new Deferred(this.local(rowAt(kind.inputs, rowCount(kind.inputs) - 1).expression));
        }
        return new Immediate();
    }

    use(child: Child): Use {
        const ref = child.expression;
        const keys = this.points.takes(ref);
        const place = this.points.place(ref);
        let support = createList<Support>();
        let save: BindingRef | null = null;
        let backing: PlaceId | null = null;
        let last = keys.count() !== 0;
        const action = rowAt(this.modes, ref.position);
        let mode = child.mode;
        let activation: Activation | null = null;
        for (let i: uint32 = 0; i < keys.count(); i += 1) {
            const key = keys.at(i);
            const use = this.code.use(key);
            if (use.action.same(useTake)) {
                mode = use.access;
            }
            const final = this.finalUse(key);
            last = last && final;
            for (let j: uint32 = 0; j < use.support.count; j += 1) {
                const right = this.code.support(this.code.at(use.support, j));
                appendRow(support, translated(this, right, final));
            }
            if (keys.count() === 1) {
                backing = wholeBacking(this.code, use);
                const home =
                    is<Lend>(action) && backing !== null
                        ? this.producedHome(ref, wholeSlot(this.code.body, backing))
                        : null;
                save = home ?? this.saved(use);
                if (is<Lend>(action)) {
                    activation = this.activation(child, use);
                }
            }
        }
        if (is<SelectOnly>(action)) {
            save = this.selectedHome(ref) ?? save;
        }
        if (activation === null && is<Lend>(action)) {
            activation = new Immediate();
        }
        const take = child.take;
        const parent = take.node;
        let retained = false;
        const tree = this.code.body.structure();
        if (is<StatementRef>(parent)) {
            const row = rowAt(tree.statements, parent.position);
            retained =
                (is<Choose<Child>>(row.kind) &&
                    row.kind.subject.expression.position === ref.position &&
                    this.subjects.at(ref.position) === 0) ||
                (is<Traversal<Child, Pause, Point>>(row.kind) &&
                    is<Cursor<Child>>(row.kind.protocol) &&
                    row.kind.source.expression.position === ref.position);
        } else {
            const row = rowAt(tree.expressions, parent.position);
            retained = is<TypeTest<Child>>(row.kind) && is<Acquire>(rowAt(row.site.phases, take.phase));
            if (
                is<Projection<Child>>(row.kind) &&
                is<AtIndex<Child>>(row.kind.part) &&
                row.kind.part.selector.expression.position === ref.position
            ) {
                save = this.indexSave(row.kind.part.bounds) ?? save;
            } else if (
                is<Invoke<Child, Target>>(row.kind) &&
                insertion(row.kind.target) &&
                rowAt(row.kind.inputs, 1).expression.position === ref.position
            ) {
                for (let i: uint32 = 0; i < rowCount(row.site.phases); i += 1) {
                    if (is<Check>(rowAt(row.site.phases, i))) {
                        save = this.indexSave(new Point(parent, i)) ?? save;
                    }
                }
            }
        }
        if (retained) {
            if (this.points.count(take) !== 1) {
                throw new Error("Missing subject acquisition");
            }
            const op = this.code.body.row(this.points.operation(take, 0)).operation;
            const slot = is<Write>(op) ? wholeSlot(this.code.body, op.place) : null;
            if (slot === null) {
                throw new Error("Missing subject storage");
            }
            save = this.binding(slot);
        }
        const observed = this.point(this.points.observed(ref));
        const test = child.decision;
        const times = new UsePoints(observed, save, this.point(child.take), test === null ? null : this.point(test));
        const locations = new Backing(
            this.place(ref),
            this.selectors(place),
            move(support),
            backing === null ? null : this.location(backing),
        );
        const input = new Operand(this.local(ref), action, mode, last);
        return new Use(input, times, move(locations), move(activation));
    }

    private unchanged(source: SlotId): boolean {
        let seen = zeros(this.selected.loans.nodes.count());
        let pending = new Uint32Vector(this.selected.loans.nodes.count());
        const first = this.selected.loans.nodes.slot(this.number, source);
        seen.replace(first, 1);
        pending.append(first);
        while (pending.count() !== 0) {
            const node = pending.pop();
            if (this.selected.loans.changed(node) || this.selected.loans.replaced(node)) {
                return false;
            }
            for (
                let edge = this.selected.loans.firstFrom(node);
                edge !== 0;
                edge = this.selected.loans.nextFrom(edge)
            ) {
                const next = this.selected.loans.edge(edge - 1).to;
                if (seen.at(next) === 0) {
                    seen.replace(next, 1);
                    pending.append(next);
                }
            }
            for (let edge = this.selected.loans.firstTo(node); edge !== 0; edge = this.selected.loans.nextTo(edge)) {
                const next = this.selected.loans.edge(edge - 1).from;
                if (seen.at(next) === 0) {
                    seen.replace(next, 1);
                    pending.append(next);
                }
            }
        }
        return true;
    }

    private fixedSource(source: Child): boolean {
        const expression = rowAt(this.code.body.structure().expressions, source.expression.position);
        const kind: borrow<ExpressionKind<Child, Target, Pause> | OpenScalar | OpenQuotation> = expression.kind;
        if (!is<Invoke<Child, Target>>(kind) || kind.receiver === null) {
            return false;
        }
        const keys = this.points.takes(kind.receiver.expression);
        if (keys.count() !== 1) {
            return false;
        }
        const subject = this.code.use(keys.at(0)).subject;
        return is<Id<Slot>>(subject) && this.unchanged(subject);
    }

    item(deliver: Point): ItemDelivery {
        const node = deliver.node;
        const tree = this.code.body.structure();
        const point = this.point(deliver);
        if (!is<StatementRef>(node) || this.points.count(deliver) !== 1) {
            throw new Error("Missing traversal delivery");
        }
        const kind: borrow<StatementKind<Child, Pause, Point>> = rowAt(tree.statements, node.position).kind;
        const write = this.code.body.row(this.points.operation(deliver, 0)).operation;
        if (!is<Traversal<Child, Pause, Point>>(kind) || !is<Write>(write) || kind.deliver.phase !== deliver.phase) {
            throw new Error("Invalid traversal delivery");
        }
        const item = wholeSlot(this.code.body, write.place);
        if (item === null || !item.same(rowAt(tree.bindings, kind.item.position).slot)) {
            throw new Error("Traversal delivers to another binding");
        }
        // A cursor is a separate value. Prove stability on the receiver
        // that supplied it, never on the cursor that next() changes.
        let stable = is<Cursor<Child>>(kind.protocol) && this.fixedSource(kind.source);
        let scalar = false;
        for (let i: uint32 = 0; i < this.points.count(kind.request); i += 1) {
            const op = this.code.body.row(this.points.operation(kind.request, i)).operation;
            if (is<Advance>(op)) {
                scalar = is<Scalar>(op.item);
                stable = scalar || (is<Element>(op.item) && this.unchanged(op.source));
            }
        }
        if (!this.code.body.slot(item).content.owned()) {
            return new ItemDelivery(point, stable, new Lend());
        }
        const input = write.value;
        if (scalar || !is<Id<Slot>>(input) || is<Copy>(this.makers.only(input))) {
            return new ItemDelivery(point, stable, new CopyValue());
        }
        return new ItemDelivery(point, stable, new MoveValue());
    }
}

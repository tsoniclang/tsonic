import { Initializations } from "./flags.js";
import type { StorageUses } from "../selection/storage.js";
import { Id } from "../../../base/identity/id.js";
import { Outline } from "../../rows/outline.js";
import { Uint32Vector, zeros } from "../../../base/identity/uint32-vector.js";
import {
    Call as Invoke,
    Cast,
    Construct,
    FieldGroup,
    Element as AtIndex,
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
    type Action,
    ByFlag,
    Conditional,
    Install,
    RunEnd,
    type Release,
    type Frame,
    frameError,
    frameExhausted,
    frameRequest,
    Replace,
    type Support as ProofSupport,
} from "../../../core/bodies/release.js";
import {
    Choose,
    Cursor,
    Declare,
    Destructure,
    Elements,
    Scalars,
    PatternCheck,
    Protected,
    Split,
    type StatementKind,
    Store,
    Traversal,
    Update,
} from "../../../core/bodies/statements.js";
import {
    Acquire,
    BindingRef,
    type BodyStamp,
    Check,
    ExpressionRef,
    Point,
    ScopeRef,
    StatementRef,
    sameNode,
} from "../../../core/bodies/structure.js";
import { PointUses } from "../../../core/bodies/uses.js";
import { Use, slotOf, useEnd, usePut, useRead, useTake, type Verified } from "../../../core/bodies/verified.js";
import { ClosureBuild, Widen } from "../../../core/operations/build.js";
import { Call, type Target } from "../../../core/operations/call.js";
import { Bound } from "../../../core/operations/compute.js";
import { ListAction, MachineTarget, listInsert, listLen } from "../../../core/operations/machine.js";
import { Advance, Element, Loop, Scalar } from "../../../core/operations/control.js";
import type { OperationId, OperationRow } from "../../../core/operations/operation.js";
import { Borrow, Copy, Write } from "../../../core/operations/transfer.js";
import type { ConstantId } from "../../../core/storage/constant.js";
import {
    ArmStep,
    ElementStep,
    FieldStep,
    Place,
    type PlaceId,
    SharedStep,
    type Step,
} from "../../../core/storage/place.js";
import {
    CaptureSlot,
    InputSlot,
    isResult,
    isTemporary,
    Slot,
    type SlotId,
    SlotUse,
    constantSlot,
} from "../../../core/storage/slot.js";
import { type borrow, Error, is, move, type mut, type origins, type uint32 } from "../../../platform/core.js";
import { appendRow, createList, editRow, type List, rowAt, rowCount } from "../../../platform/list.js";
import { Homes } from "./homes.js";
import { readPassing } from "../../../types/rows/type-rows.js";
import { type Program, siteOf } from "../../rows/program.js";
import type { Facts } from "../selection/facts.js";
import type { KernelLinks } from "../selection/kernel-links.js";
import { Binding, DeclarationSite, Device, type Domain, type InputHome, Lifetime, Sharing, Storage } from "./bodies.js";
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
    Use as ChildUse,
    UsePoints,
    ValueDelivery,
} from "./events.js";
import {
    borrowedCopy,
    requiresSave,
    directSubjects,
    endedSlot,
    jointActivation,
    modeOf,
    stableRead,
    unchangedSource,
    wholeBacking,
} from "./storage.js";

// The typed tree lists every slot, including unnamed verification storage.
// Count an actual producer, never the presence of a binding row.
const needed: uint32 = 1;
const supplied: uint32 = 2;

function requireSlot(marks: mut<Uint32Vector>, slot: SlotId | null): void {
    if (slot !== null && marks.at(slot.position) === 0) {
        marks.replace(slot.position, needed);
    }
}

function requirePlace(code: Verified, marks: mut<Uint32Vector>, id: PlaceId): void {
    requireSlot(marks, slotOf(code, id));
    const place = code.body.place(id);
    for (let i: uint32 = 0; i < place.steps.count; i += 1) {
        const step = code.body.step(code.body.at(place.steps, i));
        if (is<ElementStep>(step) && is<Id<Slot>>(step.index)) {
            requireSlot(marks, step.index);
        }
    }
}

function provide(code: Verified, marks: mut<Uint32Vector>, binding: BindingRef | null): void {
    if (binding !== null) {
        marks.replace(rowAt(code.body.structure().bindings, binding.position).slot.position, supplied);
    }
}

// A replacement can have several routes, but only one verified write.
// Installations matches each route to this same write before publication.
function internalValue(
    code: Verified,
    points: PointUses,
    makers: Fillers,
    states: List<State>,
    counts: Uint32Vector,
    write: OperationId,
    slot: SlotId,
): boolean {
    const state = rowAt(states, slot.position);
    if (
        !points.valid ||
        counts.at(slot.position) !== 1 ||
        state.suspended ||
        state.backing ||
        state.captured ||
        !isTemporary(code.body.slot(slot))
    ) {
        return false;
    }
    const maker = makers.source(slot);
    if (maker === null || !code.reached(maker) || !code.reached(write)) {
        return false;
    }
    const operation = code.body.row(write).operation;
    if (!is<Write>(operation) || !is<Id<Slot>>(operation.value) || !operation.value.same(slot)) {
        return false;
    }
    const tree = code.body.structure();
    const from = tree.link(maker).point;
    const at = tree.link(write).point;
    if (sameNode(from.node, at.node)) {
        return from.phase < at.phase;
    }
    // The handoff itself can be the acquisition into a retained home.
    const child = from.node;
    if (!is<ExpressionRef>(child)) {
        return false;
    }
    const take = points.edge(child).take;
    const node = at.node;
    const phase = is<StatementRef>(node)
        ? rowAt(rowAt(tree.statements, node.position).site.phases, at.phase)
        : rowAt(rowAt(tree.expressions, node.position).site.phases, at.phase);
    return is<Acquire>(phase) && sameNode(node, take.node) && at.phase === take.phase;
}

function cleanupHomes(
    initial: Initializations,
    code: Verified,
    points: PointUses,
    makers: Fillers,
    states: List<State>,
    counts: Uint32Vector,
    computed: mut<Uint32Vector>,
): Uint32Vector {
    let marks = zeros(code.body.slotCount());
    for (let i: uint32 = 0; i < code.actionCount(); i += 1) {
        const id = new Id<Action>(i);
        const work = code.action(id).work;
        if (is<Install>(work)) {
            const place = code.body.place(work.place);
            const root = place.root;
            const separate = initial.owner(id) === null;
            if (place.steps.count === 0 && is<Id<Slot>>(root)) {
                // A direct initialization runs at its producer. It has no
                // separate installation to supply a temporary to cleanup.
                if (separate) {
                    marks.replace(root.position, supplied);
                }
            } else {
                requirePlace(code, marks, points.destination(work.place));
            }
            const value = work.value;
            if (is<Id<Slot>>(value) && separate) {
                if (internalValue(code, points, makers, states, counts, work.write, value)) {
                    computed.replace(work.write.position, 1);
                } else {
                    requireSlot(marks, value);
                }
            }
        } else if (is<RunEnd>(work)) {
            requirePlace(code, marks, points.destination(code.release(work.step).place));
        } else {
            requireSlot(marks, endedSlot(code, id));
        }
    }
    const tree = code.body.structure();
    for (let i: uint32 = 0; i < rowCount(tree.bindings); i += 1) {
        const local = rowAt(tree.bindings, i);
        const slot = code.body.slot(local.slot);
        if (local.declaration !== null || is<InputSlot | CaptureSlot>(slot.role)) {
            marks.replace(local.slot.position, supplied);
        }
    }
    for (let i: uint32 = 0; i < code.body.slotCount(); i += 1) {
        if (isResult(code.body.slot(new Id<Slot>(i)))) {
            marks.replace(i, supplied);
        }
    }
    for (let i: uint32 = 0; i < rowCount(tree.statements); i += 1) {
        const op: borrow<StatementKind<Child, Pause, Point>> = rowAt(tree.statements, i).kind;
        if (is<Declare<Child>>(op)) {
            provide(code, marks, op.binding);
        } else if (is<Destructure<Child>>(op)) {
            provide(code, marks, op.count);
            provide(code, marks, op.skipped);
            for (let j: uint32 = 0; j < rowCount(op.parts); j += 1) {
                const destination = rowAt(op.parts, j).binding;
                if (destination === null) {
                    continue;
                }
                const part = rowAt(tree.bindings, destination.position);
                const slot = part.slot.position;
                // Unpack reserves a checked slot for each field, even for
                // holes. A staging read or individual end still needs it.
                if (
                    part.name !== null ||
                    marks.at(slot) !== 0 ||
                    counts.at(slot) !== 0 ||
                    rowAt(states, slot).demands !== 0
                ) {
                    marks.replace(slot, supplied);
                }
            }
        } else if (is<PatternCheck<Child>>(op) && op.delivery !== null) {
            provide(code, marks, op.delivery.staged);
            provide(code, marks, op.delivery.binding);
        } else if (is<Split<Child>>(op)) {
            provide(code, marks, op.left);
            provide(code, marks, op.right);
        } else if (is<Store<Child>>(op) && op.previous !== null) {
            provide(code, marks, op.previous.saved);
        } else if (is<Update<Child>>(op)) {
            provide(code, marks, op.saved);
        } else if (is<Traversal<Child, Pause, Point>>(op)) {
            provide(code, marks, op.item);
            if (is<Elements>(op.protocol)) {
                provide(code, marks, op.protocol.index);
            } else if (is<Scalars>(op.protocol)) {
                provide(code, marks, op.protocol.index);
            }
        } else if (is<Protected>(op) && op.handler !== null) {
            provide(code, marks, op.handler.error);
        }
    }
    for (let i: uint32 = 0; i < rowCount(tree.expressions); i += 1) {
        const op: borrow<ExpressionKind<Child, Target, Pause> | OpenScalar | OpenQuotation> = rowAt(
            tree.expressions,
            i,
        ).kind;
        if (is<Construct<Child>>(op)) {
            provide(code, marks, op.receiver);
            for (let j: uint32 = 0; j < rowCount(op.parts); j += 1) {
                const part = rowAt(op.parts, j);
                if (is<FieldGroup<Child>>(part)) {
                    provide(code, marks, part.binding);
                    for (let k: uint32 = 0; k < rowCount(part.parts); k += 1) {
                        provide(code, marks, rowAt(part.parts, k));
                    }
                }
            }
        }
    }
    for (let i: uint32 = 0; i < code.frameRowCount(); i += 1) {
        const frame = code.frameRow(new Id<Frame>(i));
        if (frame.ready !== null) {
            marks.replace(frame.ready.position, supplied);
        }
        if (frame.outstanding !== null) {
            marks.replace(frame.outstanding.position, supplied);
        }
    }
    return move(marks);
}

class State {
    captured: boolean;
    changed: boolean;
    conditional: boolean;
    partial: boolean;
    suspended: boolean;
    advance: SlotId | null;
    escapes: boolean;
    written: boolean;
    rights: List<ProofSupport>;
    demands: uint32;
    backing: boolean;

    constructor() {
        this.captured = false;
        this.changed = false;
        this.conditional = false;
        this.partial = false;
        this.suspended = false;
        this.advance = null;
        this.escapes = false;
        this.written = false;
        this.rights = createList<ProofSupport>();
        this.demands = 0;
        this.backing = false;
    }
}

function storageFacts(
    code: Verified,
    selected: Facts,
    number: uint32,
    points: PointUses,
    counts: mut<Uint32Vector>,
): List<State> {
    let states = createList<State>();
    for (let i: uint32 = 0; i < code.body.slotCount(); i += 1) {
        const slot = new Id<Slot>(i);
        const node = selected.loans.nodes.slot(number, slot);
        let state = new State();
        state.conditional = code.conditionalAtFinalizer(slot);
        state.written = selected.loans.changed(node) || selected.loans.replaced(node);
        appendRow(states, move(state));
    }
    for (let id = code.nextReached(0); id !== null; id = code.nextReached(id.position + 1)) {
        inspectOperation(code, id, states);
    }
    // An arm may acquire an owner that is never replaced. Its end
    // still tests for presence after the paths join, even for plain storage.
    for (let i: uint32 = 0; i < code.releaseCount(); i += 1) {
        const release = code.release(new Id<Release>(i));
        if (is<ByFlag>(release.when)) {
            const place = points.valid ? points.destination(release.place) : release.place;
            const slot = wholeSlot(code.body, place);
            if (slot !== null) {
                editRow(states, slot.position).conditional = true;
            }
        }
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
        editRow(states, backing.position).backing = true;
        if (isResult(code.body.slot(at))) {
            editRow(states, backing.position).escapes = true;
        }
    }
    for (let i: uint32 = 0; i < code.useCount(); i += 1) {
        const key = new Id<Use>(i);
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
        if (!use.action.same(usePut)) {
            const count = counts.at(source.position);
            counts.replace(source.position, count + 1);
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
    if (is<Advance>(op)) {
        if (is<Element>(op.item)) {
            editRow(states, op.source.position).advance = op.item.at;
        } else if (is<Scalar>(op.item)) {
            const tree = code.body.structure();
            const node = tree.link(id).point.node;
            if (is<StatementRef>(node)) {
                const row = rowAt(tree.statements, node.position);
                if (is<Traversal<Child, Pause, Point>>(row.kind) && is<Scalars>(row.kind.protocol)) {
                    const index = row.kind.protocol.index;
                    if (index !== null) {
                        editRow(states, op.source.position).advance = rowAt(tree.bindings, index.position).slot;
                    }
                }
            }
        }
    }
    if (is<ClosureBuild>(op)) {
        for (let j: uint32 = 0; j < op.captures.count; j += 1) {
            const capture = code.body.capture(code.body.at(op.captures, j));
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

function insertion(target: Target): boolean {
    return is<MachineTarget>(target) && is<ListAction>(target.operation) && listInsert.same(target.operation.action);
}

// A computation can read its operands before the handoff phase.
// Those reads have no take there. Index them by the producing child,
// using the actual read as the end of the observation interval.
function readObservations(
    code: Verified,
    points: PointUses,
    makers: Fillers,
    outline: Outline,
    states: List<State>,
): Uint32Vector {
    const tree = code.body.structure();
    let saves = zeros(rowCount(tree.expressions));
    if (!points.valid) {
        return move(saves);
    }
    for (let i: uint32 = 0; i < code.useCount(); i += 1) {
        const use = code.use(new Id<Use>(i));
        const site = use.site;
        if (!use.action.same(useRead) || !is<Id<OperationRow>>(site)) {
            continue;
        }
        const subject = use.subject;
        const slot = is<Id<Place>>(subject) ? wholeSlot(code.body, subject) : slotOf(code, subject);
        if (slot === null || !isTemporary(code.body.slot(slot))) {
            continue;
        }
        const maker = makers.source(slot);
        if (maker === null) {
            continue;
        }
        const at = tree.link(maker).point;
        const node = at.node;
        if (
            is<ExpressionRef>(node) &&
            at.phase <= points.observed(node).phase &&
            sameNode(points.parent(node), tree.link(site).point.node) &&
            requiresSave(code, outline, maker, site, rowAt(states, slot.position).suspended)
        ) {
            saves.replace(node.position, slot.position + 1);
        }
    }
    return move(saves);
}

export class Observations {
    private readonly readSaves: Uint32Vector;
    readonly program: borrow<Program, program>;
    readonly selected: borrow<Facts, selected>;
    readonly number: uint32;
    readonly selectedNumber: uint32;
    readonly domain: Domain;
    readonly owner: BodyStamp;
    readonly code: borrow<Verified, program>;
    readonly points: PointUses;
    readonly initial: Initializations;
    readonly unresolved: ExpressionRef | null;
    private readonly subjects: Uint32Vector;
    private readonly consumers: Uint32Vector;
    private readonly modes: List<Access>;
    private readonly homes: Homes;
    private readonly cleanup: Uint32Vector;
    private readonly computed: Uint32Vector;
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
        let counts = zeros(code.body.slotCount());
        let states = storageFacts(code, selected, number, points, counts);
        let homes = new Homes(code);
        if (code.frameRowCount() !== 0) {
            for (let i: uint32 = 0; i < rowCount(states); i += 1) {
                const step = rowAt(states, i).advance;
                if (step !== null && rowAt(states, i).suspended) {
                    homes.retain(new Id<Slot>(i), step);
                    editRow(states, step.position).suspended = true;
                    editRow(states, step.position).written = true;
                }
            }
        }
        this.states = move(states);
        this.subjects = directSubjects(code, points, counts);
        let computed = zeros(code.body.operationCount());
        this.initial = new Initializations(code);
        this.cleanup = cleanupHomes(this.initial, code, points, makers, this.states, counts, computed);
        this.computed = move(computed);
        this.consumers = move(counts);
        this.points = move(points);
        this.homes = move(homes);
        this.makers = move(makers);
        this.outline = new Outline(code.body);
        this.readSaves = readObservations(code, this.points, this.makers, this.outline, this.states);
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

    part(source: BindingRef | null): BindingRef | null {
        if (source === null) {
            return null;
        }
        const slot = rowAt(this.code.body.structure().bindings, source.position).slot;
        return this.cleanup.at(slot.position) === supplied ? this.binding(slot) : null;
    }

    progress(source: BindingRef | null): BindingRef | null {
        return source === null ? null : this.homes.progress(source);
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
        for (let i: uint32 = 0; i < this.homes.slots.count(); i += 1) {
            const slot = new Id<Slot>(this.homes.slots.at(i));
            const row = this.code.body.slot(slot);
            const state = rowAt(this.states, slot.position);
            const node = this.selected.loans.nodes.slot(this.number, slot);
            const replaces = is<InputSlot>(row.role) && row.content.mutable() && storage.replaces(node);
            const sharing = new Sharing(
                storage.requiresAddress(node),
                state.captured && state.changed,
                state.captured,
                state.changed,
                replaces,
                is<InputSlot>(row.role) && !row.content.owned() && storage.storedLoan(node),
            );
            const lifetime = new Lifetime(
                state.conditional,
                state.partial,
                state.suspended,
                state.escapes,
                this.selected.dispatch.directCallOnly(this.number, slot),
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
            const sharing = new Sharing(true, false, false, false, false, false);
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
        const count = rowCount(live);
        for (let i: uint32 = 0; i < count; i += 1) {
            const index = this.homes.progress(rowAt(live, i));
            if (index !== null) {
                addLive(live, marks, index);
            }
        }
        const values = new PendingValues(pending, offer);
        return new Resumption(values, context, move(live), move(support), deliveries(this.code, frame));
    }

    private local(id: ExpressionRef): ExpressionRef {
        return new ExpressionRef(this.owner, id.position);
    }

    private finalUse(key: Id<Use>): boolean {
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
        // A parent's conversion can create the referent of this exact loan.
        const maker = this.makers.source(slot);
        if (maker !== null && this.code.reached(maker) && is<Widen>(this.code.body.row(maker).operation)) {
            const point = this.code.body.structure().link(maker).point;
            const take = this.points.edge(ref).take;
            if (sameNode(point.node, take.node) && point.phase < take.phase) {
                return this.binding(slot);
            }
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

    installSource(row: Install): BindingRef | ConstantId | null {
        const value = row.value;
        if (!is<Id<Slot>>(value)) {
            return value;
        }
        return this.computed.at(row.write.position) === 0 ? this.binding(value) : null;
    }

    private cleanupSave(ref: ExpressionRef, current: BindingRef | null): BindingRef | null {
        if (current !== null && this.cleanup.at(this.homes.slots.at(current.position)) === needed) {
            return current;
        }
        let result: SlotId | null = null;
        const row = rowAt(this.code.body.structure().expressions, ref.position);
        for (let i = rowCount(row.site.phases); i > 0; i -= 1) {
            const at = new Point(ref, i - 1);
            for (let j: uint32 = 0; j < this.points.count(at); j += 1) {
                const id = this.points.operation(at, j);
                const slot = filled(this.code.body, this.code.body.row(id).operation);
                if (
                    slot !== null &&
                    this.cleanup.at(slot.position) === needed &&
                    this.code.reached(id) &&
                    this.code.body.slot(slot).type.same(row.type) &&
                    isTemporary(this.code.body.slot(slot))
                ) {
                    // Never choose between two different results by their order.
                    if (result !== null && !result.same(slot)) {
                        return current;
                    }
                    result = slot;
                }
            }
        }
        return result === null ? current : this.binding(result);
    }

    missingSupply(inputs: List<InputHome>): BindingRef | null {
        const tree = this.code.body.structure();
        let provided = zeros(this.homes.slots.count());
        let count: uint32 = 0;
        for (let i: uint32 = 0; i < provided.count(); i += 1) {
            if (this.cleanup.at(this.homes.slots.at(i)) === needed) {
                count += 1;
                provided.replace(i, 1);
            }
        }
        for (let i: uint32 = 0; i < rowCount(inputs); i += 1) {
            const id = rowAt(inputs, i).home.position;
            if (provided.at(id) !== 0) {
                provided.replace(id, 0);
                count -= 1;
            }
        }
        for (let i: uint32 = 0; count !== 0 && i < rowCount(tree.expressions); i += 1) {
            const ref = new ExpressionRef(tree.owner, i);
            const saved = this.use(this.points.edge(ref)).save;
            if (saved !== null && provided.at(saved.position) !== 0) {
                provided.replace(saved.position, 0);
                count -= 1;
            }
        }
        for (let i: uint32 = 0; count !== 0 && i < provided.count(); i += 1) {
            if (provided.at(i) !== 0) {
                return new BindingRef(this.owner, i);
            }
        }
        return null;
    }

    private saved(ref: ExpressionRef, use: Use, home: BindingRef | null): BindingRef | null {
        const site = use.site;
        const slot = use.subject;
        if (!is<Id<OperationRow>>(site) || !is<Id<Slot>>(slot)) {
            return home;
        }
        const tree = this.code.body.structure();
        const row = rowAt(tree.expressions, ref.position);
        if (
            is<Read>(row.kind) &&
            is<BindingRef>(row.kind.root) &&
            rowAt(tree.bindings, row.kind.root.position).slot.same(slot)
        ) {
            return null;
        }
        const maker = this.makers.source(slot);
        if (maker === null) {
            // Multiple incoming writes can supply one verified operand.
            // Across a suspension the operand itself is the saved reference.
            if (isTemporary(this.code.body.slot(slot)) && rowAt(this.states, slot.position).suspended) {
                return this.binding(slot);
            }
            return home;
        }
        if (use.access.read() && is<Call>(this.code.body.row(site).operation)) {
            const source = borrowedCopy(this.code, this.makers, this.consumers, maker);
            if (source !== null) {
                if (use.until.count === 0 && stableRead(this.code, this.outline, source, site)) {
                    return null;
                }
                return home ?? this.binding(slot);
            }
        }
        return (
            home ??
            (requiresSave(this.code, this.outline, maker, site, rowAt(this.states, slot.position).suspended)
                ? this.binding(slot)
                : null)
        );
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
        return requiresSave(this.code, this.outline, from, to, rowAt(this.states, slot.position).suspended)
            ? this.binding(slot)
            : null;
    }

    private activation(child: Child, use: Use): Activation {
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

    use(child: Child): ChildUse {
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
                save = this.saved(ref, use, home);
                if (is<Lend>(action)) {
                    activation = this.activation(child, use);
                }
            }
        }
        const read = this.readSaves.at(ref.position);
        if (save === null && read !== 0) {
            save = this.binding(new Id<Slot>(read - 1));
        }
        if (is<SelectOnly | Lend>(action)) {
            save = this.selectedHome(ref) ?? save;
        }
        if (activation === null && is<Lend>(action)) {
            activation = new Immediate();
        }
        const take = child.take;
        const parent = take.node;
        let retained = false;
        let traversal = false;
        const tree = this.code.body.structure();
        if (is<StatementRef>(parent)) {
            const row = rowAt(tree.statements, parent.position);
            traversal =
                is<Traversal<Child, Pause, Point>>(row.kind) &&
                (row.kind.source.expression.position === ref.position ||
                    (is<Cursor<Child>>(row.kind.protocol) &&
                        row.kind.protocol.advance.expression.position === ref.position));
            retained =
                traversal ||
                (is<Choose<Child>>(row.kind) &&
                    row.kind.subject.expression.position === ref.position &&
                    this.subjects.at(ref.position) === 0);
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
            if (
                !traversal ||
                this.code.body.slot(slot).content.owned() ||
                rowAt(this.states, slot.position).suspended
            ) {
                save = this.binding(slot);
            }
        }
        const observed = this.point(this.points.observed(ref));
        const test = child.decision;
        const times = new UsePoints(
            observed,
            this.cleanupSave(ref, save),
            this.point(child.take),
            test === null ? null : this.point(test),
        );
        const locations = new Backing(
            this.place(ref),
            this.selectors(place),
            move(support),
            backing === null ? null : this.location(backing),
        );
        const input = new Operand(this.local(ref), action, mode, last);
        return new ChildUse(input, times, move(locations), move(activation));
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
        let stable =
            is<Cursor<Child>>(kind.protocol) &&
            unchangedSource(this.code, this.points, this.selected, this.number, kind.source);
        let scalar = false;
        for (let i: uint32 = 0; i < this.points.count(kind.request); i += 1) {
            const op = this.code.body.row(this.points.operation(kind.request, i)).operation;
            if (is<Advance>(op)) {
                scalar = is<Scalar>(op.item);
                stable =
                    scalar ||
                    (is<Element>(op.item) &&
                        unchangedSource(this.code, this.points, this.selected, this.number, op.source));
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

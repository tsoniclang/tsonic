import type { TypeId } from "../../../types/rows/type-rows.js";
import type { DeviceSupplier } from "../selection/demand.js";
import type { Suggestion } from "../selection/suggestions.js";
import { DelayedReads, type Transfers } from "../selection/transfers.js";
import { Initializations } from "./exits.js";
import { Id } from "../../../base/identity/id.js";
import { Uint32Vector, zeros } from "../../../base/identity/uint32-vector.js";
import { Construct, FieldGroup, type ExpressionKind } from "../../../core/bodies/expressions.js";
import { filled, Fillers, wholeSlot } from "../../../core/bodies/fillers.js";
import { type Child, type Pause, OpenScalar, OpenQuotation } from "../../../core/bodies/links.js";
import {
    type Action,
    ByFlag,
    Conditional,
    Install,
    RunEnd,
    type Release,
    Start,
    Possible,
    type Frame,
    Replace,
    type Support as ProofSupport,
} from "../../../core/bodies/release.js";
import {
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
    ExpressionRef,
    Point,
    ScopeRef,
    StatementRef,
    sameNode,
    samePoint,
} from "../../../core/bodies/structure.js";
import { PointUses } from "../../../core/bodies/uses.js";
import {
    Use,
    slotOf,
    useEnd,
    useChange,
    useLend,
    usePut,
    useRead,
    useTake,
    type Verified,
} from "../../../core/bodies/verified.js";
import { ClosureBuild, Join } from "../../../core/operations/build.js";
import { Call, type Target } from "../../../core/operations/call.js";
import type { CallSignature, Input } from "../../../core/storage/signature.js";
import type { InstanceKey } from "../../../core/storage/key.js";
import { Arithmetic, Compare, Compute, Not, Test, Unary } from "../../../core/operations/compute.js";
import { Advance, Choose, Element, Loop, Scalar } from "../../../core/operations/control.js";
import { type OperationId, OperationRow } from "../../../core/operations/operation.js";
import { Borrow, Copy, Write } from "../../../core/operations/transfer.js";
import { roleImplicitCopy } from "../../../core/storage/origin.js";
import { ElementStep, Place, type PlaceId } from "../../../core/storage/place.js";
import {
    CaptureSlot,
    InputSlot,
    isLocal,
    isResult,
    isTemporary,
    Slot,
    type SlotId,
} from "../../../core/storage/slot.js";
import {
    type borrow,
    Error,
    type ImplicitlyCopyable,
    is,
    move,
    type mut,
    type uint32,
} from "../../../platform/core.js";
import { appendRow, createList, editRow, type List, rowAt, rowCount } from "../../../platform/list.js";
import { kindBoolean, kindChar, kindString } from "../../../types/domains/domains.js";
import { compareIdentity, compareExternal, PlainSubject } from "../../../types/domains/operators.js";
import type { Program, SourceSite } from "../../rows/program.js";
import type { Facts } from "../selection/facts.js";
import { Outline } from "../../rows/outline.js";
import { Initializers } from "../selection/initializers.js";
import { choiceSource, DeclarationLoans } from "../selection/sources.js";
import { endedSlot, plainFields, readHandoffs, requiresSave } from "./storage.js";

export class DeclarationSite implements ImplicitlyCopyable {
    declared: TypeId | null;
    lendInitial: boolean;
    readonly site: SourceSite;
    readonly declaration: StatementRef | null;
    temporary: boolean;
    readonly name: string | Suggestion;
    readonly scope: ScopeRef;
    readonly supplier: DeviceSupplier | null;

    constructor(
        site: SourceSite,
        declaration: StatementRef | null,
        name: string | Suggestion,
        scope: ScopeRef,
        supplier: DeviceSupplier | null,
    ) {
        this.lendInitial = false;
        this.declared = null;
        this.supplier = supplier;
        this.site = site;
        this.declaration = declaration;
        this.temporary = false;
        this.name = name;
        this.scope = scope;
    }
}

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
function internalValue(code: Verified, points: PointUses, makers: Fillers, write: OperationId, slot: SlotId): boolean {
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

// A single write can have several routes through a finalizer. An end
// or test before Install on any one route rules out a direct operand.
function immediateStores(code: Verified): Uint32Vector {
    let stores = zeros(code.body.operationCount());
    for (let i: uint32 = 0; i < code.startCount(); i += 1) {
        const id = new Id<Start>(i);
        const at = code.start(id).site;
        const answer = code.answer(id);
        if (!is<Replace>(at) || !is<Possible>(answer) || stores.at(at.write.position) === 2) {
            continue;
        }
        const first = code.route(answer.route).first;
        const work = first === null ? null : code.action(first).work;
        const immediate = is<Install>(work) && work.write.same(at.write);
        stores.replace(at.write.position, immediate ? 1 : 2);
    }
    return move(stores);
}

function directStore(code: Verified, points: PointUses, outline: Outline, makers: Fillers, work: Install): boolean {
    const tree = code.body.structure();
    const at = tree.link(work.write).point;
    const parent = at.node;
    if (!is<StatementRef>(parent) || !is<Id<Slot>>(work.value) || !code.reached(work.write)) {
        return false;
    }
    const row = rowAt(tree.statements, parent.position);
    if (!is<Store<Child>>(row.kind) || row.kind.condition !== null || row.kind.previous !== null) {
        return false;
    }
    const child = row.kind.value.expression;
    const single = makers.source(work.value);
    const choice = single === null ? choiceSource(code, points, child) : null;
    const maker = single ?? (choice !== null && choice.slot.same(work.value) ? choice.decision : null);
    if (maker === null || !code.reached(maker)) {
        return false;
    }
    // A choice completes at its test's decision, a different occurrence.
    if (single !== null) {
        const from = tree.link(single).point;
        if (!sameNode(from.node, child) || from.phase > points.observed(child).phase) {
            return false;
        }
    }
    const operand = points.edge(child);
    return (
        samePoint(row.kind.install, at) &&
        samePoint(operand.take, row.kind.replace) &&
        operand.decision === null &&
        operand.convert === null &&
        !requiresSave(code, outline, maker, work.write, null)
    );
}

function supplies(code: Verified, counts: Uint32Vector, states: List<SlotState>, marks: mut<Uint32Vector>): void {
    const tree = code.body.structure();
    for (let i: uint32 = 0; i < rowCount(tree.bindings); i += 1) {
        const local = rowAt(tree.bindings, i);
        const slot = code.body.slot(local.slot);
        if (!isTemporary(slot) && (local.declaration !== null || is<InputSlot | CaptureSlot>(slot.role))) {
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
                const name = code.body.slot(part.slot).name;
                // Even a hole in an unpack can need storage for a staging read or an individual end.
                if (
                    (name !== null && name.text !== null) ||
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
}

export class SlotState {
    captured: boolean;
    changed: boolean;
    conditional: boolean;
    partial: boolean;
    takesWholeCapture: boolean;
    readOnlyInput: boolean;
    initialLoan: Uint32Vector | null;
    consumed: boolean;
    suspended: boolean;
    advance: SlotId | null;
    escapes: boolean;
    stable: boolean;
    written: boolean;
    rights: List<ProofSupport>;
    demands: uint32;
    backing: boolean;

    constructor() {
        this.captured = false;
        this.changed = false;
        this.conditional = false;
        this.partial = false;
        this.takesWholeCapture = false;
        this.readOnlyInput = false;
        this.initialLoan = null;
        this.consumed = false;
        this.suspended = false;
        this.advance = null;
        this.escapes = false;
        this.stable = true;
        this.written = false;
        this.rights = createList<ProofSupport>();
        this.demands = 0;
        this.backing = false;
    }

    singleDemand(): boolean {
        return (
            this.demands === 1 &&
            !this.conditional &&
            !this.partial &&
            !this.backing &&
            !this.captured &&
            !this.escapes &&
            !this.suspended
        );
    }
}

// A local can be initialized and never read. Take its incoming rights
// from the transfer itself, before a later use could narrow the choice.
function localLoan(code: Verified, use: Use, states: mut<List<SlotState>>): void {
    const destination = use.recipient;
    if (!use.action.same(useTake) || use.access.owned() || !is<Id<Place>>(destination)) {
        return;
    }
    const slot = wholeSlot(code.body, destination);
    if (slot === null) {
        return;
    }
    const row = code.body.slot(slot);
    if (!isLocal(row) || row.content.owned()) {
        return;
    }
    for (let i: uint32 = 0; i < use.support.count; i += 1) {
        const right = code.support(code.at(use.support, i));
        if (wholeSlot(code.body, right.at) !== null) {
            appendRow(editRow(states, slot.position).rights, right);
        }
    }
}

// Copy is itself a verified Read, even when the copy later leaves the body.
// Only a scalar projection severs the connection to an aggregate input.
// A whole scalar still has to pass the checks on its consumers.
function scalar(program: Program, slot: Slot): boolean {
    const kind = program.types.kind(slot.type);
    return kind.numeric() || kind.same(kindBoolean) || kind.same(kindChar) || kind.same(kindString);
}

function loanFreeResult(selected: Facts, signature: CallSignature): boolean {
    return signature.content.owned() && !selected.contents.containsLoan(signature.result);
}

// The address only has to survive the call. A copy made by the callee
// is independent. The stronger readOnlyInput contract is checked separately.
function immediateInput(program: Program, selected: Facts, code: Verified, call: Call, use: Use): Id<Input> | null {
    const target = call.target;
    const subject = use.subject;
    if (
        !is<Id<InstanceKey>>(target) ||
        !is<Id<Slot>>(subject) ||
        !use.action.same(useTake) ||
        !use.access.read() ||
        use.until.count !== 0 ||
        use.order >= call.inputs.count
    ) {
        return null;
    }
    const actual = code.body.taken(code.body.at(call.inputs, use.order));
    if (!is<Id<Slot>>(actual) || !actual.same(subject)) {
        return null;
    }
    const form = selected.bodies.form(program, selected.bodies.instance(target));
    const signature = program.instance(target).signature;
    const origins = program.types.binding(signature.origins);
    if (
        form.waits ||
        form.yields ||
        signature.inputs.count !== call.inputs.count ||
        (origins.count() === 0 && !loanFreeResult(selected, signature)) ||
        origins.namesInput(signature.receiver, use.order)
    ) {
        return null;
    }
    const formal = program.at(signature.inputs, use.order);
    return program.input(formal).content.read() ? formal : null;
}

function observation(program: Program, selected: Facts, number: uint32, makers: Fillers, use: Use): boolean {
    const code = selected.bodies.code(program, number);
    const site = use.site;
    if (!is<Id<OperationRow>>(site)) {
        return false;
    }
    if (!code.reached(site)) {
        return true;
    }
    const row = code.body.row(site);
    const op = row.operation;
    if (is<Call>(op)) {
        const formal = immediateInput(program, selected, code, op, use);
        const target = op.target;
        return (
            formal !== null &&
            selected.index.job(number, site) === null &&
            is<Id<InstanceKey>>(target) &&
            loanFreeResult(selected, program.instance(target).signature) &&
            selected.readsInput(formal)
        );
    }
    // PointUses follows these unique temporary producers back to the input
    // on every consumer. Storage, escape and effective moves still disqualify it.
    if (is<Borrow>(op)) {
        return (
            use.action.same(useLend) &&
            op.access.read() &&
            isTemporary(code.body.slot(op.result)) &&
            makers.source(op.result) !== null
        );
    }
    if (!use.action.same(useRead)) {
        return false;
    }
    if (is<Copy>(op)) {
        const result = code.body.slot(op.result);
        return (
            isTemporary(result) &&
            (scalar(program, result) || (row.origin.role.same(roleImplicitCopy) && makers.source(op.result) !== null))
        );
    }
    if (is<Compare>(op)) {
        const subject = op.subject;
        return !is<PlainSubject>(subject) || (!subject.same(compareIdentity) && !subject.same(compareExternal));
    }
    return is<Compute | Choose>(op);
}

function detached(program: Program, code: Verified, source: SlotId, input: SlotId): boolean {
    const value = code.body.slot(source);
    return value.content.owned() && scalar(program, value) && !scalar(program, code.body.slot(input));
}

function observesValue(program: Program, selected: Facts, number: uint32, initial: Initializers, use: Use): boolean {
    const site = use.site;
    if (!is<Id<OperationRow>>(site) || !use.action.same(useTake) || use.until.count !== 0) {
        return false;
    }
    const code = selected.bodies.code(program, number);
    const op = code.body.row(site).operation;
    if (is<Write>(op)) {
        // The new constant can keep its own copy. If it also borrows,
        // its consumers keep the full declaration chain alive.
        const target = wholeSlot(code.body, op.place);
        const subject = use.subject;
        return (
            target !== null &&
            is<Id<Slot>>(subject) &&
            is<Id<Slot>>(op.value) &&
            subject.same(op.value) &&
            initial.sources(program, selected, target) !== null
        );
    }
    return (
        is<Join>(op) ||
        (is<Call>(op) &&
            selected.index.job(number, site) === null &&
            immediateInput(program, selected, code, op, use) !== null)
    );
}

// One traversal of verified uses supplies both the direct consumer count
// and the transitive demands on each slot.
class StorageFacts {
    states: List<SlotState>;
    readonly counts: Uint32Vector;

    constructor(program: Program, selected: Facts, number: uint32, points: PointUses, makers: Fillers) {
        const code = selected.bodies.code(program, number);
        let counts = zeros(code.body.slotCount());
        const initial = new Initializers(code, points, makers);
        let states = createList<SlotState>();
        for (let i: uint32 = 0; i < code.body.slotCount(); i += 1) {
            const slot = new Id<Slot>(i);
            const node = selected.loans.nodes.slot(number, slot);
            let state = new SlotState();
            state.conditional = code.conditionalAtFinalizer(slot);
            state.suspended = selected.lifetimes.suspended(node);
            state.written = selected.loans.changed(node) || selected.loans.replaced(node);
            state.stable = points.valid && !state.written;
            if (state.stable) {
                state.initialLoan = initial.sources(program, selected, slot);
            }
            appendRow(states, move(state));
        }
        for (let i: uint32 = 0; i < code.body.inputs.count; i += 1) {
            const input = code.body.at(code.body.inputs, i);
            editRow(states, input.position).readOnlyInput = points.valid;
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
            localLoan(code, use, states);
            const source = slotOf(code, use.subject);
            // Include saved selectors and dependent backings in the same demand count.
            // A later end has a use of its own, even when it runs on a failed exit.
            if (!use.action.same(usePut) && points.valid) {
                const needed = points.supporting(key);
                for (let k: uint32 = 0; k < needed.count(); k += 1) {
                    const slot = needed.at(k);
                    let state: mut<SlotState> = editRow(states, slot.position);
                    state.demands += 1;
                    if (use.action.same(useChange) || use.access.mutable()) {
                        state.stable = false;
                    }
                    if (
                        state.initialLoan !== null &&
                        !observesValue(program, selected, number, initial, use) &&
                        !(source !== null && detached(program, code, source, slot)) &&
                        !observation(program, selected, number, makers, use)
                    ) {
                        state.initialLoan = null;
                    }
                    if (state.readOnlyInput && !observation(program, selected, number, makers, use)) {
                        // A transfer of an independent scalar field value does
                        // not transfer its containing input or any loan of it.
                        state.readOnlyInput = source !== null && detached(program, code, source, slot);
                    }
                }
            }
            if (source === null) {
                continue;
            }
            if (!use.action.same(usePut)) {
                const count = counts.at(source.position);
                counts.replace(source.position, count + 1);
            }
            const subject = use.subject;
            if (is<Id<Place>>(subject) && code.body.place(subject).steps.count !== 0) {
                if (use.action.same(useTake) || use.action.same(useEnd)) {
                    editRow(states, source.position).partial = true;
                }
            } else if (use.action.same(useTake) && use.access.owned()) {
                editRow(states, source.position).consumed = true;
                const slot = code.body.slot(source);
                if (is<CaptureSlot>(slot.role) && slot.content.owned()) {
                    editRow(states, source.position).takesWholeCapture = true;
                }
            }
        }
        this.counts = move(counts);
        this.states = move(states);
    }
}

function inspectOperation(code: Verified, id: OperationId, states: mut<List<SlotState>>): void {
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
                let state: mut<SlotState> = editRow(states, slot.position);
                // The acquisition already counts a Copy or Move from the source.
                // Only a capture that keeps a loan needs the original binding.
                if (!code.body.slot(capture.value).content.owned()) {
                    state.captured = true;
                }
                state.readOnlyInput = false;
                state.initialLoan = null;
            }
        }
    }
    if (is<Write>(op)) {
        const target = slotOf(code, op.place);
        if (target !== null) {
            let state: mut<SlotState> = editRow(states, target.position);
            const tree = code.body.structure();
            const node = tree.link(id).point.node;
            if (is<StatementRef>(node)) {
                const item = rowAt(tree.statements, node.position);
                if (
                    !is<Declare<Child>>(item.kind) ||
                    !rowAt(tree.bindings, item.kind.binding.position).slot.same(target)
                ) {
                    state.stable = false;
                }
            } else {
                state.stable = false;
            }
            state.written = true;
            state.readOnlyInput = false;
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
            let state: mut<SlotState> = editRow(states, slot.position);
            if (place.parts !== null) {
                state.partial = true;
            }
        }
    }
}

// Only a real declaration can replace its implicit copy with a loan.
// Preserve the checked copy at downstream reads rather than upgrading
// a last observation of that loan to a move.
function available(code: Verified, states: List<SlotState>, sources: Uint32Vector): boolean {
    for (let i: uint32 = 0; i < sources.count(); i += 1) {
        const owner = code.body.place(new Id<Place>(sources.at(i))).root;
        if (!is<Id<Slot>>(owner)) {
            return false;
        }
        const input = rowAt(states, owner.position);
        if (
            !input.stable ||
            input.suspended ||
            input.escapes ||
            input.captured ||
            input.partial ||
            input.consumed ||
            input.conditional
        ) {
            return false;
        }
    }
    return true;
}

function initialLoans(code: Verified, states: List<SlotState>): DeclarationLoans | null {
    const tree = code.body.structure();
    let lent: DeclarationLoans | null = null;
    for (let i: uint32 = 0; i < rowCount(tree.bindings); i += 1) {
        const row = rowAt(tree.bindings, i);
        if (row.declaration === null || isTemporary(code.body.slot(row.slot))) {
            continue;
        }
        const local = rowAt(states, row.slot.position);
        const source: borrow<Uint32Vector | null> = local.initialLoan;
        if (
            source === null ||
            !local.stable ||
            local.suspended ||
            local.escapes ||
            local.captured ||
            local.conditional ||
            local.partial ||
            local.demands === 0
        ) {
            continue;
        }
        if (!available(code, states, source)) {
            continue;
        }
        if (lent === null) {
            lent = new DeclarationLoans(rowCount(states));
        }
        lent.add(row.slot, source);
    }
    return move(lent);
}

// Bind the checked slots once. Some homes belong to the verifier and
// have no source declaration. Keep these after the source bindings.
export class Homes {
    readonly delayed: DelayedReads;
    readonly slots: Uint32Vector;
    readonly scopes: Uint32Vector;
    readonly initial: Initializations;
    readonly outline: Outline;
    private storage: StorageFacts;
    private readonly counters: Uint32Vector;
    private readonly marks: Uint32Vector;
    private readonly writes: Uint32Vector;
    private readonly positions: Uint32Vector;

    constructor(program: Program, selected: Facts, number: uint32, points: PointUses, makers: Fillers) {
        const code = selected.bodies.code(program, number);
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
        let storage = new StorageFacts(program, selected, number, points, makers);
        let counters = zeros(count);
        if (code.frameRowCount() !== 0) {
            for (let i: uint32 = 0; i < rowCount(storage.states); i += 1) {
                const step = rowAt(storage.states, i).advance;
                if (step !== null && rowAt(storage.states, i).suspended) {
                    counters.replace(positions.at(i) - 1, positions.at(step.position));
                    editRow(storage.states, step.position).suspended = true;
                    editRow(storage.states, step.position).written = true;
                }
            }
        }

        const initial = new Initializations(code);
        const immediate = immediateStores(code);
        const outline = new Outline(code.body);
        let computed = zeros(code.body.operationCount());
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
                    const state = rowAt(storage.states, value.position);
                    if (
                        points.valid &&
                        storage.counts.at(value.position) === 1 &&
                        !state.suspended &&
                        !state.backing &&
                        !state.captured &&
                        isTemporary(code.body.slot(value)) &&
                        (internalValue(code, points, makers, work.write, value) ||
                            (immediate.at(work.write.position) === 1 &&
                                state.singleDemand() &&
                                rowCount(state.rights) === 0 &&
                                directStore(code, points, outline, makers, work)))
                    ) {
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
        supplies(code, storage.counts, storage.states, marks);
        this.delayed = new DelayedReads(
            initialLoans(code, storage.states),
            readHandoffs(code, outline, points, makers, storage.counts),
        );
        this.slots = move(slots);
        this.positions = move(positions);
        this.scopes = move(scopes);
        this.storage = move(storage);
        this.counters = move(counters);
        this.initial = move(initial);
        this.outline = move(outline);
        this.writes = move(computed);
        this.marks = move(marks);
    }

    transferred(this: mut<Homes>, transfers: Transfers): Uint32Vector {
        let movedPlaces = new Uint32Vector(0xffff_ffff);
        const code: borrow<Verified> = transfers.code;
        for (let id = code.nextReached(0); id !== null; id = code.nextReached(id.position + 1)) {
            if (!transfers.moves(id)) {
                continue;
            }
            const op = code.body.row(id).operation;
            if (is<Copy>(op)) {
                const place = code.body.place(op.place);
                const root = place.root;
                if (is<Id<Slot>>(root)) {
                    let state: mut<SlotState> = editRow(this.storage.states, root.position);
                    state.readOnlyInput = false;
                    if (place.steps.count !== 0) {
                        state.partial = true;
                        movedPlaces.append(op.place.position);
                    }
                }
            }
        }
        return move(movedPlaces);
    }

    immediateRead(program: Program, selected: Facts, number: uint32, use: Use, maker: OperationId): boolean {
        const site = use.site;
        const loan = use.subject;
        if (!is<Id<OperationRow>>(site) || !is<Id<Slot>>(loan) || selected.index.job(number, site) !== null) {
            return false;
        }
        const code = selected.bodies.code(program, number);
        const call = code.body.row(site).operation;
        if (!is<Call>(call) || immediateInput(program, selected, code, call, use) === null || !code.reached(maker)) {
            return false;
        }
        const instruction = code.body.row(maker);
        const op = instruction.operation;
        if (!is<Arithmetic | Unary | Not | Compare | Test | Call>(op)) {
            return false;
        }
        const value = filled(code.body, instruction.operation);
        if (value === null || !isTemporary(code.body.slot(value)) || !isTemporary(code.body.slot(loan))) {
            return false;
        }
        const kind = program.types.kind(code.body.slot(value).type);
        if (!kind.numeric() && !kind.same(kindBoolean) && !kind.same(kindChar)) {
            return false;
        }
        const state = this.state(value);
        const right = this.state(loan);
        return (
            this.storage.counts.at(value.position) === 1 &&
            this.storage.counts.at(loan.position) === 1 &&
            state.stable &&
            !state.captured &&
            !state.suspended &&
            !state.escapes &&
            !state.conditional &&
            !state.partial &&
            !right.captured &&
            !right.suspended &&
            !right.escapes &&
            !right.conditional &&
            !right.partial &&
            !this.required(value.position) &&
            !this.required(loan.position) &&
            !requiresSave(code, this.outline, maker, site, null)
        );
    }

    stableInput(program: Program, selected: Facts, number: uint32, source: OperationId, use: Use): boolean {
        const site = use.site;
        if (!is<Id<OperationRow>>(site) || selected.index.job(number, site) !== null) {
            return false;
        }
        const code = selected.bodies.code(program, number);
        const copy = code.body.row(source).operation;
        const call = code.body.row(site).operation;
        if (!is<Copy>(copy) || !is<Call>(call) || immediateInput(program, selected, code, call, use) === null) {
            return false;
        }
        const root = code.body.place(copy.place).root;
        return is<Id<Slot>>(root)
            ? !is<CaptureSlot>(code.body.slot(root).role) && !this.state(root).captured
            : plainFields(code, copy.place, 0);
    }

    lastSupport(code: Verified, points: PointUses, key: Id<Use>): boolean {
        const use = code.use(key);
        const site = use.site;
        if (!is<Id<OperationRow>>(site) || use.until.count !== 0) {
            return false;
        }
        let block = this.outline.spot(site).block;
        while (block !== 0) {
            const parent = new Id<OperationRow>(this.outline.owner(block) - 1);
            if (is<Loop>(code.body.row(parent).operation)) {
                return false;
            }
            block = this.outline.spot(parent).block;
        }
        const support = points.supporting(key);
        for (let i: uint32 = 0; i < support.count(); i += 1) {
            const slot = support.at(i);
            const state = this.state(slot);
            if (state.demands !== 1 || state.suspended || state.captured || state.escapes || state.partial) {
                return false;
            }
        }
        return true;
    }

    consumers(): borrow<Uint32Vector, this> {
        return this.storage.counts;
    }

    lendInitial(slot: SlotId): boolean {
        const lent: borrow<DeclarationLoans | null> = this.delayed.declarations;
        return lent !== null && lent.first(slot) !== 0;
    }

    state(slot: SlotId): borrow<SlotState, this> {
        return rowAt(this.storage.states, slot.position);
    }

    required(position: uint32): boolean {
        return this.marks.at(position) === needed;
    }

    supplied(slot: SlotId): boolean {
        return this.marks.at(slot.position) === supplied;
    }

    computed(write: OperationId): boolean {
        return this.writes.at(write.position) !== 0;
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

    progress(source: BindingRef): BindingRef | null {
        const counter = this.counters.at(source.position);
        return counter === 0 ? null : new BindingRef(source.owner, counter - 1);
    }
}

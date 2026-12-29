import { Id } from "../../../base/identity/id.js";
import { Outline, Spot } from "../../rows/outline.js";
import { Uint32Vector, zeros } from "../../../base/identity/uint32-vector.js";
import { Call as Invoke, type ExpressionKind, Member, SharedField } from "../../../core/bodies/expressions.js";
import { Fillers, wholeSlot } from "../../../core/bodies/fillers.js";
import type { Child, Pause, OpenScalar, OpenQuotation } from "../../../core/bodies/links.js";
import {
    type Action,
    Conditional,
    type Frame,
    frameError,
    frameExhausted,
    frameRequest,
    Replace,
    type Support as ProofSupport,
} from "../../../core/bodies/release.js";
import { type StatementKind, Traversal } from "../../../core/bodies/statements.js";
import {
    BindingRef,
    type BodyStamp,
    ExpressionRef,
    SelectPlace,
    Point,
    ScopeRef,
    StatementRef,
} from "../../../core/bodies/structure.js";
import { PointUses } from "../../../core/bodies/uses.js";
import {
    type Subject,
    Use as ProofUse,
    useChange,
    useEnd,
    useLend,
    usePut,
    useTake,
    type Verified,
} from "../../../core/bodies/verified.js";
import { ClosureBuild } from "../../../core/operations/build.js";
import { Call, type Target } from "../../../core/operations/call.js";
import { Advance, Element, Loop, Scalar, Yield } from "../../../core/operations/control.js";
import type { OperationId, OperationRow } from "../../../core/operations/operation.js";
import { Borrow, Copy, Move, Write } from "../../../core/operations/transfer.js";
import {
    ArmStep,
    ElementStep,
    FieldStep,
    Place,
    type PlaceId,
    SharedStep,
    type Step,
} from "../../../core/storage/place.js";
import { isResult, Slot, type SlotId, SlotUse, constantSlot } from "../../../core/storage/slot.js";
import { type borrow, Error, is, move, type mut, type origins, type uint32 } from "../../../platform/core.js";
import { appendRow, createList, editRow, type List, rowAt, rowCount } from "../../../platform/list.js";
import { readPassing } from "../../../types/rows/type-rows.js";
import type { LoanFlow } from "../../loans/flow.js";
import { SlotAccess } from "../../reads/slot-access.js";
import { type Program, siteOf } from "../../rows/program.js";
import type { Facts } from "../selection/facts.js";
import type { KernelLinks } from "../selection/kernel-links.js";
import {
    Binding,
    CallbackSupplier,
    DeclarationSite,
    Device,
    type Domain,
    Lifetime,
    Sharing,
    Storage,
} from "./bodies.js";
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
import { jointActivation, wholeBacking } from "./storage.js";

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

function slotOf(code: Verified, subject: Subject): SlotId | null {
    if (is<Id<Slot>>(subject)) {
        return subject;
    }
    if (is<Id<Place>>(subject)) {
        const root = code.body.place(subject).root;
        if (is<Id<Slot>>(root)) {
            return root;
        }
    }
    return null;
}

class State {
    address: boolean;
    captured: boolean;
    changed: boolean;
    conditional: boolean;
    partial: boolean;
    suspended: boolean;
    escapes: boolean;
    written: boolean;
    rights: List<ProofSupport>;

    constructor() {
        this.address = false;
        this.captured = false;
        this.changed = false;
        this.conditional = false;
        this.partial = false;
        this.suspended = false;
        this.escapes = false;
        this.written = false;
        this.rights = createList<ProofSupport>();
    }
}

function storageFacts(code: Verified, selected: Facts, number: uint32): List<State> {
    let states = createList<State>();
    const loans: borrow<LoanFlow> = selected.loans;
    for (let i: uint32 = 0; i < code.body.slotCount(); i += 1) {
        const slot = new Id<Slot>(i);
        const node = loans.nodes.slot(number, slot);
        let state = new State();
        state.address = loans.compared(node);
        if (!code.body.slot(slot).content.owned() && loans.firstFrom(node) !== 0) {
            state.address = true;
        }
        state.written = loans.changed(node) || loans.replaced(node);
        appendRow(states, move(state));
    }
    for (let i: uint32 = 0; i < code.supportCount(); i += 1) {
        const right = code.support(new Id<ProofSupport>(i));
        const at = slotOf(code, right.at);
        const backing = slotOf(code, right.backing);
        if (at !== null) {
            appendRow(editRow(states, at.position).rights, right);
        }
        if (backing !== null) {
            editRow(states, backing.position).address = true;
            if (at !== null && isResult(code.body.slot(at))) {
                editRow(states, backing.position).escapes = true;
            }
        }
    }
    for (let id = code.nextReached(0); id !== null; id = code.nextReached(id.position + 1)) {
        inspectOperation(code, id, states);
    }
    for (let i: uint32 = 0; i < code.useCount(); i += 1) {
        const use = code.use(new Id<ProofUse>(i));
        const source = slotOf(code, use.subject);
        if (source === null) {
            continue;
        }
        const target = use.recipient;
        const lent = !code.body.slot(source).content.owned();
        if (lent && (is<Id<Slot>>(target) || is<Id<Place>>(target))) {
            const slot = slotOf(code, target);
            if (slot !== null && !code.body.slot(slot).content.owned()) {
                editRow(states, source.position).address = true;
                if (isResult(code.body.slot(slot))) {
                    editRow(states, source.position).escapes = true;
                }
            }
        }
        if (use.action.same(useLend)) {
            editRow(states, source.position).address = true;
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
            const slot = slotOf(code, capture.source);
            if (slot !== null) {
                let state: mut<State> = editRow(states, slot.position);
                state.captured = true;
                if (!code.body.slot(capture.value).content.owned()) {
                    state.address = true;
                }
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

function access(code: Verified, use: ProofUse): Access {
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
    return use.action.same(useTake) ? new MoveValue() : new CopyValue();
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

export class Observations {
    readonly program: borrow<Program, program>;
    readonly selected: borrow<Facts, selected>;
    readonly number: uint32;
    readonly selectedNumber: uint32;
    readonly domain: Domain;
    readonly owner: BodyStamp;
    readonly code: borrow<Verified, program>;
    readonly points: PointUses;
    private readonly homes: Homes;
    private readonly states: List<State>;
    private readonly makers: origins<Fillers, program>;
    private readonly reads: SlotAccess;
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
        this.points = new PointUses(code);
        this.homes = new Homes(code);
        this.makers = new Fillers(code.body);
        this.reads = new SlotAccess(code);
        this.outline = new Outline(code.body);
        this.states = storageFacts(code, selected, number);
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

    place(expression: ExpressionRef): Location | null {
        const id = this.points.place(expression);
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
        const device = is<Device>(this.domain) ? kernels.capture(this.selectedNumber, slot) : null;
        const supplier = device === null ? null : new CallbackSupplier(device, false, false);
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

    bindings(kernels: KernelLinks): List<Binding> {
        let result = createList<Binding>();
        for (let i: uint32 = 0; i < this.homes.slots.count(); i += 1) {
            const slot = new Id<Slot>(this.homes.slots.at(i));
            const row = this.code.body.slot(slot);
            const state = rowAt(this.states, slot.position);
            const sharing = new Sharing(state.address, state.captured && state.changed, state.captured, state.changed);
            const lifetime = new Lifetime(state.conditional, state.partial, state.suspended, state.escapes);
            const plan = new Storage(sharing, lifetime, this.supports(slot));
            const role = row.role;
            const mutable =
                row.content.mutable() || (state.written && (!is<SlotUse>(role) || !role.same(constantSlot)));
            appendRow(
                result,
                new Binding(this.declaration(slot, i, kernels), row.type, row.content, mutable, move(plan)),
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
            const sharing = new Sharing(true, false, false, false);
            const lifetime = new Lifetime(false, false, this.code.frameRowCount() !== 0, false);
            const plan = new Storage(sharing, lifetime, createList<Support>());
            appendRow(result, new Binding(source, executor, readPassing, false, move(plan)));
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
        const op = this.code.body.row(frame.point).operation;
        let offer: BindingRef | null = null;
        if (is<Yield>(op)) {
            const value = op.value;
            if (is<Id<Slot>>(value)) {
                offer = this.binding(value);
            }
        }
        const values = new PendingValues(pending, offer);
        return new Resumption(values, context, move(live), move(support), deliveries(this.code, frame));
    }

    private local(id: ExpressionRef): ExpressionRef {
        return new ExpressionRef(this.owner, id.position);
    }

    private modeOf(child: Child): Access {
        const tree = this.code.body.structure();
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
        const ids = this.points.takes(ref);
        if (ids.count() !== 0) {
            const use = this.code.use(ids.at(0));
            const subject = use.subject;
            if (is<Id<Slot>>(subject)) {
                const maker = this.makers.only(subject);
                if (is<Copy>(maker)) {
                    return new CopyValue();
                }
                if (is<Move>(maker)) {
                    return new MoveValue();
                }
            }
            return access(this.code, use);
        }
        if (!child.mode.owned()) {
            return new Lend();
        }
        const at = this.points.observed(ref);
        for (let i: uint32 = 0; i < this.points.count(at); i += 1) {
            const op = this.code.body.row(this.points.operation(at, i)).operation;
            if (is<Move>(op)) {
                return new MoveValue();
            }
            if (is<Borrow>(op)) {
                return new Lend();
            }
        }
        return new CopyValue();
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
            if (!this.reads.sole(slot) || state.suspended || state.captured || state.escapes || state.partial) {
                return false;
            }
        }
        return true;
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
        const from = this.outline.spot(maker);
        const to = this.outline.spot(site);
        if (from.block !== to.block || to.position <= from.position || rowAt(this.states, slot.position).suspended) {
            return this.binding(slot);
        }
        for (let i = from.position + 1; i < to.position; i += 1) {
            const next = this.outline.operation(this.code.body, new Spot(from.block, i));
            if (!this.code.reached(next)) {
                continue;
            }
            const op = this.code.body.row(next).operation;
            if (this.code.fails(next) || !this.code.completes(next) || !is<Copy | Borrow>(op)) {
                return this.binding(slot);
            }
        }
        return null;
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
        const action = this.modeOf(child);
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
                save = this.saved(use);
                backing = wholeBacking(this.code, use);
                if (is<Lend>(action)) {
                    activation = this.activation(child, use);
                }
            }
        }
        if (activation === null && is<Lend>(action)) {
            activation = new Immediate();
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
        const loans: borrow<LoanFlow> = this.selected.loans;
        let seen = zeros(loans.nodes.count());
        let pending = new Uint32Vector(loans.nodes.count());
        const first = loans.nodes.slot(this.number, source);
        seen.replace(first, 1);
        pending.append(first);
        while (pending.count() !== 0) {
            const node = pending.pop();
            if (loans.changed(node) || loans.replaced(node)) {
                return false;
            }
            for (let edge = loans.firstFrom(node); edge !== 0; edge = loans.nextFrom(edge - 1)) {
                const next = loans.edge(edge - 1).to;
                if (seen.at(next) === 0) {
                    seen.replace(next, 1);
                    pending.append(next);
                }
            }
            for (let edge = loans.firstTo(node); edge !== 0; edge = loans.nextTo(edge - 1)) {
                const next = loans.edge(edge - 1).from;
                if (seen.at(next) === 0) {
                    seen.replace(next, 1);
                    pending.append(next);
                }
            }
        }
        return true;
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
        let stable = false;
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

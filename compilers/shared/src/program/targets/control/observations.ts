import type { TemplateTypes } from "../../../core/bodies/body.js";
import { BodyNames, Suggestion } from "../selection/suggestions.js";
import { Transfers } from "../selection/transfers.js";
import type { StorageUses } from "../selection/storage.js";
import { Id } from "../../../base/identity/id.js";
import { Uint32Vector, zeros } from "../../../base/identity/uint32-vector.js";
import {
    Call as Invoke,
    Cast,
    Conditional,
    Element as AtIndex,
    type ExpressionKind,
    Literal,
    Member,
    Prefix,
    Projection,
    Read,
    SharedField,
    TypeTest,
} from "../../../core/bodies/expressions.js";
import { filled, Fillers, wholeSlot } from "../../../core/bodies/fillers.js";
import { type Child, type Pause, OpenScalar, OpenQuotation } from "../../../core/bodies/links.js";
import { Install, type Frame, type Support as ProofSupport } from "../../../core/bodies/release.js";
import { Choose, Cursor, Evaluate, type StatementKind, Traversal } from "../../../core/bodies/statements.js";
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
import { Use, slotOf, useRead, useTake, type Verified } from "../../../core/bodies/verified.js";
import { Call, type Target } from "../../../core/operations/call.js";
import { Bound } from "../../../core/operations/compute.js";
import { ListAction, MachineTarget, listInsert, listLen } from "../../../core/operations/machine.js";
import { Advance, Element, Scalar } from "../../../core/operations/control.js";
import type { OperationId, OperationRow } from "../../../core/operations/operation.js";
import { Copy, Write } from "../../../core/operations/transfer.js";
import type { ConstantId } from "../../../core/storage/constant.js";
import type { BodyId, ClosureKey } from "../../../core/storage/key.js";
import {
    ArmStep,
    ElementStep,
    FieldStep,
    Place,
    type PlaceId,
    SharedStep,
    type Step,
} from "../../../core/storage/place.js";
import { InputSlot, isTemporary, Slot, type SlotId, SlotUse, constantSlot } from "../../../core/storage/slot.js";
import { type borrow, Error, is, move, type mut, type origins, type uint32 } from "../../../platform/core.js";
import { appendRow, createList, type List, rowAt, rowCount } from "../../../platform/list.js";
import { DeclarationSite, Homes } from "./homes.js";
import { type PassingMode, readPassing } from "../../../types/rows/type-rows.js";
import { type Program, siteOf } from "../../rows/program.js";
import type { Facts } from "../selection/facts.js";
import type { KernelLinks } from "../selection/kernel-links.js";
import { Binding, Device, type Domain, type InputHome, Lifetime, Occupancy, Sharing, Storage } from "./bodies.js";
import {
    type Access,
    type Activation,
    ArmPath,
    Backing,
    type Component,
    CopyValue,
    Deferred,
    Deref,
    Separation,
    FieldPath,
    Immediate,
    ItemDelivery,
    Lend,
    Location,
    MeasuredLength,
    MoveValue,
    Operand,
    PendingValues,
    Resumption,
    SavedIndex,
    SelectOnly,
    Simultaneous,
    Support,
    Use as ChildUse,
    StableInput,
    UsePoints,
} from "./events.js";
import { frameDeliveries } from "./frames.js";
import {
    beforeSavedOperand,
    producedBacking,
    observationEffect,
    borrowedCopy,
    requiresSave,
    directRights,
    directSubjects,
    jointActivation,
    modeOf,
    unchangedElements,
    unchangedSource,
    separated,
    wholeBacking,
} from "./storage.js";

function component(view: Observations, id: Id<Step>): Component {
    const step = view.code.body.step(id);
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
        const open: borrow<TemplateTypes | null> = view.code.body.rows.template;
        return new ArmPath(step.type, open !== null && id.position < open.steps ? id.position : null);
    }
    return new Deref(step.type);
}

function path(view: Observations, place: Place): List<Component> {
    let part = createList<Component>();
    for (let i: uint32 = 0; i < place.steps.count; i += 1) {
        appendRow(part, component(view, view.code.body.at(place.steps, i)));
    }
    return move(part);
}

function translated(view: Observations, right: ProofSupport, last: boolean): Support {
    const part = path(view, view.code.body.place(right.at));
    return new Support(move(part), view.location(right.backing), right.access, last, right.reborrow);
}

function addLive(rows: mut<List<BindingRef>>, marks: mut<Uint32Vector>, id: BindingRef): void {
    if (marks.at(id.position) === 0) {
        marks.replace(id.position, 1);
        appendRow(rows, id);
    }
}

function insertion(target: Target): boolean {
    return is<MachineTarget>(target) && is<ListAction>(target.operation) && listInsert.same(target.operation.action);
}

function directOperand(homes: Homes, slot: SlotId, use: Use, code: Verified, maker: OperationId): boolean {
    const state = homes.state(slot);
    const only = state.singleDemand() && homes.consumers().at(slot.position) === 1;
    const direct = only && !homes.required(slot.position) && use.until.count === 0;
    return direct && directRights(code, maker, use, state.rights);
}

// Index a pre-handoff read by its producing child. With no take at handoff,
// the read itself ends the observation interval.
function readObservations(code: Verified, points: PointUses, makers: Fillers, homes: Homes): Uint32Vector {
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
        const direct = directOperand(homes, slot, use, code, maker);
        if (
            is<ExpressionRef>(node) &&
            at.phase <= points.observed(node).phase &&
            sameNode(points.parent(node), tree.link(site).point.node) &&
            (homes.state(slot).suspended || requiresSave(code, homes.outline, maker, site, direct ? points : null))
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
    readonly names: origins<BodyNames, program | selected>;
    readonly points: PointUses;
    readonly homes: Homes;
    readonly movedPlaces: Uint32Vector;
    readonly unresolved: ExpressionRef | null;
    private readonly subjects: Uint32Vector;
    private readonly modes: List<Access>;
    private readonly makers: origins<Fillers, program>;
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
        let names = new BodyNames(program, selected.names, code);
        const makers = new Fillers(code.body);
        const points = new PointUses(code, makers);
        let homes = new Homes(program, selected, number, points, makers);
        const transfers = new Transfers(program, code, homes.outline, points, homes.delayed);
        this.movedPlaces = homes.transferred(transfers);
        const tree = code.body.structure();
        let modes = createList<Access>();
        let unresolved: ExpressionRef | null = null;
        if (points.valid) {
            for (let i: uint32 = 0; i < rowCount(tree.expressions); i += 1) {
                const ref = new ExpressionRef(tree.owner, i);
                const action = modeOf(program, transfers, points, makers, points.edge(ref));
                if (action === null) {
                    unresolved = ref;
                    break;
                }
                names.choice(points, ref);
                appendRow<Access>(modes, action);
            }
        }
        this.names = move(names);
        this.unresolved = unresolved;
        this.modes = move(modes);
        this.homes = move(homes);
        this.subjects = directSubjects(code, points, this.homes.consumers());
        this.points = move(points);
        this.makers = move(makers);
        this.readSaves = readObservations(code, this.points, this.makers, this.homes);
    }

    copied(ref: ExpressionRef): boolean {
        return is<CopyValue>(rowAt(this.modes, ref.position));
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
        return this.homes.supplied(slot) ? this.binding(slot) : null;
    }

    progress(source: BindingRef | null): BindingRef | null {
        return source === null ? null : this.homes.progress(source);
    }

    location(id: PlaceId): Location {
        const place = this.code.body.place(id);
        const root = place.root;
        return new Location(is<Id<Slot>>(root) ? this.binding(root) : root, path(this, place));
    }

    // Publish only this check's length invocation. A precomputed pattern count already has a home.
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

    private supports(slot: SlotId, whole: boolean): List<Support> {
        let result = createList<Support>();
        const state = this.homes.state(slot);
        for (let i: uint32 = 0; i < rowCount(state.rights); i += 1) {
            const right = rowAt(state.rights, i);
            if (!whole || wholeSlot(this.code.body, right.at) !== null) {
                appendRow(result, translated(this, right, false));
            }
        }
        return move(result);
    }

    private declaration(slot: SlotId, position: uint32, kernels: KernelLinks): DeclarationSite {
        const supplier = is<Device>(this.domain) ? kernels.supplier(this.selectedNumber, slot) : null;
        const tree = this.code.body.structure();
        const home = this.code.body.slot(slot);
        const name = home.name;
        const scope = this.homes.scope(this.owner, home);
        const root = rowAt(tree.statements, tree.root.position).site.origin;
        let origin = name === null ? root : name.origin;
        const written = name === null ? null : name.text;
        let declaration: StatementRef | null = null;
        if (position < rowCount(tree.bindings)) {
            const local = rowAt(tree.bindings, position);
            const declared = local.declaration;
            if (declared !== null) {
                declaration = new StatementRef(this.owner, declared.position);
                origin = rowAt(tree.statements, declared.position).site.origin;
            }
        }
        const maker = this.makers.source(slot);
        const source: Id<OperationRow> | BodyId = maker === null ? this.selected.bodies.identity(this.number) : maker;
        const value: string | Suggestion = written === null ? this.names.binding(this.points, slot, source) : written;
        let sourceSite = new DeclarationSite(siteOf(this.program, origin), declaration, value, scope, supplier);
        sourceSite.temporary = isTemporary(home);
        sourceSite.lendInitial = !sourceSite.temporary && declaration !== null && this.homes.lendInitial(slot);
        const open: borrow<TemplateTypes | null> = this.code.body.rows.template;
        // Verification appends the error slot and any extra place homes after substitution.
        sourceSite.declared =
            open === null || slot.position >= open.slots.count() ? null : open.slots.at(slot.position);
        return sourceSite;
    }

    bindings(storage: StorageUses, kernels: KernelLinks): List<Binding> {
        const identity = this.selected.bodies.identity(this.number);
        const reusable =
            is<Id<ClosureKey>>(identity) && !this.program.callableOnce(this.program.closure(identity).type);
        let result = createList<Binding>();
        for (let i: uint32 = 0; i < this.homes.slots.count(); i += 1) {
            const slot = new Id<Slot>(this.homes.slots.at(i));
            const row = this.code.body.slot(slot);
            const state = this.homes.state(slot);
            const node = this.selected.loans.nodes.slot(this.number, slot);
            const replaces = is<InputSlot>(row.role) && row.content.mutable() && storage.replaces(node);
            const sharing = new Sharing(
                storage.requiresAddress(node),
                state.captured,
                state.changed,
                replaces,
                row.content.owned() ? null : storage.loans(node),
            );
            const lifetime = new Lifetime(
                new Occupancy(state.conditional, state.partial, reusable && state.takesWholeCapture),
                state.suspended,
                state.escapes,
                this.selected.dispatch.directCallOnly(this.number, slot),
                state.readOnlyInput,
            );
            const required = new Storage(
                sharing,
                lifetime,
                this.supports(slot, false),
                storage.needs(this.number, node),
                storage.requiresBacking(node),
            );
            const role = row.role;
            const written = state.written || (row.content.owned() && storage.replaces(node));
            const mutable = row.content.mutable() || (written && (!is<SlotUse>(role) || !role.same(constantSlot)));
            const site = this.declaration(slot, i, kernels);
            appendRow(result, new Binding(site, row.type, row.content, mutable, move(required)));
        }
        if (this.selected.needsExecutor(this.number) && !is<Device>(this.domain)) {
            const executor = this.selected.driver.executor;
            if (executor === null) {
                throw new Error("Missing executor for selected demand");
            }
            const tree = this.code.body.structure();
            const root = rowAt(tree.statements, tree.root.position);
            const scope = new ScopeRef(this.owner, this.homes.scopes.at(this.code.body.rootScope.position) - 1);
            const site = siteOf(this.program, root.site.origin);
            const source = new DeclarationSite(site, null, new Suggestion("executor", 1), scope, null);
            const sharing = new Sharing(true, false, false, false, null);
            const lifetime = new Lifetime(
                new Occupancy(false, false, false),
                this.code.frameRowCount() !== 0,
                false,
                false,
                false,
            );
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
        return new Resumption(values, context, move(live), move(support), frameDeliveries(this.code, frame));
    }

    private local(id: ExpressionRef): ExpressionRef {
        return new ExpressionRef(this.owner, id.position);
    }

    private producedHome(ref: ExpressionRef, slot: SlotId | null): BindingRef | null {
        const result = producedBacking(this.code, this.points, this.makers, ref, slot);
        return result === null ? null : this.binding(result);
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
        return this.homes.computed(row.write) ? null : this.binding(value);
    }

    private discarded(ref: ExpressionRef): boolean {
        const tree = this.code.body.structure();
        let current = ref;
        while (true) {
            const parent = this.points.parent(current);
            if (is<StatementRef>(parent)) {
                return is<Evaluate<Child>>(rowAt(tree.statements, parent.position).kind);
            }
            const row = rowAt(tree.expressions, parent.position);
            if (!is<Prefix<Child>>(row.kind)) {
                return false;
            }
            if (row.kind.result.expression.position !== current.position) {
                return true;
            }
            current = parent;
        }
    }

    private observation(ref: ExpressionRef, saved: BindingRef | null, discarded: boolean): Point {
        if (saved !== null && discarded) {
            const slot = new Id<Slot>(this.homes.slots.at(saved.position));
            const maker = this.makers.source(slot);
            if (maker !== null && this.homes.required(slot.position) && this.code.reached(maker)) {
                // Completion can end this very result before a later Observe.
                const at = this.code.body.structure().link(maker).point;
                if (sameNode(at.node, ref)) {
                    return at;
                }
            }
        }
        return this.points.observed(ref);
    }

    private cleanupSave(ref: ExpressionRef, current: BindingRef | null): BindingRef | null {
        if (current !== null && this.homes.required(this.homes.slots.at(current.position))) {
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
                    this.homes.required(slot.position) &&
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
            if (this.homes.required(this.homes.slots.at(i))) {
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

    private saved(ref: ExpressionRef, use: Use, home: BindingRef | null): BindingRef | StableInput | null {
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
            if (isTemporary(this.code.body.slot(slot)) && this.homes.state(slot).suspended) {
                return this.binding(slot);
            }
            return home;
        }
        if (use.access.read() && is<Call>(this.code.body.row(site).operation)) {
            const source = borrowedCopy(this.code, this.makers, this.homes.consumers(), maker);
            if (source !== null) {
                const handoffs: borrow<Uint32Vector | null> = this.homes.delayed.handoffs;
                if (handoffs !== null && handoffs.at(source.position) === site.position + 1) {
                    return this.homes.stableInput(this.program, this.selected, this.number, source, use)
                        ? new StableInput()
                        : null;
                }
                return home ?? this.binding(slot);
            }
        }
        if (home !== null) {
            return home;
        }
        const direct = isTemporary(this.code.body.slot(slot)) && directOperand(this.homes, slot, use, this.code, maker);
        return this.homes.state(slot).suspended ||
            requiresSave(this.code, this.homes.outline, maker, site, direct ? this.points : null)
            ? this.binding(slot)
            : null;
    }

    updateSave(old: Point, compute: Point, saved: BindingRef | null): BindingRef | null {
        if (saved === null) {
            throw new Error("Missing verified update snapshot");
        }
        const slot = rowAt(this.code.body.structure().bindings, saved.position).slot;
        if (this.points.count(compute) === 0) {
            return this.homes.state(slot).suspended ? this.binding(slot) : null;
        }
        const from = this.points.operation(old, 0);
        const to = this.points.operation(compute, 0);
        return this.homes.state(slot).suspended || requiresSave(this.code, this.homes.outline, from, to, null)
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

    // Selecting a field does not itself consume the loan returned by
    // the base. Preserve its roots without copying rights of its fields.
    private baseSupport(ref: ExpressionRef, saved: BindingRef): List<Support> {
        const parent = this.points.parent(ref);
        if (is<ExpressionRef>(parent)) {
            const row = rowAt(this.code.body.structure().expressions, parent.position);
            if (is<Projection<Child>>(row.kind) && sameNode(row.kind.base.expression, ref)) {
                const slot = new Id<Slot>(this.homes.slots.at(saved.position));
                if (!this.code.body.slot(slot).content.owned()) {
                    return this.supports(slot, true);
                }
            }
        }
        return createList<Support>();
    }

    private literalEscapes(ref: ExpressionRef, action: Access): boolean {
        if (!is<Lend>(action) || !is<Literal>(rowAt(this.code.body.structure().expressions, ref.position).kind)) {
            return false;
        }
        const keys = this.points.takes(ref);
        for (let i: uint32 = 0; i < keys.count(); i += 1) {
            const slot = slotOf(this.code, this.code.use(keys.at(i)).subject);
            if (slot === null || this.selected.lifetimes.escapes(this.selected.loans.nodes.slot(this.number, slot))) {
                return true;
            }
        }
        return keys.count() === 0;
    }

    private timing(child: Child, saved: BindingRef | null, discarded: boolean, stable: StableInput | null): UsePoints {
        const ref = child.expression;
        const observed = this.point(this.observation(ref, saved, discarded));
        const test = child.decision;
        return new UsePoints(
            observed,
            saved ?? stable,
            this.point(child.take),
            test === null ? null : this.point(test),
            child.convert === null ? null : this.point(child.convert),
        );
    }

    private acquired(take: Point, traversal: boolean, prior: BindingRef | null): BindingRef | null {
        if (this.points.count(take) !== 1) {
            throw new Error("Missing subject acquisition");
        }
        const op = this.code.body.row(this.points.operation(take, 0)).operation;
        const slot = is<Write>(op) ? wholeSlot(this.code.body, op.place) : null;
        if (slot === null) {
            throw new Error("Missing subject storage");
        }
        return !traversal || this.code.body.slot(slot).content.owned() || this.homes.state(slot).suspended
            ? this.binding(slot)
            : prior;
    }

    use(child: Child): ChildUse {
        return this.operand(child, null, false, null);
    }

    // The called function says how it takes the value. That also holds for a constant, which no verified use describes.
    ordered(child: Child, savedLater: boolean, formal: PassingMode | null): ChildUse | null {
        const ref = child.expression;
        if (
            !savedLater ||
            !is<CopyValue | MoveValue>(rowAt(this.modes, ref.position)) ||
            !observationEffect(this.code, this.points, ref)
        ) {
            return this.operand(child, null, savedLater, formal);
        }
        const operand = this.operand(child, beforeSavedOperand(this.code, this.points, ref), true, formal);
        if (operand.save === null) {
            return null;
        }
        return move(operand);
    }

    private loanHome(child: Child, use: Use, backing: PlaceId, immediate: boolean): BindingRef | null {
        const slot = wholeSlot(this.code.body, backing);
        const choice = rowAt(this.code.body.structure().expressions, child.expression.position);
        if (
            slot !== null &&
            this.code.body.slot(slot).content.owned() &&
            is<Conditional<Child>>(choice.kind) &&
            is<Lend>(rowAt(this.modes, choice.kind.yes.expression.position)) &&
            is<Lend>(rowAt(this.modes, choice.kind.no.expression.position))
        ) {
            return null;
        }
        if (slot !== null && immediate && child.convert === null && child.decision === null) {
            const maker = this.makers.source(slot);
            if (maker !== null && this.homes.immediateRead(this.program, this.selected, this.number, use, maker)) {
                return null;
            }
        }
        return this.producedHome(child.expression, slot);
    }

    private operand(child: Child, earlier: SlotId | null, savedLater: boolean, formal: PassingMode | null): ChildUse {
        const ref = child.expression;
        const cut = separated(this.code, this.points, ref);
        const keys = this.points.takes(ref);
        const place = this.points.place(ref);
        let support = createList<Support>();
        let save: BindingRef | null = null;
        let stable: StableInput | null = null;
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
            const final = this.homes.lastSupport(this.code, this.points, key);
            last = last && final;
            for (let j: uint32 = 0; j < use.support.count; j += 1) {
                const right = this.code.support(this.code.at(use.support, j));
                appendRow(support, translated(this, right, final));
            }
            if (keys.count() === 1) {
                backing = wholeBacking(this.code, use);
                let home: BindingRef | null = null;
                if (is<Lend>(action)) {
                    activation = this.activation(child, use);
                    if (backing !== null) {
                        const immediate = !savedLater && place === null && cut === null && is<Immediate>(activation);
                        home = this.loanHome(child, use, backing, immediate);
                    }
                }
                const storage = this.saved(ref, use, home);
                stable = is<StableInput>(storage) && is<CopyValue>(action) ? storage : null;
                save = is<StableInput>(storage) ? null : storage;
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
        let retained: boolean;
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
            save = this.acquired(take, traversal, save);
        }
        if (earlier !== null && save === null) {
            save = this.binding(earlier);
        }
        const saved = this.cleanupSave(ref, save);
        if (is<SelectOnly>(action) && saved !== null && rowCount(support) === 0) {
            support = this.baseSupport(ref, saved);
            last = last && rowCount(support) === 0;
        }
        const discarded = this.discarded(ref);
        const times = this.timing(child, saved, discarded, stable);
        if (is<Lend>(action) && mode.owned()) {
            mode = readPassing;
        }
        mode = formal ?? mode;
        if (is<MoveValue>(action) && place !== null && mode.owned() && rowCount(support) === 0) {
            last = true;
        }
        const locations = new Backing(
            this.selectors(place),
            move(support),
            cut === null ? null : new Separation(this.point(cut.point), cut.index),
            backing === null ? null : this.location(backing),
        );
        const input = new Operand(this.local(ref), action, mode, last, discarded);
        return new ChildUse(input, times, move(locations), move(activation), this.literalEscapes(ref, action));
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
            const request = this.points.operation(kind.request, i);
            const op = this.code.body.row(request).operation;
            if (is<Advance>(op)) {
                scalar = is<Scalar>(op.item);
                stable =
                    scalar ||
                    (is<Element>(op.item) &&
                        unchangedElements(this.code, this.homes.outline, this.selected, this.number, request));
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

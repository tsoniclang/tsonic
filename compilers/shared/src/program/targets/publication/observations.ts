import { Members } from "./members.js";
import { Actions, ActionScope, type Retained } from "../control/exits.js";
import { CopiedIndex, heldReads, keepsIndex } from "./held.js";
import type { Body, TemplateTypes } from "../../../core/bodies/body.js";
import { BodyNames, Suggestion } from "../selection/suggestions.js";
import { Transfers } from "../selection/transfers.js";
import type { StorageUses } from "../selection/storage.js";
import { Id } from "../../../base/identity/id.js";
import { Uint32Vector, zeros } from "../../../base/identity/uint32-vector.js";
import {
    Call as Invoke,
    Element as AtIndex,
    Member,
    Projection,
    SharedField,
} from "../../../core/bodies/expressions.js";
import { Fillers, wholeSlot } from "../../../core/bodies/fillers.js";
import { type Child } from "../../../core/bodies/links.js";
import { type Action, Install, type Frame, type Support as ProofSupport } from "../../../core/bodies/release.js";
import {
    BindingRef,
    type BodyStamp,
    ExpressionRef,
    Point,
    ScopeRef,
    StatementRef,
} from "../../../core/bodies/structure.js";
import { PointUses } from "../../../core/bodies/uses.js";
import { slotOf, type Verified } from "../../../core/bodies/verified.js";
import { Call, type Target } from "../../../core/operations/call.js";
import { ListAction, MachineTarget, listInsert, listLen } from "../../../core/operations/machine.js";
import type { OperationId, OperationRow } from "../../../core/operations/operation.js";
import { Copy } from "../../../core/operations/transfer.js";
import type { Constant, ConstantId } from "../../../core/storage/constant.js";
import type { BodyId, ClosureKey } from "../../../core/storage/key.js";
import {
    ArmStep,
    ElementStep,
    FieldStep,
    stepType,
    Place,
    type PlaceId,
    SharedStep,
    TargetStep,
    type Step,
} from "../../../core/storage/place.js";
import {
    InputSlot,
    Slot,
    type SlotId,
    SlotUse,
    constantSlot,
    isLocal,
    isTemporary,
} from "../../../core/storage/slot.js";
import { type borrow, Error, is, move, type mut, type origins, type uint32 } from "../../../platform/core.js";
import { appendRow, createList, type List, rowAt, rowCount } from "../../../platform/list.js";
import { DeclarationSite, Homes, PublishedProof } from "../control/homes.js";
import { readPassing, type TypeId } from "../../../types/rows/type-rows.js";
import { type Program, siteOf } from "../../rows/program.js";
import type { Facts } from "../selection/facts.js";
import type { KernelLinks } from "../selection/kernel-links.js";
import { Binding, Device, type Domain, Lifetime, Occupancy, Sharing, Storage } from "../control/bodies.js";
import {
    type Access,
    ArmPath,
    type Component,
    CopyValue,
    Deref,
    FieldPath,
    Location,
    MeasuredLength,
    PendingValues,
    Resumption,
    SavedIndex,
    SymbolicLiteral,
    Support,
} from "../control/events.js";
import { frameDeliveries } from "../control/frames.js";
import { directSubjects, modeOf } from "../control/storage.js";

function component(view: Observations, id: Id<Step>): Component {
    const step = view.code.body.step(id);
    const source: borrow<TemplateTypes | null> = view.code.body.rows.template;
    const type =
        view.writing && source !== null && id.position < source.steps.count()
            ? source.steps.at(id.position)
            : stepType(step);
    if (is<FieldStep>(step)) {
        return new FieldPath(step.position, type);
    }
    if (is<SharedStep>(step)) {
        let members = createList<Member>();
        for (let i: uint32 = 0; i < step.fields.count; i += 1) {
            const item = view.code.body.member(view.code.body.at(step.fields, i));
            appendRow(members, new Member(item.member, item.position));
        }
        return new SharedField(step.name, type, move(members));
    }
    if (is<ElementStep>(step)) {
        const index = step.index;
        return new SavedIndex(
            is<Id<Slot>>(index) ? view.binding(view.indexSource(index)) : view.literal(index, null),
            type,
            step.bound,
        );
    }
    if (is<ArmStep>(step)) {
        const open: borrow<TemplateTypes | null> = view.code.body.rows.template;
        return new ArmPath(type, open !== null && id.position < open.steps.count() ? id.position : null);
    }
    return new Deref(type);
}

function path(view: Observations, place: Place): List<Component> {
    let part = createList<Component>();
    for (let i: uint32 = 0; i < place.steps.count; i += 1) {
        appendRow(part, component(view, view.code.body.at(place.steps, i)));
    }
    return move(part);
}

export function insertion(target: Target): boolean {
    return is<MachineTarget>(target) && is<ListAction>(target.operation) && listInsert.same(target.operation.action);
}

export function translated(view: Observations, right: ProofSupport, last: boolean): Support {
    const part = path(view, view.code.body.place(right.at));
    return new Support(move(part), view.location(right.backing), right.access, last, right.reborrow);
}

function addLive(rows: mut<List<BindingRef>>, marks: mut<Uint32Vector>, id: BindingRef): void {
    if (marks.at(id.position) === 0) {
        marks.replace(id.position, 1);
        appendRow(rows, id);
    }
}

export class Observations {
    readonly readSaves: Uint32Vector;
    readonly program: borrow<Program, program>;
    readonly selected: borrow<Facts, selected>;
    readonly stamp: borrow<BodyStamp | Members, stamp>;
    readonly executor: boolean;
    readonly writing: boolean;
    readonly fails: boolean;

    operationFails(id: OperationId): boolean {
        const stamp: borrow<BodyStamp | Members> = this.stamp;
        if (is<Members>(stamp)) {
            return this.code.body.rows.joinedCall(id) || stamp.operationFails(id);
        }
        return this.selected.failures.operation(this.program, this.number, id);
    }

    declaredSlot(slot: SlotId): TypeId {
        const open: borrow<TemplateTypes | null> = this.code.body.rows.template;
        return this.writing && open !== null && slot.position < open.slots.count()
            ? open.slots.at(slot.position)
            : this.code.body.slot(slot).type;
    }

    declaredPlace(id: PlaceId): TypeId {
        const body: borrow<Body> = this.code.body;
        const place = body.place(id);
        const open: borrow<TemplateTypes | null> = body.rows.template;
        if (!this.writing || open === null) {
            return place.type;
        }
        if (place.steps.count !== 0) {
            const step = body.at(place.steps, place.steps.count - 1);
            return step.position < open.steps.count() ? open.steps.at(step.position) : place.type;
        }
        const root = place.root;
        return is<Id<Slot>>(root) ? this.declaredSlot(root) : place.type;
    }

    expressionType(position: uint32, closed: TypeId): TypeId {
        const open: borrow<TemplateTypes | null> = this.code.body.rows.template;
        return this.writing && open !== null ? open.expressions.at(position) : closed;
    }

    resultType(closed: TypeId): TypeId {
        const open: borrow<TemplateTypes | null> = this.code.body.rows.template;
        return this.writing && open !== null ? (open.signature ?? open.result ?? closed) : closed;
    }

    readonly number: uint32;
    readonly selectedNumber: uint32;
    readonly domain: Domain;
    readonly owner: BodyStamp;
    readonly code: borrow<Verified, program>;
    readonly actions: Actions;
    readonly names: origins<BodyNames, program | selected>;
    readonly points: PointUses;
    readonly homes: Homes;
    readonly movedPlaces: Uint32Vector;
    readonly unresolved: ExpressionRef | null;
    readonly subjects: Uint32Vector;
    private readonly modes: List<Access>;
    readonly makers: origins<Fillers, program>;
    constructor(program: Program, selected: Facts, selectedNumber: uint32, domain: Domain, stamp: BodyStamp | Members) {
        const host = selected.kernels.hostInstance(selectedNumber);
        const number = is<Device>(domain)
            ? rowAt(program.kernels.devices, selected.kernels.devices.at(selectedNumber).position).body
            : host === null
              ? selectedNumber
              : rowAt(program.kernels.hosts, host).body;
        const code: borrow<Verified> = is<Members>(stamp)
            ? selected.bodies.written(program, number)
            : selected.bodies.code(program, number);
        this.program = program;
        this.selected = selected;
        this.number = number;
        this.stamp = stamp;
        this.writing = is<Members>(stamp);
        this.executor = is<Members>(stamp) ? stamp.executor : selected.needsExecutor(number);
        this.fails = is<Members>(stamp) ? stamp.fails : selected.failures.body(number);
        this.selectedNumber = selectedNumber;
        this.domain = domain;
        this.owner = is<Members>(stamp) ? stamp.owner : stamp;
        this.code = code;
        let names = new BodyNames(program, selected.names, code);
        const makers = new Fillers(code.body);
        const points = new PointUses(code, makers);
        let kept = createList<Retained>();
        for (let i: uint32 = 0; i < code.actionCount(); i += 1) {
            appendRow<Retained>(kept, new Id<Action>(i));
        }
        const actions = new Actions(
            program,
            code,
            kept,
            new ActionScope(selected, number, is<Members>(stamp) ? stamp : null),
        );
        let homes = new Homes(program, selected, new PublishedProof(number, code, actions), points, makers);
        this.actions = move(actions);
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
        this.readSaves = heldReads(code, this.points, this.makers, this.homes);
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

    indexSource(index: SlotId): SlotId {
        const held = this.homes.state(index);
        const maker = this.makers.source(index);
        if (
            maker === null ||
            !isTemporary(this.code.body.slot(index)) ||
            !held.stable ||
            held.suspended ||
            held.captured ||
            held.escapes ||
            held.partial
        ) {
            return index;
        }
        const op = this.code.body.row(maker).operation;
        if (!is<Copy>(op)) {
            return index;
        }
        const place = this.code.body.place(op.place);
        const original = place.root;
        if (!is<Id<Slot>>(original)) {
            return index;
        }
        const slot = this.code.body.slot(original);
        const steps = place.steps;
        if (
            steps.count !== 0 &&
            !(
                steps.count === 1 &&
                slot.content.read() &&
                is<TargetStep>(this.code.body.step(this.code.body.at(steps, 0)))
            )
        ) {
            return index;
        }
        const state = this.homes.state(original);
        if (
            (!is<InputSlot>(slot.role) && !isLocal(slot)) ||
            slot.content.mutable() ||
            !(
                state.stable ||
                (steps.count === 0 &&
                    slot.content.owned() &&
                    !this.homes.required(index.position) &&
                    keepsIndex(this.code, this.homes.outline, maker, new CopiedIndex(index, original)))
            ) ||
            state.consumed ||
            state.conditional ||
            state.partial ||
            state.captured ||
            state.suspended ||
            !this.homes.outline.within(this.homes.outline.scope(slot.scope), maker)
        ) {
            return index;
        }
        return original;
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

    // How the use takes the value of this expression.
    action(expression: ExpressionRef): borrow<Access, this> {
        return rowAt(this.modes, expression.position);
    }

    place(expression: ExpressionRef): Location | null {
        const direct = this.subjects.at(expression.position);
        const id = direct === 0 ? this.points.place(expression) : new Id<Place>(direct - 1);
        return id === null ? null : this.location(id);
    }

    selectors(place: PlaceId | null): List<BindingRef> {
        let selectors = createList<BindingRef>();
        if (place !== null) {
            const steps = this.code.body.place(place).steps;
            for (let j: uint32 = 0; j < steps.count; j += 1) {
                const step = this.code.body.step(this.code.body.at(steps, j));
                if (is<ElementStep>(step)) {
                    const index = step.index;
                    if (is<Id<Slot>>(index)) {
                        appendRow(selectors, this.binding(this.indexSource(index)));
                    }
                }
            }
        }
        return move(selectors);
    }

    supports(slot: SlotId, whole: boolean): List<Support> {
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
            const stamp: borrow<BodyStamp | Members> = this.stamp;
            const needs = is<Members>(stamp) ? stamp.place(slot) : null;
            const node = needs === null ? this.selected.loans.nodes.slot(this.number, slot) : null;
            const changed = needs === null ? node !== null && storage.replaces(node) : needs.replaces;
            const replaces = is<InputSlot>(row.role) && row.content.mutable() && changed;
            const sharing = new Sharing(
                needs === null ? node !== null && storage.requiresAddress(node) : needs.address,
                state.captured,
                state.changed,
                replaces,
                row.content.owned() ? null : needs !== null ? needs.loans : node === null ? null : storage.loans(node),
            );
            const lifetime = new Lifetime(
                new Occupancy(state.conditional, state.partial, reusable && state.takesWholeCapture),
                state.suspended,
                state.escapes || (needs !== null && needs.escapes),
                needs === null ? this.selected.dispatch.directCallOnly(this.number, slot) : needs.direct,
                state.readOnlyInput && (needs === null || needs.readOnly),
            );
            const required = new Storage(
                sharing,
                lifetime,
                this.supports(slot, false),
                needs !== null ? needs.list : node === null ? null : storage.needs(this.number, node),
                needs !== null ? needs.backing : node !== null && storage.requiresBacking(node),
            );
            const role = row.role;
            const written = state.written || (row.content.owned() && changed);
            const mutable = row.content.mutable() || (written && (!is<SlotUse>(role) || !role.same(constantSlot)));
            const site = this.declaration(slot, i, kernels);
            appendRow(result, new Binding(site, this.declaredSlot(slot), row.content, mutable, move(required)));
        }
        if (this.executor && !is<Device>(this.domain)) {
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

    local(id: ExpressionRef): ExpressionRef {
        return new ExpressionRef(this.owner, id.position);
    }

    literal(id: ConstantId, install: Point | null): ConstantId | SymbolicLiteral {
        const value = this.code.body.rows.joined === null ? id : this.program.rows.writtenLiteral(id);
        return is<Id<Constant>>(value) ? value : new SymbolicLiteral(value, install, id.position);
    }

    installSource(row: Install): BindingRef | ConstantId | SymbolicLiteral | null {
        const value = row.value;
        if (!is<Id<Slot>>(value)) {
            return this.literal(value, null);
        }
        return this.homes.computed(row.write) ? null : this.binding(value);
    }
}

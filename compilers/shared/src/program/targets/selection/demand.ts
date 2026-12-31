import type { ExternalRules } from "../../../source/external.js";
import { boundReceiver, roleTaskBackground, roleTaskSuspend } from "../../../source/facts.js";
import { frameBody, ReadyTasks, retainedCalls } from "./ready.js";
import { Jobs } from "./jobs.js";
import {
    cloneOf,
    ErrorAction,
    MachineTarget,
    errorNativeError,
    ReplaceValue,
} from "../../../core/operations/machine.js";
import { Id } from "../../../base/identity/id.js";
import { IdList } from "../../../base/identity/list.js";
import { PairIndex } from "../../../base/identity/pair-index.js";
import type { Body } from "../../../core/bodies/body.js";
import type { Application } from "../../../core/bodies/function.js";
import type { Action } from "../../../core/bodies/release.js";
import { endType } from "../../../core/bodies/uses.js";
import { ClosureBuild, InterfaceBuild } from "../../../core/operations/build.js";
import { bodyOfTarget, Call, externalOfTarget, openTarget } from "../../../core/operations/call.js";
import { Background, Yield } from "../../../core/operations/control.js";
import type { Operation } from "../../../core/operations/operation.js";
import { Write } from "../../../core/operations/transfer.js";
import {
    AggregateConstant,
    CallableConstant,
    type Constant,
    type ConstantId,
    FilledConstant,
    storedType,
} from "../../../core/storage/constant.js";
import type {
    ClosureId,
    ClosureKey,
    DeliveryKey,
    ExternalId,
    ExternalKey,
    InstanceId,
    InstanceKey,
    ModuleConstantId,
    ModuleConstantKey,
} from "../../../core/storage/key.js";
import { Cleanup } from "../../../core/storage/layout.js";
import type { Origin } from "../../../core/storage/origin.js";
import type { Place } from "../../../core/storage/place.js";
import type { CallSignature } from "../../../core/storage/signature.js";
import type { Slot } from "../../../core/storage/slot.js";
import {
    type borrow,
    Error,
    type ImplicitlyCopyable,
    is,
    move,
    type mut,
    type owned,
    type uint32,
} from "../../../platform/core.js";
import { appendRow, createList, type List, rowAt, rowCount } from "../../../platform/list.js";
import type { ModuleId } from "../../../source/project.js";
import { kindTask } from "../../../types/domains/domains.js";
import type { PassingMode, TypeId, TypeRow } from "../../../types/rows/type-rows.js";
import type { Entry, ExportedAlias } from "../../rows/boundary.js";
import { DriverBodies } from "../../rows/driver.js";
import { Demand, DemandGraph, DemandIndex, Source, type Subject, UseSite } from "../../rows/demand.js";
import type { KernelInstance, KernelLaunch } from "../../rows/kernels.js";
import { Operands } from "../../rows/operands.js";
import { written } from "../../rows/order.js";
import type { Program } from "../../rows/program.js";
import { CapturePart, ImplementationPart, releasedElement } from "../../types/type-contents.js";
import type { Outside } from "../../types/outside.js";
import type { Reached } from "./invocations.js";
import { type Context, Requests } from "./cycles.js";

export class DeviceCapture implements ImplicitlyCopyable {
    readonly type: TypeId;
    readonly mode: PassingMode;
    readonly layout: uint32 | null;

    constructor(type: TypeId, mode: PassingMode, layout: uint32 | null) {
        this.type = type;
        this.mode = mode;
        this.layout = layout;
    }
}

export class DeviceSupplier implements ImplicitlyCopyable {
    readonly layout: uint32;
    readonly invocation: uint32 | null;

    constructor(layout: uint32, invocation: uint32 | null) {
        this.layout = layout;
        this.invocation = invocation;
    }
}

export class DeviceEnvironment {
    readonly closure: ClosureId | null;
    readonly fields: List<DeviceCapture>;

    constructor(closure: ClosureId | null, fields: owned<List<DeviceCapture>>) {
        this.closure = closure;
        this.fields = move(fields);
    }
}

// Indices in the original plan. A device instance and a host never share an index space.
export class SelectedKernels {
    private layouts: PairIndex;
    environments: List<DeviceEnvironment>;
    private numbers: PairIndex;
    private hostNumbers: PairIndex;
    private hostInstances: PairIndex;
    private extra: uint32;
    launches: IdList<KernelLaunch>;
    hosts: IdList<KernelInstance>;
    devices: IdList<KernelInstance>;

    constructor() {
        this.layouts = new PairIndex();
        this.environments = createList<DeviceEnvironment>();
        this.launches = new IdList<KernelLaunch>();
        this.hosts = new IdList<KernelInstance>();
        this.devices = new IdList<KernelInstance>();
        this.numbers = new PairIndex();
        this.hostNumbers = new PairIndex();
        this.hostInstances = new PairIndex();
        this.extra = 0;
    }

    includeHost(this: mut<SelectedKernels>, index: uint32, body: uint32, bodyCount: uint32): void {
        if (this.includesHost(index)) {
            return;
        }
        let number = body;
        if (this.hostInstance(body) !== null) {
            number = bodyCount + this.extra;
            this.extra += 1;
        }
        this.hostNumbers.insert(index, 0, number);
        this.hostInstances.insert(number, 0, index);
        this.hosts.append(new Id<KernelInstance>(index));
    }

    includesHost(index: uint32): boolean {
        return this.hostNumbers.lookup(index, 0) !== null;
    }

    additionalHosts(): uint32 {
        return this.extra;
    }

    hostNumber(index: uint32): uint32 {
        const number = this.hostNumbers.lookup(index, 0);
        if (number === null) {
            throw new Error("Kernel host instance was not selected");
        }
        return number;
    }

    hostInstance(number: uint32): uint32 | null {
        return this.hostInstances.lookup(number, 0);
    }

    includeDevice(this: mut<SelectedKernels>, index: uint32): void {
        if (this.numbers.insert(index, 0, this.devices.count()) === null) {
            this.devices.append(new Id<KernelInstance>(index));
        }
    }

    layoutNumber(fixed: uint32): uint32 | null {
        return this.layouts.lookup(fixed, 0);
    }

    // Fixed function numbers already intern the body and its binding list.
    // Reservation order is also the queue of remaining layouts.
    private reserve(this: mut<SelectedKernels>, fixed: uint32): uint32 {
        const next = this.layouts.count();
        return this.layouts.insert(fixed, 0, next) ?? next;
    }

    includeEnvironments(this: mut<SelectedKernels>, context: Context, index: uint32): void {
        const instance = rowAt(context.program.kernels.devices, index);
        const root: borrow<Body> = context.bodies.code(context.program, instance.body).body;
        for (let i: uint32 = 0; i < root.captures.count; i += 1) {
            const fixed = context.program.kernels.fixed(instance.bindings, root.at(root.captures, i));
            if (fixed !== null) {
                this.reserve(fixed);
            }
        }
        for (let i = rowCount(this.environments); i < this.layouts.count(); i += 1) {
            const fn = rowAt(context.program.kernels.functions, this.layouts.leftAt(i));
            const body: borrow<Body> = context.bodies.code(context.program, fn.body).body;
            let fields = createList<DeviceCapture>();
            for (let j: uint32 = 0; j < body.captures.count; j += 1) {
                const slot = body.at(body.captures, j);
                const field = body.slot(slot);
                const fixed = context.program.kernels.fixed(fn.bindings, slot);
                const nested = fixed === null ? null : this.reserve(fixed);
                appendRow(fields, new DeviceCapture(field.type, field.content, nested));
            }
            const instances = context.bodies.instances;
            const closure = fn.body < instances ? null : new Id<ClosureKey>(fn.body - instances);
            appendRow(this.environments, new DeviceEnvironment(closure, move(fields)));
        }
    }

    deviceNumber(index: uint32): uint32 {
        const number = this.numbers.lookup(index, 0);
        if (number === null) {
            throw new Error("Kernel instance was not selected");
        }
        return number;
    }
}

// Each ordinal space has its own role keys. Two roots can require different links to one definition.
class Role implements ImplicitlyCopyable {
    readonly key: uint32;
    readonly name: string;
    readonly local: boolean;

    constructor(key: uint32, name: string, local: boolean) {
        this.key = key;
        this.name = name;
        this.local = local;
    }
}

const code = new Role(0, "Code", false);
const arrow = new Role(1, "Code", false);
const host = new Role(2, "External", false);
const link = new Role(3, "Link", true);
const symbol = new Role(4, "Link", true);
const delivery = new Role(5, "Delivery", false);
const ownership = new Role(6, "Owned", false);
const layout = new Role(7, "Type", false);
const end = new Role(8, "End", true);
const value = new Role(9, "Value", true);
const global = new Role(10, "Constant", false);
const alias = new Role(11, "Alias", false);
const device = new Role(12, "Device", false);
const capability = new Role(13, "Capability", false);
const placement = new Role(14, "Placement", false);
const kernelFunction = new Role(15, "DeviceCode", false);
const kernelArrow = new Role(16, "DeviceCode", false);

function positionOf(id: Subject): uint32 {
    if (is<Id<TypeRow>>(id)) {
        return id.position;
    }
    if (is<Id<InstanceKey>>(id)) {
        return id.position;
    }
    if (is<Id<ClosureKey>>(id)) {
        return id.position;
    }
    if (is<Id<ExternalKey>>(id)) {
        return id.position;
    }
    if (is<Id<DeliveryKey>>(id)) {
        return id.position;
    }
    if (is<Id<ModuleConstantKey>>(id)) {
        return id.position;
    }
    if (is<Id<Constant>>(id)) {
        return id.position;
    }
    return id.position;
}

function home(at: UseSite, module: ModuleId): UseSite {
    return new UseSite(at.origin, module, at.source, at.body, at.operation);
}

class Index {
    private keys: PairIndex;
    private seen: PairIndex;
    private byBody: PairIndex;

    constructor() {
        this.keys = new PairIndex();
        this.seen = new PairIndex();
        this.byBody = new PairIndex();
    }

    position(this: mut<Index>, id: Subject, role: Role, at: UseSite): uint32 {
        const module: uint32 = role.local ? at.home.position : 0;
        const next = this.keys.count();
        const key = this.keys.insert(role.key, module, next) ?? next;
        const position = this.seen.count();
        return this.seen.insert(key, positionOf(id), position) ?? position;
    }

    select(this: mut<Index>, body: uint32): void {
        this.byBody.insert(body, 0, 0);
    }
    selected(body: uint32): boolean {
        return this.byBody.lookup(body, 0) !== null;
    }
}

export class Discovery {
    private rows: mut<List<Demand>, rows>;
    private index: Index;
    private operands: Operands;
    private subjects: PairIndex | null;
    private install: InstanceId | null;
    private frame: InstanceId | null;
    private report: InstanceId | null;
    private retained: List<UseSite>;
    private ready: ReadyTasks | null;

    jobs: Jobs;
    requests: Requests;

    constructor(rows: mut<List<Demand>>, context: Context) {
        this.jobs = new Jobs();
        this.retained = createList<UseSite>();
        this.ready = null;
        this.install = null;
        this.frame = null;
        this.report = null;
        this.requests = new Requests();
        const program: borrow<Program> = context.program;
        this.subjects = program.attributes.count() === 0 ? null : new PairIndex();
        this.rows = rows;
        this.index = new Index();
        this.operands = new Operands();
    }

    private subject(this: mut<Discovery>, origin: Origin): void {
        if (this.subjects !== null) {
            this.subjects.insert(origin.node.position, 0, 0);
        }
    }

    attributes(this: mut<Discovery>, program: Program, result: mut<List<uint32>>): void {
        if (this.subjects !== null) {
            program.attributes.selected(this.subjects, result);
        }
    }

    private put(this: mut<Discovery>, id: Subject, role: Role, at: UseSite): void {
        const position = this.index.position(id, role, at);
        if (position === rowCount(this.rows)) {
            appendRow(this.rows, new Demand(id, role.name, at));
        }
    }

    private instance(this: mut<Discovery>, context: Context, id: InstanceId, at: UseSite): void {
        if (context.program.kernels.deviceOnly(id.position)) {
            return;
        }
        const module = context.program.instance(id).module;
        this.put(id, code, home(at, module));
        if (!module.same(at.home)) {
            this.put(id, link, at);
        }
    }

    private required(this: mut<Discovery>, id: ExternalId | null, slot: string, site: UseSite): void {
        if (id === null) {
            this.requests.missing(slot, site);
        } else {
            this.put(id, host, site);
        }
    }

    private closure(this: mut<Discovery>, context: Context, id: ClosureId, at: UseSite): void {
        if (context.program.kernels.deviceOnly(context.bodies.closure(id))) {
            return;
        }
        const owner = context.program.closure(id).owner;
        this.put(id, arrow, home(at, context.program.instance(owner).module));
    }

    private signature(this: mut<Discovery>, context: Context, signature: CallSignature, at: UseSite): void {
        for (let i: uint32 = 0; i < signature.inputs.count; i += 1) {
            const input = context.program.input(context.program.at(signature.inputs, i));
            this.put(input.type, layout, at);
        }
        this.put(signature.result, layout, at);
    }

    private application(this: mut<Discovery>, context: Context, app: Application, at: UseSite): void {
        const owner = app.owner;
        if (owner !== null) {
            this.put(owner, layout, at);
        }
        for (let i: uint32 = 0; i < app.actuals.count; i += 1) {
            this.put(context.program.at(app.actuals, i), layout, at);
        }
    }

    private constant(this: mut<Discovery>, context: Context, id: ConstantId, at: UseSite): void {
        const row = context.program.value(id);
        const type = storedType(row);
        if (type !== null) {
            this.put(type, layout, at);
        }
        if (is<CallableConstant>(row)) {
            const target = row.target;
            if (is<Id<InstanceKey>>(target)) {
                this.instance(context, target, at);
            } else {
                this.put(target, host, at);
            }
        } else if (is<AggregateConstant>(row)) {
            for (let i: uint32 = 0; i < row.components.count; i += 1) {
                this.put(context.program.at(row.components, i), value, at);
            }
        } else if (is<FilledConstant>(row)) {
            for (let i: uint32 = 0; i < row.changes.count; i += 1) {
                this.put(context.program.component(context.program.at(row.changes, i)).value, value, at);
            }
        }
    }

    private global(this: mut<Discovery>, context: Context, id: ModuleConstantId, at: UseSite): void {
        const row = context.program.constant(id);
        this.put(id, global, home(at, row.module));
        if (!row.module.same(at.home)) {
            this.put(id, symbol, at);
        }
        this.put(row.value, value, at);
    }

    private operandTypes(this: mut<Discovery>, type: TypeId, view: TypeId | null, at: UseSite): void {
        this.put(type, layout, at);
        if (view !== null) {
            this.put(view, layout, at);
        }
    }

    private call(this: mut<Discovery>, context: Context, op: Call, at: UseSite): void {
        const called = bodyOfTarget(op.target);
        if (is<Id<InstanceKey>>(called)) {
            if (!this.jobs.defer(context, called, at)) {
                this.instance(context, called, at);
            }
        } else if (called !== null) {
            this.closure(context, called, at);
        }
        const external = externalOfTarget(op.target);
        if (external !== null) {
            this.put(external, host, at);
            const rules: borrow<ExternalRules> = context.program.external(external).rules;
            if (rules.receiver !== null && rules.parameterCount() === 1) {
                const region = rules.parameter(0).bound;
                if (region !== null && region.same(boundReceiver)) {
                    this.jobs.bounded(at);
                }
            }
        }
        const target = op.target;
        if (is<MachineTarget>(target)) {
            const action = target.operation;
            this.operandTypes(target.type, is<ReplaceValue>(action) ? action.view : null, at);
            if (is<ErrorAction>(action) && errorNativeError.same(action.action)) {
                const driver = context.program.driverRoots;
                this.required(driver.host, "host", at);
                this.required(driver.claim, "claim", at);
            }
            const clone = cloneOf(action);
            if (clone !== null) {
                this.instance(context, clone, at);
            }
        }
        const part = releasedElement(context.program.types, op);
        if (part !== null) {
            this.put(part, end, at);
        }
        if (openTarget(target) !== null) {
            throw new Error("Open target in a selected body");
        }
    }

    // A call to the package function itself is not an implicit driver use.
    private registration(
        this: mut<Discovery>,
        context: Context,
        at: UseSite,
        body: InstanceId | null,
        slot: string,
    ): InstanceId | null {
        if (body === null) {
            this.requests.missing(slot, at);
            return null;
        }
        this.instance(context, body, at);
        this.put(context.program.instance(body).signature.result, end, at);
        return body;
    }

    private rootFrame(this: mut<Discovery>, context: Context, at: UseSite): void {
        if (this.frame === null) {
            const frame = this.registration(context, at, context.program.driverRoots.frame, "frame");
            this.frame = frame;
        }
    }

    private operation(
        this: mut<Discovery>,
        context: Context,
        body: Body,
        op: Operation,
        at: UseSite,
        asyncItems: boolean,
    ): void {
        if (is<Call>(op)) {
            this.call(context, op, at);
        } else if (is<Background>(op)) {
            this.rootFrame(context, at);
            if (this.report === null) {
                const report = this.registration(context, at, context.program.driverRoots.report, "report");
                this.report = report;
            }
        } else if (is<Write>(op) && this.subjects !== null) {
            const root = body.place(op.place).root;
            const name = is<Id<Slot>>(root) ? body.slot(root).name : null;
            if (name !== null) {
                this.subject(name.origin);
            }
        } else if (is<InterfaceBuild>(op)) {
            this.put(op.delivery, delivery, at);
            if (op.access.owned()) {
                this.put(op.delivery, ownership, at);
            }
        } else if (is<ClosureBuild>(op)) {
            this.closure(context, op.body, at);
            for (let i: uint32 = 0; i < op.captures.count; i += 1) {
                const capture = body.capture(body.at(op.captures, i));
                const slot = body.slot(capture.value);
                if (slot.content.owned()) {
                    this.put(slot.type, end, at);
                }
            }
        } else if (asyncItems && is<Yield>(op)) {
            const item = op.value;
            if (is<Id<Slot>>(item)) {
                this.put(body.slot(item).type, end, at);
            }
        }
        this.operands.read(body, op);
        for (let i: uint32 = 0; i < this.operands.values.count(); i += 1) {
            const argument = this.operands.values.at(i);
            this.put(argument, value, at);
        }
        for (let i: uint32 = 0; i < this.operands.globals.count(); i += 1) {
            const argument = this.operands.globals.at(i);
            this.global(context, argument, at);
        }
    }

    private body(this: mut<Discovery>, context: Context, number: uint32, at: UseSite, onDevice: boolean): void {
        const verified = context.bodies.code(context.program, number);
        const body: borrow<Body> = verified.body;
        for (let i: uint32 = 0; i < body.slotCount(); i += 1) {
            this.put(body.slot(new Id<Slot>(i)).type, layout, at);
        }
        for (let i: uint32 = 0; i < body.placeCount(); i += 1) {
            this.put(body.place(new Id<Place>(i)).type, layout, at);
        }
        // A narrowed or converted view need not have storage of its own.
        const tree = body.structure();
        for (let i: uint32 = 0; i < rowCount(tree.expressions); i += 1) {
            this.put(rowAt(tree.expressions, i).type, layout, at);
        }
        // A device body needs its storage types. Only the checked launch plan
        // selects its calls, and it contributes no host execution or cleanup.
        if (onDevice) {
            return;
        }
        this.index.select(number);
        const form = context.bodies.form(context.program, number);
        const retained = retainedCalls(context.program, verified);
        const order = written(body, body.root);
        for (let i: uint32 = 0; i < order.count(); i += 1) {
            const id = order.at(i);
            if (!verified.reached(id)) {
                continue;
            }
            const row = body.row(id);
            const use = new UseSite(row.origin, at.home, new Source(row.origin, i), number, id);
            this.subject(row.origin);
            const op = row.operation;
            if (retained !== null && retained.at(id.position) !== 0 && is<Call>(op)) {
                const callee = frameBody(context.program, context.bodies, op.target);
                if (callee !== null && this.ready === null) {
                    this.ready = new ReadyTasks(context.program, context.bodies);
                }
                const proof: borrow<ReadyTasks | null> = this.ready;
                if (callee === null || proof === null || !proof.completes(callee)) {
                    appendRow(this.retained, use);
                    this.rootFrame(context, use);
                }
            }
            this.operation(context, body, op, use, form.waits && form.yields);
        }
        for (let i: uint32 = 0; i < verified.actionCount(); i += 1) {
            const action = new Id<Action>(i);
            const work = verified.action(action).work;
            const type = endType(body, verified.facts, work);
            if (type !== null) {
                this.put(type, end, at);
            }
        }
        const result = body.result;
        if (form.waits && !form.yields && result !== null && result.content.owned()) {
            this.put(result.type, end, at);
        }
    }

    private type(this: mut<Discovery>, context: Context, id: TypeId, at: UseSite, ending: boolean): void {
        if (ending) {
            this.put(id, layout, at);
            const plan = context.program.cleanup(id);
            if (is<Cleanup>(plan)) {
                const hook = plan.hook;
                if (hook !== null) {
                    this.instance(context, hook, at);
                }
            }
        } else if (this.subjects !== null) {
            const layout = context.program.classLayout(id);
            if (layout !== null) {
                this.subject(layout.origin);
            }
            const contract = context.program.interfaceLayout(id);
            if (contract !== null) {
                this.subject(contract.origin);
            }
        }
        // Storage can end without a language hook. Hidden edges are selected
        // at the corresponding closure or interface construction instead.
        for (let cursor = context.contents.first(id); cursor !== 0; cursor = context.contents.next(cursor)) {
            const edge = context.contents.edge(cursor);
            if (is<ImplementationPart>(edge.path) || is<CapturePart>(edge.path)) {
                continue;
            }
            if (!ending || edge.owned) {
                this.put(edge.type, ending ? end : layout, at);
            }
        }
    }

    private expand(this: mut<Discovery>, context: Context, row: Demand): void {
        const id = row.subject;
        if (row.reason === "Link") {
            return;
        }
        const use = new UseSite(row.origin, row.home, row.source, row.body, row.operation);
        if (is<Id<InstanceKey>>(id)) {
            const origin = context.program.instance(id).origin;
            this.subject(origin);
            const here = new UseSite(origin, row.home, new Source(origin, 0), context.bodies.instance(id), null);
            this.signature(context, context.program.instance(id).signature, here);
            this.application(context, context.program.instance(id).application, here);
            this.body(context, context.bodies.instance(id), here, row.reason === "DeviceCode");
        } else if (is<Id<ClosureKey>>(id)) {
            const origin = context.program.closure(id).origin;
            this.subject(origin);
            const here = new UseSite(origin, row.home, new Source(origin, 0), context.bodies.closure(id), null);
            this.signature(context, context.program.closure(id).signature, here);
            this.body(context, context.bodies.closure(id), here, row.reason === "DeviceCode");
        } else if (is<Id<ExternalKey>>(id)) {
            const external = context.program.external(id);
            this.subject(external.origin);
            this.signature(context, external.signature, use);
            this.application(context, external.application, use);
            // An external can also be reached as a function value, without a direct call.
            const runtime = external.rules.effects.runtime;
            if (roleTaskBackground.same(runtime)) {
                this.rootFrame(context, use);
            }
            if (this.install === null && roleTaskSuspend.same(runtime)) {
                const install = this.registration(context, use, context.program.driverRoots.install, "install");
                this.install = install;
            }
        } else if (is<Id<TypeRow>>(id)) {
            const ending = row.reason === "End";
            this.type(context, id, use, ending);
        } else if (is<Id<Constant>>(id)) {
            this.constant(context, id, use);
        } else if (is<Id<ModuleConstantKey>>(id)) {
            const constant = context.program.constant(id);
            this.subject(constant.origin);
            this.put(constant.type, layout, use);
            this.put(constant.value, value, use);
        } else if (is<Id<DeliveryKey>>(id)) {
            const built = context.program.delivery(id);
            if (row.reason === "Owned") {
                this.put(built.concrete, end, use);
            } else {
                this.put(built.seen, layout, use);
                this.put(built.concrete, layout, use);
                for (let i: uint32 = 0; i < built.functions.count; i += 1) {
                    this.instance(context, context.program.at(built.functions, i), use);
                }
            }
        } else {
            this.put(context.program.alias(id.position).type, layout, use);
        }
    }
    selected(context: Context, entries: List<Entry>): DemandIndex {
        const start = context.program.driverRoots.start;
        const driver = new DriverBodies(
            start !== null && this.index.selected(context.bodies.instance(start)) ? start : null,
            this.install,
            this.frame,
            this.report,
        );
        const graph = new DemandGraph(context.program, entries, this.rows);
        let index = new DemandIndex(graph, context.bodies, driver, this.retained);
        this.jobs.install(index);
        return move(index);
    }
    admit(this: mut<Discovery>, context: Context, first: uint32): boolean {
        const count = this.jobs.count();
        if (first === count) {
            return false;
        }
        const before = rowCount(this.rows);
        for (let i = first; i < count; i += 1) {
            const choice = this.jobs.choice(i);
            const site = this.jobs.site(i);
            if (choice !== null) {
                this.instance(context, choice, site);
            }
        }
        this.expandFrom(context, before);
        return true;
    }

    driver(this: mut<Discovery>, context: Context, entries: List<Entry>, executor: Reached, outside: Outside): boolean {
        if (rowCount(entries) === 0) {
            return false;
        }
        const first = rowCount(this.rows);
        const entry = rowAt(entries, 0);
        const site = new UseSite(entry.origin, entry.root, new Source(entry.origin, 0), null, null);
        const start = this.requests.start(context.program, context.bodies, executor, site);
        if (start !== null) {
            // Application main has no library entry in Outside. Launch and
            // the main completion transfer share one driver registration.
            const result = context.program.instance(entry.instance).signature.result;
            if (context.program.types.kind(result).same(kindTask)) {
                this.rootFrame(context, site);
            }
            this.instance(context, start, site);
            this.expandFrom(context, first);
            return true;
        }
        // Close the new signature and its outgoing rights in another round,
        // even when the package body was already reachable as an ordinary call.
        if (this.frame === null && outside.taskRoot()) {
            this.rootFrame(context, site);
            if (this.frame !== null) {
                this.expandFrom(context, first);
                return true;
            }
        }
        if (executor.any()) {
            const type = context.program.driverRoots.executor;
            if (type === null) {
                this.requests.missing("executor", site);
            } else {
                this.put(type, layout, site);
            }
            this.expandFrom(context, first);
        }
        return false;
    }

    roots(this: mut<Discovery>, context: Context, entries: List<Entry>): void {
        let selected = new PairIndex();
        for (let i: uint32 = 0; i < rowCount(entries); i += 1) {
            const entry = rowAt(entries, i);
            selected.insert(entry.root.position, 0, 0);
            const origin = entry.origin;
            const at = new UseSite(origin, entry.root, new Source(origin, i), null, null);
            this.instance(context, entry.instance, at);
        }
        for (let i: uint32 = 0; i < rowCount(entries); i += 1) {
            const entry = rowAt(entries, i);
            const origin = entry.origin;
            const at = new UseSite(origin, entry.root, new Source(origin, i), null, null);
            const signature = context.program.instance(entry.instance).signature;
            this.signature(context, signature, at);
            if (signature.content.owned()) {
                this.put(signature.result, end, at);
            }
        }
        for (let i: uint32 = 0; i < context.program.aliases(); i += 1) {
            const row = context.program.alias(i);
            if (selected.lookup(row.root.position, 0) === null) {
                continue;
            }
            const at = new UseSite(row.origin, row.root, new Source(row.origin, i), null, null);
            this.subject(row.origin);
            this.put(new Id<ExportedAlias>(i), alias, at);
        }
        this.expandFrom(context, 0);
    }

    private expandFrom(this: mut<Discovery>, context: Context, first: uint32): void {
        for (let i = first; i < rowCount(this.rows); i += 1) {
            const row: Demand = rowAt(this.rows, i);
            this.expand(context, row);
        }
    }

    private deviceBody(
        this: mut<Discovery>,
        context: Context,
        launch: KernelLaunch,
        index: uint32,
        site: UseSite,
    ): void {
        const number = rowAt(context.program.kernels.devices, index).body;
        if (number < context.program.instances()) {
            this.put(new Id<InstanceKey>(number), kernelFunction, site);
        } else {
            this.put(new Id<ClosureKey>(number - context.program.instances()), kernelArrow, site);
        }
        const checked = context.bodies.code(context.program, number);
        const order = written(checked.body, checked.body.root);
        for (let i: uint32 = 0; i < order.count(); i += 1) {
            const id = order.at(i);
            if (!launch.plan.usesCall(index, id)) {
                continue;
            }
            const row = checked.body.row(id);
            const op = row.operation;
            if (!is<Call>(op)) {
                throw new Error("Expected a checked device call");
            }
            const external = externalOfTarget(op.target);
            if (external === null) {
                throw new Error("Expected an external device call");
            }
            this.subject(row.origin);
            const rule = context.program.external(external).rules.effects.device;
            if (rule === null) {
                throw new Error("Missing device operation");
            }
            const at = new UseSite(row.origin, site.home, new Source(row.origin, i), number, id);
            if (rule.place) {
                this.put(external, placement, at);
            }
            if (context.program.external(external).deviceBody !== null) {
                continue;
            }
            const role = rule.role;
            if (role !== null && (role === "has" || role === "fail")) {
                this.put(external, capability, at);
            } else {
                this.put(external, device, at);
            }
        }
    }

    kernels(this: mut<Discovery>, context: Context, selected: mut<SelectedKernels>): void {
        const first = rowCount(this.rows);
        for (let i: uint32 = 0; i < rowCount(context.program.kernels.hosts); i += 1) {
            const instance: borrow<KernelInstance> = rowAt(context.program.kernels.hosts, i);
            if (instance.bindings === 0 && this.index.selected(instance.body)) {
                selected.includeHost(i, instance.body, context.bodies.count);
            }
        }
        for (let i: uint32 = 0; i < selected.hosts.count(); i += 1) {
            const instance: borrow<KernelInstance> = rowAt(
                context.program.kernels.hosts,
                selected.hosts.at(i).position,
            );
            for (let j: uint32 = 0; j < instance.calls.count(); j += 1) {
                const callee = instance.calls.valueAt(j);
                const body = rowAt(context.program.kernels.hosts, callee).body;
                selected.includeHost(callee, body, context.bodies.count);
            }
        }
        for (let i: uint32 = 0; i < rowCount(context.program.kernels.launches); i += 1) {
            const launch: borrow<KernelLaunch> = rowAt(context.program.kernels.launches, i);
            if (!selected.includesHost(launch.host)) {
                continue;
            }
            const number = rowAt(context.program.kernels.hosts, launch.host).body;
            const origin = context.bodies.code(context.program, number).body.row(launch.operation).origin;
            const module = context.program.site(origin).module;
            const site = new UseSite(origin, module, new Source(origin, launch.input), number, launch.operation);
            selected.launches.append(new Id<KernelLaunch>(i));
            for (let j: uint32 = 0; j < launch.devices.count(); j += 1) {
                const index = launch.devices.at(j);
                const before = selected.devices.count();
                selected.includeDevice(index);
                if (selected.devices.count() !== before) {
                    const start = rowCount(selected.environments);
                    selected.includeEnvironments(context, index);
                    for (let k = start; k < rowCount(selected.environments); k += 1) {
                        const environment = rowAt(selected.environments, k);
                        for (let field: uint32 = 0; field < rowCount(environment.fields); field += 1) {
                            this.put(rowAt(environment.fields, field).type, layout, site);
                        }
                    }
                }
                this.deviceBody(context, launch, index, site);
            }
        }
        this.expandFrom(context, first);
    }
}

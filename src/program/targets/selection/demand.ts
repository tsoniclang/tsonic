import { Id } from "../../../base/identity/id.js";
import { IdList } from "../../../base/identity/list.js";
import { type Uint32Vector, zeros } from "../../../base/identity/uint32-vector.js";
import { PairIndex } from "../../../base/identity/pair-index.js";
import type { Body } from "../../../core/bodies/body.js";
import type { Application } from "../../../core/bodies/function.js";
import type { Action } from "../../../core/bodies/release.js";
import { endType } from "../../../core/bodies/uses.js";
import { ClosureBuild, InterfaceBuild } from "../../../core/operations/build.js";
import { bodyOfTarget, BuiltInTarget, Call, externalOfTarget, openTarget } from "../../../core/operations/call.js";
import { Yield } from "../../../core/operations/control.js";
import type { Operation, OperationId } from "../../../core/operations/operation.js";
import { AbsentConstant, AggregateConstant, CallableConstant, type Constant, PatternConstant, ScalarConstant, StaticConstant, type ConstantId, FilledConstant, TextConstant } from "../../../core/storage/constant.js";
import type { ClosureId, ClosureKey, DeliveryId, DeliveryKey, ExternalId, ExternalKey,
    InstanceId, InstanceKey, ModuleConstantId, ModuleConstantKey } from "../../../core/storage/key.js";
import { Cleanup, partType } from "../../../core/storage/layout.js";
import type { Origin } from "../../../core/storage/origin.js";
import type { Place } from "../../../core/storage/place.js";
import type { CallSignature } from "../../../core/storage/signature.js";
import type { Slot } from "../../../core/storage/slot.js";
import { type borrow, Error, type ImplicitlyCopyable, is, move, type mut, type uint32 } from "../../../platform/core.js";
import { appendRow, createList, type List, rowAt, rowCount } from "../../../platform/list.js";
import type { ModuleId } from "../../../source/project.js";
import type { TypeId, TypeRow } from "../../../types/rows/type-rows.js";
import type { BodyList } from "../../rows/body-list.js";
import type { Entry, ExportedAlias } from "../../rows/boundary.js";
import type { KernelInstance, KernelLaunch } from "../../rows/kernels.js";
import { Operands } from "../../rows/operands.js";
import { written } from "../../rows/order.js";
import type { Program } from "../../rows/program.js";
import type { TypeContents } from "../../types/type-contents.js";
import { releasedElement } from "../releasing.js";

export type Subject = TypeId | InstanceId | ClosureId | ExternalId | DeliveryId | ModuleConstantId | ConstantId | Id<ExportedAlias>;

export class Source implements ImplicitlyCopyable {
    readonly origin: Origin;
    readonly position: uint32;

    constructor(origin: Origin, position: uint32) {
        this.origin = origin;
        this.position = position;
    }
}

export class UseSite implements ImplicitlyCopyable {
    readonly origin: Origin;
    readonly home: ModuleId;
    readonly source: Source | null;
    readonly body: uint32 | null;
    readonly operation: OperationId | null;

    constructor(origin: Origin, home: ModuleId, source: Source | null, body: uint32 | null, operation: OperationId | null) {
        this.origin = origin;
        this.home = home;
        this.source = source;
        this.body = body;
        this.operation = operation;
    }
}

export class Demand implements ImplicitlyCopyable {
    readonly subject: Subject;
    readonly reason: string;
    readonly origin: Origin;
    readonly home: ModuleId;
    readonly source: Source | null;
    readonly body: uint32 | null;
    readonly operation: OperationId | null;

    constructor(subject: Subject, reason: string, at: UseSite) {
        this.subject = subject;
        this.reason = reason;
        this.origin = at.origin;
        this.home = at.home;
        this.source = at.source;
        this.body = at.body;
        this.operation = at.operation;
    }
}

// Indices in the original plan. A device instance and a host never share an index space.
export class SelectedKernels {
    launches: IdList<KernelLaunch>;
    hosts: IdList<KernelInstance>;
    devices: IdList<KernelInstance>;

    constructor() {
        this.launches = new IdList<KernelLaunch>();
        this.hosts = new IdList<KernelInstance>();
        this.devices = new IdList<KernelInstance>();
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
    if (is<Id<TypeRow>>(id)) return id.position;
    if (is<Id<InstanceKey>>(id)) return id.position;
    if (is<Id<ClosureKey>>(id)) return id.position;
    if (is<Id<ExternalKey>>(id)) return id.position;
    if (is<Id<DeliveryKey>>(id)) return id.position;
    if (is<Id<ModuleConstantKey>>(id)) return id.position;
    if (is<Id<Constant>>(id)) return id.position;
    return id.position;
}

function home(at: UseSite, module: ModuleId): UseSite {
    return new UseSite(at.origin, module, at.source, at.body, at.operation);
}

class Index {
    private keys: PairIndex;
    private seen: PairIndex;
    private byBody: PairIndex;
    private hosts: PairIndex;
    private devices: PairIndex;

    constructor() {
        this.keys = new PairIndex();
        this.seen = new PairIndex();
        this.byBody = new PairIndex();
        this.hosts = new PairIndex();
        this.devices = new PairIndex();
    }

    first(this: mut<Index>, id: Subject, role: Role, at: UseSite): boolean {
        const module: uint32 = role.local ? at.home.position : 0;
        const next = this.keys.count();
        const key = this.keys.insert(role.key, module, next) ?? next;
        return this.seen.insert(key, positionOf(id), 0) === null;
    }

    select(this: mut<Index>, body: uint32): void { this.byBody.insert(body, 0, 0); }
    selected(body: uint32): boolean { return this.byBody.lookup(body, 0) !== null; }
    host(this: mut<Index>, index: uint32): boolean { return this.hosts.insert(index, 0, 0) === null; }
    included(index: uint32): boolean { return this.hosts.lookup(index, 0) !== null; }
    device(this: mut<Index>, index: uint32): boolean { return this.devices.insert(index, 0, 0) === null; }
}

class Context {
    readonly program: borrow<Program, program>;
    readonly bodies: borrow<BodyList, bodies>;
    readonly contents: borrow<TypeContents, contents>;

    constructor(program: Program, bodies: BodyList, contents: TypeContents) {
        this.program = program;
        this.bodies = bodies;
        this.contents = contents;
    }
}

class Discovery {
    private rows: mut<List<Demand>, rows>;
    private index: Index;
    private operands: Operands;

    constructor(rows: mut<List<Demand>>) {
        this.rows = rows;
        this.index = new Index();
        this.operands = new Operands();
    }

    private put(this: mut<Discovery>, id: Subject, role: Role, at: UseSite): void {
        if (this.index.first(id, role, at)) appendRow(this.rows, new Demand(id, role.name, at));
    }

    private instance(this: mut<Discovery>, context: Context, id: InstanceId, at: UseSite): void {
        if (context.program.kernels.deviceOnly(id.position)) return;
        const module = context.program.instance(id).module;
        this.put(id, code, home(at, module));
        if (!module.same(at.home)) this.put(id, link, at);
    }

    private closure(this: mut<Discovery>, context: Context, id: ClosureId, at: UseSite): void {
        if (context.program.kernels.deviceOnly(context.bodies.closure(id))) return;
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
        if (owner !== null) this.put(owner, layout, at);
        for (let i: uint32 = 0; i < app.actuals.count; i += 1) this.put(context.program.at(app.actuals, i), layout, at);
    }

    private constant(this: mut<Discovery>, context: Context, id: ConstantId, at: UseSite): void {
        const row = context.program.value(id);
        if (is<TextConstant>(row)) return;
        if (is<CallableConstant>(row)) {
            this.put(row.type, layout, at);
            const target = row.target;
            if (is<Id<InstanceKey>>(target)) this.instance(context, target, at);
            else this.put(target, host, at);
        } else if (is<AggregateConstant>(row)) {
            this.put(row.type, layout, at);
            for (let i: uint32 = 0; i < row.components.count; i += 1) this.put(context.program.at(row.components, i), value, at);
        } else if (is<FilledConstant>(row)) {
            this.put(row.type, layout, at);
            for (let i: uint32 = 0; i < row.changes.count; i += 1) {
                this.put(context.program.component(context.program.at(row.changes, i)).value, value, at);
            }
        } else if (is<StaticConstant>(row)) this.put(row.type, layout, at);
        else if (is<ScalarConstant>(row)) this.put(row.type, layout, at);
        else if (is<PatternConstant>(row)) this.put(row.type, layout, at);
        else if (is<AbsentConstant>(row)) this.put(row.type, layout, at);
        else this.put(row.type, layout, at);
    }

    private global(this: mut<Discovery>, context: Context, id: ModuleConstantId, at: UseSite): void {
        const row = context.program.constant(id);
        this.put(id, global, home(at, row.module));
        if (!row.module.same(at.home)) this.put(id, symbol, at);
        this.put(row.value, value, at);
    }

    private call(this: mut<Discovery>, context: Context, op: Call, at: UseSite): void {
        const called = bodyOfTarget(op.target);
        if (is<Id<InstanceKey>>(called)) this.instance(context, called, at);
        else if (called !== null) this.closure(context, called, at);
        const external = externalOfTarget(op.target);
        if (external !== null) this.put(external, host, at);
        const target = op.target;
        if (is<BuiltInTarget>(target)) {
            this.put(target.type, layout, at);
            const view = target.view;
            if (view !== null) this.put(view, layout, at);
            const part = releasedElement(context.program.types, op);
            if (part !== null) this.put(part, end, at);
        }
        if (openTarget(target) !== null) throw new Error("Open target in a selected body");
    }

    private operation(this: mut<Discovery>, context: Context, body: Body, op: Operation, at: UseSite, asyncItems: boolean): void {
        if (is<Call>(op)) this.call(context, op, at);
        else if (is<InterfaceBuild>(op)) {
            this.put(op.delivery, delivery, at);
            if (op.access.owned()) this.put(op.delivery, ownership, at);
        } else if (is<ClosureBuild>(op)) {
            this.closure(context, op.body, at);
            for (let i: uint32 = 0; i < op.captures.count; i += 1) {
                const capture = body.capture(body.at(op.captures, i));
                const slot = body.slot(capture.value);
                if (slot.content.owned()) this.put(slot.type, end, at);
            }
        } else if (asyncItems && is<Yield>(op)) {
            const item = op.value;
            if (is<Id<Slot>>(item)) this.put(body.slot(item).type, end, at);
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

    private body(this: mut<Discovery>, context: Context, number: uint32, at: UseSite): void {
        this.index.select(number);
        const verified = context.bodies.code(context.program, number);
        const form = context.bodies.form(context.program, number);
        const body: borrow<Body> = verified.body;
        for (let i: uint32 = 0; i < body.slotCount(); i += 1) this.put(body.slot(new Id<Slot>(i)).type, layout, at);
        for (let i: uint32 = 0; i < body.placeCount(); i += 1) this.put(body.place(new Id<Place>(i)).type, layout, at);
        const order = written(body, body.root);
        for (let i: uint32 = 0; i < order.count(); i += 1) {
            const id = order.at(i);
            if (!verified.reached(id)) continue;
            const row = body.row(id);
            const use = new UseSite(row.origin, at.home, new Source(row.origin, i), number, id);
            this.operation(context, body, row.operation, use, form.waits && form.yields);
        }
        for (let i: uint32 = 0; i < verified.actionCount(); i += 1) {
            const work = verified.action(new Id<Action>(i)).work;
            const type = endType(body, verified.facts, work);
            if (type !== null) this.put(type, end, at);
        }
        const result = body.result;
        if (form.waits && !form.yields && result !== null && result.content.owned()) this.put(result.type, end, at);
    }

    private type(this: mut<Discovery>, context: Context, id: TypeId, at: UseSite, ending: boolean): void {
        if (!ending) {
            for (let cursor = context.contents.first(id); cursor !== 0; cursor = context.contents.next(cursor)) {
                const edge = context.contents.edge(cursor);
                if (edge.path.kind !== "Implementation" && edge.path.kind !== "Capture") this.put(edge.type, layout, at);
            }
            return;
        }
        this.put(id, layout, at);
        const plan = context.program.cleanup(id);
        if (!is<Cleanup>(plan)) return;
        const hook = plan.hook;
        if (hook !== null) this.instance(context, hook, at);
        for (let i: uint32 = 0; i < plan.parts.count; i += 1) {
            this.put(partType(context.program.part(context.program.at(plan.parts, i))), end, at);
        }
    }

    private expand(this: mut<Discovery>, context: Context, row: Demand): void {
        const id = row.subject;
        if (row.reason === "Link") return;
        const use = new UseSite(row.origin, row.home, row.source, row.body, row.operation);
        if (is<Id<InstanceKey>>(id)) {
            const origin = context.program.instance(id).origin;
            const here = new UseSite(origin, row.home, new Source(origin, 0), context.bodies.instance(id), null);
            this.signature(context, context.program.instance(id).signature, here);
            this.application(context, context.program.instance(id).application, here);
            this.body(context, context.bodies.instance(id), here);
        } else if (is<Id<ClosureKey>>(id)) {
            const origin = context.program.closure(id).origin;
            const here = new UseSite(origin, row.home, new Source(origin, 0), context.bodies.closure(id), null);
            this.signature(context, context.program.closure(id).signature, here);
            this.body(context, context.bodies.closure(id), here);
        } else if (is<Id<ExternalKey>>(id)) {
            this.signature(context, context.program.external(id).signature, use);
            this.application(context, context.program.external(id).application, use);
        } else if (is<Id<TypeRow>>(id)) this.type(context, id, use, row.reason === "End");
        else if (is<Id<Constant>>(id)) this.constant(context, id, use);
        else if (is<Id<ModuleConstantKey>>(id)) {
            const constant = context.program.constant(id);
            this.put(constant.type, layout, use);
            this.put(constant.value, value, use);
        } else if (is<Id<DeliveryKey>>(id)) {
            const built = context.program.delivery(id);
            if (row.reason === "Owned") this.put(built.concrete, end, use);
            else {
                this.put(built.seen, layout, use);
                this.put(built.concrete, layout, use);
                for (let i: uint32 = 0; i < built.functions.count; i += 1) {
                    this.instance(context, context.program.at(built.functions, i), use);
                }
            }
        } else this.put(context.program.alias(id.position).type, layout, use);
    }

    roots(this: mut<Discovery>, context: Context, entries: List<Entry>): void {
        let selected = new PairIndex();
        for (let i: uint32 = 0; i < rowCount(entries); i += 1) {
            const entry = rowAt(entries, i);
            selected.insert(entry.root.position, 0, 0);
            const origin = context.program.instance(entry.instance).origin;
            const at = new UseSite(origin, entry.root, new Source(origin, i), null, null);
            this.instance(context, entry.instance, at);
        }
        for (let i: uint32 = 0; i < rowCount(entries); i += 1) {
            const entry = rowAt(entries, i);
            const origin = context.program.instance(entry.instance).origin;
            const at = new UseSite(origin, entry.root, new Source(origin, i), null, null);
            const signature = context.program.instance(entry.instance).signature;
            this.signature(context, signature, at);
            if (signature.content.owned()) this.put(signature.result, end, at);
        }
        for (let i: uint32 = 0; i < context.program.aliases(); i += 1) {
            const row = context.program.alias(i);
            if (selected.lookup(row.root.position, 0) === null) continue;
            const at = new UseSite(row.origin, row.root, new Source(row.origin, i), null, null);
            this.put(new Id<ExportedAlias>(i), alias, at);
        }
        for (let i: uint32 = 0; i < rowCount(this.rows); i += 1) {
            const row: Demand = rowAt(this.rows, i);
            this.expand(context, row);
        }
    }

    private host(this: mut<Discovery>, selected: mut<SelectedKernels>, i: uint32): void {
        if (this.index.host(i)) selected.hosts.append(new Id<KernelInstance>(i));
    }

    private deviceBody(this: mut<Discovery>, context: Context, number: uint32, site: UseSite): void {
        if (number < context.program.instances()) this.put(new Id<InstanceKey>(number), kernelFunction, site);
        else this.put(new Id<ClosureKey>(number - context.program.instances()), kernelArrow, site);
        const checked = context.bodies.code(context.program, number);
        const order = written(checked.body, checked.body.root);
        for (let i: uint32 = 0; i < order.count(); i += 1) {
            const id = order.at(i);
            if (!checked.reached(id)) continue;
            const row = checked.body.row(id);
            const op = row.operation;
            if (!is<Call>(op)) continue;
            const external = externalOfTarget(op.target);
            if (external === null) continue;
            const rule = context.program.external(external).rules.effects.device;
            if (rule === null) throw new Error("Missing device operation");
            const at = new UseSite(row.origin, site.home, new Source(row.origin, i), number, id);
            if (rule.place) this.put(external, placement, at);
            const role = rule.role;
            if (role !== null && (role === "has" || role === "fail")) this.put(external, capability, at);
            else this.put(external, device, at);
        }
    }

    kernels(this: mut<Discovery>, context: Context, selected: mut<SelectedKernels>): void {
        for (let i: uint32 = 0; i < rowCount(context.program.kernels.hosts); i += 1) {
            const instance: borrow<KernelInstance> = rowAt(context.program.kernels.hosts, i);
            if (instance.bindings === 0 && this.index.selected(instance.body)) this.host(selected, i);
        }
        for (let i: uint32 = 0; i < selected.hosts.count(); i += 1) {
            const instance: borrow<KernelInstance> = rowAt(context.program.kernels.hosts, selected.hosts.at(i).position);
            for (let j: uint32 = 0; j < instance.calls.count(); j += 1) this.host(selected, instance.calls.valueAt(j));
        }
        for (let i: uint32 = 0; i < rowCount(context.program.kernels.launches); i += 1) {
            const launch: borrow<KernelLaunch> = rowAt(context.program.kernels.launches, i);
            if (!this.index.included(launch.host)) continue;
            const number = rowAt(context.program.kernels.hosts, launch.host).body;
            const origin = context.bodies.code(context.program, number).body.row(launch.operation).origin;
            const module = context.program.site(origin).module;
            const site = new UseSite(origin, module, new Source(origin, launch.input), number, launch.operation);
            selected.launches.append(new Id<KernelLaunch>(i));
            for (let j: uint32 = 0; j < launch.devices.count(); j += 1) {
                const index = launch.devices.at(j);
                if (!this.index.device(index)) continue;
                selected.devices.append(new Id<KernelInstance>(index));
                const body = rowAt(context.program.kernels.devices, index).body;
                this.deviceBody(context, body, site);
            }
        }
    }
}

export function collectDemand(program: Program, entries: List<Entry>, bodies: BodyList, contents: TypeContents,
    kernels: mut<SelectedKernels>): List<Demand> {
    let rows = createList<Demand>();
    const context = new Context(program, bodies, contents);
    let discovery = new Discovery(rows);
    discovery.roots(context, entries);
    discovery.kernels(context, kernels);
    return move(rows);
}

// A dense index of selected rows. Keep body numbers and provider ids in the original program.
export class DemandIndex {
    private code: Uint32Vector;
    private exposed: Uint32Vector;
    private providers: Uint32Vector;
    private constants: Uint32Vector;
    private deliveries: Uint32Vector;
    private releases: Uint32Vector;

    constructor(program: Program, bodies: BodyList, entries: List<Entry>, demand: List<Demand>) {
        this.code = zeros(bodies.count);
        this.exposed = zeros(bodies.instances);
        this.providers = zeros(program.externals());
        this.constants = zeros(program.values());
        this.deliveries = zeros(program.deliveries());
        this.releases = zeros(program.types.count());
        for (let i: uint32 = 0; i < rowCount(entries); i += 1) this.exposed.replace(rowAt(entries, i).instance.position, 1);
        for (let i: uint32 = 0; i < rowCount(demand); i += 1) {
            const row = rowAt(demand, i);
            const id = row.subject;
            if (is<Id<InstanceKey>>(id) && row.reason === "Code") this.code.replace(bodies.instance(id), 1);
            else if (is<Id<ClosureKey>>(id) && row.reason === "Code") this.code.replace(bodies.closure(id), 1);
            else if (is<Id<ExternalKey>>(id) && row.reason === "External") this.providers.replace(id.position, 1);
            else if (is<Id<Constant>>(id)) this.constants.replace(id.position, 1);
            else if (is<Id<DeliveryKey>>(id)) this.deliveries.replace(id.position, 1);
            else if (is<Id<TypeRow>>(id) && row.reason === "End") this.releases.replace(id.position, 1);
        }
    }

    body(number: uint32): boolean { return this.code.at(number) !== 0; }
    entry(id: InstanceId): boolean { return this.exposed.at(id.position) !== 0; }
    external(id: ExternalId): boolean { return this.providers.at(id.position) !== 0; }
    constant(id: ConstantId): boolean { return this.constants.at(id.position) !== 0; }
    delivery(id: DeliveryId): boolean { return this.deliveries.at(id.position) !== 0; }
    release(type: TypeId): boolean { return this.releases.at(type.position) !== 0; }
}

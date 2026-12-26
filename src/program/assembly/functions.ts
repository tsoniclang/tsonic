import { Id } from "../../base/identity/id.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import { zeros } from "../../base/identity/uint32-vector.js";
import { Graph } from "../../base/order/graph.js";
import { Inputs } from "../../core/bodies/inputs.js";
import type { Verified } from "../../core/bodies/verified.js";
import type { BodyRows } from "../../core/bodies/body.js";
import { behind, filled, Fillers } from "../../core/bodies/fillers.js";
import { ClosureBuild, Widen } from "../../core/operations/build.js";
import { bodyOfTarget, Call, externalOfTarget, ValueTarget } from "../../core/operations/call.js";
import type { OperationId, OperationRow } from "../../core/operations/operation.js";
import { Borrow, Copy, Move, Write } from "../../core/operations/transfer.js";
import { CallableConstant } from "../../core/storage/constant.js";
import type { DeliveryKey, InstanceId, InstanceKey } from "../../core/storage/key.js";
import type { Origin } from "../../core/storage/origin.js";
import type { PlaceId, Taken } from "../../core/storage/place.js";
import type { Slot, SlotId } from "../../core/storage/slot.js";
import { issueKERNEL03 } from "../../diagnostics/codes.js";
import { chargePublication, chargeSpecialization } from "../../diagnostics/dimensions.js";
import { Finding } from "../../diagnostics/finding.js";
import type { Reports } from "../../diagnostics/reports.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import { type borrow, Error, is, type mut, type origins, type uint32 } from "../../platform/core.js";
import { appendRow, rowAt, rowCount } from "../../platform/list.js";
import { kindCallable } from "../../types/domains/domains.js";
import { BodyList, SlotSpace } from "../rows/body-list.js";
import { FixedFunction, KernelBinding, KernelCapture, type KernelLaunch, type Kernels } from "../rows/kernels.js";
import type { Entry } from "../rows/boundary.js";
import { Operands } from "../rows/operands.js";
import type { Program } from "../rows/program.js";

// The verified input of selection. A visit never changes a body it reads.
export class KernelSource {
    readonly program: borrow<Program, program>;
    readonly bindings: borrow<Bindings, bindings>;
    readonly bodies: BodyList;
    readonly native: borrow<PairIndex, native>;

    constructor(program: Program, bindings: Bindings, native: PairIndex) {
        this.program = program;
        this.bindings = bindings;
        this.bodies = new BodyList(program);
        this.native = native;
    }
}

export class KernelWork {
    kernels: mut<Kernels, kernels>;
    reports: mut<Reports, reports>;

    constructor(kernels: mut<Kernels>, reports: mut<Reports>) {
        this.kernels = kernels;
        this.reports = reports;
    }
}

export class KernelBody {
    readonly source: borrow<KernelSource, source>;
    readonly owner: uint32;
    readonly environment: uint32;
    readonly index: uint32;
    readonly device: boolean;
    readonly fillers: origins<Fillers, source>;

    constructor(source: KernelSource, body: uint32, environment: uint32, index: uint32, device: boolean) {
        this.source = source;
        this.owner = body;
        this.environment = environment;
        this.index = index;
        this.device = device;
        this.fillers = new Fillers(source.bodies.code(source.program, body).body.rows);
    }
}

export function calleeBody(bodies: BodyList, call: Call): uint32 | null {
    const target = bodyOfTarget(call.target);
    if (target === null) return null;
    return is<Id<InstanceKey>>(target) ? bodies.instance(target) : bodies.closure(target);
}

export function argument(rows: BodyRows, call: Call, position: uint32): Taken {
    return rows.taken.at(rows.pool.at(call.inputs, position));
}

// A function input or capture, a closure build or a named function. A field of a run-time object is not fixed.
export type FunctionSource = SlotId | OperationId | InstanceId;

function fromPlace(program: Program, rows: BodyRows, place: PlaceId): Taken | null {
    const row = rows.places.at(place);
    if (row.steps.count === 1) return behind(rows, place);
    if (row.steps.count !== 0) return null;
    const root = row.root;
    return is<Id<Slot>>(root) ? root : program.rows.moduleConstants.at(root).value;
}

export function functionSource(program: Program, rows: BodyRows, fillers: Fillers, value: Taken): FunctionSource | null {
    let at: Taken | null = value;
    for (let step: uint32 = 0; at !== null && step <= rows.slots.count(); step += 1) {
        if (!is<Id<Slot>>(at)) {
            const constant = program.rows.constants.at(at);
            if (!is<CallableConstant>(constant)) return null;
            const target = constant.target;
            return is<Id<InstanceKey>>(target) ? target : null;
        }
        const source = fillers.source(at);
        if (source === null) return fillers.original(at) ? at : null;
        const op = rows.operations.at(source).operation;
        if (is<ClosureBuild>(op)) return source;
        if (is<Write>(op)) at = op.value;
        else if (is<Widen>(op)) at = op.value;
        else if (is<Borrow>(op)) at = fromPlace(program, rows, op.place);
        else if (is<Move>(op)) at = fromPlace(program, rows, op.place);
        else if (is<Copy>(op)) at = fromPlace(program, rows, op.place);
        else return null;
    }
    return null;
}

export function buildAt(rows: BodyRows, id: OperationId): ClosureBuild {
    const operation = rows.operations.at(id).operation;
    if (!is<ClosureBuild>(operation)) throw new Error("Expected the build of a kernel function");
    return operation;
}

export function dynamicFunction(bindings: Bindings, origin: Origin, reports: mut<Reports>): void {
    reports.report(Finding.plain(issueKERNEL03, bindings.syntax().span(origin.node), null));
}

// The indices are temporary. Only the selected functions and the lists that bind their inputs survive publication.
export class Functions {
    private functions: PairIndex;
    private pairs: PairIndex;
    private links: PairIndex;

    constructor() {
        this.functions = new PairIndex();
        this.pairs = new PairIndex();
        this.links = new PairIndex();
    }

    bind(this: mut<Functions>, kernels: mut<Kernels>, slot: SlotId, fixed: uint32, rest: uint32): uint32 {
        const next = this.pairs.count();
        const prior = this.pairs.insert(slot.position, fixed, next);
        const link = rowCount(kernels.bindings) + 1;
        const found = this.links.insert(prior === null ? next : prior, rest, link);
        if (found !== null) return found;
        appendRow(kernels.bindings, new KernelBinding(slot, fixed, rest));
        return link;
    }

    private intern(this: mut<Functions>, kernels: mut<Kernels>, fn: FixedFunction): uint32 {
        const next = rowCount(kernels.functions);
        const prior = this.functions.insert(fn.body, fn.bindings, next);
        if (prior !== null) return prior;
        appendRow(kernels.functions, fn);
        return next;
    }

    // Resolve functions recursively in the environment where the arrow was built. Other captures stay as values.
    resolve(this: mut<Functions>, here: KernelBody, work: mut<KernelWork>, value: Taken, site: Origin,
        depth: uint32): uint32 | null {
        const rows: borrow<BodyRows> = here.source.bodies.code(here.source.program, here.owner).body.rows;
        const source = functionSource(here.source.program, rows, here.fillers, value);
        if (is<Id<InstanceKey>>(source)) return this.intern(work.kernels, new FixedFunction(source.position, 0, source.position, null));
        if (is<Id<Slot>>(source)) {
            const fixed = work.kernels.fixed(here.environment, source);
            if (fixed !== null) return fixed;
        }
        if (!is<Id<OperationRow>>(source)) {
            dynamicFunction(here.source.bindings, site, work.reports);
            return null;
        }
        const span = here.source.bindings.syntax().span(site.node);
        if (!work.reports.checkDepth(chargeSpecialization, depth, span)) return null;
        const build = buildAt(rows, source);
        const body = here.source.bodies.closure(build.body);
        const closed = here.source.bodies.code(here.source.program, body);
        if (!work.reports.admitWork(chargePublication, 1 + build.captures.count, span)) return null;
        let captures: uint32 = 0;
        for (let i = build.captures.count; i > 0; i -= 1) {
            const capture = rows.captures.at(rows.pool.at(build.captures, i - 1));
            if (!here.source.program.types.kind(rows.slots.at(capture.value).type).same(kindCallable)) continue;
            const fixed = this.resolve(here, work, capture.value, capture.use, depth + 1);
            if (fixed === null) return null;
            const slot = closed.body.rows.pool.at<Slot>(closed.body.captures, i - 1);
            captures = this.bind(work.kernels, slot, fixed, captures);
        }
        return this.intern(work.kernels, new FixedFunction(body, captures, here.owner, source));
    }
}

// Flatten in build order, including repeated captures. They can have distinct values despite having the same function.
export function collectCaptures(context: KernelSource, work: mut<KernelWork>, fixed: uint32, launch: mut<KernelLaunch>,
    depth: uint32): boolean {
    const fn: FixedFunction = rowAt(work.kernels.functions, fixed);
    const id = fn.build;
    if (id === null) return true;
    const rows: borrow<BodyRows> = context.bodies.code(context.program, fn.owner).body.rows;
    const build = buildAt(rows, id);
    const span = context.bindings.syntax().span(rows.operations.at(id).origin.node);
    if (!work.reports.checkDepth(chargeSpecialization, depth, span)) return false;
    if (!work.reports.admitWork(chargePublication, 1 + build.captures.count, span)) return false;
    const code = context.bodies.code(context.program, fn.body);
    for (let i: uint32 = 0; i < build.captures.count; i += 1) {
        const capture = rows.captures.at(rows.pool.at(build.captures, i));
        const type = rows.slots.at(capture.value).type;
        const slot = code.body.rows.pool.at<Slot>(code.body.captures, i);
        const inner = work.kernels.fixed(fn.bindings, slot);
        if (inner === null) appendRow(launch.captures, new KernelCapture(fixed, i, capture.value, type, capture.use));
        else if (!collectCaptures(context, work, inner, launch, depth + 1)) return false;
    }
    return true;
}

// Host uses flow backwards through function values. Formals of a forwarding function can have both ordinary
// and kernel uses. A launch alone creates no edge to a function's host code. Its values still have host lifetimes.
class HostUses {
    private readonly context: borrow<KernelSource, context>;
    private readonly kernels: borrow<Kernels, kernels>;
    readonly space: SlotSpace;
    edges: Graph;

    constructor(context: KernelSource, kernels: Kernels) {
        this.context = context;
        this.kernels = kernels;
        this.space = new SlotSpace(context.program, context.bodies);
        this.edges = new Graph(this.space.count + context.bodies.count);
    }

    private use(this: mut<HostUses>, owner: uint32, consumer: uint32, value: Taken): void {
        if (is<Id<Slot>>(value)) {
            const rows: borrow<BodyRows> = this.context.bodies.code(this.context.program, owner).body.rows;
            if (this.context.program.types.kind(rows.slots.at(value).type).same(kindCallable)) this.edges.connect(consumer, this.space.at(owner, value));
            return;
        }
        const constant = this.context.program.rows.constants.at(value);
        if (!is<CallableConstant>(constant)) return;
        const target = constant.target;
        if (is<Id<InstanceKey>>(target)) this.edges.connect(consumer, this.space.count + target.position);
    }

    private call(this: mut<HostUses>, owner: uint32, rows: BodyRows, call: Call): void {
        const caller = this.space.count + owner;
        const body = calleeBody(this.context.bodies, call);
        const external = externalOfTarget(call.target);
        const target = call.target;
        if (body !== null) this.edges.connect(caller, this.space.count + body);
        if (is<ValueTarget>(target)) this.use(owner, caller, target.callee);
        for (let i: uint32 = 0; i < call.inputs.count; i += 1) {
            if (external !== null && this.context.native.lookup(external.position, i) !== null) continue;
            const consumer = body !== null && this.kernels.kernelInput(body, i) ? this.space.listed(this.context.program, this.context.bodies, body, false, i) : caller;
            this.use(owner, consumer, argument(rows, call, i));
        }
    }

    body(this: mut<HostUses>, owner: uint32, code: Verified): void {
        const rows: borrow<BodyRows> = code.body.rows;
        const caller = this.space.count + owner;
        this.edges.connect(caller, this.space.result(this.context.program, this.context.bodies, owner));
        let inputs = new Inputs();
        let operands = new Operands();
        for (let id = code.nextReached(0); id !== null; id = code.nextReached(id.position + 1)) {
            const op = rows.operations.at(id).operation;
            if (is<Call>(op)) {
                this.call(owner, rows, op);
                continue;
            }
            if (is<ClosureBuild>(op)) {
                const body = this.context.bodies.closure(op.body);
                this.edges.connect(this.space.at(owner, op.result), this.space.count + body);
                for (let i: uint32 = 0; i < op.captures.count; i += 1) {
                    const value = rows.captures.at(rows.pool.at(op.captures, i)).value;
                    const consumer = this.space.listed(this.context.program, this.context.bodies, body, true, i);
                    this.use(owner, consumer, value);
                }
                continue;
            }
            const result = filled(rows, op);
            const consumer = result !== null && this.context.program.types.kind(rows.slots.at(result).type).same(kindCallable)
                ? this.space.at(owner, result) : caller;
            inputs.read(rows, op);
            for (let i: uint32 = 0; i < inputs.count(); i += 1) this.use(owner, consumer, inputs.at(i).slot);
            operands.read(rows, op);
            for (let i: uint32 = 0; i < operands.values.count(); i += 1) this.use(owner, consumer, operands.values.at(i));
            for (let i: uint32 = 0; i < operands.globals.count(); i += 1) {
                const value = this.context.program.rows.moduleConstants.at(operands.globals.at(i)).value;
                this.use(owner, consumer, value);
            }
        }
    }
}

// Only a function selected for a device can lose its host body. Ordinary declarations and interface dispatch remain roots.
export function separateHosts(context: KernelSource, kernels: mut<Kernels>): void {
    const program: borrow<Program> = context.program;
    const bodies: borrow<BodyList> = context.bodies;
    let hosts = new HostUses(context, kernels);
    const offset = hosts.space.count;
    let marks = zeros(offset + bodies.count);
    let candidates = new PairIndex();
    for (let i: uint32 = 0; i < rowCount(kernels.devices); i += 1) candidates.insert(rowAt(kernels.devices, i).body, 0, 0);
    for (let i: uint32 = 0; i < rowCount(kernels.functions); i += 1) candidates.insert(rowAt(kernels.functions, i).body, 0, 0);
    for (let body: uint32 = 0; body < bodies.count; body += 1) {
        if (candidates.lookup(body, 0) === null) marks.replace(offset + body, 1);
        hosts.body(body, bodies.code(program, body));
    }
    if (program.main !== null) marks.replace(offset + program.main.position, 1);
    for (let i: uint32 = 0; i < program.rows.entries.count(); i += 1) {
        marks.replace(offset + program.rows.entries.at(new Id<Entry>(i)).instance.position, 1);
    }
    for (let i: uint32 = 0; i < program.rows.deliveries.count(); i += 1) {
        const methods = program.rows.deliveries.at(new Id<DeliveryKey>(i)).functions;
        for (let j: uint32 = 0; j < methods.count; j += 1) marks.replace(offset + program.rows.pool.at(methods, j).position, 1);
    }
    hosts.edges.spread(marks);
    for (let i: uint32 = 0; i < candidates.count(); i += 1) {
        const body = candidates.leftAt(i);
        if (marks.at(offset + body) === 0) kernels.exclusive.insert(body, 0, 0);
    }
}

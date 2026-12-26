import { Id } from "../../base/identity/id.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import { Uint32Vector, zeros } from "../../base/identity/uint32-vector.js";
import { Graph } from "../../base/order/graph.js";
import type { BodyRows } from "../../core/bodies/body.js";
import { Fillers } from "../../core/bodies/fillers.js";
import { Call, externalOfTarget, ValueTarget } from "../../core/operations/call.js";
import type { OperationId, OperationRow } from "../../core/operations/operation.js";
import type { ExternalKey, InstanceKey } from "../../core/storage/key.js";
import type { Origin } from "../../core/storage/origin.js";
import type { Taken } from "../../core/storage/place.js";
import { CaptureSlot, InputSlot, type Slot } from "../../core/storage/slot.js";
import { chargePublication, chargeSpecialization } from "../../diagnostics/dimensions.js";
import type { Reports } from "../../diagnostics/reports.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import { type borrow, is, move, type mut, type uint32 } from "../../platform/core.js";
import { appendRow, editRow, type List, rowAt, rowCount } from "../../platform/list.js";
import { kindCallable } from "../../types/domains/domains.js";
import { BodyList } from "../rows/body-list.js";
import { KernelInstance, KernelLaunch, Kernels } from "../rows/kernels.js";
import type { Program } from "../rows/program.js";
import { argument, buildAt, calleeBody, collectCaptures, dynamicFunction, Functions, functionSource, separateHosts } from "./functions.js";

function kernelInputs(program: Program): PairIndex {
    let inputs = new PairIndex();
    for (let i: uint32 = 0; i < program.rows.externals.count(); i += 1) {
        const external = program.rows.externals.at(new Id<ExternalKey>(i));
        const offset: uint32 = external.signature.receiver ? 1 : 0;
        for (let j: uint32 = 0; j < rowCount(external.rules.inputs.parameters); j += 1) {
            if (rowAt(external.rules.inputs.parameters, j).calls.kernel) inputs.insert(i, j + offset, 0);
        }
    }
    return move(inputs);
}

// Index the calls once. When a function input becomes static only its callers need another visit.
class Demands {
    private callers: Graph;
    private operations: Uint32Vector;
    private pending: Uint32Vector;
    private queued: Uint32Vector;
    private captures: PairIndex;
    // A body with a launch or with a call that passes a static function.
    needed: Uint32Vector;
    // Such a body whose environment must come from the caller.
    specialized: Uint32Vector;

    constructor(bodies: BodyList) {
        this.callers = new Graph(bodies.count);
        this.operations = new Uint32Vector(0xffff_ffff);
        this.pending = new Uint32Vector(0xffff_ffff);
        this.queued = zeros(bodies.count);
        this.captures = new PairIndex();
        this.needed = zeros(bodies.count);
        this.specialized = zeros(bodies.count);
    }

    private schedule(this: mut<Demands>, body: uint32): void {
        if (this.queued.at(body) !== 0) return;
        this.queued.replace(body, 1);
        this.pending.append(body);
    }

    private index(this: mut<Demands>, program: Program, bodies: BodyList, native: PairIndex): void {
        for (let owner: uint32 = 0; owner < bodies.count; owner += 1) {
            const code = bodies.code(program, owner);
            for (let id = code.nextReached(0); id !== null; id = code.nextReached(id.position + 1)) {
                const op = code.body.rows.operations.at(id).operation;
                if (!is<Call>(op)) continue;
                const body = calleeBody(bodies, op);
                if (body !== null) {
                    this.callers.connect(body, owner);
                    continue;
                }
                const external = externalOfTarget(op.target);
                if (external === null) continue;
                for (let i: uint32 = 0; i < op.inputs.count; i += 1) {
                    if (native.lookup(external.position, i) !== null) this.schedule(owner);
                }
            }
        }
    }

    private changed(this: mut<Demands>, body: uint32): void {
        this.specialized.replace(body, 1);
        for (let edge = this.callers.first(body); edge !== 0; edge = this.callers.next(edge)) {
            const caller = this.callers.target(edge);
            this.schedule(caller);
        }
    }

    // The data in a captured function need not be static. Its identity and the identities it captures do.
    private require(this: mut<Demands>, program: Program, rows: BodyRows, fillers: Fillers, kernels: mut<Kernels>,
        body: uint32, value: Taken, seen: mut<PairIndex>, origin: Origin, bindings: Bindings, reports: mut<Reports>): boolean {
        const source = functionSource(program, rows, fillers, value);
        if (is<Id<InstanceKey>>(source)) return true;
        if (is<Id<Slot>>(source)) {
            const role = rows.slots.at(source).role;
            if (is<InputSlot>(role)) {
                if (kernels.inputs.insert(body, role.position, 0) === null) this.changed(body);
                return true;
            }
            if (is<CaptureSlot>(role)) {
                if (this.captures.insert(body, role.position, 0) === null) this.changed(body);
                return true;
            }
        }
        if (!is<Id<OperationRow>>(source)) {
            dynamicFunction(bindings, origin, reports);
            return false;
        }
        if (seen.insert(source.position, 0, 0) !== null) return true;
        this.operations.append(source.position);
        return true;
    }

    private visit(this: mut<Demands>, program: Program, bodies: BodyList, native: PairIndex, body: uint32,
        kernels: mut<Kernels>, bindings: Bindings, reports: mut<Reports>): boolean {
        const code = bodies.code(program, body);
        const rows: borrow<BodyRows> = code.body.rows;
        const fillers = new Fillers(rows);
        let seen = new PairIndex();
        for (let id = code.nextReached(0); id !== null; id = code.nextReached(id.position + 1)) {
            const row = rows.operations.at(id);
            const call = row.operation;
            if (!is<Call>(call)) continue;
            const external = externalOfTarget(call.target);
            const target = calleeBody(bodies, call);
            const value = call.target;
            if (target !== null && this.specialized.at(target) !== 0 && is<ValueTarget>(value)) {
                if (!this.require(program, rows, fillers, kernels, body, value.callee, seen, row.origin, bindings, reports)) return false;
            }
            for (let i: uint32 = 0; i < call.inputs.count; i += 1) {
                const required = external !== null ? native.lookup(external.position, i) !== null
                    : target !== null && kernels.kernelInput(target, i);
                if (!required) continue;
                const input = argument(rows, call, i);
                if (!this.require(program, rows, fillers, kernels, body, input, seen, row.origin, bindings, reports)) return false;
            }
        }
        while (this.operations.count() !== 0) {
            const build = buildAt(rows, new Id<OperationRow>(this.operations.pop()));
            for (let i: uint32 = 0; i < build.captures.count; i += 1) {
                const capture = rows.captures.at(rows.pool.at(build.captures, i));
                if (!program.types.kind(rows.slots.at(capture.value).type).same(kindCallable)) continue;
                if (!this.require(program, rows, fillers, kernels, body, capture.value, seen, capture.use, bindings, reports)) return false;
            }
        }
        return true;
    }

    run(this: mut<Demands>, program: Program, bodies: BodyList, native: PairIndex, kernels: mut<Kernels>,
        bindings: Bindings, reports: mut<Reports>): boolean {
        this.index(program, bodies, native);
        while (this.pending.count() !== 0) {
            const body = this.pending.pop();
            this.needed.replace(body, 1);
            this.queued.replace(body, 0);
            if (!this.visit(program, bodies, native, body, kernels, bindings, reports)) return false;
        }
        return true;
    }
}

// Reserve before following edges. Recursion with the same environment reuses the reservation.
class Instances {
    private index: PairIndex;
    depths: Uint32Vector;

    constructor() {
        this.index = new PairIndex();
        this.depths = new Uint32Vector(0xffff_ffff);
    }

    add(this: mut<Instances>, rows: mut<List<KernelInstance>>, body: uint32, environment: uint32, depth: uint32): uint32 {
        const next = rowCount(rows);
        const prior = this.index.insert(body, environment, next);
        if (prior !== null) return prior;
        appendRow(rows, new KernelInstance(body, environment));
        this.depths.append(depth);
        return next;
    }
}

class Selection {
    private functions: Functions;
    private hosts: Instances;
    private devices: Instances;

    constructor() {
        this.functions = new Functions();
        this.hosts = new Instances();
        this.devices = new Instances();
    }

    private launch(this: mut<Selection>, program: Program, bodies: BodyList, bindings: Bindings, kernels: mut<Kernels>,
        host: uint32, id: OperationId, input: uint32, fixed: uint32, reports: mut<Reports>): boolean {
        const fn = rowAt(kernels.functions, fixed);
        const entry = this.devices.add(kernels.devices, fn.body, fn.bindings, 0);
        let launch = new KernelLaunch(host, id, input, fixed, entry);
        if (!collectCaptures(program, bodies, bindings, kernels, fixed, launch, 0, reports)) return false;
        appendRow(kernels.launches, move(launch));
        return true;
    }

    private call(this: mut<Selection>, program: Program, bodies: BodyList, bindings: Bindings, demands: Demands,
        kernels: mut<Kernels>, owner: uint32, environment: uint32, fillers: Fillers, device: boolean, index: uint32,
        id: OperationId, call: Call, origin: Origin, reports: mut<Reports>): boolean {
        const target = call.target;
        let body = calleeBody(bodies, call);
        if (!device && (body === null || demands.specialized.at(body) === 0)) return true;
        let selected: uint32 = 0;
        if (is<ValueTarget>(target)) {
            const fixed = this.functions.resolve(program, bodies, bindings, kernels, owner, environment, fillers,
                target.callee, origin, 0, reports);
            if (fixed === null) return false;
            const fn = rowAt(kernels.functions, fixed);
            body = fn.body;
            selected = fn.bindings;
        }
        if (body === null) return true;
        const rows: borrow<BodyRows> = bodies.code(program, owner).body.rows;
        const called = bodies.code(program, body);
        for (let i = call.inputs.count; i > 0; i -= 1) {
            const formal = called.body.rows.pool.at<Slot>(called.body.inputs, i - 1);
            const type = called.body.rows.slots.at(formal).type;
            if (device ? !program.types.kind(type).same(kindCallable) : !kernels.kernelInput(body, i - 1)) continue;
            const fixed = this.functions.resolve(program, bodies, bindings, kernels, owner, environment, fillers,
                argument(rows, call, i - 1), origin, 0, reports);
            if (fixed === null) return false;
            selected = this.functions.bind(kernels, formal, fixed, selected);
        }
        const depth = device ? this.devices.depths.at(index) : this.hosts.depths.at(index);
        const span = bindings.syntax().span(origin.node);
        if (!reports.admitWork(chargePublication, 1, span)) return false;
        if (!reports.checkDepth(chargeSpecialization, depth, span)) return false;
        if (device) {
            const child = this.devices.add(kernels.devices, body, selected, depth + 1);
            editRow(kernels.devices, index).calls.insert(id.position, 0, child);
        } else {
            const child = this.hosts.add(kernels.hosts, body, selected, depth + 1);
            editRow(kernels.hosts, index).calls.insert(id.position, 0, child);
        }
        return true;
    }

    private visit(this: mut<Selection>, program: Program, bodies: BodyList, bindings: Bindings, demands: Demands,
        native: PairIndex, kernels: mut<Kernels>, device: boolean, index: uint32, reports: mut<Reports>): boolean {
        const body = device ? rowAt(kernels.devices, index).body : rowAt(kernels.hosts, index).body;
        const environment = device ? rowAt(kernels.devices, index).bindings : rowAt(kernels.hosts, index).bindings;
        const code = bodies.code(program, body);
        const rows: borrow<BodyRows> = code.body.rows;
        const fillers = new Fillers(rows);
        for (let id = code.nextReached(0); id !== null; id = code.nextReached(id.position + 1)) {
            const row = rows.operations.at(id);
            const op = row.operation;
            if (!is<Call>(op)) continue;
            const external = externalOfTarget(op.target);
            if (external === null) {
                if (!this.call(program, bodies, bindings, demands, kernels, body, environment, fillers, device,
                    index, id, op, row.origin, reports)) return false;
            } else if (!device) {
                for (let i: uint32 = 0; i < op.inputs.count; i += 1) {
                    if (native.lookup(external.position, i) === null) continue;
                    const fixed = this.functions.resolve(program, bodies, bindings, kernels, body, environment, fillers,
                        argument(rows, op, i), row.origin, 0, reports);
                    if (fixed === null || !this.launch(program, bodies, bindings, kernels, index, id, i, fixed, reports)) return false;
                }
            }
        }
        return true;
    }

    run(this: mut<Selection>, program: Program, bodies: BodyList, bindings: Bindings, demands: Demands,
        native: PairIndex, kernels: mut<Kernels>, reports: mut<Reports>): boolean {
        for (let body: uint32 = 0; body < bodies.count; body += 1) {
            if (demands.needed.at(body) !== 0 && demands.specialized.at(body) === 0) this.hosts.add(kernels.hosts, body, 0, 0);
        }
        for (let i: uint32 = 0; i < rowCount(kernels.hosts); i += 1) {
            if (!this.visit(program, bodies, bindings, demands, native, kernels, false, i, reports)) return false;
        }
        for (let i: uint32 = 0; i < rowCount(kernels.devices); i += 1) {
            if (!this.visit(program, bodies, bindings, demands, native, kernels, true, i, reports)) return false;
        }
        for (let i: uint32 = 0; i < rowCount(kernels.launches); i += 1) {
            reached(kernels.devices, editRow(kernels.launches, i));
        }
        return true;
    }
}

function reached(devices: List<KernelInstance>, launch: mut<KernelLaunch>): void {
    let seen = new PairIndex();
    seen.insert(launch.entry, 0, 0);
    launch.devices.append(launch.entry);
    for (let i: uint32 = 0; i < launch.devices.count(); i += 1) {
        const edges: borrow<PairIndex> = rowAt(devices, launch.devices.at(i)).calls;
        for (let j: uint32 = 0; j < edges.count(); j += 1) {
            const child = edges.valueAt(j);
            if (seen.insert(child, 0, 0) === null) launch.devices.append(child);
        }
    }
}

export function prepareKernels(program: Program, bindings: Bindings, reports: mut<Reports>): Kernels | null {
    let kernels = new Kernels();
    const native = kernelInputs(program);
    if (native.count() === 0) return move(kernels);
    const bodies = new BodyList(program);
    let demands = new Demands(bodies);
    if (!demands.run(program, bodies, native, kernels, bindings, reports)) return null;
    let selection = new Selection();
    if (!selection.run(program, bodies, bindings, demands, native, kernels, reports)) return null;
    if (rowCount(kernels.functions) !== 0) separateHosts(program, bodies, native, kernels);
    return move(kernels);
}

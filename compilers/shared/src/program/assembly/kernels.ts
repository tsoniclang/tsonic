import { Id } from "../../base/identity/id.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import { Uint32Vector, zeros } from "../../base/identity/uint32-vector.js";
import { Graph } from "../../base/order/graph.js";
import type { BodyRows } from "../../core/bodies/body.js";
import { ClosureBuild } from "../../core/operations/build.js";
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
import type { BodyList } from "../rows/body-list.js";
import type { Entry } from "../rows/boundary.js";
import { type FixedFunction, KernelInstance, KernelLaunch, Kernels } from "../rows/kernels.js";
import type { Program } from "../rows/program.js";
import { argument, buildAt, functionSource } from "../rows/function-source.js";
import {
    calleeBody,
    collectCaptures,
    dynamicFunction,
    Functions,
    KernelBody,
    KernelSource,
    KernelWork,
    separateHosts,
} from "./functions.js";

function kernelInputs(program: Program): PairIndex {
    let inputs = new PairIndex();
    for (let i: uint32 = 0; i < program.rows.externals.count(); i += 1) {
        const external = program.rows.externals.at(new Id<ExternalKey>(i));
        const offset: uint32 = external.signature.receiver ? 1 : 0;
        for (let j: uint32 = 0; j < rowCount(external.rules.inputs.parameters); j += 1) {
            if (rowAt(external.rules.inputs.parameters, j).calls.kernel) {
                inputs.insert(i, j + offset, 0);
            }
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
        if (this.queued.at(body) !== 0) {
            return;
        }
        this.queued.replace(body, 1);
        this.pending.append(body);
    }

    private index(this: mut<Demands>, program: Program, bodies: BodyList, native: PairIndex): void {
        for (let owner: uint32 = 0; owner < bodies.count; owner += 1) {
            const code = bodies.code(program, owner);
            for (let id = code.nextReached(0); id !== null; id = code.nextReached(id.position + 1)) {
                const op = code.body.rows.operations.at(id).operation;
                if (!is<Call>(op)) {
                    continue;
                }
                const body = calleeBody(bodies, op);
                if (body !== null) {
                    this.callers.connect(body, owner);
                    continue;
                }
                const external = externalOfTarget(op.target);
                if (external === null) {
                    continue;
                }
                for (let i: uint32 = 0; i < op.inputs.count; i += 1) {
                    if (native.lookup(external.position, i) !== null) {
                        this.schedule(owner);
                    }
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
    private require(
        this: mut<Demands>,
        here: KernelBody,
        work: mut<KernelWork>,
        value: Taken,
        seen: mut<PairIndex>,
        origin: Origin,
    ): boolean {
        const rows: borrow<BodyRows> = here.source.bodies.code(here.source.program, here.owner).body.rows;
        const source = functionSource(here.source.program.rows, rows, here.fillers, value, null);
        if (is<Id<InstanceKey>>(source)) {
            return true;
        }
        if (is<Id<Slot>>(source)) {
            const role = rows.slots.at(source).role;
            if (is<InputSlot>(role)) {
                if (work.kernels.inputs.insert(here.owner, role.position, 0) === null) {
                    this.changed(here.owner);
                }
                return true;
            }
            if (is<CaptureSlot>(role)) {
                if (this.captures.insert(here.owner, role.position, 0) === null) {
                    this.changed(here.owner);
                }
                return true;
            }
        }
        if (!is<Id<OperationRow>>(source)) {
            dynamicFunction(here.source.bindings, origin, work.reports);
            return false;
        }
        if (seen.insert(source.position, 0, 0) !== null) {
            return true;
        }
        this.operations.append(source.position);
        return true;
    }

    private visit(this: mut<Demands>, context: KernelSource, body: uint32, work: mut<KernelWork>): boolean {
        const code = context.bodies.code(context.program, body);
        const rows: borrow<BodyRows> = code.body.rows;
        const here = new KernelBody(context, body, 0, 0, false);
        let seen = new PairIndex();
        for (let id = code.nextReached(0); id !== null; id = code.nextReached(id.position + 1)) {
            const row = rows.operations.at(id);
            const call = row.operation;
            if (!is<Call>(call)) {
                continue;
            }
            const external = externalOfTarget(call.target);
            const target = calleeBody(context.bodies, call);
            const value = call.target;
            if (target !== null && this.specialized.at(target) !== 0 && is<ValueTarget>(value)) {
                if (!this.require(here, work, value.callee, seen, row.origin)) {
                    return false;
                }
            }
            for (let i: uint32 = 0; i < call.inputs.count; i += 1) {
                const required =
                    external !== null
                        ? context.native.lookup(external.position, i) !== null
                        : target !== null && work.kernels.kernelInput(target, i);
                if (!required) {
                    continue;
                }
                const input = argument(rows, call, i);
                if (!this.require(here, work, input, seen, row.origin)) {
                    return false;
                }
            }
        }
        while (this.operations.count() !== 0) {
            const build = buildAt(rows, new Id<OperationRow>(this.operations.pop()));
            for (let i: uint32 = 0; i < build.captures.count; i += 1) {
                const capture = rows.captures.at(rows.pool.at(build.captures, i));
                if (!context.program.types.kind(rows.slots.at(capture.value).type).same(kindCallable)) {
                    continue;
                }
                if (!this.require(here, work, capture.value, seen, capture.use)) {
                    return false;
                }
            }
        }
        return true;
    }

    run(this: mut<Demands>, context: KernelSource, work: mut<KernelWork>): boolean {
        this.index(context.program, context.bodies, context.native);
        while (this.pending.count() !== 0) {
            const body = this.pending.pop();
            this.needed.replace(body, 1);
            this.queued.replace(body, 0);
            if (!this.visit(context, body, work)) {
                return false;
            }
        }
        return true;
    }
}

// Reserve before following edges. Recursion with the same environment reuses the reservation.
class Instances {
    private contexts: PairIndex;
    private index: PairIndex;
    depths: Uint32Vector;

    constructor() {
        this.contexts = new PairIndex();
        this.index = new PairIndex();
        this.depths = new Uint32Vector(0xffff_ffff);
    }

    add(
        this: mut<Instances>,
        rows: mut<List<KernelInstance>>,
        body: uint32,
        environment: uint32,
        depth: uint32,
        site: Origin | null,
    ): uint32 {
        const next = rowCount(rows);
        const fresh = this.contexts.count();
        const context = this.contexts.insert(body, environment, fresh) ?? fresh;
        const prior = this.index.insert(context, site === null ? 0 : site.node.position + 1, next);
        if (prior !== null) {
            return prior;
        }
        appendRow(rows, new KernelInstance(body, environment, site));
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

    private launch(
        this: mut<Selection>,
        here: KernelBody,
        work: mut<KernelWork>,
        id: OperationId,
        input: uint32,
        fixed: uint32,
    ): boolean {
        const fn = rowAt(work.kernels.functions, fixed);
        const entry = this.devices.add(work.kernels.devices, fn.body, fn.bindings, 0, null);
        let launch = new KernelLaunch(here.index, id, input, fixed, entry);
        if (!collectCaptures(here.source, work, fixed, launch, 0)) {
            return false;
        }
        appendRow(work.kernels.launches, move(launch));
        return true;
    }

    private call(
        this: mut<Selection>,
        here: KernelBody,
        work: mut<KernelWork>,
        id: OperationId,
        call: Call,
        origin: Origin,
    ): boolean {
        const target = call.target;
        const external = externalOfTarget(target);
        const helper = external === null ? null : here.source.program.external(external).deviceBody;
        let body = helper === null ? calleeBody(here.source.bodies, call) : here.source.bodies.instance(helper);
        let selected: uint32 = 0;
        if (is<ValueTarget>(target)) {
            const fixed = this.functions.resolve(here, work, target.callee, origin, 0);
            if (fixed === null) {
                return false;
            }
            if (here.device) {
                editRow(work.kernels.devices, here.index).functions.insert(id.position, 0, fixed);
            }
            const fn = rowAt(work.kernels.functions, fixed);
            body = fn.body;
            selected = fn.bindings;
        }
        if (body === null) {
            return true;
        }
        const rows: borrow<BodyRows> = here.source.bodies.code(here.source.program, here.owner).body.rows;
        const called = here.source.bodies.code(here.source.program, body);
        for (let i = call.inputs.count; i > 0; i -= 1) {
            const formal = called.body.rows.pool.at<Slot>(called.body.inputs, i - 1);
            const type = called.body.rows.slots.at(formal).type;
            if (
                here.device
                    ? !here.source.program.types.kind(type).same(kindCallable)
                    : !work.kernels.kernelInput(body, i - 1)
            ) {
                continue;
            }
            const fixed = this.functions.resolve(here, work, argument(rows, call, i - 1), origin, 0);
            if (fixed === null) {
                return false;
            }
            if (here.device) {
                editRow(work.kernels.devices, here.index).functions.insert(id.position, i, fixed);
            }
            selected = this.functions.bind(work.kernels, formal, fixed, selected);
        }
        const depth = here.device ? this.devices.depths.at(here.index) : this.hosts.depths.at(here.index);
        const span = here.source.bindings.syntax().span(origin.node);
        if (!work.reports.admitWork(chargePublication, 1, span)) {
            return false;
        }
        if (!work.reports.checkDepth(chargeSpecialization, depth, span)) {
            return false;
        }
        if (here.device) {
            const site = helper === null ? rowAt(work.kernels.devices, here.index).methodSite : origin;
            const child = this.devices.add(work.kernels.devices, body, selected, depth + 1, site);
            editRow(work.kernels.devices, here.index).calls.insert(id.position, 0, child);
        } else {
            const child = this.hosts.add(work.kernels.hosts, body, selected, depth + 1, null);
            editRow(work.kernels.hosts, here.index).calls.insert(id.position, 0, child);
        }
        return true;
    }

    // A native operation can take functions too. Its implementation calls the selected device routines.
    private callbacks(
        this: mut<Selection>,
        here: KernelBody,
        work: mut<KernelWork>,
        id: OperationId,
        call: Call,
    ): boolean {
        const external = externalOfTarget(call.target);
        if (external === null) {
            return true;
        }
        const program: borrow<Program> = here.source.program;
        const native = program.rows.externals.at(external);
        if (native.rules.effects.device === null) {
            return true;
        }
        const rows: borrow<BodyRows> = here.source.bodies.code(program, here.owner).body.rows;
        const origin = rows.operations.at(id).origin;
        const depth = this.devices.depths.at(here.index);
        for (let i: uint32 = 0; i < call.inputs.count; i += 1) {
            const formal = program.rows.inputs.at(program.rows.pool.at(native.signature.inputs, i));
            if (!program.types.kind(formal.type).same(kindCallable)) {
                continue;
            }
            const fixed = this.functions.resolve(here, work, argument(rows, call, i), origin, 0);
            if (fixed === null) {
                return false;
            }
            const site = here.source.bindings.syntax().span(origin.node);
            if (!work.reports.checkDepth(chargeSpecialization, depth, site)) {
                return false;
            }
            const fn: FixedFunction = rowAt(work.kernels.functions, fixed);
            const method = rowAt(work.kernels.devices, here.index).methodSite;
            const child = this.devices.add(work.kernels.devices, fn.body, fn.bindings, depth + 1, method);
            editRow(work.kernels.devices, here.index).calls.insert(id.position, i + 1, child);
            editRow(work.kernels.devices, here.index).functions.insert(id.position, i + 1, fixed);
        }
        return true;
    }

    private values(this: mut<Selection>, here: KernelBody, work: mut<KernelWork>): boolean {
        const program: borrow<Program> = here.source.program;
        const code = here.source.bodies.code(program, here.owner);
        const rows: borrow<BodyRows> = code.body.rows;
        for (let i: uint32 = 0; i < rows.slots.count(); i += 1) {
            const slot = new Id<Slot>(i);
            if (!program.types.kind(rows.slots.at(slot).type).same(kindCallable)) {
                continue;
            }
            let fixed = work.kernels.fixed(here.environment, slot);
            if (fixed === null) {
                const id = here.fillers.source(slot);
                if (id === null || !code.reached(id)) {
                    continue;
                }
                const origin = rows.operations.at(id).origin;
                fixed = this.functions.resolve(here, work, slot, origin, 0);
                if (fixed === null) {
                    return false;
                }
            }
            editRow(work.kernels.devices, here.index).values.insert(i, 0, fixed);
        }
        return true;
    }

    private visit(
        this: mut<Selection>,
        context: KernelSource,
        demands: Demands,
        work: mut<KernelWork>,
        device: boolean,
        index: uint32,
    ): boolean {
        const body = device ? rowAt(work.kernels.devices, index).body : rowAt(work.kernels.hosts, index).body;
        const environment = device
            ? rowAt(work.kernels.devices, index).bindings
            : rowAt(work.kernels.hosts, index).bindings;
        const code = context.bodies.code(context.program, body);
        const rows: borrow<BodyRows> = code.body.rows;
        const here = new KernelBody(context, body, environment, index, device);
        if (device && !this.values(here, work)) {
            return false;
        }
        for (let id = code.nextReached(0); id !== null; id = code.nextReached(id.position + 1)) {
            const row = rows.operations.at(id);
            const op = row.operation;
            if (device && is<ClosureBuild>(op)) {
                const fixed = rowAt(work.kernels.devices, index).values.lookup(op.result.position, 0);
                if (fixed === null) {
                    return false;
                }
                editRow(work.kernels.devices, index).functions.insert(id.position, 0, fixed);
            }
            if (!is<Call>(op)) {
                continue;
            }
            const external = externalOfTarget(op.target);
            if (external === null) {
                const child = calleeBody(context.bodies, op);
                if (!device && (child === null || demands.specialized.at(child) === 0)) {
                    continue;
                }
                if (!this.call(here, work, id, op, row.origin)) {
                    return false;
                }
            } else if (device) {
                if (context.program.external(external).deviceBody !== null) {
                    if (!this.call(here, work, id, op, row.origin)) {
                        return false;
                    }
                } else if (!this.callbacks(here, work, id, op)) {
                    return false;
                }
            } else {
                for (let i: uint32 = 0; i < op.inputs.count; i += 1) {
                    if (context.native.lookup(external.position, i) === null) {
                        continue;
                    }
                    const fixed = this.functions.resolve(here, work, argument(rows, op, i), row.origin, 0);
                    if (fixed === null || !this.launch(here, work, id, i, fixed)) {
                        return false;
                    }
                }
            }
        }
        return true;
    }

    run(this: mut<Selection>, context: KernelSource, demands: Demands, work: mut<KernelWork>): boolean {
        for (let body: uint32 = 0; body < context.bodies.count; body += 1) {
            if (demands.needed.at(body) !== 0 && demands.specialized.at(body) === 0) {
                this.hosts.add(work.kernels.hosts, body, 0, 0, null);
            }
        }
        // A call from outside the program supplies no static function identities.
        for (let i: uint32 = 0; i < context.program.rows.entries.count(); i += 1) {
            const entry = context.program.rows.entries.at(new Id<Entry>(i));
            const body = context.bodies.instance(entry.instance);
            if (demands.specialized.at(body) !== 0) {
                this.hosts.add(work.kernels.hosts, body, 0, 0, null);
            }
        }
        for (let i: uint32 = 0; i < rowCount(work.kernels.hosts); i += 1) {
            if (!this.visit(context, demands, work, false, i)) {
                return false;
            }
        }
        for (let i: uint32 = 0; i < rowCount(work.kernels.devices); i += 1) {
            if (!this.visit(context, demands, work, true, i)) {
                return false;
            }
        }
        return true;
    }
}

export function prepareKernels(program: Program, bindings: Bindings, reports: mut<Reports>): Kernels | null {
    let kernels = new Kernels();
    const native = kernelInputs(program);
    if (native.count() === 0) {
        return move(kernels);
    }
    const context = new KernelSource(program, bindings, native);
    let work = new KernelWork(kernels, reports);
    let demands = new Demands(context.bodies);
    if (!demands.run(context, work)) {
        return null;
    }
    let selection = new Selection();
    if (!selection.run(context, demands, work)) {
        return null;
    }
    if (rowCount(kernels.functions) !== 0) {
        separateHosts(context, kernels);
    }
    return move(kernels);
}

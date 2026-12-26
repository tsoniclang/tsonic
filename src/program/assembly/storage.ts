import { Id } from "../../base/identity/id.js";
import { Uint32Vector } from "../../base/identity/uint32-vector.js";
import type { BodyRows } from "../../core/bodies/body.js";
import { Fillers } from "../../core/bodies/fillers.js";
import { Call, ValueTarget } from "../../core/operations/call.js";
import type { OperationId } from "../../core/operations/operation.js";
import { Write } from "../../core/operations/transfer.js";
import type { Origin } from "../../core/storage/origin.js";
import { FieldStep, TargetStep, type Taken } from "../../core/storage/place.js";
import { CaptureSlot, InputSlot, Slot } from "../../core/storage/slot.js";
import type { DiagnosticCode } from "../../diagnostics/detail.js";
import { issueKERNEL05 } from "../../diagnostics/codes.js";
import { Finding } from "../../diagnostics/finding.js";
import type { Reports } from "../../diagnostics/reports.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import { type borrow, Error, type ImplicitlyCopyable, is, move, type mut, type uint32 } from "../../platform/core.js";
import { appendRow, createList, type List, rowAt, rowCount } from "../../platform/list.js";
import type { Span } from "../../source/span.js";
import { BodyList } from "../rows/body-list.js";
import { CaptureField, KernelAccess, type KernelPlan } from "../rows/kernel-checks.js";
import type { Program } from "../rows/program.js";
import { transferred } from "./features.js";
import { argument, functionSource } from "./functions.js";

// A device call, with the feature choices and the argument bindings of this path.
export class Visit implements ImplicitlyCopyable {
    readonly device: uint32;
    readonly parent: uint32;
    readonly call: OperationId;
    readonly fixed: uint32 | null;
    readonly guard: uint32;

    constructor(device: uint32, parent: uint32, call: OperationId, fixed: uint32 | null, guard: uint32) {
        this.device = device;
        this.parent = parent;
        this.call = call;
        this.fixed = fixed;
        this.guard = guard;
    }
}

function field(plan: mut<KernelPlan>, outer: uint32, position: uint32): uint32 {
    for (let i: uint32 = 0; i < rowCount(plan.fields); i += 1) {
        const part = rowAt(plan.fields, i);
        if (part.outer === outer && part.position === position) return i + 1;
    }
    appendRow(plan.fields, new CaptureField(outer, position));
    return rowCount(plan.fields);
}

function coincide(plan: KernelPlan, left: uint32, right: uint32): boolean {
    for (let first = left; first !== 0; ) {
        const a = rowAt(plan.guards, first - 1);
        for (let second = right; second !== 0; ) {
            const b = rowAt(plan.guards, second - 1);
            if (a.name === b.name && a.positive !== b.positive) return false;
            second = b.outer;
        }
        first = a.outer;
    }
    return true;
}

export function recordAccess(plan: mut<KernelPlan>, use: KernelAccess, bindings: Bindings, reports: mut<Reports>): boolean {
    const syntax = bindings.syntax();
    for (let i: uint32 = 0; i < rowCount(plan.accesses); i += 1) {
        const prior = rowAt(plan.accesses, i);
        if (prior.capture !== use.capture || prior.path !== use.path) continue;
        if ((prior.role === "read") === (use.role === "read")) continue;
        if (!coincide(plan, prior.guard, use.guard)) continue;
        reports.report(Finding.plain(issueKERNEL05, syntax.span(use.site.node), syntax.span(prior.site.node)));
        return false;
    }
    appendRow(plan.accesses, use);
    return true;
}

// A value passed by a caller or an environment. Field selections are gathered from leaf to root.
function through(rows: BodyRows, fillers: Fillers, taken: Taken, path: mut<Uint32Vector>): InputSlot | CaptureSlot | null {
    let value = taken;
    for (let step: uint32 = 0; step <= rows.slots.count(); step += 1) {
        if (!is<Id<Slot>>(value)) return null;
        if (fillers.original(value)) {
            const role = rows.slots.at(value).role;
            return is<InputSlot | CaptureSlot>(role) ? role : null;
        }
        const op = fillers.only(value);
        if (is<Write>(op)) {
            value = op.value;
            continue;
        }
        const place = transferred(op);
        if (place === null) return null;
        const item = rows.places.at(place);
        for (let i = item.steps.count; i > 0; i -= 1) {
            const part = rows.steps.at(rows.pool.at(item.steps, i - 1));
            if (is<FieldStep>(part)) path.append(part.position);
            else if (!is<TargetStep>(part)) return null;
        }
        const root = item.root;
        if (!is<Id<Slot>>(root)) return null;
        value = root;
    }
    return null;
}

export class Visits {
    readonly program: borrow<Program, program>;
    readonly bindings: borrow<Bindings, bindings>;
    readonly bodies: BodyList;
    readonly launch: uint32;
    private rows: List<Visit>;

    constructor(program: Program, bindings: Bindings, launch: uint32) {
        this.program = program;
        this.bindings = bindings;
        this.launch = launch;
        this.bodies = new BodyList(program);
        const item = rowAt(program.kernels.launches, launch);
        this.rows = createList<Visit>();
        appendRow(this.rows, new Visit(item.entry, 0, item.operation, item.kernel, 0));
    }

    at(index: uint32): Visit { return rowAt(this.rows, index); }
    count(): uint32 { return rowCount(this.rows); }

    private body(visit: uint32): uint32 { return rowAt(this.program.kernels.devices, this.at(visit).device).body; }

    private caller(visit: uint32): uint32 {
        if (visit !== 0) return this.body(this.at(visit).parent);
        const host = rowAt(this.program.kernels.launches, this.launch).host;
        return rowAt(this.program.kernels.hosts, host).body;
    }

    site(visit: uint32): Span {
        const code = this.bodies.code(this.program, this.caller(visit));
        return this.bindings.syntax().span(code.body.rows.operations.at(this.at(visit).call).origin.node);
    }

    refuse(code: DiagnosticCode, origin: Origin, visit: uint32, reports: mut<Reports>): boolean {
        let trail = createList<Span>();
        for (let at = visit; at !== 0; ) {
            at = this.at(at).parent;
            appendRow(trail, this.site(at));
        }
        reports.report(Finding.traced(code, this.bindings.syntax().span(origin.node), this.site(visit), move(trail)));
        return false;
    }

    // Re-entering the same body on the same path cannot reveal another operation.
    follow(this: mut<Visits>, parent: uint32, id: OperationId, guard: uint32, fillers: Fillers): void {
        const instance = rowAt(this.program.kernels.devices, this.at(parent).device);
        const device = instance.calls.lookup(id.position, 0);
        if (device === null) return;
        for (let at = parent; ; at = this.at(at).parent) {
            if (this.at(at).device === device) return;
            if (at === 0) break;
        }
        const rows: borrow<BodyRows> = this.bodies.code(this.program, instance.body).body.rows;
        const op = rows.operations.at(id).operation;
        if (!is<Call>(op)) throw new Error("Expected a device call");
        const target = op.target;
        let fixed: uint32 | null = null;
        if (is<ValueTarget>(target)) {
            const value = functionSource(this.program, rows, fillers, target.callee);
            if (is<Id<Slot>>(value)) fixed = this.program.kernels.fixed(instance.bindings, value);
        }
        appendRow(this.rows, new Visit(device, parent, id, fixed, guard));
    }

    private captured(fixed: uint32, position: uint32): uint32 | null {
        const launch = rowAt(this.program.kernels.launches, this.launch);
        for (let i: uint32 = 0; i < rowCount(launch.captures); i += 1) {
            const item = rowAt(launch.captures, i);
            if (item.fixed === fixed && item.position === position) return i;
        }
        return null;
    }

    access(visit: uint32, input: Taken, plan: mut<KernelPlan>, role: string, guard: uint32, origin: Origin): KernelAccess | null {
        let path = new Uint32Vector(0xffff_ffff);
        let index = visit;
        let value = input;
        while (true) {
            const step = this.at(index);
            const rows: borrow<BodyRows> = this.bodies.code(this.program, this.body(index)).body.rows;
            const source = through(rows, new Fillers(rows), value, path);
            if (source === null) return null;
            if (is<CaptureSlot>(source)) {
                const fixed = step.fixed;
                const capture = fixed === null ? null : this.captured(fixed, source.position);
                if (capture === null) return null;
                let key: uint32 = 0;
                while (path.count() !== 0) key = field(plan, key, path.pop());
                return new KernelAccess(capture, key, role, guard, origin);
            }
            if (index === 0) return null;
            index = step.parent;
            const caller: borrow<BodyRows> = this.bodies.code(this.program, this.body(index)).body.rows;
            const call = caller.operations.at(step.call).operation;
            if (!is<Call>(call)) throw new Error("Expected an enclosing call");
            value = argument(caller, call, source.position);
        }
    }
}

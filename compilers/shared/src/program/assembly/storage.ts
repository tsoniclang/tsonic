import { Uint32Vector } from "../../base/identity/uint32-vector.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import { Id } from "../../base/identity/id.js";
import { resultOf } from "../../core/bodies/inputs.js";
import type { BodyRows } from "../../core/bodies/body.js";
import { Leave, ReturnExit } from "../../core/operations/control.js";
import { ArrayBuild, Begin, ClosureBuild, Widen } from "../../core/operations/build.js";
import { Call } from "../../core/operations/call.js";
import type { OperationId, OperationRow } from "../../core/operations/operation.js";
import { Write } from "../../core/operations/transfer.js";
import type { Origin } from "../../core/storage/origin.js";
import {
    ArmStep,
    ElementStep,
    FieldStep,
    type PlaceId,
    stepType,
    TargetStep,
    type Taken,
} from "../../core/storage/place.js";
import { type Constant, ScalarConstant } from "../../core/storage/constant.js";
import { kindArray, kindUnion } from "../../types/domains/domains.js";
import { CaptureSlot, InputSlot, Slot, type SlotId } from "../../core/storage/slot.js";
import { Advice, type DiagnosticCode } from "../../diagnostics/detail.js";
import { chargePublication } from "../../diagnostics/dimensions.js";
import { issueKERNEL02, issueKERNEL05 } from "../../diagnostics/codes.js";
import { Finding } from "../../diagnostics/finding.js";
import type { Reports } from "../../diagnostics/reports.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import {
    type owned,
    type borrow,
    type ImplicitlyCopyable,
    is,
    move,
    type mut,
    type uint32,
} from "../../platform/core.js";
import { appendRow, createList, type List, rowAt, rowCount } from "../../platform/list.js";
import { Call as CallNode } from "../../syntax/nodes/expression.js";
import type { Span } from "../../source/span.js";
import { BodyList } from "../rows/body-list.js";
import { type CaptureField, type FeatureGuard, KernelAccess, type KernelPlan } from "../rows/kernel-checks.js";
import type { Program } from "../rows/program.js";
import { transferred } from "./features.js";
import { argument } from "../rows/function-source.js";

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

function coincide(plan: KernelPlan, left: uint32, right: uint32): boolean {
    for (let first = left; first !== 0;) {
        const a = rowAt(plan.guards, first - 1);
        for (let second = right; second !== 0;) {
            const b = rowAt(plan.guards, second - 1);
            if (a.name === b.name && a.positive !== b.positive) {
                return false;
            }
            second = b.outer;
        }
        first = a.outer;
    }
    return true;
}

function recordAccess(plan: mut<KernelPlan>, use: KernelAccess, bindings: Bindings, reports: mut<Reports>): boolean {
    const syntax = bindings.syntax();
    for (let link = plan.firstAccess(use.capture, use.path); link !== 0; link = plan.nextAccess(link)) {
        const prior = rowAt(plan.accesses, link - 1);
        if ((prior.role === "read") === (use.role === "read")) {
            continue;
        }
        if (!coincide(plan, prior.guard, use.guard)) {
            continue;
        }
        reports.report(Finding.plain(issueKERNEL05, syntax.span(use.site.node), syntax.span(prior.site.node)));
        return false;
    }
    plan.record(use);
    return true;
}

class Invocation implements ImplicitlyCopyable {
    readonly caller: uint32;
    readonly id: OperationId;
    readonly child: uint32;

    constructor(caller: uint32, id: OperationId, child: uint32) {
        this.caller = caller;
        this.id = id;
        this.child = child;
    }
}

export class Visits {
    readonly program: borrow<Program, program>;
    readonly bindings: borrow<Bindings, bindings>;
    readonly bodies: BodyList;
    readonly launch: uint32;
    private rows: List<Visit>;
    private reached: PairIndex;
    // Includes calls back to a visit already on this path.
    calls: PairIndex;
    callbacks: List<Invocation>;

    constructor(program: Program, bindings: Bindings, launch: uint32) {
        this.program = program;
        this.bindings = bindings;
        this.launch = launch;
        this.bodies = new BodyList(program);
        const item = rowAt(program.kernels.launches, launch);
        this.rows = createList<Visit>();
        this.reached = new PairIndex();
        this.calls = new PairIndex();
        this.callbacks = createList<Invocation>();
        appendRow(this.rows, new Visit(item.entry, 0, item.operation, item.kernel, 0));
    }

    at(index: uint32): Visit {
        return rowAt(this.rows, index);
    }
    count(): uint32 {
        return rowCount(this.rows);
    }

    mark(this: mut<Visits>, index: uint32, id: OperationId, guard: uint32): void {
        this.reached.insert(index, id.position, guard);
    }
    guard(index: uint32, id: OperationId): uint32 | null {
        return this.reached.lookup(index, id.position);
    }
    includes(index: uint32, id: OperationId): boolean {
        return this.reached.lookup(index, id.position) !== null;
    }
    child(index: uint32, id: OperationId): uint32 | null {
        return this.calls.lookup(index, id.position);
    }

    body(visit: uint32): uint32 {
        return rowAt(this.program.kernels.devices, this.at(visit).device).body;
    }

    private caller(visit: uint32): uint32 {
        if (visit !== 0) {
            return this.body(this.at(visit).parent);
        }
        const host = rowAt(this.program.kernels.launches, this.launch).host;
        return rowAt(this.program.kernels.hosts, host).body;
    }

    site(visit: uint32): Span {
        const code = this.bodies.code(this.program, this.caller(visit));
        return this.bindings.syntax().span(code.body.rows.operations.at(this.at(visit).call).origin.node);
    }

    refuse(code: DiagnosticCode, origin: Origin, visit: uint32, reports: mut<Reports>): boolean {
        let trail = createList<Span>();
        for (let at = visit; at !== 0;) {
            at = this.at(at).parent;
            appendRow(trail, this.site(at));
        }
        reports.report(Finding.traced(code, this.bindings.syntax().span(origin.node), this.site(visit), move(trail)));
        return false;
    }

    // A repeated instance on the same path links to the active visit.
    follow(this: mut<Visits>, parent: uint32, id: OperationId, guard: uint32, key: uint32): void {
        const instance = rowAt(this.program.kernels.devices, this.at(parent).device);
        const device = instance.calls.lookup(id.position, key);
        if (device === null) {
            return;
        }
        let child = this.count();
        for (let at = parent; ; at = this.at(at).parent) {
            if (this.at(at).device === device) {
                child = at;
                break;
            }
            if (at === 0) {
                break;
            }
        }
        if (child === this.count()) {
            const fixed = instance.functions.lookup(id.position, key);
            appendRow(this.rows, new Visit(device, parent, id, fixed, guard));
        }
        if (key === 0) {
            this.calls.insert(parent, id.position, child);
        } else {
            appendRow(this.callbacks, new Invocation(parent, id, child));
        }
    }

    owner(visit: uint32, fixed: uint32, build: OperationId): uint32 | null {
        let index = visit;
        while (index !== 0) {
            index = this.at(index).parent;
            const instance = rowAt(this.program.kernels.devices, this.at(index).device);
            const owner = rowAt(this.program.kernels.functions, fixed).owner;
            const chosen = instance.functions.lookup(build.position, 0);
            if (instance.body === owner && chosen !== null && chosen === fixed) {
                return index;
            }
        }
        return null;
    }

    captured(fixed: uint32, position: uint32): uint32 | null {
        const launch = rowAt(this.program.kernels.launches, this.launch);
        for (let i: uint32 = 0; i < rowCount(launch.captures); i += 1) {
            const item = rowAt(launch.captures, i);
            if (item.fixed === fixed && item.position === position) {
                return i;
            }
        }
        return null;
    }
}

// Wait until the visits include all returns of a called helper.
export class StorageInput implements ImplicitlyCopyable {
    readonly visit: uint32;
    readonly value: Taken;
    readonly role: string;
    readonly guard: uint32;
    readonly origin: Origin;

    constructor(visit: uint32, value: Taken, role: owned<string>, guard: uint32, origin: Origin) {
        this.visit = visit;
        this.value = value;
        this.role = role;
        this.guard = guard;
        this.origin = origin;
    }
}

class Source implements ImplicitlyCopyable {
    readonly visit: uint32;
    readonly slot: SlotId;
    readonly path: uint32;
    readonly guard: uint32;

    constructor(visit: uint32, slot: SlotId, path: uint32, guard: uint32) {
        this.visit = visit;
        this.slot = slot;
        this.path = path;
        this.guard = guard;
    }
}

function element(program: Program, step: ElementStep): uint32 | null {
    const index = step.index;
    if (!is<Id<Constant>>(index)) {
        return null;
    }
    const item = program.rows.constants.at(index);
    return is<ScalarConstant>(item) ? item.value.bits.word3 : null;
}

// A write to a containing object supplies the remaining field path. A
// write to any other field of the same object does not affect this use.
function tail(program: Program, rows: BodyRows, plan: KernelPlan, site: PlaceId, source: Source): uint32 | null {
    const place = rows.places.at(site);
    const base = place.root;
    if (!is<Id<Slot>>(base) || !base.same(source.slot)) {
        return null;
    }
    let path = source.path;
    for (let i: uint32 = 0; i < place.steps.count; i += 1) {
        const step = rows.steps.at(rows.pool.at(place.steps, i));
        if (is<TargetStep>(step)) {
            continue;
        }
        if (path === 0) {
            return null;
        }
        const next = rowAt(plan.fields, path - 1);
        if (is<FieldStep>(step)) {
            if (next.position !== step.position) {
                return null;
            }
        } else if (is<ArmStep>(step)) {
            if (next.position !== step.type.position) {
                return null;
            }
        } else if (is<ElementStep>(step)) {
            const at = element(program, step);
            if (at !== null && at !== next.position) {
                return null;
            }
        } else {
            return null;
        }
        path = next.outer;
    }
    return path;
}

function both(plan: mut<KernelPlan>, use: uint32, origin: uint32): uint32 | null {
    let result = use;
    for (let key = origin; key !== 0;) {
        const test: FeatureGuard = rowAt(plan.guards, key - 1);
        const next = plan.guard(result, test.name, test.positive);
        if (next === null) {
            return null;
        }
        result = next;
        key = test.outer;
    }
    return result;
}

function indexOf(table: mut<PairIndex>, left: uint32, right: uint32): uint32 {
    const next = table.count();
    return table.insert(left, right, next) ?? next;
}

// Follow every contributing write back from the use. The path has its
// outermost field first while walking, and is reversed once at a capture.
class Trace {
    private readonly input: StorageInput;
    private pending: List<Source>;
    private slots: PairIndex;
    private paths: PairIndex;
    private seen: PairIndex;
    private found: boolean;

    constructor(input: StorageInput) {
        this.input = input;
        this.pending = createList<Source>();
        this.slots = new PairIndex();
        this.paths = new PairIndex();
        this.seen = new PairIndex();
        this.found = false;
    }

    private add(this: mut<Trace>, visit: uint32, value: Taken, path: uint32, guard: uint32): boolean {
        if (!is<Id<Slot>>(value)) {
            return false;
        }
        const slot = indexOf(this.slots, visit, value.position);
        const key = indexOf(this.paths, path, guard);
        if (this.seen.insert(slot, key, 0) === null) {
            appendRow(this.pending, new Source(visit, value, path, guard));
        }
        return true;
    }

    private capture(
        this: mut<Trace>,
        visits: Visits,
        source: Source,
        position: uint32,
        plan: mut<KernelPlan>,
        reports: mut<Reports>,
    ): boolean {
        const fixed = visits.at(source.visit).fixed;
        if (fixed === null) {
            return false;
        }
        const capture = visits.captured(fixed, position);
        if (capture === null) {
            const build = rowAt(visits.program.kernels.functions, fixed).build;
            if (build === null) {
                return false;
            }
            const outer = visits.owner(source.visit, fixed, build);
            if (outer === null) {
                return false;
            }
            const rows: borrow<BodyRows> = visits.bodies.code(visits.program, visits.body(outer)).body.rows;
            const op = rows.operations.at(build).operation;
            if (!is<ClosureBuild>(op)) {
                return false;
            }
            const value = rows.captures.at(rows.pool.at(op.captures, position)).value;
            return this.add(outer, value, source.path, source.guard);
        }
        let path: uint32 = 0;
        for (let part = source.path; part !== 0;) {
            const step: CaptureField = rowAt(plan.fields, part - 1);
            path = plan.field(path, step.position);
            part = step.outer;
        }
        this.found = true;
        const use = new KernelAccess(capture, path, this.input.role, source.guard, this.input.origin);
        return recordAccess(plan, use, visits.bindings, reports);
    }

    private parameter(
        this: mut<Trace>,
        visits: Visits,
        source: Source,
        position: uint32,
        plan: mut<KernelPlan>,
    ): boolean {
        let found = false;
        for (let i: uint32 = 0; i < visits.calls.count(); i += 1) {
            if (visits.calls.valueAt(i) !== source.visit) {
                continue;
            }
            const parent = visits.calls.leftAt(i);
            const id = new Id<OperationRow>(visits.calls.rightAt(i));
            const test = visits.guard(parent, id);
            if (test === null) {
                continue;
            }
            const guard = both(plan, source.guard, test);
            if (guard === null) {
                continue;
            }
            const rows: borrow<BodyRows> = visits.bodies.code(visits.program, visits.body(parent)).body.rows;
            const call = rows.operations.at(id).operation;
            if (!is<Call>(call) || position >= call.inputs.count) {
                return false;
            }
            if (!this.add(parent, argument(rows, call, position), source.path, guard)) {
                return false;
            }
            found = true;
        }
        return found;
    }

    private returned(
        this: mut<Trace>,
        visits: Visits,
        source: Source,
        id: OperationId,
        plan: mut<KernelPlan>,
        reports: mut<Reports>,
    ): boolean {
        const child = visits.child(source.visit, id);
        if (child === null) {
            return false;
        }
        const rows: borrow<BodyRows> = visits.bodies.code(visits.program, visits.body(child)).body.rows;
        if (!reports.admitWork(chargePublication, rows.operations.count(), visits.site(child))) {
            return false;
        }
        let found = false;
        for (let i: uint32 = 0; i < rows.operations.count(); i += 1) {
            const key = new Id<OperationRow>(i);
            const op = rows.operations.at(key).operation;
            if (!is<Leave>(op)) {
                continue;
            }
            const exit = op.exit;
            if (!is<ReturnExit>(exit) || exit.value === null) {
                continue;
            }
            const test = visits.guard(child, key);
            if (test === null) {
                continue;
            }
            const guard = both(plan, source.guard, test);
            if (guard === null) {
                continue;
            }
            if (!this.add(child, exit.value, source.path, guard)) {
                return false;
            }
            found = true;
        }
        return found;
    }

    private fromPlace(
        this: mut<Trace>,
        visits: Visits,
        source: Source,
        id: PlaceId,
        plan: mut<KernelPlan>,
        reports: mut<Reports>,
    ): boolean {
        const rows: borrow<BodyRows> = visits.bodies.code(visits.program, visits.body(source.visit)).body.rows;
        const place = rows.places.at(id);
        const root = place.root;
        if (!is<Id<Slot>>(root)) {
            return false;
        }
        let paths = new Uint32Vector(0xffff_ffff);
        paths.append(source.path);
        for (let i = place.steps.count; i > 0; i -= 1) {
            const part = rows.steps.at(rows.pool.at(place.steps, i - 1));
            if (is<TargetStep>(part)) {
                continue;
            }
            const count = paths.count();
            if (is<ElementStep>(part)) {
                const type =
                    i === 1 ? rows.slots.at(root).type : stepType(rows.steps.at(rows.pool.at(place.steps, i - 2)));
                if (!visits.program.types.kind(type).same(kindArray)) {
                    return false;
                }
                const size = visits.program.types.size(visits.program.types.extent(type));
                if (size === null || size === 0) {
                    return false;
                }
                const index = element(visits.program, part);
                for (let j: uint32 = 0; j < count; j += 1) {
                    const path = paths.at(j);
                    if (index === null) {
                        if (!reports.admitWork(chargePublication, size, visits.site(source.visit))) {
                            return false;
                        }
                        for (let n: uint32 = 1; n < size; n += 1) {
                            paths.append(plan.field(path, n));
                        }
                    }
                    paths.replace(j, plan.field(path, index ?? 0));
                }
            } else {
                const position = is<FieldStep>(part) ? part.position : is<ArmStep>(part) ? part.type.position : null;
                if (position === null) {
                    return false;
                }
                for (let j: uint32 = 0; j < count; j += 1) {
                    const path = paths.at(j);
                    paths.replace(j, plan.field(path, position));
                }
            }
        }
        for (let j: uint32 = 0; j < paths.count(); j += 1) {
            if (!this.add(source.visit, root, paths.at(j), source.guard)) {
                return false;
            }
        }
        return true;
    }

    private follow(
        this: mut<Trace>,
        visits: Visits,
        source: Source,
        plan: mut<KernelPlan>,
        reports: mut<Reports>,
    ): boolean {
        const rows: borrow<BodyRows> = visits.bodies.code(visits.program, visits.body(source.visit)).body.rows;
        if (!reports.admitWork(chargePublication, rows.operations.count(), visits.site(source.visit))) {
            return false;
        }
        const role = rows.slots.at(source.slot).role;
        if (is<InputSlot>(role)) {
            if (!reports.admitWork(chargePublication, visits.calls.count(), visits.site(source.visit))) {
                return false;
            }
            return this.parameter(visits, source, role.position, plan);
        }
        if (is<CaptureSlot>(role)) {
            return this.capture(visits, source, role.position, plan, reports);
        }
        let found = false;
        for (let i: uint32 = 0; i < rows.operations.count(); i += 1) {
            const id = new Id<OperationRow>(i);
            const test = visits.guard(source.visit, id);
            if (test === null) {
                continue;
            }
            const instruction: borrow<OperationRow> = rows.operations.at(id);
            const op = instruction.operation;
            if (is<Write>(op)) {
                const path = tail(visits.program, rows, plan, op.place, source);
                if (path === null) {
                    continue;
                }
                const guard = both(plan, source.guard, test);
                if (guard === null) {
                    continue;
                }
                if (!this.add(source.visit, op.value, path, guard)) {
                    return false;
                }
                found = true;
                continue;
            }
            const result = resultOf(instruction.operation);
            if (result === null || !result.same(source.slot) || is<Begin>(op)) {
                continue;
            }
            const guard = both(plan, source.guard, test);
            if (guard === null) {
                continue;
            }
            const next = new Source(source.visit, source.slot, source.path, guard);
            if (is<Call>(op)) {
                return this.returned(visits, next, id, plan, reports);
            }
            if (is<ArrayBuild>(op)) {
                if (source.path === 0) {
                    return false;
                }
                const item = rowAt(plan.fields, source.path - 1);
                if (item.position >= op.elements.count) {
                    return false;
                }
                const value = rows.taken.at(rows.pool.at(op.elements, item.position));
                return this.add(source.visit, value, item.outer, guard);
            }
            if (is<Widen>(op)) {
                if (visits.program.types.kind(op.from).same(kindUnion)) {
                    return this.add(source.visit, op.value, source.path, guard);
                }
                if (source.path === 0) {
                    return false;
                }
                const arm = rowAt(plan.fields, source.path - 1);
                if (arm.position !== op.from.position) {
                    return true;
                }
                return this.add(source.visit, op.value, arm.outer, guard);
            }
            const place = transferred(op);
            return place !== null && this.fromPlace(visits, next, place, plan, reports);
        }
        return found;
    }

    run(this: mut<Trace>, visits: Visits, plan: mut<KernelPlan>, reports: mut<Reports>): boolean {
        const input: StorageInput = this.input;
        if (!this.add(input.visit, input.value, 0, input.guard)) {
            return false;
        }
        for (let i: uint32 = 0; i < rowCount(this.pending); i += 1) {
            const source: Source = rowAt(this.pending, i);
            if (!this.follow(visits, source, plan, reports)) {
                return false;
            }
        }
        return this.found;
    }
}

function missing(visits: Visits, use: StorageInput, reports: mut<Reports>): boolean {
    const syntax = visits.bindings.syntax();
    const node = use.origin.node;
    const call = syntax.production(node);
    const site = is<CallNode>(call) && call.inputs.count !== 0 ? syntax.child(node, call.inputs.first) : node;
    const reason = "Take the buffer from a kernel capture or choose between captures in the kernel.";
    let trail = createList<Span>();
    for (let index = use.visit; index !== 0;) {
        index = visits.at(index).parent;
        appendRow(trail, visits.site(index));
    }
    const advice = new Advice(issueKERNEL02, null, null, reason);
    reports.report(Finding.compared(advice, syntax.span(site), visits.site(use.visit), move(trail)));
    return false;
}

export function traceStorage(
    visits: Visits,
    inputs: List<StorageInput>,
    plan: mut<KernelPlan>,
    reports: mut<Reports>,
): boolean {
    for (let index: uint32 = 0; index < rowCount(inputs); index += 1) {
        const use = rowAt(inputs, index);
        let trace = new Trace(use);
        const before = reports.findingCount();
        if (trace.run(visits, plan, reports)) {
            continue;
        }
        if (reports.stopped() || reports.findingCount() !== before) {
            return false;
        }
        return missing(visits, use, reports);
    }
    return true;
}

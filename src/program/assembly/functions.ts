import { Id } from "../../base/identity/id.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import type { BodyRows } from "../../core/bodies/body.js";
import { behind, type Fillers } from "../../core/bodies/fillers.js";
import { ClosureBuild, Widen } from "../../core/operations/build.js";
import { bodyOfTarget, type Call } from "../../core/operations/call.js";
import type { OperationId, OperationRow } from "../../core/operations/operation.js";
import { Borrow, Copy, Move, Write } from "../../core/operations/transfer.js";
import { CallableConstant } from "../../core/storage/constant.js";
import type { InstanceId, InstanceKey } from "../../core/storage/key.js";
import type { Origin } from "../../core/storage/origin.js";
import type { PlaceId, Taken } from "../../core/storage/place.js";
import { type Slot, type SlotId } from "../../core/storage/slot.js";
import { issueKERNEL03 } from "../../diagnostics/codes.js";
import { chargePublication, chargeSpecialization } from "../../diagnostics/dimensions.js";
import { Finding } from "../../diagnostics/finding.js";
import type { Reports } from "../../diagnostics/reports.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import { type borrow, Error, is, type mut, type uint32 } from "../../platform/core.js";
import { appendRow, rowAt, rowCount } from "../../platform/list.js";
import { kindCallable } from "../../types/domains/domains.js";
import type { BodyList } from "../rows/body-list.js";
import { FixedFunction, KernelBinding, KernelCapture, type KernelLaunch, type Kernels } from "../rows/kernels.js";
import type { Program } from "../rows/program.js";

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
    resolve(this: mut<Functions>, program: Program, bodies: BodyList, bindings: Bindings, kernels: mut<Kernels>,
        owner: uint32, environment: uint32, fillers: Fillers, value: Taken, site: Origin, depth: uint32,
        reports: mut<Reports>): uint32 | null {
        const rows: borrow<BodyRows> = bodies.code(program, owner).body.rows;
        const source = functionSource(program, rows, fillers, value);
        if (is<Id<InstanceKey>>(source)) return this.intern(kernels, new FixedFunction(source.position, 0, source.position, null));
        if (is<Id<Slot>>(source)) {
            const fixed = kernels.fixed(environment, source);
            if (fixed !== null) return fixed;
        }
        if (!is<Id<OperationRow>>(source)) {
            dynamicFunction(bindings, site, reports);
            return null;
        }
        const span = bindings.syntax().span(site.node);
        if (!reports.checkDepth(chargeSpecialization, depth, span)) return null;
        const build = buildAt(rows, source);
        const body = bodies.closure(build.body);
        const closed = bodies.code(program, body);
        if (!reports.admitWork(chargePublication, 1 + build.captures.count, span)) return null;
        let captures: uint32 = 0;
        for (let i = build.captures.count; i > 0; i -= 1) {
            const capture = rows.captures.at(rows.pool.at(build.captures, i - 1));
            if (!program.types.kind(rows.slots.at(capture.value).type).same(kindCallable)) continue;
            const fixed = this.resolve(program, bodies, bindings, kernels, owner, environment, fillers, capture.value,
                capture.use, depth + 1, reports);
            if (fixed === null) return null;
            const slot = closed.body.rows.pool.at<Slot>(closed.body.captures, i - 1);
            captures = this.bind(kernels, slot, fixed, captures);
        }
        return this.intern(kernels, new FixedFunction(body, captures, owner, source));
    }
}

// Flatten in build order, including repeated captures. They can have distinct values despite having the same function.
export function collectCaptures(program: Program, bodies: BodyList, bindings: Bindings, kernels: Kernels, fixed: uint32,
    launch: mut<KernelLaunch>, depth: uint32, reports: mut<Reports>): boolean {
    const fn = rowAt(kernels.functions, fixed);
    const id = fn.build;
    if (id === null) return true;
    const rows: borrow<BodyRows> = bodies.code(program, fn.owner).body.rows;
    const build = buildAt(rows, id);
    const span = bindings.syntax().span(rows.operations.at(id).origin.node);
    if (!reports.checkDepth(chargeSpecialization, depth, span)) return false;
    if (!reports.admitWork(chargePublication, 1 + build.captures.count, span)) return false;
    const code = bodies.code(program, fn.body);
    for (let i: uint32 = 0; i < build.captures.count; i += 1) {
        const capture = rows.captures.at(rows.pool.at(build.captures, i));
        const type = rows.slots.at(capture.value).type;
        const slot = code.body.rows.pool.at<Slot>(code.body.captures, i);
        const inner = kernels.fixed(fn.bindings, slot);
        if (inner === null) appendRow(launch.captures, new KernelCapture(fixed, i, capture.value, type, capture.use));
        else if (!collectCaptures(program, bodies, bindings, kernels, inner, launch, depth + 1, reports)) return false;
    }
    return true;
}

import { cloneOf, MachineTarget } from "../../core/operations/machine.js";
import { Id } from "../../base/identity/id.js";
import { IdList } from "../../base/identity/list.js";
import { Leave, ReturnExit } from "../../core/operations/control.js";
import type { Body } from "../../core/bodies/body.js";
import type { Build } from "../../core/operations/build.js";
import { bodyOfTarget, Call } from "../../core/operations/call.js";
import type { Compute } from "../../core/operations/compute.js";
import type { Edge } from "../../core/bodies/edge.js";
import type { Fillers } from "../../core/bodies/fillers.js";
import type { BodyId } from "../../core/storage/key.js";
import { rootScope, type ScopeId } from "../../core/storage/marks.js";
import type { OperationId, OperationRow } from "../../core/operations/operation.js";
import type { Parts } from "../../core/operations/parts.js";
import { Split } from "../../core/operations/split.js";
import type { Slot, SlotId } from "../../core/storage/slot.js";
import { Borrow, type Transfer } from "../../core/operations/transfer.js";
import type { Reports } from "../../diagnostics/reports.js";
import type { Facts } from "../../flow/facts.js";
import type { Merge } from "../../flow/paths.js";
import {
    type borrow,
    type ImplicitlyCopyable,
    is,
    move,
    type mut,
    type origins,
    type uint32,
} from "../../platform/core.js";
import type { TypeRow } from "../../types/rows/type-rows.js";
import { conditionsOf } from "../places/conditions.js";
import type { Course } from "../effects/course.js";
import type { Escaped, Summaries } from "../effects/effects.js";
import { Escapes } from "../effects/escapes.js";
import { type Evidence, verifyComparisons } from "../state/evidence.js";
import { changing, Fallible, owning, uncertain } from "../obligations/fallible.js";
import { Forward } from "./forward.js";
import { computeFails } from "../effects/outcome.js";
import { Ownership } from "./ownership.js";
import { beforeOperation, everything, type Points, type Recording } from "../state/recording.js";
import type { Rule } from "../effects/rule.js";
import type { State } from "../state/state.js";
import type { Subject } from "../state/subjects.js";
import { Suppliers } from "../effects/suppliers.js";
import { waits } from "../releases/suspension.js";
import type { Departing } from "../effects/waiting.js";
import { appendRow, createList, type List, rowAt, rowCount } from "../../platform/list.js";
import { combinesGrants } from "./handoffs.js";
import { compareAccess, compareParent, compareRetained, compareTransfer, Request } from "../places/demands.js";
import type { Records } from "../places/records.js";

class NoFact implements ImplicitlyCopyable {
    constructor() {}
}

// Collects the errors that leave a body in which no release can fail. It needs no facts.
class Calls implements Rule<Slot, NoFact>, Merge<Slot, NoFact> {
    private readonly body: borrow<Body, course>;
    escapes: origins<Escapes, course>;
    private recording: Recording;

    constructor(course: Course) {
        this.body = course.body;
        this.escapes = new Escapes(course);
        this.recording = everything;
    }

    skips(operation: OperationId): boolean {
        const row = this.body.rows.operations.at(operation).operation;
        if (is<Split>(row)) {
            return !row.fails;
        }
        return is<Transfer | Build | Parts>(row) || (is<Compute>(row) && !computeFails(row));
    }

    take(this: mut<Calls>, facts: mut<Facts<Slot, NoFact>>, operation: OperationId, reports: mut<Reports>): boolean {
        return true;
    }

    give(this: mut<Calls>, facts: mut<Facts<Slot, NoFact>>, operation: OperationId, reports: mut<Reports>): boolean {
        return true;
    }

    leave(
        this: mut<Calls>,
        facts: mut<Facts<Slot, NoFact>>,
        scope: ScopeId,
        edge: Edge,
        reports: mut<Reports>,
    ): boolean {
        if (scope.same(rootScope())) {
            this.escapes.leave(edge, this.recording.failedEnd, this.recording.closing, this.recording.point, null);
        }
        return true;
    }

    spills(scope: ScopeId | null, operation: OperationId): boolean {
        return false;
    }

    record(this: mut<Calls>, recording: Recording): void {
        this.recording = recording;
    }

    arrive(
        this: mut<Calls>,
        facts: mut<Facts<Slot, NoFact>>,
        protect: OperationId,
        departing: Departing,
        reports: mut<Reports>,
    ): boolean {
        return true;
    }

    resume(
        this: mut<Calls>,
        facts: mut<Facts<Slot, NoFact>>,
        protect: OperationId,
        departing: Departing,
        reports: mut<Reports>,
    ): boolean {
        return true;
    }

    abandon(
        this: mut<Calls>,
        facts: mut<Facts<Slot, NoFact>>,
        scope: ScopeId,
        edge: Edge,
        slot: SlotId,
        reports: mut<Reports>,
    ): boolean {
        return true;
    }

    lose(
        this: mut<Calls>,
        facts: mut<Facts<Slot, NoFact>>,
        scope: ScopeId,
        edge: Edge,
        slot: SlotId,
        reports: mut<Reports>,
    ): boolean {
        return true;
    }

    end(key: SlotId): OperationId | null {
        return null;
    }

    quit(
        this: mut<Calls>,
        facts: mut<Facts<Slot, NoFact>>,
        scope: ScopeId,
        operation: OperationId,
        reports: mut<Reports>,
    ): boolean {
        return true;
    }

    forget(
        this: mut<Calls>,
        facts: mut<Facts<Slot, NoFact>>,
        scope: ScopeId,
        operation: OperationId,
        reports: mut<Reports>,
    ): boolean {
        return true;
    }

    enter(this: mut<Calls>, facts: mut<Facts<Slot, NoFact>>, choice: OperationId, taken: boolean): void {}

    // What a round of a loop has found stays.
    mark(): uint32 {
        return 0;
    }
    rewind(this: mut<Calls>, mark: uint32): void {}

    merge(this: mut<Calls>, key: SlotId, left: Id<NoFact> | null, right: Id<NoFact> | null): Id<NoFact> | null {
        return null;
    }
}

// The errors that leave the body, with the effects of the course. Every edge counts: that of an operation, and that of a release.
// So a handler that only a release leads to is walked like any other one. Null if the work is refused.
export function scan(course: Course, reports: mut<Reports>): Escaped | null {
    const fillers: borrow<Fillers> = course.fillers;
    const conditions = conditionsOf(course, fillers, reports);
    if (conditions === null) {
        return null;
    }
    const suppliers = new Suppliers(course.body.rows, fillers);
    // Escape tracing needs the predecessor chain only if a suspension can close.
    const predecessors = waits(course.body);
    const changes = uncertain(course, changing(course.body, course.evidence));
    if (changes || uncertain(course, owning(course.body))) {
        let fallible = new Fallible(course, suppliers);
        if (changes || fallible.any) {
            let rule = new Ownership(course, fallible, conditions, fillers, null);
            let walk = new Forward<Subject, State>(course.body, conditions, predecessors);
            rule.begin(walk.facts);
            if (!walk.run(course, rule, reports)) {
                return null;
            }
            const points = move(walk).takePoints();
            return rule.escapes.finish(points);
        }
    }
    let calls = new Calls(course);
    let walk = new Forward<Slot, NoFact>(course.body, conditions, predecessors);
    if (!walk.run(course, calls, reports)) {
        return null;
    }
    const points = move(walk).takePoints();
    return calls.escapes.finish(points);
}

// Notes what a body names, and whether it releases a value of an open type.
export function link(summaries: mut<Summaries>, id: BodyId, body: Body, evidence: Evidence): void {
    for (let position: uint32 = 0; position < body.rows.operations.count(); position += 1) {
        const row = body.rows.operations.at(new Id<OperationRow>(position)).operation;
        if (!is<Call>(row)) {
            continue;
        }
        const callee = is<MachineTarget>(row.target) ? cloneOf(row.target.operation) : bodyOfTarget(row.target);
        if (callee !== null) {
            summaries.relies(id, callee);
        }
    }
    releases(summaries, id, owning(body), evidence);
    releases(summaries, id, changing(body, evidence), evidence);
}

function releases(summaries: mut<Summaries>, id: BodyId, types: IdList<TypeRow>, evidence: Evidence): void {
    for (let position: uint32 = 0; position < types.count(); position += 1) {
        const type = types.at(position);
        const hooks = evidence.hooks(type);
        for (let next: uint32 = 0; next < hooks.count(); next += 1) {
            summaries.relies(id, hooks.at(next));
        }
        if (evidence.doubtful(type)) {
            summaries.doubt(id);
        }
    }
}

function carrier(evidence: Evidence, slot: Slot): boolean {
    return !slot.content.owned() || evidence.loanCount(slot.type) !== 0 || evidence.openLoans(slot.type);
}

function transferRequest(course: Course, point: uint32, id: SlotId, requests: mut<List<Request>>): void {
    const slot = course.body.slot(id);
    if (slot.content.read()) {
        return;
    }
    const count = course.evidence.loanCount(slot.type);
    for (let i: uint32 = 0; i < count; i += 1) {
        if (!combinesGrants(course.evidence, slot, i)) {
            continue;
        }
        appendRow(requests, new Request(point, id.position, id.position, compareRetained));
        break;
    }
    if (count > 1) {
        appendRow(requests, new Request(point, id.position, id.position, compareTransfer));
    }
}

// Derive demands from the reached operands, independently of the answers.
// A single transfer can expose two positions of one carrier. Otherwise
// only compare interacting inputs, in their original evaluation order.
function comparisons(course: Course, points: Points): List<Request> {
    let result = createList<Request>();
    const evidence: borrow<Evidence> = course.evidence;
    for (let point: uint32 = 0; point < points.count(); point += 1) {
        if (points.phase(point) !== beforeOperation || points.incoming(point) === 0) {
            continue;
        }
        const id = new Id<OperationRow>(points.site(point));
        const operation = course.body.row(id).operation;
        // A pending result still belongs to the departure through its finalizers.
        // It is compared at handoff without consuming the slot as an input.
        if (is<Leave>(operation) && is<ReturnExit>(operation.exit)) {
            const resultSlot = operation.exit.value;
            if (resultSlot !== null) {
                transferRequest(course, point, resultSlot, result);
            }
        }
        const inputs = course.inputs.of(id);
        for (let i: uint32 = 0; i < inputs.count(); i += 1) {
            const input = inputs.at(i);
            const a = course.body.slot(input.slot);
            const left = input.slot.position;
            if (input.taken) {
                transferRequest(course, point, input.slot, result);
            }
            if (!carrier(evidence, a)) {
                continue;
            }
            if (is<Borrow>(operation) && input.place !== null) {
                appendRow(result, new Request(point, left, left, compareParent));
            }
            for (let j = i + 1; j < inputs.count(); j += 1) {
                const slot = inputs.at(j).slot;
                const b = course.body.slot(slot);
                if (!carrier(evidence, b)) {
                    continue;
                }
                if (a.content.read() && b.content.read()) {
                    continue;
                }
                appendRow(result, new Request(point, left, slot.position, compareAccess));
            }
        }
    }
    return move(result);
}

export function requestComparisons(course: Course, records: mut<Records>): void {
    const requests = comparisons(course, records.points);
    for (let i: uint32 = 0; i < rowCount(requests); i += 1) {
        const row = rowAt(requests, i);
        records.comparisons.ask(row.point, row.left, row.right, row.kind);
    }
}

export function checkComparisons(course: Course, records: Records): void {
    const requests = comparisons(course, records.points);
    for (let i: uint32 = 0; i < rowCount(requests); i += 1) {
        const row = rowAt(requests, i);
        records.comparisons.request(row.point, row.left, row.right, row.kind);
    }
    verifyComparisons(records.points, records.comparisons);
}

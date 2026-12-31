import { Id } from "../../base/identity/id.js";
import type { Body } from "../../core/bodies/body.js";
import type { OperationId } from "../../core/operations/operation.js";
import { Borrow } from "../../core/operations/transfer.js";
import { ScalarConstant } from "../../core/storage/constant.js";
import { PackedProjection } from "../../core/storage/packed.js";
import {
    ElementStep,
    FieldStep,
    type Place,
    SharedStep,
    type Step,
    stepType,
    TargetStep,
} from "../../core/storage/place.js";
import type { Slot } from "../../core/storage/slot.js";
import { issueATTR02 } from "../../diagnostics/codes.js";
import { chargePublication } from "../../diagnostics/dimensions.js";
import { Finding } from "../../diagnostics/finding.js";
import type { Reports } from "../../diagnostics/reports.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import { type borrow, is, move, type mut, type uint32 } from "../../platform/core.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import { zeroBits } from "../../types/domains/value.js";
import type { TypeId } from "../../types/rows/type-rows.js";
import { BodyList } from "../rows/body-list.js";
import { AddressDemand, PackedStorage } from "../rows/packed.js";
import type { Program } from "../rows/program.js";
import { byteLimit, type Extent, hasPacking, PlacementPlanner } from "./packed-layouts.js";

// Borrow is the point at which an address becomes a language loan, including
// implicit loans. A copy, move or write of the field needs no host reference.
class LoanCheck {
    private readonly program: borrow<Program, program>;
    private readonly bindings: borrow<Bindings, bindings>;
    private readonly body: borrow<Body, body>;
    private readonly number: uint32;
    private readonly site: NodeId;

    constructor(program: Program, bindings: Bindings, body: Body, number: uint32, site: NodeId) {
        this.program = program;
        this.bindings = bindings;
        this.body = body;
        this.number = number;
        this.site = site;
    }

    private refuse(reports: mut<Reports>, hint: string): boolean {
        reports.report(Finding.hinted(issueATTR02, this.bindings.syntax().span(this.site), null, hint));
        return false;
    }

    private element(at: PackedProjection, step: ElementStep, child: Extent): PackedProjection | null {
        const index = step.index;
        const constant = is<Id<Slot>>(index) ? null : this.program.value(index);
        const exact = is<ScalarConstant>(constant) ? constant.value.bits : null;
        return at.index(child.size, exact, byteLimit);
    }

    // A Plain component can only project further through a field or fixed
    // array element. Test the complete displacement once, at the loan.
    private project(
        planner: mut<PlacementPlanner>,
        place: Place,
        start: uint32,
        address: PackedProjection,
        reports: mut<Reports>,
    ): boolean {
        let at = address;
        for (let i = start; i < place.steps.count; i += 1) {
            const step = this.body.step(this.body.at(place.steps, i));
            const type = stepType(this.body.step(this.body.at(place.steps, i - 1)));
            const prior = planner.plan(type, this.site, reports);
            const child = planner.plan(stepType(step), this.site, reports);
            if (prior === null || child === null) {
                return this.refuse(reports, "Cannot establish the packed field layout");
            }
            let next: PackedProjection | null = null;
            if (is<FieldStep>(step)) {
                const offset = planner.offset(type, prior, step.position);
                if (offset !== null) {
                    next = at.project(offset, byteLimit);
                }
            } else if (is<ElementStep>(step)) {
                next = this.element(at, step, child);
            }
            if (next === null) {
                return this.refuse(reports, "Cannot prove this packed address");
            }
            at = next;
        }
        const leaf = planner.plan(place.type, this.site, reports);
        if (leaf === null) {
            return this.refuse(reports, "Cannot establish the packed result layout");
        }
        if (at.aligned(leaf.alignment)) {
            return true;
        }
        return this.refuse(reports, "This packed field is unaligned. Read or assign it by value");
    }

    private field(
        planner: mut<PlacementPlanner>,
        type: TypeId,
        parent: Extent,
        step: Step,
        reports: mut<Reports>,
    ): PackedProjection | null {
        const at = new PackedProjection(parent.alignment, zeroBits);
        if (is<FieldStep>(step)) {
            const offset = planner.offset(type, parent, step.position);
            return offset === null ? null : at.project(offset, byteLimit);
        }
        if (!is<ElementStep>(step)) {
            return null;
        }
        const child = planner.plan(step.type, this.site, reports);
        return child === null ? null : this.element(at, step, child);
    }

    // A union can select different nominal classes for the same field name.
    // Check the suffix separately for each packed alternative.
    private alternatives(
        planner: mut<PlacementPlanner>,
        place: Place,
        i: uint32,
        step: SharedStep,
        reports: mut<Reports>,
    ): boolean {
        let checked = false;
        for (let j: uint32 = 0; j < step.fields.count; j += 1) {
            const row = this.body.rows.members.at(this.body.at(step.fields, j));
            const parent = planner.plan(row.member, this.site, reports);
            if (parent === null || !parent.marked) {
                continue;
            }
            const position = row.position;
            if (position === null) {
                return this.refuse(reports, "Cannot establish the packed field position");
            }
            const field = new FieldStep(position, step.type);
            const at = this.field(planner, row.member, parent, field, reports);
            if (at === null) {
                return this.refuse(reports, "Cannot prove this packed address");
            }
            if (!this.project(planner, place, i + 1, at, reports)) {
                return false;
            }
            checked = true;
        }
        return checked;
    }

    check(planner: mut<PlacementPlanner>, id: OperationId, op: Borrow, reports: mut<Reports>): boolean {
        const place = this.body.place(op.place);
        if (!reports.admitWork(chargePublication, 1 + place.steps.count, this.bindings.syntax().span(this.site))) {
            return false;
        }
        const root = place.root;
        let type = is<Id<Slot>>(root) ? this.body.slot(root).type : this.program.constant(root).type;
        for (let i: uint32 = 0; i < place.steps.count; i += 1) {
            const step = this.body.step(this.body.at(place.steps, i));
            const next = stepType(step);
            // The referent starts at its own guaranteed alignment. The loan
            // that supplied it has already checked the enclosing projection.
            if (is<TargetStep>(step)) {
                type = next;
                continue;
            }
            const parent = planner.plan(type, this.site, reports);
            if (is<SharedStep>(step)) {
                if (!this.alternatives(planner, place, i, step, reports)) {
                    if (reports.stopped() || reports.hasErrors()) {
                        return false;
                    }
                    type = next;
                    continue;
                }
            } else if (parent !== null && parent.marked) {
                const at = this.field(planner, type, parent, step, reports);
                if (at === null) {
                    return this.refuse(reports, "Cannot prove this packed address");
                }
                if (!this.project(planner, place, i + 1, at, reports)) {
                    return false;
                }
            } else {
                type = next;
                continue;
            }
            const leaf = planner.plan(place.type, this.site, reports);
            if (leaf === null) {
                return false;
            }
            planner.output.record(
                this.number,
                new AddressDemand(id, op.place, this.body.row(id).origin, leaf.alignment),
            );
            break;
        }
        return !reports.stopped() && !reports.hasErrors();
    }
}

export function packedStorage(program: Program, bindings: Bindings, reports: mut<Reports>): PackedStorage | null {
    if (!hasPacking(program.attributes)) {
        return new PackedStorage();
    }
    let result = new PackedStorage();
    let planner = new PlacementPlanner(program, bindings, result);
    if (!planner.publish(reports)) {
        return null;
    }
    const bodies = new BodyList(program);
    for (let number: uint32 = 0; number < bodies.count; number += 1) {
        const code = bodies.code(program, number);
        for (let id = code.nextReached(0); id !== null; id = code.nextReached(id.position + 1)) {
            const row = code.body.row(id);
            const op = row.operation;
            if (!is<Borrow>(op) || code.body.place(op.place).steps.count === 0) {
                continue;
            }
            const loan = new LoanCheck(program, bindings, code.body, number, row.origin.node);
            if (!loan.check(planner, id, op, reports)) {
                return null;
            }
        }
    }
    return move(result);
}

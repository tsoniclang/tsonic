// Part 9 §6. A fresh token can be reborrowed only by a launch in the same body.
import { Id } from "../../base/identity/id.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import type { BodyRows } from "../../core/bodies/body.js";
import { behind } from "../../core/bodies/fillers.js";
import { Call } from "../../core/operations/call.js";
import type { OperationRow } from "../../core/operations/operation.js";
import { Borrow } from "../../core/operations/transfer.js";
import type { ExternalKey } from "../../core/storage/key.js";
import { InputSlot, type Slot } from "../../core/storage/slot.js";
import { issueORIGIN02 } from "../../diagnostics/codes.js";
import { chargePublication } from "../../diagnostics/dimensions.js";
import { Finding } from "../../diagnostics/finding.js";
import type { Reports } from "../../diagnostics/reports.js";
import { is, type mut, type uint32 } from "../../platform/core.js";
import type { Headers } from "../../signatures/contracts/completed.js";
import { boundFresh, boundReceiver } from "../../source/facts.js";
import type { Span } from "../../source/span.js";
import type { Syntax } from "../../syntax/tree/tree.js";
import { argument } from "../rows/function-source.js";
import type { Entry } from "../rows/boundary.js";
import type { ProgramRows } from "../rows/program.js";

function refuse(reports: mut<Reports>, site: Span): boolean {
    const hint = "Start the job in the body of this scope. A helper can build and return the job.";
    reports.report(Finding.hinted(issueORIGIN02, site, null, hint));
    return false;
}

export class GroupTokens {
    private tokens: PairIndex;
    private launches: PairIndex;
    private entries: PairIndex;
    present: boolean;

    constructor(rows: ProgramRows, headers: Headers) {
        this.tokens = new PairIndex();
        this.launches = new PairIndex();
        this.entries = new PairIndex();
        for (let i: uint32 = 0; i < rows.entries.count(); i += 1) {
            this.entries.insert(rows.entries.at(new Id<Entry>(i)).instance.position, 0, 0);
        }
        this.present = false;
        for (let i: uint32 = 0; i < rows.externals.count(); i += 1) {
            const external = rows.externals.at(new Id<ExternalKey>(i));
            if (external.rules.parameterCount() !== 1) {
                continue;
            }
            const bound = external.rules.parameter(0).bound;
            if (bound === null || (!bound.same(boundReceiver) && !bound.same(boundFresh))) {
                continue;
            }
            const first: uint32 = external.rules.receiver === null ? 0 : 1;
            const index: uint32 = bound.same(boundFresh) ? first : 0;
            const input = rows.inputs.at(rows.pool.at(external.signature.inputs, index)).type;
            const token = bound.same(boundFresh) ? headers.types().parameterType(input, 0) : input;
            this.tokens.insert(token.position, 0, 0);
            if (bound.same(boundReceiver)) {
                this.launches.insert(i, 0, 0);
            }
            this.present = true;
        }
    }

    check(body: BodyRows, routine: uint32 | null, syntax: Syntax, reports: mut<Reports>): boolean {
        if (body.operations.count() === 0) {
            return true;
        }
        const first = body.operations.at(new Id<OperationRow>(0)).origin;
        const work = body.operations.count() * 2 + body.slots.count();
        if (!reports.admitWork(chargePublication, work, syntax.span(first.node))) {
            return false;
        }
        let receivers = new PairIndex();
        for (let i: uint32 = 0; i < body.operations.count(); i += 1) {
            const op = body.operations.at(new Id<OperationRow>(i)).operation;
            if (
                !is<Call>(op) ||
                !is<Id<ExternalKey>>(op.target) ||
                this.launches.lookup(op.target.position, 0) === null
            ) {
                continue;
            }
            const receiver = argument(body, op, 0);
            if (is<Id<Slot>>(receiver)) {
                receivers.insert(receiver.position, 0, 0);
            }
        }
        for (let i: uint32 = 0; i < body.operations.count(); i += 1) {
            const row = body.operations.at(new Id<OperationRow>(i));
            const op = row.operation;
            if (!is<Borrow>(op) || this.tokens.lookup(body.slots.at(op.result).type.position, 0) === null) {
                continue;
            }
            const root = behind(body, op.place);
            const role = root === null ? null : body.slots.at(root).role;
            if (!is<InputSlot>(role) || role.position !== 0 || receivers.lookup(op.result.position, 0) === null) {
                return refuse(reports, syntax.span(row.origin.node));
            }
        }
        for (let i: uint32 = 0; i < body.slots.count(); i += 1) {
            const slot = body.slots.at(new Id<Slot>(i));
            if (this.tokens.lookup(slot.type.position, 0) === null || receivers.lookup(i, 0) !== null) {
                continue;
            }
            const role = slot.role;
            if (
                (routine === null || this.entries.lookup(routine, 0) === null) &&
                is<InputSlot>(role) &&
                role.position === 0 &&
                slot.content.read()
            ) {
                continue;
            }
            return refuse(reports, syntax.span((slot.name === null ? first : slot.name.origin).node));
        }
        return true;
    }
}

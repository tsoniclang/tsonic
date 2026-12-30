import { type TypeId, type TypeRow, type TypeList } from "../rows/type-rows.js";
import { IdList } from "../../base/identity/list.js";
import { chargeSubstitution } from "../../diagnostics/dimensions.js";
import { issueKIND01, issueSIG01, issueSIG02, issueSIG05, issueSIG11 } from "../../diagnostics/codes.js";
import {
    kindStaticValue,
    kindTypeConstructor,
    kindCondition,
    kindApplication,
    kindSlice,
    kindVariable,
    kindVoid,
} from "../domains/domains.js";
import { type DeclarationId } from "../../names/declarations/declaration.js";
import { Finding } from "../../diagnostics/finding.js";
import { type Reports } from "../../diagnostics/reports.js";
import { Withheld } from "../../diagnostics/withheld.js";
import type { Span } from "../../source/span.js";
import { Error, type ImplicitlyCopyable, type mut, type uint32 } from "../../platform/core.js";
import { appendRow, createList, editRow, popRow, rowAt, rowCount, type List } from "../../platform/list.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import type { Types } from "../formation/formation.js";
import type { DiagnosticCode } from "../../diagnostics/detail.js";

class ValuePosition implements ImplicitlyCopyable {
    private readonly diagnostic: DiagnosticCode;
    // A loan stands there, so the type needs no size.
    readonly lent: boolean;

    constructor(diagnostic: DiagnosticCode, lent: boolean) {
        this.diagnostic = diagnostic;
        this.lent = lent;
    }

    missing(site: Span): Finding {
        return Finding.plain(this.diagnostic, site, null);
    }
}

export type { ValuePosition };

export const inputPosition = new ValuePosition(issueSIG01, false);
export const lentPosition = new ValuePosition(issueSIG01, true);
export const armPosition = new ValuePosition(issueSIG02, false);
export const storagePosition = new ValuePosition(issueSIG05, false);

// False if the type has no size that is known here. Then there is a report.
export function sized(types: Types, type: TypeId, reports: mut<Reports>, site: Span): boolean {
    if (!types.kind(type).same(kindSlice)) {
        return true;
    }
    reports.report(Finding.plain(issueSIG11, site, null));
    return false;
}

export class SubstitutionMark implements ImplicitlyCopyable {
    readonly serial: uint32;

    constructor(serial: uint32) {
        this.serial = serial;
    }
}

class Checkpoint implements ImplicitlyCopyable {
    readonly mark: SubstitutionMark;
    readonly images: uint32;
    readonly required: uint32;
    readonly pending: uint32;
    readonly ready: uint32;

    constructor(mark: SubstitutionMark, images: uint32, required: uint32, pending: uint32, ready: uint32) {
        this.mark = mark;
        this.images = images;
        this.required = required;
        this.pending = pending;
        this.ready = ready;
    }
}

export class ValueRequirements {
    private serial: uint32;
    private marks: List<Checkpoint>;
    private required: PairIndex;
    private reasons: List<ValuePosition>;
    private dependencies: PairIndex;
    private waiting: List<List<Forward>>;
    private ready: TypeList;
    private pending: List<Forward>;
    private withheld: Withheld;

    constructor() {
        this.serial = 0;
        this.marks = createList<Checkpoint>();
        this.required = new PairIndex();
        this.reasons = createList<ValuePosition>();
        this.dependencies = new PairIndex();
        this.waiting = createList<List<Forward>>();
        this.ready = new IdList<TypeRow>();
        this.pending = createList<Forward>();
        this.withheld = new Withheld();
    }

    get(owner: DeclarationId, slot: uint32): ValuePosition | null {
        const row = this.required.lookup(owner.position, slot);
        return row === null ? null : rowAt(this.reasons, row);
    }

    private require(this: mut<ValueRequirements>, owner: DeclarationId, slot: uint32, reason: ValuePosition): boolean {
        if (this.required.insert(owner.position, slot, rowCount(this.reasons)) !== null) {
            return false;
        }
        appendRow(this.reasons, reason);
        return true;
    }

    value(
        this: mut<ValueRequirements>,
        types: Types,
        type: TypeId,
        reason: ValuePosition,
        reports: mut<Reports>,
        site: Span,
    ): boolean {
        const kind = types.kind(type);
        if (
            kind.same(kindCondition) ||
            kind.same(kindStaticValue) ||
            kind.same(kindTypeConstructor) ||
            (kind.same(kindVariable) && (types.staticDomain(type) !== null || types.constructorArity(type) !== 0)) ||
            ((kind.same(kindVariable) || kind.same(kindApplication)) && types.condition(type))
        ) {
            reports.report(Finding.plain(issueKIND01, site, null));
            return false;
        }
        if (kind.same(kindVoid)) {
            reports.report(reason.missing(site));
            return false;
        }
        if (!reason.lent && !sized(types, type, reports, site)) {
            return false;
        }
        if (kind.same(kindVariable)) {
            const variable = types.variable(type);
            if (
                this.require(variable.declaration, variable.position, reason) &&
                this.dependencies.lookup(variable.declaration.position, variable.position) !== null
            ) {
                this.ready.append(type);
            }
        }
        return true;
    }

    forward(
        this: mut<ValueRequirements>,
        types: Types,
        owner: DeclarationId,
        slot: uint32,
        actual: TypeId,
        site: Span,
    ): void {
        const kind = types.kind(actual);
        if (!kind.same(kindVariable) && !kind.same(kindVoid)) {
            return;
        }
        appendRow(this.pending, new Forward(owner, slot, actual, site));
    }

    mark(this: mut<ValueRequirements>, images: uint32): SubstitutionMark {
        const token = new SubstitutionMark(this.serial);
        this.serial += 1;
        const checkpoint = new Checkpoint(
            token,
            images,
            this.required.count(),
            rowCount(this.pending),
            this.ready.count(),
        );
        appendRow(this.marks, checkpoint);
        return token;
    }

    private close(this: mut<ValueRequirements>, mark: SubstitutionMark): Checkpoint {
        const count = rowCount(this.marks);
        if (count === 0 || rowAt(this.marks, count - 1).mark.serial !== mark.serial) {
            throw new Error("Substitution marks must close in reverse order");
        }
        return popRow(this.marks);
    }

    keep(this: mut<ValueRequirements>, mark: SubstitutionMark): void {
        this.close(mark);
    }

    rewind(this: mut<ValueRequirements>, mark: SubstitutionMark): uint32 {
        const checkpoint = this.close(mark);
        while (rowCount(this.pending) > checkpoint.pending) {
            popRow(this.pending);
        }
        this.ready.truncate(checkpoint.ready);
        while (this.required.count() > checkpoint.required) {
            this.required.pop();
            popRow(this.reasons);
        }
        return checkpoint.images;
    }

    assertComplete(): void {
        if (rowCount(this.marks) !== 0 || rowCount(this.pending) !== 0 || this.ready.count() !== 0) {
            throw new Error("Unfinished value requirements");
        }
    }

    // Edges whose parameter has no value restriction remain as conditional facts.
    // A later header can establish the premise and enqueue its consequences.
    finishRequirements(this: mut<ValueRequirements>, types: Types, reports: mut<Reports>): boolean {
        if (rowCount(this.marks) !== 0) {
            throw new Error("Unclosed substitution mark");
        }
        const before = reports.findingCount();
        for (let index: uint32 = 0; index < rowCount(this.pending); index += 1) {
            const edge: Forward = rowAt(this.pending, index);
            const reason = this.get(edge.owner, edge.slot);
            if (reason !== null) {
                if (!reports.admitWork(chargeSubstitution, 1, edge.site)) {
                    return false;
                }
                this.value(types, edge.actual, reason, reports, edge.site);
                if (reports.stopped()) {
                    return false;
                }
                continue;
            }
            const position = rowCount(this.waiting);
            const previous = this.dependencies.insert(edge.owner.position, edge.slot, position);
            if (previous === null) {
                appendRow(this.waiting, createList<Forward>());
            }
            appendRow(editRow(this.waiting, previous ?? position), edge);
        }
        if (rowCount(this.pending) !== 0) {
            this.pending = createList<Forward>();
        }
        for (let index: uint32 = 0; index < this.ready.count(); index += 1) {
            const variable = types.variable(this.ready.at(index));
            const owner = variable.declaration;
            const slot = variable.position;
            const row = this.dependencies.lookup(owner.position, slot);
            const reason = this.get(owner, slot);
            if (row === null || reason === null) {
                throw new Error("Missing type obligation");
            }
            const count = rowCount(rowAt(this.waiting, row));
            for (let position: uint32 = 0; position < count; position += 1) {
                const edge: Forward = rowAt(rowAt(this.waiting, row), position);
                if (!reports.admitWork(chargeSubstitution, 1, edge.site)) {
                    return false;
                }
                this.value(types, edge.actual, reason, reports, edge.site);
                if (reports.stopped()) {
                    return false;
                }
            }
        }
        this.ready.clear();
        this.assertComplete();
        // An edge can belong to code that a trial has nothing to do with. So the trial goes on.
        return this.withheld.settle(before, reports);
    }
}

class Forward implements ImplicitlyCopyable {
    readonly owner: DeclarationId;
    readonly slot: uint32;
    readonly actual: TypeId;
    readonly site: Span;

    constructor(owner: DeclarationId, slot: uint32, actual: TypeId, site: Span) {
        this.owner = owner;
        this.slot = slot;
        this.actual = actual;
        this.site = site;
    }
}

import { IdList } from "../../base/identity/list.js";
import type { BodyRows } from "../../core/bodies/body.js";
import { Test } from "../../core/operations/compute.js";
import { chargeFlow, chargeSpecialization } from "../../diagnostics/dimensions.js";
import type { Reports } from "../../diagnostics/reports.js";
import { divide } from "../../instances/checks.js";
import { Division, type Question, surelyFalse, surelyTrue, undecided } from "../../instances/question.js";
import { spelling } from "../../names/declarations/declaration.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import { type borrow, Error, is, move, type mut, type uint32 } from "../../platform/core.js";
import type { Headers } from "../../signatures/contracts/completed.js";
import { prove, Proven, Invalid, Undecided, Question as ProofQuestion } from "../../signatures/relations/conditions.js";
import type { OperationId } from "../../core/operations/operation.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import { noArguments, StaticValue } from "../../types/rows/type-rows.js";
import type { Specialization } from "../../signatures/headers/specialize.js";
import type { Span } from "../../source/span.js";
import { kindNever, kindRecord, kindUnion } from "../../types/domains/domains.js";
import { partition } from "../../types/relations/patterns.js";
import type { Partition, TypeId, TypeRow } from "../../types/rows/type-rows.js";
import type { Scalar } from "../../types/domains/value.js";

// Answers the tests of a template with the types of one application. This forms types and demands nothing.
export class Decisions implements Question {
    private readonly bindings: borrow<Bindings, bindings>;
    private headers: mut<Headers, headers>;
    private readonly context: Specialization;
    private readonly site: Span;

    constructor(bindings: Bindings, headers: mut<Headers>, context: Specialization, site: Span) {
        this.bindings = bindings;
        this.headers = headers;
        this.context = context;
        this.site = site;
    }

    close(this: mut<Decisions>, type: TypeId, reports: mut<Reports>): TypeId | null {
        return this.context.project(this.headers, type, this.site, reports);
    }

    private never(type: TypeId): boolean {
        return this.headers.types().kind(type).same(kindNever);
    }

    // The members of `type` that are in the pattern, and the others.
    private divided(split: Partition): Division {
        if (this.never(split.matched)) {
            return new Division(surelyFalse, null, null);
        }
        if (this.never(split.remaining)) {
            return new Division(surelyTrue, null, null);
        }
        return new Division(undecided, split.matched, split.remaining);
    }

    private proved(
        this: mut<Decisions>,
        type: TypeId,
        predicate: TypeId,
        site: NodeId,
        reports: mut<Reports>,
    ): Division | null {
        let arms = new IdList<TypeRow>();
        const count = this.headers.types().memberCount(type);
        if (this.never(type)) {
            return new Division(surelyFalse, type, null);
        }
        for (let i: uint32 = 0; i < count; i += 1) {
            const member = this.headers.types().member(type, i);
            const mark = this.headers.claimMark();
            const answer = prove(
                this.bindings,
                this.headers,
                new ProofQuestion(member, predicate, noArguments, site),
                reports,
            );
            this.headers.rewindClaims(mark);
            if (is<Invalid>(answer) || reports.stopped()) {
                return null;
            }
            if (is<Undecided>(answer)) {
                throw new Error("Unresolved predicate in a closed application");
            }
            if (is<Proven>(answer)) {
                arms.append(member);
            }
        }
        if (arms.count() === 0) {
            return new Division(surelyFalse, this.headers.editTypes().primitive(kindNever), null);
        }
        if (arms.count() === count) {
            return new Division(surelyTrue, type, null);
        }
        const split = divide(this.headers.editTypes(), type, arms, reports, this.site);
        return split === null ? null : new Division(undecided, split.matched, split.remaining);
    }

    private asked(this: mut<Decisions>, rows: BodyRows, row: Test, reports: mut<Reports>): IdList<TypeRow> | null {
        let arms = new IdList<TypeRow>();
        for (let i: uint32 = 0; i < row.arms.count; i += 1) {
            const arm = this.close(rows.pool.at(row.arms, i), reports);
            if (arm === null) {
                return null;
            }
            arms.append(arm);
        }
        return move(arms);
    }

    closed(): boolean {
        return true;
    }

    test(
        this: mut<Decisions>,
        rows: BodyRows,
        id: OperationId,
        left: TypeId | null,
        reports: mut<Reports>,
    ): Division | null {
        const source = rows.operations.at(id);
        const row = source.operation;
        if (!is<Test>(row)) {
            throw new Error("Expected a test");
        }
        if (!reports.admitWork(chargeSpecialization, row.arms.count + 1, this.site)) {
            return null;
        }
        const declared = this.close(rows.places.at(row.place).type, reports);
        if (declared === null) {
            return null;
        }
        // A place behind a test of the template has fewer members than the entry can say.
        const type = left === null ? declared : this.common(left, declared, reports);
        const open = row.predicate;
        if (open !== null) {
            const predicate = this.close(open, reports);
            return predicate === null ? null : this.proved(type, predicate, source.origin.node, reports);
        }
        const arms = this.asked(rows, row, reports);
        if (arms === null || reports.stopped()) {
            return null;
        }
        const split = divide(this.headers.editTypes(), type, arms, reports, this.site);
        return split === null ? null : this.divided(split);
    }

    term(this: mut<Decisions>, term: TypeId, reports: mut<Reports>): Scalar | string | null {
        const known = this.close(term, reports);
        const types = this.headers.types();
        return known === null || !is<StaticValue>(types.at(known).shape) ? null : types.staticValue(known);
    }

    field(type: TypeId, position: uint32): string {
        const types = this.headers.types();
        if (types.kind(type).same(kindRecord)) {
            return types.fieldName(type, position);
        }
        const field = this.bindings.fieldAt(types.nominalOwner(type), position);
        return spelling(this.bindings.syntax(), this.bindings.nameNode(field));
    }

    single(this: mut<Decisions>, type: TypeId, reports: mut<Reports>): boolean {
        const known = this.close(type, reports);
        return known !== null && !this.headers.types().kind(known).same(kindUnion);
    }

    union(this: mut<Decisions>, left: TypeId, right: TypeId, reports: mut<Reports>): TypeId | null {
        let arms = new IdList<TypeRow>();
        arms.append(left);
        arms.append(right);
        return this.headers.editTypes().union(arms, reports, this.site);
    }

    common(this: mut<Decisions>, path: TypeId, end: TypeId, reports: mut<Reports>): TypeId {
        const split = partition(this.headers.editTypes(), path, end, reports, this.site);
        return split === null || this.never(split.matched) ? end : split.matched;
    }

    admit(work: uint32, reports: mut<Reports>): boolean {
        return reports.admitWork(chargeFlow, work, this.site);
    }
}

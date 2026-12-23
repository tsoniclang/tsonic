import { IdList } from "../base/id-list.js";
import type { BodyRows } from "../core/body.js";
import type { Test } from "../core/compute.js";
import { chargeSpecialization } from "../diagnostics/dimensions.js";
import type { Reports } from "../diagnostics/reports.js";
import { type Question, surelyFalse, surelyTrue, undecided } from "../instances/active.js";
import { divide } from "../instances/checks.js";
import type { Bindings } from "../names/scopes.js";
import type { borrow, mut, uint32 } from "../platform/core.js";
import type { Headers } from "../signatures/completed.js";
import { membersHaveShape, membersWithShape, prepareShape } from "../signatures/shapes.js";
import type { Specialization } from "../signatures/specialize.js";
import type { Span } from "../source/span.js";
import { kindNever } from "../types/domains.js";
import type { TypeId, TypeRow } from "../types/type-rows.js";
import type { Scalar } from "../types/value.js";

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

    private project(this: mut<Decisions>, type: TypeId, reports: mut<Reports>): TypeId | null {
        return this.context.project(this.headers, type, this.site, reports);
    }

    private shaped(this: mut<Decisions>, type: TypeId, shape: TypeId, reports: mut<Reports>): uint32 | null {
        if (this.headers.types().kind(type).same(kindNever)) return surelyFalse;
        if (!prepareShape(this.bindings, this.headers, type, this.site, reports)) return null;
        if (membersHaveShape(this.bindings, this.headers, type, shape)) return surelyTrue;
        return membersWithShape(this.bindings, this.headers, type, shape).count() === 0 ? surelyFalse : undecided;
    }

    test(this: mut<Decisions>, rows: BodyRows, row: Test, reports: mut<Reports>): uint32 | null {
        if (!reports.admitWork(chargeSpecialization, row.arms.count + 1, this.site)) return null;
        const type = this.project(rows.places.at(row.place).type, reports);
        if (type === null) return null;
        const asked = row.shape;
        if (asked !== null) {
            const shape = this.project(asked, reports);
            return shape === null ? null : this.shaped(type, shape, reports);
        }
        let arms = new IdList<TypeRow>();
        for (let i: uint32 = 0; i < row.arms.count; i += 1) {
            const arm = this.project(rows.pool.at(row.arms, i), reports);
            if (arm === null) return null;
            arms.append(arm);
        }
        const split = divide(this.headers.editTypes(), type, arms, reports, this.site);
        if (split === null) return null;
        const types = this.headers.types();
        if (types.kind(split.matched).same(kindNever)) return surelyFalse;
        return types.kind(split.remaining).same(kindNever) ? surelyTrue : undecided;
    }

    term(this: mut<Decisions>, term: TypeId, reports: mut<Reports>): Scalar | null {
        const known = this.project(term, reports);
        const types = this.headers.types();
        return known === null || types.staticDomain(known) === null ? null : types.staticValue(known);
    }
}

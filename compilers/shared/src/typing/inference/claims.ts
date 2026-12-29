import { IdList } from "../../base/identity/list.js";
import type { Reports } from "../../diagnostics/reports.js";
import { type ImplicitlyCopyable, move, type mut, type uint32 } from "../../platform/core.js";
import { appendRow, createList, type List, rowAt, rowCount } from "../../platform/list.js";
import { Offered } from "../../signatures/contracts/contracts.js";
import type { Node, NodeId } from "../../syntax/nodes/node.js";
import { kindInterface, kindNominal, kindUnion, kindVariable } from "../../types/domains/domains.js";
import type { Types } from "../../types/formation/formation.js";
import type { TypeId } from "../../types/rows/type-rows.js";
import type { PartialCall } from "../inputs/callee.js";
import type { Context } from "../context/context.js";
import { Equations, type Slots } from "./equations.js";

// An interface with open arguments, or a union with one, and the type that stands there.
export class Question implements ImplicitlyCopyable {
    readonly pattern: TypeId;
    readonly type: TypeId;
    readonly site: NodeId;

    constructor(pattern: TypeId, type: TypeId, site: NodeId) {
        this.pattern = pattern;
        this.type = type;
        this.site = site;
    }
}

function asks(types: Types, pattern: TypeId): boolean {
    if (!types.open(pattern)) {
        return false;
    }
    if (types.kind(pattern).same(kindInterface)) {
        return true;
    }
    if (!types.kind(pattern).same(kindUnion)) {
        return false;
    }
    for (let i: uint32 = 0; i < types.alternativeCount(pattern); i += 1) {
        const arm = types.alternative(pattern, i);
        if (types.open(arm) && types.kind(arm).same(kindInterface)) {
            return true;
        }
    }
    return false;
}

// Whether claims can say anything about the type arguments of the call.
export function canAsk(context: mut<Context>, call: PartialCall, site: NodeId, reports: mut<Reports>): boolean {
    const types = context.headers.types();
    const signature = call.pattern.header.signature;
    for (let i: uint32 = 0; i < types.parameterCount(signature); i += 1) {
        if (asks(types, types.parameterType(signature, i))) {
            return true;
        }
    }
    return rowCount(call.bounds(context, site, reports)) !== 0;
}

// What one round of questions has found. The answers do not see each other.
export class Answers {
    // The claim of each question that has only one possible answer.
    found: List<Question>;
    // The claims among which nothing decides.
    open: IdList<Node>;

    constructor() {
        this.found = createList<Question>();
        this.open = new IdList<Node>();
    }

    ask(this: mut<Answers>, context: mut<Context>, slots: Slots, question: Question, reports: mut<Reports>): void {
        const union = context.headers.types().kind(question.pattern).same(kindUnion);
        const count: uint32 = union ? context.headers.types().alternativeCount(question.pattern) : 1;
        let fitting = createList<Question>();
        let sites = new IdList<Node>();
        for (let i: uint32 = 0; i < count; i += 1) {
            const arm = union ? context.headers.types().alternative(question.pattern, i) : question.pattern;
            if (!context.headers.types().open(arm) || !context.headers.types().kind(arm).same(kindInterface)) {
                continue;
            }
            const claims = offers(context, question, arm, reports);
            if (claims === null) {
                continue;
            }
            for (let position: uint32 = 0; position < claims.types.count(); position += 1) {
                let known = slots.copy();
                let work = new Equations(question.site);
                work.add(arm, claims.types.at(position));
                if (!work.solve(context, known, reports) || work.misfit) {
                    continue;
                }
                appendRow(fitting, new Question(arm, claims.types.at(position), question.site));
                sites.append(claims.sites.at(position));
            }
        }
        if (rowCount(fitting) === 1) {
            appendRow(this.found, rowAt(fitting, 0));
        } else {
            for (let i: uint32 = 0; i < sites.count(); i += 1) {
                this.open.append(sites.at(i));
            }
        }
    }
}

// Null if the type can have no claim. An interface says what it is itself.
function offers(context: mut<Context>, question: Question, arm: TypeId, reports: mut<Reports>): Offered | null {
    const types = context.headers.types();
    const kind = types.kind(question.type);
    if (kind.same(kindInterface)) {
        let own = new Offered();
        own.add(question.type, question.site);
        return move(own);
    }
    if (!kind.same(kindNominal) && !kind.same(kindVariable)) {
        return null;
    }
    const owner = types.nominalOwner(arm);
    const site = context.bindings.syntax().span(question.site);
    return context.headers.offered(question.type, owner, site, reports);
}

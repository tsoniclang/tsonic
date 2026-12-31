import { IdList } from "../../base/identity/list.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import { chargeCandidate } from "../../diagnostics/dimensions.js";
import type { Finding } from "../../diagnostics/finding.js";
import type { Reports } from "../../diagnostics/reports.js";
import { type ImplicitlyCopyable, is, type borrow, type mut, type uint32 } from "../../platform/core.js";
import { appendRow, createList, type List, rowAt, rowCount } from "../../platform/list.js";
import type { Headers } from "../../signatures/contracts/completed.js";
import type { Span } from "../../source/span.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import { kindInterface, kindUnion } from "../../types/domains/domains.js";
import type { Types } from "../../types/formation/formation.js";
import {
    children,
    singleChild,
    Claim,
    Together,
    Application,
    StaticCalculation,
    ConstructorType,
    type TypeId,
    type TypeRow,
    type TypeRange,
} from "../../types/rows/type-rows.js";
import { checkInput, Projection, type PartialCall } from "../inputs/callee.js";
import type { Context } from "../context/context.js";
import type { Slots } from "./equations.js";

// An equation and the source of the operand.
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
    for (let i = call.written; i < call.pattern.actuals.count; i += 1) {
        if (types.constructorArity(types.argument(call.pattern.actuals, i)) !== 0) {
            return true;
        }
    }
    return rowCount(call.bounds(context, site, reports)) !== 0;
}

// Capture only free call variables in determined positions. A calculation,
// constructor body or abstract application need not reveal its inputs.
function unknowns(headers: mut<Headers>, slots: Slots, pattern: TypeId, site: Span, reports: mut<Reports>): TypeRange {
    const types = headers.types();
    let found = new IdList<TypeRow>();
    let pending = new IdList<TypeRow>();
    let seen = new PairIndex();
    pending.append(pattern);
    while (pending.count() !== 0) {
        const type = pending.pop();
        if (!types.open(type) || seen.insert(type.position, 0, 0) !== null) {
            continue;
        }
        if (!reports.admitWork(chargeCandidate, 1, site)) {
            break;
        }
        const index = slots.variable(types, type);
        if (index !== null) {
            if (slots.at(index).site === null) {
                found.append(type);
            }
            continue;
        }
        const definition: borrow<TypeRow> = types.at(type);
        const shape = definition.shape;
        if (is<Application | StaticCalculation | ConstructorType>(shape)) {
            continue;
        }
        const one = singleChild(definition.shape);
        if (one !== null) {
            pending.append(one);
        }
        const entries = children(definition.shape);
        if (entries !== null) {
            for (let i: uint32 = 0; i < entries.count; i += 1) {
                pending.append(types.argument(entries, i));
            }
        }
    }
    return headers.editTypes().list(found);
}

class Solution implements ImplicitlyCopyable {
    readonly inputs: TypeRange;
    readonly outputs: TypeRange;
    constructor(inputs: TypeRange, outputs: TypeRange) {
        this.inputs = inputs;
        this.outputs = outputs;
    }
}

// What one round of questions has found. The answers do not see each other.
export class Answers {
    // The claim of each question that has only one possible answer.
    found: List<Question>;
    // The claims among which nothing decides.
    open: List<Span>;

    constructor() {
        this.found = createList<Question>();
        this.open = createList<Span>();
    }

    private submit(this: mut<Answers>, types: Types, answer: Solution, site: NodeId): void {
        for (let i: uint32 = 0; i < answer.inputs.count; i += 1) {
            const input = types.argument(answer.inputs, i);
            const output = types.argument(answer.outputs, i);
            appendRow(this.found, new Question(input, output, site));
        }
    }

    // Failure is local to this projection. A later round with more known
    // arguments can choose between claims that currently disagree.
    private project(
        this: mut<Answers>,
        context: mut<Context>,
        slots: Slots,
        question: Question,
        reports: mut<Reports>,
    ): Solution | null {
        const span = context.bindings.syntax().span(question.site);
        const captures = unknowns(context.headers, slots, question.pattern, span, reports);
        if (captures.count === 0 || reports.stopped()) {
            return null;
        }
        const request = new Projection(question.type, question.pattern, captures, question.site);
        const start = reports.beginTrial();
        const answer = checkInput(context, request, reports);
        if (reports.stopped()) {
            reports.commitFlow(start.count);
            return null;
        }
        if (reports.findingCount() > start.count) {
            let findings = createList<Finding>();
            reports.withdraw(start.count, findings);
            reports.discardTrial(start);
            const conflict = rowAt(findings, rowCount(findings) - 1);
            const first = conflict.related();
            if (first !== null && conflict.trailCount() !== 0) {
                appendRow(this.open, first);
                for (let i: uint32 = 0; i < conflict.trailCount(); i += 1) {
                    appendRow(this.open, conflict.trailAt(i));
                }
            } else {
                appendRow(this.open, span);
            }
            return null;
        }
        reports.discardTrial(start);
        return answer === null ? null : new Solution(captures, answer);
    }

    predicate(
        this: mut<Answers>,
        context: mut<Context>,
        slots: Slots,
        question: Question,
        reports: mut<Reports>,
    ): void {
        let pending = new IdList<TypeRow>();
        pending.append(question.pattern);
        while (pending.count() !== 0 && !reports.stopped()) {
            const term = pending.pop();
            const shape = context.headers.types().at(term).shape;
            if (is<Together>(shape)) {
                if (
                    !reports.admitWork(
                        chargeCandidate,
                        shape.terms.count,
                        context.bindings.syntax().span(question.site),
                    )
                ) {
                    return;
                }
                for (let n = shape.terms.count; n > 0; n -= 1) {
                    pending.append(context.headers.types().argument(shape.terms, n - 1));
                }
                continue;
            }
            const answer = this.project(context, slots, new Question(term, question.type, question.site), reports);
            if (answer !== null) {
                this.submit(context.headers.types(), answer, question.site);
            }
        }
    }

    ask(this: mut<Answers>, context: mut<Context>, slots: Slots, question: Question, reports: mut<Reports>): void {
        if (!asks(context.headers.types(), question.pattern)) {
            return;
        }
        const union = context.headers.types().kind(question.pattern).same(kindUnion);
        const count: uint32 = union ? context.headers.types().alternativeCount(question.pattern) : 1;
        let chosen: Solution | null = null;
        for (let i: uint32 = 0; i < count; i += 1) {
            const arm = union ? context.headers.types().alternative(question.pattern, i) : question.pattern;
            if (!context.headers.types().open(arm) || !context.headers.types().kind(arm).same(kindInterface)) {
                continue;
            }
            const predicate = context.headers.editTypes().predicate(new Claim(arm));
            const candidate = new Question(predicate, question.type, question.site);
            const answer = this.project(context, slots, candidate, reports);
            if (answer === null) {
                continue;
            }
            if (chosen !== null) {
                appendRow(this.open, context.bindings.syntax().span(question.site));
                return;
            }
            chosen = answer;
        }
        if (chosen !== null) {
            this.submit(context.headers.types(), chosen, question.site);
        }
    }
}

import { numericChoices } from "../../types/formation/scalar-choices.js";
import { issueNUM01, issueNUM02 } from "../../diagnostics/codes.js";
import type { Code, Difference } from "../../diagnostics/detail.js";
import { chargeAlternatives, chargeLiteral } from "../../diagnostics/dimensions.js";
import { Finding } from "../../diagnostics/finding.js";
import type { Reports } from "../../diagnostics/reports.js";
import {
    domainAt,
    domainFloat64,
    domainInt32,
    NumericDomain,
    numericTypes,
} from "../../names/declarations/standard.js";
import { is, move, type owned, type ImplicitlyCopyable, type mut, type uint32 } from "../../platform/core.js";
import type { Span } from "../../source/span.js";
import { Unary } from "../../syntax/nodes/expression.js";
import { floatLiteral, integerLiteral, Literal, stepLiteral } from "../../syntax/tokens/leaves.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import { unaryGroupedExpression, unaryMinus, unaryPlus } from "../../syntax/tokens/operation-roles.js";
import type { Syntax } from "../../syntax/tree/tree.js";
import { floating, Kind, kindUnion, numeric } from "../../types/domains/domains.js";
import { Literal as Magnitude, readLiteral } from "../../types/domains/literals.js";
import { encodeLiteral } from "../../types/domains/numbers.js";
import { noScalars, OpenNumber } from "../../types/builtins/open-numbers.js";
import type { TypeId } from "../../types/rows/type-rows.js";
import { Scalar } from "../../types/domains/value.js";
import type { TypedRows } from "../rows/body.js";
import type { Context, Expectation } from "../context/context.js";
import type { ExpressionId } from "../rows/expressions.js";
import type { Destination } from "../places/findings.js";

// Keep the sign until the destination is known. The magnitude of the signed minimum is not a positive value there.
export class WrittenNumber implements ImplicitlyCopyable {
    readonly token: NodeId;
    readonly floating: boolean;
    readonly negative: boolean;

    constructor(token: NodeId, floating: boolean, negative: boolean) {
        this.token = token;
        this.floating = floating;
        this.negative = negative;
    }

    preferred(): NumericDomain {
        return this.floating ? domainFloat64 : domainInt32;
    }
}

export function writtenNumber(syntax: Syntax, node: NodeId): WrittenNumber | null {
    let current = node;
    let negative = false;
    while (true) {
        const data = syntax.production(current);
        if (is<Literal>(data)) {
            if (!data.same(integerLiteral) && !data.same(floatLiteral) && !data.same(stepLiteral)) {
                return null;
            }
            return new WrittenNumber(current, data.same(floatLiteral), negative);
        }
        if (!is<Unary>(data)) {
            return null;
        }
        if (data.operator.same(unaryMinus)) {
            negative = !negative;
        } else if (!data.operator.same(unaryGroupedExpression) && !data.operator.same(unaryPlus)) {
            return null;
        }
        current = data.operand.of(current);
    }
}

function fit(value: Magnitude, written: WrittenNumber, domain: NumericDomain): Scalar | null {
    const bits = encodeLiteral(value, written.negative, domain);
    return bits === null ? null : Scalar.number(domain, bits);
}

// No number of the place has the value, or several do.
export class Unfit implements ImplicitlyCopyable {
    readonly code: Code<Difference>;
    readonly spelling: string;
    // The first type that does not have the value, if the place is a type parameter.
    readonly member: NumericDomain | null;

    constructor(code: Code<Difference>, spelling: owned<string>, member: NumericDomain | null) {
        this.code = code;
        this.spelling = spelling;
        this.member = member;
    }
}

class Candidate {
    private readonly value: Magnitude;
    private readonly written: WrittenNumber;

    constructor(value: owned<Magnitude>, written: WrittenNumber) {
        this.value = move(value);
        this.written = written;
    }

    // The number in a type parameter. All types in its bound have to have it.
    private open(context: Context, place: TypeId): OpenNumber | NumericDomain | null {
        const set = numericChoices(context.headers.types(), context.declared(place), true);
        return set === null ? null : OpenNumber.write(place, set, this.value, this.written.negative);
    }

    select(
        context: Context,
        destination: Expectation,
        site: Span,
        reports: mut<Reports>,
    ): Scalar | OpenNumber | Unfit | null {
        const types = context.headers.types();
        const preferred = this.written.preferred();
        const kind = destination === null ? new Kind(preferred) : types.kind(destination);
        let selected: Scalar | OpenNumber | null = null;
        let member: NumericDomain | null = null;
        let ambiguous = false;
        if (destination !== null && kind.same(kindUnion)) {
            const count = types.alternativeCount(destination);
            if (!reports.admitWork(chargeAlternatives, count, site)) {
                return null;
            }
            for (let index: uint32 = 0; index < count; index += 1) {
                const place = types.alternative(destination, index);
                const domain = numeric(types.kind(place));
                const open = domain === null ? this.open(context, place) : null;
                if (is<NumericDomain>(open) && member === null) {
                    member = open;
                }
                let result: Scalar | OpenNumber | null = is<OpenNumber>(open) ? open : null;
                if (domain !== null) {
                    result = fit(this.value, this.written, domain);
                }
                if (result === null) {
                    continue;
                }
                if (domain !== null && domain.same(preferred)) {
                    return result;
                }
                if (selected === null) {
                    selected = result;
                } else {
                    ambiguous = true;
                }
            }
        } else {
            const domain = numeric(kind);
            if (domain !== null) {
                selected = fit(this.value, this.written, domain);
            } else if (destination !== null) {
                const open = this.open(context, destination);
                if (is<OpenNumber>(open)) {
                    selected = open;
                } else {
                    member = open;
                }
            }
        }
        if (selected !== null && !ambiguous) {
            return selected;
        }
        return new Unfit(
            ambiguous ? issueNUM02 : issueNUM01,
            this.written.floating ? "Float" : "Integer",
            ambiguous ? null : member,
        );
    }
}

// Null if it is no number, or if the work is refused.
export function fitNumber(
    context: Context,
    node: NodeId,
    destination: TypeId | null,
    reports: mut<Reports>,
    conversion: boolean,
): Scalar | OpenNumber | Unfit | null {
    const syntax = context.bindings.syntax();
    const written = writtenNumber(syntax, node);
    if (written === null) {
        return null;
    }
    const span = syntax.span(written.token);
    if (!reports.admitWork(chargeLiteral, span.end() - span.start(), span)) {
        return null;
    }
    const data = syntax.production(written.token);
    const step = is<Literal>(data) && data.same(stepLiteral);
    let magnitude = step ? Magnitude.one() : new Magnitude(written.floating);
    if (!step && !readLiteral(magnitude, syntax.fileOf(written.token).parsed.unit().text(), span.start(), span.end())) {
        const spelling = written.floating ? "Float" : "Integer";
        reports.report(Finding.difference(issueNUM01, span, null, "Numeric", spelling));
        return null;
    }
    // A floating token is read in each floating destination directly. All integer
    // destinations have the same input, the default floating representation.
    if (conversion && written.floating && destination !== null) {
        const set = numericChoices(context.headers.types(), context.declared(destination), false);
        if (set !== null && set.first(true) !== null) {
            if (set.first(false) === null) {
                return fit(magnitude, written, domainFloat64) ?? new Unfit(issueNUM01, "Float", domainFloat64);
            }
            let sources = noScalars.joined(domainFloat64);
            for (let i: uint32 = 0; i < numericTypes; i += 1) {
                const domain = domainAt(i);
                if (set.at(i) && floating(domain)) {
                    sources = sources.joined(domain);
                }
            }
            const result = OpenNumber.write(destination, sources, magnitude, written.negative);
            return is<NumericDomain>(result) ? new Unfit(issueNUM01, "Float", result) : result;
        }
    }
    const candidate = new Candidate(move(magnitude), written);
    return candidate.select(context, destination, syntax.span(node), reports);
}

// A number offered to a parameter is tried in that parameter's domain. On a miss the call explains the failure.
export class LiteralInput implements ImplicitlyCopyable {
    readonly node: NodeId;
    readonly destination: Destination;
    readonly number: WrittenNumber;

    constructor(node: NodeId, destination: Destination, number: WrittenNumber) {
        this.node = node;
        this.destination = destination;
        this.number = number;
    }

    fit(context: Context, rows: mut<TypedRows>, reports: mut<Reports>): ExpressionId | null {
        const types = context.headers.types();
        const mark = reports.beginTrial();
        const value = fitNumber(context, this.node, this.destination.type, reports, false);
        reports.discardTrial(mark);
        if (reports.stopped()) {
            return null;
        }
        if (is<OpenNumber>(value)) {
            return rows.expression(this.node, value.type, value);
        }
        if (!is<Scalar>(value)) {
            this.destination.rejectLiteral(context, this.node, this.number.floating, reports);
            return null;
        }
        return rows.expression(this.node, types.existingPrimitive(value.kind), value);
    }
}

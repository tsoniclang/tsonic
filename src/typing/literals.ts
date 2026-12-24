import { issueNUM01, issueNUM02 } from "../diagnostics/codes.js";
import type { Code, Difference } from "../diagnostics/detail.js";
import { chargeAlternatives, chargeLiteral } from "../diagnostics/dimensions.js";
import { Finding } from "../diagnostics/finding.js";
import type { Reports } from "../diagnostics/reports.js";
import { domainFloat64, domainInt32, type NumericDomain } from "../names/standard.js";
import { is, move, type owned, type ImplicitlyCopyable, type mut, type uint32 } from "../platform/core.js";
import type { Span } from "../source/span.js";
import { Unary } from "../syntax/expression.js";
import { floatLiteral, integerLiteral, Literal } from "../syntax/leaves.js";
import type { NodeId } from "../syntax/node.js";
import { unaryGroupedExpression, unaryMinus, unaryPlus } from "../syntax/operation-roles.js";
import type { Syntax } from "../syntax/tree.js";
import { Kind, kindUnion, numeric } from "../types/domains.js";
import type { Types } from "../types/formation.js";
import { Literal as Magnitude, readLiteral } from "../types/literals.js";
import { encodeLiteral } from "../types/numbers.js";
import type { TypeId } from "../types/type-rows.js";
import { Scalar } from "../types/value.js";
import type { Expectation } from "./context.js";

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

    preferred(): NumericDomain { return this.floating ? domainFloat64 : domainInt32; }
}

export function writtenNumber(syntax: Syntax, node: NodeId): WrittenNumber | null {
    let current = node;
    let negative = false;
    while (true) {
        const data = syntax.production(current);
        if (is<Literal>(data)) {
            if (!data.same(integerLiteral) && !data.same(floatLiteral)) return null;
            return new WrittenNumber(current, data.same(floatLiteral), negative);
        }
        if (!is<Unary>(data)) return null;
        if (data.operator.same(unaryMinus)) negative = !negative;
        else if (!data.operator.same(unaryGroupedExpression) && !data.operator.same(unaryPlus)) return null;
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

    constructor(code: Code<Difference>, spelling: string) {
        this.code = code;
        this.spelling = spelling;
    }
}

class Candidate {
    private readonly value: Magnitude;
    private readonly written: WrittenNumber;

    constructor(value: owned<Magnitude>, written: WrittenNumber) {
        this.value = move(value);
        this.written = written;
    }

    select(types: Types, destination: Expectation, site: Span, reports: mut<Reports>): Scalar | Unfit | null {
        const preferred = this.written.preferred();
        const kind = destination === null ? new Kind(preferred) : types.kind(destination);
        let selected: Scalar | null = null;
        let ambiguous = false;
        if (destination !== null && kind.same(kindUnion)) {
            const count = types.alternativeCount(destination);
            if (!reports.admitWork(chargeAlternatives, count, site)) return null;
            for (let index: uint32 = 0; index < count; index += 1) {
                const domain = numeric(types.kind(types.alternative(destination, index)));
                if (domain === null) continue;
                const result = fit(this.value, this.written, domain);
                if (result === null) continue;
                if (domain.same(preferred)) return result;
                if (selected === null) selected = result;
                else ambiguous = true;
            }
        } else {
            const domain = numeric(kind);
            if (domain !== null) selected = fit(this.value, this.written, domain);
        }
        if (selected !== null && !ambiguous) return selected;
        return new Unfit(ambiguous ? issueNUM02 : issueNUM01, this.written.floating ? "Float" : "Integer");
    }
}

// Null if it is no number, or if the work is refused.
export function fitNumber(syntax: Syntax, types: Types, node: NodeId, destination: TypeId | null,
    reports: mut<Reports>): Scalar | Unfit | null {
    const written = writtenNumber(syntax, node);
    if (written === null) return null;
    const span = syntax.span(written.token);
    if (!reports.admitWork(chargeLiteral, span.end() - span.start(), span)) return null;
    let magnitude = new Magnitude(written.floating);
    if (!readLiteral(magnitude, syntax.fileOf(written.token).parsed.unit().text(), span.start(), span.end())) {
        const spelling = written.floating ? "Float" : "Integer";
        reports.report(Finding.difference(issueNUM01, span, null, "Numeric", spelling));
        return null;
    }
    const candidate = new Candidate(move(magnitude), written);
    return candidate.select(types, destination, syntax.span(node), reports);
}

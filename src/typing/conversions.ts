import { issueCALL03 } from "../diagnostics/codes.js";
import { Finding } from "../diagnostics/finding.js";
import type { Reports } from "../diagnostics/reports.js";
import { domainFloat64, type NumericDomain } from "../names/standard.js";
import type { ImplicitlyCopyable, mut } from "../platform/core.js";
import type { NodeId } from "../syntax/node.js";
import { conversionRule, convertIntegerModulo, convertPreserve, floating, Kind, numeric } from "../types/domains.js";
import { conversionFails } from "../types/faults.js";
import { modeChecked, modeExact, modeIEEE, modeWrapping, NumericConversion } from "../types/operators.js";
import { typeName } from "../types/type-names.js";
import type { TypeId } from "../types/type-rows.js";
import type { TypedRows } from "./body.js";
import type { Context } from "./context.js";
import { Conversion, type ExpressionId } from "./expressions.js";
import { writtenNumber } from "./literals.js";

export function conversion(rows: TypedRows, operation: NumericConversion, operand: ExpressionId): Conversion {
    const known = rows.known.bits(rows.expressions, operand);
    return new Conversion(operation, operand, conversionFails(operation, known));
}

export class ScalarCall implements ImplicitlyCopyable {
    readonly site: NodeId;
    readonly callee: NodeId;
    readonly target: NumericDomain;
    readonly checked: boolean;

    constructor(site: NodeId, callee: NodeId, target: NumericDomain, checked: boolean) {
        this.site = site;
        this.callee = callee;
        this.target = target;
        this.checked = checked;
    }

    // A fractional operand of an integer conversion is a float before it is truncated.
    input(context: Context, node: NodeId): TypeId | null {
        const written = writtenNumber(context.bindings.syntax(), node);
        if (written === null) return null;
        const source = written.floating && !floating(this.target) ? domainFloat64 : this.target;
        return context.headers.types().existingPrimitive(new Kind(source));
    }

    select(context: Context, rows: mut<TypedRows>, operand: ExpressionId, reports: mut<Reports>): ExpressionId | null {
        const types = context.headers.types();
        const value = rows.expressions.at(operand);
        const kind = types.kind(value.type);
        const from = numeric(kind);
        if (from === null) {
            const syntax = context.bindings.syntax();
            reports.report(Finding.difference(issueCALL03, syntax.span(value.node), syntax.span(this.callee),
                "Numeric", typeName(kind)));
            return null;
        }
        const rule = conversionRule(from, this.target);
        const policy = rule.same(convertIntegerModulo) ? (this.checked ? modeChecked : modeWrapping)
            : rule.same(convertPreserve) ? modeExact : modeIEEE;
        const result = types.existingPrimitive(new Kind(this.target));
        const operation = new NumericConversion(from, this.target, policy);
        const selected = conversion(rows, operation, operand);
        return rows.expression(this.site, result, selected);
    }
}

import { IdList } from "../../base/identity/list.js";
import { builtCharacter } from "../../types/builtins/operations.js";
import { scalarAt, unitLength } from "../../platform/strings.js";
import { unitWidth } from "../../platform/text.js";
import { Scalar, scalarValue } from "../../types/domains/value.js";
import { TextLiteral } from "../../syntax/nodes/production.js";
import { issueCALL03, issueTEXT01 } from "../../diagnostics/codes.js";
import { Finding } from "../../diagnostics/finding.js";
import type { Reports } from "../../diagnostics/reports.js";
import { domainFloat64, type NumericDomain } from "../../names/declarations/standard.js";
import { type ImplicitlyCopyable, type mut, is } from "../../platform/core.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import { kindChar, kindUInt32, floating, Kind, numeric } from "../../types/domains/domains.js";
import { conversionFails } from "../../types/builtins/faults.js";
import { OpenOperation } from "../../types/builtins/open-numbers.js";
import { convertingTo, type NumericConversion } from "../../types/domains/operators.js";
import type { TypeId } from "../../types/rows/type-rows.js";
import type { TypedRows } from "../rows/body.js";
import type { Context } from "../context/context.js";
import { Conversion, type ExpressionId, OpenCalculation, type TypedExpression } from "../rows/expressions.js";
import { term } from "../places/findings.js";
import { writtenNumber } from "./literals.js";

export function conversion(rows: TypedRows, operation: NumericConversion, operand: ExpressionId): Conversion {
    const known = rows.known.bits(rows.expressions, operand);
    return new Conversion(operation, operand, conversionFails(operation, known));
}

export class ScalarCall implements ImplicitlyCopyable {
    readonly site: NodeId;
    readonly callee: NodeId;
    readonly target: NumericDomain;

    constructor(site: NodeId, callee: NodeId, target: NumericDomain) {
        this.site = site;
        this.callee = callee;
        this.target = target;
    }

    // A fractional operand of an integer conversion is a float before it is truncated.
    input(context: Context, node: NodeId): TypeId | null {
        const written = writtenNumber(context.bindings.syntax(), node);
        if (written === null) {
            return null;
        }
        const source = written.floating && !floating(this.target) ? domainFloat64 : this.target;
        return context.headers.types().existingPrimitive(new Kind(source));
    }

    select(context: Context, rows: mut<TypedRows>, operand: ExpressionId, reports: mut<Reports>): ExpressionId | null {
        const types = context.headers.types();
        const value = rows.expressions.at(operand);
        const kind = types.kind(value.type);
        const result = types.existingPrimitive(new Kind(this.target));
        const set = types.openNumbers(value.type);
        if (set !== null) {
            const open = new OpenOperation(this.target, value.type);
            return rows.expression(this.site, result, new OpenCalculation(open, operand, null, open.fails(set, null)));
        }
        const from = numeric(kind);
        if (from === null) {
            const syntax = context.bindings.syntax();
            reports.report(
                Finding.difference(
                    issueCALL03,
                    syntax.span(value.node),
                    syntax.span(this.callee),
                    "Numeric",
                    term(context, value.type),
                ),
            );
            return null;
        }
        const selected = conversion(rows, convertingTo(from, this.target), operand);
        return rows.expression(this.site, result, selected);
    }
}

function oneCharacter(value: string): Scalar | null {
    const scalar = scalarAt(value, 0);
    return scalar !== null && unitLength(value) === unitWidth(scalar) ? Scalar.character(scalar) : null;
}

export class CharacterCall implements ImplicitlyCopyable {
    readonly site: NodeId;

    constructor(site: NodeId) {
        this.site = site;
    }

    codeInput(context: Context, node: NodeId): TypeId | null {
        return writtenNumber(context.bindings.syntax(), node) === null
            ? null
            : context.headers.types().existingPrimitive(kindUInt32);
    }

    character(
        context: Context,
        rows: mut<TypedRows>,
        operand: ExpressionId,
        reports: mut<Reports>,
    ): ExpressionId | null {
        const syntax = context.bindings.syntax();
        const types = context.headers.types();
        const result = types.existingPrimitive(kindChar);
        const value: TypedExpression = rows.expressions.at(operand);
        const node = value.node;
        const written = syntax.production(node);
        if (is<TextLiteral>(written)) {
            const literal = oneCharacter(written.text);
            if (literal !== null) {
                return rows.expression(this.site, result, literal);
            }
        } else if (types.kind(value.type).same(kindUInt32)) {
            const known = rows.known.constant(rows.expressions, operand);
            if (!is<Scalar>(known)) {
                let inputs = new IdList<TypedExpression>();
                inputs.append(operand);
                const call = rows.resource(builtCharacter, value.type, inputs, null);
                return rows.expression(this.site, result, call);
            }
            const code = known.bits.word3;
            if (scalarValue(code)) {
                return rows.expression(this.site, result, Scalar.character(code));
            }
        }
        reports.report(Finding.plain(issueTEXT01, syntax.span(node), null));
        return null;
    }
}

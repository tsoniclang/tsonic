import { checkedTerm, demand } from "../inputs/static.js";
import { scalarChoices, numericChoices } from "../../types/formation/scalar-choices.js";
import { IdList } from "../../base/identity/list.js";
import { builtCharacter } from "../../types/builtins/operations.js";
import { oneCharacter, Scalar, scalarValue } from "../../types/domains/value.js";
import { TextLiteral } from "../../syntax/nodes/production.js";
import { issueCALL03, issueTEXT01 } from "../../diagnostics/codes.js";
import { Finding } from "../../diagnostics/finding.js";
import type { Reports } from "../../diagnostics/reports.js";
import { domainAt, numericTypes } from "../../names/declarations/standard.js";
import { move, type ImplicitlyCopyable, type mut, type uint32, is } from "../../platform/core.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import { kindBoolean, kindChar, kindUInt32, numeric } from "../../types/domains/domains.js";
import { conversionFails } from "../../types/builtins/faults.js";
import type { NumericBits } from "../../platform/bits.js";
import { OpenNumber, OpenOperation, type ScalarSet } from "../../types/builtins/open-numbers.js";
import { convertingTo, type NumericConversion } from "../../types/domains/operators.js";
import { type TypeId, type TypeRow, Refinement, StaticCalculation } from "../../types/rows/type-rows.js";
import type { TypedRows } from "../rows/body.js";
import type { Context } from "../context/context.js";
import {
    ScalarView,
    Conversion,
    type ExpressionId,
    OpenCalculation,
    type TypedExpression,
} from "../rows/expressions.js";
import { term } from "../places/findings.js";
import { writtenNumber } from "./literals.js";

function conversion(rows: TypedRows, operation: NumericConversion, operand: ExpressionId): Conversion {
    const known = rows.known.bits(rows.expressions, operand);
    return new Conversion(operation, operand, conversionFails(operation, known));
}

// A single parameter at both ends has one choice. Independent parameters
// range over the product. A contextual token carries its own source bits.
function mayFail(
    sources: ScalarSet,
    targets: ScalarSet,
    same: boolean,
    literal: OpenNumber | null,
    bits: NumericBits | null,
): boolean {
    for (let i: uint32 = 0; i < numericTypes; i += 1) {
        if (!sources.at(i)) {
            continue;
        }
        const member = domainAt(i);
        const known = literal === null ? null : literal.value(member);
        const from = known === null ? member : (known.kind.domain() ?? member);
        for (let j: uint32 = 0; j < numericTypes; j += 1) {
            if (
                targets.at(j) &&
                (!same || i === j) &&
                conversionFails(convertingTo(from, domainAt(j)), known === null ? bits : known.bits)
            ) {
                return true;
            }
        }
    }
    return false;
}

export class ScalarCall implements ImplicitlyCopyable {
    readonly site: NodeId;
    readonly callee: NodeId;
    readonly target: TypeId | null;

    constructor(site: NodeId, callee: NodeId, target: TypeId | null) {
        this.site = site;
        this.callee = callee;
        this.target = target;
    }

    select(
        context: mut<Context>,
        rows: mut<TypedRows>,
        operand: ExpressionId,
        reports: mut<Reports>,
    ): ExpressionId | null {
        const types = context.headers.types();
        const value = rows.expressions.at(operand);
        const origin = types.at(value.type).shape;
        const target = this.target;
        if (target === null) {
            const projected = context.headers.editTypes().baseOf(value.type);
            if (scalarChoices(context.headers.types(), context.declared(projected)) === null) {
                const syntax = context.bindings.syntax();
                reports.report(
                    Finding.difference(
                        issueCALL03,
                        syntax.span(value.node),
                        syntax.span(this.callee),
                        "Scalar",
                        term(context, value.type),
                    ),
                );
                return null;
            }
            return rows.expression(this.site, projected, new ScalarView(operand, null));
        }
        if (is<Refinement>(origin) && origin.base.same(target)) {
            return rows.expression(this.site, target, new ScalarView(operand, null));
        }
        const result = types.at(target).shape;
        if (is<Refinement>(result)) {
            if (!value.type.same(result.base)) {
                const syntax = context.bindings.syntax();
                reports.report(
                    Finding.difference(
                        issueCALL03,
                        syntax.span(value.node),
                        syntax.span(this.callee),
                        term(context, result.base),
                        term(context, value.type),
                    ),
                );
                return null;
            }
            const valueAtUse = rows.known.constant(rows.expressions, operand);
            const known =
                valueAtUse !== null
                    ? context.headers.editTypes().constant(valueAtUse)
                    : rows.known.settled(operand)
                      ? checkedTerm(context, rows, operand)
                      : null;
            let required: TypeId | null = null;
            if (known !== null) {
                let inputs = new IdList<TypeRow>();
                for (let i: uint32 = 0; i < result.inputs.count; i += 1) {
                    const input = context.headers.types().argument(result.inputs, i);
                    inputs.append(input.same(result.base) ? known : input);
                }
                const values = context.headers.editTypes().list(inputs);
                const domain = context.headers.types().existingPrimitive(kindBoolean);
                required = context.headers.editTypes().computation(new StaticCalculation(result.call, values, domain));
                const marker = context.headers.types().calculations.origin(target);
                demand(context, this.site, required, marker);
            }
            return rows.expression(this.site, target, new ScalarView(operand, required));
        }
        const from = numeric(types.kind(value.type));
        const to = numeric(types.kind(target));
        if (from !== null && to !== null) {
            const selected = conversion(rows, convertingTo(from, to), operand);
            return rows.expression(this.site, target, move(selected));
        }
        const sources = numericChoices(types, context.declared(value.type), false);
        const targets = numericChoices(types, context.declared(target), false);
        if (sources === null || targets === null) {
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
        const meaning = value.meaning;
        const literal = is<OpenNumber>(meaning) ? meaning : null;
        const fails = mayFail(
            sources,
            targets,
            value.type.same(target),
            literal,
            rows.known.bits(rows.expressions, operand),
        );
        const open = new OpenOperation(target, value.type);
        return rows.expression(this.site, target, new OpenCalculation(open, operand, null, fails));
    }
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
        const origin = types.at(value.type).shape;
        if (is<Refinement>(origin) && origin.base.same(result)) {
            return rows.expression(this.site, result, new ScalarView(operand, null));
        }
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
                return rows.expression(this.site, result, move(call));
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

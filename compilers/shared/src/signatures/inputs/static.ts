import { is, type mut } from "../../platform/core.js";
import { TextLiteral } from "../../syntax/nodes/production.js";
import { NegativeArgument } from "../../syntax/nodes/type-syntax.js";
import {
    openExtent,
    type StaticAtom,
    staticTrueArgument,
    staticFalseArgument,
    staticMagnitude,
} from "../../syntax/tokens/leaves.js";
import { chargeLiteral } from "../../diagnostics/dimensions.js";
import { floating, kindBoolean, kindString, kindChar, numeric } from "../../types/domains/domains.js";
import { type NodeId } from "../../syntax/nodes/node.js";
import { type TypeId } from "../../types/rows/type-rows.js";
import type { Reports } from "../../diagnostics/reports.js";
import type { Syntax } from "../../syntax/tree/tree.js";
import { type Types } from "../../types/formation/formation.js";
import { Literal, readLiteral } from "../../types/domains/literals.js";
import { encodeLiteral } from "../../types/domains/numbers.js";
import { oneCharacter, Scalar, truth } from "../../types/domains/value.js";

export function isStaticLiteral(syntax: Syntax, site: NodeId): boolean {
    const value = syntax.production(site);
    return (
        is<NegativeArgument | TextLiteral>(value) ||
        (is<StaticAtom>(value) && !value.same(staticMagnitude) && !value.same(openExtent))
    );
}

export function staticLiteral(
    syntax: Syntax,
    types: mut<Types>,
    node: NodeId,
    domain: TypeId,
    reports: mut<Reports>,
): TypeId | null {
    const form = syntax.production(node);
    if (is<TextLiteral>(form)) {
        const span = syntax.span(node);
        if (!reports.admitWork(chargeLiteral, span.end() - span.start(), span)) {
            return null;
        }
        if (types.kind(domain).same(kindString)) {
            return types.constant(form.text);
        }
        const character = types.kind(domain).same(kindChar) ? oneCharacter(form.text) : null;
        return character === null ? null : types.constant(character);
    }
    if (is<StaticAtom>(form) && (form.same(staticTrueArgument) || form.same(staticFalseArgument))) {
        return types.kind(domain).same(kindBoolean) ? types.constant(truth(form.same(staticTrueArgument))) : null;
    }
    const kind = numeric(types.kind(domain));
    if (kind === null || floating(kind)) {
        return null;
    }
    const negative = is<NegativeArgument>(form);
    const text = is<NegativeArgument>(form) ? form.magnitude.of(node) : node;
    const span = syntax.span(text);
    if (!reports.admitWork(chargeLiteral, span.end() - span.start(), span)) {
        return null;
    }
    let literal = new Literal(false);
    if (!readLiteral(literal, syntax.fileOf(text).parsed.unit().text(), span.start(), span.end())) {
        return null;
    }
    const bits = encodeLiteral(literal, negative, kind);
    return bits === null ? null : types.constant(Scalar.number(kind, bits));
}

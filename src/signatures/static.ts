import { legacyKind, formFalseArgument, formNegativeArgument, formTrueArgument } from "../syntax/legacy.js";
import { chargeLiteral } from "../diagnostics/dimensions.js";
import { domainFloat32, domainFloat64 } from "../names/standard.js";
import { kindBoolean, numeric } from "../types/domains.js";
import { type NodeId } from "../syntax/node.js";
import { type TypeId } from "../types/type-rows.js";
import type { Reports } from "../diagnostics/reports.js";
import type { mut } from "../platform/core.js";
import type { Syntax } from "../syntax/tree.js";
import { type Types } from "../types/formation.js";
import { Literal, readLiteral } from "../types/literals.js";
import { encodeLiteral } from "../types/numbers.js";
import { Scalar, truth } from "../types/value.js";

export function staticLiteral(syntax: Syntax, types: mut<Types>, node: NodeId, domain: TypeId,
    reports: mut<Reports>): TypeId | null {
    const form = legacyKind(syntax, node);
    if (form.same(formTrueArgument) || form.same(formFalseArgument)) {
        return types.kind(domain).same(kindBoolean) ? types.constant(truth(form.same(formTrueArgument))) : null;
    }
    const kind = numeric(types.kind(domain));
    if (kind === null || kind.same(domainFloat32) || kind.same(domainFloat64)) return null;
    const negative = form.same(formNegativeArgument);
    const text = negative ? syntax.child(node, 0) : node;
    const span = syntax.span(text);
    if (!reports.admitWork(chargeLiteral, span.end() - span.start(), span)) return null;
    let literal = new Literal(false);
    if (!readLiteral(literal, syntax.fileOf(text).parsed.unit().text(), span)) return null;
    const bits = encodeLiteral(literal, negative, kind);
    return bits === null ? null : types.constant(Scalar.number(kind, bits));
}

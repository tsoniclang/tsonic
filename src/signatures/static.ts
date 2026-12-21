import type { Bindings } from "../binding/scopes.js";
import type { NodeId, TypeId } from "../model/ids.js";
import type { Reports } from "../model/issues.js";
import type { mut } from "../platform/core.js";
import type { Syntax } from "../syntax/tree.js";
import { numeric, type Types } from "../types/formation.js";
import { readLiteral } from "../types/literals.js";
import { encodeLiteral } from "../types/numbers.js";
import { ConstantNumber } from "../types/value.js";

export function readDomain(syntax: Syntax, bindings: Bindings, types: mut<Types>, bound: NodeId): TypeId | null {
    if (syntax.childCount(bound) !== 2) return null;
    const argument = syntax.child(bound, 1);
    if (syntax.kind(argument) === "BooleanType") return types.primitive("Boolean");
    if (syntax.kind(argument) !== "TypeName") return null;
    const target = bindings.typeBinding(argument);
    if (target?.kind !== "Scalar" || target.domain === "Float32" || target.domain === "Float64") return null;
    return types.primitive(target.domain);
}

export function staticLiteral(syntax: Syntax, types: mut<Types>, node: NodeId, domain: TypeId,
    reports: mut<Reports>): TypeId | null {
    const form = syntax.kind(node);
    if (form === "TrueArgument" || form === "FalseArgument") {
        return types.kind(domain) === "Boolean" ? types.constant(form === "TrueArgument") : null;
    }
    const kind = numeric(types.kind(domain));
    if (kind === null || kind === "Float32" || kind === "Float64") return null;
    const negative = form === "NegativeArgument";
    const text = negative ? syntax.child(node, 0) : node;
    const span = syntax.span(text);
    if (!reports.admitWork("literal", span.end() - span.start(), span)) return null;
    const literal = readLiteral(syntax.fileOf(text).parsed.unit().text(), span, "Integer");
    const bits = literal === null ? null : encodeLiteral(literal, negative, kind);
    return bits === null ? null : types.constant(new ConstantNumber(kind, bits));
}

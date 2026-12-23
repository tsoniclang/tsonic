import { issueFIELD04 } from "../diagnostics/codes.js";
import { Missing } from "../diagnostics/detail.js";
import { Finding } from "../diagnostics/finding.js";
import { spelling } from "../names/declaration.js";
import type { Span } from "../source/span.js";
import type { NodeId } from "../syntax/node.js";
import type { Syntax } from "../syntax/tree.js";
import { kindAbsence, kindUnion } from "../types/domains.js";
import { includes } from "../types/patterns.js";
import type { TypeId } from "../types/type-rows.js";
import type { Context } from "./context.js";
import { absent, term } from "./findings.js";
import { needsList } from "./offers.js";

const otherTypes = "Find out with is<T>(value) or a switch which of the types it is. Then the value has the members of that one.";
const fixedSize = "The size of an array is fixed. A list has this member, and it has the type string[], as in const names: string[] = [];";

// What to write if the value has no member with this name.
function instead(context: Context, type: TypeId, name: string): string | null {
    const types = context.headers.types();
    if (needsList(types, type, name)) return fixedSize;
    if (!types.kind(type).same(kindUnion)) return null;
    return includes(types, type, types.existingPrimitive(kindAbsence)) ? absent : otherTypes;
}

// A value of the type has no member with this name.
export function lacks(context: Context, type: TypeId, name: NodeId, related: Span | null): Finding {
    const syntax = context.bindings.syntax();
    const text = spelling(syntax, name);
    const missing = new Missing(issueFIELD04.diagnostic, text, term(context, type), instead(context, type, text));
    return Finding.missing(missing, syntax.span(name), related);
}

// The same behind something that is no value.
export function unknownName(syntax: Syntax, name: NodeId, related: Span | null): Finding {
    return Finding.missing(new Missing(issueFIELD04.diagnostic, spelling(syntax, name), null, null), syntax.span(name), related);
}

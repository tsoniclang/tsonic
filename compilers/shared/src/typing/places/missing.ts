import { Id } from "../../base/identity/id.js";
import { issueCODE06, issueFIELD04 } from "../../diagnostics/codes.js";
import { Missing } from "../../diagnostics/detail.js";
import { Finding } from "../../diagnostics/finding.js";
import { spelling } from "../../names/declarations/declaration.js";
import { is, type uint32 } from "../../platform/core.js";
import type { Span } from "../../source/span.js";
import { Member } from "../../syntax/nodes/expression.js";
import type { Node, NodeId } from "../../syntax/nodes/node.js";
import type { Syntax } from "../../syntax/tree/tree.js";
import { kindAbsence, kindUnion } from "../../types/domains/domains.js";
import { includes } from "../../types/relations/patterns.js";
import type { TypeId } from "../../types/rows/type-rows.js";
import type { Context } from "../context/context.js";
import { absent, term } from "./findings.js";
import { needsList } from "../rows/offers.js";

const otherTypes =
    "Find out with is<T>(value) or a switch which of the types it is. Then the value has the members of that one.";
const fixedSize =
    "The size of an array is fixed. A list has this member, and it has the type string[], as in const names: string[] = [];";

// What to write if the value has no member with this name.
function instead(context: Context, type: TypeId, name: string): string | null {
    const types = context.headers.types();
    if (needsList(types, type, name)) {
        return fixedSize;
    }
    if (!types.kind(type).same(kindUnion)) {
        return null;
    }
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
    return Finding.missing(
        new Missing(issueFIELD04.diagnostic, spelling(syntax, name), null, null),
        syntax.span(name),
        related,
    );
}

// Whether some source has this name behind a point. Only then a target was asked for a member with it.
function asked(syntax: Syntax, name: string): boolean {
    for (let position: uint32 = 0; position < syntax.formEnd(); position += 1) {
        const file = syntax.file(position);
        if (file.findName(name) === null) {
            continue;
        }
        for (let node = file.start; node < file.end(); node += 1) {
            const id = new Id<Node>(node);
            const data = syntax.production(id);
            if (is<Member>(data) && spelling(syntax, data.name.of(id)) === name) {
                return true;
            }
        }
    }
    return false;
}

// A text of `code` names a member of a class that a target has described, and no source has this name. `owner` is the class.
export function unasked(syntax: Syntax, owner: NodeId, name: NodeId): Finding | null {
    if (
        !syntax.computed(name) ||
        !syntax.fileOf(owner).parsed.unit().described() ||
        asked(syntax, spelling(syntax, name))
    ) {
        return null;
    }
    return Finding.named(issueCODE06, syntax.span(name), spelling(syntax, name), syntax.span(owner));
}

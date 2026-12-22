import { Error, is } from "../platform/core.js";
import { CallableHeader } from "../signatures/publication.js";
import { ownedPassing, PassingMode } from "../types/type-rows.js";
import type { TypedRows } from "./body.js";
import type { Context } from "./context.js";
import { Building, DirectCall, Projection, Rights, Read, type TypedExpression } from "./expressions.js";

// A computed result is writable only through a mutable result loan.
export function rights(context: Context, rows: TypedRows, value: TypedExpression): Rights {
    const meaning = value.meaning;
    if (is<Read>(meaning)) {
        const local = rows.locals.at(meaning.local);
        return new Rights(local.site, local.content, local.mutable, local.content.owned());
    }
    if (is<Projection>(meaning)) return meaning.rights;
    if (is<Building>(meaning)) return new Rights(value.node, ownedPassing, true, false);
    if (is<DirectCall>(meaning)) {
        const header = context.headers.at(meaning.target);
        if (!is<CallableHeader>(header)) throw new Error("Missing call signature");
        const mode = context.headers.types().resultBinding(header.signature).access;
        return new Rights(value.node, new PassingMode(mode), mode.mutable(), false);
    }
    return new Rights(value.node, ownedPassing, false, false);
}

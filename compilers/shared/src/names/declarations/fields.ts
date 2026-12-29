import { PairIndex } from "../../base/identity/pair-index.js";
import { issueBIND01 } from "../../diagnostics/codes.js";
import { Finding } from "../../diagnostics/finding.js";
import type { Reports } from "../../diagnostics/reports.js";
import { is, type mut, type uint32 } from "../../platform/core.js";
import { sequenceRecord } from "../../syntax/tokens/declaration-roles.js";
import { RecordLiteral, Spread } from "../../syntax/nodes/expression.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import { Part, PartName, Parts } from "../../syntax/nodes/parts.js";
import type { Production } from "../../syntax/nodes/production.js";
import type { Syntax } from "../../syntax/tree/tree.js";
import { TypeSequence } from "../../syntax/nodes/type-syntax.js";
import { nameId } from "./declaration.js";

export function namesFields(data: Production): boolean {
    if (is<TypeSequence>(data)) {
        return data.role.same(sequenceRecord);
    }
    return is<RecordLiteral>(data) || (is<Parts>(data) && data.named);
}

// `{ a }` names the field and the new name with one word.
function isShort(syntax: Syntax, field: NodeId): boolean {
    const target = syntax.child(field, 1);
    return is<PartName>(syntax.production(target)) && syntax.span(target).start() === syntax.span(field).start();
}

// A record type, a literal and `{ a, b }` name each field once.
export function distinctFields(syntax: Syntax, site: NodeId, reports: mut<Reports>): boolean {
    let seen = new PairIndex();
    for (let index: uint32 = 0; index < syntax.childCount(site); index += 1) {
        const field = syntax.child(site, index);
        const data = syntax.production(field);
        // `...source` has no name here.
        if (is<Spread>(data) || (is<Parts>(syntax.production(site)) && !is<Part>(data))) {
            continue;
        }
        const name = syntax.child(field, 0);
        const prior = seen.insert(nameId(syntax, name).position, 0, index);
        if (prior === null) {
            continue;
        }
        // Two equal names have their own finding.
        if (isShort(syntax, field) && isShort(syntax, syntax.child(site, prior))) {
            continue;
        }
        const first = syntax.child(syntax.child(site, prior), 0);
        if (!reports.report(Finding.plain(issueBIND01, syntax.span(name), syntax.span(first)))) {
            return false;
        }
    }
    return true;
}

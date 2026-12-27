// Names that a file neither declares nor imports and that the language does not have.
import { issueBIND04, issueCODE06, issueLINK06 } from "../../diagnostics/codes.js";
import type { Code, Reference } from "../../diagnostics/detail.js";
import { Finding } from "../../diagnostics/finding.js";
import type { Reports } from "../../diagnostics/reports.js";
import { is, move, type mut } from "../../platform/core.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import type { Syntax } from "../../syntax/tree/tree.js";
import { ambientFinding, type AmbientMatch } from "../bindings/ambient.js";
import { taskAlias } from "../declarations/core.js";
import { nameId, spelling } from "../declarations/declaration.js";
import type { Heads } from "../bindings/heads.js";
import type { Links } from "./links.js";
import { Targets, type TypeTarget, type ValueBinding } from "../declarations/symbol.js";

function matched(syntax: Syntax, links: Links, heads: Heads, site: NodeId): AmbientMatch | null {
    return links.ambient(syntax, heads, syntax.homeOf(site), spelling(syntax, site));
}

export function ambientType(syntax: Syntax, links: Links, heads: Heads, site: NodeId): TypeTarget | null {
    const match = matched(syntax, links, heads, site);
    return is<Targets>(match) ? match.type : null;
}

export function ambientValue(syntax: Syntax, links: Links, heads: Heads, site: NodeId): ValueBinding | null {
    const match = matched(syntax, links, heads, site);
    return is<Targets>(match) ? match.value : null;
}

// For a name without a meaning at this place. Null if another place has the finding.
export function unknownName(syntax: Syntax, links: Links, heads: Heads, site: NodeId, code: Code<Reference>): Finding | null {
    const match = matched(syntax, links, heads, site);
    const span = syntax.span(site);
    const name = spelling(syntax, site);
    if (match !== null && !is<Targets>(match)) return ambientFinding(match, span, name);
    const later = syntax.computed(site) && links.describes(syntax, syntax.homeOf(site));
    if (!later && name === taskAlias && code.diagnostic.name === issueBIND04.diagnostic.name && links.type(heads, nameId(syntax, site)) === null) {
        return Finding.explainedName(code, span, name, "Promise means the type Task here. Use an async function to create a task and await to read its result.");
    }
    return Finding.named(later ? issueCODE06 : code, span, name, null);
}

export function missingValue(syntax: Syntax, links: Links, heads: Heads, site: NodeId, reports: mut<Reports>): null {
    const key = nameId(syntax, site);
    if (links.broken(key, false)) return null;
    const imported = links.importedType(key);
    const finding = imported === null ? unknownName(syntax, links, heads, site, issueBIND04)
        : Finding.named(issueLINK06, syntax.span(site), spelling(syntax, site), syntax.span(imported));
    if (finding !== null) reports.report(move(finding));
    return null;
}

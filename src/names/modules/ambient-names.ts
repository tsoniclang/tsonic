// Resolve names left after the declarations and explicit imports of a file.
import { issueBIND02, issueBIND04, issueCODE06, issueLINK06 } from "../../diagnostics/codes.js";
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
import { Absence, Targets, type TypeTarget, type ValueBinding } from "../declarations/symbol.js";

function matched(syntax: Syntax, links: Links, heads: Heads, site: NodeId, typeOnly: boolean): AmbientMatch | null {
    return links.ambient(syntax, heads, syntax.homeOf(site), spelling(syntax, site), typeOnly);
}

export function ambientType(syntax: Syntax, links: Links, heads: Heads, site: NodeId): TypeTarget | null {
    const match = matched(syntax, links, heads, site, true);
    return is<Targets>(match) ? match.type : null;
}

export function internalName(syntax: Syntax, site: NodeId): boolean {
    const source = syntax.language();
    return (source !== null && syntax.homeOf(site) === source) || syntax.fileOf(site).parsed.unit().described();
}

export function implicitValue(syntax: Syntax, links: Links, heads: Heads, site: NodeId): ValueBinding | null {
    const label = spelling(syntax, site);
    if (label === "undefined") return new Absence();
    if (label === "string" || internalName(syntax, site)) {
        const own = heads.language(syntax, label);
        return own === null ? null : own.value;
    }
    return ambientValue(syntax, links, heads, site);
}
export function ambientValue(syntax: Syntax, links: Links, heads: Heads, site: NodeId): ValueBinding | null {
    const match = matched(syntax, links, heads, site, false);
    return is<Targets>(match) ? match.value : null;
}

// For a name without a meaning at this place. Null if another place has the finding.
export function unknownName(syntax: Syntax, links: Links, heads: Heads, site: NodeId, typeOnly: boolean): Finding | null {
    const match = matched(syntax, links, heads, site, typeOnly);
    const span = syntax.span(site);
    const name = spelling(syntax, site);
    if (match !== null && !is<Targets>(match)) return ambientFinding(match, span, name);
    const later = syntax.computed(site) && links.describes(syntax, syntax.homeOf(site));
    if (!later && name === taskAlias && !typeOnly && is<Targets>(match) && match.type !== null && links.type(heads, nameId(syntax, site)) === null) {
        return Finding.explainedName(issueBIND04, span, name, "Promise means the type Task here. Use an async function to create a task and await to read its result.");
    }
    return Finding.named(later ? issueCODE06 : typeOnly ? issueBIND02 : issueBIND04, span, name, null);
}

export function missingValue(syntax: Syntax, links: Links, heads: Heads, site: NodeId, reports: mut<Reports>): null {
    const key = nameId(syntax, site);
    if (links.broken(key, false)) return null;
    const imported = links.importedType(key);
    const finding = imported === null ? unknownName(syntax, links, heads, site, false)
        : Finding.named(issueLINK06, syntax.span(site), spelling(syntax, site), syntax.span(imported));
    if (finding !== null) reports.report(move(finding));
    return null;
}

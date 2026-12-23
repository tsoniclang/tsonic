// Names that a file neither declares nor imports and that the language does not have.
import { issueBIND04, issueLINK06 } from "../diagnostics/codes.js";
import type { Code, Reference } from "../diagnostics/detail.js";
import { Finding } from "../diagnostics/finding.js";
import type { Reports } from "../diagnostics/reports.js";
import { is, move, type mut, type uint32 } from "../platform/core.js";
import type { NodeId } from "../syntax/node.js";
import type { Syntax } from "../syntax/tree.js";
import { ambientFinding, type AmbientMatch } from "./ambient.js";
import { nameId, spelling } from "./declaration.js";
import type { Heads } from "./heads.js";
import type { Links } from "./links.js";
import { Targets, type TypeTarget, type ValueBinding } from "./symbol.js";

function matched(syntax: Syntax, links: Links, heads: Heads, site: NodeId): AmbientMatch | null {
    const file: uint32 = syntax.unitOf(site);
    return links.ambient(syntax, heads, file, spelling(syntax, site));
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
    return match === null || is<Targets>(match) ? Finding.named(code, span, name, null) : ambientFinding(match, span, name);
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

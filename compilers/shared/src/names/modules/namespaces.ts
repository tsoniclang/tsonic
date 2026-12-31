import type { Id } from "../../base/identity/id.js";
import { issueBIND02, issueCODE06, issueLINK03, issueLINK06, issueLINK10 } from "../../diagnostics/codes.js";
import { Finding } from "../../diagnostics/finding.js";
import type { Reports } from "../../diagnostics/reports.js";
import { type borrow, is, type mut } from "../../platform/core.js";
import type { Span } from "../../source/span.js";
import type { SyntaxFile } from "../../syntax/events/file.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import type { Syntax } from "../../syntax/tree/tree.js";
import { type PointedName, spelling } from "../declarations/declaration.js";
import type { Heads } from "../bindings/heads.js";
import { type Links, MissingMember, unavailableNative } from "./links.js";
import type { Resolution } from "./resolution.js";
import {
    ConstantValue,
    NamespaceValue,
    NativeValue,
    type Targets,
    type TypeTarget,
    type ValueBinding,
} from "../declarations/symbol.js";

// A module name is found among the names of the file. No local name can hide it in the place of a type.
function namespaceNamed(
    syntax: Syntax,
    links: Links,
    heads: Heads,
    site: NodeId,
    space: string,
): NamespaceValue | null {
    const key = syntax.file(syntax.homeOf(site)).findName(space);
    const value = key === null ? null : links.value(heads, key, false);
    return is<NamespaceValue>(value) ? value : null;
}

// The names behind a point: `n.size`, `new n.File()`, `Grid<n.size>`. What a module does not give has a finding here.
export class BehindModule {
    private readonly syntax: borrow<Syntax, syntax>;
    private readonly links: borrow<Links, links>;
    private readonly heads: borrow<Heads, heads>;

    constructor(syntax: Syntax, links: Links, heads: Heads) {
        this.syntax = syntax;
        this.links = links;
        this.heads = heads;
    }

    private member(
        site: NodeId,
        module: Id<SyntaxFile>,
        name: string,
        span: Span,
        reports: mut<Reports>,
    ): Targets | null {
        const found = this.links.member(this.syntax, this.heads, module, name);
        if (!is<MissingMember>(found)) {
            return found;
        }
        const native = this.syntax.items.nativeExport(module.position, name);
        if (native !== null) {
            reports.report(unavailableNative(this.syntax, new NativeValue(native, module.position), span));
            return null;
        }
        const unit = this.syntax.file(module.position).parsed.unit();
        const left = this.syntax.items.left(unit.key(), name);
        if (left !== null) {
            reports.report(Finding.unavailable(issueLINK10, span, name, this.syntax.items.omission(left).reason));
            return null;
        }
        const hidden = found.hidden;
        const later = hidden === null && this.syntax.computed(site) && unit.described();
        reports.report(
            Finding.named(
                later ? issueCODE06 : issueLINK03,
                span,
                name,
                hidden === null ? null : this.syntax.span(hidden),
            ),
        );
        return null;
    }

    private found(
        site: NodeId,
        space: NamespaceValue,
        name: string,
        span: Span,
        reports: mut<Reports>,
    ): ValueBinding | null {
        const targets = this.member(site, space.module, name, span, reports);
        if (targets === null) {
            return null;
        }
        if (!space.typeOnly && is<NativeValue>(targets.value)) {
            reports.report(unavailableNative(this.syntax, targets.value, span));
            return null;
        }
        const value = space.typeOnly ? null : targets.value;
        if (value === null) {
            reports.report(Finding.named(issueLINK06, span, name, this.syntax.span(space.site)));
        }
        return value;
    }

    value(
        site: NodeId,
        space: NamespaceValue,
        name: NodeId,
        rows: mut<Resolution>,
        reports: mut<Reports>,
    ): ValueBinding | null {
        const value = this.found(site, space, spelling(this.syntax, name), this.syntax.span(name), reports);
        rows.behind(site, value);
        return value;
    }

    // `new n.File()`
    constructed(site: NodeId, written: PointedName, rows: mut<Resolution>, reports: mut<Reports>): ValueBinding | null {
        const space = this.space(site, written, reports);
        const value = space === null ? null : this.found(site, space, written.name, this.syntax.span(site), reports);
        rows.behind(site, value);
        return value;
    }

    private space(site: NodeId, written: PointedName, reports: mut<Reports>): NamespaceValue | null {
        const space = namespaceNamed(this.syntax, this.links, this.heads, site, written.space);
        if (space !== null) {
            return space;
        }
        const key = this.syntax.file(this.syntax.homeOf(site)).findName(written.space);
        if (key === null || !this.links.broken(key, false)) {
            reports.report(Finding.named(issueBIND02, this.syntax.span(site), written.space, null));
        }
        return null;
    }

    type(site: NodeId, written: PointedName, reports: mut<Reports>): Targets | null {
        const space = this.space(site, written, reports);
        return space === null ? null : this.member(site, space.module, written.name, this.syntax.span(site), reports);
    }

    // What the name of a type means. Nothing is reported.
    meaning(site: NodeId, written: PointedName): TypeTarget | null {
        const space = namespaceNamed(this.syntax, this.links, this.heads, site, written.space);
        const found = space === null ? null : this.links.member(this.syntax, this.heads, space.module, written.name);
        return found === null || is<MissingMember>(found) ? null : found.type;
    }

    // What stands before a further point: `n.Math` in `n.Math.PI`. Nothing is reported.
    passed(space: NamespaceValue, name: string): ValueBinding | null {
        const found = space.typeOnly ? null : this.links.member(this.syntax, this.heads, space.module, name);
        return found === null || is<MissingMember>(found) ? null : found.value;
    }

    // `Grid<n.size>`: a constant behind a module.
    constant(site: NodeId, written: PointedName): ConstantValue | null {
        const space = namespaceNamed(this.syntax, this.links, this.heads, site, written.space);
        if (space === null || space.typeOnly) {
            return null;
        }
        const found = this.links.member(this.syntax, this.heads, space.module, written.name);
        const value = found === null || is<MissingMember>(found) ? null : found.value;
        return is<ConstantValue>(value) ? value : null;
    }
}

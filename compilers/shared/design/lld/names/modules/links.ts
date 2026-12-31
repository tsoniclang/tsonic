/** [lld]
 * Enumerate resolved import groups by their first written link. Return the bound name site, explicit rename status and the already resolved type and value.
 * Data and work: Collect requests and resolve forwarding groups by component
 * Excludes: per-use lexical shadowing
 */

import { design } from "../../design.js";
import { Id } from "../../base/identity/id.js";
import type { Finding } from "../../diagnostics/finding.js";
import type { Span } from "../../source/span.js";
import type { Reports } from "../../diagnostics/reports.js";
import { type ImplicitlyCopyable, type mut, type owned, type uint32 } from "../../platform/core.js";
import type { SyntaxFile } from "../../syntax/events/file.js";
import type { NameId, NodeId } from "../../syntax/nodes/node.js";
import type { Syntax } from "../../syntax/tree/tree.js";
import { type AmbientMatch, Ambients, SlashBinding } from "../bindings/ambient.js";
import type { Closure } from "../bindings/closure.js";
import { type DeclarationId } from "../declarations/declaration.js";
import type { Heads } from "../bindings/heads.js";
import { type NativeValue, Targets, type TypeTarget, type ValueBinding } from "../declarations/symbol.js";

/** [lld]
 * Diagnose a native group at a source value use with LINK10. Look up
 * omissions by the defining module and published name, including after
 * forwarding. Without a reason state that no Tsonic form exists.
 * Only binds is allowed to select a native group directly.
 */
export function unavailableNative(syntax: Syntax, group: NativeValue, site: Span): Finding {
    design();
}

export class MissingMember implements ImplicitlyCopyable {
    readonly hidden: NodeId | null;
    constructor(hidden: NodeId | null) {
        design();
    }
}

export class ImportedName implements ImplicitlyCopyable {
    readonly local: NodeId;
    readonly renamed: boolean;
    readonly targets: Targets;

    constructor(local: NodeId, renamed: boolean, targets: Targets) {
        design();
    }
}

export class Links {
    private constructor(ambients: owned<Ambients>) {
        design();
    }

    static bind(syntax: Syntax, closure: Closure, heads: Heads, reports: mut<Reports>): Links | null {
        design();
    }

    slashCount(): uint32 {
        design();
    }
    slashAt(position: uint32): SlashBinding {
        design();
    }
    slash(owner: string): SlashBinding | null {
        design();
    }

    exportsFamily(first: DeclarationId): boolean {
        design();
    }

    broken(name: NameId, external: boolean): boolean {
        design();
    }

    member(syntax: Syntax, heads: Heads, source: Id<SyntaxFile>, name: string): Targets | MissingMember | null {
        design();
    }

    ambient(syntax: Syntax, heads: Heads, file: uint32, name: string, typeOnly: boolean): AmbientMatch | null {
        design();
    }

    describes(syntax: Syntax, file: uint32): boolean {
        design();
    }

    type(heads: Heads, name: NameId): TypeTarget | null {
        design();
    }

    importCount(): uint32 {
        design();
    }
    importAt(position: uint32): ImportedName {
        design();
    }

    importedValue(name: NameId): ValueBinding | null {
        design();
    }

    value(heads: Heads, name: NameId, external: boolean): ValueBinding | null {
        design();
    }

    exportedType(syntax: Syntax, heads: Heads, name: NameId): TypeTarget | null {
        design();
    }

    exportSite(syntax: Syntax, heads: Heads, name: NameId): NodeId | null {
        design();
    }

    exportValueSite(name: NameId): NodeId | null {
        design();
    }

    importedType(name: NameId): NodeId | null {
        design();
    }
}

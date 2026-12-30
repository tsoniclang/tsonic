/** [lld]
 * Data and work: Record declaration names, namespace heads and overload membership
 * Excludes: comparing signature domains
 * Introduce every label in a fresh constructor domain before resolving entries and the result
 * promise. Give each capture its own binder in the true arm, coalescing repeated names in one
 * pattern. The false arm returns to the enclosing scope.
 */

import { design } from "../../design.js";
import { type mut, type owned, type uint32 } from "../../platform/core.js";
import type { NameId, NodeId } from "../../syntax/nodes/node.js";
import type { Syntax } from "../../syntax/tree/tree.js";
import { type CoreCatalog } from "../declarations/core.js";
import { type DeclarationId } from "../declarations/declaration.js";
import { DeclaredType, Families, Targets, type SourceValue } from "../declarations/symbol.js";

export class Heads {
    readonly core: CoreCatalog;
    families: Families;

    constructor(syntax: Syntax, core: owned<CoreCatalog>) {
        design();
    }

    extend(this: mut<Heads>, count: uint32): void {
        design();
    }

    namedType(name: NameId): DeclaredType | null {
        design();
    }

    declareNamedType(this: mut<Heads>, name: NameId, binding: DeclaredType): DeclaredType | null {
        design();
    }

    language(name: string): Targets | null {
        design();
    }

    declare(this: mut<Heads>, syntax: Syntax, name: NameId, id: DeclarationId): DeclarationId | null {
        design();
    }

    close(this: mut<Heads>, syntax: Syntax): void {
        design();
    }

    value(name: NameId, external: boolean): SourceValue | null {
        design();
    }

    direct(syntax: Syntax, name: NameId, external: boolean): Targets {
        design();
    }

    definition(syntax: Syntax, name: NameId): NodeId | null {
        design();
    }
}

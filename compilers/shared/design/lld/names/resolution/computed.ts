/** [lld]
 * Owns: the names in such a text, and the names that it may not use
 * Must not: look into the function around
 */

import { design } from "../../design.js";
import type { Reports } from "../../diagnostics/reports.js";
import { type mut, type owned, type uint32 } from "../../platform/core.js";
import { type List } from "../../platform/list.js";
import type { ParsedFile } from "../../syntax/events/file.js";
import type { NodeList } from "../../syntax/nodes/node.js";
import { type DeclarationId } from "../declarations/declaration.js";
import type { Bindings } from "./scopes.js";

export class Surroundings {
    readonly home: uint32;
    readonly binders: NodeList;

    private constructor(home: uint32, binders: owned<NodeList>) {
        design();
    }

    static of(bindings: Bindings, owner: DeclarationId): Surroundings {
        design();
    }

    names(bindings: Bindings): List<string> {
        design();
    }

    append(
        bindings: mut<Bindings>,
        file: owned<ParsedFile>,
        types: uint32,
        reports: mut<Reports>,
    ): DeclarationId | null {
        design();
    }
}

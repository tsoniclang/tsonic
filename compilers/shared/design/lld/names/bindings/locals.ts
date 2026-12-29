/** [lld]
 * Data and work: Visible heads, shadow log, scope exit, and names that are declared twice in one region
 * Excludes: flow liveness
 */

import { design } from "../../design.js";
import type { Reports } from "../../diagnostics/reports.js";
import { type ImplicitlyCopyable, type mut, type uint32 } from "../../platform/core.js";
import type { NameId, NodeId } from "../../syntax/nodes/node.js";
import type { Syntax } from "../../syntax/tree/tree.js";
import { type DeclarationId } from "../declarations/declaration.js";
import type { Inputs } from "./inputs.js";

export function bodyOf(syntax: Syntax, definition: NodeId): NodeId | null {
    design();
}

export class Region implements ImplicitlyCopyable {
    readonly owner: DeclarationId;
    readonly root: NodeId;

    constructor(owner: DeclarationId, root: NodeId) {
        design();
    }
}

export class LexicalNames {
    constructor() {
        design();
    }

    leave(this: mut<LexicalNames>, position: uint32): void {
        design();
    }

    resolve(name: NameId): NodeId | null {
        design();
    }

    enter(
        this: mut<LexicalNames>,
        syntax: Syntax,
        inputs: Inputs,
        region: Region,
        block: NodeId,
        reports: mut<Reports>,
    ): boolean {
        design();
    }

    pattern(this: mut<LexicalNames>, syntax: Syntax, root: NodeId): void {
        design();
    }
}

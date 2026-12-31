/** [lld]
 * Reserve a conditional alias before reading the results of any alias.
 * Bind each capture once per pattern, after the owner's ordinary and hidden
 * inputs. A nested choice gets its own head over the enclosing parameters and
 * visible captures. Register the false spine in written order. Name and form
 * both arms before demanding either. Do not store a branch answer as evidence
 * at the declaration or on a sibling.
 */
import { design } from "../../design.js";
import { type mut } from "../../platform/core.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import type { Reports } from "../../diagnostics/reports.js";
import type { Types } from "../../types/formation/formation.js";
import { Kinds } from "../inputs/kinds.js";
import { Substitutions } from "../../types/relations/substitution.js";
import { Annotations } from "../inputs/type-syntax.js";
import { type DeclarationId } from "../../names/declarations/declaration.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import type { Syntax } from "../../syntax/tree/tree.js";
import type { uint32 } from "../../platform/core.js";

export function reserveAlias(
    bindings: Bindings,
    owner: DeclarationId,
    types: mut<Types>,
    annotations: mut<Annotations>,
): void {
    design();
}

export class Choices {
    constructor(owner: DeclarationId, width: uint32) {
        design();
    }

    prepare(
        this: mut<Choices>,
        syntax: Syntax,
        root: NodeId,
        types: mut<Types>,
        annotations: mut<Annotations>,
        kinds: mut<Kinds>,
    ): void {
        design();
    }

    finish(
        syntax: Syntax,
        types: mut<Types>,
        annotations: Annotations,
        substitutions: mut<Substitutions>,
        reports: mut<Reports>,
    ): boolean {
        design();
    }
}

/** [lld]
 * Owns: a name with a point that leads to a constant of a class, in an expression and in the place of a type, and
 *   FIELD02 for it
 * Excludes: values
 */

import { design } from "../../design.js";
import { type Inputs } from "../bindings/inputs.js";
import type { LexicalNames } from "../bindings/locals.js";
import type { Reports } from "../../diagnostics/reports.js";
import { type mut } from "../../platform/core.js";
import type { NodeId, Node } from "../../syntax/nodes/node.js";
import type { Syntax } from "../../syntax/tree/tree.js";
import { type DeclarationId, type PointedName } from "../declarations/declaration.js";
import type { Links } from "../modules/links.js";
import type { Declarations } from "../bindings/members.js";
import { ConstantValue } from "../declarations/symbol.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import { IdList } from "../../base/identity/list.js";
import type { Resolution } from "../modules/resolution.js";

export class ClassConstants {
    constructor(syntax: Syntax, links: Links, declared: Declarations) {
        design();
    }

    input(inputs: mut<Inputs>, locals: LexicalNames, written: PointedName, site: NodeId, binder: NodeId | null): void {
        design();
    }

    named(owner: DeclarationId, label: string): ConstantValue | null {
        design();
    }

    written(site: NodeId, written: PointedName): ConstantValue | null {
        design();
    }

    missing(site: NodeId, written: PointedName, reports: mut<Reports>): boolean {
        design();
    }

    accessible(user: DeclarationId, value: ConstantValue, name: NodeId, reports: mut<Reports>): boolean {
        design();
    }
}

export class Associations {
    dependent: PairIndex;
    uses: IdList<Node>;

    constructor() {
        design();
    }

    collect(
        this: mut<Associations>,
        tree: Syntax,
        declared: Declarations,
        rows: mut<Resolution>,
        reports: mut<Reports>,
    ): boolean {
        design();
    }

    noOwner(tree: Syntax, site: NodeId, constant: DeclarationId, reports: mut<Reports>): void {
        design();
    }
}

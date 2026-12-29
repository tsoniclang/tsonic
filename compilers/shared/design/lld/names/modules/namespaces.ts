/** [lld]
 * Owns: `import * as`: names behind a point, and what is wrong with one that the module does not give
 * Excludes: a value for a module
 */

import { design } from "../../design.js";
import type { Reports } from "../../diagnostics/reports.js";
import { type mut } from "../../platform/core.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import type { Syntax } from "../../syntax/tree/tree.js";
import { type PointedName } from "../declarations/declaration.js";
import type { Heads } from "../bindings/heads.js";
import { type Links } from "./links.js";
import type { Resolution } from "./resolution.js";
import {
    ConstantValue,
    NamespaceValue,
    type Targets,
    type TypeTarget,
    type ValueBinding,
} from "../declarations/symbol.js";

export function namespaceNamed(
    syntax: Syntax,
    links: Links,
    heads: Heads,
    site: NodeId,
    space: string,
): NamespaceValue | null {
    design();
}

export class BehindModule {
    constructor(syntax: Syntax, links: Links, heads: Heads) {
        design();
    }

    value(
        site: NodeId,
        space: NamespaceValue,
        name: NodeId,
        rows: mut<Resolution>,
        reports: mut<Reports>,
    ): ValueBinding | null {
        design();
    }

    constructed(site: NodeId, written: PointedName, rows: mut<Resolution>, reports: mut<Reports>): ValueBinding | null {
        design();
    }

    type(site: NodeId, written: PointedName, reports: mut<Reports>): Targets | null {
        design();
    }

    meaning(site: NodeId, written: PointedName): TypeTarget | null {
        design();
    }

    passed(space: NamespaceValue, name: string): ValueBinding | null {
        design();
    }

    constant(site: NodeId, written: PointedName): ConstantValue | null {
        design();
    }
}

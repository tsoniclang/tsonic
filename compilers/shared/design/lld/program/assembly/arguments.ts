/** [lld]
 * Owns: scalar and text arguments of attributes, including named ones
 * Leaves to others: target constructors
 */

import { design } from "../../design.js";
import type { Reports } from "../../diagnostics/reports.js";
import { type Family } from "../../names/declarations/symbol.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import { type owned, type mut, type uint32 } from "../../platform/core.js";
import { type List } from "../../platform/list.js";
import { type AttributePlace } from "../../source/facts.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import { Kind } from "../../types/domains/domains.js";
import { Scalar } from "../../types/domains/value.js";
import { AttributeArgument } from "../rows/attributes.js";
import type { ProgramRows } from "../rows/program.js";

type Value = string | Scalar;

export class Match {
    readonly id: string;
    readonly repeatable: boolean;
    supplied: List<AttributeArgument>;
    cost: uint32;

    constructor(id: owned<string>, repeatable: boolean) {
        design();
    }

    add(this: mut<Match>, name: string, site: NodeId, value: Value): boolean {
        design();
    }
}

export class Arguments {
    constructor(bindings: Bindings, rows: ProgramRows) {
        design();
    }

    value(node: NodeId, kind: Kind): Value | null {
        design();
    }

    choose(use: NodeId, place: AttributePlace, family: Family, reports: mut<Reports>): Match | null {
        design();
    }
}

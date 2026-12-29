/** [lld]
 * Owns: which parameters are `ast` parameters, and from a position in the signature to the written parameter and back
 * Must not: know a type
 */

import { design } from "../../design.js";
import { type mut, type uint32 } from "../../platform/core.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import type { Syntax } from "../../syntax/tree/tree.js";
import { ParameterValue, QuotedValue } from "../declarations/symbol.js";

export function modeName(syntax: Syntax, parameter: NodeId): NodeId | null {
    design();
}

export function takesQuotes(syntax: Syntax, definition: NodeId): boolean {
    design();
}

export class QuotedInputs {
    constructor() {
        design();
    }

    mark(this: mut<QuotedInputs>, definition: NodeId, parameter: NodeId): void {
        design();
    }

    none(): boolean {
        design();
    }

    count(definition: NodeId): uint32 {
        design();
    }

    position(parameter: NodeId): uint32 | null {
        design();
    }

    written(syntax: Syntax, definition: NodeId, position: uint32, quoted: boolean): uint32 {
        design();
    }

    value(syntax: Syntax, definition: NodeId, slot: uint32): ParameterValue | QuotedValue {
        design();
    }

    signed(syntax: Syntax, definition: NodeId, slot: uint32): uint32 {
        design();
    }
}

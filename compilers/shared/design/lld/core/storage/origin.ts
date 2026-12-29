/** [lld]
 * Owns: Syntax site and role, with the source expression for a pattern bound, projected to module offsets at
 *   publication
 * Excludes: diagnostics
 */

import { design } from "../../design.js";
import { type ImplicitlyCopyable, type uint32 } from "../../platform/core.js";
import type { NodeId } from "../../syntax/nodes/node.js";

class OriginRole implements ImplicitlyCopyable {
    readonly label: string;

    constructor(label: string) {
        this.label = label;
    }
    same(other: OriginRole): boolean {
        design();
    }
}

export type { OriginRole };

export const roleAcknowledged = new OriginRole("acknowledged native call");
export const roleWritten = new OriginRole("written");
export const roleTransfer = new OriginRole("explicit transfer");
export const roleImplicitCopy = new OriginRole("implicit copy");
export const roleTemporary = new OriginRole("temporary");
export const roleArgument = new OriginRole("argument");
export const roleReceiver = new OriginRole("receiver");
export const roleResult = new OriginRole("result");
export const roleClosing = new OriginRole("closing brace");
export const roleCondition = new OriginRole("condition");
export const roleOmitted = new OriginRole("inputs left out");
export const roleSuspension = new OriginRole("suspension");

class Pattern implements ImplicitlyCopyable {
    readonly source: NodeId;
    constructor(source: NodeId) {
        design();
    }
}

export function patternOrigin(node: NodeId, source: NodeId): Origin {
    design();
}

export class Origin implements ImplicitlyCopyable {
    readonly node: NodeId;
    readonly role: OriginRole;

    readonly patternSource: NodeId | null;

    constructor(node: NodeId, role: OriginRole | Pattern) {
        design();
    }

    start(first: uint32, end: uint32): uint32 {
        design();
    }
}

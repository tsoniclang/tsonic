import { type ImplicitlyCopyable, is, type uint32 } from "../../platform/core.js";
import type { NodeId } from "../../syntax/nodes/node.js";

// What the operation does for the syntax it comes from.
class OriginRole implements ImplicitlyCopyable {
    readonly label: string;

    constructor(label: string) {
        this.label = label;
    }
    same(other: OriginRole): boolean {
        return this.label === other.label;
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
// The inputs that an arrow does not write. The node is the arrow.
export const roleOmitted = new OriginRole("inputs left out");
// The `*` of a generator.
export const roleSuspension = new OriginRole("suspension");

// A pattern bound reports both the pattern and the expression it decomposes.
class Pattern implements ImplicitlyCopyable {
    readonly source: NodeId;
    constructor(source: NodeId) {
        this.source = source;
    }
}

export function patternOrigin(node: NodeId, source: NodeId): Origin {
    return new Origin(node, new Pattern(source));
}

export class Origin implements ImplicitlyCopyable {
    readonly node: NodeId;
    readonly role: OriginRole;

    readonly patternSource: NodeId | null;

    constructor(node: NodeId, role: OriginRole | Pattern) {
        this.node = node;
        this.role = is<Pattern>(role) ? roleWritten : role;
        this.patternSource = is<Pattern>(role) ? role.source : null;
    }

    start(first: uint32, end: uint32): uint32 {
        return this.role.same(roleClosing) ? end - 1 : first;
    }
}

import type { ImplicitlyCopyable, uint32 } from "../platform/core.js";
import type { NodeId } from "./node.js";

export class ExternalSlot implements ImplicitlyCopyable {
    readonly definition: NodeId;
    readonly position: uint32;

    constructor(definition: NodeId, position: uint32) {
        this.definition = definition;
        this.position = position;
    }
}

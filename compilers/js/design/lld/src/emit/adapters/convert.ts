import { design } from "../../../design.js";
import type { TypeId } from "@types/rows/type-rows";
import { type ImplicitlyCopyable, type mut, type uint32 } from "@platform/core";
import type { Block } from "../../tree/block.js";
import type { Closed } from "../frame/closed.js";
import { type ExpressionId } from "../frame/expression.js";
import type { Link } from "../frame/link.js";

export class Passage implements ImplicitlyCopyable {
    readonly at: uint32;
    readonly type: TypeId;
    readonly taking: boolean;

    constructor(at: uint32, type: TypeId, taking: boolean) {
        design();
    }
}

/** [lld] Use the formal conversion and its own selected callback and executor obligations. Convert fixed half values between Float16Array and ordinary arrays. */
export function converted(link: mut<Link>, types: Closed, way: Passage, value: ExpressionId): ExpressionId {
    design();
}

export function answered(link: mut<Link>, types: Closed, way: Passage, call: ExpressionId): Block {
    design();
}

export function protect(link: mut<Link>, body: Block): Block {
    design();
}

export function guarded(link: mut<Link>, types: Closed, way: Passage, call: ExpressionId): Block {
    design();
}

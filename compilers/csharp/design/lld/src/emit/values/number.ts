import { design } from "../../../design.js";
import type { Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import type { Scalar, Negate, Cast } from "@core/bodies/expressions";
import type { NumericOperation } from "@types/domains/operators";
import type { Use } from "@program/targets/control/events";

/** [lld] Apply the selected scalar operation, width and checked fault. */
export function binaryNumber(
    frame: mut<Frame>,
    source: Source,
    node: Scalar<Use>,
    left: uint32,
    right: uint32 | null,
): uint32 {
    design();
}

/** [lld] Normalize the one unary operand at its own width. */
export function unaryNumber(frame: mut<Frame>, source: Source, node: Negate<Use>, value: uint32): uint32 {
    design();
}

/** [lld] Use the selected numeric conversion and its original range or finite check. */
export function conversion(frame: mut<Frame>, source: Source, node: Cast<Use>, value: uint32): uint32 {
    design();
}

/** [lld] Choose one scalar operator for expressions and updating stores. */
export function operation(frame: mut<Frame>, row: NumericOperation, left: uint32, right: uint32 | null): uint32 {
    design();
}

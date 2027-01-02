import { design } from "../../../design.js";
import type { Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import type { Scalar, Negate, Cast, Compare } from "@core/bodies/expressions";
import type { NumericOperation } from "@types/domains/operators";
import type { Use } from "@program/targets/control/events";

/** [lld] Build the selected comparison from two already evaluated operands. Use Object.ReferenceEquals for directly stored CLR handles. Use the same comparison for assembly handles stored as object. An Owner compares the identity it contains. Keep text and floating point distinctions. */
export function comparison(frame: mut<Frame>, source: Source, node: Compare<Use>, left: uint32, right: uint32): uint32 {
    design();
}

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

/** [lld] Use the selected numeric conversion and its original range or finite check.
 * The IntegerModulo cast needs modular syntax. Keep ordinary arithmetic in its input
 * outside that scope. */
export function conversion(frame: mut<Frame>, source: Source, node: Cast<Use>, value: uint32): uint32 {
    design();
}

/** [lld] Choose one scalar operator for expressions and updating stores.
 * Target leaves the C# overflow context unchanged, including on a required narrowing.
 * Mark explicit wrapping sums, differences, products and negations modular. For unsigned
 * negation use typed zero minus the single operand where necessary. Keep integer division,
 * remainder and shifts on their existing checked paths. Choose Power for a Target integer,
 * WrappingPower for a wrapping integer and Pow for floating operands. Capture any nested
 * ordinary arithmetic outside a modular scope at its evaluation point. Preserve the old
 * observation of an update, earlier operands and failure exits. Never widen the scope to
 * save a temporary. */
export function operation(frame: mut<Frame>, row: NumericOperation, left: uint32, right: uint32 | null): uint32 {
    design();
}

/** [lld] The native operator of an operation, or null when it needs a method: power, shifts, and division of whole numbers. */
export function arithmetic(row: NumericOperation): string | null {
    design();
}

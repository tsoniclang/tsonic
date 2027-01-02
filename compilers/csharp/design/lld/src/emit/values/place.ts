import { design } from "../../design.js";
import type { TypeId } from "@types/rows/type-rows";
import { SharedField } from "@core/bodies/expressions";
import type { Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import type { Component } from "@program/targets/control/events";

/** [lld] Append one native member, selected arm, dereference or already checked index to the prepared receiver. Type a saved index from its own binding or literal before restoring the element type. The caller owns path order and backing. Use fieldAt and fieldStorage from the actual containing type. A following dereference of a stored field must follow the concrete cell payload or the ordinary loan Value, including on a retained path. */
export function projection(
    frame: mut<Frame>,
    source: Source,
    part: Component,
    receiver: uint32,
    owner: TypeId,
): uint32 {
    design();
}

/** [lld] Follow the typed owner for an indirect receiver before selecting the native field. */
export function fieldOf(frame: mut<Frame>, receiver: uint32, position: uint32): uint32 {
    design();
}

/** [lld] Read scalar bits or the actual arm of a sum descriptor. An absent arm has no payload address. Preserve receiver evaluation. For a proven native nullable, read a reference directly or extract the present struct by value. */
export function armOf(frame: mut<Frame>, source: Source, receiver: uint32, arm: TypeId): uint32 {
    design();
}

/** [lld] One projection for expressions and saved paths. Use SharedField.members to select each physical field by its declared position on the appropriate union arm. Preserve the field address of a physical union for writes. A loan descriptor already carries the payload address, so keep that descriptor by value, including through a read-only receiver. Evaluate the receiver once. */
export function sharedField(
    frame: mut<Frame>,
    source: Source,
    receiver: uint32,
    part: SharedField,
    owner: TypeId,
): uint32 {
    design();
}

/** [lld] The stored loan of a place without a captured variable (HLD 03, "The place of a loan"). Follow field accesses and marked projection steps to their owner using the receiver type and index operand. Do not parse text. Return the owner's own loan for its whole place, Loan.Field for a part of a loan, Loan.From for a part behind a handle and Loan.Index where one index is not a constant. Return null for a choice, a second index or an owner that is a plain value. */
/** [lld] A whole cell field passes its existing cell to Loan.Of. Preserve ordinary static projections for all other parts. */
/** [lld] Use ordinaryLoan for an existing borrowed cell, also at the root of a field or index projection. A stable owned field supplies its physical cell directly. */
/** [lld] Promote an earlier confined projection to its descriptor at the declaration when a nested field must be retained. A projection never captures a CLR ref local or reevaluates an owner. */
/** [lld] Treat the native block element operation as an indexed place. For a retained use choose its descriptor at the original selection, including a ref declaration later projected to a field. Preserve the block and index operands and their order. Pass a uint selector through unchanged and convert only a different width or sign. */
export function partLoan(frame: mut<Frame>, place: uint32): uint32 | null {
    design();
}

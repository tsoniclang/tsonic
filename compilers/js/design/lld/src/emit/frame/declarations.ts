import { design } from "../../../design.js";
import type { BindingRef } from "@core/bodies/structure";
import { type mut } from "@platform/core";
import type { Frame } from "./frame.js";
import type { Stored } from "./address.js";
import { type ExpressionId } from "./expression.js";
import type { Source } from "./source.js";

/** [lld] Declare a selected home and store a supplied value at its original event. */
/** [lld] Install an acquired value, cell or base and key pair into its chosen home. A direct reference already supplied by this exact home needs no second declaration. Compare only identities issued by Homes. A home without a name of the author that is not settled is marked with Tree.declareOnce. */
export function declare(frame: mut<Frame>, source: Source, id: BindingRef, input: Stored | null): void {
    design();
}

/** [lld] Assign the selected value, cell or pair to one save slot. A pending exit needs routine scope, an arm save needs the surrounding expression scope. */
export function storeSlot(
    frame: mut<Frame>,
    source: Source,
    id: BindingRef,
    input: Stored,
    throughExit: boolean,
): void {
    design();
}

/** [lld] The object that every way out of a constructor returns. Null where the native constructor returns `this` itself. */
export function constructed(frame: Frame, source: Source): ExpressionId | null {
    design();
}

import { design } from "../../design.js";
import type { Frame } from "../frame/frame.js";
import type { Type } from "../../tree/type.js";

export function copied(frame: mut<Frame>, type: Type, value: uint32): uint32 {
    design();
}

export function comparedValue(frame: Frame, value: uint32): uint32 {
    design();
}

export function fresh(frame: Frame, value: uint32): boolean {
    design();
}

/** [lld]
 * The three operations of a stored value. A closed storage type has methods of its own: place.Take(),
 * place.Copy(), place.End(). A value of a parameter type goes through Transfer.Take(ref place),
 * KItems.Copy(place) and KItems.End(ref place). No other file writes one of them.
 */
export function taken(frame: mut<Frame>, type: Type, value: uint32): uint32 {
    design();
}

export function ended(frame: mut<Frame>, type: Type, value: uint32): uint32 {
    design();
}

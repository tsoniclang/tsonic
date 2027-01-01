/** [lld] Supply the reassembled object with the native form of its declared root. */
/** [lld] A direct move splits nested parents before a choice, and a branch-local move can split when the opposite branch needed the whole. Refresh live homes after whole replacement. Where a later whole use prevents a split, a possibly empty optional can exchange with an empty shell. Never open a record with an end hook. */
/** [lld] Never split an owner with a whole end hook. Bind all siblings before any possibly failing operation. Use the field homes for the selected cleanup in its original order, even when a sibling has been refilled. */
/** [lld] Consult the same selected order at the split and at the first whole use. */
/** [lld]
 * Owns: Taking a record apart before one of its fields leaves for good, and the variables of the fields that are there on some ways only.
 * Excludes: The place of the split, which `selection/splits` decides, and pattern declarations.
 * A consuming receiver with independently guarded fields can also be unpacked. After its last whole use the plan ends the fields separately.
 */

import { design } from "../../../design.js";
import type { mut } from "@platform/core";
import type { TypeId } from "@types/rows/type-rows";
import type { Location } from "@program/targets/control/events";
import type { ExpressionId } from "../frame/expression.js";
import type { BindingRef, StatementRef } from "@core/bodies/structure";
import type { Frame } from "../frame/frame.js";
import type { Reading } from "../frame/source.js";

/** [lld] Move a possibly absent optional from an owner that must stay whole. A null result leaves native place selection unchanged. */
export function leaveEmpty(
    reading: Reading,
    frame: mut<Frame>,
    place: Location,
    value: ExpressionId,
): ExpressionId | null {
    design();
}

/** [lld] Restore all split homes from the whole replacement just assigned to the original variable. */
export function refreshParts(reading: Reading, frame: mut<Frame>, place: Location | null): void {
    design();
}

/** [lld] Resolve a checked permanent transfer from a named or freshly saved record, splitting each nested field only as needed. Return its actual final home, or null for an unsplit place. */
export function splitPath(reading: Reading, frame: mut<Frame>, place: Location): ExpressionId | null {
    design();
}

/** [lld] Use bindParts to emit the consuming call for each record of this statement that Mojo follows, that has the consuming method and no planned whole release, and that is still whole. Give each field to the frame. A field with a flag gets a Keep. */
export function splitRecords(reading: Reading, frame: mut<Frame>, statement: StatementRef): void {
    design();
}

/** [lld] Call once at the start of a routine. For the object of a constructor with a flag on one of its parts, declare a Keep for each field and give the places to the frame. Do nothing when the object has a whole use without a known statement before which it is whole, when a field is a loan or packed, or on a device. */
export function openParts(reading: Reading, frame: mut<Frame>): void {
    design();
}

/** [lld] The Keep of the field that this place names, or null. Stores fill it instead of an assignment. */
export function partHome(frame: Frame, place: Location | null): ExpressionId | null {
    design();
}

/** [lld] The object made from the Keeps of all its fields, for its planned end when the constructor fails. Null for a place without such parts. */
export function wholeParts(frame: mut<Frame>, type: TypeId, place: Location): ExpressionId | null {
    design();
}

/** [lld] Call where a constructor ends normally. splitRecords calls it before the statement `Order.whenWhole`. Move each Keep into the field of `self`. */
export function joinParts(reading: Reading, frame: mut<Frame>): void {
    design();
}

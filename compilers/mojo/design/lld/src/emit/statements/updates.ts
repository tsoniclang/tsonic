/** [lld] Use the final native representatives for stored and interface loans. An input kept by one member preserves the same backing and calling convention for the whole family. */
/** [lld] A successful assignment of a whole split record refreshes its field homes before control passes to the next statement. */
/** [lld] For a direct update without packing, snapshot the old value before a right side that can change it. A scalar expression built from literals and reads alone has no write, call or suspension. A saved scalar can refer to its original register only when the register is a private local unreachable through an address, loan, capture, frame or external storage and the save needs no backing. Otherwise snapshot the old value. */
/** [lld]
 * Owns: Destructuring, pattern checks, stores, updates and splits as statements.
 * Excludes: The installation of a value in its place, which stores.ts owns.
 */

import { design } from "../../../design.js";
import type { StatementRef } from "@core/bodies/structure";
import { Destructure, PatternCheck, Store, Update, Split } from "@core/bodies/statements";
import type { Use } from "@program/targets/control/events";
import type { Frame } from "../frame/frame.js";
import { type mut, is } from "@platform/core";
import type { Reading } from "../frame/source.js";
import { bindParts, splitOwner, replace, storeInput } from "./stores.js";
import { checkedOperation, checkSplit } from "./exits.js";
import { complete } from "../cleanup/entries.js";
import { decide } from "../frame/signals.js";
import { If } from "../../tree/statement.js";
import { counted } from "../adapters/view.js";
import { arithmetic } from "../values/number.js";

/** [lld] Evaluate the subject once and take the indicated fields in order through bindParts. Bind a supplied count with counted so the native length uses the language width. Preserve selectors, rest, holes, acquisition events and completion. Use tailof for the owned suffix from an array or list view. A split through a loan keeps its span. A rest owner is a separate list. For a moved list with a skipped home, move optional prefix items and remaining ranges into their selected homes with splitOwner. Omit the ordinary indexed read for those positions. */
export function writeDestructure(reading: Reading, frame: mut<Frame>, id: StatementRef, node: Destructure<Use>): void {
    design();
}

/** [lld] A staged nullable element with the same delivery type already has the right representation. Preserve a present null. Only project an actual narrower type. Evaluate the stored limit at this point between defaults and acquisitions. Check the fixed zero-based index at check before any following part. When delivery is present, transfer delivery.staged to delivery.binding only after a successful check. Apply delivery.acquire after initialization. A failed check leaves the authored binding vacant. Route a failing bounds check through checkedOperation before acquiring the delivery. */
export function writePatternCheck(
    reading: Reading,
    frame: mut<Frame>,
    id: StatementRef,
    node: PatternCheck<Use>,
): void {
    design();
}

/** [lld] A native local and a direct field of self need no loan temporary to preserve the place of a compound store. Record the replacement signal of an install performed by in-place growth before completing its install event. A stopped right operand, even inside a typed prefix, ends the taken evaluation without replacement or installation. Select the place once. If condition exists, observe old and decide presence or truth. Only the when arm visits value, replace and install. When previous is present select the destination once, store the copy or loan in previous.saved according to its mode and complete previous.old before evaluating the replacement. Use the same native place for final installation. For a conditional replacement, account for StoreCondition.decision on the old-value test. Only the selected arm runs the right side. Prepare the delivered value with storeInput in both the unconditional and conditional paths. Use the declared type of the selected destination expression. A new Node stored into Node | string | null needs the owning sum constructor even if the old Node was just moved into the new one. Preserve a packed address across a previous-value read or conditional store. Save only the logical old value. */
export function writeStore(reading: Reading, frame: mut<Frame>, id: StatementRef, node: Store<Use>): void {
    design();
}

/** [lld] Select and check the destination once, observe old before right and compute with operation. Use the same replacement and installation path as Store. Use a direct binding or simple field for a single native update. Name a place only for repeated access or an effectful projection. Use the selected saved binding across suspension. A direct read or literal on the right can be the right operand of native arithmetic. Save the old numeric observation before any effectful right side. Evaluate the arithmetic failure at compute with checkedOperation before committing the new value. Preserve a packed address through computation. A compound update loads the old value once before the right operand. */
export function writeUpdate(reading: Reading, frame: mut<Frame>, id: StatementRef, node: Update<Use>): void {
    design();
}

/** [lld] Evaluate source then boundary once. Pass both to checkSplit before constructing either half. Issue both typed spans with the given mode, access interval and disjoint extent. Save a slice descriptor by value. Only a collection place takes a native ref. */
export function writeSplit(reading: Reading, frame: mut<Frame>, id: StatementRef, node: Split<Use>): void {
    design();
}

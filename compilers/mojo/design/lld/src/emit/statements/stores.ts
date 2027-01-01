/** [lld] Take the address of a stored mutable formal at its actual origin, independently of any other input bound to a writable origin. A field can also appear under an immutable reborrow of the same record. */
/** [lld] Reuse an owned save supplied as the source of the installation when the delivered value is that exact save. Leave a selected Keep occupied until installation. Preserve separate evaluation of conversions, updates and computed right sides. */
/** [lld]
 * Owns: Installing into a prepared place or pattern and consuming the replaced storage.
 * Data and work: Use the known in-bounds element directly for a fixed array pattern. Dynamic positions can be
 *   absent and use the optional operation.
 * Excludes: Duplicating installation on an ordinary continuation.
 * After a native move out of a field Mojo follows, use ordinary assignment to initialize it again. Only a vacancy hidden from Mojo needs an initializing pointer write.
 */

import { design } from "../../../design.js";
import type { Destructure, Store, Update } from "@core/bodies/statements";
import type { BindingRef } from "@core/bodies/structure";
import type { mut } from "@platform/core";
import type { Use } from "@program/targets/control/events";
import type { TypeId } from "@types/rows/type-rows";
import type { ExpressionId } from "../frame/expression.js";
import type { Frame } from "../frame/frame.js";
import type { Reading } from "../frame/source.js";

/** [lld] Read Outcomes.replacement at the replace event. Materialize a nontrivial incoming owner before the old end. Bind the supplied indirect destination for the duration of the replacement. Enter its local plan with the prepared operands, or write directly at installation when absent. Return true if the entry owns installation. A null InstallValue.source is the computed operand itself. Evaluate that operand into a single temporary before entering the old end. Both outcomes use the same saved replacement. Read node.replace. With no replacement, install a direct store of a whole owned local in its Keep with fill. A direct Read of the owned binding still names this home when the incoming operand waited and the old value is dead. The first store cannot ask an empty home for at(). A projected, captured cell, updated or conditional target still denotes the evaluated place. Never redirect a projected or indirect saved place. The entry owns a planned installation. Inside a native finalizer use the groups at the replace event. Select with inGroup, then run only that representative's plan on the prepared values. A branch without a plan completes its installation locally. The final branch covers all remaining selected entries. */
export function replace(
    reading: Reading,
    frame: mut<Frame>,
    node: Store<Use> | Update<Use>,
    place: ExpressionId,
    value: ExpressionId,
): boolean {
    design();
}

/** [lld] Install for the active row. The caller controls the selector and completes a direct installation. Record replacement at the actual installation plan. Stage a computed right side before any intervening end, flag change, branch or failure region. For an immediate install with no saved input the native assignment itself is the delivery. In reading 1 total = total + x needs no temporary. In File the constructor input currently names a selected save. In work the copied read has a selected whole backing. Preserve a required backing across the call, and otherwise leave the value in place when Mojo can pass it directly. An owned saved input is moved out of its name in every case, also when Mojo ends its type by itself. Only a type with a planned release needs a name first. An owned computed operand that was staged is moved out of its temporary. Use assignment for a fresh field or a field visibly moved out in Mojo. Use fillplace for a previously written field vacated outside native move tracking. Apply the same test to planned and immediate stores. An explicit end still records its own vacancy. Carry a planned optional type until the path consumes the old representation. Stage direct input before any such end. */
function replaceAt(
    reading: Reading,
    frame: mut<Frame>,
    node: Store<Use> | Update<Use>,
    place: ExpressionId,
    value: ExpressionId,
): boolean {
    design();
}

/** [lld] Move selected items from the owned collection with takeelement. Group adjacent holes using the supplied positions. Route holes and an unbound suffix to skippedfrom, or holes alone to skippedof when the suffix has a rest binding. Transfer rest with tailof. Consume the empty list or array storage only after each original slot has moved once. */
export function splitOwner(
    reading: Reading,
    frame: mut<Frame>,
    node: Destructure<Use>,
    owner: ExpressionId,
    skipped: BindingRef,
): void {
    design();
}

/** [lld] Adapt the observed operand once at the store boundary. Apply typedInput to its deliveredType and the type of Store.place.expression with the selected Store.value.mode. Use the destination representation for holding. Do this only inside the reached arm and before any replacement work. */
export function storeInput(reading: Reading, frame: mut<Frame>, node: Store<Use>, value: ExpressionId): ExpressionId {
    design();
}

/** [lld] The source keeps a part that is not moved out of it, so an owned binding gets a copy. A scalar and a packed value are read directly. */
function copiedPart(frame: mut<Frame>, type: TypeId, value: ExpressionId): ExpressionId {
    design();
}

/** [lld] `const { handle, count } = move(row)`: save every part from its own name, complete its acquire, and leave nothing of the object. */
function bindOwnedParts(reading: Reading, frame: mut<Frame>, node: Destructure<Use>, object: ExpressionId): void {
    design();
}

/** [lld] Bind each selected part in order. An owned record goes through `ownedParts` once, each part is saved from its value, and `leaveParts` follows the last one. Every other subject stays whole. When Destructure.count is present, stage a positional element with maybeValue under index < count so the subscript is lazy. Keep absence distinct from a present null by leaving checks and defaults at their own later points. Preserve field, selector, rest and hole order and each acquire. */
export function bindParts(reading: Reading, frame: mut<Frame>, node: Destructure<Use>, base: ExpressionId): void {
    design();
}

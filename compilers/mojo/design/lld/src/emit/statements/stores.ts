/** [lld]
 * Owns: Installing into a prepared place or pattern and consuming the replaced storage.
 * Excludes: Duplicating installation on an ordinary continuation.
 */

import type { Destructure, Store, Update } from "@core/bodies/statements";
import type { TypeId } from "@types/rows/type-rows";
import type { BindingRef } from "@core/bodies/structure";
import type { Use } from "@program/targets/control/events";
import type { ImplicitlyCopyable, uint32, mut } from "@platform/core";
import type { Reading } from "../frame/source.js";
import { design } from "../../../design.js";
import type { Frame } from "../frame/frame.js";
import type { ExpressionId } from "../frame/expression.js";
import type { Entry, InstallValue } from "@program/targets/control/cleanup";

/** [lld] Own the prepared operands of one replacement across both successful and failing ends. The destination determines how to install. A native variable or direct field has Mojo initialization tracking, including an out receiver during construction. A take through a pointer or another untracked projection instead requires fillplace. Never decide this from the incoming type. Nested cleanup gets its own installation. `old` is the type of an old value that no step of the plan has ended. */
export class Installation implements ImplicitlyCopyable {
    readonly place: ExpressionId;
    readonly value: ExpressionId;
    readonly pointer: uint32 | null;
    readonly empty: boolean;
    readonly old: TypeId | null;
    constructor(place: ExpressionId, value: ExpressionId, pointer: uint32 | null, empty: boolean, old: TypeId | null) {
        this.place = place;
        this.value = value;
        this.pointer = pointer;
        this.empty = empty;
        this.old = old;
    }
}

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

/** [lld] Use the two evaluated native operands held for this entry. Move the supplied source into the selected destination at work.at even on the residual failed-end path. Consume this duty once. Use native assignment to initialize or reinitialize a tracked place. For a whole owned destination wrapped in Keep, use fill even after an end emptied the home with take. Use fillplace only for a vacant indirect place. */
export function install(
    reading: Reading,
    frame: mut<Frame>,
    work: InstallValue,
    installation: Installation | null,
): void {
    design();
}

/** [lld] Install for the active row. The caller controls the selector and completes a direct installation. Record replacement at the actual installation plan. Stage a computed right side before any intervening end, flag change, branch or failure region. For an immediate install with no saved input the native assignment itself is the delivery. In reading 1 total = total + x needs no temporary. In File the constructor input currently names a selected save. In work the copied read has a selected whole backing. Preserve a required backing across the call, and otherwise leave the value in place when Mojo can pass it directly. An owned saved input is moved out of its name in every case, also when Mojo ends its type by itself. Only a type with a planned release needs a name first. An owned computed operand that was staged is moved out of its temporary. A field whose old value has nothing to end but was written before gets its new value with fillplace, because an assignment of Mojo would end the old one. */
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

/** [lld] True only for an entry starting with its own unguarded Install and no samples, changes or failure handler before that installation. Inspect the first selected action only. */
function immediateInstall(reading: Reading, entry: Entry): boolean {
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

/** [lld] Write a selected ordinary or packed place. A source constructor and later whole-field stores construct the physical wrapper. A partial store uses updatePart with its original root, selected offset and logical type retained on PackedValue. */
function assignPlace(frame: mut<Frame>, place: ExpressionId, value: ExpressionId): void {
    design();
}

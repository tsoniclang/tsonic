/** [lld]
 * Owns: Ordered words for each selected expression, binding and synthetic value role.
 * Excludes: Materialization, escaping, reservation, final spelling and collision numbering.
 *
 * Keep an authored identifier intact. Distinguish a generated value by its destination,
 * operand role, named owner or closed type. Remove empty and repeated choices. A field
 * may take its owner as a qualifier. A call may take the name of its receiver with its
 * operation noun. Use actual formal parameters, including selected external parameters,
 * and constructor fields. A joined proof has no closed callee or formal
 * number. Name those results and callbacks from their destination, operation
 * and role. Never use proof-local identities to address program tables.
 * A branch can deliver to the enclosing destination. Use previous
 * and next only for an established replacement or update. No source position, order of
 * allocation or native representation contributes words. Never infer identity from words.
 *
 * The writer reads Binding.names or SelectedExpression.names whenever the local represents
 * that value. For a native binding without its own shared row it selects the corresponding
 * role or projection below. It reserves source names and tries every candidate in order after
 * styling and keyword handling. Only local necessity and final spelling belong to the writer.
 */
import type { TypeNames } from "../../types/public-names.js";
import { design } from "../../../design.js";
import type { owned, borrow, ImplicitlyCopyable, mut, uint32 } from "../../../platform/core.js";
import type { TypeId } from "../../../types/rows/type-rows.js";
import type { Program } from "../../rows/program.js";
import type { Verified } from "../../../core/bodies/verified.js";
import type { BodyId } from "../../../core/storage/key.js";
import type { PointUses } from "../../../core/bodies/uses.js";
import type { OperationId } from "../../../core/operations/operation.js";
import type { List } from "../../../platform/list.js";
import type { ExpressionRef } from "../../../core/bodies/structure.js";
import type { SlotId } from "../../../core/storage/slot.js";

export class Suggestion implements ImplicitlyCopyable {
    readonly stem: string;
    readonly firstSuffix: uint32;
    constructor(stem: owned<string>, firstSuffix: uint32) {
        design();
    }
    /** [lld] Keep distinct alternatives in order, ignoring absent or empty names. */
    static result(destination: string | null, noun: string | null, type: string | null, fallback: string): Suggestion {
        design();
    }
    /** [lld] Number of nonempty candidates for the writer to try before numbering. */
    count(): uint32 {
        design();
    }
    /** [lld] Exact source spelling for this choice, null for a generated name. */
    authored(position: uint32): string | null {
        design();
    }
    /** [lld] For a generated choice split identifier boundaries into words, retaining non-ASCII scalars. An authored name remains one unmodified part. */
    words(position: uint32): List<string> {
        design();
    }
}

/** [lld] A purpose of a synthetic local, independent of which target needs it. */
export class ValueRole implements ImplicitlyCopyable {
    private readonly word: string;
    private readonly prefix: string | null;
    constructor(word: string, prefix: string | null) {
        this.word = word;
        this.prefix = prefix;
    }
    /** [lld] Use the related program word to qualify the role when available. Otherwise use just the role. */
    names(subject: Suggestion | null): Suggestion {
        design();
    }
}

export const valueRole = new ValueRole("value", null);
export const resultRole = new ValueRole("result", null);
export const argumentRole = new ValueRole("argument", null);
export const receiverRole = new ValueRole("receiver", null);
export const savedReceiverRole = new ValueRole("savedReceiver", "saved");
export const captureRole = new ValueRole("capture", null);
export const capturedReceiverRole = new ValueRole("capturedReceiver", "captured");
export const environmentRole = new ValueRole("environment", null);
export const callbackRole = new ValueRole("callback", null);
export const groupRole = new ValueRole("group", null);
export const indexRole = new ValueRole("index", null);
export const sequenceRole = new ValueRole("sequence", null);
export const conditionRole = new ValueRole("condition", null);
export const branchRole = new ValueRole("branch", null);
export const previousRole = new ValueRole("previous", "previous");
export const nextRole = new ValueRole("next", "next");
export const fieldRole = new ValueRole("field", null);
export const errorRole = new ValueRole("error", null);
export const liveRole = new ValueRole("live", null);

/** [lld] Use the selected closed type name from TypeNames, including the chosen local or exported alias for a record and the language name for a primitive. Do not resolve aliases again. For a sole present arm of an optional, keep the tested subject first. */
export function armNames(
    program: Program,
    names: TypeNames,
    union: TypeId,
    arm: TypeId,
    subject: Suggestion | null,
): Suggestion {
    design();
}

/** [lld] Prefer the declared field, then the field qualified by its owner. A constructor or decomposed binding uses the same field. */
export function fieldNames(program: Program, owner: TypeId, position: uint32, subject: Suggestion | null): Suggestion {
    design();
}

/** [lld] Prefer the destination, the singular collection word, the element type and finally item, in that order. */
export function elementNames(
    program: Program,
    type: TypeId,
    collection: Suggestion | null,
    destination: string | null,
): Suggestion {
    design();
}

/** [lld] The selected body borrows its verified code and the selection's existing table of closed type names for every naming query. */
export class BodyNames {
    constructor(program: Program, names: TypeNames, code: Verified) {
        design();
    }

    /** [lld] When both arms install into the same anonymous temporary, associate the slot with the complete choice while visiting its expression. No arm alone names the result. */
    choice(this: mut<BodyNames>, points: PointUses, id: ExpressionRef): void {
        design();
    }

    /** [lld]
     * Walk through casts, prefix effects, dereferences and waits to the producer.
     * Preserve reads. Stored calls prefer an authored destination, an operation noun,
     * then the closed result type and a qualified result. Name operations, conditions,
     * branch completions and constructors for their results. Read only resolved operands.
     */
    expression(points: PointUses, id: ExpressionRef): Suggestion {
        design();
    }

    /** [lld] Use value for the implicit predicate input. A traversal names its sequence or index from its source. Use capture, receiver or result roles for their own storage. Match an argument borrow to the operand that supplies the slot, keeping it distinct from the call result. Suggest count for the hidden length measured before an index or insertion check. Preserve the expression name for the result of an explicit length call. A temporary filled by the two arms of a choice takes the expression suggestion of that choice, including its actual destination parameter. Source identifies the producer when present or the body for input roles. */
    binding(points: PointUses, slot: SlotId, source: OperationId | BodyId): Suggestion {
        design();
    }
}

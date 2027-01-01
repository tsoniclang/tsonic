/** [lld]
 * Transfer the last generated assignment in a choice together with its matching last ordinary reservation, only to the unique adjacent consumer in this block.
 * A selected scalar bound by reference to a type parameter has a reference in the signature and supplies the underlying place to the ordinary use rules.
 * Use the formal layout for the held mode and the type of a read passed by value.
 * Owns: The native routine, current block and named joins under construction.
 * Use positions in the pending output block to identify a surviving statement range.
 * Use each binding’s open type origin inside a shared body.
 * Associate each live selected decision with its native test. Close pattern scope at a normal join.
 * Inspect the last synthetic hold in this block before claiming it for its immediate consumer. Substitute only an inlined declaration. A rewritten initializer still needs its binding name.
 * Hand the assembled statement to the tree by ownership once any native jump rewrite is complete.
 * Use fieldNames for the individual fields of the receiver, in the same scope as other locals.
 * Combine adjacent error construction and a direct error return in the current block. Preserve the binding across all intervening work and other transfers.
 * Use a shared reference to the stored enum for a formal supplied as a whole union.
 * Share the whole loan type with borrowing results.
 * When the selected initializer may lend a whole enum, its recorded Rust reference distinguishes it from a view local.
 * Excludes: Shared semantics, matching proof steps or carrying a second executable representation.
 */

import { design } from "../../../design.js";
import type { Parameter } from "../../tree/type.js";
import { type ImplicitlyCopyable, type mut, type owned, type uint32 } from "@platform/core";
import { LoopHead, type Resume, type Statement } from "../../tree/statement.js";
import { type List } from "@platform/list";
import { PairIndex } from "@base/identity/pair-index";
import { Binding } from "../../tree/binding.js";
import { Type } from "../../tree/type.js";
import type { Source } from "./source.js";
import type { FinalizeAt, Guard, Location } from "@program/targets/control/events";
import type { ClosureId } from "@core/storage/key";
import { type BindingRef, type ExpressionRef, Point, type ScopeRef, StatementRef } from "@core/bodies/structure";
import type { Cleanup } from "@program/targets/control/cleanup";
import type { Emission, SelectedBody } from "@program/targets/control/bodies";
import type { Block } from "../../tree/block.js";
import { type Home, Origins } from "./bindings.js";
import type { PassingMode } from "@types/rows/type-rows";
import type { HeldArms } from "./arms.js";
import type { SeparatedFields } from "./separated.js";
import type { Tree } from "../../tree/tree.js";
import { Id } from "@base/identity/id";
import { type Expression } from "../../tree/expression.js";

/** [lld] A native expression in this Rust tree. */
export type ExpressionId = Id<Expression>;

/** [lld] One Rust continuation with the finalizer that consumes its optional payload. */
export class FinalizerRoute implements ImplicitlyCopyable {
    readonly entry: FinalizeAt;
    readonly resume: Resume;
    /** [lld] The precise normal resumption point, if there is one. */
    readonly after: Point | null;
    /** [lld] The error continues directly out of this routine. */
    readonly raises: boolean;
    constructor(entry: FinalizeAt, resume: Resume, after: Point | null, raises: boolean) {
        design();
    }
}

/** [lld] The store whose value is being written, and the place that a granted list extends. */
export class Growing implements ImplicitlyCopyable {
    readonly store: StatementRef;
    readonly place: ExpressionId;

    constructor(store: StatementRef, place: ExpressionId) {
        design();
    }
}

/** [lld] Writer state for one Rust routine, independent of the runtime frame choice. */
export class Frame {
    decisions: PairIndex;
    closedPatterns: PairIndex;
    /** [lld] Selected expression positions whose read must retain the complete union for a direct call. */
    wholeInputs: PairIndex;
    requirements: PairIndex;
    /** [lld] Exact field base that continues a read. Other children cannot inherit it. */
    readBase: ExpressionRef | null;
    initialRead: ExpressionRef | null;
    // Restore the enclosing suggestion after each nested expression.
    suggestion: ExpressionRef | null;
    origins: Origins;
    /** [lld] Set by the store while its value is written, for the exact match with Event.giveTo. Null everywhere else. */
    growing: Growing | null;
    /** [lld] Independent record required before this routine can be sealed. */
    emission: Emission;
    /** [lld] Output tree of the selected module. */
    tree: mut<Tree, tree>;
    /** [lld] Stamp of the selected binding table. */
    readonly owner: uint32;
    /** [lld] Preselected representation in binding order. This writer state is used even when no native activation is emitted. */
    readonly storage: List<Home>;
    /** [lld] Selected waiting and closing context for this native arm. */
    context: FinalizeAt | null;
    /** The item that a yield outside a finalizer hands over while it waits. The sequence ends it, also when it closes. */
    offered: BindingRef | null;
    /** [lld] Keep the full pending tuple for any selector emitted inside the current finalizer. */
    usesPending: boolean;
    /** [lld] A finalizer is still executing its body. After this, Resume binds its own payload. */
    insideFinalizer: boolean;
    /** [lld] The first route of the protected body that is being written. A departure with the same destination takes over a route from here on. */
    firstRoute: uint32;
    /** [lld] Shared boundary for ending caller loans. Null when no split is needed or the cut was consumed. */
    boundary: StatementRef | Point | null;
    /** [lld] Native statements already run before the task's first possible suspension. */
    prefix: Block | null;
    /** [lld] A Finish was emitted before the supplied boundary. */
    prefixExits: boolean;
    /** [lld] The current native path has assembled the selected constructor receiver. */
    assembled: boolean;
    /** [lld] A separate field was observed before the selected completion. */
    observedPart: boolean;
    /** [lld] Every way through this body passes a call of the body itself. Set by recurse, read by emit/body for the attribute of the function. */
    callsSelf: boolean;
    /** [lld] Stack of guard snapshots by entry and native binding. */
    sample: PairIndex;
    /** [lld] Finalizer labels and continuations in registration order. */
    routes: List<FinalizerRoute>;
    /** [lld] The arms that changing loans of this routine hold. Read by expressions/expression to end those of a call. */
    arms: HeldArms;
    /** [lld] The fields that have left their holder in the open blocks. */
    separated: SeparatedFields;
    /** [lld] Receiver for the selected capture environment. */
    environment: Id<Binding> | null;
    /** [lld] Contiguous native names and unsealed output, partitioned by lexical block. */
    readonly first: uint32;
    /** [lld] Bind a direct closure to its initializer and native local at declaration. */
    bindDirect(this: mut<Frame>, home: BindingRef, value: ExpressionRef, target: ClosureId): void {
        design();
    }
    /** [lld] Use the capture record as the native initializer for this direct binding. */
    directRecord(value: ExpressionRef): boolean {
        design();
    }
    /** [lld] Name the closure item bound to this local, if it has a direct representation. */
    directTarget(home: BindingRef): ClosureId | null {
        design();
    }
    /** [lld] Open a Rust block only for a scope introducing a declared source binding. A temporary declaration in a synthetic sequence must leave the outer destinations visible. */
    binds(scope: ScopeRef): boolean {
        design();
    }
    /** [lld] Native local identifier for a stamped binding. */
    name(id: BindingRef): Id<Binding> {
        design();
    }
    /** [lld] The checked program holds a shared loan at this name. A native local that is no checked binding gives false.
     * Asked by expressions/calls before it calls a function value whose type also has changing closures. */
    lentRead(page: Source, name: Id<Binding>): boolean {
        design();
    }
    /** [lld] The checked program holds a changing loan at this name. A read binding of it lends again, because Rust moves the loan. */
    lentChange(page: Source, name: Id<Binding>): boolean {
        design();
    }
    /** [lld] Record a call of this body itself at the current place. It counts only outside a block and before the first exit.
     * Called by expressions/calls at a direct call. */
    recurse(this: mut<Frame>): void {
        design();
    }
    /** [lld] Transfer the typed Rust expression directly to its row store. */
    expression(this: mut<Frame>, value: owned<Expression>): ExpressionId {
        design();
    }
    /** [lld] One boolean home per projected guard. */
    flag(this: mut<Frame>, guard: Guard): Id<Binding> {
        design();
    }
    /** [lld] Write a flag. A write of the same value that already stands in the same block is enough, because every other write of the flag goes through here. */
    mark(this: mut<Frame>, name: Id<Binding>, value: boolean): void {
        design();
    }
    /** [lld] Read the representation of a declared loan or a selected implicit loan recorded on its Rust home. */
    wholeBinding(page: Source, id: BindingRef): boolean {
        design();
    }

    /** [lld] Request the selected type for printed declarations, parameters and fields, including whole-enum loans. Inferred locals do not name a type. */
    type(this: mut<Frame>, page: Source, id: BindingRef): Type {
        design();
    }

    /** [lld] Begin an empty root block and reserve names for shared cleanup and resume joins. */
    constructor(tree: mut<Tree>, body: SelectedBody, cleanup: Cleanup, storage: owned<List<Home>>) {
        design();
    }
    /** [lld] Enter a labelled block. It separates a loop from a jump inside of the block. */
    openLabel(this: mut<Frame>): void {
        design();
    }
    closeLabel(this: mut<Frame>): void {
        design();
    }
    /** [lld] Return the initializer of the last unannotated synthetic hold in this block when it binds this name. Leave the hold pending. */
    held(name: Id<Binding>): ExpressionId | null {
        design();
    }
    /** [lld] Take the last plain generated hold for this exact home within the current block. Only the immediate single consumer may request it. No effect, annotation, variant, or user declaration can be crossed. */
    unhold(this: mut<Frame>, name: Id<Binding>, inline: boolean): ExpressionId | null {
        design();
    }
    /** [lld] Keep the loop label across a pending step block, including for a break. Select a Rust label for the active loop identity. The current stack keeps the spelling until every nested body and exit has been emitted. */
    openLoop(this: mut<Frame>, label: uint32, direct: boolean, source: string | null): void {
        design();
    }
    /** [lld] Retain a counted range through local step jumps. A transfer across another loop or a labelled block still needs the exact step destination. */
    closeLoop(
        this: mut<Frame>,
        label: uint32,
        prepare: Block,
        test: ExpressionId | null,
        counter: Id<Binding> | null,
    ): LoopHead {
        design();
    }
    /** [lld] At a matching boundary hand the preceding statements to the caller. Start the future with the
     * still empty authored locals in declaration order. Rebase each open block to the number of retained declarations
     * preceding that block, including empty blocks. Record stores in nested prefix blocks too. */
    cross(this: mut<Frame>, at: StatementRef | Point): void {
        design();
    }

    /** [lld] Complete the operand before a selected point. A child requiring an address inside the future stays there. */
    crossValue(this: mut<Frame>, at: Point | null, value: ExpressionId, inPlace: boolean): ExpressionId {
        design();
    }

    /** [lld] Name a field in the current block. Match the occupancy of its holder.
     * Initialize a new optional slot here or reserve it beside its enclosing holder. Reuse an existing reservation. */
    separateField(this: mut<Frame>, root: BindingRef, field: uint32): Id<Binding> {
        design();
    }

    /** [lld] Whether an expression formed since the last statement lends this local for a change. Asked by
     * expressions/separate, because a statement would run before that expression. */
    pendingChange(root: BindingRef): boolean {
        design();
    }

    /** [lld] Before a statement arm, remember which test and outcome would consume its first expression. The first statement or a deeper block forecloses a direct move. */
    openArm(this: mut<Frame>, test: ExpressionId, taken: boolean): void {
        design();
    }

    /** [lld] The only pending expression must begin this outcome, or immediately follow the last guard on its empty continuation. */
    immediateArm(test: ExpressionId, taken: boolean, subject: ExpressionId): boolean {
        design();
    }

    /** [lld] Append to the current native block without moving child effects to the parent. */
    pendingCount(): uint32 {
        design();
    }
    pendingId(position: uint32): uint32 {
        design();
    }

    statement(this: mut<Frame>, value: owned<Statement>): void {
        design();
    }
    /** [lld] Allocate or read the native home. Keep authored spelling and case, quoting reserved words. */
    local(this: mut<Frame>, id: BindingRef): ExpressionId {
        design();
    }
    /** [lld] Count an open statement whose parts run on some paths only: a branch, a choice, a loop, a traversal or a protected body. */
    enterBranch(this: mut<Frame>, inside: boolean): void {
        design();
    }
    /** [lld] Close the statement that enterBranch counted. */
    leaveBranch(this: mut<Frame>, inside: boolean): void {
        design();
    }
    /** [lld] Record the number of open branches at the declaration of a local with a first value. */
    startValue(this: mut<Frame>, id: BindingRef): void {
        design();
    }
    /** [lld] The name of a whole local whose store stands under the same number of open branches as its declaration while the name has no read yet. Otherwise null. Only the lint allowance of Rust depends on this, never the text of a value. */
    unreadStart(this: mut<Frame>, location: Location | null): Id<Binding> | null {
        design();
    }
    /** [lld] After the store: leave the start of the name if the value and the replacement added no read to the given count. */
    replaceStart(this: mut<Frame>, start: Id<Binding> | null, reads: uint32): void {
        design();
    }
    /** [lld] Start a conditional result in the current expression. Nested choices share one declaration boundary. */
    openChoice(this: mut<Frame>): void {
        design();
    }
    /** [lld] Whether a checked local, capture or reserved save occupies an Option at this point. */
    optionalSlot(id: BindingRef): boolean {
        design();
    }
    /** [lld] Whether the anonymous save received a native occupancy slot for this choice. */
    guardedSave(id: BindingRef): boolean {
        design();
    }
    /** [lld] Reserve a plain declaration or empty occupancy slot outside the choice and assign it at the selected arm's save. Use a direct binding outside choices. */
    saveOwner(this: mut<Frame>, page: Source, id: BindingRef, value: ExpressionId): void {
        design();
    }
    /** [lld] The owner that the arm of a choice saves is lent, because the other arm lends its value. */
    lendArm(this: mut<Frame>, owner: BindingRef): void {
        design();
    }
    /** [lld] Whether the owner is such an arm. */
    lentArm(owner: BindingRef): boolean {
        design();
    }
    /** [lld] A name that stands before the outermost choice, whose arms give it its value. */
    reserve(this: mut<Frame>, parameter: Parameter): void {
        design();
    }
    /** [lld] Emit the reserved declarations into the consuming block when leaving the outermost choice. */
    closeChoice(this: mut<Frame>): void {
        design();
    }
    /** [lld] A use of a place whose root is a binding. It goes through a held arm where one covers it. A changing loan enters each
     * further arm of its place as one that can be held. Called by values/held. */
    reachArms(this: mut<Frame>, place: Location, value: ExpressionId | null, loan: PassingMode | null): void {
        design();
    }
    /** [lld] A use of a whole binding. It ends each held arm inside of it. Called by values/held. */
    reachWhole(this: mut<Frame>, root: BindingRef): void {
        design();
    }
    /** [lld] End the held arms from this number on. Called after a call whose result lends nothing. */
    releaseArms(this: mut<Frame>, from: uint32): void {
        design();
    }
    /** [lld] Save the enclosing block while emitting a conditional child. */
    begin(this: mut<Frame>): void {
        design();
    }
    /** [lld] Seal the current native block and restore the enclosing block. */
    end(this: mut<Frame>): Block {
        design();
    }
    /** [lld] Look up a native part already reserved during construction without creating a home. */
    existingPart(id: BindingRef, index: uint32): Id<Binding> | null {
        design();
    }
    /** [lld] Name a separately initialized receiver member. */
    part(this: mut<Frame>, page: Source, id: BindingRef, index: uint32): Id<Binding> {
        design();
    }
    /** [lld] Reserve a native temporary. */
    fresh(this: mut<Frame>): Id<Binding> {
        design();
    }
    /** [lld] Register or reuse the catch home by body key. A catch without a source name receives a native temporary. */
    handler(this: mut<Frame>, index: uint32, error: BindingRef | null): Id<Binding> {
        design();
    }
    /** [lld] Record that a handler with this index receives a failure. */
    catches(this: mut<Frame>, index: uint32): void {
        design();
    }
    caught(index: uint32): boolean {
        design();
    }
}

import type { CheckedPayload, ConditionTerm, ConditionChain } from "./statement.js";
import type { Run } from "./run.js";
/** [lld]
 * Record a conversion of a loan to a copied native scalar separately at each trait method and input, with the receiver in position zero.
 * Owns: One complete Rust module, native names and expression rows.
 * Index leading lines, trailing lines and a requested break by emitted statement identity. An absent entry requires no storage.
 * Index bindings of checked variants by the Rust test expression. A test has at most one selected native pattern.
 * Count reads of anonymous holds as well as source bindings for the adjacent single-use test. This does not give a temporary an authored name.
 * Index at most two payloads per decision. Slot one is reserved for an exhaustive complementary reference.
 * Index one native chain by its root decision. The conditions hold the ordered tests of that outcome only.
 * Decide field retention, flag uses and mutation by the purpose of a synthetic binding.
 * Use the closed field storage choice. Only layout reads descriptor spelling. Reject an unknown choice before emission.
 * Excludes: Source semantics or an executable copy of shared instructions.
 */

import { design } from "../../design.js";
import { type Destination, type HeldMatch, HeldPart, MatchArm, type Statement } from "./statement.js";
import {
    type ClosureCase,
    type Expression,
    type Initializer,
    type Mapping,
    type Projection,
    type TemplatePart,
    type VariantPath,
} from "./expression.js";
import { Queues } from "./work.js";
import type { DriverCalls } from "./driver.js";
import { Usage } from "./usage.js";
import { PairIndex } from "@base/identity/pair-index";
import type {
    Item,
    PublicName,
    FieldWord,
    StoredField,
    Supplier,
    ThreadCondition,
    TraitMethod,
    Variant,
    ViewMethod,
} from "./item.js";
import type { Mark } from "./attribute.js";
import { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import { type mut, type owned, type uint32 } from "@platform/core";
import type { Uint32Vector } from "@base/identity/uint32-vector";
import { Binding, type LocalName } from "./binding.js";
import { Block } from "./block.js";
import { Rows } from "./rows.js";
import type { Parameter, Type } from "./type.js";

export class Tree {
    driver: DriverCalls | null;
    unicodeModule: boolean;
    /** [lld] A selected instruction with an acknowledged premise here or a child module that requires the boundary. */
    moduleBoundary: boolean;
    preserveSpelling: boolean;
    usesAlloc: boolean;
    usage: Usage;
    /** [lld] The names of lifetimes that occurrences of types refer to, see Type.names. */
    /** [lld] For a pointer adapter one bit per source input, set when the provider takes a scalar by value. */
    inputCopies: Uint32Vector;
    lifetimes: Uint32Vector;
    activeArm: Id<Expression> | null;
    joint: PairIndex;
    /** [lld] Only for heterogeneous pending returns. Map the finalizer label and native binding to its tuple variant. */
    pendingVariants: PairIndex;
    publicNames: Rows<PublicName>;

    /** [lld] Map each anonymous constant in this module to its global expression. Reserve module names separately. */
    constants: PairIndex;
    reserveStatic(this: mut<Tree>, name: string): void {
        design();
    }
    staticName(this: mut<Tree>, stem: string): string {
        design();
    }
    getters: Rows<string>;
    storage: Rows<StoredField>;
    fields: Rows<FieldWord>;
    parents: Rows<string>;
    /** [lld] Original lines with the appropriate Rust line or documentation delimiter. */
    comments: Rows<string>;
    terms: Rows<ConditionTerm>;
    chains: Rows<ConditionChain>;
    chainIndex: PairIndex;
    chain(test: Id<Expression>): ConditionChain | null {
        design();
    }
    payloads: Rows<CheckedPayload>;
    payloadIndex: PairIndex;
    checkedPayload(test: Id<Expression>): CheckedPayload | null {
        design();
    }
    otherPayload(test: Id<Expression>): CheckedPayload | null {
        design();
    }
    notes: PairIndex;
    noteLines: Rows<Run<string>>;
    /** [lld] Record an authored label separately from value identifiers to keep implicit destinations disjoint. */
    reserveLabel(this: mut<Tree>, name: string): void {
        design();
    }
    /** [lld] Use the reserved Rust prefix only when the generated destination would shadow an authored label. */
    destination(word: string): string {
        design();
    }
    attributes: Rows<Mark>;
    bindings: Rows<Binding>;
    expressions: Rows<Expression>;
    initializers: Rows<Initializer>;
    queues: Queues;
    types: Rows<Type>;
    // File context of the routine type cache. Detached declarations use nominal paths.
    sourceModule: uint32 | null;
    typeIndex: PairIndex;
    parameters: Rows<Parameter>;
    items: Rows<Item>;
    suppliers: Rows<Supplier>;
    closures: Rows<ClosureCase>;
    destinations: Rows<Destination>;
    methods: Rows<TraitMethod>;
    methodCopies: PairIndex;
    variants: Rows<Variant>;
    projections: Rows<Projection>;
    mappings: Rows<Mapping>;
    views: Rows<ViewMethod>;
    addView(this: mut<Tree>, row: ViewMethod): void {
        design();
    }
    conditions: Rows<ThreadCondition>;
    templateParts: Rows<TemplatePart>;
    arms: Rows<MatchArm>;
    /** [lld] The matches of held arms and their parts. A match is empty until all uses of its arm are known. */
    holds: Rows<HeldMatch>;
    heldParts: Rows<HeldPart>;
    tags: Rows<VariantPath>;

    redirect(this: mut<Tree>, slot: Id<Binding>, value: Id<Expression>): void {
        design();
    }

    substitute(this: mut<Tree>, slot: Id<Binding>, value: Id<Expression>): void {
        design();
    }

    inlined(slot: Id<Binding>): boolean {
        design();
    }

    private mixedHomes: PairIndex;

    /** [lld] Record the native storage choice at conditional completion for the whole and each field. */
    markMixed(this: mut<Tree>, slot: Id<Binding>): void {
        design();
    }

    mixed(slot: Id<Binding>): boolean {
        design();
    }

    /** [lld] Preserve the selected access on a whole receiver or a separate field through late declaration printing. */
    receiverUse(this: mut<Tree>, slot: Id<Binding>, take: boolean, write: boolean): Id<Expression> {
        design();
    }

    read(this: mut<Tree>, slot: Id<Binding>): Id<Expression> {
        design();
    }

    /** [lld] A checked Rust loan exposes its place. A shared read may pass the pointer itself. Use the same operation for a bound payload and a redirected arm. */
    loanPlace(this: mut<Tree>, loan: Id<Expression>): Id<Expression> {
        design();
    }

    dereference(this: mut<Tree>, pointer: Id<Expression>): Id<Expression> {
        design();
    }

    /** [lld] A value without an effect, a move or a failure, or one that the program cannot reach. Nothing is lost when it is not
     * calculated. An array, an optional value and an object without fields count too when their parts do. Asked by discard in expressions/places and for the parts of an object that is never complete. */
    quiet(id: Id<Expression>): boolean {
        design();
    }

    /** [lld] Count each use of an authored place, including a receiver read for a take, a write or cleanup. */
    reads(id: Id<Binding>): uint32 {
        design();
    }

    /** [lld] Record that the first value of the name is replaced before anything reads it. */
    leaveStart(this: mut<Tree>, id: Id<Binding>): void {
        design();
    }

    /** [lld] Whether leaveStart has recorded the name. */
    unreadStart(id: Id<Binding>): boolean {
        design();
    }

    /** [lld] Keep storage for a separate field used in assembly, read, update, loan or destruction. */
    retainPart(this: mut<Tree>, id: Id<Binding>): void {
        design();
    }

    /** [lld] Only unobserved separate constructor fields may lack storage. */
    unusedPart(id: Id<Binding>): boolean {
        design();
    }

    observedName(id: Id<Binding>): boolean {
        design();
    }

    /** [lld] Register a mutation of an owned home without allocating another read or evaluating a place twice. */
    markWrite(this: mut<Tree>, id: Id<Binding>): void {
        design();
    }

    /** [lld] The expression that stands for this one: the loan of the part of a held arm, or the row itself. Every reader of a row asks here. */
    expressionAt(id: Id<Expression>): Expression {
        design();
    }

    /** [lld] Record that a place which named a part of a held arm is reached through the loan of that part. Called once by
     * emit/frame/arms when the held match is settled, before anything is printed. The row of the place stays as it was made. */
    reachThrough(this: mut<Tree>, place: Id<Expression>, loan: Id<Expression>): void {
        design();
    }

    localName(id: Id<Binding>): LocalName | null {
        design();
    }

    mutable(id: Id<Binding>): boolean {
        design();
    }

    liveFlag(id: Id<Binding>): boolean {
        design();
    }

    markReceiver(this: mut<Tree>, id: Id<Binding>): void {
        design();
    }

    receiver(id: Id<Binding>): boolean {
        design();
    }

    /** [lld] Record the native address returned by a call, including a checked result. */
    referenceResult(this: mut<Tree>, id: Id<Expression>): void {
        design();
    }

    /** [lld] A copied input uses independent storage even for a parameter passed by reference. */
    markSnapshot(this: mut<Tree>, id: Id<Binding>): void {
        design();
    }

    markReference(this: mut<Tree>, id: Id<Binding>): void {
        design();
    }

    /** [lld] Use Rust's implicit reborrow of a proven mutable reference at a typed mutable destination. Retain every other expression. */
    reborrow(value: Id<Expression>): Id<Expression> {
        design();
    }

    /** [lld] Preserve references through the tail of a block and the arms of a Rust conditional. */
    methodReceiver(id: Id<Expression>): Id<Expression> {
        design();
    }

    isReference(value: Id<Expression>): boolean {
        design();
    }

    reference(id: Id<Binding>): boolean {
        design();
    }

    constructor() {
        design();
    }

    /** [lld] Append a statement and record each write to a local. The depth counts the enclosing loops of the current routine.
     * A write inside a loop that does not contain the declaration is repeated, so its local is mutable. */
    addStatement(this: mut<Tree>, statement: owned<Statement>, depth: uint32): Id<Statement> {
        design();
    }

    statementAt(id: Id<Statement>): Statement {
        design();
    }

    block(this: mut<Tree>, statements: IdList<Statement>): Block {
        design();
    }

    statementPosition(block: Block, position: uint32): uint32 {
        design();
    }

    statement(block: Block, position: uint32): Statement {
        design();
    }
}

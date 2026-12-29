/** [lld]
 * Owns: One complete Rust module, native names and expression rows.
 * Excludes: Source semantics or an executable copy of shared instructions.
 */

import { design } from "../../design.js";
import type { ClosureCase } from "./expression.js";
import { Queues } from "./work.js";
import type { DriverCalls } from "./driver.js";
import { Usage } from "./usage.js";
import { PairIndex } from "@base/identity/pair-index";
import type { StoredField, Supplier, PublicName, Item, TraitMethod, Variant } from "./item.js";

import type { Mark } from "./attribute.js";
import { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import { type mut, type uint32 } from "@platform/core";
import { Binding, type LocalName } from "./binding.js";
import { Block } from "./block.js";
import {
    type Expression,
    type Mapping,
    type TemplatePart,
    type Initializer,
    type Projection,
    type VariantPath,
} from "./expression.js";

import { Rows } from "./rows.js";
import { type Pause, type MatchArm, type Destination, type Statement } from "./statement.js";
import type { Parameter, Type } from "./type.js";

export class Tree {
    driver: DriverCalls | null;
    unicodeModule: boolean;
    childBoundary: boolean;
    usesAlloc: boolean;
    usage: Usage;
    activeArm: Id<Expression> | null;
    joint: PairIndex;
    publicNames: Rows<PublicName>;
    getters: Rows<string>;
    storage: Rows<StoredField>;
    fields: Rows<string>;
    parents: Rows<string>;
    attributes: Rows<Mark>;
    bindings: Rows<Binding>;
    expressions: Rows<Expression>;
    initializers: Rows<Initializer>;
    queues: Queues;
    types: Rows<Type>;
    typeIndex: PairIndex;
    parameters: Rows<Parameter>;
    items: Rows<Item>;
    suppliers: Rows<Supplier>;
    closures: Rows<ClosureCase>;
    destinations: Rows<Destination>;
    methods: Rows<TraitMethod>;
    variants: Rows<Variant>;
    projections: Rows<Projection>;
    mappings: Rows<Mapping>;
    templateParts: Rows<TemplatePart>;
    arms: Rows<MatchArm>;
    tags: Rows<VariantPath>;

    /** [lld] Native loop accepting direct continuation. */
    directLoop: uint32;
    /** [lld] Indicate whether a binding can be written on a subsequent iteration. */
    repeating: boolean;
    /** [lld] Depth of the enclosing Rust loops. */
    loopDepth: uint32;

    /** [lld] Enter the native loop and retain its parent. */
    openLoop(this: mut<Tree>, label: uint32, direct: boolean): uint32 {
        design();
    }

    /** [lld] Read whether an outer transfer needs a Rust label. */
    outer(label: uint32): boolean {
        design();
    }

    /** [lld] Read the label needed to enter a loop step. */
    step(label: uint32): boolean {
        design();
    }

    bindPattern(this: mut<Tree>, slot: Id<Binding>): void {
        design();
    }

    declared(slot: Id<Binding>): boolean {
        design();
    }

    substitute(this: mut<Tree>, slot: Id<Binding>, value: Id<Expression>): void {
        design();
    }

    inlined(slot: Id<Binding>): boolean {
        design();
    }

    read(this: mut<Tree>, slot: Id<Binding>): Id<Expression> {
        design();
    }

    dereference(this: mut<Tree>, pointer: Id<Expression>): Id<Expression> {
        design();
    }

    overwritten(place: Id<Expression>): boolean {
        design();
    }

    returns(body: Block): boolean {
        design();
    }

    observedName(id: Id<Binding>): boolean {
        design();
    }

    /** [lld] Register a mutation of an owned home without allocating another read or evaluating a place twice. */
    markWrite(this: mut<Tree>, id: Id<Binding>): void {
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

    bindElement(this: mut<Tree>, at: Id<Binding>): void {
        design();
    }

    element(at: Id<Binding>): Id<Binding> | null {
        design();
    }

    markReference(this: mut<Tree>, id: Id<Binding>): void {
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

    caught(error: Id<Binding>): boolean {
        design();
    }

    pause(this: mut<Tree>, body: uint32, row: Pause): Id<Statement> {
        design();
    }

    saved(body: uint32, number: uint32): boolean {
        design();
    }

    addStatement(this: mut<Tree>, statement: Statement): Id<Statement> {
        design();
    }

    statementAt(id: Id<Statement>): Statement {
        design();
    }

    block(this: mut<Tree>, statements: IdList<Statement>): Block {
        design();
    }

    statement(block: Block, position: uint32): Statement {
        design();
    }
}

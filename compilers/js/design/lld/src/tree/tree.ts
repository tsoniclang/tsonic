import { design } from "../../design.js";
import { Id } from "@base/identity/id";
import type { IdList } from "@base/identity/list";
import { type mut, type uint32 } from "@platform/core";
import type { Binding, Label } from "./binding.js";
import { Block } from "./block.js";
import type { Anonymous, Arrow, Expression, FieldValue } from "./expression.js";
import { type Mark } from "./mark.js";
import type { Method, ModuleItem } from "./module.js";
import { Rows } from "./rows.js";
import type { Case, Statement } from "./statement.js";

export class Tree {
    readonly home: string;
    bindings: Rows<Binding>;
    labels: Rows<Label>;
    expressions: Rows<Expression>;
    fields: Rows<FieldValue>;
    cases: Rows<Case>;
    properties: Rows<string>;
    methods: Rows<Method>;
    items: Rows<ModuleItem>;
    current: uint32;

    constructor(home: string) {
        design();
    }

    /** [lld] Mark a binding fixed before constructing any repeatable reads of it. */
    settle(this: mut<Tree>, binding: Id<Binding>): void {
        design();
    }

    /** [lld] Whether the binding keeps its first value. Read inputs and the object of a constructor do. */
    settled(binding: Id<Binding>): boolean {
        design();
    }

    /** [lld] The declaration of this binding has its value and is a constant unless an assignment targets it. */
    declareOnce(this: mut<Tree>, binding: Id<Binding>): void {
        design();
    }

    /** [lld] Whether the binding was marked by declareOnce and no Assign in the tree targets it. Only the printer asks, after the module is complete. */
    neverAssigned(binding: Id<Binding>): boolean {
        design();
    }

    /** [lld] For a loop-local word, test the native strict bound and sole assignment of this name to its wrapped successor. */
    increments(binding: Id<Binding>, test: Id<Expression>, step: Id<Expression>): boolean {
        design();
    }

    /** [lld] Record the native value and its reference, repetition and effect properties at construction. */
    addExpression(this: mut<Tree>, expression: Expression): Id<Expression> {
        design();
    }

    /** [lld] Whether this is a name, independent of its later mutability. */
    isName(value: Id<Expression>): boolean {
        design();
    }

    /** [lld] The same name as a value that can be repeated, for a loan that forbids a replacement of the binding. */
    steady(this: mut<Tree>, value: Id<Expression>): Id<Expression> {
        design();
    }

    /** [lld] Repeating a literal or a fixed name cannot change its value. */
    repeatable(value: Id<Expression>): boolean {
        design();
    }

    /** [lld] A literal, a name, or members and elements of such. Its evaluation has no effect and cannot fail. */
    reads(value: Id<Expression>): boolean {
        design();
    }

    /** [lld] Mark a statement that only fails or does nothing. */
    check(this: mut<Tree>, statement: Id<Statement>): void {
        design();
    }

    /** [lld] Whether each statement is a marked check or a constant that only reads. */
    checksOnly(statements: IdList<Statement>): boolean {
        design();
    }

    /** [lld] A standalone literal, name or reserved function identity has no native effect. Keep all other prepared evaluations. */
    inert(value: Id<Expression>): boolean {
        design();
    }

    deprecate(this: mut<Tree>, binding: Id<Binding>, message: string): void {
        design();
    }

    deprecation(binding: Id<Binding>): string | null {
        design();
    }

    mark(this: mut<Tree>, mark: Mark): uint32 {
        design();
    }

    from(this: mut<Tree>, number: uint32): void {
        design();
    }

    markAt(number: uint32): Mark | null {
        design();
    }
    /** [lld] Reserve the native function expression with the current source mark. */
    reserveFunction(this: mut<Tree>): Id<Expression> {
        design();
    }

    /** [lld] Fill that position with the completed native routine without changing its creation mark. */
    completeFunction(this: mut<Tree>, id: Id<Expression>, value: Arrow | Anonymous): void {
        design();
    }

    ofExpression(id: Id<Expression>): uint32 {
        design();
    }
    ofStatement(id: Id<Statement>): uint32 {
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

    identity(block: Block, position: uint32): Id<Statement> {
        design();
    }

    statement(block: Block, position: uint32): Statement {
        design();
    }
}

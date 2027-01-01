/** [lld] Keep the form of each expression in the parallel row at its id. On exposing a text descriptor, record a span on that row, preserving its native place and its evaluation. */
/** [lld] A projection of a text span has the same form as a span input. Record it at insertion. It has no String place. */
/** [lld] Keep a text span distinct from both a comptime text and a String place. A span reference permits a read and a String construction, never a pointer to String. */
import type { owned } from "@platform/core";
/** [lld] Take ownership of each incoming statement and expression. Inspect an expression to build its form, then move the union directly into the row table. */
import type { List } from "@platform/list";
import { Comments } from "./comments.js";
import { design } from "../../design.js";
import { Id } from "@base/identity/id";
import { type ImplicitlyCopyable, type mut, type uint32, is } from "@platform/core";
import { Load, type Expression } from "./expression.js";
import type { IdList } from "@base/identity/list";
import type { Binding } from "./binding.js";
import { Block } from "./block.js";
import type { Item, Method, StructField } from "./item.js";
import { Rows } from "./rows.js";
import type { Deprecation } from "./routine.js";
import type { MatchCase, Statement } from "./statement.js";
import type { Parameter, Type, TypeParameter } from "./type.js";

/** [lld] How Mojo reaches the place of an expression. A followed place is a native variable, receiver or member of another followed place. The projection carries an actual borrowed pointer and its mutability. */
export class PlaceForm implements ImplicitlyCopyable {
    readonly followed: boolean;
    /** [lld] A name bound with `ref`, or a field behind one. Mojo moves nothing out of it. */
    readonly lent: boolean;
    readonly projection: Load | null;
    constructor(followed: boolean, lent: boolean, projection: Load | null) {
        design();
    }
}

/** [lld] Store the native form selected at construction. */
export class NativeForm implements ImplicitlyCopyable {
    readonly literal: boolean;
    readonly contextual: boolean;
    readonly staticText: boolean;
    readonly textSpan: boolean;
    readonly place: PlaceForm;
    constructor(literal: boolean, contextual: boolean, staticText: boolean, textSpan: boolean, place: PlaceForm) {
        design();
    }
}

export class Tree {
    declarations: Comments<Binding>;
    members: Comments<Method>;
    properties: Comments<StructField>;
    remarks: Comments<Statement>;
    bindings: Rows<Binding>;
    alternatives: List<string>;
    expressions: Rows<Expression>;
    parameters: Rows<Parameter>;
    fields: Rows<StructField>;
    methods: Rows<Method>;
    cases: Rows<MatchCase>;
    types: Rows<Type>;
    typeParameters: Rows<TypeParameter>;
    usesIdentity: boolean;
    items: Rows<Item>;
    notes: Rows<Deprecation>;
    constructor() {
        design();
    }
    /** [lld] Whether an expression names this binding. The printer writes `_` for a name that nothing uses, and `except:` for an unused error. */
    used(binding: Id<Binding>): boolean {
        design();
    }
    /** [lld] Register a text constant or a span input before creating references to the binding. */
    markText(this: mut<Tree>, binding: Id<Binding>, span: boolean): void {
        design();
    }
    /** [lld] The name is bound with `ref`. Called before the first reference to it. */
    markLent(this: mut<Tree>, binding: Id<Binding>): void {
        design();
    }
    /** [lld] The struct is a read of a union with this number of origins. */
    markView(this: mut<Tree>, binding: Id<Binding>, count: uint32): void {
        design();
    }
    viewOrigins(binding: Id<Binding>): uint32 {
        design();
    }
    /** [lld] The struct gives its loans for change the erased origin. See Layout.erasesChanges. */
    markErased(this: mut<Tree>, binding: Id<Binding>): void {
        design();
    }
    erasesChanges(binding: Id<Binding>): boolean {
        design();
    }
    /** [lld] The declared type of a variable that Mojo does not convert other origins to. Every assignment converts its value to this type. */
    markExact(this: mut<Tree>, binding: Id<Binding>, type: Id<Type>): void {
        design();
    }
    exactType(binding: Id<Binding>): Id<Type> | null {
        design();
    }
    /** [lld] Record the Keep whose content this expression shows, at the creation of the expression. */
    markKept(this: mut<Tree>, content: Id<Expression>, home: Id<Expression>): void {
        design();
    }
    /** [lld] The Keep behind this expression, or null. A move takes the value out of the Keep and never out of the place that it shows. */
    keptIn(content: Id<Expression>): Id<Expression> | null {
        design();
    }
    /** [lld] A variable whose type is a parameter. It only moves, also where the body was selected for a number. */
    markPassing(this: mut<Tree>, binding: Id<Binding>): void {
        design();
    }

    passes(value: Id<Expression>): boolean {
        design();
    }
    /** [lld] The read loan of a value whose type is a parameter: a StringSpan, a number or a pointer. */
    markLoan(this: mut<Tree>, binding: Id<Binding>, type: Id<Type>): void {
        design();
    }

    asLoan(this: mut<Tree>, value: Id<Expression>, type: Id<Type>): Id<Expression> {
        design();
    }

    /** [lld] The parameter whose value the loan shows. Null for any other value. */
    loanOf(value: Id<Expression>): Id<Type> | null {
        design();
    }

    /** [lld] Record the shorter equivalent of a conditional when the surrounding declaration, assignment or return supplies its type. Both spellings evaluate exactly the same selected operands. */
    markTyped(this: mut<Tree>, value: Id<Expression>, short: Id<Expression>): void {
        design();
    }
    /** [lld] Use the registered form only in a typed destination. */
    withTarget(value: Id<Expression>): Id<Expression> {
        design();
    }
    // Unwrap only the literal constructor for a type already fixed by its context.
    contextual(id: Id<Expression>, expected: string): Id<Expression> {
        design();
    }

    form(id: Id<Expression>): NativeForm {
        design();
    }
    /** [lld] The single insertion point for native expressions. Publish its form at the same position as the row. Record literal, contextual list and static text separately. A choice is static text exactly when both children are. Read prior child forms in constant time and never inspect a finished subtree to guess how a value is represented. */
    asSpan(this: mut<Tree>, id: Id<Expression>): Id<Expression> {
        design();
    }
    addExpression(this: mut<Tree>, row: owned<Expression>): Id<Expression> {
        design();
    }
    addStatement(this: mut<Tree>, statement: owned<Statement>): Id<Statement> {
        design();
    }
    statementAt(id: Id<Statement>): Statement {
        design();
    }
    block(this: mut<Tree>, statements: IdList<Statement>): Block {
        design();
    }
    /** [lld] Keep statement identity, including comments, when a block is included in another one. */
    statementId(block: Block, position: uint32): Id<Statement> {
        design();
    }
    statement(block: Block, position: uint32): Statement {
        design();
    }
}

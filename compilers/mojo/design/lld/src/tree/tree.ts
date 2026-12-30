import type { ImplicitlyCopyable } from "@platform/core";
import type { Load } from "./expression.js";
import { design } from "../../design.js";
import type { SourceSite } from "@program/rows/program";
import type { Id } from "@base/identity/id";
import type { IdList } from "@base/identity/list";
import type { mut, uint32 } from "@platform/core";
import type { Binding } from "./binding.js";
import { Block } from "./block.js";
import type { Expression } from "./expression.js";
import type { Item, Method, StructField } from "./item.js";
import { Rows } from "./rows.js";
import type { Deprecation } from "./routine.js";
import type { MatchCase, Statement } from "./statement.js";
import type { Parameter, Type } from "./type.js";

/** [lld] Store the native form selected at construction. The projection carries an actual borrowed pointer and its mutability. A followed place is a native variable, receiver or member of another followed place. */
export class NativeForm implements ImplicitlyCopyable {
    readonly literal: boolean;
    readonly contextual: boolean;
    readonly staticText: boolean;
    readonly followed: boolean;
    readonly projection: Load | null;
    constructor(
        literal: boolean,
        contextual: boolean,
        staticText: boolean,
        followed: boolean,
        projection: Load | null,
    ) {
        this.literal = literal;
        this.contextual = contextual;
        this.staticText = staticText;
        this.followed = followed;
        this.projection = projection;
    }
}

export class Tree {
    /** [lld] The single insertion point for native expressions. Publish its form at the same position as the row. Record literal, contextual list and static text separately. A choice is static text exactly when both children are. Read prior child forms in constant time and never inspect a finished subtree to guess how a value is represented. */
    addExpression(this: mut<Tree>, row: Expression): Id<Expression> {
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
    /** [lld] The creation-time form of this value. */
    form(id: Id<Expression>): NativeForm {
        design();
    }
    /** [lld] Register a binding known to hold a source text constant before creating references to it. */
    markText(this: mut<Tree>, binding: Id<Binding>): void {
        design();
    }

    bindings: Rows<Binding>;
    expressions: Rows<Expression>;
    parameters: Rows<Parameter>;
    fields: Rows<StructField>;
    methods: Rows<Method>;
    cases: Rows<MatchCase>;
    types: Rows<Type>;
    /** [lld] The first field that a move takes out of a Keep whose type Mojo ends by itself. `emitSelected` refuses the program there with MOJO_MOVE. */
    hole: SourceSite | null;
    /** True as soon as an emitted import requests the project identity. */
    usesIdentity: boolean;
    items: Rows<Item>;
    notes: Rows<Deprecation>;

    constructor() {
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

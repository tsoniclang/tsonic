import { design } from "../../design.js";
import { Id } from "@base/identity/id";
import type { IdList } from "@base/identity/list";
import type { mut, uint32 } from "@platform/core";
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

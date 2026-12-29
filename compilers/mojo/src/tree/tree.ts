import type { Id } from "@base/identity/id";
import type { IdList } from "@base/identity/list";
import type { mut, uint32 } from "@platform/core";
import type { Binding } from "./binding.js";
import { Block } from "./block.js";
import type { Expression } from "./expression.js";
import type { Item, Method, StructField } from "./item.js";
import { Rows } from "./rows.js";
import type { Deprecation } from "./routine.js";
import { Run } from "./run.js";
import type { MatchCase, Statement } from "./statement.js";
import type { Parameter, Type } from "./type.js";

// One output module. Its items are printed in the order in which they were added.
export class Tree {
    bindings: Rows<Binding>;
    expressions: Rows<Expression>;
    parameters: Rows<Parameter>;
    fields: Rows<StructField>;
    methods: Rows<Method>;
    cases: Rows<MatchCase>;
    types: Rows<Type>;
    private statements: Rows<Statement>;
    /** True as soon as an emitted import requests the project identity. */
    usesIdentity: boolean;
    items: Rows<Item>;
    notes: Rows<Deprecation>;

    constructor() {
        this.usesIdentity = false;
        this.bindings = new Rows<Binding>();
        this.expressions = new Rows<Expression>();
        this.parameters = new Rows<Parameter>();
        this.fields = new Rows<StructField>();
        this.methods = new Rows<Method>();
        this.cases = new Rows<MatchCase>();
        this.types = new Rows<Type>();
        this.statements = new Rows<Statement>();
        this.items = new Rows<Item>();
        this.notes = new Rows<Deprecation>();
    }

    addStatement(this: mut<Tree>, statement: Statement): Id<Statement> {
        return this.statements.add(statement);
    }

    statementAt(id: Id<Statement>): Statement {
        return this.statements.at(id);
    }

    block(this: mut<Tree>, statements: IdList<Statement>): Block {
        const run = this.statements.run(statements);
        return new Block(run.first, run.count);
    }

    statement(block: Block, position: uint32): Statement {
        return this.statements.at(this.statements.item(new Run<Statement>(block.first, block.count), position));
    }
}

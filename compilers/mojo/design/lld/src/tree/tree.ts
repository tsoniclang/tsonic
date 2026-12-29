import { design } from "../../design.js";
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

export class Tree {
    bindings: Rows<Binding>;
    expressions: Rows<Expression>;
    parameters: Rows<Parameter>;
    fields: Rows<StructField>;
    methods: Rows<Method>;
    cases: Rows<MatchCase>;
    types: Rows<Type>;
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

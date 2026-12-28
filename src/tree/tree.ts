import type { Id } from "@base/identity/id";
import type { IdList } from "@base/identity/list";
import { PairIndex } from "@base/identity/pair-index";
import { type ImplicitlyCopyable, is, type mut, type uint32 } from "@platform/core";
import type { Binding } from "./binding.js";
import { Block } from "./block.js";
import { Binary, type Expression, Reference } from "./expression.js";
import type { Item, Method, StructField } from "./item.js";
import { Rows } from "./rows.js";
import type { Deprecation } from "./routine.js";
import { Run } from "./run.js";
import { IntegerLiteral } from "./literal.js";
import { operatorEqual } from "./operator.js";
import { If, type Statement } from "./statement.js";
import type { Parameter, Type } from "./type.js";

// One output module. Its items are printed in the order in which they were added.
export class Tree {
    bindings: Rows<Binding>;
    expressions: Rows<Expression>;
    parameters: Rows<Parameter>;
    fields: Rows<StructField>;
    methods: Rows<Method>;
    types: Rows<Type>;
    private statements: Rows<Statement>;
    items: Rows<Item>;
    notes: Rows<Deprecation>;

    constructor() {
        this.bindings = new Rows<Binding>();
        this.expressions = new Rows<Expression>();
        this.parameters = new Rows<Parameter>();
        this.fields = new Rows<StructField>();
        this.methods = new Rows<Method>();
        this.types = new Rows<Type>();
        this.statements = new Rows<Statement>();
        this.items = new Rows<Item>();
        this.notes = new Rows<Deprecation>();
    }

    addStatement(this: mut<Tree>, statement: Statement): Id<Statement> { return this.statements.add(statement); }

    statementAt(id: Id<Statement>): Statement { return this.statements.at(id); }

    block(this: mut<Tree>, statements: IdList<Statement>): Block {
        const run = this.statements.run(statements);
        return new Block(run.first, run.count);
    }

    statement(block: Block, position: uint32): Statement {
        return this.statements.at(this.statements.item(new Run<Statement>(block.first, block.count), position));
    }
}

// A native view of a complete if/else chain. The existing blocks keep their
// exits. No test, binding or declaration is moved across a statement.
export class Match implements ImplicitlyCopyable {
    readonly subject: Id<Binding>;
    readonly first: If;
    readonly count: uint32;

    constructor(subject: Id<Binding>, first: If, count: uint32) {
        this.subject = subject;
        this.first = first;
        this.count = count;
    }
}

export function matching(tree: Tree, first: If): Match | null {
    if (first.no === null || first.no.count !== 1) return null;
    let row = first;
    let count: uint32 = 0;
    let subject: Id<Binding> | null = null;
    let seen = new PairIndex();
    while (true) {
        const test = tree.expressions.at(row.test);
        if (!is<Binary>(test) || !test.operator.same(operatorEqual)) break;
        const place = tree.expressions.at(test.left);
        const pattern = tree.expressions.at(test.right);
        if (!is<Reference>(place) || !is<IntegerLiteral>(pattern)) break;
        if (subject !== null && !subject.same(place.binding)) break;
        if (seen.insert(pattern.high, pattern.low, count) !== null) return null;
        subject = place.binding;
        count += 1;
        const other = row.no;
        if (other === null || other.count !== 1) break;
        const next = tree.statement(other, 0);
        if (!is<If>(next)) break;
        row = next;
    }
    return count > 1 && subject !== null ? new Match(subject, first, count) : null;
}

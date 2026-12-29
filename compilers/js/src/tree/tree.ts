import { PairIndex } from "@base/identity/pair-index";
import { Arena } from "@base/identity/arena";
import { Id } from "@base/identity/id";
import type { IdList } from "@base/identity/list";
import type { mut, uint32 } from "@platform/core";
import type { Binding, Label } from "./binding.js";
import { Block } from "./block.js";
import type { Anonymous, Arrow, Expression, FieldValue } from "./expression.js";
import { type Mark, RowMarks } from "./mark.js";
import type { Method, ModuleItem } from "./module.js";
import { Rows } from "./rows.js";
import { Run } from "./run.js";
import type { Case, Statement } from "./statement.js";

// One output module. Its items are printed in the order in which they were added.
export class Tree {
    readonly home: string;
    bindings: Rows<Binding>;
    private deprecated: PairIndex;
    private messages: Rows<string>;
    labels: Rows<Label>;
    expressions: Rows<Expression>;
    fields: Rows<FieldValue>;
    cases: Rows<Case>;
    private statements: Rows<Statement>;
    properties: Rows<string>;
    methods: Rows<Method>;
    items: Rows<ModuleItem>;
    // A mark has a number: one more than its position here. Zero stands for no mark.
    private marks: Arena<Mark>;
    // The number for what is added now.
    current: uint32;
    private ofExpressions: RowMarks;
    private ofStatements: RowMarks;

    constructor(home: string) {
        this.home = home;
        this.bindings = new Rows<Binding>();
        this.deprecated = new PairIndex();
        this.messages = new Rows<string>();
        this.labels = new Rows<Label>();
        this.expressions = new Rows<Expression>();
        this.fields = new Rows<FieldValue>();
        this.cases = new Rows<Case>();
        this.statements = new Rows<Statement>();
        this.properties = new Rows<string>();
        this.methods = new Rows<Method>();
        this.items = new Rows<ModuleItem>();
        this.marks = new Arena<Mark>();
        this.current = 0;
        this.ofExpressions = new RowMarks();
        this.ofStatements = new RowMarks();
    }

    deprecate(this: mut<Tree>, binding: Id<Binding>, message: string): void {
        this.deprecated.insert(binding.position, 0, this.messages.add(message).position);
    }

    deprecation(binding: Id<Binding>): string | null {
        const index = this.deprecated.lookup(binding.position, 0);
        return index === null ? null : this.messages.row(index);
    }

    // The number of a mark. The same mark twice in a row has one number.
    mark(this: mut<Tree>, mark: Mark): uint32 {
        const count = this.marks.count();
        if (count === 0 || !this.marks.at(new Id<Mark>(count - 1)).same(mark)) {
            this.marks.add(mark);
        }
        return this.marks.count();
    }

    // What is added from now on has the mark with this number.
    from(this: mut<Tree>, number: uint32): void {
        if (number === this.current) {
            return;
        }
        this.ofExpressions.fill(this.expressions.count(), this.current);
        this.ofStatements.fill(this.statements.count(), this.current);
        this.current = number;
    }

    markAt(number: uint32): Mark | null {
        return number === 0 ? null : this.marks.at(new Id<Mark>(number - 1));
    }
    reserveFunction(this: mut<Tree>): Id<Expression> {
        return this.expressions.reserve();
    }

    completeFunction(this: mut<Tree>, id: Id<Expression>, value: Arrow | Anonymous): void {
        this.expressions.complete(id, value);
    }

    ofExpression(id: Id<Expression>): uint32 {
        return this.ofExpressions.at(id.position, this.current);
    }
    ofStatement(id: Id<Statement>): uint32 {
        return this.ofStatements.at(id.position, this.current);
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

    identity(block: Block, position: uint32): Id<Statement> {
        return this.statements.item(new Run<Statement>(block.first, block.count), position);
    }

    statement(block: Block, position: uint32): Statement {
        return this.statements.at(this.identity(block, position));
    }
}

import { PairIndex } from "@base/identity/pair-index";
import type { Mark } from "./attribute.js";
import type { Id } from "@base/identity/id";
import type { IdList } from "@base/identity/list";
import type { mut, uint32 } from "@platform/core";
import type { Binding } from "./binding.js";
import { Block } from "./block.js";
import type { Expression, Mapping, Initializer, Projection, VariantPath } from "./expression.js";
import type { PublicName, Item, TraitMethod, Variant } from "./item.js";
import { Rows } from "./rows.js";
import { Run } from "./run.js";
import type { Destination, Statement } from "./statement.js";
import type { Parameter, Type } from "./type.js";

// One output module. Its items are printed in the order in which they were added.
export class Tree {
    publicNames: Rows<PublicName>;
    getters: Rows<string>;
    attributes: Rows<Mark>;
    bindings: Rows<Binding>;
    expressions: Rows<Expression>;
    initializers: Rows<Initializer>;
    types: Rows<Type>;
    typeIndex: PairIndex;
    parameters: Rows<Parameter>;
    private statements: Rows<Statement>;
    items: Rows<Item>;
    destinations: Rows<Destination>;
    methods: Rows<TraitMethod>;
    variants: Rows<Variant>;
    projections: Rows<Projection>;
    mappings: Rows<Mapping>;
    tags: Rows<VariantPath>;

    constructor() {
        this.publicNames = new Rows<PublicName>();
        this.getters = new Rows<string>();
        this.attributes = new Rows<Mark>();
        this.bindings = new Rows<Binding>();
        this.initializers = new Rows<Initializer>();
        this.expressions = new Rows<Expression>();
        this.types = new Rows<Type>();
        this.typeIndex = new PairIndex();
        this.parameters = new Rows<Parameter>();
        this.statements = new Rows<Statement>();
        this.items = new Rows<Item>();
        this.destinations = new Rows<Destination>();
        this.methods = new Rows<TraitMethod>();
        this.variants = new Rows<Variant>();
        this.projections = new Rows<Projection>();
        this.mappings = new Rows<Mapping>();
        this.tags = new Rows<VariantPath>();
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

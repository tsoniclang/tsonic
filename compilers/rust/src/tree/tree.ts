import { Hold } from "./statement.js";
import type { ClosureCase } from "./expression.js";
import { Queues } from "./work.js";
import type { DriverCalls } from "./driver.js";
import { Uint32Vector } from "@base/identity/uint32-vector";
import { Usage } from "./usage.js";
import { PairIndex } from "@base/identity/pair-index";
import type { StoredField, Supplier, PublicName, Item, TraitMethod, Variant } from "./item.js";

import type { Mark } from "./attribute.js";
import { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import { Error, is, type mut, type uint32 } from "@platform/core";
import { Binding, type LocalName } from "./binding.js";
import { Block } from "./block.js";
import {
    Address,
    IfValue,
    TailValue,
    Variable,
    Load,
    type Expression,
    type Mapping,
    type TemplatePart,
    type Initializer,
    type Projection,
    type VariantPath,
} from "./expression.js";

import { Rows } from "./rows.js";
import { Run } from "./run.js";
import {
    Branch,
    PushItem,
    Grow,
    Store,
    Return,
    Guarded,
    Evaluate,
    Destroy,
    End,
    Cases,
    Assign,
    CatchError,
    Decompose,
    Handled,
    Jump,
    Pair,
    localJump,
    type Pause,
    repeatLoop,
    Resume,
    type MatchArm,
    Delivery,
    Request,
    type Repeat,
    type Destination,
    type Statement,
} from "./statement.js";
import type { Parameter, Type } from "./type.js";

// One output module. Its items are printed in the order in which they were added.
export class Tree {
    driver: DriverCalls | null;
    unicodeModule: boolean;
    childBoundary: boolean;
    usesAlloc: boolean;
    usage: Usage;
    activeArm: Id<Expression> | null;
    joint: PairIndex;
    publicNames: Rows<PublicName>;

    constants: PairIndex;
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
    private statements: Rows<Statement>;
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

    private patterns: PairIndex;

    bindPattern(this: mut<Tree>, slot: Id<Binding>): void {
        this.patterns.insert(slot.position, 0, 1);
    }

    declared(slot: Id<Binding>): boolean {
        return this.inlined(slot) || this.patterns.lookup(slot.position, 0) !== null;
    }

    private nested: Uint32Vector;

    substitute(this: mut<Tree>, slot: Id<Binding>, value: Id<Expression>): void {
        this.nested.extend(slot.position + 1);
        this.nested.replace(slot.position, value.position + 1);
    }

    inlined(slot: Id<Binding>): boolean {
        return slot.position < this.nested.count() && this.nested.at(slot.position) !== 0;
    }

    read(this: mut<Tree>, slot: Id<Binding>): Id<Expression> {
        if (this.inlined(slot)) {
            return new Id<Expression>(this.nested.at(slot.position) - 1);
        }
        if (this.bindings.at(slot).local !== null || this.liveFlag(slot)) {
            this.observed.insert(slot.position, 0, 1);
        }
        return this.expressions.add(new Variable(slot));
    }

    dereference(this: mut<Tree>, pointer: Id<Expression>): Id<Expression> {
        const source = this.expressions.at(pointer);
        if (is<Address>(source)) {
            return source.place;
        }
        return this.expressions.add(new Load(pointer, false));
    }

    private placeWrites: Uint32Vector;
    private observed: PairIndex;
    private initialStores: Uint32Vector;
    private overwrittenStores: PairIndex;

    overwritten(place: Id<Expression>): boolean {
        return this.overwrittenStores.lookup(place.position, 0) !== null;
    }

    private storeName(row: Statement): Id<Binding> | null {
        if (!is<Store>(row)) {
            return null;
        }
        const place = this.expressions.at(row.place);
        if (!is<Variable>(place) || this.bindings.at(place.name).local === null) {
            return null;
        }
        return place.name;
    }

    // Retain the initializer and its effects even when a later store precedes
    // the first use of that binding. The attribute belongs to that store.
    private remember(this: mut<Tree>, row: Store): void {
        const name = this.storeName(row);
        if (name === null || this.observedName(name)) {
            return;
        }
        this.initialStores.extend(name.position + 1);
        const previous = this.initialStores.at(name.position);
        if (previous !== 0) {
            this.overwrittenStores.insert(previous - 1, 0, 1);
        }
        this.initialStores.replace(name.position, row.place.position + 1);
    }

    observedName(id: Id<Binding>): boolean {
        return this.observed.lookup(id.position, 0) !== null;
    }

    markWrite(this: mut<Tree>, id: Id<Binding>): void {
        if (!this.reference(id)) {
            this.writeBinding(id, true);
        }
    }

    private writeBinding(this: mut<Tree>, id: Id<Binding>, repeated: boolean): void {
        this.placeWrites.extend(id.position + 1);
        const count = this.placeWrites.at(id.position);
        const writes: uint32 = repeated ? 2 : 1;
        this.placeWrites.replace(id.position, count + writes);
    }

    private assigned(this: mut<Tree>, id: Id<Binding> | null, repeated: boolean): void {
        if (id !== null && this.bindings.at(id).local !== null) {
            this.writeBinding(id, repeated);
        }
    }

    // Destinations printed without going through a place expression.
    private destinationsOf(this: mut<Tree>, row: Statement, loop: boolean): void {
        if (is<Store>(row)) {
            const place = this.expressions.at(row.place);
            if (is<Variable>(place)) {
                const name = place.name;
                const wanted = this.bindings.at(name).wanted;
                if (wanted !== null && wanted === "part") {
                    this.writeBinding(name, loop);
                }
            }
            this.remember(row);
        } else if (is<Handled>(row)) {
            this.assigned(row.error, loop);
        } else if (is<Hold>(row)) {
            this.assigned(row.target, false);
        } else if (is<Assign>(row)) {
            this.assigned(row.target, loop);
        } else if (is<Delivery>(row)) {
            this.assigned(row.target, loop);
        } else if (is<Request>(row)) {
            this.assigned(row.target, loop);
        } else if (is<Pair>(row)) {
            this.assigned(row.first, loop);
            this.assigned(row.second, loop);
        } else if (is<Decompose>(row)) {
            const form = row.pattern;
            const repeated = loop && (form === null || !form.declare);
            for (let i: uint32 = 0; i < row.named.count; i += 1) {
                const target = this.destinations.at(this.destinations.item(row.named, i)).target;
                this.assigned(target, repeated);
            }
            const rest = row.rest;
            if (rest === null) {
                return;
            }
            this.assigned(rest.count, repeated);
            this.assigned(rest.tail, repeated);
            this.assigned(rest.skipped, repeated);
        }
    }

    // Two writes in different arms need not reach one another. Until shared
    // grants that case, use a role only for a single recorded initialization.
    localName(id: Id<Binding>): LocalName | null {
        const name = this.bindings.at(id).local;
        if (name === null || name.authored) {
            return name;
        }
        const writes: uint32 = id.position < this.placeWrites.count() ? this.placeWrites.at(id.position) : 0;
        const first: uint32 = name.input ? 0 : 1;
        return this.observedName(id) && writes === first ? name : null;
    }

    mutable(id: Id<Binding>): boolean {
        const writes: uint32 = id.position < this.placeWrites.count() ? this.placeWrites.at(id.position) : 0;
        if (this.receiver(id)) {
            return writes !== 0;
        }
        const source = this.bindings.at(id).local;
        if (source !== null) {
            return source.input ? writes !== 0 : writes > 1;
        }
        const name = this.bindings.at(id).wanted;
        if (name === null) {
            return writes !== 0;
        }
        if (name === "environment") {
            return false;
        }
        return name !== "part" || writes > 1;
    }

    liveFlag(id: Id<Binding>): boolean {
        const name = this.bindings.at(id).wanted;
        return name !== null && name === "live";
    }

    private references: Uint32Vector;
    private receivers: Uint32Vector;

    markReceiver(this: mut<Tree>, id: Id<Binding>): void {
        this.receivers.extend(id.position + 1);
        this.receivers.replace(id.position, 1);
    }

    receiver(id: Id<Binding>): boolean {
        return id.position < this.receivers.count() && this.receivers.at(id.position) !== 0;
    }

    // The checked position is private to this round and names one
    // element of one source. Keep the iterator's reference beside it.
    private elements: Uint32Vector;

    bindElement(this: mut<Tree>, at: Id<Binding>): void {
        const item = this.bindings.add(new Binding(null, null, false, null));
        this.markReference(item);
        this.elements.extend(at.position + 1);
        this.elements.replace(at.position, item.position + 1);
    }

    element(at: Id<Binding>): Id<Binding> | null {
        if (at.position >= this.elements.count()) {
            return null;
        }
        const item = this.elements.at(at.position);
        return item === 0 ? null : new Id<Binding>(item - 1);
    }

    markReference(this: mut<Tree>, id: Id<Binding>): void {
        this.references.extend(id.position + 1);
        this.references.replace(id.position, 1);
    }

    isReference(value: Id<Expression>): boolean {
        const row = this.expressions.at(value);
        if (is<Address>(row)) {
            return row.reference;
        }
        if (is<TailValue>(row)) {
            return this.isReference(row.value);
        }
        if (is<IfValue>(row)) {
            const arm = row.yes;
            return arm !== null && this.isReference(arm) && this.isReference(row.no);
        }
        return is<Variable>(row) && this.reference(row.name);
    }

    reference(id: Id<Binding>): boolean {
        return id.position < this.references.count() && this.references.at(id.position) !== 0;
    }

    constructor() {
        this.driver = null;
        this.unicodeModule = false;
        this.childBoundary = false;
        this.usesAlloc = false;
        this.usage = new Usage();
        this.activeArm = null;
        this.joint = new PairIndex();
        this.labels = new PairIndex();
        this.patterns = new PairIndex();
        this.nested = new Uint32Vector(0xffff_ffff);
        this.placeWrites = new Uint32Vector(0xffff_ffff);
        this.observed = new PairIndex();
        this.initialStores = new Uint32Vector(0xffff_ffff);
        this.overwrittenStores = new PairIndex();
        this.references = new Uint32Vector(0xffff_ffff);
        this.receivers = new Uint32Vector(0xffff_ffff);
        this.elements = new Uint32Vector(0xffff_ffff);
        this.constants = new PairIndex();
        this.publicNames = new Rows<PublicName>();
        this.getters = new Rows<string>();
        this.storage = new Rows<StoredField>();
        this.fields = new Rows<string>();
        this.parents = new Rows<string>();
        this.attributes = new Rows<Mark>();
        this.bindings = new Rows<Binding>();
        this.initializers = new Rows<Initializer>();
        this.expressions = new Rows<Expression>();
        this.queues = new Queues();
        this.types = new Rows<Type>();
        this.typeIndex = new PairIndex();
        this.parameters = new Rows<Parameter>();
        this.statements = new Rows<Statement>();
        this.items = new Rows<Item>();
        this.suppliers = new Rows<Supplier>();
        this.closures = new Rows<ClosureCase>();
        this.destinations = new Rows<Destination>();
        this.methods = new Rows<TraitMethod>();
        this.variants = new Rows<Variant>();
        this.projections = new Rows<Projection>();
        this.mappings = new Rows<Mapping>();
        this.templateParts = new Rows<TemplatePart>();
        this.arms = new Rows<MatchArm>();
        this.tags = new Rows<VariantPath>();
    }

    // Catch bindings are unique in this module. Waiting numbers are local to a body.
    private labels: PairIndex;

    caught(error: Id<Binding>): boolean {
        return this.labels.lookup(0, error.position) !== null;
    }

    pause(this: mut<Tree>, body: uint32, row: Pause): Id<Statement> {
        this.labels.insert(body + 1, row.number, 1);
        return this.statements.add(row);
    }

    saved(body: uint32, number: uint32): boolean {
        return this.labels.lookup(body + 1, number) !== null;
    }

    addStatement(this: mut<Tree>, statement: Statement, loop: boolean): Id<Statement> {
        this.destinationsOf(statement, loop);
        if (is<PushItem | Grow>(statement)) {
            const expr = this.expressions.at(is<PushItem>(statement) ? statement.target : statement.target);
            if (is<Variable>(expr)) {
                this.assigned(expr.name, true);
            }
        }
        if (is<Request>(statement)) {
            this.markWrite(statement.source);
        }
        if (is<CatchError>(statement)) {
            this.labels.insert(0, statement.target.position, 1);
        }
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

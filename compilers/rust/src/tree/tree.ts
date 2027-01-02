import { DirectField, ArgumentHome, EnvironmentHome, LiveHome, LocalHome, PartHome } from "./choices.js";
import type { CheckedPayload, ConditionTerm, ConditionChain } from "./statement.js";
import {
    Assign,
    Declare,
    Decompose,
    Delivery,
    type Destination,
    Grow,
    Handled,
    type HeldMatch,
    type HeldPart,
    Hold,
    Installed,
    type MatchArm,
    Pair,
    PushItem,
    Request,
    type Statement,
    Storage,
    Store,
} from "./statement.js";
import {
    Address,
    Binary,
    type ClosureCase,
    Excluded,
    type Expression,
    Global,
    IfValue,
    type Initializer,
    Field,
    Load,
    type Mapping,
    Negated,
    ObjectValue,
    Optional,
    Part,
    type Projection,
    TailValue,
    type TemplatePart,
    Truth,
    Variable,
    type VariantPath,
    Vector,
} from "./expression.js";
import { Character, Literal } from "./literal.js";
import { Queues } from "./work.js";
import type { DriverCalls } from "./driver.js";
import { Uint32Vector } from "@base/identity/uint32-vector";
import { Usage } from "./usage.js";
import { PairIndex } from "@base/identity/pair-index";
import type {
    Item,
    PublicName,
    FieldWord,
    StoredField,
    Supplier,
    ThreadCondition,
    TraitMethod,
    Variant,
    ViewMethod,
} from "./item.js";
import type { Mark } from "./attribute.js";
import { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import { TextIndex } from "@base/text/text-index";
import { concat, decimal } from "../platform/format.js";
import { Error, is, type mut, type owned, type uint32, move } from "@platform/core";
import { Binding, type LocalName } from "./binding.js";
import { Block } from "./block.js";
import { Rows } from "./rows.js";
import { Run } from "./run.js";
import type { Parameter, Type } from "./type.js";

// One output module. Its items are printed in the order in which they were added.
export class Tree {
    driver: DriverCalls | null;
    unicodeModule: boolean;
    moduleBoundary: boolean;
    preserveSpelling: boolean;
    usesAlloc: boolean;
    usage: Usage;
    inputCopies: Uint32Vector;
    lifetimes: Uint32Vector;
    activeArm: Id<Expression> | null;
    joint: PairIndex;
    pendingVariants: PairIndex;
    publicNames: Rows<PublicName>;

    constants: PairIndex;
    getters: Rows<string>;
    storage: Rows<StoredField>;
    fields: Rows<FieldWord>;
    parents: Rows<string>;
    comments: Rows<string>;
    terms: Rows<ConditionTerm>;
    chains: Rows<ConditionChain>;
    chainIndex: PairIndex;
    chain(test: Id<Expression>): ConditionChain | null {
        const key = this.chainIndex.lookup(test.position, 0);
        return key === null ? null : this.chains.row(key);
    }
    payloads: Rows<CheckedPayload>;
    payloadIndex: PairIndex;
    checkedPayload(test: Id<Expression>): CheckedPayload | null {
        const key = this.payloadIndex.lookup(test.position, 0);
        return key === null ? null : this.payloads.row(key);
    }
    otherPayload(test: Id<Expression>): CheckedPayload | null {
        const key = this.payloadIndex.lookup(test.position, 1);
        return key === null ? null : this.payloads.row(key);
    }
    notes: PairIndex;
    noteLines: Rows<Run<string>>;
    private statics: TextIndex;
    reserveStatic(this: mut<Tree>, name: string): void {
        if (this.statics.intern(name) === null) {
            throw new Error("Rust module name limit");
        }
    }
    staticName(this: mut<Tree>, stem: string): string {
        let word = stem;
        let suffix: uint32 = 2;
        while (this.statics.lookup(word) !== null) {
            word = concat(stem, concat("_", decimal(suffix)));
            suffix += 1;
        }
        this.reserveStatic(word);
        return word;
    }
    private labels: TextIndex;
    reserveLabel(this: mut<Tree>, name: string): void {
        if (this.labels.intern(name) === null) {
            throw new Error("Rust label limit");
        }
    }
    destination(word: string): string {
        return this.labels.lookup(word) === null ? word : concat("ts0_", word);
    }
    attributes: Rows<Mark>;
    bindings: Rows<Binding>;
    expressions: Rows<Expression>;
    initializers: Rows<Initializer>;
    queues: Queues;
    types: Rows<Type>;
    // File context of the routine type cache. Detached declarations use nominal paths.
    sourceModule: uint32 | null;
    typeIndex: PairIndex;
    parameters: Rows<Parameter>;
    private statements: Rows<Statement>;
    items: Rows<Item>;
    suppliers: Rows<Supplier>;
    closures: Rows<ClosureCase>;
    destinations: Rows<Destination>;
    methods: Rows<TraitMethod>;
    methodCopies: PairIndex;
    variants: Rows<Variant>;
    projections: Rows<Projection>;
    mappings: Rows<Mapping>;
    views: Rows<ViewMethod>;
    private viewIndex: TextIndex;

    // The first use of a conversion gives its method the arms. Every other use finds the same method.
    addView(this: mut<Tree>, row: ViewMethod): void {
        const key = concat(row.source, concat("::", row.name));
        if (this.viewIndex.lookup(key) === null) {
            this.viewIndex.intern(key);
            this.views.add(row);
        }
    }

    conditions: Rows<ThreadCondition>;
    templateParts: Rows<TemplatePart>;
    arms: Rows<MatchArm>;
    holds: Rows<HeldMatch>;
    heldParts: Rows<HeldPart>;
    tags: Rows<VariantPath>;

    private nested: Uint32Vector;

    redirect(this: mut<Tree>, slot: Id<Binding>, value: Id<Expression>): void {
        let original = this.bindings.at(slot);
        original.redirected = true;
        this.bindings.replace(slot, original);
        this.substitute(slot, value);
    }

    substitute(this: mut<Tree>, slot: Id<Binding>, value: Id<Expression>): void {
        this.nested.extend(slot.position + 1);
        this.nested.replace(slot.position, value.position + 1);
    }

    inlined(slot: Id<Binding>): boolean {
        return slot.position < this.nested.count() && this.nested.at(slot.position) !== 0;
    }

    private mixedHomes: PairIndex;

    markMixed(this: mut<Tree>, slot: Id<Binding>): void {
        if (!this.mixed(slot)) {
            this.mixedHomes.insert(slot.position, 0, 1);
        }
    }

    mixed(slot: Id<Binding>): boolean {
        return this.mixedHomes.lookup(slot.position, 0) !== null;
    }

    // A use of a captured binding reads the environment which holds it.
    private enters(this: mut<Tree>, slot: Id<Binding>): void {
        this.readCounts.extend(slot.position + 1);
        const before = this.readCounts.at(slot.position);
        this.readCounts.replace(slot.position, before + 1);
        const target = this.bindings.at(slot);
        const role = target.role;
        if (role !== null && is<PartHome>(role)) {
            this.retainPart(slot);
        }
        const capture = target.capture;
        if (capture !== null) {
            this.observed.insert(capture.receiver.position, 0, 1);
        }
    }

    receiverUse(this: mut<Tree>, slot: Id<Binding>, take: boolean, write: boolean): Id<Expression> {
        if (this.inlined(slot) || (!take && !write)) {
            return this.read(slot);
        }
        this.enters(slot);
        if (this.bindings.at(slot).local !== null || this.liveFlag(slot)) {
            this.observed.insert(slot.position, 0, 1);
        }
        let access = new Variable(slot);
        access.ordinal = this.reads(slot);
        access.take = take;
        access.write = write;
        return this.expressions.add(access);
    }

    read(this: mut<Tree>, slot: Id<Binding>): Id<Expression> {
        if (this.inlined(slot)) {
            return new Id<Expression>(this.nested.at(slot.position) - 1);
        }
        this.enters(slot);
        if (this.bindings.at(slot).local !== null || this.liveFlag(slot)) {
            this.observed.insert(slot.position, 0, 1);
        }
        let access = new Variable(slot);
        access.ordinal = this.reads(slot);
        return this.expressions.add(access);
    }

    loanPlace(this: mut<Tree>, loan: Id<Expression>): Id<Expression> {
        return this.expressions.add(new Load(loan, true));
    }

    dereference(this: mut<Tree>, pointer: Id<Expression>): Id<Expression> {
        const source = this.expressionAt(pointer);
        if (is<Address>(source)) {
            return source.place;
        }
        return this.expressions.add(new Load(pointer, false));
    }

    private placeWrites: Uint32Vector;
    private observed: PairIndex;

    // A value without an effect, a move or a failure. Nothing is lost when it is not calculated.
    quiet(id: Id<Expression>): boolean {
        const row = this.expressionAt(id);
        if (is<Truth | Literal | Character | Excluded>(row)) {
            return true;
        }
        if (is<Global>(row)) {
            return !row.lazy;
        }
        if (is<Negated>(row)) {
            return this.quiet(row.value);
        }
        if (is<Optional>(row)) {
            const value = row.value;
            return value === null || this.quiet(value);
        }
        if (is<IfValue>(row)) {
            const yes = row.yes;
            const test = is<Variable>(this.expressionAt(row.test)) || this.quiet(row.test);
            return row.present === null && yes !== null && test && this.quiet(yes) && this.quiet(row.no);
        }
        if (is<ObjectValue>(row)) {
            return row.fields.count === 0 && !row.identity;
        }
        if (is<Vector>(row)) {
            for (let i: uint32 = 0; i < row.elements.count; i += 1) {
                if (!this.quiet(this.expressions.item(row.elements, i))) {
                    return false;
                }
            }
            return true;
        }
        return is<Binary>(row) && row.operator.compares() && this.quiet(row.left) && this.quiet(row.right);
    }

    private lentPlaces: PairIndex;

    expressionAt(id: Id<Expression>): Expression {
        const other = this.lentPlaces.count() === 0 ? null : this.lentPlaces.lookup(id.position, 0);
        return this.expressions.at(other === null ? id : new Id<Expression>(other));
    }

    // A held arm lends its parts at once. A place that named such a part is reached through that loan.
    reachThrough(this: mut<Tree>, place: Id<Expression>, loan: Id<Expression>): void {
        const whole = this.loanPlace(loan);
        this.lentPlaces.insert(place.position, 0, whole.position);
    }

    reads(id: Id<Binding>): uint32 {
        return id.position < this.readCounts.count() ? this.readCounts.at(id.position) : 0;
    }

    private readCounts: Uint32Vector;
    private unreadStarts: PairIndex;

    leaveStart(this: mut<Tree>, id: Id<Binding>): void {
        this.unreadStarts.insert(id.position, 0, 1);
    }

    unreadStart(id: Id<Binding>): boolean {
        return this.unreadStarts.lookup(id.position, 0) !== null;
    }

    retainPart(this: mut<Tree>, id: Id<Binding>): void {
        this.observed.insert(id.position, 0, 1);
    }

    unusedPart(id: Id<Binding>): boolean {
        const role = this.bindings.at(id).role;
        return role !== null && is<PartHome>(role) && !this.mixed(id) && !this.observedName(id);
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

    // The depth of the loops around the declaration of a binding, counted from one.
    private declaredDepths: Uint32Vector;

    private declareAt(this: mut<Tree>, id: Id<Binding>, depth: uint32): void {
        this.declaredDepths.extend(id.position + 1);
        this.declaredDepths.replace(id.position, depth + 1);
    }

    // A round of a loop that declares a binding writes a new one each time.
    private assigned(this: mut<Tree>, id: Id<Binding> | null, depth: uint32): void {
        if (id !== null && this.bindings.at(id).local !== null) {
            const own = id.position < this.declaredDepths.count() && this.declaredDepths.at(id.position) === depth + 1;
            this.writeBinding(id, depth !== 0 && !own);
        }
    }

    // Destinations printed without going through a place expression.
    private destinationsOf(this: mut<Tree>, row: Statement, depth: uint32): void {
        if (is<Declare | Storage>(row)) {
            this.declareAt(is<Declare>(row) ? row.variable.name : row.variable.name, depth);
        } else if (is<Store>(row)) {
            const place = this.expressionAt(row.place);
            if (is<Variable>(place)) {
                const name = place.name;
                const target = this.bindings.at(name);
                const role = target.role;
                if ((target.local !== null && row.authored === null) || (role !== null && is<PartHome>(role))) {
                    this.writeBinding(name, depth !== 0);
                }
            }
        } else if (is<Handled>(row)) {
            this.assigned(row.error, 0);
        } else if (is<Hold>(row)) {
            this.assigned(row.target, 0);
        } else if (is<Assign>(row)) {
            if (!row.assembly) {
                this.assigned(row.target, depth);
            }
        } else if (is<Delivery>(row)) {
            this.assigned(row.target, depth);
        } else if (is<Request>(row)) {
            this.assigned(row.target, depth);
        } else if (is<Pair>(row)) {
            this.assigned(row.first, depth);
            this.assigned(row.second, depth);
        } else if (is<Decompose>(row)) {
            const form = row.pattern;
            const at: uint32 = form !== null && form.declare ? 0 : depth;
            for (let i: uint32 = 0; i < row.named.count; i += 1) {
                const target = this.destinations.at(this.destinations.item(row.named, i)).target;
                this.assigned(target, at);
            }
            const rest = row.rest;
            if (rest === null) {
                return;
            }
            this.assigned(rest.count, at);
            this.assigned(rest.tail, at);
            this.assigned(rest.skipped, at);
        }
    }

    // A synthesized role is useful only for a single native definition.
    localName(id: Id<Binding>): LocalName | null {
        const name = this.bindings.at(id).local;
        if (name === null || name.authored || name.input) {
            return name;
        }
        const writes: uint32 = id.position < this.placeWrites.count() ? this.placeWrites.at(id.position) : 0;
        return this.observedName(id) && writes === 1 ? name : null;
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
        const name = this.bindings.at(id).role;
        if (name === null) {
            return writes !== 0;
        }
        if (is<EnvironmentHome>(name) || is<ArgumentHome>(name)) {
            return false;
        }
        return (!is<PartHome>(name) && !is<LocalHome>(name) && !is<LiveHome>(name)) || writes > 1;
    }

    liveFlag(id: Id<Binding>): boolean {
        const name = this.bindings.at(id).role;
        return name !== null && is<LiveHome>(name);
    }

    private references: Uint32Vector;
    private returnedAddresses: Uint32Vector;
    private receivers: Uint32Vector;

    markReceiver(this: mut<Tree>, id: Id<Binding>): void {
        this.receivers.extend(id.position + 1);
        this.receivers.replace(id.position, 1);
    }

    receiver(id: Id<Binding>): boolean {
        return id.position < this.receivers.count() && this.receivers.at(id.position) !== 0;
    }

    referenceResult(this: mut<Tree>, id: Id<Expression>): void {
        this.returnedAddresses.extend(id.position + 1);
        this.returnedAddresses.replace(id.position, 1);
    }

    markSnapshot(this: mut<Tree>, id: Id<Binding>): void {
        if (id.position < this.references.count()) {
            this.references.replace(id.position, 0);
        }
    }

    markReference(this: mut<Tree>, id: Id<Binding>): void {
        this.references.extend(id.position + 1);
        this.references.replace(id.position, 1);
    }

    reborrow(value: Id<Expression>): Id<Expression> {
        const address = this.expressionAt(value);
        if (!is<Address>(address) || !address.mutable) {
            return value;
        }
        const source = this.expressionAt(address.place);
        return is<Load>(source) && this.isReference(source.pointer) ? source.pointer : value;
    }

    methodReceiver(id: Id<Expression>): Id<Expression> {
        const receiver = this.expressionAt(id);
        const place = is<Address>(receiver) ? receiver.place : id;
        const base = this.expressionAt(place);
        const pointer = is<Load>(base) ? this.expressionAt(base.pointer) : null;
        const direct = is<Field>(pointer) && is<DirectField>(pointer.storage);
        return is<Load>(base) && (base.safe || direct) ? base.pointer : place;
    }

    isReference(value: Id<Expression>): boolean {
        if (value.position < this.returnedAddresses.count() && this.returnedAddresses.at(value.position) !== 0) {
            return true;
        }
        const row = this.expressionAt(value);
        if (is<Address>(row)) {
            return row.reference;
        }
        if (is<TailValue>(row)) {
            return this.isReference(row.value);
        }
        if (is<IfValue>(row)) {
            const arm = row.yes;
            // Without an arm of its own the present value has the form of the fallback.
            if (arm === null) {
                return this.isReference(row.no);
            }
            if (is<Excluded>(this.expressionAt(arm))) {
                return this.isReference(row.no);
            }
            return this.isReference(arm) && (is<Excluded>(this.expressionAt(row.no)) || this.isReference(row.no));
        }
        return is<Variable>(row) && this.reference(row.name);
    }

    reference(id: Id<Binding>): boolean {
        return id.position < this.references.count() && this.references.at(id.position) !== 0;
    }

    constructor() {
        this.mixedHomes = new PairIndex();
        this.driver = null;
        this.unicodeModule = false;
        this.moduleBoundary = false;
        this.preserveSpelling = false;
        this.usesAlloc = false;
        this.usage = new Usage();
        this.inputCopies = new Uint32Vector(0xffff_ffff);
        this.lifetimes = new Uint32Vector(0xffff_ffff);
        this.activeArm = null;
        this.joint = new PairIndex();
        this.pendingVariants = new PairIndex();
        this.lentPlaces = new PairIndex();
        this.nested = new Uint32Vector(0xffff_ffff);
        this.declaredDepths = new Uint32Vector(0xffff_ffff);
        this.placeWrites = new Uint32Vector(0xffff_ffff);
        this.observed = new PairIndex();
        this.readCounts = new Uint32Vector(0xffff_ffff);
        this.unreadStarts = new PairIndex();
        this.references = new Uint32Vector(0xffff_ffff);
        this.returnedAddresses = new Uint32Vector(0xffff_ffff);
        this.receivers = new Uint32Vector(0xffff_ffff);
        this.constants = new PairIndex();
        this.publicNames = new Rows<PublicName>();
        this.getters = new Rows<string>();
        this.storage = new Rows<StoredField>();
        this.fields = new Rows<FieldWord>();
        this.parents = new Rows<string>();
        this.statics = new TextIndex(0xffff_fff0);
        this.labels = new TextIndex(0xffff_fff0);
        this.comments = new Rows<string>();
        this.terms = new Rows<ConditionTerm>();
        this.chains = new Rows<ConditionChain>();
        this.chainIndex = new PairIndex();
        this.payloads = new Rows<CheckedPayload>();
        this.payloadIndex = new PairIndex();
        this.notes = new PairIndex();
        this.noteLines = new Rows<Run<string>>();
        this.attributes = new Rows<Mark>();
        this.bindings = new Rows<Binding>();
        this.initializers = new Rows<Initializer>();
        this.expressions = new Rows<Expression>();
        this.queues = new Queues();
        this.types = new Rows<Type>();
        this.sourceModule = null;
        this.typeIndex = new PairIndex();
        this.parameters = new Rows<Parameter>();
        this.statements = new Rows<Statement>();
        this.items = new Rows<Item>();
        this.suppliers = new Rows<Supplier>();
        this.closures = new Rows<ClosureCase>();
        this.destinations = new Rows<Destination>();
        this.methods = new Rows<TraitMethod>();
        this.methodCopies = new PairIndex();
        this.variants = new Rows<Variant>();
        this.projections = new Rows<Projection>();
        this.mappings = new Rows<Mapping>();
        this.views = new Rows<ViewMethod>();
        this.viewIndex = new TextIndex(0xffff_fff0);
        this.conditions = new Rows<ThreadCondition>();
        this.templateParts = new Rows<TemplatePart>();
        this.arms = new Rows<MatchArm>();
        this.holds = new Rows<HeldMatch>();
        this.heldParts = new Rows<HeldPart>();
        this.tags = new Rows<VariantPath>();
    }

    addStatement(this: mut<Tree>, statement: owned<Statement>, depth: uint32): Id<Statement> {
        if (is<Store>(statement)) {
            const place = this.expressionAt(statement.place);
            if (is<Part>(place)) {
                return this.statements.add(new Installed(place, statement.value));
            }
        }
        this.destinationsOf(statement, depth);
        if (is<PushItem | Grow>(statement)) {
            const expr = this.expressionAt(is<PushItem>(statement) ? statement.target : statement.target);
            if (is<Variable>(expr)) {
                if (this.bindings.at(expr.name).local !== null) {
                    this.writeBinding(expr.name, true);
                }
            }
        }
        if (is<Request>(statement)) {
            this.markWrite(statement.source);
        }
        return this.statements.add(move(statement));
    }

    statementAt(id: Id<Statement>): Statement {
        return this.statements.at(id);
    }

    block(this: mut<Tree>, statements: IdList<Statement>): Block {
        const run = this.statements.run(statements);
        return new Block(run.first, run.count);
    }

    statementPosition(block: Block, position: uint32): uint32 {
        return this.statements.item(new Run<Statement>(block.first, block.count), position).position;
    }

    statement(block: Block, position: uint32): Statement {
        return this.statements.at(this.statements.item(new Run<Statement>(block.first, block.count), position));
    }
}

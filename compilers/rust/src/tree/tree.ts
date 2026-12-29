import { Queues } from "./work.js";
import type { DriverCalls } from "./driver.js";
import { Uint32Vector } from "@base/identity/uint32-vector";
import { Usage } from "./usage.js";
import { PairIndex } from "@base/identity/pair-index";
import type { StoredField, Supplier, ThreadBound, PublicName, Item, TraitMethod, Variant } from "./item.js";

import type { Mark } from "./attribute.js";
import { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import { Error, is, type mut, type uint32 } from "@platform/core";
import { Binding, type LocalName } from "./binding.js";
import { Block } from "./block.js";
import {
    Address,
    Variable,
    Load,
    VerifiedAccess,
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
    ReadNext,
    localJump,
    type Pause,
    repeatLoop,
    Visit,
    Depart,
    Resume,
    forwardRound,
    walkRound,
    type MatchArm,
    type Offer,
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
    usesAlloc: boolean;
    usage: Usage;
    activeArm: Id<Expression> | null;
    joint: PairIndex;
    publicNames: Rows<PublicName>;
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
    predicates: Rows<ThreadBound>;
    suppliers: Rows<Supplier>;
    destinations: Rows<Destination>;
    methods: Rows<TraitMethod>;
    variants: Rows<Variant>;
    projections: Rows<Projection>;
    mappings: Rows<Mapping>;
    templateParts: Rows<TemplatePart>;
    arms: Rows<MatchArm>;
    tags: Rows<VariantPath>;

    private requests: Rows<Request>;
    private relay: Offer | null;

    begin(this: mut<Tree>, request: Request): void {
        if (request.mode === walkRound) {
            this.assigned(request.target, false);
        }
        const index = this.requests.add(request);
        this.enter(index.position);
    }

    forward(this: mut<Tree>, offer: Offer): void {
        this.relay = offer;
    }

    transfers: Rows<Resume>;
    private targets: Uint32Vector;
    private active: Uint32Vector;
    private consumerExits: PairIndex;

    consumerExit(row: Visit): boolean {
        return this.consumerExits.lookup(row.request.source.position, row.loop.label) !== null;
    }

    enter(this: mut<Tree>, index: uint32): void {
        this.active.append(index);
    }
    leave(this: mut<Tree>): uint32 {
        return this.active.pop();
    }
    walking(): uint32 | null {
        const n = this.active.count();
        return n === 0 ? null : this.requests.row(this.active.at(n - 1)).source.position;
    }

    depart(this: mut<Tree>, index: uint32, rest: Block, error: boolean): Id<Statement> {
        const number = this.transfers.count() + 1;
        this.targets.append(index);
        this.transfers.add(new Resume(number, rest, error));
        const mode = this.requests.row(index).mode;
        return this.addStatement(new Depart(number, error, mode));
    }
    private localKeys: Uint32Vector;
    private declarations: IdList<Statement>;

    local(this: mut<Tree>, source: uint32, rows: IdList<Statement>): void {
        for (let i: uint32 = 0; i < rows.count(); i += 1) {
            this.localKeys.append(source);
            this.declarations.append(rows.at(i));
        }
    }

    visit(this: mut<Tree>, source: uint32, loop: Repeat): Visit {
        let locals = new IdList<Statement>();
        for (let i: uint32 = 0; i < this.localKeys.count(); i += 1) {
            if (this.localKeys.at(i) === source) {
                locals.append(this.declarations.at(i));
            }
        }
        const block = this.block(locals);
        const index = this.leave();
        const request = this.requests.row(index);
        if (request.source.position !== source) {
            throw new Error("Traversal nesting disagrees with the request");
        }
        let exits = new IdList<Resume>();
        for (let j: uint32 = 0; j < this.targets.count(); j += 1) {
            if (this.targets.at(j) === index) {
                exits.append(new Id<Resume>(j));
            }
        }
        const routes = this.transfers.run(exits);
        const relay = this.relay;
        this.relay = null;
        if ((request.mode === forwardRound) !== (relay !== null)) {
            throw new Error("Missing forwarding yield");
        }
        return new Visit(loop, request, block, routes, relay);
    }

    // Only an unlabelled local exit can use Rust's implicit destination.
    // Step state is per label. A new function can reuse the same numbers.
    directLoop: uint32;
    repeating: boolean;
    loopDepth: uint32;
    private exits: Uint32Vector;
    private continues: Uint32Vector;

    openLoop(this: mut<Tree>, label: uint32, direct: boolean): uint32 {
        const enclosing = this.directLoop;
        this.directLoop = direct ? label + 1 : 0;
        this.exits.extend(label + 1);
        this.continues.extend(label + 1);
        this.exits.replace(label, 0);
        this.continues.replace(label, direct ? 0 : 1);
        return enclosing;
    }

    outer(label: uint32): boolean {
        return this.exits.at(label) !== 0;
    }

    step(label: uint32): boolean {
        return this.continues.at(label) > 1;
    }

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

    // Repeated copies of the same leading store in finalizer routes are a
    // single initialization when they are the only writes to the binding.
    private routes(this: mut<Tree>, row: Cases): void {
        let places = new PairIndex();
        let target: Id<Binding> | null = null;
        for (let i: uint32 = 0; i < row.arms.count; i += 1) {
            const arm = this.statement(row.arms, i);
            if (!is<Resume>(arm) || arm.body.count === 0) {
                return;
            }
            const first = this.statement(arm.body, 0);
            if (!is<Store>(first)) {
                return;
            }
            places.insert(first.place.position, 0, 1);
            const name = this.storeName(first);
            if (name === null || (target !== null && name.position !== target.position)) {
                return;
            }
            target = name;
        }
        if (target !== null && this.placeWrites.at(target.position) === places.count()) {
            this.placeWrites.replace(target.position, 1);
        }
    }

    // A constructor part written once on each side is initialized once.
    // Any additional write or mutable address still needs a mutable local.
    private parts(this: mut<Tree>, row: Branch): void {
        if (row.yes.count === 0 || row.no.count === 0) {
            return;
        }
        let first = new PairIndex();
        for (let side: uint32 = 0; side < 2; side += 1) {
            const body = side === 0 ? row.yes : row.no;
            for (let i: uint32 = 0; i < body.count; i += 1) {
                const store = this.statement(body, i);
                if (!is<Store>(store)) {
                    continue;
                }
                const place = this.expressions.at(store.place);
                if (!is<Variable>(place)) {
                    continue;
                }
                const role = this.bindings.at(place.name).wanted;
                if (this.bindings.at(place.name).local === null && (role === null || role !== "part")) {
                    continue;
                }
                const at = place.name.position;
                if (side === 0) {
                    first.insert(at, 0, 1);
                } else if (first.lookup(at, 0) !== null && this.placeWrites.at(at) === 2) {
                    this.placeWrites.replace(at, 1);
                }
            }
        }
    }

    returns(body: Block): boolean {
        return body.count !== 0 && is<Return>(this.statement(body, body.count - 1));
    }

    private straight(row: Statement): boolean {
        if (!is<Guarded>(row)) {
            return is<Store | Assign | Evaluate | Destroy | End>(row);
        }
        const failed = row.failed;
        return failed === null || this.returns(failed);
    }

    private exitsLoop(body: Block): boolean {
        if (body.count === 0 || this.loopDepth !== 1) {
            return false;
        }
        const last = this.statement(body, body.count - 1);
        return is<Jump>(last) && (last.target === "break" || last.target === "break 'outer");
    }

    private straightArm(body: Block): boolean {
        for (let i: uint32 = 0; i < body.count; i += 1) {
            const row = this.statement(body, i);
            if (is<Branch>(row)) {
                if (!this.straightArm(row.yes) || !this.straightArm(row.no)) {
                    return false;
                }
            } else if (!this.straight(row) && !is<Return>(row)) {
                return false;
            }
        }
        return true;
    }

    // No statement in the suffix can transfer control back to the loop.
    // A loop store contributes two writes, one of which is the possible repeat.
    private terminal(this: mut<Tree>, body: Block): void {
        if (!this.returns(body) && !this.exitsLoop(body)) {
            return;
        }
        for (let i = body.count - 1; i > 0; i -= 1) {
            const row = this.statement(body, i - 1);
            if (is<Branch>(row)) {
                if (!this.straightArm(row.yes) || !this.straightArm(row.no)) {
                    return;
                }
            } else if (is<Store>(row)) {
                const name = this.storeName(row);
                if (name !== null && this.placeWrites.at(name.position) === 2) {
                    this.placeWrites.replace(name.position, 1);
                }
            } else if (!this.straight(row)) {
                return;
            }
        }
    }

    observedName(id: Id<Binding>): boolean {
        return this.observed.lookup(id.position, 0) !== null;
    }

    // The first write initializes a separately declared constructor part.
    // Any later change or mutable address needs a mutable binding.
    place(this: mut<Tree>, id: Id<Binding>, write: boolean, part: boolean): Id<Expression> {
        if (write && (part || this.receiver(id) || this.bindings.at(id).local !== null)) {
            const repeated = !part && this.repeating;
            this.writeBinding(id, repeated);
            if (this.bindings.at(id).local !== null) {
                return this.expressions.add(new Variable(id));
            }
        }
        return this.read(id);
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
    private destinationsOf(this: mut<Tree>, row: Statement): void {
        const loop = this.repeating;
        if (is<Store>(row)) {
            this.remember(row);
        } else if (!loop && is<Cases>(row)) {
            this.routes(row);
        } else if (!loop && is<Branch>(row)) {
            this.parts(row);
        } else if (is<Handled>(row)) {
            const repeated = loop && !this.exitsLoop(row.handler);
            this.assigned(row.error, repeated);
        } else if (is<Assign>(row)) {
            this.assigned(row.target, loop);
        } else if (is<ReadNext>(row)) {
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
            return true;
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
        return is<Variable>(row) && this.reference(row.name);
    }

    reference(id: Id<Binding>): boolean {
        return id.position < this.references.count() && this.references.at(id.position) !== 0;
    }

    constructor() {
        this.driver = null;
        this.unicodeModule = false;
        this.usesAlloc = false;
        this.usage = new Usage();
        this.activeArm = null;
        this.joint = new PairIndex();
        this.requests = new Rows<Request>();
        this.relay = null;
        this.active = new Uint32Vector(0xffff_ffff);
        this.labels = new PairIndex();
        this.consumerExits = new PairIndex();
        this.targets = new Uint32Vector(0xffff_ffff);
        this.transfers = new Rows<Resume>();
        this.localKeys = new Uint32Vector(0xffff_ffff);
        this.declarations = new IdList<Statement>();
        this.directLoop = 0;
        this.repeating = false;
        this.loopDepth = 0;
        this.exits = new Uint32Vector(0xffff_ffff);
        this.continues = new Uint32Vector(0xffff_ffff);
        this.patterns = new PairIndex();
        this.nested = new Uint32Vector(0xffff_ffff);
        this.placeWrites = new Uint32Vector(0xffff_ffff);
        this.observed = new PairIndex();
        this.initialStores = new Uint32Vector(0xffff_ffff);
        this.overwrittenStores = new PairIndex();
        this.references = new Uint32Vector(0xffff_ffff);
        this.receivers = new Uint32Vector(0xffff_ffff);
        this.elements = new Uint32Vector(0xffff_ffff);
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
        this.predicates = new Rows<ThreadBound>();
        this.suppliers = new Rows<Supplier>();
        this.destinations = new Rows<Destination>();
        this.methods = new Rows<TraitMethod>();
        this.variants = new Rows<Variant>();
        this.projections = new Rows<Projection>();
        this.mappings = new Rows<Mapping>();
        this.templateParts = new Rows<TemplatePart>();
        this.arms = new Rows<MatchArm>();
        this.tags = new Rows<VariantPath>();
    }

    verified(this: mut<Tree>, expression: Expression): Id<Expression> {
        const id = this.expressions.add(expression);
        return this.expressions.add(new VerifiedAccess(id));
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

    addStatement(this: mut<Tree>, statement: Statement): Id<Statement> {
        this.destinationsOf(statement);
        if (is<CatchError>(statement)) {
            this.labels.insert(0, statement.target.position, 1);
        }
        if (is<Jump>(statement)) {
            const label = statement.label;
            if (statement.target === "break 'outer") {
                if (this.directLoop === label + 1) {
                    return this.statements.add(localJump(label, true));
                }
                const source = this.walking();
                if (source !== null) {
                    this.consumerExits.insert(source, label, 1);
                }
                this.exits.replace(label, 1);
            } else if (statement.target === "break 'step") {
                if (this.directLoop === label + 1) {
                    return this.statements.add(localJump(label, false));
                }
                const count = this.continues.at(label);
                if (count === 0) {
                    this.exits.replace(label, 1);
                    return this.statements.add(repeatLoop(label));
                }
                this.continues.replace(label, 2);
            }
        }
        return this.statements.add(statement);
    }

    statementAt(id: Id<Statement>): Statement {
        return this.statements.at(id);
    }

    block(this: mut<Tree>, statements: IdList<Statement>): Block {
        const run = this.statements.run(statements);
        const body = new Block(run.first, run.count);
        if (this.repeating) {
            this.terminal(body);
        }
        return body;
    }

    statement(block: Block, position: uint32): Statement {
        return this.statements.at(this.statements.item(new Run<Statement>(block.first, block.count), position));
    }
}

import type { TypeNames } from "@program/types/public-names";
import { scalarAt, sliceUnits, unitLength } from "@platform/strings";
import { appendScalar, appendText, createText, finishText } from "@platform/unicode";
import type { Stored } from "./address.js";
import { appendNumber } from "@base/text/digits";
import { replaceable } from "../../layout/model/shape.js";
import { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import { TextIndex } from "@base/text/text-index";
import { Uint32Vector, zeros } from "@base/identity/uint32-vector";
import type { Constant, ConstantId } from "@core/storage/constant";
import type {
    DeliveryId,
    DeliveryKey,
    ExternalId,
    ExternalKey,
    InstanceId,
    InstanceKey,
    ModuleConstantId,
} from "@core/storage/key";
import type { SourceSite, Program } from "@program/rows/program";
import {
    move,
    type owned,
    type borrow,
    Error,
    type ImplicitlyCopyable,
    is,
    type mut,
    type uint32,
} from "@platform/core";
import { appendRow, createList, type List, popRow, rowAt, rowCount } from "@platform/list";
import type { Module } from "@program/rows/boundary";
import { Refusal, siteOf } from "@program/targets/refusal";
import type { ModuleId, ModuleKey } from "@source/project";
import type { TypeId, TypeRow } from "@types/rows/type-rows";
import { concat } from "../../platform/format.js";
import { runtimeErrorFrom, type RuntimeFile, type RuntimeFunction } from "../../runtime/catalog.js";
import type { RuntimeFiles } from "../../runtime/files.js";
import { codeLimit, inInstance } from "../../selection/diagnostic.js";
import { accessNamed, needsAdapter, provided, type LibraryExport } from "../../selection/library.js";
import { constantName, ImportLink, type Links } from "../../selection/links.js";
import { Binding } from "../../tree/binding.js";
import { type Expression, Reference } from "../../tree/expression.js";
import { afterNote, beforeNote, Comment, Mark } from "../../tree/mark.js";
import { ConstantItem, Import, type ModuleItem } from "../../tree/module.js";
import { Tree } from "../../tree/tree.js";
import { integer, invoke, reference } from "./expression.js";

// Remember the requesting item itself. Several instances can share a source span.
type ItemId = InstanceId | ModuleConstantId;

export function itemSite(program: Program, item: ItemId): SourceSite {
    const origin = is<Id<InstanceKey>>(item) ? program.instance(item).origin : program.constant(item).origin;
    return siteOf(program, origin);
}

export class ClosureSite {
    readonly number: uint32;
    readonly expression: Id<Expression>;
    readonly depth: uint32;
    readonly captures: List<Stored>;
    readonly pending: Id<Binding> | null;

    constructor(
        number: uint32,
        expression: Id<Expression>,
        depth: uint32,
        captures: owned<List<Stored>>,
        pending: Id<Binding> | null,
    ) {
        this.number = number;
        this.expression = expression;
        this.depth = depth;
        this.captures = move(captures);
        this.pending = pending;
    }
}

class Request implements ImplicitlyCopyable {
    readonly row: uint32;
    readonly item: ItemId | null;

    constructor(row: uint32, item: ItemId | null) {
        this.row = row;
        this.item = item;
    }
}

// Bindings for rows of one table, made at the first request.
class Known {
    // By row: one more than the position of its binding, or zero.
    private bindings: Uint32Vector;
    // Rows that something refers to and that are not written yet.
    private unwritten: List<Request>;

    constructor() {
        this.bindings = new Uint32Vector(0xffff_ffff);
        this.unwritten = createList<Request>();
    }

    at(row: uint32): Id<Binding> | null {
        const known: uint32 = row < this.bindings.count() ? this.bindings.at(row) : 0;
        return known === 0 ? null : new Id<Binding>(known - 1);
    }

    add(this: mut<Known>, row: uint32, binding: Id<Binding>): void {
        this.bindings.extend(row + 1);
        this.bindings.replace(row, binding.position + 1);
    }

    // Adds the binding of something that the module has to write.
    request(this: mut<Known>, row: uint32, binding: Id<Binding>, from: ItemId | null): void {
        this.add(row, binding);
        appendRow(this.unwritten, new Request(row, from));
    }

    next(this: mut<Known>): Request | null {
        return rowCount(this.unwritten) === 0 ? null : popRow(this.unwritten);
    }
}

// One output module while it is written: its tree, and a binding for everything that a body refers to.
export function annotate(tree: mut<Tree>, program: Program, site: SourceSite, place: uint32, position: uint32): void {
    const group = program.comments(site);
    if (rowCount(group) === 0) {
        return;
    }
    let notes = new IdList<Comment>();
    for (let i: uint32 = 0; i < rowCount(group); i += 1) {
        const note = rowAt(group, i);
        if ((place === beforeNote && note.trailing) || (place === afterNote && !note.trailing)) {
            continue;
        }
        let lines = new IdList<string>();
        for (let j: uint32 = 0; j < rowCount(note.lines); j += 1) {
            lines.append(tree.lines.add(rowAt(note.lines, j)));
        }
        const text = tree.lines.run(lines);
        notes.append(tree.comments.add(new Comment(note.doc, text)));
    }
    if (notes.count() !== 0) {
        tree.annotate(place, position, notes);
    }
}

export class Link {
    tree: Tree;
    readonly links: borrow<Links, links>;
    private readonly program: borrow<Program, program>;
    private readonly names: borrow<TypeNames, names>;
    private readonly id: ModuleId;
    private readonly module: Module;
    private imports: List<Import>;
    private items: List<ModuleItem>;
    private runtimeNames: TextIndex;
    private runtimeBindings: IdList<Binding>;
    // The exports of libraries and native files, each imported once.
    private libraryNames: TextIndex;
    private libraryBindings: IdList<Binding>;
    private closures: List<ClosureSite>;
    private writing: ClosureSite | null;
    private delivery: Refusal | null;
    private problemSite: SourceSite | null;
    private instances: Known;
    private constants: Known;
    private tags: Known;
    private externals: Known;
    private guards: TextIndex;
    private guardBindings: IdList<Binding>;
    // By class of plain data.
    private objects: Known;
    // By type: what a native file gets for a record, and what the program gets for one of a native file.
    private given: Known;
    private received: Known;
    // What only this module uses: functions for a type, constructors of interface values, constants with parts.
    private copies: Known;
    private releases: Known;
    private steps: Known;
    private views: Known;
    private values: Known;
    // By binding: is it never assigned again.
    private runtimeFiles: List<RuntimeFile>;
    private current: ItemId | null;
    // The type whose function is written now, or null.
    subject: TypeId | null;
    // The first limit that is exceeded.
    private problem: string | null;
    private problemAt: ItemId | null;

    constructor(program: Program, links: Links, file: uint32, names: TypeNames) {
        this.program = program;
        this.names = names;
        this.links = links;
        this.id = links.modules.at(file).module;
        this.module = program.module(links.modules.at(file).module);
        this.tree = new Tree(this.module.path);
        this.imports = createList<Import>();
        this.items = createList<ModuleItem>();
        this.runtimeNames = new TextIndex(0xffff_fff0);
        this.runtimeBindings = new IdList<Binding>();
        this.libraryNames = new TextIndex(0xffff_fff0);
        this.libraryBindings = new IdList<Binding>();
        this.closures = createList<ClosureSite>();
        this.writing = null;
        this.delivery = null;
        this.problemSite = null;
        this.instances = new Known();
        this.constants = new Known();
        this.tags = new Known();
        this.externals = new Known();
        this.guards = new TextIndex(0xffff_ffff);
        this.guardBindings = new IdList<Binding>();
        this.objects = new Known();
        this.given = new Known();
        this.received = new Known();
        this.copies = new Known();
        this.releases = new Known();
        this.steps = new Known();
        this.views = new Known();
        this.values = new Known();
        this.runtimeFiles = createList<RuntimeFile>();
        this.current = null;
        this.subject = null;
        this.problem = null;
        this.problemAt = null;
    }

    item(this: mut<Link>, item: ModuleItem): void {
        appendRow(this.items, item);
    }

    private declare(this: mut<Link>, name: string, firstSuffix: uint32 | null): Id<Binding> {
        let declaration = new Binding(name, firstSuffix);
        declaration.module = true;
        const binding = this.tree.bindings.add(declaration);
        this.tree.settle(binding);
        return binding;
    }

    // A function or a constant of the program is written next.
    begin(this: mut<Link>, program: Program, item: ItemId): void {
        this.current = item;
        this.from(program, itemSite(program, item));
    }

    // What is added to the tree from now on comes from this place. Resolve the path and position in the same module.
    private source(program: Program, site: SourceSite): ModuleId {
        if (this.module.name === site.source && this.module.packageInstance === site.instance) {
            return this.id;
        }
        for (let i: uint32 = 0; i < program.modules(); i += 1) {
            const id = new Id<ModuleKey>(i);
            const module = program.module(id);
            if (module.packageInstance === site.instance && module.name === site.source) {
                return id;
            }
        }
        throw new Error("Missing module for selected source site");
    }

    from(this: mut<Link>, program: Program, site: SourceSite): void {
        const id = this.source(program, site);
        const module = program.module(id);
        // The language and the private driver have no source file.
        // A driver can still have a diagnostic path naming its registration.
        if (module.name === "") {
            return this.tree.from(0);
        }
        const position = program.position(id, site.start);
        const number = this.tree.mark(new Mark(module.path, module.name, position.line, position.column));
        this.tree.from(number);
    }

    // The function or the constant that is written now, or that asked for what is written now.
    cause(): ItemId | null {
        return this.current;
    }

    // Remembers that the module cannot be written.
    refuse(this: mut<Link>, message: string): void {
        if (this.problem !== null || this.delivery !== null) {
            return;
        }
        this.problem = message;
        this.problemAt = this.current;
    }

    limit(this: mut<Link>, message: string, site: SourceSite): void {
        if (this.problem === null) {
            this.refuse(message);
            this.problemSite = site;
        }
    }

    report(this: mut<Link>, issue: Refusal | null): void {
        if (issue !== null && this.problem === null && this.delivery === null) {
            this.delivery = issue;
            this.problemAt = this.current;
        }
    }

    refusal(program: Program): Refusal | null {
        const problem = this.delivery;
        if (problem !== null) {
            const owner = this.problemAt;
            return is<Id<InstanceKey>>(owner) ? inInstance(program, owner, problem) : problem;
        }
        const message = this.problem;
        const item = this.problemAt;
        if (message === null) {
            return null;
        }
        const place = this.problemSite;
        const site = place !== null || item === null ? place : itemSite(program, item);
        const refusal = new Refusal(codeLimit, message, site);
        return is<Id<InstanceKey>>(item) ? inInstance(program, item, refusal) : refusal;
    }

    private use(this: mut<Link>, name: string, link: ImportLink | null): Id<Binding> {
        const binding = this.declare(name, link === null ? null : 2);
        if (link !== null) {
            appendRow(this.imports, new Import(link.specifier, link.name, binding));
        }
        return binding;
    }

    runtime(this: mut<Link>, needed: RuntimeFunction): Id<Binding> {
        const position = this.runtimeNames.intern(needed.name);
        if (position === null) {
            throw new Error("Too many runtime functions");
        }
        if (position < this.runtimeBindings.count()) {
            return this.runtimeBindings.at(position);
        }
        const binding = this.declare(needed.name, 1);
        this.runtimeBindings.append(binding);
        appendRow(this.runtimeFiles, needed.file);
        const file = this.links.modules.at(this.links.modules.position(this.id));
        appendRow(this.imports, new Import(file.relative(concat("runtime/", needed.file.name)), needed.name, binding));
        return binding;
    }

    // The call of a runtime function.
    invoke(this: mut<Link>, needed: RuntimeFunction, inputs: IdList<Expression>): Id<Expression> {
        const binding = this.runtime(needed);
        const callee = reference(this.tree, binding);
        return invoke(this.tree, callee, inputs);
    }

    invoke1(this: mut<Link>, needed: RuntimeFunction, input: Id<Expression>): Id<Expression> {
        let inputs = new IdList<Expression>();
        inputs.append(input);
        return this.invoke(needed, inputs);
    }

    nativeError(this: mut<Link>, input: Id<Expression>): Id<Expression> {
        return this.invoke1(runtimeErrorFrom, input);
    }

    // All modules use the same discriminator for an arm, independent of the union it occurs in.
    tag(this: mut<Link>, arm: TypeId, number: uint32): Id<Expression> {
        if (number === 0) {
            throw new Error("The type is not an arm of a union");
        }
        const known = this.tags.at(number);
        if (known !== null) {
            return reference(this.tree, known);
        }
        const name = this.helper("case", arm);
        const binding = this.declare(name, 1);
        this.tags.add(number, binding);
        const value = integer(this.tree, number);
        this.item(new ConstantItem(binding, value));
        return reference(this.tree, binding);
    }

    requestClosure(this: mut<Link>, site: owned<ClosureSite>): void {
        appendRow(this.closures, move(site));
    }

    nextClosure(this: mut<Link>): uint32 | null {
        if (rowCount(this.closures) === 0) {
            this.writing = null;
            return null;
        }
        const next = popRow(this.closures);
        const number = next.number;
        this.writing = move(next);
        return number;
    }

    creation(): borrow<ClosureSite | null, this> {
        return this.writing;
    }

    // The selected driver function for the task frame or the subscription installer.
    driverFunction(this: mut<Link>, program: Program, id: InstanceId | null): Id<Expression> {
        if (id === null) {
            throw new Error("Missing selected driver function");
        }
        const binding = this.instance(program, id);
        return reference(this.tree, binding);
    }

    instance(this: mut<Link>, program: Program, id: InstanceId): Id<Binding> {
        const known = this.instances.at(id.position);
        if (known !== null) {
            return known;
        }
        const link = this.links.host(this.id, id.position);
        const local = this.links.localName(program, this.id, id);
        const binding = this.use(local, link);
        this.instances.add(id.position, binding);
        return binding;
    }

    host(this: mut<Link>, program: Program, number: uint32): Id<Binding> {
        if (number < program.instances()) {
            return this.instance(program, new Id<InstanceKey>(number));
        }
        const known = this.instances.at(number);
        if (known !== null) {
            return known;
        }
        const external = this.links.host(this.id, number);
        const name = this.links.variant(number);
        const binding = this.use(name, external);
        this.instances.add(number, binding);
        return binding;
    }

    // What a module of a library exports, or its default export if the function is a member of it.
    library(this: mut<Link>, target: LibraryExport, wanted: string): Id<Binding> {
        const name = target.access.same(accessNamed) ? target.name : "default";
        const position = this.libraryNames.intern(concat(concat(name, "\n"), target.specifier));
        if (position === null) {
            throw new Error("Too many imports");
        }
        if (position < this.libraryBindings.count()) {
            return this.libraryBindings.at(position);
        }
        const home = this.links.modules.at(this.links.modules.position(this.id));
        const specifier = home.library(target.specifier);
        const binding = this.use(wanted, new ImportLink(specifier, name));
        this.libraryBindings.append(binding);
        return binding;
    }

    // The binding of a function without a body: the export of a native file, or the function that `emit/library` writes.
    external(this: mut<Link>, program: Program, id: ExternalId, callOnly: boolean): Id<Binding> {
        const known = this.externals.at(id.position);
        if (known !== null) {
            return known;
        }
        const external = program.external(id);
        const alias = program.importName(this.id, external.origin);
        const key = external.rules.effects.runtime;
        if (key !== null) {
            if (needsAdapter(key)) {
                const binding = this.declare(alias ?? external.name, null);
                this.externals.request(id.position, binding, this.current);
                return binding;
            }
            const operation = provided(key);
            if (operation === null) {
                throw new Error("Missing selected runtime operation");
            }
            return this.runtime(operation);
        }
        const link = this.links.functions.at(id);
        const name = alias ?? (link.constructs() ? link.target.name : external.name);
        const unchanged = this.links.functions.forwarding(program, id);
        if (unchanged && !external.rules.effects.mayFail) {
            const imported = this.library(link.target, name);
            this.externals.add(id.position, imported);
            return imported;
        }
        // A direct call cannot observe the function's identity. A value still
        // requests the adapter of its own application, even after this call.
        const share = callOnly && unchanged;
        if (share) {
            const signature = external.signature;
            let keyText = createText();
            appendNumber(keyText, link.owner);
            for (let i: uint32 = 0; i < signature.inputs.count; i += 1) {
                const input = program.input(program.at(signature.inputs, i));
                appendText(keyText, replaceable(program.types, input.type, input.content.local()) ? "p" : "v");
            }
            appendText(keyText, replaceable(program.types, signature.result, signature.content.local()) ? "p" : "v");
            const guard = this.guards.intern(finishText(keyText));
            if (guard === null) {
                throw new Error("Too many native adapters");
            }
            if (guard < this.guardBindings.count()) {
                return this.guardBindings.at(guard);
            }
        }
        const binding = this.declare(name, null);
        if (share) {
            this.guardBindings.append(binding);
        }
        this.externals.request(id.position, binding, this.current);
        return binding;
    }

    constantBinding(this: mut<Link>, program: Program, id: ModuleConstantId): Id<Binding> {
        const known = this.constants.at(id.position);
        if (known !== null) {
            return known;
        }
        const link = this.links.constant(this.id, id);
        const imported = link === null ? null : program.importName(this.id, program.constant(id).origin);
        const binding = this.use(imported ?? constantName(program, id), link);
        this.constants.add(id.position, binding);
        return binding;
    }

    // A constant of a module, as an expression that can be used more than once.
    constant(this: mut<Link>, program: Program, id: ModuleConstantId): Id<Expression> {
        const binding = this.constantBinding(program, id);
        return this.tree.addExpression(new Reference(binding));
    }

    private helper(operation: string, type: TypeId): string {
        const name =
            operation === "case"
                ? (this.program.importName(this.id, type) ?? this.names.type(type))
                : this.names.type(type);
        const first = scalarAt(name, 0);
        if (first === null || first < 97 || first > 122) {
            return concat(operation, name);
        }
        let text = createText();
        appendText(text, operation);
        appendScalar(text, first - 32);
        appendText(text, sliceUnits(name, 1, unitLength(name)) ?? "");
        return finishText(text);
    }

    // The function that copies a value of the type. `emit/helper` writes it, and everything below.
    copy(this: mut<Link>, type: TypeId): Id<Binding> {
        const known = this.copies.at(type.position);
        if (known !== null) {
            return known;
        }
        const name = this.helper("copy", type);
        const binding = this.declare(name, 1);
        this.copies.request(type.position, binding, this.current);
        return binding;
    }

    // The function that releases a value of the type.
    release(this: mut<Link>, type: TypeId): Id<Binding> {
        const known = this.releases.at(type.position);
        if (known !== null) {
            return known;
        }
        const name = this.helper("release", type);
        const binding = this.declare(name, 1);
        this.releases.request(type.position, binding, this.current);
        return binding;
    }

    // The function that releases a value of the type and leaves what comes back to its group in the list of pending work.
    step(this: mut<Link>, type: TypeId): Id<Binding> {
        const known = this.steps.at(type.position);
        if (known !== null) {
            return known;
        }
        const name = this.helper("step", type);
        const binding = this.declare(name, 1);
        this.steps.request(type.position, binding, this.current);
        return binding;
    }

    // The constructor of the interface values of a class.
    view(this: mut<Link>, id: DeliveryId, name: string): Id<Binding> {
        const known = this.views.at(id.position);
        if (known !== null) {
            return known;
        }
        const binding = this.declare(name, 1);
        this.views.request(id.position, binding, this.current);
        return binding;
    }

    // The function that makes an object for a library from plain data.
    object(this: mut<Link>, type: TypeId): Id<Binding> {
        const known = this.objects.at(type.position);
        if (known !== null) {
            return known;
        }
        const binding = this.declare("give", 1);
        this.objects.request(type.position, binding, this.current);
        return binding;
    }

    // The function that converts a record on its way to a native file, or from one.
    record(this: mut<Link>, type: TypeId, taking: boolean): Id<Binding> {
        const known = taking ? this.received.at(type.position) : this.given.at(type.position);
        if (known !== null) {
            return known;
        }
        const binding = this.declare(taking ? "receive" : "give", 1);
        if (taking) {
            this.received.request(type.position, binding, this.current);
        } else {
            this.given.request(type.position, binding, this.current);
        }
        return binding;
    }

    // An object that all uses of a constant share.
    value(this: mut<Link>, id: ConstantId): Id<Binding> {
        const known = this.values.at(id.position);
        if (known !== null) {
            return known;
        }
        const binding = this.declare("constant", 1);
        this.values.request(id.position, binding, this.current);
        return binding;
    }

    // The next request is written now.
    private start<Row>(this: mut<Link>, request: Request | null): Id<Row> | null {
        if (request === null) {
            return null;
        }
        this.current = request.item;
        this.tree.from(0);
        this.subject = null;
        return new Id<Row>(request.row);
    }

    private startType(this: mut<Link>, request: Request | null): TypeId | null {
        const type = this.start<TypeRow>(request);
        this.subject = type;
        return type;
    }

    // What has to be written next, or null.
    nextRelease(this: mut<Link>): TypeId | null {
        const next = this.releases.next();
        return this.startType(next);
    }
    nextStep(this: mut<Link>): TypeId | null {
        const next = this.steps.next();
        return this.startType(next);
    }
    nextCopy(this: mut<Link>): TypeId | null {
        const next = this.copies.next();
        return this.startType(next);
    }
    nextExternal(this: mut<Link>): ExternalId | null {
        const next = this.externals.next();
        return this.start<ExternalKey>(next);
    }
    nextObject(this: mut<Link>): TypeId | null {
        const next = this.objects.next();
        return this.startType(next);
    }
    nextRecord(this: mut<Link>, taking: boolean): TypeId | null {
        const next = taking ? this.received.next() : this.given.next();
        return this.startType(next);
    }
    nextView(this: mut<Link>): DeliveryId | null {
        const next = this.views.next();
        return this.start<DeliveryKey>(next);
    }
    nextValue(this: mut<Link>): ConstantId | null {
        const next = this.values.next();
        return this.start<Constant>(next);
    }

    // The runtime files that the module imports.
    needs(files: mut<RuntimeFiles>): void {
        for (let position: uint32 = 0; position < rowCount(this.runtimeFiles); position += 1) {
            files.use(rowAt(this.runtimeFiles, position));
        }
    }

    // The whole module: imports first, then everything else in the order in which it was added.
    finish(this: mut<Link>): void {
        // Keep first-request order and append bindings to each request.
        const count = rowCount(this.imports);
        if (count === 1) {
            this.tree.items.add(rowAt(this.imports, 0));
        }
        if (count > 1) {
            let modules = new TextIndex(count);
            let heads = zeros(count);
            let tails = zeros(count);
            let next = zeros(count);
            for (let i: uint32 = 0; i < count; i += 1) {
                const group = modules.intern(rowAt(this.imports, i).specifier);
                if (group === null) {
                    throw new Error("Missing import group");
                }
                const tail = tails.at(group);
                if (tail === 0) {
                    heads.replace(group, i + 1);
                } else {
                    next.replace(tail - 1, i + 1);
                }
                tails.replace(group, i + 1);
            }
            for (let group: uint32 = 0; group < modules.count(); group += 1) {
                for (let at = heads.at(group); at !== 0; at = next.at(at - 1)) {
                    this.tree.items.add(rowAt(this.imports, at - 1));
                }
            }
        }
        for (let position: uint32 = 0; position < rowCount(this.items); position += 1) {
            const row = rowAt(this.items, position);
            this.tree.items.add(row);
        }
    }
}

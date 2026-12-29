import type { FrameName } from "../../selection/frames.js";
import { PairIndex } from "@base/identity/pair-index";
import { Id } from "@base/identity/id";
import { KernelOutput } from "./kernel.js";
import { homeOf } from "../../selection/kernels.js";
import { IdList } from "@base/identity/list";
import { TextIndex } from "@base/text/text-index";
import { Uint32Vector, zeros } from "@base/identity/uint32-vector";
import { type ConstantId, TextConstant } from "@core/storage/constant";
import type { ClosureId, InstanceId, ModuleConstantId } from "@core/storage/key";
import type { Origin } from "@core/storage/origin";
import { type borrow, Error, is, type mut, type uint32 } from "@platform/core";
import { appendRow, createList, type List, rowAt, rowCount } from "@platform/list";
import type { Program } from "@program/rows/program";
import type { ModuleId } from "@source/project";
import { kindCallable } from "@types/domains/domains";
import type { TypeId, TypeRow } from "@types/rows/type-rows";
import type { Layout } from "../../layout/layout.js";
import { concat, decimal } from "../../platform/format.js";
import type { RuntimeName } from "../../runtime/catalog.js";
import type { OutputNames } from "../../selection/names.js";
import { typesModule } from "../../selection/structs.js";
import { Binding } from "../../tree/binding.js";
import { type Expression, Invoke, Reference, Specialize } from "../../tree/expression.js";
import { Import, type Item } from "../../tree/item.js";
import { TextLiteral } from "../../tree/literal.js";
import type { Run } from "../../tree/run.js";
import { Tree } from "../../tree/tree.js";
import { Type, type TypeName } from "../../tree/type.js";

// How many forms a type of the program can have in the output: a value, a loan for reading and one for change, each inside and
// outside of a struct.
const typeForms: uint32 = 6;

// `main.ts:3:9`
export function placeText(program: Program, origin: Origin): string {
    const site = program.site(origin);
    const position = program.position(site.module, site.start);
    const line = concat(concat(program.module(site.module).path, ":"), decimal(position.line + 1));
    return concat(concat(line, ":"), decimal(position.column + 1));
}

// One output module while it is written: its tree, and a binding for everything that a body refers to.
export class Link {
    promotions: PairIndex;
    tree: Tree;
    gpu: KernelOutput;
    readonly test: boolean;
    readonly program: borrow<Program, program>;
    readonly layout: borrow<Layout, layout>;
    readonly names: borrow<OutputNames, names>;
    // Whether the types belong to a struct, whose fields cannot name a wildcard.
    inside: boolean;
    // Null for a module that is none of the program.
    private readonly module: ModuleId | null;
    // Whether this is the module with the records and unions.
    private readonly shared: boolean;
    private imports: List<Import>;
    private items: List<Item>;
    // External id to its one local adapter, for an archive or a runtime role.
    localAdapters: PairIndex;
    // One frame adapter per task type and transfer mode in this module.
    admissions: PairIndex;
    // Per module. None of the three text operations needs a helper in an unused module.
    decodeBytes: Id<Binding> | null;
    byteIndex: Id<Binding> | null;
    bytePlace: Id<Binding> | null;
    textSuffix: Id<Binding> | null;
    textRange: Id<Binding> | null;
    private runtimeNames: TextIndex;
    private runtimeBindings: IdList<Binding>;
    // By row: one more than its binding, or zero.
    private instances: Uint32Vector;
    private elements: Uint32Vector;
    private constants: Uint32Vector;
    private values: Uint32Vector;
    // By binding: one if it is a constant text, which has a type of its own in Mojo.
    private texts: Uint32Vector;
    private closures: Uint32Vector;
    private environments: Uint32Vector;
    // By body: its frame, and the function with its code.
    private frames: Uint32Vector;
    private steps: Uint32Vector;
    private runs: Uint32Vector;
    private unopened: Uint32Vector;
    // By type of the program and by form: one more than the type of the output, or zero.
    private types: Uint32Vector;
    // By type of the program: one more than the binding of its struct.
    private structs: Uint32Vector;
    // The first native reference to each function descriptor in this module.
    descriptors: IdList<TypeRow>;
    private libraryNames: TextIndex;
    private libraryBindings: IdList<Binding>;
    private readonly nothing: Run<Type>;

    constructor(program: Program, layout: Layout, names: OutputNames, module: ModuleId | string, test: boolean) {
        this.tree = new Tree();
        this.promotions = new PairIndex();
        this.gpu = new KernelOutput(program);
        this.program = program;
        this.layout = layout;
        this.inside = false;
        this.names = names;
        this.module = is<string>(module) ? null : module;
        this.shared = is<string>(module) && module === typesModule;
        this.test = test;
        this.imports = createList<Import>();
        this.items = createList<Item>();
        this.localAdapters = new PairIndex();
        this.admissions = new PairIndex();
        this.decodeBytes = null;
        this.byteIndex = null;
        this.bytePlace = null;
        this.textSuffix = null;
        this.textRange = null;
        this.runtimeNames = new TextIndex(0xffff_fff0);
        this.runtimeBindings = new IdList<Binding>();
        this.instances = zeros(program.instances());
        this.elements = zeros(names.elements.count());
        this.constants = zeros(program.constants());
        this.texts = new Uint32Vector(0xffff_ffff);
        this.values = zeros(program.values());
        this.closures = zeros(program.closures());
        this.environments = zeros(program.closures());
        this.frames = zeros(names.frames.count());
        this.steps = zeros(names.frames.count());
        this.runs = zeros(names.frames.count());
        this.unopened = zeros(names.frames.count());
        this.types = zeros(program.types.count() * typeForms);
        this.structs = zeros(program.types.count());
        this.descriptors = new IdList<TypeRow>();
        this.libraryNames = new TextIndex(0xffff_fff0);
        this.libraryBindings = new IdList<Binding>();
        this.nothing = this.tree.types.run(new IdList<Type>());
    }

    item(this: mut<Link>, item: Item): void {
        appendRow(this.items, item);
    }

    private use(this: mut<Link>, module: string, name: string, wanted: string): Id<Binding> {
        const binding = this.tree.bindings.add(new Binding(wanted));
        appendRow(this.imports, new Import(module, name, binding));
        return binding;
    }

    // A function, a type or a constant of the runtime.
    runtime(this: mut<Link>, needed: RuntimeName): Id<Binding> {
        const position = this.runtimeNames.intern(needed.name);
        if (position === null) {
            throw new Error("Too many names of the runtime");
        }
        if (position < this.runtimeBindings.count()) {
            return this.runtimeBindings.at(position);
        }
        const binding = this.use(needed.module, needed.name, needed.name);
        this.runtimeBindings.append(binding);
        return binding;
    }

    // Whether the value is a call of this function of the runtime.
    calls(value: Id<Expression>, called: RuntimeName): boolean {
        const row = this.tree.expressions.at(value);
        const callee = is<Invoke>(row) ? this.tree.expressions.at(row.callee) : row;
        const known = this.runtimeNames.lookup(called.name);
        if (known === null) {
            return false;
        }
        const binding = this.runtimeBindings.at(known);
        if (is<Specialize>(callee)) {
            return callee.callee.same(binding);
        }
        return is<Reference>(callee) && callee.binding.same(binding);
    }

    // The sole library call that gives a place in static memory.
    staticPlace(binding: Id<Binding>): boolean {
        const known = this.libraryNames.lookup("std.builtin.globals.global_constant");
        return known !== null && binding.same(this.libraryBindings.at(known));
    }

    // The own binding of a module for something of this or another module.
    private own(this: mut<Link>, module: ModuleId, name: string): Id<Binding> {
        if (this.module !== null && module.same(this.module)) {
            return this.tree.bindings.add(new Binding(name));
        }
        const path = this.names.modules.path(module);
        return this.use(path, name, name);
    }

    deviceRoutine(this: mut<Link>, index: uint32): Id<Binding> {
        const known = this.gpu.routines.lookup(index, 0);
        if (known !== null) {
            return new Id<Binding>(known);
        }
        const binding = this.tree.bindings.add(new Binding("device"));
        this.gpu.routines.insert(index, 0, binding.position);
        return binding;
    }

    host(this: mut<Link>, index: uint32): Id<Binding> {
        const known = this.gpu.hosts.at(index);
        if (known !== 0) {
            return new Id<Binding>(known - 1);
        }
        const body = rowAt(this.program.kernels.hosts, index).body;
        const module = homeOf(this.program, body);
        const name = this.names.host(index);
        const binding = this.own(module, name);
        this.gpu.hosts.replace(index, binding.position + 1);
        return binding;
    }

    elementFunction(this: mut<Link>, id: InstanceId, index: uint32): Id<Binding> {
        const first = this.names.elements.at(id, 0);
        if (first !== null && first === index && !this.names.elements.ordinary(id)) {
            return this.instance(id);
        }
        const known = this.elements.at(index);
        if (known !== 0) {
            return new Id<Binding>(known - 1);
        }
        const module = this.program.instance(id).module;
        const name = this.names.elements.form(index).name;
        const binding = this.own(module, name);
        this.elements.replace(index, binding.position + 1);
        return binding;
    }

    instance(this: mut<Link>, id: InstanceId): Id<Binding> {
        const known = this.instances.at(id.position);
        if (known !== 0) {
            return new Id<Binding>(known - 1);
        }
        const module = this.program.instance(id).module;
        const name = this.names.instance(id);
        const binding = this.own(module, name);
        this.instances.replace(id.position, binding.position + 1);
        return binding;
    }

    // The function with the code of an arrow, and the struct of what it has captured.
    closure(this: mut<Link>, id: ClosureId): Id<Binding> {
        const known = this.closures.at(id.position);
        if (known !== 0) {
            return new Id<Binding>(known - 1);
        }
        const row = this.names.closures.at(id);
        const binding = this.own(row.module, row.name);
        this.closures.replace(id.position, binding.position + 1);
        return binding;
    }

    environment(this: mut<Link>, id: ClosureId): Id<Binding> {
        const known = this.environments.at(id.position);
        if (known !== 0) {
            return new Id<Binding>(known - 1);
        }
        const row = this.names.closures.at(id);
        const binding = this.own(row.module, row.environment);
        this.environments.replace(id.position, binding.position + 1);
        return binding;
    }

    // The struct of the frame of a body that waits, and the function with its code.
    frame(this: mut<Link>, body: uint32): Id<Binding> {
        const number = this.names.frames.number(body, this.gpu.host);
        return this.frameAt(number - 1);
    }

    frameAt(this: mut<Link>, position: uint32): Id<Binding> {
        const known = this.frames.at(position);
        if (known !== 0) {
            return new Id<Binding>(known - 1);
        }
        const row: FrameName = this.names.frames.row(position);
        const binding = this.own(row.module, row.name);
        this.frames.replace(position, binding.position + 1);
        return binding;
    }

    inputsAt(this: mut<Link>, position: uint32): Id<Binding> {
        const known = this.unopened.at(position);
        if (known !== 0) {
            return new Id<Binding>(known - 1);
        }
        const row: FrameName = this.names.frames.row(position);
        const name = row.inputs;
        if (name === null) {
            throw new Error("Expected an unopened sequence");
        }
        const binding = this.own(row.module, name);
        this.unopened.replace(position, binding.position + 1);
        return binding;
    }

    step(this: mut<Link>, body: uint32): Id<Binding> {
        const position = this.names.frames.number(body, this.gpu.host) - 1;
        const known = this.steps.at(position);
        if (known !== 0) {
            return new Id<Binding>(known - 1);
        }
        const row: FrameName = this.names.frames.row(position);
        const binding = this.own(row.module, row.step);
        this.steps.replace(position, binding.position + 1);
        return binding;
    }

    run(this: mut<Link>, body: uint32): Id<Binding> {
        const position = this.names.frames.number(body, this.gpu.host) - 1;
        return this.runAt(position);
    }

    runAt(this: mut<Link>, position: uint32): Id<Binding> {
        const known = this.runs.at(position);
        if (known !== 0) {
            return new Id<Binding>(known - 1);
        }
        const row: FrameName = this.names.frames.row(position);
        const name = row.run;
        if (name === null) {
            throw new Error("Expected a consuming entry");
        }
        const binding = this.own(row.module, name);
        this.runs.replace(position, binding.position + 1);
        return binding;
    }

    constant(this: mut<Link>, id: ModuleConstantId): Id<Binding> {
        const known = this.constants.at(id.position);
        if (known !== 0) {
            return new Id<Binding>(known - 1);
        }
        const module = this.program.constant(id).module;
        const name = this.names.constant(id);
        const binding = this.own(module, name);
        this.constants.replace(id.position, binding.position + 1);
        if (is<TextConstant>(this.program.value(this.program.constant(id).value))) {
            this.markText(binding);
        }
        return binding;
    }

    private markText(this: mut<Link>, binding: Id<Binding>): void {
        while (this.texts.count() <= binding.position) {
            this.texts.append(0);
        }
        this.texts.replace(binding.position, 1);
    }

    // Whether the binding is a constant text.
    text(binding: Id<Binding>): boolean {
        return binding.position < this.texts.count() && this.texts.at(binding.position) !== 0;
    }

    // The name of a constant that has none in the source, or null if this module has not written it.
    knownValue(id: ConstantId): Id<Binding> | null {
        const known = this.values.at(id.position);
        return known === 0 ? null : new Id<Binding>(known - 1);
    }

    value(this: mut<Link>, id: ConstantId): Id<Binding> {
        const binding = this.tree.bindings.add(new Binding("constant"));
        this.values.replace(id.position, binding.position + 1);
        return binding;
    }

    // Something of Mojo's own library, of another one or of a native file.
    library(this: mut<Link>, module: string, name: string): Id<Binding> {
        const full = concat(concat(module, "."), name);
        const position = this.libraryNames.intern(full);
        if (position === null) {
            throw new Error("Too many names of a library");
        }
        if (position < this.libraryBindings.count()) {
            return this.libraryBindings.at(position);
        }
        const binding = this.use(module, name, name);
        this.libraryBindings.append(binding);
        return binding;
    }

    // A function in the module with the records and unions, which also has what belongs to no module of the program.
    common(this: mut<Link>, name: string): Id<Binding> {
        return this.shared ? this.local(name) : this.library(typesModule, name);
    }

    nativeRecord(this: mut<Link>, type: TypeId): Id<Binding> {
        const row = this.names.structs.at(type);
        const name = row.incoming;
        if (name === null) {
            throw new Error("Expected a native supplier");
        }
        const module = row.module;
        if (module === null) {
            return this.common(name);
        }
        if (this.module !== null && module.same(this.module)) {
            return this.local(name);
        }
        const path = this.names.modules.path(module);
        return this.library(path, name);
    }

    private local(this: mut<Link>, name: string): Id<Binding> {
        const position = this.libraryNames.intern(name);
        if (position === null) {
            throw new Error("Too many names of a library");
        }
        if (position === this.libraryBindings.count()) {
            this.libraryBindings.append(this.tree.bindings.add(new Binding(name)));
        }
        return this.libraryBindings.at(position);
    }

    // The struct of a type of the program.
    struct(this: mut<Link>, type: TypeId): Id<Binding> {
        const known = this.structs.at(type.position);
        if (known !== 0) {
            return new Id<Binding>(known - 1);
        }
        const row = this.names.structs.at(type);
        const module: ModuleId | null = row.module;
        const name: string = row.name;
        const binding = this.where(module, name);
        this.structs.replace(type.position, binding.position + 1);
        if (this.program.types.kind(type).same(kindCallable)) {
            this.descriptors.append(type);
        }
        return binding;
    }

    private where(this: mut<Link>, module: ModuleId | null, name: string): Id<Binding> {
        if (module !== null) {
            return this.own(module, name);
        }
        return this.shared ? this.tree.bindings.add(new Binding(name)) : this.use(typesModule, name, name);
    }

    typeOf1(this: mut<Link>, name: TypeName, first: Id<Type>): Id<Type> {
        let inputs = new IdList<Type>();
        inputs.append(first);
        const run = this.tree.types.run(inputs);
        return this.tree.types.add(new Type(name, run));
    }

    typeOf2(this: mut<Link>, name: TypeName, first: Id<Type>, second: Id<Type>): Id<Type> {
        let inputs = new IdList<Type>();
        inputs.append(first);
        inputs.append(second);
        const run = this.tree.types.run(inputs);
        return this.tree.types.add(new Type(name, run));
    }

    // A type without parts.
    plain(this: mut<Link>, name: TypeName): Id<Type> {
        return this.tree.types.add(new Type(name, this.nothing));
    }

    // The type of the output for a type of the program in one of its forms, or null if it was not made yet.
    knownType(id: TypeId, form: uint32): Id<Type> | null {
        const spot = this.spot(id, form);
        const known = this.types.at(spot);
        return known === 0 ? null : new Id<Type>(known - 1);
    }

    setType(this: mut<Link>, id: TypeId, form: uint32, type: Id<Type>): void {
        const spot = this.spot(id, form);
        this.types.replace(spot, type.position + 1);
    }

    private spot(id: TypeId, form: uint32): uint32 {
        const first = id.position * typeForms + form;
        return this.inside ? first + 3 : first;
    }

    runtimeType(this: mut<Link>, name: RuntimeName): Id<Type> {
        const binding = this.runtime(name);
        return this.plain(binding);
    }

    // Where something is in the source, as a failure names it.
    place(this: mut<Link>, origin: Origin): Id<Expression> {
        return this.tree.expressions.add(new TextLiteral(placeText(this.program, origin)));
    }

    // The whole module: imports first, then everything else in the order in which it was added.
    finish(this: mut<Link>): void {
        for (let position: uint32 = 0; position < rowCount(this.imports); position += 1) {
            const row = rowAt(this.imports, position);
            this.tree.items.add(row);
        }
        for (let position: uint32 = 0; position < rowCount(this.items); position += 1) {
            const row = rowAt(this.items, position);
            this.tree.items.add(row);
        }
    }
}

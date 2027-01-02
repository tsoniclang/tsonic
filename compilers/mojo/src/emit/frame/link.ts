import { fieldAt, genericClass } from "../../layout/class.js";
import { shaped } from "../../layout/union.js";
import {
    intrinsicBool,
    intrinsicDeinitable,
    intrinsicImplicitlyCopyable,
    intrinsicInt,
    intrinsicMovable,
    intrinsicOrigin,
    intrinsicChangeOrigin,
    intrinsicReadOrigin,
    intrinsicStaticOrigin,
    intrinsicStaticString,
} from "../../tree/intrinsic.js";
import { type ImplicitlyCopyable, move, type owned } from "@platform/core";
import type { Origin } from "@core/storage/origin";
import { sourceOrder } from "../../selection/modules.js";
import { type DeviceVariant, KernelOutput } from "./kernel.js";
import { identityModule } from "../../layout/constant.js";
import type { FrameName } from "../../selection/frames.js";
import { PairIndex } from "@base/identity/pair-index";
import { Id } from "@base/identity/id";
import { homeOf } from "../../selection/kernels.js";
import { IdList } from "@base/identity/list";
import { TextIndex } from "@base/text/text-index";
import { Uint32Vector, zeros } from "@base/identity/uint32-vector";
import { type ConstantId, TextConstant } from "@core/storage/constant";
import type { ClosureId, InstanceId, InstanceKey, ModuleConstantId } from "@core/storage/key";
import type { SourceSite, Program } from "@program/rows/program";
import { Host } from "@program/targets/control/bodies";
import type { Facts } from "@program/targets/selection/facts";
import { type borrow, Error, is, type mut, type uint32 } from "@platform/core";
import { appendRow, createList, type List, rowAt, rowCount } from "@platform/list";
import type { ModuleId, ModuleKey } from "@source/project";
import { kindCallable, kindStaticValue } from "@types/domains/domains";
import type { TypeId, TypeRow } from "@types/rows/type-rows";
import type { Layout } from "../../layout/layout.js";
import { concat, decimal } from "../../platform/format.js";
import type { RuntimeName } from "../../runtime/catalog.js";
import type { OutputNames } from "../../selection/names.js";
import { typesModule } from "../../selection/structs.js";
import { Binding, definition } from "../../tree/binding.js";
import { type Expression, Invoke, Reference, Specialize } from "../../tree/expression.js";
import { Import, type Item } from "../../tree/item.js";
import { TextLiteral } from "../../tree/literal.js";
import type { Run } from "../../tree/run.js";
import { Tree } from "../../tree/tree.js";
import { OriginOfPlaces, TraitPair, Type, type TypeName, TypeParameter } from "../../tree/type.js";

class ChangeInput implements ImplicitlyCopyable {
    readonly input: uint32;
    readonly position: uint32;
    readonly value: Id<Type>;
    constructor(input: uint32, position: uint32, value: Id<Type>) {
        this.input = input;
        this.position = position;
        this.value = value;
    }
}

// How many forms a type of the program can have in the output: a value, a loan for reading and one for change, each outside of
// a struct, inside of one and in a constructor.
const typeForms: uint32 = 9;

// `main.ts:3:9`. The module has the name that its package gives it, so the text is the same wherever the package lies.
export function placeText(program: Program, site: SourceSite): string {
    for (let i: uint32 = 0; i < program.modules(); i += 1) {
        const id = new Id<ModuleKey>(i);
        const module = program.module(id);
        if (module.packageInstance === site.instance && module.name === site.source) {
            const at = program.position(id, site.start);
            const line = concat(concat(site.source, ":"), decimal(at.line + 1));
            return concat(concat(line, ":"), decimal(at.column + 1));
        }
    }
    return site.source;
}

// One output module while it is written: its tree, and a binding for everything that a body refers to.
export class Link {
    promotions: PairIndex;
    // By the union of a view and the arms that are left, and by this pair and the wanted union: the function that converts it.
    narrowed: PairIndex;
    readers: PairIndex;
    tree: Tree;
    gpu: KernelOutput;
    variant: DeviceVariant | null;
    current(): borrow<DeviceVariant, this> {
        if (this.variant === null) {
            throw new Error("Device operation outside launch");
        }
        return this.variant;
    }
    inDevice(): boolean {
        return this.variant !== null && this.variant.device;
    }
    readonly test: boolean;
    readonly program: borrow<Program, program>;
    readonly layout: borrow<Layout, layout>;
    readonly names: borrow<OutputNames, names>;
    // Whether the types belong to a struct, whose fields cannot name a wildcard.
    variables: Run<TypeParameter> | null;
    constructorArguments: Run<Type> | null;
    genericOwner: TypeId | null;
    // The method whose body is written inside a struct.
    memberRoutine: InstanceId | null;
    genericRoutine: InstanceId | null;
    genericContract: uint32 | null;
    inside: boolean;
    // The error type of the function that is being written, where its caller chooses it. Otherwise null.
    // Compile-time step and the error that varies with its application.
    operationBindings: IdList<Binding>;
    stepBinding: Id<Binding> | null;
    stepError: Id<Type> | null;
    raises: Id<Type> | null;
    // The first field that leaves a hole in storage that Mojo does not follow.
    hole: SourceSite | null;
    // Null for a module that is none of the program.
    private readonly module: ModuleId | null;
    // Whether this is the module with the records and unions.
    private readonly shared: boolean;
    private imports: List<Import>;
    private items: List<Item>;
    private starts: Uint32Vector;
    private start: uint32;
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
    private constants: Uint32Vector;
    private values: Uint32Vector;
    private closures: Uint32Vector;
    private environments: Uint32Vector;
    // By body: its frame, and the function with its code.
    private frames: Uint32Vector;
    // By type of the program and by form: one more than the type of the output, or zero.
    private types: Uint32Vector;
    // By type of the program: one more than the binding of its struct.
    private structs: Uint32Vector;
    // The first native reference to each function descriptor in this module.
    descriptors: IdList<TypeRow>;
    private libraryNames: TextIndex;
    private libraryBindings: IdList<Binding>;
    private readonly nothing: Run<Type>;

    // The origins of the function that is written.
    private changeInputs: List<ChangeInput>;
    private origins: IdList<TypeParameter>;
    private choosers: PairIndex;

    constructor(program: Program, layout: Layout, names: OutputNames, module: ModuleId | string, test: boolean) {
        this.tree = new Tree();
        this.promotions = new PairIndex();
        this.narrowed = new PairIndex();
        this.readers = new PairIndex();
        this.gpu = new KernelOutput();
        this.variant = null;
        this.program = program;
        this.layout = layout;
        this.hole = null;
        this.variables = null;
        this.constructorArguments = null;
        this.genericOwner = null;
        this.memberRoutine = null;
        this.genericRoutine = null;
        this.genericContract = null;
        this.inside = false;
        this.operationBindings = new IdList<Binding>();
        this.stepBinding = null;
        this.stepError = null;
        this.raises = null;
        this.names = names;
        this.module = is<string>(module) ? null : module;
        this.shared = is<string>(module) && module === typesModule;
        this.test = test;
        this.imports = createList<Import>();
        this.items = createList<Item>();
        this.starts = new Uint32Vector(0xffff_ffff);
        this.start = 0;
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
        this.constants = zeros(program.constants());
        this.values = zeros(program.values());
        this.closures = zeros(program.closures());
        this.environments = zeros(program.closures());
        this.frames = zeros(names.frames.count());
        this.types = zeros(program.types.count() * typeForms);
        this.structs = zeros(program.types.count());
        this.descriptors = new IdList<TypeRow>();
        this.libraryNames = new TextIndex(0xffff_fff0);
        this.libraryBindings = new IdList<Binding>();
        this.changeInputs = createList<ChangeInput>();
        this.origins = new IdList<TypeParameter>();
        this.choosers = new PairIndex();
        this.nothing = this.tree.types.run(new IdList<Type>());
    }

    parameters(this: mut<Link>, owner: TypeId | null, routine: InstanceId | null): void {
        this.variables = null;
        this.genericOwner = owner;
        this.genericRoutine = routine;
        this.operationBindings = new IdList<Binding>();
        this.stepBinding = null;
        this.stepError = null;
        if (owner === null && routine === null) {
            return;
        }
        let variables = new IdList<TypeParameter>();
        if (owner !== null && shaped(this.program, owner)) {
            const count: uint32 = this.names.families.applied(owner) ? this.names.families.shapeCount(owner) : 0;
            for (let i: uint32 = 0; i < count; i += 1) {
                const index = this.names.families.variable(owner, null, i);
                if (index !== null) {
                    const name = this.names.families.shapeName(this.program, owner, i);
                    const powers = this.names.families.floor(this.program, this.layout, owner, i);
                    const bound = this.bound(powers);
                    variables.append(this.variable(bound, index, name, null));
                }
            }
        } else if (owner !== null) {
            const formals = this.names.families.source.formals(owner);
            for (let i: uint32 = 0; i < this.program.types.argumentCount(owner); i += 1) {
                const type = this.program.types.argument(owner, i);
                const index = this.names.families.variable(owner, routine, i);
                if (index !== null) {
                    const name = i < rowCount(formals) ? rowAt(formals, i).name : null;
                    const bound = this.parameterBound(owner, routine, type, i);
                    variables.append(this.variable(bound, index, name, null));
                }
            }
            const extras: uint32 =
                routine === null && genericClass(this.program, owner)
                    ? this.names.families.generics.extraCount(this.program, owner)
                    : 0;
            for (let i: uint32 = 0; i < extras; i += 1) {
                const position = this.names.families.generics.extraField(this.program, owner, i);
                const name = concat(fieldAt(this.program, owner, position).name, "Storage");
                const index = variables.count();
                const powers = this.names.families.extraFloor(this.program, this.layout, owner, i);
                const bound = this.bound(powers);
                variables.append(this.variable(bound, index, name, null));
            }
        }
        if (routine !== null) {
            const offset: uint32 = owner === null ? 0 : this.program.types.argumentCount(owner);
            const formals = this.names.families.source.formals(routine);
            const key = this.program.instance(routine).application;
            for (let i: uint32 = 0; i < key.actuals.count; i += 1) {
                const type = this.program.at(key.actuals, i);
                const index = this.names.families.variable(owner, routine, offset + i);
                if (index !== null) {
                    const name = i < rowCount(formals) ? rowAt(formals, i).name : null;
                    const bound = this.parameterBound(owner, routine, type, offset + i);
                    variables.append(this.variable(bound, index, name, offset + i));
                }
            }
        }
        this.variables = this.tree.typeParameters.run(variables);
    }

    // The origin of a read loan of a parameter: [origin_key: ImmOrigin = ImmStaticOrigin]. A number has none, so the
    // default counts there.
    loanOrigin(this: mut<Link>, name: string): Id<Type> {
        const binding = this.tree.bindings.add(new Binding(concat("origin_", name)));
        const bound = this.plain(intrinsicReadOrigin);
        const usual = this.plain(intrinsicStaticOrigin);
        this.origins.append(this.tree.typeParameters.add(new TypeParameter(binding, bound, usual)));
        return this.plain(binding);
    }

    argumentOrigin(this: mut<Link>, change: boolean): Id<Type> {
        const name = concat("origin_argument_", decimal(this.origins.count()));
        const binding = this.tree.bindings.add(new Binding(name));
        const bound = this.plain(change ? intrinsicOrigin : intrinsicReadOrigin);
        this.origins.append(this.tree.typeParameters.add(new TypeParameter(binding, bound, null)));
        return this.plain(binding);
    }

    writableParameter(this: mut<Link>, index: uint32): Id<TypeParameter> {
        const name = concat("origin_write_", decimal(index));
        const binding = this.tree.bindings.add(new Binding(name));
        const bound = this.plain(intrinsicChangeOrigin);
        return this.tree.typeParameters.add(new TypeParameter(binding, bound, null));
    }

    writableOrigin(this: mut<Link>): Id<Type> {
        const index = this.origins.count();
        const parameter = this.writableParameter(index);
        this.origins.append(parameter);
        const binding = this.tree.typeParameters.at(parameter).binding;
        return this.plain(binding);
    }

    changeInput(this: mut<Link>, input: uint32, position: uint32): Id<Type> {
        const count = rowCount(this.changeInputs);
        for (let i: uint32 = 0; i < count; i += 1) {
            const row = rowAt(this.changeInputs, i);
            if (row.input === input && row.position === position) {
                return row.value;
            }
        }
        const binding = this.tree.bindings.add(new Binding(concat("origin_change_", decimal(count))));
        const bound = this.plain(intrinsicChangeOrigin);
        this.origins.append(this.tree.typeParameters.add(new TypeParameter(binding, bound, null)));
        const value = this.plain(binding);
        appendRow(this.changeInputs, new ChangeInput(input, position, value));
        return value;
    }

    retainChange(this: mut<Link>, input: uint32, position: uint32, value: Id<Type>): void {
        for (let i: uint32 = 0; i < rowCount(this.changeInputs); i += 1) {
            const row = rowAt(this.changeInputs, i);
            if (row.position === position && row.value.same(value)) {
                return;
            }
        }
        appendRow(this.changeInputs, new ChangeInput(input, position, value));
    }

    joinsChanges(): boolean {
        return rowCount(this.changeInputs) !== 0;
    }

    joinedChange(this: mut<Link>, position: uint32, declared: Id<Type>): Id<Type> {
        let values = new IdList<Type>();
        for (let i: uint32 = 0; i < rowCount(this.changeInputs); i += 1) {
            const input = rowAt(this.changeInputs, i);
            if (input.position === position) {
                values.append(input.value);
            }
        }
        if (values.count() === 0) {
            return declared;
        }
        if (values.count() === 1) {
            return values.at(0);
        }
        const set = this.tree.types.run(values);
        return this.plain(new OriginOfPlaces(set, false));
    }

    // The parameters of a function that is finished: its types, then the origins of its loans.
    signature(this: mut<Link>, variables: Run<TypeParameter> | null): Run<TypeParameter> | null {
        if (this.origins.count() === 0) {
            return variables;
        }
        let all = new IdList<TypeParameter>();
        for (let i: uint32 = 0; variables !== null && i < variables.count; i += 1) {
            all.append(this.tree.typeParameters.item(variables, i));
        }
        for (let i: uint32 = 0; i < this.origins.count(); i += 1) {
            all.append(this.origins.at(i));
        }
        this.changeInputs = createList<ChangeInput>();
        this.origins.truncate(0);
        return this.tree.typeParameters.run(all);
    }

    parameterName(index: uint32, name: string | null): string {
        if (name !== null) {
            return this.names.spelling.type(name);
        }
        return index === 0 ? "Element" : concat("Element", decimal(index + 1));
    }

    private variable(
        this: mut<Link>,
        bound: Id<Type>,
        index: uint32,
        name: string | null,
        position: uint32 | null,
    ): Id<TypeParameter> {
        const binding = new Binding(this.parameterName(index, name));
        const id = this.tree.bindings.add(binding);
        let constraint = bound;
        const routine = this.genericRoutine;
        if (routine !== null && position !== null) {
            for (let i: uint32 = 0; i < rowCount(this.names.traitNames); i += 1) {
                if (!this.names.families.contracts.required(routine, position, i)) {
                    continue;
                }
                const word: string = rowAt(this.names.traitNames, i);
                const binding = this.common(word);
                const bound = this.plain(binding);
                constraint = this.plain(new TraitPair(constraint, bound));
            }
        }
        return this.tree.typeParameters.add(new TypeParameter(id, constraint, null));
    }

    private parameterBound(
        this: mut<Link>,
        owner: TypeId | null,
        routine: InstanceId | null,
        type: TypeId,
        position: uint32,
    ): Id<Type> {
        if (this.program.types.kind(type).same(kindStaticValue)) {
            const value = this.program.types.staticValue(type);
            const truth = !is<string>(value) && value.booleanValue() !== null;
            return this.plain(is<string>(value) ? intrinsicStaticString : truth ? intrinsicBool : intrinsicInt);
        }
        if (routine !== null) {
            if (this.names.families.exposed(routine, position)) {
                return this.constraint(type);
            }
            // A function beside the struct names the class in its first input and asks what the class asks.
            const asked =
                owner !== null &&
                position < this.program.types.argumentCount(owner) &&
                this.names.families.floor(this.program, this.layout, owner, position) !== 0;
            const powers: uint32 = asked || this.names.families.ended(routine, position) ? 1 : 0;
            return this.bound(powers);
        }
        const floor: uint32 =
            owner === null ? 0 : this.names.families.floor(this.program, this.layout, owner, position);
        return this.bound(floor);
    }

    // The bound for what Mojo may do with a value: 0 only move it, 1 also end it, 3 also copy it without a word.
    private bound(this: mut<Link>, powers: uint32): Id<Type> {
        if (powers === 0) {
            return this.plain(intrinsicMovable);
        }
        const movement = this.plain(powers === 3 ? intrinsicImplicitlyCopyable : intrinsicMovable);
        const native = this.plain(intrinsicDeinitable);
        return this.plain(new TraitPair(movement, native));
    }

    // A value with a planned end only moves. `end` of the runtime ends it.
    constraint(this: mut<Link>, type: TypeId): Id<Type> {
        if (this.layout.releasing.requiresPlan(type)) {
            return this.bound(0);
        }
        const capability = this.names.families.constraint(this.program, this.layout, type);
        const movement = this.plain(capability);
        const native = this.plain(intrinsicDeinitable);
        return this.plain(new TraitPair(movement, native));
    }

    begin(this: mut<Link>, origin: Origin | null): void {
        this.start = origin === null ? 0xffff_ffff : this.program.site(origin).start;
    }

    localName(this: mut<Link>, name: string | null): Id<Binding> {
        let binding = new Binding(name);
        if (name !== null) {
            binding.suggestion = this.names.spelling.value(name);
        }
        return this.tree.bindings.add(binding);
    }

    item(this: mut<Link>, item: owned<Item>): void {
        this.starts.append(this.start);
        appendRow(this.items, move(item));
    }

    private use(this: mut<Link>, module: string, name: string, declaration: Origin | TypeId | null): Id<Binding> {
        const local =
            this.module === null || declaration === null ? null : this.program.importName(this.module, declaration);
        const spelling = this.names.spelling;
        const wanted =
            local === null
                ? name
                : is<Id<TypeRow>>(declaration)
                  ? spelling.type(local.text)
                  : spelling.value(local.text);
        const binding = this.tree.bindings.add(
            local !== null && local.renamed ? definition(wanted) : new Binding(wanted),
        );
        if (module === identityModule) {
            this.tree.usesIdentity = true;
        }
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
        const binding = this.use(needed.module, needed.name, null);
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
    private own(this: mut<Link>, module: ModuleId, name: string, declaration: Origin | TypeId | null): Id<Binding> {
        if (this.module !== null && module.same(this.module)) {
            return this.tree.bindings.add(definition(name));
        }
        const path = this.names.modules.path(module);
        return this.use(path, name, declaration);
    }

    deviceRoutine(this: mut<Link>, index: uint32): Id<Binding> {
        if (this.variant === null) {
            throw new Error("Missing variant for device routine");
        }
        const known = this.variant.routines.lookup(index, 0);
        if (known !== null) {
            return new Id<Binding>(known);
        }
        const binding = this.tree.bindings.add(new Binding("device"));
        this.variant.routines.insert(index, 0, binding.position);
        return binding;
    }

    host(this: mut<Link>, index: uint32): Id<Binding> {
        const known = this.gpu.hosts.lookup(index, 0) ?? 0;
        if (known !== 0) {
            return new Id<Binding>(known - 1);
        }
        const body = this.layout.selected.body(index, new Host());
        const facts: borrow<Facts> = this.layout.selected.facts;
        if (index < facts.bodies.count) {
            // The first host use of a body is that body under its own name.
            const id = body.id;
            return is<Id<InstanceKey>>(id) ? this.instance(id) : this.closure(id);
        }
        const module = homeOf(this.program, body);
        const instance = this.layout.selected.facts.kernels.hostInstance(index);
        if (instance === null) {
            throw new Error("Missing host specialization");
        }
        const name = this.names.host(instance);
        const binding = this.own(module, name, null);
        this.gpu.hosts.insert(index, 0, binding.position + 1);
        return binding;
    }

    instance(this: mut<Link>, target: InstanceId): Id<Binding> {
        const id = this.names.families.groups.routine(target);
        const known = this.instances.at(id.position);
        if (known !== 0) {
            return new Id<Binding>(known - 1);
        }
        const module = this.program.instance(id).module;
        const name = this.names.instance(id);
        const origin = this.program.instance(id).origin;
        const binding = this.own(module, name, origin);
        this.instances.replace(id.position, binding.position + 1);
        return binding;
    }

    // The function that chooses between the bodies of a routine by the type.
    chooser(this: mut<Link>, first: InstanceId): Id<Binding> {
        const known = this.choosers.lookup(first.position, 0);
        if (known !== null) {
            return new Id<Binding>(known);
        }
        const module = this.program.instance(first).module;
        const name = this.names.chooser(first);
        const origin = this.program.instance(first).origin;
        const binding = this.own(module, name, origin);
        this.choosers.insert(first.position, 0, binding.position);
        return binding;
    }

    // The function with the code of an arrow, and the struct of what it has captured.
    closure(this: mut<Link>, id: ClosureId): Id<Binding> {
        const known = this.closures.at(id.position);
        if (known !== 0) {
            return new Id<Binding>(known - 1);
        }
        const row = this.names.closures.at(id);
        const binding = this.own(row.module, row.name, null);
        this.closures.replace(id.position, binding.position + 1);
        return binding;
    }

    environment(this: mut<Link>, id: ClosureId): Id<Binding> {
        const known = this.environments.at(id.position);
        if (known !== 0) {
            return new Id<Binding>(known - 1);
        }
        const row = this.names.closures.at(id);
        const binding = this.own(row.module, row.environment, null);
        this.environments.replace(id.position, binding.position + 1);
        return binding;
    }

    // The struct of the frame of a body that waits, and the function with its code.
    frame(this: mut<Link>, body: uint32): Id<Binding> {
        const number = this.names.frames.number(body, null);
        return this.frameAt(number - 1);
    }

    frameAt(this: mut<Link>, position: uint32): Id<Binding> {
        const known = this.frames.at(position);
        if (known !== 0) {
            return new Id<Binding>(known - 1);
        }
        const row: FrameName = this.names.frames.row(position);
        const binding = this.own(row.module, row.name, null);
        this.frames.replace(position, binding.position + 1);
        return binding;
    }

    constant(this: mut<Link>, id: ModuleConstantId): Id<Binding> {
        const known = this.constants.at(id.position);
        if (known !== 0) {
            return new Id<Binding>(known - 1);
        }
        const module = this.program.constant(id).module;
        const name = this.names.constant(id);
        const origin = this.program.constant(id).origin;
        const binding = this.own(module, name, origin);
        this.constants.replace(id.position, binding.position + 1);
        if (is<TextConstant>(this.program.value(this.program.constant(id).value))) {
            this.tree.markText(binding, false);
        }
        return binding;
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
        return this.namedLibrary(module, name, null);
    }

    namedLibrary(this: mut<Link>, module: string, name: string, declaration: Origin | TypeId | null): Id<Binding> {
        const full = concat(concat(module, "."), name);
        const position = this.libraryNames.intern(full);
        if (position === null) {
            throw new Error("Too many names of a library");
        }
        if (position < this.libraryBindings.count()) {
            return this.libraryBindings.at(position);
        }
        const binding = this.use(module, name, declaration);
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
        return this.companion(type, name);
    }

    companion(this: mut<Link>, type: TypeId, name: string): Id<Binding> {
        const module = this.names.structs.at(type).module;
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
            this.libraryBindings.append(this.tree.bindings.add(definition(name)));
        }
        return this.libraryBindings.at(position);
    }

    // The struct of a type of the program.
    struct(this: mut<Link>, target: TypeId): Id<Binding> {
        const type = this.names.families.groups.layout(target);
        const known = this.structs.at(type.position);
        if (known !== 0) {
            return new Id<Binding>(known - 1);
        }
        const row = this.names.structs.at(type);
        const module: ModuleId | null = row.module;
        const name: string = row.name;
        const binding = this.where(module, name, type);
        this.structs.replace(type.position, binding.position + 1);
        if (this.program.types.kind(type).same(kindCallable)) {
            this.descriptors.append(type);
        }
        return binding;
    }

    private where(this: mut<Link>, module: ModuleId | null, name: string, type: TypeId): Id<Binding> {
        if (module !== null) {
            return this.own(module, name, type);
        }
        return this.shared ? this.tree.bindings.add(definition(name)) : this.use(typesModule, name, type);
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
    plain(this: mut<Link>, name: owned<TypeName>): Id<Type> {
        return this.tree.types.add(new Type(move(name), this.nothing));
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
    place(this: mut<Link>, origin: SourceSite): Id<Expression> {
        return this.tree.addExpression(new TextLiteral(placeText(this.program, origin)));
    }

    // Keep each source declaration and the helpers emitted for it together.
    finish(this: mut<Link>): void {
        for (let position: uint32 = 0; position < rowCount(this.imports); position += 1) {
            const row = rowAt(this.imports, position);
            this.tree.items.add(row);
        }
        const order = sourceOrder(this.starts);
        for (let position: uint32 = 0; position < order.count(); position += 1) {
            const row = rowAt(this.items, order.at(position));
            this.tree.items.add(row);
        }
    }
}

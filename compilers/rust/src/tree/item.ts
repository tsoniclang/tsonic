import type { Projection, VariantPath } from "./expression.js";
import { type GateMode } from "./choices.js";
import type { owned, ImplicitlyCopyable, uint32 } from "@platform/core";
import type { Id } from "@base/identity/id";
import type { Expression, Remap, TaskStart } from "./expression.js";
import type { Block } from "./block.js";
import type { Run } from "./run.js";
import type { ArrowForm, Type } from "./type.js";
import type { Mark } from "./attribute.js";
import type { Routine } from "./routine.js";

export class Module implements ImplicitlyCopyable {
    sibling: string | null;
    readonly name: string;
    readonly path: string;

    constructor(name: owned<string>, path: owned<string>) {
        this.sibling = null;
        this.name = name;
        this.path = path;
    }
}

export class Start implements ImplicitlyCopyable {
    readonly fails: boolean;
    readonly module: string;
    readonly name: string;

    constructor(module: owned<string>, name: owned<string>, fails: boolean) {
        this.fails = fails;
        this.module = module;
        this.name = name;
    }
}

export class Gate implements ImplicitlyCopyable {
    readonly waits: boolean;
    readonly mode: GateMode;
    readonly release: uint32;
    constructor(waits: boolean, mode: GateMode, release: uint32) {
        this.waits = waits;
        this.mode = mode;
        this.release = release;
    }
}

export class Boundary implements ImplicitlyCopyable {
    readonly gate: Gate;
    readonly output: Type;
    readonly changes: boolean;
    readonly fails: boolean;

    readonly executor: boolean;

    constructor(output: Type, changes: boolean, fails: boolean, gate: Gate, executor: boolean) {
        this.executor = executor;
        this.gate = gate;
        this.output = output;
        this.changes = changes;
        this.fails = fails;
    }
}

export class Export implements ImplicitlyCopyable {
    readonly module: string;
    readonly name: string;
    readonly alias: string;
    readonly inputs: Run<Type>;
    readonly boundary: Boundary | null;

    constructor(
        module: owned<string>,
        name: owned<string>,
        alias: owned<string>,
        inputs: Run<Type>,
        boundary: Boundary | null,
    ) {
        this.inputs = inputs;
        this.boundary = boundary;
        this.module = module;
        this.name = name;
        this.alias = alias;
    }
}

export class Descent implements ImplicitlyCopyable {
    readonly field: string;
    readonly children: boolean;
    readonly actions: Block;
    readonly fails: boolean;
    readonly executor: string | null;
    constructor(
        field: owned<string>,
        children: boolean,
        actions: Block,
        fails: boolean,
        executor: owned<string | null>,
    ) {
        this.executor = executor;
        this.field = field;
        this.children = children;
        this.actions = actions;
        this.fails = fails;
    }
}

export class NativeDrop implements ImplicitlyCopyable {
    readonly actions: Block;
    readonly field: string | null;
    readonly children: boolean;
    constructor(actions: Block, field: owned<string | null>, children: boolean) {
        this.field = field;
        this.children = children;
        this.actions = actions;
    }
}

export class Cleanup implements ImplicitlyCopyable {
    group: uint32 | null;
    // A caller that knows the end cannot fail ends the value without a result.
    certain: boolean;
    readonly actions: Block;
    readonly fails: boolean;

    readonly recursive: boolean;
    readonly changes: boolean;
    readonly executor: string | null;
    constructor(actions: Block, fails: boolean, recursive: boolean, changes: boolean, executor: owned<string | null>) {
        this.group = null;
        this.certain = false;
        this.executor = executor;
        this.changes = changes;
        this.recursive = recursive;
        this.actions = actions;
        this.fails = fails;
    }
}

export class CopyForm implements ImplicitlyCopyable {
    readonly allowed: boolean;
    readonly bits: boolean;
    constructor(allowed: boolean, bits: boolean) {
        this.allowed = allowed;
        this.bits = bits;
    }
}

export class StructForm implements ImplicitlyCopyable {
    lifetimes: uint32;
    readonly copies: CopyForm;
    readonly identity: boolean;
    readonly access: uint32 | null;
    authored: boolean;
    readonly words: uint32;
    readonly finish: boolean;
    constructor(copies: CopyForm, identity: boolean, access: uint32 | null, finish: boolean, words: uint32) {
        this.lifetimes = 0;
        this.authored = false;
        this.words = words;
        this.finish = finish;
        this.access = access;
        this.copies = copies;
        this.identity = identity;
    }
}

export class FieldWord implements ImplicitlyCopyable {
    readonly name: string;
    readonly parameter: string | null;

    constructor(name: owned<string>, parameter: owned<string | null>) {
        this.name = name;
        this.parameter = parameter;
    }
}

export class StoredField implements ImplicitlyCopyable {
    readonly logical: uint32;
    readonly wrapper: string | null;
    constructor(logical: uint32, wrapper: owned<string | null>) {
        this.logical = logical;
        this.wrapper = wrapper;
    }
}

export class Packing implements ImplicitlyCopyable {
    readonly first: uint32;
    readonly cap: uint32;
    readonly outer: uint32;
    readonly direct: boolean;
    constructor(first: uint32, cap: uint32, outer: uint32, direct: boolean) {
        this.first = first;
        this.cap = cap;
        this.outer = outer;
        this.direct = direct;
    }
}

export class Struct implements ImplicitlyCopyable {
    parameters: Run<Type> | null;
    marker: string | null;
    phantoms: Run<Type> | null;
    packing: Packing | null;
    readonly name: string;
    readonly fields: Run<Type>;
    readonly attributes: Run<Mark> | null;
    readonly form: StructForm;

    constructor(name: owned<string>, fields: Run<Type>, form: StructForm, attributes: Run<Mark> | null) {
        this.parameters = null;
        this.marker = null;
        this.phantoms = null;
        this.packing = null;
        this.attributes = attributes;
        this.name = name;
        this.fields = fields;
        this.form = form;
    }
}

export class TypeEnd implements ImplicitlyCopyable {
    foreign: Type | null;
    witness: string;
    introduce: boolean;
    route: string;
    introduceRoute: boolean;
    nativeRoutes: Run<Type> | null;
    predicates: Run<Type> | null;
    stepOnly: boolean;
    readonly name: string;
    readonly lifetimes: uint32;
    readonly parameters: Run<Type> | null;
    readonly release: Cleanup | NativeDrop | Descent;
    releaseArguments: Run<Type> | null;
    releaseParameters: Run<Type> | null;
    constructor(
        name: owned<string>,
        lifetimes: uint32,
        parameters: Run<Type> | null,
        release: Cleanup | NativeDrop | Descent,
    ) {
        this.predicates = null;
        this.stepOnly = false;
        this.foreign = null;
        this.witness = "";
        this.introduce = false;
        this.route = "";
        this.introduceRoute = false;
        this.nativeRoutes = null;
        this.name = name;
        this.lifetimes = lifetimes;
        this.parameters = parameters;
        this.release = release;
        this.releaseArguments = null;
        this.releaseParameters = null;
    }
}

export class Notice implements ImplicitlyCopyable {
    readonly subject: string;
    readonly text: string;

    constructor(subject: owned<string>, text: owned<string>) {
        this.subject = subject;
        this.text = text;
    }
}

export class StaticValue implements ImplicitlyCopyable {
    // A home for a constant of one body. Every other one is a module constant and is read by its name.
    local: boolean;
    readonly constant: boolean;
    readonly name: string;
    readonly type: Type;
    readonly value: Id<Expression>;
    readonly lazy: boolean;

    constructor(name: owned<string>, type: Type, value: Id<Expression>, lazy: boolean, constant: boolean) {
        this.local = false;
        this.constant = constant;
        this.name = name;
        this.type = type;
        this.value = value;
        this.lazy = lazy;
    }
}

export class NativeAlias implements ImplicitlyCopyable {
    // For a closed application use the same lifetime parameters as the nominal declaration.
    applicationLifetimes: uint32 | null;
    generic: boolean;
    lifetime: boolean;
    scoped: boolean;
    readonly name: string;
    readonly path: string;
    readonly args: Run<Type>;
    constructor(name: owned<string>, path: owned<string>, args: Run<Type>) {
        this.applicationLifetimes = null;
        this.generic = false;
        this.scoped = false;
        this.lifetime = false;
        this.name = name;
        this.path = path;
        this.args = args;
    }
}

export class SliceView implements ImplicitlyCopyable {
    readonly trait: Trait;
    readonly slice: Type;
    constructor(trait: Trait, slice: Type) {
        this.trait = trait;
        this.slice = slice;
    }
}

// One bound of a promise, on the actual type of the application.
export class ThreadCondition implements ImplicitlyCopyable {
    readonly type: Id<Type>;
    readonly send: boolean;
    constructor(type: Id<Type>, send: boolean) {
        this.type = type;
        this.send = send;
    }
}

// The implementation of Send or Sync that a class promises for itself.
export class ThreadImplementation implements ImplicitlyCopyable {
    arguments: Run<Type> | null;
    readonly name: string;
    readonly send: boolean;
    readonly lifetimes: uint32;
    readonly conditions: Run<ThreadCondition>;
    constructor(name: owned<string>, send: boolean, lifetimes: uint32, conditions: Run<ThreadCondition>) {
        this.arguments = null;
        this.name = name;
        this.send = send;
        this.lifetimes = lifetimes;
        this.conditions = conditions;
    }
}

export type Item =
    | ThreadImplementation
    | SliceView
    | NativeAlias
    | LoanEnum
    | StaticValue
    | Notice
    | Trait
    | Arrow
    | Enumeration
    | Struct
    | TypeEnd
    | Module
    | Routine
    | Start
    | Export;

export class Variant implements ImplicitlyCopyable {
    job: uint32 | null;
    readonly name: string;
    readonly type: Type;

    readonly release: boolean;

    readonly fails: boolean;

    readonly recursive: boolean;
    executor: boolean;
    constructor(name: owned<string>, type: Type, release: boolean, fails: boolean, recursive: boolean) {
        this.job = null;
        this.executor = false;
        this.recursive = recursive;
        this.fails = fails;
        this.release = release;
        this.name = name;
        this.type = type;
    }
}

// One conversion of a borrowed union, as a method of its enum.
export class ViewMethod implements ImplicitlyCopyable {
    readonly source: string;
    readonly name: string;
    readonly target: string;
    readonly lifetime: boolean;
    readonly arms: Remap;

    constructor(source: owned<string>, name: owned<string>, target: owned<string>, lifetime: boolean, arms: Remap) {
        this.source = source;
        this.name = name;
        this.target = target;
        this.lifetime = lifetime;
        this.arms = arms;
    }
}

export class LoanEnum implements ImplicitlyCopyable {
    parameters: Run<Type> | null;
    lifetime: boolean;
    readonly name: string;
    readonly arms: Run<Variant>;

    constructor(name: owned<string>, arms: Run<Variant>) {
        this.parameters = null;
        this.lifetime = false;
        this.name = name;
        this.arms = arms;
    }
}

export class Enumeration implements ImplicitlyCopyable {
    releaseArguments: Run<Type> | null;
    releaseParameters: Run<Type> | null;
    parameters: Run<Type> | null;
    group: uint32 | null;
    lifetime: boolean;
    readonly name: string;
    readonly arms: Run<Variant>;
    readonly copies: CopyForm;

    readonly releases: boolean;

    readonly fails: boolean;

    executor: string | null;
    constructor(name: owned<string>, arms: Run<Variant>, copies: CopyForm, releases: boolean, fails: boolean) {
        this.releaseArguments = null;
        this.releaseParameters = null;
        this.parameters = null;
        this.group = null;
        this.lifetime = false;
        this.executor = null;
        this.fails = fails;
        this.releases = releases;
        this.name = name;
        this.arms = arms;
        this.copies = copies;
    }
}

export class Supplier implements ImplicitlyCopyable {
    readonly name: string;
    readonly variant: string;
    readonly form: ArrowForm;
    readonly count: uint32;
    constructor(name: owned<string>, variant: owned<string>, form: ArrowForm, count: uint32) {
        this.count = count;
        this.name = name;
        this.variant = variant;
        this.form = form;
    }
}

export class Arrow implements ImplicitlyCopyable {
    firstCase: uint32;
    afterCases: uint32;
    readonly name: string;
    readonly inputs: Run<Type>;
    readonly result: Type;

    readonly form: ArrowForm;
    readonly suppliers: Run<Supplier>;
    // The first input is the group of a scope, and the captured loans of the closures outlive its region.
    scoped: boolean;
    constructor(name: owned<string>, inputs: Run<Type>, result: Type, form: ArrowForm, suppliers: Run<Supplier>) {
        this.firstCase = 0;
        this.afterCases = 0;
        this.scoped = false;
        this.suppliers = suppliers;
        this.form = form;
        this.name = name;
        this.inputs = inputs;
        this.result = result;
    }
}

export class TraitCall implements ImplicitlyCopyable {
    readonly path: string;
    readonly effect: boolean | TaskStart;

    readonly forwarded: boolean;
    readonly count: uint32;
    constructor(path: owned<string>, effect: boolean | TaskStart, forwarded: boolean, count: uint32) {
        this.count = count;
        this.forwarded = forwarded;
        this.path = path;
        this.effect = effect;
    }
}

export class TraitMethod implements ImplicitlyCopyable {
    context: string | null;
    executor: string | null;
    projection: Type | null;
    name: string;
    borrowsSelf: boolean;
    readonly call: TraitCall | null;
    readonly inputs: Run<Type>;
    readonly result: Type;
    readonly receiver: string;

    readonly plain: boolean;
    constructor(call: TraitCall | null, inputs: Run<Type>, result: Type, receiver: owned<string>, plain: boolean) {
        this.name = "";
        this.borrowsSelf = false;
        this.context = null;
        this.executor = null;
        this.projection = null;
        this.plain = plain;
        this.call = call;
        this.inputs = inputs;
        this.result = result;
        this.receiver = receiver;
    }
}

export class TraitEnd implements ImplicitlyCopyable {
    group: uint32 | null;
    readonly releases: boolean;
    readonly fails: boolean;
    readonly walk: boolean;
    readonly visit: boolean;

    readonly executor: string | null;
    forwards: boolean;
    constructor(releases: boolean, fails: boolean, walk: boolean, visit: boolean, executor: owned<string | null>) {
        this.group = null;
        this.forwards = false;
        this.executor = executor;
        this.releases = releases;
        this.fails = fails;
        this.walk = walk;
        this.visit = visit;
    }
}

export class Question implements ImplicitlyCopyable {
    readonly fields: Run<Type>;
    readonly arms: Run<VariantPath>;
    readonly reads: Run<Projection>;
    readonly complete: boolean;
    constructor(fields: Run<Type>, arms: Run<VariantPath>, reads: Run<Projection>, complete: boolean) {
        this.fields = fields;
        this.arms = arms;
        this.reads = reads;
        this.complete = complete;
    }
}

export class Disposal implements ImplicitlyCopyable {
    readonly executor: string;
    readonly detach: boolean;
    readonly operation: uint32;
    readonly fails: boolean;
    constructor(detach: boolean, operation: uint32, fails: boolean, executor: string) {
        this.executor = executor;
        this.detach = detach;
        this.operation = operation;
        this.fails = fails;
    }
}

export class Trait implements ImplicitlyCopyable {
    readonly name: string;
    readonly concrete: Type | null;
    readonly methods: Run<TraitMethod>;
    parameters: Run<Type> | null;
    readonly end: TraitEnd | null;
    parents: Run<string> | null;
    readView: Type | null;
    question: Question | null;
    joined: Run<Variant> | null;
    family: Run<Type> | null;
    image: Type | null;
    disposal: Disposal | null;
    constantType: Type | null;
    constantValue: Id<Expression> | null;
    binders: Run<Type> | null;
    predicates: Run<Type> | null;

    send: boolean;
    sync: boolean;
    lifetime: boolean;
    constructor(name: owned<string>, concrete: Type | null, methods: Run<TraitMethod>, end: TraitEnd | null) {
        this.parameters = null;
        this.parents = null;
        this.readView = null;
        this.joined = null;
        this.question = null;
        this.family = null;
        this.image = null;
        this.disposal = null;
        this.constantType = null;
        this.constantValue = null;
        this.binders = null;
        this.predicates = null;
        this.lifetime = false;
        this.send = false;
        this.sync = false;
        this.name = name;
        this.concrete = concrete;
        this.methods = methods;
        this.end = end;
    }
}

export class PublicName implements ImplicitlyCopyable {
    readonly target: string;
    readonly name: string;
    readonly representation: Type | null;
    constructor(target: owned<string>, name: owned<string>, representation: Type | null) {
        this.representation = representation;
        this.target = target;
        this.name = name;
    }
}

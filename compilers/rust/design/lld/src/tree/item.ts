import type { Projection, VariantPath } from "./expression.js";
import { type GateMode } from "./choices.js";
/** [lld]
 * A static method with a caller context names its associated type, driver and
 * implementation projection. A declaration has no implementation projection.
 * A disposal trait takes the value by ownership. Record whether its implementation transfers the task, which ordinary end it calls, and whether the joined operation returns a failure.
 * A structural question carries the field types, the accepted variants and one native projection per field per accepted variant, in field order.
 * The ordered arms of a projected union identify its constructors and tests. An empty path on an implementation denotes the single bare payload.
 * A family trait binds the arguments of its associated type. The implementation maps those arguments and its own captures to a type.
 * An associated constant records its declared type and the closed initializer on an implementation.
 * An implementation may quantify its receiver and carry the requirements of the methods it forwards.
 * A trait with a readView declares the associated bound or supplies its concrete type.
 * Trait calls name the exact destination and argument count. Input conversions belong to the trait method, with no assumption that copies form a prefix.
 * A structure stores its field spellings separately from its authored origin.
 * Store release binders independently of the ordinary declaration. A release requirement belongs on the implementation that calls it.
 * A static trait stores the declaration parameters or the implementation arguments. Only a dynamic trait has an object release entry.
 * The owned and loan enums share their binder list. A missing list preserves a concrete enum.
 * Owns: Items of a module: use, struct, enum, trait, impl, function, constant, static.
 * Keep declared type parameters on the generic struct.
 * A generic struct records the missing storage parameters as one zero-sized marker and its field name.
 * FieldWord records the chosen spelling and whether that authored spelling requires a local case allowance.
 * An external generic declaration keeps its native parameter list through a re-export. A closed alias names one application.
 * A struct or enum declares the storage once. A TypeEnd implements an operation for one receiver application, including delegation to the selected original operation. It carries the release parameters, receiver arguments and closed cleanup. There is no end item for storage without a release.
 * A thread implementation names an exact receiver including its native argument run, if any.
 * A step on an application with an existing ordinary release has no second release entry.
 * Step-only structures carry the concrete argument list used by their queue, independently of any generic end.
 * Excludes: Source semantics or an executable copy of shared instructions.
 * A consuming end retains its structural predicates on the implementation, separately from the declaration.
 * A selected trait call records whether its read arguments must be copied through their references.
 * An end may supply the exact foreign leaf. Its witness belongs to the trait and only the first foreign end introduces the marker.
 */

import type { Remap } from "./expression.js";
import { design } from "../../design.js";
import type { owned, ImplicitlyCopyable, uint32 } from "@platform/core";
import type { Id } from "@base/identity/id";
import type { Expression, TaskStart } from "./expression.js";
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
        design();
    }
}

export class Start implements ImplicitlyCopyable {
    readonly fails: boolean;
    readonly module: string;
    readonly name: string;

    constructor(module: owned<string>, name: owned<string>, fails: boolean) {
        design();
    }
}

export class Gate implements ImplicitlyCopyable {
    readonly waits: boolean;
    readonly mode: GateMode;
    readonly release: uint32;
    constructor(waits: boolean, mode: GateMode, release: uint32) {
        design();
    }
}

export class Boundary implements ImplicitlyCopyable {
    readonly gate: Gate;
    readonly output: Type;
    readonly changes: boolean;
    readonly fails: boolean;

    readonly executor: boolean;

    constructor(output: Type, changes: boolean, fails: boolean, gate: Gate, executor: boolean) {
        design();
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
        design();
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
        design();
    }
}

export class NativeDrop implements ImplicitlyCopyable {
    readonly actions: Block;
    /** [lld] If present, detach a recursive child before each nested automatic end. */
    readonly field: string | null;
    readonly children: boolean;
    constructor(actions: Block, field: owned<string | null>, children: boolean) {
        design();
    }
}

export class Cleanup implements ImplicitlyCopyable {
    group: uint32 | null;
    /** [lld] A caller that knows the end cannot fail ends the value without a result. */
    certain: boolean;
    readonly actions: Block;
    readonly fails: boolean;

    readonly recursive: boolean;
    readonly changes: boolean;
    readonly executor: string | null;
    constructor(actions: Block, fails: boolean, recursive: boolean, changes: boolean, executor: owned<string | null>) {
        design();
    }
}

export class CopyForm implements ImplicitlyCopyable {
    readonly allowed: boolean;
    readonly bits: boolean;
    constructor(allowed: boolean, bits: boolean) {
        design();
    }
}

export class StructForm implements ImplicitlyCopyable {
    /** [lld] How many lifetimes the struct declares. The rows of its fields name them, see Type.letter. */
    lifetimes: uint32;
    readonly copies: CopyForm;
    readonly identity: boolean;
    readonly access: uint32 | null;
    /** [lld] Only a source declaration provides authored lint sites. */
    authored: boolean;
    readonly words: uint32;
    readonly finish: boolean;
    constructor(copies: CopyForm, identity: boolean, access: uint32 | null, finish: boolean, words: uint32) {
        design();
    }
}

export class FieldWord implements ImplicitlyCopyable {
    readonly name: string;
    readonly parameter: string | null;

    constructor(name: owned<string>, parameter: owned<string | null>) {
        design();
    }
}

export class StoredField implements ImplicitlyCopyable {
    readonly logical: uint32;
    readonly wrapper: string | null;
    constructor(logical: uint32, wrapper: owned<string | null>) {
        design();
    }
}

export class Packing implements ImplicitlyCopyable {
    readonly first: uint32;
    readonly cap: uint32;
    readonly outer: uint32;
    readonly direct: boolean;
    constructor(first: uint32, cap: uint32, outer: uint32, direct: boolean) {
        design();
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
        design();
    }
}

/** [lld] Implement the selected end on its own receiver. An ordinary native drop binds every parameter of the struct. */
export class TypeEnd implements ImplicitlyCopyable {
    foreign: Type | null;
    witness: string;
    introduce: boolean;
    /** [lld] A local projection per consuming operation. The first leaf owns the trait and carrier implementations. */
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
        design();
    }
}

export class Notice implements ImplicitlyCopyable {
    readonly subject: string;
    readonly text: string;

    constructor(subject: owned<string>, text: owned<string>) {
        design();
    }
}

export class StaticValue implements ImplicitlyCopyable {
    /** [lld] The home of a constant of one body, always printed. Every other home is a module constant and is printed only when
     * its name is used. Set by values/constant. */
    local: boolean;
    /** [lld] A non-lazy bitwise module constant with no escaping address can be a native const. */
    readonly constant: boolean;
    readonly name: string;
    readonly type: Type;
    readonly value: Id<Expression>;
    readonly lazy: boolean;

    constructor(name: owned<string>, type: Type, value: Id<Expression>, lazy: boolean, constant: boolean) {
        design();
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
        design();
    }
}

export class SliceView implements ImplicitlyCopyable {
    readonly trait: Trait;
    readonly slice: Type;
    constructor(trait: Trait, slice: Type) {
        design();
    }
}

/** [lld] One bound of a promise, on the actual type of the application. */
export class ThreadCondition implements ImplicitlyCopyable {
    readonly type: Id<Type>;
    readonly send: boolean;
    constructor(type: Id<Type>, send: boolean) {
        design();
    }
}

/** [lld] The implementation of Send or Sync that a class promises for itself. */
export class ThreadImplementation implements ImplicitlyCopyable {
    arguments: Run<Type> | null;
    readonly name: string;
    readonly send: boolean;
    readonly lifetimes: uint32;
    readonly conditions: Run<ThreadCondition>;
    constructor(name: owned<string>, send: boolean, lifetimes: uint32, conditions: Run<ThreadCondition>) {
        design();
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
        design();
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
        design();
    }
}

export class LoanEnum implements ImplicitlyCopyable {
    parameters: Run<Type> | null;
    lifetime: boolean;
    readonly name: string;
    readonly arms: Run<Variant>;

    constructor(name: owned<string>, arms: Run<Variant>) {
        design();
    }
}

export class Enumeration implements ImplicitlyCopyable {
    /** [lld] Typed receiver arguments for a partial release implementation on the selected payloads. */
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
        design();
    }
}

export class Supplier implements ImplicitlyCopyable {
    readonly name: string;
    readonly variant: string;
    readonly form: ArrowForm;
    readonly count: uint32;
    constructor(name: owned<string>, variant: owned<string>, form: ArrowForm, count: uint32) {
        design();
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
    /** [lld] The first input is the group of a scope, and the captured loans of the closures outlive its region. */
    scoped: boolean;
    constructor(name: owned<string>, inputs: Run<Type>, result: Type, form: ArrowForm, suppliers: Run<Supplier>) {
        design();
    }
}

export class TraitCall implements ImplicitlyCopyable {
    readonly path: string;
    readonly effect: boolean | TaskStart;

    readonly forwarded: boolean;
    readonly count: uint32;
    constructor(path: owned<string>, effect: boolean | TaskStart, forwarded: boolean, count: uint32) {
        design();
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
        design();
    }
}

export class TraitEnd implements ImplicitlyCopyable {
    group: uint32 | null;
    readonly releases: boolean;
    readonly fails: boolean;
    /** [lld] Use a shared release queue for a recursive interface release group. */
    readonly walk: boolean;
    /** [lld] Dispatch the concrete member of the same release group. */
    readonly visit: boolean;

    readonly executor: string | null;
    forwards: boolean;
    constructor(releases: boolean, fails: boolean, walk: boolean, visit: boolean, executor: owned<string | null>) {
        design();
    }
}

export class Question implements ImplicitlyCopyable {
    readonly fields: Run<Type>;
    readonly arms: Run<VariantPath>;
    readonly reads: Run<Projection>;
    readonly complete: boolean;
    constructor(fields: Run<Type>, arms: Run<VariantPath>, reads: Run<Projection>, complete: boolean) {
        design();
    }
}

export class Disposal implements ImplicitlyCopyable {
    readonly executor: string;
    readonly detach: boolean;
    readonly operation: uint32;
    readonly fails: boolean;
    constructor(detach: boolean, operation: uint32, fails: boolean, executor: string) {
        design();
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
    /** [lld] A release implementation for a loan-carrying trait object accepts every object lifetime. */
    lifetime: boolean;
    constructor(name: owned<string>, concrete: Type | null, methods: Run<TraitMethod>, end: TraitEnd | null) {
        design();
    }
}

export class PublicName implements ImplicitlyCopyable {
    readonly target: string;
    readonly name: string;
    readonly representation: Type | null;
    constructor(target: owned<string>, name: owned<string>, representation: Type | null) {
        design();
    }
}

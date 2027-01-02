import type { Id } from "@base/identity/id";
import type { ImplicitlyCopyable, uint32 } from "@platform/core";
import type { Binding } from "./binding.js";
import type { Expression } from "./expression.js";
import type { Deprecation, Routine } from "./routine.js";
import type { Run } from "./run.js";
import type { Convention, Type, TypeParameter } from "./type.js";

// `module` is a path of identifiers with points between them.
export class Import implements ImplicitlyCopyable {
    readonly module: string;
    readonly name: string;
    readonly binding: Id<Binding>;

    constructor(module: string, name: string, binding: Id<Binding>) {
        this.module = module;
        this.name = name;
        this.binding = binding;
    }
}

export class FunctionItem implements ImplicitlyCopyable {
    variables: Run<TypeParameter> | null;
    readonly binding: Id<Binding>;
    readonly routine: Routine;

    constructor(binding: Id<Binding>, routine: Routine) {
        this.binding = binding;
        this.variables = null;
        this.routine = routine;
    }
}

export class AliasItem implements ImplicitlyCopyable {
    readonly binding: Id<Binding>;
    readonly target: Id<Binding>;

    constructor(binding: Id<Binding>, target: Id<Binding>) {
        this.binding = binding;
        this.target = target;
    }
}

// With parameters it names the value or the type that their arguments choose.
export class ConstantItem implements ImplicitlyCopyable {
    variables: Run<TypeParameter> | null;
    readonly binding: Id<Binding>;
    readonly type: Id<Type>;
    readonly value: Id<Expression>;

    constructor(binding: Id<Binding>, type: Id<Type>, value: Id<Expression>) {
        this.variables = null;
        this.binding = binding;
        this.type = type;
        this.value = value;
    }
}

export class StructField implements ImplicitlyCopyable {
    readonly name: string;
    readonly type: Id<Type>;

    constructor(name: string, type: Id<Type>) {
        this.name = name;
        this.type = type;
    }
}

// How Mojo copies the values of a struct.
class CopyForm implements ImplicitlyCopyable {
    // The trait of Mojo, or null if a value cannot be copied.
    readonly trait: string | null;
    // For Mojo the bits are the whole value, so it neither copies nor releases anything else.
    readonly bits: boolean;

    constructor(trait: string | null, bits: boolean) {
        this.trait = trait;
        this.bits = bits;
    }
}

export type { CopyForm };

export const copyNever = new CopyForm(null, false);
export const copyWritten = new CopyForm("Copyable", false);
export const copySilent = new CopyForm("ImplicitlyCopyable", false);
export const copyBits = new CopyForm("TrivialRegisterPassable", true);

// What a planned release says in the head of a struct: Mojo refuses to release the values by itself.
export class StructEnd implements ImplicitlyCopyable {
    // The trait of types with a function `release` that needs nothing, or null.
    readonly trait: Id<Binding> | null;
    // The trait of a union that knows an end without its planned arms, or null.
    readonly leaves: Id<Binding> | null;
    // The parameters whose arguments decide whether Mojo can release the values by itself. Null if it never can.
    readonly given: Run<TypeParameter> | null;

    constructor(trait: Id<Binding> | null, leaves: Id<Binding> | null, given: Run<TypeParameter> | null) {
        this.trait = trait;
        this.leaves = leaves;
        this.given = given;
    }
}

// Suspended binds its owner executor separately from the step input.
export class ElementTrait implements ImplicitlyCopyable {
    readonly name: Id<Binding>;
    readonly element: Id<Type>;
    readonly associated: string;
    readonly executor: Id<Type> | null;

    constructor(name: Id<Binding>, element: Id<Type>, associated: string, executor: Id<Type> | null) {
        this.name = name;
        this.associated = associated;
        this.executor = executor;
        this.element = element;
    }
}

// What a struct says whose values can contain such values again.
export class StructDepth implements ImplicitlyCopyable {
    // The trait with the step of the traversal, and the one with the answer whether the arguments make it deep.
    readonly steps: Id<Binding>;
    readonly trait: Id<Binding>;
    readonly value: Id<Expression>;
    // The trait of a type that stands in a box inside a union, or null.
    readonly boxed: Id<Binding> | null;
    // The parameters whose arguments decide whether it does. Null if it always does.
    readonly given: Run<TypeParameter> | null;

    constructor(
        steps: Id<Binding>,
        trait: Id<Binding>,
        value: Id<Expression>,
        boxed: Id<Binding> | null,
        given: Run<TypeParameter> | null,
    ) {
        this.steps = steps;
        this.trait = trait;
        this.value = value;
        this.boxed = boxed;
        this.given = given;
    }
}

// What stands in the head of a struct.
export class StructForm implements ImplicitlyCopyable {
    contracts: Run<Type> | null;
    associated: Run<StructField> | null;
    // It contains loans for reading, or for change.
    readOrigins: uint32;
    readonly changes: Run<Type> | null;
    readonly copies: CopyForm;
    // The parameters whose arguments must be copyable for the struct to be copyable. Null if no argument decides it.
    copied: Run<TypeParameter> | null;
    // Null if Mojo releases the values by itself.
    readonly end: StructEnd | null;
    depth: StructDepth | null;
    // The runtime trait of a frame or the native trait of a callback wrapper.
    readonly trait: Id<Binding> | ElementTrait | null;

    constructor(
        reads: boolean,
        changes: Run<Type> | null,
        copies: CopyForm,
        end: StructEnd | null,
        trait: Id<Binding> | ElementTrait | null,
    ) {
        this.contracts = null;
        this.associated = null;
        this.copied = null;
        this.depth = null;
        this.readOrigins = reads ? 1 : 0;
        this.changes = changes;
        this.copies = copies;
        this.end = end;
        this.trait = trait;
    }
}

// A function in a struct. Its object is no parameter of the routine.
export class Method implements ImplicitlyCopyable {
    // It belongs to the type and has no object.
    unbound: boolean;
    // Type parameters of its own, beside those of the struct.
    variables: Run<TypeParameter> | null;
    readonly name: string;
    readonly self: Convention;
    // The type of the object if it is not the one of the struct with its parameters.
    readonly type: Id<Type> | null;
    readonly routine: Routine;

    constructor(name: string, self: Convention, type: Id<Type> | null, routine: Routine) {
        this.unbound = false;
        this.variables = null;
        this.name = name;
        this.self = self;
        this.type = type;
        this.routine = routine;
    }
}

export class StructLabels implements ImplicitlyCopyable {
    readonly alignment: uint32 | null;
    readonly message: string | null;
    readonly notes: Run<Deprecation>;

    constructor(alignment: uint32 | null, message: string | null, notes: Run<Deprecation>) {
        this.alignment = alignment;
        this.message = message;
        this.notes = notes;
    }
}

// A struct without `__init__` has the constructor that takes every field.
export class StructItem implements ImplicitlyCopyable {
    variables: Run<TypeParameter> | null;
    readonly binding: Id<Binding>;
    readonly form: StructForm;
    readonly fields: Run<StructField>;
    readonly methods: Run<Method>;
    readonly labels: StructLabels | null;

    constructor(
        binding: Id<Binding>,
        form: StructForm,
        fields: Run<StructField>,
        methods: Run<Method>,
        labels: StructLabels | null,
    ) {
        this.labels = labels;
        this.binding = binding;
        this.form = form;
        this.fields = fields;
        this.variables = null;
        this.methods = methods;
    }
}

export class TraitItem implements ImplicitlyCopyable {
    readonly associated: Run<StructField>;
    readonly binding: Id<Binding>;
    readonly methods: Run<Method>;
    constructor(binding: Id<Binding>, methods: Run<Method>, associated: Run<StructField>) {
        this.associated = associated;
        this.binding = binding;
        this.methods = methods;
    }
}

export type Item = TraitItem | Import | Deprecation | FunctionItem | ConstantItem | AliasItem | StructItem;

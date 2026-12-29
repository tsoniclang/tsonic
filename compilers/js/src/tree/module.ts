import type { Id } from "@base/identity/id";
import type { ImplicitlyCopyable } from "@platform/core";
import type { Run } from "./run.js";
import type { Binding } from "./binding.js";
import type { Expression } from "./expression.js";
import type { Routine, RoutineForm } from "./routine.js";

export class Import implements ImplicitlyCopyable {
    readonly specifier: string;
    readonly name: string;
    readonly binding: Id<Binding>;

    constructor(specifier: string, name: string, binding: Id<Binding>) {
        this.specifier = specifier;
        this.name = name;
        this.binding = binding;
    }
}

// The exported name is fixed by the project. The name inside the module can differ.
export class Export implements ImplicitlyCopyable {
    readonly binding: Id<Binding>;
    readonly name: string;

    constructor(binding: Id<Binding>, name: string) {
        this.binding = binding;
        this.name = name;
    }
}

export class Reexport implements ImplicitlyCopyable {
    readonly specifier: string;
    readonly name: string;
    readonly exported: string;

    constructor(specifier: string, name: string, exported: string) {
        this.specifier = specifier;
        this.name = name;
        this.exported = exported;
    }
}

export class FunctionItem implements ImplicitlyCopyable {
    readonly binding: Id<Binding>;
    readonly form: RoutineForm;
    readonly routine: Routine;

    constructor(binding: Id<Binding>, form: RoutineForm, routine: Routine) {
        this.binding = binding;
        this.form = form;
        this.routine = routine;
    }
}

export class Method implements ImplicitlyCopyable {
    // Null denotes the well-known Symbol.iterator key, never a spelling.
    readonly name: string | null;
    readonly body: FunctionItem;

    constructor(name: string | null, body: FunctionItem) {
        this.name = name;
        this.body = body;
    }
}

export class ClassItem implements ImplicitlyCopyable {
    readonly maker: FunctionItem;
    readonly fields: Run<string>;
    readonly methods: Run<Method>;

    constructor(maker: FunctionItem, fields: Run<string>, methods: Run<Method>) {
        this.maker = maker;
        this.fields = fields;
        this.methods = methods;
    }
}

export class ConstantItem implements ImplicitlyCopyable {
    readonly binding: Id<Binding>;
    readonly value: Id<Expression>;

    constructor(binding: Id<Binding>, value: Id<Expression>) {
        this.binding = binding;
        this.value = value;
    }
}

// Runs when the module is loaded.
export class StartItem implements ImplicitlyCopyable {
    readonly value: Id<Expression>;

    constructor(value: Id<Expression>) {
        this.value = value;
    }
}

// A JSDoc declaration for a name without a JavaScript value.
export class NamedDeprecation implements ImplicitlyCopyable {
    readonly name: string;
    readonly message: string;

    constructor(name: string, message: string) {
        this.name = name;
        this.message = message;
    }
}

export type ModuleItem =
    NamedDeprecation | Import | Export | Reexport | FunctionItem | ClassItem | ConstantItem | StartItem;

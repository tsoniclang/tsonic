import { design } from "../../design.js";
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
        design();
    }
}

export class Export implements ImplicitlyCopyable {
    readonly binding: Id<Binding>;
    readonly name: string;

    constructor(binding: Id<Binding>, name: string) {
        design();
    }
}

export class Reexport implements ImplicitlyCopyable {
    readonly specifier: string;
    readonly name: string;
    readonly exported: string;

    constructor(specifier: string, name: string, exported: string) {
        design();
    }
}

export class FunctionItem implements ImplicitlyCopyable {
    readonly binding: Id<Binding>;
    readonly form: RoutineForm;
    readonly routine: Routine;

    constructor(binding: Id<Binding>, form: RoutineForm, routine: Routine) {
        design();
    }
}

export class Method implements ImplicitlyCopyable {
    readonly name: string | null;
    readonly body: FunctionItem;

    constructor(name: string | null, body: FunctionItem) {
        design();
    }
}

export class ClassItem implements ImplicitlyCopyable {
    readonly maker: FunctionItem;
    readonly fields: Run<string>;
    readonly methods: Run<Method>;

    constructor(maker: FunctionItem, fields: Run<string>, methods: Run<Method>) {
        design();
    }
}

export class ConstantItem implements ImplicitlyCopyable {
    readonly binding: Id<Binding>;
    readonly value: Id<Expression>;

    constructor(binding: Id<Binding>, value: Id<Expression>) {
        design();
    }
}

export class StartItem implements ImplicitlyCopyable {
    readonly value: Id<Expression>;

    constructor(value: Id<Expression>) {
        design();
    }
}

export class NamedDeprecation implements ImplicitlyCopyable {
    readonly name: string;
    readonly message: string;

    constructor(name: string, message: string) {
        design();
    }
}

export type ModuleItem =
    NamedDeprecation | Import | Export | Reexport | FunctionItem | ClassItem | ConstantItem | StartItem;

import type { Origin } from "./origin.js";
import type { Verified } from "./verified.js";
import { type ImplicitlyCopyable, move, type owned } from "../platform/core.js";
import type { ModuleId } from "../source/project.js";
import type { TypeId, TypeRow } from "../types/type-rows.js";
import type { Run } from "./run.js";
import type { CallSignature, Definition } from "./signature.js";

class BodyForm implements ImplicitlyCopyable {
    readonly label: string;

    constructor(label: string) { this.label = label; }
    same(other: BodyForm): boolean { return this.label === other.label; }
}

export type { BodyForm };

export const ordinaryForm = new BodyForm("ordinary");
export const taskForm = new BodyForm("task");
export const sequenceForm = new BodyForm("sequence");

// The class of a method or a constructor, and the type arguments of the function itself.
export class Application implements ImplicitlyCopyable {
    readonly owner: TypeId | null;
    readonly actuals: Run<TypeRow>;

    constructor(owner: TypeId | null, actuals: Run<TypeRow>) {
        this.owner = owner;
        this.actuals = actuals;
    }
}

// A closed function, method, constructor or operator.
export class Instance {
    readonly origin: Origin;
    readonly module: ModuleId;
    readonly name: string;
    readonly application: Application;
    readonly form: BodyForm;
    readonly signature: CallSignature;
    readonly code: Verified;

    constructor(definition: Definition, application: Application, form: BodyForm, signature: CallSignature, code: owned<Verified>) {
        this.origin = definition.origin;
        this.module = definition.module;
        this.name = definition.name;
        this.application = application;
        this.form = form;
        this.signature = signature;
        this.code = move(code);
    }
}

// The body of an arrow. Its environment is described by the `ClosureBuild` that makes it.
export class Closure {
    readonly origin: Origin;
    readonly form: BodyForm;
    readonly signature: CallSignature;
    readonly code: Verified;

    constructor(origin: Origin, form: BodyForm, signature: CallSignature, code: owned<Verified>) {
        this.origin = origin;
        this.form = form;
        this.signature = signature;
        this.code = move(code);
    }
}

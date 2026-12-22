import type { Origin } from "../core/origin.js";
import type { Verified } from "../core/verified.js";
import { type ImplicitlyCopyable, move, type owned } from "../platform/core.js";
import type { ModuleId } from "../source/project.js";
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

// A closed function, method, constructor or operator.
export class Instance {
    readonly origin: Origin;
    readonly module: ModuleId;
    readonly name: string;
    readonly form: BodyForm;
    readonly signature: CallSignature;
    readonly code: Verified;

    constructor(definition: Definition, form: BodyForm, signature: CallSignature, code: owned<Verified>) {
        this.origin = definition.origin;
        this.module = definition.module;
        this.name = definition.name;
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

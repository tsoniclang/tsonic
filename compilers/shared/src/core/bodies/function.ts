import type { SlotId } from "../storage/slot.js";
import type { InstanceId } from "../storage/key.js";
import type { Origin } from "../storage/origin.js";
import type { Verified } from "./verified.js";
import { type ImplicitlyCopyable, move, type owned } from "../../platform/core.js";
import type { ModuleId } from "../../source/project.js";
import { type Kind, kindAsyncSequence } from "../../types/domains/domains.js";
import type { TypeId, TypeRow } from "../../types/rows/type-rows.js";
import type { Run, ProgramPool } from "../storage/run.js";
import type { CallSignature, Definition } from "../storage/signature.js";

// What kind of function a body is. The two answers do not depend on each other.
class BodyForm implements ImplicitlyCopyable {
    readonly label: string;
    // It can wait for a task.
    readonly waits: boolean;
    // It gives a sequence.
    readonly yields: boolean;

    // Constructor alone starts an owned result in this slot.
    readonly receiver: SlotId | null;

    constructor(label: owned<string>, waits: boolean, yields: boolean, receiver: SlotId | null) {
        this.receiver = receiver;
        this.label = label;
        this.waits = waits;
        this.yields = yields;
    }

    mayWaitAtEnd(kind: Kind, closing: boolean): boolean {
        return this.waits && !closing && kind.same(kindAsyncSequence);
    }

    same(other: BodyForm): boolean {
        return this.label === other.label;
    }
}

export type { BodyForm };

export const ordinaryForm = new BodyForm("ordinary", false, false, null);
export const terminalForm = new BodyForm("terminal", false, false, null);
export const taskForm = new BodyForm("task", true, false, null);
export const sequenceForm = new BodyForm("sequence", false, true, null);
export const asyncSequenceForm = new BodyForm("async sequence", true, true, null);

export function constructorForm(receiver: SlotId): BodyForm {
    return new BodyForm("constructor", false, false, receiver);
}

// The class of a method or a constructor, and the type arguments of the function itself.
export class Application implements ImplicitlyCopyable {
    readonly owner: TypeId | null;
    readonly actuals: Run<TypeRow, ProgramPool>;

    constructor(owner: TypeId | null, actuals: Run<TypeRow, ProgramPool>) {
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

    constructor(
        definition: Definition,
        application: Application,
        form: BodyForm,
        signature: CallSignature,
        code: owned<Verified>,
    ) {
        this.origin = definition.origin;
        this.module = definition.module;
        this.name = definition.name;
        this.application = application;
        this.form = form;
        this.signature = signature;
        this.code = move(code);
    }
}

export class ClosureSite implements ImplicitlyCopyable {
    readonly origin: Origin;
    readonly type: TypeId;

    constructor(origin: Origin, type: TypeId) {
        this.origin = origin;
        this.type = type;
    }
}

// The body of an arrow. Its environment is described by the `ClosureBuild` that makes it.
export class Closure {
    readonly type: TypeId;
    // The instance whose arrow it is.
    readonly owner: InstanceId;
    readonly origin: Origin;
    readonly form: BodyForm;
    readonly signature: CallSignature;
    readonly code: Verified;

    constructor(owner: InstanceId, site: ClosureSite, form: BodyForm, signature: CallSignature, code: owned<Verified>) {
        this.owner = owner;
        this.origin = site.origin;
        this.type = site.type;
        this.form = form;
        this.signature = signature;
        this.code = move(code);
    }
}

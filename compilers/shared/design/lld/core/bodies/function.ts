/** [lld]
 * Owns: `Instance`, `Application`, `Closure`, `BodyForm`
 * Excludes: templates
 */

import { design } from "../../design.js";
import type { SlotId } from "../storage/slot.js";
import type { InstanceId } from "../storage/key.js";
import type { Origin } from "../storage/origin.js";
import type { Verified } from "./verified.js";
import { type ImplicitlyCopyable, type owned } from "../../platform/core.js";
import type { ModuleId } from "../../source/project.js";
import type { Kind } from "../../types/domains/domains.js";
import type { TypeId, TypeRow } from "../../types/rows/type-rows.js";
import type { Run, ProgramPool } from "../storage/run.js";
import type { CallSignature, Definition } from "../storage/signature.js";

class BodyForm implements ImplicitlyCopyable {
    readonly label: string;
    readonly waits: boolean;
    readonly yields: boolean;

    readonly receiver: SlotId | null;

    constructor(label: owned<string>, waits: boolean, yields: boolean, receiver: SlotId | null) {
        this.receiver = receiver;
        this.label = label;
        this.waits = waits;
        this.yields = yields;
    }

    /** [lld]
     * A semantic release may wait only for an AsyncSequence, in a body
     * that waits and outside active close. Independent of the protocol.
     */
    mayWaitAtEnd(kind: Kind, closing: boolean): boolean {
        design();
    }

    same(other: BodyForm): boolean {
        design();
    }
}

export type { BodyForm };

export const ordinaryForm = new BodyForm("ordinary", false, false, null);
export const terminalForm = new BodyForm("terminal", false, false, null);
export const taskForm = new BodyForm("task", true, false, null);
export const sequenceForm = new BodyForm("sequence", false, true, null);
export const asyncSequenceForm = new BodyForm("async sequence", true, true, null);

export function constructorForm(receiver: SlotId): BodyForm {
    design();
}

export class Application implements ImplicitlyCopyable {
    readonly owner: TypeId | null;
    readonly actuals: Run<TypeRow, ProgramPool>;

    constructor(owner: TypeId | null, actuals: Run<TypeRow, ProgramPool>) {
        design();
    }
}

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
        design();
    }
}

export class ClosureSite implements ImplicitlyCopyable {
    readonly origin: Origin;
    readonly type: TypeId;

    constructor(origin: Origin, type: TypeId) {
        design();
    }
}

export class Closure {
    readonly type: TypeId;
    readonly owner: InstanceId;
    readonly origin: Origin;
    readonly form: BodyForm;
    readonly signature: CallSignature;
    readonly code: Verified;

    constructor(owner: InstanceId, site: ClosureSite, form: BodyForm, signature: CallSignature, code: owned<Verified>) {
        design();
    }
}

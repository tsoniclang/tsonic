/** [lld]
 * Owns: `Slot`, `SlotRole`, `SlotName`
 * Excludes: releases
 */

import { design } from "../../design.js";
import { type TypeId, type PassingMode } from "../../types/rows/type-rows.js";
import type { Id } from "../../base/identity/id.js";
import { type owned, type ImplicitlyCopyable, type uint32 } from "../../platform/core.js";
import type { ScopeId } from "./marks.js";
import type { Origin } from "./origin.js";

export class InputSlot implements ImplicitlyCopyable {
    readonly position: uint32;

    constructor(position: uint32) {
        design();
    }
}

export class CaptureSlot implements ImplicitlyCopyable {
    readonly position: uint32;

    constructor(position: uint32) {
        design();
    }
}

export class SlotUse implements ImplicitlyCopyable {
    readonly label: string;

    constructor(label: string) {
        this.label = label;
    }
    same(other: SlotUse): boolean {
        design();
    }
}

export const localSlot = new SlotUse("local");
export const constantSlot = new SlotUse("constant");
export const temporarySlot = new SlotUse("temporary");
export const resultSlot = new SlotUse("result");
export const loopSlot = new SlotUse("loop");

export type SlotRole = InputSlot | CaptureSlot | SlotUse;

export class SlotName implements ImplicitlyCopyable {
    readonly text: string | null;
    readonly origin: Origin;

    constructor(text: owned<string | null>, origin: Origin) {
        design();
    }
}

export class Slot implements ImplicitlyCopyable {
    readonly role: SlotRole;
    readonly type: TypeId;
    readonly content: PassingMode;
    readonly name: SlotName | null;
    readonly scope: ScopeId;

    constructor(role: SlotRole, type: TypeId, content: PassingMode, name: SlotName | null, scope: ScopeId) {
        design();
    }
}

export type SlotId = Id<Slot>;

export function isLoop(slot: Slot): boolean {
    design();
}

export function isLocal(slot: Slot): boolean {
    design();
}

export function isResult(slot: Slot): boolean {
    design();
}

export function isTemporary(slot: Slot): boolean {
    design();
}

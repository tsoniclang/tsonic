/** [lld]
 * Owns: `Account`: steps, frames and bytes, used and allowed
 * Excludes: diagnostics
 */

import { design } from "../../design.js";
import type { ImplicitlyCopyable, mut, uint32 } from "../../platform/core.js";

class Resource implements ImplicitlyCopyable {
    readonly label: string;

    constructor(label: string) {
        this.label = label;
    }
    same(other: Resource): boolean {
        design();
    }
}

export type { Resource };

export const resourceSteps = new Resource("steps");
export const resourceFrames = new Resource("frames");
export const resourceBytes = new Resource("bytes");

export class Shortage implements ImplicitlyCopyable {
    readonly resource: Resource;
    readonly used: uint32;
    readonly requested: uint32;

    constructor(resource: Resource, used: uint32, requested: uint32) {
        design();
    }
}

export class Account {
    constructor(steps: uint32, frames: uint32, bytes: uint32) {
        design();
    }

    usedSteps(): uint32 {
        design();
    }
    usedFrames(): uint32 {
        design();
    }
    usedBytes(): uint32 {
        design();
    }
    shortage(): Shortage | null {
        design();
    }

    takeSteps(this: mut<Account>, count: uint32): boolean {
        design();
    }

    takeRead(this: mut<Account>, units: uint32): boolean {
        design();
    }

    enter(this: mut<Account>, slots: uint32): boolean {
        design();
    }

    leave(this: mut<Account>): void {
        design();
    }

    takeObject(this: mut<Account>, cells: uint32): boolean {
        design();
    }
    takeText(this: mut<Account>, units: uint32): boolean {
        design();
    }
    takeFilled(this: mut<Account>): boolean {
        design();
    }
    takeElements(this: mut<Account>, count: uint32): boolean {
        design();
    }
    takeTrail(this: mut<Account>, origins: uint32): boolean {
        design();
    }
}

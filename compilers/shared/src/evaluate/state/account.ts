import type { ImplicitlyCopyable, mut, uint32 } from "../../platform/core.js";

// What an evaluation can use up.
class Resource implements ImplicitlyCopyable {
    readonly label: string;

    constructor(label: string) {
        this.label = label;
    }
    same(other: Resource): boolean {
        return this.label === other.label;
    }
}

export type { Resource };

export const resourceSteps = new Resource("steps");
export const resourceFrames = new Resource("frames");
export const resourceBytes = new Resource("bytes");

export class Shortage implements ImplicitlyCopyable {
    readonly resource: Resource;
    // What was in use then. The frames are given back while the evaluation ends.
    readonly used: uint32;
    readonly requested: uint32;

    constructor(resource: Resource, used: uint32, requested: uint32) {
        this.resource = resource;
        this.used = used;
        this.requested = requested;
    }
}

class Budget {
    readonly resource: Resource;
    readonly allowed: uint32;
    used: uint32;

    constructor(resource: Resource, allowed: uint32) {
        this.resource = resource;
        this.allowed = allowed;
        this.used = 0;
    }
}

const largest: uint32 = 0xffff_ffff;

// `count` units and a fixed part. A request that no budget can hold is the largest number.
function amount(fixed: uint32, unit: uint32, count: uint32): uint32 {
    return count > (largest - fixed) / unit ? largest : fixed + unit * count;
}

// All evaluations of a project take from one account. After a shortage it gives nothing more.
export class Account {
    private steps: Budget;
    private frames: Budget;
    private bytes: Budget;
    private missing: Shortage | null;

    constructor(steps: uint32, frames: uint32, bytes: uint32) {
        this.steps = new Budget(resourceSteps, steps);
        this.frames = new Budget(resourceFrames, frames);
        this.bytes = new Budget(resourceBytes, bytes);
        this.missing = null;
    }

    usedSteps(): uint32 {
        return this.steps.used;
    }
    usedFrames(): uint32 {
        return this.frames.used;
    }
    usedBytes(): uint32 {
        return this.bytes.used;
    }
    shortage(): Shortage | null {
        return this.missing;
    }

    private refuse(this: mut<Account>, resource: Resource, used: uint32, requested: uint32): boolean {
        this.missing = new Shortage(resource, used, requested);
        return false;
    }

    takeSteps(this: mut<Account>, count: uint32): boolean {
        if (this.missing !== null) {
            return false;
        }
        const used = this.steps.used;
        if (count > this.steps.allowed - used) {
            return this.refuse(resourceSteps, used, count);
        }
        this.steps.used += count;
        return true;
    }

    // Somebody goes through so many units of a text.
    takeRead(this: mut<Account>, units: uint32): boolean {
        return this.takeSteps(units >> 6);
    }

    private takeBytes(this: mut<Account>, count: uint32): boolean {
        if (this.missing !== null) {
            return false;
        }
        const used = this.bytes.used;
        if (count > this.bytes.allowed - used) {
            return this.refuse(resourceBytes, used, count);
        }
        this.bytes.used += count;
        return true;
    }

    // A body begins. `leave` gives the frame back.
    enter(this: mut<Account>, slots: uint32): boolean {
        if (this.missing !== null) {
            return false;
        }
        const used = this.frames.used;
        if (used === this.frames.allowed) {
            return this.refuse(resourceFrames, used, 1);
        }
        if (!this.takeBytes(amount(64, 16, slots))) {
            return false;
        }
        this.frames.used += 1;
        return true;
    }

    leave(this: mut<Account>): void {
        this.frames.used -= 1;
    }

    takeObject(this: mut<Account>, cells: uint32): boolean {
        return this.takeBytes(amount(32, 16, cells));
    }
    // A new text. Its units are counted as steps too, because somebody writes them.
    takeText(this: mut<Account>, units: uint32): boolean {
        return this.takeRead(units) && this.takeBytes(amount(32, 2, units));
    }
    takeFilled(this: mut<Account>): boolean {
        return this.takeBytes(48);
    }
    // Elements of a filled array that get a cell.
    takeElements(this: mut<Account>, count: uint32): boolean {
        return this.takeBytes(amount(0, 32, count));
    }
    takeTrail(this: mut<Account>, origins: uint32): boolean {
        return this.takeBytes(amount(32, 8, origins));
    }
}

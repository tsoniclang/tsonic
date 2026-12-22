import { move, Error, type mut, type owned, type uint32 } from "../platform/core.js";
import { type ByteWidth, narrowWidth } from "../platform/input.js";
import type { ProjectLimits } from "../source/limits.js";
import type { ModuleKey } from "../source/project.js";
import { Charge } from "./charge.js";
import { budgetBytes, budgetModules, budgetWork } from "./dimensions.js";
import { Counter } from "./counter.js";
import type { InputIssue } from "./input.js";
import { LimitIssue } from "./refusal.js";

class Inventory {
    work: Counter;
    bytes: Counter;

    constructor(limits: ProjectLimits) {
        this.work = new Counter(budgetWork, limits.work());
        this.bytes = new Counter(budgetBytes, limits.bytes());
    }

    takeWork(this: owned<Inventory>): Counter { return move(this.work); }
}

type Failure = InputIssue | LimitIssue;

export class Problems {
    private inventory: Inventory | null;
    private failure: Failure | null;

    constructor() {
        this.inventory = null;
        this.failure = null;
    }

    stopped(): boolean { return this.failure !== null; }

    invalid(this: mut<Problems>, issue: owned<InputIssue>): null {
        if (!this.stopped()) this.failure = move(issue);
        return null;
    }

    admitModules(this: mut<Problems>, limits: ProjectLimits, count: uint32): boolean {
        if (this.stopped()) return false;
        if (this.inventory !== null) throw new Error("Inventory already admitted");
        let modules = new Counter(budgetModules, limits.modules());
        this.failure = modules.admit(count, Charge.inventory());
        if (this.stopped()) return false;
        this.inventory = new Inventory(limits);
        return true;
    }

    admitRows(this: mut<Problems>, count: uint32): boolean {
        if (this.stopped()) return false;
        if (this.inventory === null) throw new Error("No inventory");
        this.failure = this.inventory.work.admit(count, Charge.inventory());
        return !this.stopped();
    }

    takeWork(this: owned<Problems>): Counter {
        const inventory = move(this.inventory);
        this.inventory = null;
        if (this.stopped() || inventory === null) throw new Error("No admitted work");
        return move(inventory).takeWork();
    }

    remainingBytes(): uint32 {
        if (this.inventory === null) throw new Error("No inventory");
        return this.inventory.bytes.remaining();
    }

    admitBytes(this: mut<Problems>, key: ModuleKey, count: ByteWidth): uint32 | null {
        if (this.stopped()) return null;
        if (this.inventory === null) throw new Error("No inventory");
        const site = Charge.decode(key);
        const size = narrowWidth(count);
        if (size === null) {
            this.failure = LimitIssue.capacity(this.inventory.bytes.usage(), count, move(site));
            return null;
        }
        this.failure = this.inventory.bytes.admit(size, move(site));
        return this.stopped() ? null : size;
    }

    capacity(this: mut<Problems>, key: ModuleKey, count: uint32): null {
        if (this.stopped()) return null;
        if (this.inventory === null) throw new Error("No inventory");
        this.failure = this.inventory.bytes.capacity(count, Charge.decode(key));
        return null;
    }

    issue(this: owned<Problems>): Failure {
        const issue = move(this.failure);
        this.failure = null;
        if (issue === null) throw new Error("No project refusal");
        return move(issue);
    }
}

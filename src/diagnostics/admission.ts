import { move, Error, type mut, type owned, type uint32 } from "../platform/core.js";
import { type ByteWidth, narrowWidth } from "../platform/input.js";
import type { ProjectLimits } from "../source/limits.js";
import type { ModuleKey } from "../source/project.js";
import { Charge } from "./charge.js";
import { budgetBytes, budgetModules, budgetWork } from "./dimensions.js";
import { Counter } from "./counter.js";
import type { InputIssue } from "./input.js";
import { LimitIssue } from "./refusal.js";

type Failure = InputIssue | LimitIssue;

export class Problems {
    private work: Counter | null;
    private bytes: Counter | null;
    private failure: Failure | null;

    constructor() {
        this.work = null;
        this.bytes = null;
        this.failure = null;
    }

    stopped(): boolean { return this.failure !== null; }

    invalid(this: mut<Problems>, issue: owned<InputIssue>): null {
        if (!this.stopped()) this.failure = move(issue);
        return null;
    }

    admitModules(this: mut<Problems>, limits: ProjectLimits, count: uint32): boolean {
        if (this.stopped()) return false;
        if (this.work !== null) throw new Error("Inventory already admitted");
        let modules = new Counter(budgetModules, limits.source.modules);
        this.failure = modules.admit(count, Charge.inventory());
        if (this.stopped()) return false;
        this.work = new Counter(budgetWork, limits.analysis.work);
        this.bytes = new Counter(budgetBytes, limits.source.bytes);
        return true;
    }

    admitRows(this: mut<Problems>, count: uint32): boolean {
        if (this.stopped()) return false;
        if (this.work === null) throw new Error("No inventory");
        this.failure = this.work.admit(count, Charge.inventory());
        return !this.stopped();
    }

    takeWork(this: owned<Problems>): Counter {
        const work = move(this.work);
        this.work = null;
        if (this.stopped() || work === null) throw new Error("No admitted work");
        return move(work);
    }

    remainingBytes(): uint32 {
        if (this.bytes === null) throw new Error("No inventory");
        return this.bytes.remaining();
    }

    admitBytes(this: mut<Problems>, key: ModuleKey, count: ByteWidth): uint32 | null {
        if (this.stopped()) return null;
        if (this.bytes === null) throw new Error("No inventory");
        const site = Charge.decode(key);
        const size = narrowWidth(count);
        if (size === null) {
            this.failure = LimitIssue.capacity(this.bytes.usage(), count, move(site));
            return null;
        }
        this.failure = this.bytes.admit(size, move(site));
        return this.stopped() ? null : size;
    }

    capacity(this: mut<Problems>, key: ModuleKey, count: uint32): null {
        if (this.stopped()) return null;
        if (this.bytes === null) throw new Error("No inventory");
        this.failure = this.bytes.capacity(count, Charge.decode(key));
        return null;
    }

    issue(this: owned<Problems>): Failure {
        const issue = move(this.failure);
        this.failure = null;
        if (issue === null) throw new Error("No project refusal");
        return move(issue);
    }
}

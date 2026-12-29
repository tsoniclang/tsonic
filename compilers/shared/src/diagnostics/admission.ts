import { move, Error, type mut, type owned, type uint32 } from "../platform/core.js";
import { type ByteWidth, narrowWidth } from "../platform/input.js";
import type { ProjectLimits } from "../source/limits.js";
import type { ModuleKey } from "../source/project.js";
import { Charge } from "./charge.js";
import { budgetBytes, budgetModules } from "./dimensions.js";
import { Counter } from "./counter.js";
import type { InputIssue } from "./input.js";
import { LimitIssue } from "./refusal.js";
import type { Reports } from "./reports.js";

type Failure = InputIssue | LimitIssue;

export class Problems {
    private modules: Counter | null;
    private bytes: Counter | null;
    private failure: Failure | null;

    constructor() {
        this.modules = null;
        this.bytes = null;
        this.failure = null;
    }

    stopped(): boolean {
        return this.failure !== null;
    }

    invalid(this: mut<Problems>, issue: owned<InputIssue>): null {
        if (!this.stopped()) {
            this.failure = move(issue);
        }
        return null;
    }

    begin(this: mut<Problems>, limits: ProjectLimits): void {
        if (this.modules !== null) {
            throw new Error("Limits already known");
        }
        this.modules = new Counter(budgetModules, limits.source.modules);
        this.bytes = new Counter(budgetBytes, limits.source.bytes);
    }

    admitModules(this: mut<Problems>, count: uint32): boolean {
        if (this.stopped()) {
            return false;
        }
        if (this.modules === null) {
            throw new Error("The module limit has not been set");
        }
        this.failure = this.modules.admit(count, Charge.inventory());
        return !this.stopped();
    }

    // Rows are a part of the work.
    admitRows(this: mut<Problems>, count: uint32, reports: mut<Reports>): boolean {
        if (this.stopped()) {
            return false;
        }
        this.failure = reports.refusedRows(count);
        return !this.stopped();
    }

    remainingBytes(): uint32 {
        if (this.bytes === null) {
            throw new Error("The byte limit has not been set");
        }
        return this.bytes.remaining();
    }

    admitBytes(this: mut<Problems>, key: ModuleKey, count: ByteWidth): uint32 | null {
        if (this.stopped()) {
            return null;
        }
        if (this.bytes === null) {
            throw new Error("The byte limit has not been set");
        }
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
        if (this.stopped()) {
            return null;
        }
        if (this.bytes === null) {
            throw new Error("The byte limit has not been set");
        }
        this.failure = this.bytes.capacity(count, Charge.decode(key));
        return null;
    }

    takeBytes(this: owned<Problems>): Counter {
        const counter = move(this.bytes);
        this.bytes = null;
        if (counter === null) {
            throw new Error("The byte limit has not been set");
        }
        return move(counter);
    }

    issue(this: owned<Problems>): Failure {
        const issue = move(this.failure);
        this.failure = null;
        if (issue === null) {
            throw new Error("No project refusal");
        }
        return move(issue);
    }
}

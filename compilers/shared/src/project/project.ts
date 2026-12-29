import type { ProjectLimits } from "../source/limits.js";
import { Counter } from "../diagnostics/counter.js";
import { Problems } from "../diagnostics/admission.js";
import { budgetWork } from "../diagnostics/dimensions.js";
import { Reports } from "../diagnostics/reports.js";
import { move, type mut } from "../platform/core.js";
import { appendRow, createList, editRow, popRow, rowCount, type List } from "../platform/list.js";
import { Collection } from "./collection.js";
import { ProjectInput } from "./input-data.js";
import { admitLimits } from "./input.js";
import { Wanted, type WantedModule } from "./wanted.js";

// How far a project has been read. Without valid limits there are no reports, and the problem says why.
export class Progress {
    queryLimits: ProjectLimits | null;
    problems: Problems | null;
    reports: Reports | null;
    collection: Collection;
    inspecting: boolean;

    constructor() {
        this.queryLimits = null;
        this.problems = new Problems();
        this.reports = null;
        this.collection = new Collection();
        this.inspecting = false;
    }

    advance(this: mut<Progress>, input: mut<ProjectInput>, last: boolean): void {
        if (this.problems === null || this.problems.stopped()) {
            return;
        }
        if (this.reports === null) {
            const limits = admitLimits(input, this.problems);
            if (limits === null) {
                return;
            }
            this.queryLimits = limits;
            this.reports = new Reports(limits, new Counter(budgetWork, limits.analysis.work));
        }
        this.reports.inspecting = this.inspecting;
        this.collection.advance(input, this.problems, last, this.reports);
    }

    select(this: mut<Progress>, input: mut<ProjectInput>, linux: boolean): void {
        if (this.failed() || this.reports === null) {
            return;
        }
        this.collection.select(input, linux, this.reports);
    }

    failed(): boolean {
        return (
            this.problems === null ||
            this.problems.stopped() ||
            this.reports === null ||
            this.reports.stopped() ||
            this.reports.hasErrors()
        );
    }
}

// The project of a caller. It ends with the check, which takes the progress.
export class SourceProject {
    input: ProjectInput;
    private progress: List<Progress>;

    constructor(application: boolean) {
        this.input = new ProjectInput(application);
        this.progress = createList<Progress>();
        appendRow(this.progress, new Progress());
    }

    observe(this: mut<SourceProject>): void {
        if (rowCount(this.progress) !== 0) {
            editRow(this.progress, 0).inspecting = true;
        }
    }

    wanted(this: mut<SourceProject>): Wanted {
        if (rowCount(this.progress) === 0) {
            return new Wanted(true, createList<WantedModule>());
        }
        let progress = editRow(this.progress, 0);
        this.input.source("wanted");
        progress.advance(this.input, false);
        if (progress.failed()) {
            return new Wanted(true, createList<WantedModule>());
        }
        return new Wanted(
            false,
            progress.collection.complete() ? createList<WantedModule>() : progress.collection.open(),
        );
    }

    active(this: mut<SourceProject>, linux: boolean): Wanted {
        if (rowCount(this.progress) === 0) {
            return new Wanted(true, createList<WantedModule>());
        }
        let progress = editRow(this.progress, 0);
        this.input.source("wanted");
        progress.advance(this.input, false);
        progress.select(this.input, linux);
        if (progress.failed() || this.input.late !== null) {
            return new Wanted(true, createList<WantedModule>());
        }
        return new Wanted(false, progress.collection.open());
    }

    spelled(this: mut<SourceProject>): List<string> {
        if (rowCount(this.progress) === 0) {
            return createList<string>();
        }
        let progress = editRow(this.progress, 0);
        this.input.source("wanted");
        progress.advance(this.input, false);
        return progress.collection.spelled();
    }

    // Null if the project was finished before.
    finish(this: mut<SourceProject>): Progress | null {
        if (rowCount(this.progress) === 0) {
            return null;
        }
        let progress = popRow(this.progress);
        progress.advance(this.input, true);
        return move(progress);
    }
}

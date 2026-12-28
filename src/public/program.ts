import { Id } from "../base/identity/id.js";
import { move, type uint32 } from "../platform/core.js";
import { appendRow, createList, type List } from "../platform/list.js";
import type { Entry, Module } from "../program/rows/boundary.js";
import type { Program } from "../program/rows/program.js";
import type { ModuleKey } from "../source/project.js";

export { FailurePlan, failurePlan } from "../program/targets/selection/failure.js";
export { BrokerNames, BrokerPlan, brokerPlan, EventPlan, offerPlan } from "../program/targets/selection/wait.js";
export { ExecutorNames, ExecutorPlan, executorPlan } from "../program/targets/selection/executor.js";

export class ModuleRow {
    readonly instance: string;
    readonly module: string;
    // The path that is shown to the user.
    readonly path: string;

    constructor(module: Module) {
        this.instance = module.packageInstance;
        this.module = module.name;
        this.path = module.path;
    }
}

// A function that a root exports. `root` is the position of its module.
export class EntryRow {
    readonly root: uint32;
    readonly name: string;

    constructor(entry: Entry) {
        this.root = entry.root.position;
        this.name = entry.name;
    }
}

export function moduleRows(program: Program): List<ModuleRow> {
    let result = createList<ModuleRow>();
    for (let position: uint32 = 0; position < program.rows.modules.count(); position += 1) {
        const module = program.rows.modules.at(new Id<ModuleKey>(position));
        // A project does not have the source of the language.
        if (!module.language()) appendRow(result, new ModuleRow(module));
    }
    return move(result);
}

export function entryRows(program: Program): List<EntryRow> {
    let result = createList<EntryRow>();
    for (let position: uint32 = 0; position < program.rows.entries.count(); position += 1) {
        appendRow(result, new EntryRow(program.rows.entries.at(new Id<Entry>(position))));
    }
    return move(result);
}

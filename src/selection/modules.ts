import { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import { zeros } from "@base/identity/uint32-vector";
import type { ClosureKey, InstanceKey } from "@core/storage/key";
import { is, move, type uint32 } from "@platform/core";
import { appendRow, createList, editRow, type List, rowAt, rowCount } from "@platform/list";
import type { Program } from "@program/rows/program";
import type { Selection } from "@program/targets/selection/selection";
import type { ModuleId } from "@source/project";
import { concat, decimal } from "../platform/format.js";

// A module identity includes the package instance. Never interpolate a user path into a Rust attribute.
export function moduleName(id: ModuleId): string { return concat("m", decimal(id.position)); }
export function filePath(id: ModuleId): string { return concat("tsonic_program/", concat(moduleName(id), ".rs")); }

export class OutputModule {
    readonly id: ModuleId;
    functions: IdList<InstanceKey>;
    arrows: IdList<ClosureKey>;

    constructor(id: ModuleId) {
        this.id = id;
        this.arrows = new IdList<ClosureKey>();
        this.functions = new IdList<InstanceKey>();
    }
}

export function modules(program: Program, selection: Selection): List<OutputModule> {
    let files = createList<OutputModule>();
    let positions = zeros(program.modules());
    for (let i: uint32 = 0; i < rowCount(selection.demand); i += 1) {
        const row = rowAt(selection.demand, i);
        if (row.reason !== "Code") continue;
        const id = row.subject;
        const home = row.home;
        if (positions.at(home.position) === 0) {
            appendRow(files, new OutputModule(home));
            positions.replace(home.position, rowCount(files));
        }
        const index = positions.at(home.position) - 1;
        if (is<Id<InstanceKey>>(id)) editRow(files, index).functions.append(id);
        else if (is<Id<ClosureKey>>(id)) editRow(files, index).arrows.append(id);
    }
    return move(files);
}

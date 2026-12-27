import { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import { zeros } from "@base/identity/uint32-vector";
import type { ClosureKey, InstanceKey } from "@core/storage/key";
import { move, type uint32 } from "@platform/core";
import { appendRow, createList, editRow, type List, rowCount } from "@platform/list";
import type { Program } from "@program/rows/program";
import type { Reach } from "@program/targets/reach";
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

export function modules(program: Program, reach: Reach): List<OutputModule> {
    let files = createList<OutputModule>();
    let positions = zeros(program.rows.modules.count());
    for (let i: uint32 = 0; i < reach.instances.count(); i += 1) {
        if (reach.instances.at(i) === 0) continue;
        const id = new Id<InstanceKey>(i);
        const home = program.rows.instances.at(id).module;
        if (positions.at(home.position) === 0) {
            appendRow(files, new OutputModule(home));
            positions.replace(home.position, rowCount(files));
        }
        editRow(files, positions.at(home.position) - 1).functions.append(id);
    }
    const count = program.rows.instances.count();
    for (let i: uint32 = 0; i < reach.bodies.count(); i += 1) {
        const body = reach.bodies.at(i);
        if (body < count) continue;
        const home = reach.homes.at(i);
        editRow(files, positions.at(home.position) - 1).arrows.append(new Id<ClosureKey>(body - count));
    }
    return move(files);
}

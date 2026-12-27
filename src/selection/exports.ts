import type { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import { Uint32Vector, zeros } from "@base/identity/uint32-vector";
import type { ClosureKey, ExternalKey, InstanceKey, ModuleConstantKey } from "@core/storage/key";
import type { Origin } from "@core/storage/origin";
import { type borrow, is, move, type uint32 } from "@platform/core";
import { appendRow, createList, type List, rowAt, rowCount } from "@platform/list";
import type { Program } from "@program/rows/program";
import { ById, type Choice, select, type Selection, SelectionIssue } from "@program/targets/selection/selection";
import { Refusal } from "@program/targets/refusal";
import type { ModuleKey } from "@source/project";
import type { TypeRow } from "@types/rows/type-rows";
import type { MojoOptions } from "./options.js";

export function selectExports(program: Program, options: MojoOptions): Selection | Refusal {
    let choices = createList<Choice>();
    for (let i: uint32 = 0; i < options.entries.count(); i += 1) {
        appendRow<Choice>(choices, new ById(options.entries.at(i)));
    }
    let result = select(program, choices);
    if (is<SelectionIssue>(result)) return new Refusal("MOJO_EXPORT", result.reason, null);
    return move(result);
}

// Indices for Mojo file and binding order. A definition with several demand reasons is written once.
export class OutputOrder {
    readonly selection: borrow<Selection, selection>;
    readonly instances: Uint32Vector;
    readonly constants: Uint32Vector;
    readonly bodies: Uint32Vector;
    readonly homes: IdList<ModuleKey>;
    readonly externals: IdList<ExternalKey>;
    readonly origins: List<Origin>;

    constructor(program: Program, selection: Selection) {
        this.selection = selection;
        let instances = zeros(program.instances());
        let constants = zeros(program.constants());
        let linked = zeros(program.externals());
        let closures = zeros(program.closures());
        let bodies = new Uint32Vector(0xffff_ffff);
        let homes = new IdList<ModuleKey>();
        let externals = new IdList<ExternalKey>();
        let origins = createList<Origin>();
        for (let i: uint32 = 0; i < rowCount(selection.demand); i += 1) {
            const row = rowAt(selection.demand, i);
            const key = row.subject;
            if (is<Id<ModuleConstantKey>>(key)) constants.replace(key.position, 1);
            else if (is<Id<InstanceKey>>(key)) {
                if (instances.at(key.position) !== 0) continue;
                instances.replace(key.position, 1);
                bodies.append(selection.bodies.instance(key));
                homes.append(program.instance(key).module);
            } else if (is<Id<ClosureKey>>(key)) {
                if (closures.at(key.position) !== 0) continue;
                closures.replace(key.position, 1);
                bodies.append(selection.bodies.closure(key));
                homes.append(program.instance(program.closure(key).owner).module);
            } else if (is<Id<ExternalKey>>(key)) {
                if (linked.at(key.position) !== 0) continue;
                linked.replace(key.position, 1);
                externals.append(key);
                appendRow(origins, row.origin);
            }
        }
        this.instances = move(instances);
        this.constants = move(constants);
        this.bodies = move(bodies);
        this.homes = move(homes);
        this.externals = move(externals);
        this.origins = move(origins);
    }

    types(program: Program): Uint32Vector {
        let result = zeros(program.types.count());
        for (let i: uint32 = 0; i < rowCount(this.selection.demand); i += 1) {
            const key = rowAt(this.selection.demand, i).subject;
            if (is<Id<TypeRow>>(key)) result.replace(key.position, 1);
        }
        return move(result);
    }
}

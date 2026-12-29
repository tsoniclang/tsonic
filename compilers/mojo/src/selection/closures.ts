import { Host } from "@program/targets/control/bodies";
import {rowCount} from "@platform/list";
import { Id } from "@base/identity/id";
import type { Closure } from "@core/bodies/function";
import type { ClosureId, ClosureKey } from "@core/storage/key";
import { type borrow, Error, type ImplicitlyCopyable, type mut, type uint32 } from "@platform/core";
import { appendRow, createList, exchangeRow, type List, rowAt } from "@platform/list";
import type { BodyList } from "@program/rows/body-list";
import type { Program } from "@program/rows/program";
import type { OutputOrder } from "./exports.js";
import type { ModuleId } from "@source/project";
import { concat } from "../platform/format.js";
import type { TakenNames } from "./taken.js";

// Where the code of an arrow is in the output: a function in the module that builds it, and the struct of what it has captured.
class ClosureName implements ImplicitlyCopyable {
    readonly module: ModuleId;
    readonly name: string;
    // Empty if it has captured nothing.
    readonly environment: string;

    constructor(module: ModuleId, name: string, environment: string) {
        this.module = module;
        this.name = name;
        this.environment = environment;
    }
}

// The arrows of the program that something builds. Each has the name of the function around it.
export class ClosureNames {
    // By closure. Null if the output does not have it.
    private rows: List<ClosureName | null>;

    constructor(program: Program, order: OutputOrder, bodies: BodyList, names: mut<TakenNames>) {
        this.rows = createList<ClosureName | null>();
        for (let position: uint32 = 0; position < program.closures(); position += 1) {
            appendRow<ClosureName | null>(this.rows, null);
        }
        for (let position: uint32 = 0; position < order.bodies.count(); position += 1) {
            const body = order.bodies.at(position);
            if (body < bodies.instances) {
                continue;
            }
            const id = new Id<ClosureKey>(body - bodies.instances);
            const closure: borrow<Closure> = program.closure(id);
            const module = order.homes.at(position);
            const owner = program.instance(closure.owner).name;
            const name = names.free(module.position, concat(owner, "_closure"));
            const captures = rowCount(order.selection.body(body,new Host()).signature.captures);
            const environment = captures === 0 ? "" : names.free(module.position, concat(owner, "_captures"));
            exchangeRow<ClosureName | null>(this.rows, id.position, new ClosureName(module, name, environment));
        }
    }

    at(id: ClosureId): ClosureName {
        const row = rowAt(this.rows, id.position);
        if (row === null) {
            throw new Error("An arrow that was not found before");
        }
        return row;
    }
}

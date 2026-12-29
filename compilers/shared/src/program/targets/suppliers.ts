import type { Taken } from "../../core/storage/place.js";
import type { SlotId } from "../../core/storage/slot.js";
import type { uint32 } from "../../platform/core.js";
import type { List } from "../../platform/list.js";
import type { Program } from "../rows/program.js";
import { type Supplier, SupplyGraph, SupplyScope } from "./selection/jobs.js";
import type { Selection } from "./selection/selection.js";

export { Supplier } from "./selection/jobs.js";

export class Suppliers {
    private readonly graph: SupplyGraph;

    constructor(program: Program, selection: Selection) {
        this.graph = new SupplyGraph(
            program,
            new SupplyScope(selection.bodies, selection.index, selection.dispatch, selection.contents),
        );
    }

    carriesJob(body: uint32, slot: SlotId): boolean {
        return this.graph.carriesJob(body, slot);
    }

    resolve(program: Program, selection: Selection, body: uint32, value: Taken): List<Supplier> | null {
        if (body >= selection.bodies.count || !selection.index.body(body)) {
            return null;
        }
        return this.graph.resolve(program, body, value);
    }
}

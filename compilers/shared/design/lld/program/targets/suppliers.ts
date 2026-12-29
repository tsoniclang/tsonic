import { design } from "../../design.js";
import type { Taken } from "../../core/storage/place.js";
import type { SlotId } from "../../core/storage/slot.js";
import type { uint32 } from "../../platform/core.js";
import type { List } from "../../platform/list.js";
import type { Program } from "../rows/program.js";
import { type Supplier } from "./selection/jobs.js";
import type { Selection } from "./selection/selection.js";
export { Supplier } from "./selection/jobs.js";
export class Suppliers {
    constructor(program: Program, selection: Selection) {
        design();
    }
    carriesJob(body: uint32, slot: SlotId): boolean {
        design();
    }
    resolve(program: Program, selection: Selection, body: uint32, value: Taken): List<Supplier> | null {
        design();
    }
}

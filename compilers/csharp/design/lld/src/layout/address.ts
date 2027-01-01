import { design } from "../../design.js";
import type { Program } from "@program/rows/program";
import type { Selection } from "@program/targets/publication/select";

/** [lld] Collect native inline layout constraints for the selected raw operations and external types. */
export class Addressed {
    readonly origin: string;
    readonly elements: Set<uint32>;
    readonly inline: Set<uint32>;

    constructor(program: Program, selected: Selection) {
        design();
    }
}

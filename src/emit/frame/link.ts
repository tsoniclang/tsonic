import type { Origin } from "@core/storage/origin";
import type { Program } from "@program/rows/program";
import { concat, decimal } from "../../platform/format.js";

export function placeText(program: Program, origin: Origin): string {
    const site = program.site(origin);
    const position = program.position(site.module, site.start);
    const line = concat(concat(program.rows.modules.at(site.module).path, ":"), decimal(position.line + 1));
    return concat(concat(line, ":"), decimal(position.column + 1));
}

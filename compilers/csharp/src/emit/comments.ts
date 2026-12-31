import type { Program } from "@program/rows/program";
import type { SourceSite } from "@program/targets/refusal";
import { rowCount, rowAt } from "@platform/list";
import { Notes, Remark } from "../tree/item.js";

export function comments(program: Program, site: SourceSite): Notes {
    const selected = program.comments(site);
    let result = new Notes();
    for (let i: uint32 = 0; i < rowCount(selected); i += 1) {
        const block = rowAt(selected, i);
        for (let j: uint32 = 0; j < rowCount(block.lines); j += 1) {
            const text = rowAt(block.lines, j);
            if (block.trailing) {
                result.after.push(new Remark(block.doc, text));
            } else {
                result.before.push(new Remark(block.doc, text));
            }
        }
    }
    return move(result);
}

import { appendRow, createList } from "@platform/list";
import { is, move, type uint32 } from "@platform/core";
import type { Program } from "@program/rows/program";
import { Refusal } from "@program/targets/refusal";
import { ById, type Choice, select, type Selection, SelectionIssue } from "@program/targets/selection/selection";
import type { RustOptions } from "./options.js";

export function selectExports(program: Program, options: RustOptions): Selection | Refusal {
    let choices = createList<Choice>();
    for (let i: uint32 = 0; i < options.entries.count(); i += 1) {
        appendRow<Choice>(choices, new ById(options.entries.at(i)));
    }
    const result = select(program, choices);
    if (is<SelectionIssue>(result)) return new Refusal("RUST_EXPORT", result.reason, null);
    return move(result);
}

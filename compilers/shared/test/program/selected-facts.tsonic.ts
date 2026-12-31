import { is, move } from "../../src/platform/core.js";
import type { List } from "../../src/platform/list.js";
import type { Program } from "../../src/program/rows/program.js";
import { type Choice, entriesOf, Facts, SelectionIssue } from "../../src/program/targets/selection/facts.js";

// These tests inspect discovery on a Program, including hand-built proof
// bodies. They do not publish target bodies or allocate assembly stamps.
export function selectedFacts(program: Program, choices: List<Choice>): Facts | SelectionIssue {
    const entries = entriesOf(program, choices);
    if (is<SelectionIssue>(entries)) {
        return entries;
    }
    const facts = new Facts(program, move(entries), false);
    const issue = facts.issue;
    if (issue !== null) {
        return issue;
    }
    return move(facts);
}

import { selectedFacts } from "../selected-facts.tsonic.js";
import { Error, is, move, type uint32 } from "../../../src/platform/core.js";
import { appendRow, createList, type List, rowAt, rowCount } from "../../../src/platform/list.js";
import { attrDeprecated } from "../../../src/program/rows/attributes.js";
import type { Program } from "../../../src/program/rows/program.js";
import { ByName, type Choice, SelectionIssue } from "../../../src/program/targets/selection/facts.js";

export function deprecation(program: Program, entry: uint32, input: uint32 | null): string | null {
    const origin = program.instance(program.entry(entry).instance).origin;
    const request =
        input === null
            ? program.attributes.find(origin, attrDeprecated)
            : program.attributes.parameter(origin, input, attrDeprecated);
    return request === null ? null : program.attributes.text(request);
}

export function subjects(program: Program): List<string> {
    let names = createList<string>();
    for (let i: uint32 = 0; i < program.attributes.count(); i += 1) {
        appendRow(names, program.attributes.at(i).label);
    }
    return move(names);
}

export function markerStart(program: Program, i: uint32): uint32 {
    return program.site(program.attributes.at(i).site).start;
}

export function argumentStart(program: Program, i: uint32): uint32 {
    const row = program.attributes.at(i);
    return program.site(program.attributes.argument(row, 0).site).start;
}

export function selectedSubjects(program: Program, name: string): List<string> {
    let choices = createList<Choice>();
    appendRow<Choice>(choices, new ByName(program.entry(0).root, name));
    const selected = selectedFacts(program, choices);
    if (is<SelectionIssue>(selected)) {
        throw new Error(selected.reason);
    }
    let labels = createList<string>();
    for (let i: uint32 = 0; i < rowCount(selected.attributes); i += 1) {
        const position = rowAt(selected.attributes, i);
        appendRow(labels, program.attributes.at(position).label);
    }
    return move(labels);
}

export function sameRecordInputs(program: Program): boolean {
    const inputs = program.instance(program.entry(0).instance).signature.inputs;
    const left = program.input(program.at(inputs, 0)).type;
    const right = program.input(program.at(inputs, 1)).type;
    return left.same(right) && program.recordLayout(left) !== null;
}

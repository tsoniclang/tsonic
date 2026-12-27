import { move, type uint32 } from "../../../src/platform/core.js";
import { appendRow, createList, type List } from "../../../src/platform/list.js";
import { attrDeprecated } from "../../../src/program/rows/attributes.js";
import type { Program } from "../../../src/program/rows/program.js";

export function deprecation(program: Program, entry: uint32, input: uint32 | null): string | null {
    const origin = program.instance(program.entry(entry).instance).origin;
    const request = input === null ? program.attributes.find(origin, attrDeprecated)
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

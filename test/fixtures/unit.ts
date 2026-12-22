import { budgetWork } from "../../dist/model/charges.js";
import { decodeSource } from "../../dist/platform/utf8.js";
import { leftValue } from "../../dist/platform/choice.js";
import { evaluation } from "./consumer.ts";
import { ModuleId } from "../../dist/model/ids.js";
import { Counter } from "../../dist/model/limits.js";
import { Reports } from "../../dist/model/issues.js";
import { ModuleKey, ProjectLimits, UnitSource } from "../../dist/model/project.js";
import { appendRow, createList } from "../../dist/platform/list.js";
import { type ParsedFile, Syntax } from "../../dist/syntax/tree.js";

export function unitOf(text: string, position = 0): UnitSource {
    const source = leftValue(decodeSource(new TextEncoder().encode(text), 0xffff_ffff));
    return new UnitSource(new ModuleId(position), new ModuleKey("app", "entry"), "entry.ts", "src/entry.ts", source, null);
}

export function reportsFor(unit: UnitSource, nodes = 0xffff_ffff, diagnostics = 0xffff_ffff): Reports {
    return new Reports(new ProjectLimits(1, unit.text().byteLength, nodes, diagnostics, 128, 0xffff_ffff, 0xffff_ffff, evaluation),
        new Counter(budgetWork, 0xffff_ffff));
}

export function syntaxFor(...files: ParsedFile[]): Syntax {
    const sources = createList<ParsedFile>();
    for (const file of files) appendRow(sources, file);
    return new Syntax(sources);
}

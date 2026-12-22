import {
    Counter, ModuleId, ModuleKey, type ParsedFile, ProjectLimits, Reports, Syntax, UnitSource, appendRow,
    budgetWork, createList, decodeSource, leftValue,
} from "../owners/client.mjs";
import { evaluation } from "./consumer.ts";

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

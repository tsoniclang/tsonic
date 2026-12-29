import {
    Counter,
    Items,
    ModuleId,
    ModuleKey,
    type ParsedFile,
    Reports,
    Syntax,
    SourcePaths,
    UnitSource,
    appendRow,
    budgetWork,
    createList,
    decodeSource,
    leftValue,
} from "../owners/client.mjs";
import { limitsOf } from "./project.ts";

export function unitOf(text: string, position = 0): UnitSource {
    const source = leftValue(decodeSource(new TextEncoder().encode(text), 0xffff_ffff));
    return new UnitSource(
        new ModuleId(position),
        new ModuleKey("app", "entry", 0),
        new SourcePaths("entry.ts", "entry.ts", "src/entry.ts"),
        source,
        null,
    );
}

export function reportsFor(unit: UnitSource, nodes = 0xffff_ffff, diagnostics = 0xffff_ffff): Reports {
    return new Reports(
        limitsOf({ modules: 1, bytes: unit.text().byteLength, nodes, diagnostics }),
        new Counter(budgetWork, 0xffff_ffff),
    );
}

export function syntaxFor(...files: ParsedFile[]): Syntax {
    const sources = createList<ParsedFile>();
    for (const file of files) {
        appendRow(sources, file);
    }
    return new Syntax(sources, new Items());
}

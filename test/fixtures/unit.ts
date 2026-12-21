import assert from "node:assert/strict";
import { evaluation } from "./consumer.ts";
import { ModuleId } from "../../dist/model/ids.js";
import { Counter } from "../../dist/model/limits.js";
import { Reports } from "../../dist/model/issues.js";
import { ModuleKey, ProjectLimits, UnitSource } from "../../dist/model/project.js";
import { List } from "../../dist/platform/list.js";
import { type ParsedFile, Syntax } from "../../dist/syntax/tree.js";
import { SourceText } from "../../dist/platform/text.js";

export function unitOf(text: string, position = 0): UnitSource {
    const source = SourceText.decode(new TextEncoder().encode(text), 0xffff_ffff);
    if (typeof source === "string") assert.fail(source);
    return new UnitSource(new ModuleId(position), new ModuleKey("app", "entry"), "entry.ts", "src/entry.ts", source);
}

export function reportsFor(unit: UnitSource, nodes = 0xffff_ffff, diagnostics = 0xffff_ffff): Reports {
    return new Reports(new ProjectLimits(1, unit.text().byteLength, nodes, diagnostics, 128, 0xffff_ffff, 0xffff_ffff, evaluation),
        new Counter("work", 0xffff_ffff));
}

export function syntaxFor(...files: ParsedFile[]): Syntax {
    const sources = new List<ParsedFile>();
    for (const file of files) sources.append(file);
    return new Syntax(sources);
}

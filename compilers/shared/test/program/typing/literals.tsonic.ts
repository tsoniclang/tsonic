import { Id } from "../../../src/base/identity/id.js";
import { IdList } from "../../../src/base/identity/list.js";
import { Counter } from "../../../src/diagnostics/counter.js";
import { budgetWork } from "../../../src/diagnostics/dimensions.js";
import { Reports } from "../../../src/diagnostics/reports.js";
import { Error, is, move, type mut } from "../../../src/platform/core.js";
import { appendRow, createList } from "../../../src/platform/list.js";
import { unitLength } from "../../../src/platform/strings.js";
import { SourceText } from "../../../src/platform/text.js";
import { Items } from "../../../src/source/items.js";
import { AnalysisLimits, EvaluationLimits, ProjectLimits, SourceLimits } from "../../../src/source/limits.js";
import { ModuleKey, SourcePaths, UnitSource } from "../../../src/source/project.js";
import { ModuleConstant } from "../../../src/syntax/nodes/declaration.js";
import { parseModule } from "../../../src/syntax/declarations/declarations.js";
import type { ParsedFile } from "../../../src/syntax/events/file.js";
import { Syntax } from "../../../src/syntax/tree/tree.js";
import { kindInt8, kindInt16, kindInt32, kindUInt8 } from "../../../src/types/domains/domains.js";
import { Types } from "../../../src/types/formation/formation.js";
import { typeName } from "../../../src/types/rows/type-names.js";
import type { TypeId, TypeRow } from "../../../src/types/rows/type-rows.js";
import { preparePrimitives } from "../../../src/typing/context/context.js";
import { OpenNumber } from "../../../src/types/builtins/open-numbers.js";
import { fitNumber, Unfit } from "../../../src/typing/values/literals.js";

function parsed(text: string, reports: mut<Reports>): Syntax {
    const paths = new SourcePaths("main.ts", "main.ts", "main.ts");
    const unit = new UnitSource(
        new Id<ModuleKey>(0),
        new ModuleKey("app", "main", 0),
        paths,
        new SourceText(text, unitLength(text)),
        null,
    );
    const file = parseModule(move(unit), reports);
    if (file === null || reports.hasErrors()) {
        throw new Error("Invalid literal input");
    }
    let sources = createList<ParsedFile>();
    appendRow(sources, move(file));
    return new Syntax(move(sources), new Items());
}

function destination(name: string, syntax: Syntax, types: mut<Types>, reports: mut<Reports>): TypeId | null {
    if (name === "default") {
        return null;
    }
    if (name === "int8") {
        return types.existingPrimitive(kindInt8);
    }
    if (name === "uint8") {
        return types.existingPrimitive(kindUInt8);
    }
    let arms = new IdList<TypeRow>();
    arms.append(types.existingPrimitive(kindInt8));
    arms.append(types.existingPrimitive(name === "preferred" ? kindInt32 : kindInt16));
    return types.union(arms, reports, syntax.span(syntax.definition(0)));
}

export function sample(text: string, name: string): string {
    const limits = new ProjectLimits(
        new SourceLimits(1, 4096, 1024, 50),
        new AnalysisLimits(128, 10000, 100),
        new EvaluationLimits(100, 100, 100),
    );
    let reports = new Reports(limits, new Counter(budgetWork, 10000));
    const syntax = parsed(text, reports);
    const node = syntax.definition(0);
    const data = syntax.production(node);
    if (!is<ModuleConstant>(data)) {
        throw new Error("Expected a module constant");
    }
    let types = new Types();
    preparePrimitives(types);
    const type = destination(name, syntax, types, reports);
    const count = types.count();
    const value = fitNumber(syntax, types, data.value.of(node), type, reports);
    if (value === null) {
        return reports.latestCode().name;
    }
    if (is<OpenNumber>(value)) {
        throw new Error("Expected a closed type");
    }
    if (is<Unfit>(value)) {
        return value.code.diagnostic.name;
    }
    const identity = types.existingPrimitive(value.kind);
    if (count !== types.count()) {
        throw new Error("Type allocated after publication");
    }
    return typeName(types.kind(identity));
}

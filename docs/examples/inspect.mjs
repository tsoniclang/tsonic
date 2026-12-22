import { readFile } from "node:fs/promises";
import {
    Accepted, Invalid, Limited, ModuleKey, ProjectRoot, SourceInput,
    SourceProject, EvaluationLimits, ProjectLimits, checkSource
} from "@tsonic/host";

async function input(name) {
    const bytes = await readFile(new URL(name, import.meta.url));
    return new SourceInput(new ModuleKey("pixels", name), name, "docs/examples/" + name, bytes);
}

function showWritableArguments(program, entry) {
    const declaration = program.declaration(entry.declaration()).value();
    const source = program.source(declaration.module()).value();
    const pending = [entry.body()];
    while (pending.length > 0) {
        const node = pending.pop();
        const children = source.node(node).value().children();
        for (let i = children.count(); i > 0; i--) pending.push(children.at(i - 1));

        const selected = program.use(node, entry.context());
        if (!selected.ok()) continue;
        const use = selected.value();
        if (use.kind() !== "SourceCall") continue;
        const target = program.entry(use.entry()).value();
        for (let i = 0; i < use.argumentCount(); i++) {
            if (use.argumentAccess(i) !== "MutArgument") continue;
            const span = source.node(use.argumentAt(i)).value().span();
            const text = source.text().slice(span.start(), span.end());
            console.log(entry.name(), "->", target.name(), text, use.argumentAccess(i), use.argumentPlace(i));
        }
    }
}

const limits = new ProjectLimits(
    8, 64 * 1024, 10_000, 20, 256, 1_000_000, 256,
    new EvaluationLimits(10_000, 64, 1_000_000)
);
const root = ProjectRoot.application(new ModuleKey("pixels", "main.ts"));
const project = new SourceProject(root, [await input("main.ts"), await input("tick.ts")], [], limits);
const result = checkSource(project);

if (result.kind() === Accepted) {
    const program = result.program();
    const entry = program.entry(program.root().entry()).value();
    console.log("Entry", entry.name(), "returns", program.type(entry.resultType()).value().kind());
    const entries = program.entries();
    for (let i = 0; i < entries.count(); i++) {
        const current = program.entry(entries.at(i)).value();
        const exits = program.exits(current.scope(), current.context()).value();
        console.log(current.name(), "exits", exits.count(), "cleanups", exits.cleanupCount());
        showWritableArguments(program, current);
    }
} else {
    process.exitCode = 1;
    if (result.kind() === Invalid) {
        const issues = result.inputIssues();
        for (let i = 0; i < issues.count(); i++) {
            const issue = issues.at(i);
            console.error(issue.code(), issue.field(), issue.diagnosticPath());
        }
    } else if (result.kind() === Limited) {
        const limit = result.limit();
        console.error(limit.kind(), limit.dimension(), limit.used(), limit.requested(), limit.ceiling());
    } else {
        const diagnostics = result.diagnostics();
        for (let i = 0; i < diagnostics.count(); i++) {
            const issue = diagnostics.at(i);
            console.error(issue.diagnosticPath(), issue.line() + 1, issue.column() + 1, issue.code());
        }
    }
}

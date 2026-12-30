// These consumers exercise operations internal to one compiler build.
// The package-only test process never loads this client or its mappings.
import { readFile } from "node:fs/promises";
import ts from "typescript";
import { headerProbe } from "./headers.mjs";
import { nodeKinds } from "./kinds.mjs";
import { syntaxProbe } from "./syntax.mjs";
import { modules } from "./modules.mjs";
import { operation, body, symbol } from "./operations.mjs";

const helpers = `
type ModuleIds = IdList<ModuleKey>;
type Compare = (first: uint32, second: uint32) => int32;

class Lines implements SourceIndex {
    private readonly unit: UnitSource;
    private readonly cursor: SourceCursor;
    constructor(unit: owned<UnitSource>, cursor: owned<SourceCursor>) {
        this.unit = move(unit);
        this.cursor = move(cursor);
    }
    location(span: Span): Location {
        const units = new Units(this.unit.text().content());
        return Location.source(span, this.unit, units, this.cursor.lineAt(span.start()));
    }
}

class Origin {
    readonly parameter: uint32 | null;
    readonly inputDepth: uint32 | null;
    readonly shape: OriginExtent;
    readonly access: ResultMode;
    readonly fields: uint32;
    constructor(binding: ResultBinding, index: uint32) {
        const path = binding.at(index);
        this.parameter = path.parameter;
        this.inputDepth = path.inputDepth;
        this.shape = path.shape;
        this.access = path.access;
        this.fields = path.fieldCount();
    }
    fieldCount(): uint32 { return this.fields; }
}

// Why a project was refused. One of the two is absent.
class Stop {
    readonly issue: InputIssue | null;
    readonly limit: LimitIssue | null;
    constructor(issue: owned<InputIssue | null>, limit: owned<LimitIssue | null>) {
        this.issue = move(issue);
        this.limit = move(limit);
    }
}
`;

function call(m) {
    switch (m.name) {
        case "newSpan":
            return "new Span(key, start, end)";
        case "unitRejection":
            return "Check.rejected(reports.rejection(new Lines(move(unit), move(cursor))))";
        default:
            return (
                m.name +
                "(" +
                m.args.map(p => (p.type.startsWith("owned<") ? "move(" + p.id + ")" : p.id)).join(", ") +
                ")"
            );
    }
}

function free(m) {
    const args = m.args.map(p => p.id + ": " + p.type);
    const expression = m.name === "issueSYN03" ? "issueSYN03.diagnostic" : m.constant ? m.name : call(m);
    return (
        "export function " + symbol(m) + "(" + args.join(", ") + "): " + m.result + " { return " + expression + "; }"
    );
}

async function readDeclarations(declarations, values, methods, fields) {
    for (const file of declarations) {
        const text = await readFile(new URL(file, import.meta.url), "utf8");
        const tree = ts.createSourceFile(file, text, ts.ScriptTarget.Latest);
        for (const node of tree.statements) {
            if (ts.isExportDeclaration(node) && !node.isTypeOnly && node.moduleSpecifier) {
                // The JavaScript view calls the platform providers directly.
                const path = node.moduleSpecifier.text;
                if (path !== "./providers.mjs") {
                    declarations.add(path.replace(/^\.\//, "").replace(/\.mjs$/, ".d.mts"));
                }
            } else if (ts.isClassDeclaration(node)) {
                const owner = node.name.text;
                fields[owner] = {};
                for (const m of node.members) {
                    if (m.modifiers?.some(mod => mod.kind === ts.SyntaxKind.PrivateKeyword)) {
                        continue;
                    }
                    if (ts.isPropertyDeclaration(m)) {
                        if (!/^\w+( \| null)?$/.test(m.type.getText(tree))) {
                            continue;
                        }
                        fields[owner][m.name.text] = m.type.getText(tree).replace(/ \| null$/, "");
                    } else {
                        const op = operation(owner, m, tree);
                        if (op.factory && !owner.endsWith("Id") && owner !== "TypeList") {
                            values.add(owner);
                        }
                        methods.push(op);
                    }
                }
            } else if (ts.isFunctionDeclaration(node)) {
                const op = operation("", node, tree);
                if (!["unitRejection", "newSpan", "numericTerm"].includes(op.name)) {
                    values.add(op.name);
                }
                methods.push({ ...op, factory: true });
            } else if (ts.isVariableStatement(node)) {
                for (const v of node.declarationList.declarations) {
                    values.add(v.name.text);
                    methods.push({
                        owner: "",
                        name: v.name.text,
                        factory: true,
                        constant: true,
                        args: [],
                        result: v.type.getText(tree),
                    });
                }
            }
        }
    }
}

function methodText(m) {
    const query = m.owner === "Syntax" ? syntaxProbe(m.name) : headerProbe(m);
    if (query) {
        const signature = (m.owner ? body(m) : free(m)).split(" { ")[0];
        return signature + " { " + query + " }";
    }
    // These stage probes require a bound project. A rejected graph returns its syntax for the public diagnostics.
    if (!m.owner && m.name === "admitAttributes") {
        return free(m).replace(
            "return " + call(m) + ";",
            "const requests = requestsOf(bindings, reports);" +
                " return requests !== null && admitNative(bindings, requests.early, reports);",
        );
    }
    if (!m.owner && m.name === "bindProject") {
        return free(m).replace(
            "return " + call(m) + ";",
            "const bound = " +
                call(m) +
                ";" +
                ' if (is<Syntax>(bound)) throw new Error("Graph binding failed"); return move(bound);',
        );
    }
    if (!m.owner) {
        return free(m);
    }
    if (m.owner === "ValueBinding") {
        const query = {
            slot: "is<ParameterValue>(view) ? view.slot : null",
            local: "is<LocalValue>(view) ? view.site : null",
            constant: "is<ConstantValue>(view) ? view.owner : null",
        }[m.name];
        return body(m).replace("view." + m.name + "()", query);
    }
    if (m.owner === "Problems" && m.name === "issue") {
        return (
            "export function " +
            symbol(m) +
            "(view: owned<Problems>): Stop {" +
            " const failure = move(view).issue();" +
            " if (is<InputIssue>(failure)) return new Stop(move(failure), null);" +
            " return new Stop(null, move(failure)); }"
        );
    }
    if (m.owner === "Reports" && m.name === "rejection") {
        return body(m).replace(
            "return view.rejection(lines)",
            "const input = new ProjectInput(false);" +
                " const places = new Places(lines, input); return Check.rejected(view.rejection(places))",
        );
    }
    if (m.owner === "Finding") {
        return body(m)
            .replace("Finding.duplicate(span, first)", "Finding.plain(issueBIND01, span, first)")
            .replace(
                "Finding.fallthrough(span, result, expected)",
                'Finding.difference(issueBODY01, span, result, typeName(expected), "Fallthrough")',
            )
            .replace(
                "Finding.entryResult(span, actual)",
                'Finding.difference(issueENTRY02, span, null, "Void", typeName(actual))',
            );
    }
    if (m.owner === "LineLookup") {
        const read = {
            ordinal: "is<Position>(view) ? view.line",
            column: "is<Position>(view) ? view.column",
            scannedLimit: "is<BeyondScan>(view) ? view.limit",
        }[m.name];
        return "export function " + symbol(m) + "(view: LineLookup): uint32 | null { return " + read + " : null; }";
    }
    if (m.owner === "OriginLayouts" && m.name === "expand") {
        return body(m).replace("view.expand(types, root, ", "expandOrigins(types, root, false, ");
    }
    if (m.owner === "ResultBinding" && m.name === "at") {
        m.result = "Origin";
        return (
            "export function " +
            symbol(m) +
            "(view: ResultBinding, position: uint32): Origin { return new Origin(view, position); }"
        );
    }
    if (m.ctor && (m.owner.endsWith("Id") || m.owner === "TypeList")) {
        const type =
            m.owner === "TypeList"
                ? "IdList<TypeRow>"
                : m.owner === "TypeId"
                  ? "Id<TypeRow>"
                  : m.owner === "DeclarationId"
                    ? "Id<Declaration>"
                    : m.owner === "ModuleId"
                      ? "Id<ModuleKey>"
                      : "Id<Node>";
        return body(m).replace("new " + m.owner + "(", "new " + type + "(");
    }
    return body(m);
}

export async function probes() {
    const methods = [],
        fields = {};
    const lines = [
        'import { is, move, type int32, type uint32, type float64, type owned, type mut, type borrow, type origins } from "tsonic/core";',
    ];
    lines.push(
        'import { requestsOf } from "@program/assembly/requests";',
        'import { admitNative } from "@program/assembly/native";',
        'import { Error, invalidRange } from "@platform/core";',
        'import type { Literal as SyntaxLiteral } from "@syntax/tokens/leaves";',
        ...nodeKinds.map(({ name, file }) => `import type { ${name} as Node${name} } from "@${file}";`),
    );
    const values = new Set([
        "nameId",
        "spelling",
        "definitionName",
        "parameters",
        "headOf",
        "bodyOf",
        "issueBODY01",
        "issueENTRY02",
        "issueBIND01",
        "Id",
        "IdList",
        "Span",
        "Location",
        "ProjectInput",
        "Places",
        "Units",
        "createList",
        "ConstantAnswer",
        "Scalar",
        "Pending",
        "ArrowBodies",
        "Trials",
        "Context",
        "Unit",
        "memberClaims",
        "projectMember",
        "NeedHeader",
        "NeedConstant",
    ]);
    const declarations = new Set(["client.d.mts"]);
    await readDeclarations(declarations, values, methods, fields);
    values.add("expandOrigins");
    for (const [path, list] of Object.entries(modules)) {
        const specifier = "@" + path.slice(0, -3);
        const names = list.split(" ").map(n => (values.has(n) ? "" : "type ") + n);
        lines.push("import { " + names.join(", ") + " } from " + JSON.stringify(specifier) + ";");
    }
    lines.push(helpers);
    for (const m of methods) {
        lines.push(methodText(m));
    }
    return { methods, fields, text: lines.join("\n") + "\n" };
}

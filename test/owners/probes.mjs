// These consumers exercise operations internal to one compiler build.
// The package-only test process never loads this client or its mappings.
import { readFile } from "node:fs/promises";
import ts from "typescript";
import { modules } from "./modules.mjs";
import { operation, body, symbol } from "../reader/operations.mjs";

const helpers = `
type Compare = (first: uint32, second: uint32) => int32;

class Lines implements SourceIndex {
    private readonly unit: UnitSource;
    private readonly cursor: SourceCursor;
    constructor(unit: owned<UnitSource>, cursor: owned<SourceCursor>) {
        this.unit = move(unit);
        this.cursor = move(cursor);
    }
    location(span: Span): Location {
        return new Location(span, this.unit, this.cursor.lineAt(span.start()));
    }
}

class Origin {
    readonly parameter: uint32 | null;
    readonly shape: OriginExtent;
    readonly access: ResultMode;
    readonly fields: uint32;
    constructor(binding: ResultBinding, index: uint32) {
        const path = binding.at(index);
        this.parameter = path.parameter;
        this.shape = path.shape;
        this.access = path.access;
        this.fields = path.fieldCount();
    }
    fieldCount(): uint32 { return this.fields; }
}
`;

function legacyMethod(method) {
    if (method.owner !== "Syntax") return null;
    const name = "legacy" + method.name[0].toUpperCase() + method.name.slice(1);
    return modules["syntax/legacy.ts"].split(" ").includes(name) ? name : null;
}

function call(m) {
    switch (m.name) {
        case "useKind": return "new KindNames().use(bodies, site, context)";
        case "newSpan": return "new Span(key, start, end)";
        case "unitRejection": return "reports.rejection(new Lines(move(unit), move(cursor)))";
        default: return m.name + "(" + m.args.map(p => p.type.startsWith("owned<") ? "move("+p.id+")" : p.id).join(", ") + ")";
    }
}

function free(m) {
    const args = m.args.map(p => p.id + ": " + p.type);
    const expression = m.name === "issueSYN03" ? "issueSYN03.diagnostic" : m.constant ? m.name : call(m);
    return "export function " + symbol(m) + "(" + args.join(", ") + "): " + m.result + " { return " + expression + "; }";
}

export async function probes(map) {
    const methods = [], fields = {};
    const lines = ['import { is, move, type int32, type uint32, type owned, type mut, type borrow } from "tsonic/core";'];
    const values = new Set(["issueBODY01", "issueENTRY02", "issueBIND01", "chooseLeft", "chooseRight", "SourcePaths", "Id", "IdList", "Span", "Location", "KindNames"]);
    for (const file of ["client.d.mts", "constants.d.mts"]) {
        const text = await readFile(new URL(file,import.meta.url), "utf8");
        const tree = ts.createSourceFile(file,text,ts.ScriptTarget.Latest);
        for (const node of tree.statements) {
            if (ts.isClassDeclaration(node)) {
                const owner = node.name.text;
                fields[owner] = {};
                for (const m of node.members) {
                    if (m.modifiers?.some(mod => mod.kind === ts.SyntaxKind.PrivateKeyword)) continue;
                    if (ts.isPropertyDeclaration(m)) {
                        fields[owner][m.name.text] = m.type.getText(tree).replace(/ \| null$/, "");
                    } else {
                        const op = operation(owner,m,tree);
                        if (op.factory && !owner.endsWith("Id") && owner !== "TypeList") values.add(owner);
                        methods.push(op);
                    }
                }
            } else if (ts.isFunctionDeclaration(node)) {
                const op = operation("",node,tree);
                if (!["unitRejection", "newSpan"].includes(op.name)) values.add(op.name);
                methods.push({...op, factory:true});
            } else if (ts.isVariableStatement(node)) {
                for (const v of node.declarationList.declarations) {
                    values.add(v.name.text);
                    methods.push({owner:"",name:v.name.text,factory:true,constant:true,args:[],result:v.type.getText(tree)});
                }
            }
        }
    }
    for (const method of methods) {
        const name = legacyMethod(method);
        if (name) values.add(name);
    }
    values.add("expandOrigins");
    for (const [path, list] of Object.entries(modules)) {
        const specifier = "@owners/" + path.slice(0,-3);
        map(specifier,path);
        const names = list.split(" ").map(n => (values.has(n) ? "" : "type ") + n);
        lines.push("import { " + names.join(", ") + " } from " + JSON.stringify(specifier) + ";");
    }
    lines.push(helpers);
    for (const m of methods) {
        if (!m.owner) lines.push(free(m));
        else if (legacyMethod(m)) {
            lines.push(body(m, new Set()).replace("view." + m.name + "(", legacyMethod(m) + "(view, "));
        } else if (m.owner === "Bindings" && ["value", "ownerOf"].includes(m.name)) {
            const method = m.name === "value" ? "scopedValue" : "scopeOwner";
            lines.push(body(m, new Set()).replace("view." + m.name + "(", "view." + method + "("));
        } else if (m.owner === "ValueBinding") {
            const query = {
                absence: "is<Absence>(view)",
                slot: "is<ParameterValue>(view) ? view.slot : null",
                local: "is<LocalValue>(view) ? view.site : null",
                constant: "is<ConstantValue>(view) ? view.owner : null",
            }[m.name];
            lines.push(body(m, new Set()).replace("view." + m.name + "()", query));
        } else if (m.owner === "Problems" && m.name === "issue") {
            lines.push("export function " + symbol(m) + "(view: owned<Problems>): Choice<InputIssue, LimitIssue> {"
                + " const failure = move(view).issue();"
                + " if (is<InputIssue>(failure)) return chooseLeft<InputIssue, LimitIssue>(move(failure));"
                + " return chooseRight<InputIssue, LimitIssue>(move(failure)); }");
        } else if (m.owner === "Finding") {
            lines.push(body(m, new Set())
                .replace("Finding.duplicate(span, first)", "Finding.plain(issueBIND01, span, first)")
                .replace("Finding.fallthrough(span, result, expected)",
                    'Finding.difference(issueBODY01, span, result, typeName(expected), "Fallthrough")')
                .replace("Finding.entryResult(span, actual)",
                    'Finding.difference(issueENTRY02, span, null, "Void", typeName(actual))'));
        } else if (m.owner === "LineLookup") {
            const read = m.name === "ordinal" ? "is<Position>(view) ? view.line" : "is<BeyondScan>(view) ? view.limit";
            lines.push("export function " + symbol(m) + "(view: LineLookup): uint32 | null { return " + read + " : null; }");
        } else if (m.owner === "UnitSource" && m.ctor) {
            lines.push(body(m, new Set()).replace("key, logicalPath, diagnosticPath, text,",
                "key, new SourcePaths(logicalPath, diagnosticPath), text,"));
        } else if (m.owner === "OriginLayouts" && m.name === "expand") {
            lines.push(body(m, new Set()).replace("view.expand(", "expandOrigins(view, "));
        } else if (m.owner === "ResultBinding" && m.name === "at") {
            m.result = "Origin";
            lines.push("export function " + symbol(m) + "(view: ResultBinding, position: uint32): Origin { return new Origin(view, position); }");
        } else if (m.ctor && (m.owner.endsWith("Id") || m.owner === "TypeList")) {
            const type = m.owner === "TypeList" ? "IdList<TypeRow>"
                : m.owner === "TypeId" ? "Id<TypeRow>"
                : m.owner === "DeclarationId" ? "Id<Declaration>"
                : m.owner === "ScopeId" ? "Id<Scope>"
                : m.owner === "ModuleId" ? "Id<ModuleKey>" : m.owner === "NodeId" ? "Id<Node>" : "Id<" + m.owner.slice(0, -2) + "Domain>";
            lines.push(body(m, new Set()).replace("new " + m.owner + "(", "new " + type + "("));
        } else lines.push(body(m,new Set())
            .replace("view: Column,", "view: NumericColumn,"));
    }
    return {methods, fields, text:lines.join("\n") + "\n"};
}

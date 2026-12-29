import { posix } from "node:path";
import ts from "typescript";
import { children, describe, enclosing, issue, lineAt, problem } from "./contract.mjs";
import { modulePath, suppliedFormat, target } from "./tree.mjs";

const names = text => text.split(",").map(s => s.trim());
const under = (file, folder) => (folder === "." ? !file.startsWith("../") : file.startsWith(folder + "/"));
const metadata = /^(id|cites|onlyFor):\s*(.*)$/;
const lines = c =>
    c.text
        .split("\n")
        .map(s => s.trim())
        .filter(Boolean);
const prose = c => lines(c).some(s => !metadata.test(s));
const documented = entry => entry?.notes.some(prose);

export function plain(node) {
    if (ts.isConstructorDeclaration(node)) {
        return true;
    }
    if (!ts.isAccessor(node)) {
        return false;
    }
    const statements = node.body?.statements ?? [];
    if (statements.length !== 1) {
        return false;
    }
    const expression = statements[0].expression;
    const field = e => e && ts.isPropertyAccessExpression(e) && e.expression.kind === ts.SyntaxKind.ThisKeyword;
    if (ts.isGetAccessor(node)) {
        return ts.isReturnStatement(statements[0]) && field(expression);
    }
    return (
        expression &&
        ts.isBinaryExpression(expression) &&
        field(expression.left) &&
        expression.operatorToken.kind === ts.SyntaxKind.EqualsToken &&
        expression.right.getText() === node.parameters[0]?.name.getText()
    );
}

function inventory(model, file) {
    const unit = model.parsed.get(file);
    return unit ? describe(unit, false).entries : new Map();
}

// Existing code may acquire a skeleton without new prose. Check a new declaration when
// first designed and when implemented, including cases where the two commits are separate.
export function newTexts(next, parents) {
    const findings = [];
    for (const [file, unit] of next.design.parsed) {
        if (file === "design.ts") {
            continue;
        }
        const code = next.source.parsed.get(file);
        if (
            parents.some(
                p => p.design.parsed.get(file)?.text === unit.text && p.source.parsed.get(file)?.text === code?.text,
            )
        ) {
            continue;
        }
        const previous = parents.map(p => ({ source: inventory(p.source, file), design: inventory(p.design, file) }));
        const { entries, marked } = describe(unit);
        const current = inventory(next.source, file);
        const newFile = !parents.some(p => p.source.parsed.has(file) || p.design.parsed.has(file));
        const added = code && !parents.some(p => p.source.parsed.has(file));
        if ((newFile || added) && !marked.some(c => c.pos < (children(unit)[0]?.getStart() ?? unit.end) && prose(c))) {
            findings.push(issue(6, file, "<file>", "new file needs [lld] text about its responsibility at the top"));
        }
        for (const entry of entries.values()) {
            if (!entry.required || documented(entry)) {
                continue;
            }
            const implementation = current.get(entry.id);
            if (
                previous.some(
                    p =>
                        p.source.get(entry.id)?.required ||
                        (!implementation?.required && p.design.get(entry.id)?.required),
                )
            ) {
                continue;
            }
            if (
                documented(entry.owner) &&
                (plain(implementation?.node ?? entry.node) || (!implementation && ts.isAccessor(entry.node)))
            ) {
                continue;
            }
            findings.push(problem(6, entry, "new public declaration needs [lld] text"));
        }
    }
    return findings;
}

function annotations(component) {
    const { name, design, source } = component;
    const ids = new Set(),
        cites = [],
        restricted = new Map(),
        findings = [];
    for (const [file, unit] of design.parsed) {
        if (file === "design.ts") {
            continue;
        }
        const { marked } = describe(unit);
        const code = source.parsed.get(file);
        let other;
        for (const c of marked) {
            const report = (rule, message) => issue(rule, file, c.at?.label ?? "<file>", message, lineAt(unit, c.pos));
            for (const line of lines(c)) {
                const fields = line.match(metadata);
                if (!fields) {
                    continue;
                }
                const [, key, value] = fields;
                if (key === "id") {
                    if (!/^[\w.-]+$/.test(value) || ids.has(value)) {
                        findings.push(report(7, "invalid or duplicate id " + value));
                    }
                    ids.add(value);
                } else if (key === "cites") {
                    for (const ref of names(value)) {
                        cites.push({ ref, report });
                    }
                } else if (!c.entry || !code) {
                    findings.push(report(9, "onlyFor must belong to a declaration"));
                } else {
                    other ??= describe(code, false).entries;
                    const match = other.get(c.entry.id);
                    if (match) {
                        restrict({ match, source, file, findings, restricted }, names(value), report);
                    }
                }
            }
        }
    }
    return { name, ids, cites, restricted, findings };
}

function restrict({ match, source, file, findings, restricted }, allowed, report) {
    for (const path of allowed) {
        if (!path || (!source.parsed.has(path) && ![...source.parsed.keys()].some(f => under(f, path)))) {
            findings.push(report(9, "onlyFor names absent path " + path));
        }
    }
    const nodes = ts.isVariableStatement(match.node) ? match.node.declarationList.declarations : [match.node];
    for (const node of nodes) {
        const symbol = node.name && target(source.checker, node.name);
        if (!symbol || restricted.has(symbol)) {
            findings.push(report(9, "unresolved or repeated onlyFor on " + match.label));
        } else {
            restricted.set(symbol, { allowed, file, label: match.label });
        }
    }
}

// Compare with the declaration site instead of the import spelling. A writer's checker
// has its own symbol objects for declarations from the other components.
function consumers({ source }, rules, all) {
    const external = new Map();
    for (const owner of ["shared", "command"]) {
        const supplier = all.get(owner);
        if (!supplier || supplier === rules) {
            continue;
        }
        for (const [symbol, rule] of supplier.restricted) {
            for (const def of symbol.declarations ?? []) {
                external.set("@" + owner + "/" + def.getSourceFile().fileName + ":" + def.pos, rule);
            }
        }
    }
    if (!rules.restricted.size && !external.size) {
        return;
    }
    const { checker } = source;
    for (const [file, unit] of source.parsed) {
        let entries;
        const seen = new Set();
        function use(n, symbol) {
            const def = symbol?.declarations?.[0];
            if (!def) {
                return;
            }
            const from = def.getSourceFile().fileName;
            const rule = rules.restricted.get(symbol) ?? external.get(from + ":" + def.pos);
            if (
                !rule ||
                seen.has(rule) ||
                from === file ||
                (from === rule.file && rule.allowed.some(path => file === path || under(file, path)))
            ) {
                return;
            }
            seen.add(rule);
            entries ??= describe(unit, false).entries;
            const name = enclosing(entries, n.getStart())?.label ?? "import " + rule.label;
            rules.findings.push(
                issue(
                    9,
                    file,
                    name,
                    "use of " + rule.file + " " + rule.label + " outside onlyFor",
                    lineAt(unit, n.getStart()),
                ),
            );
        }
        function walk(n) {
            if (ts.isIdentifier(n) || (ts.isStringLiteral(n) && ts.isElementAccessExpression(n.parent))) {
                use(n, target(checker, n));
            }
            if (
                ts.isExportDeclaration(n) &&
                n.moduleSpecifier &&
                (!n.exportClause || ts.isNamespaceExport(n.exportClause))
            ) {
                const mod = checker.getSymbolAtLocation(n.moduleSpecifier);
                for (const item of mod ? checker.getExportsOfModule(mod) : []) {
                    use(n, item.flags & ts.SymbolFlags.Alias ? checker.getAliasedSymbol(item) : item);
                }
            }
            ts.forEachChild(n, walk);
        }
        walk(unit);
    }
}

function tables(hld) {
    const pages = hld instanceof Map ? hld : new Map([["HLD.md", hld ?? ""]]);
    const found = [];
    for (const [file, text] of pages) {
        const rows = text.split(/\r?\n/).map(s =>
            s
                .trim()
                .replace(/^\||\|$/g, "")
                .split("|")
                .map(c => c.trim().replaceAll(String.fromCharCode(96), "")),
        );
        for (const [i, [a, b]] of rows.entries()) {
            if (a === "Folder" && b === "May use") {
                found.push({ file, rows, first: i + 1 });
            }
        }
    }
    return found;
}

export function dependencies(source, hld, moving = false, component = {}) {
    const shared = component.name === "shared";
    const format = suppliedFormat(component, source.parsed);
    const findings = [],
        table = new Map();
    const headers = tables(hld);
    const fail = (path, message, line = 1) =>
        findings.push(issue(8, headers.at(-1)?.file ?? "HLD.md", path, message, line));
    if (!headers.length && moving) {
        return findings;
    }
    if (headers.length !== 1) {
        fail("<table>", "expected one Folder | May use table", headers.at(-1)?.first);
        return findings;
    }
    const { first, rows } = headers[0];
    if (rows[first]?.length !== 2 || !rows[first].every(s => /^:?-{3,}:?$/.test(s))) {
        fail("<table>", "invalid table separator", first + 1);
    }
    for (let i = first + 1; i < rows.length && rows[i].length > 1; i++) {
        const [path, cell] = rows[i],
            grants = cell ? names(cell) : [];
        if (!path || rows[i].length !== 2 || table.has(path) || new Set(grants).size !== grants.length) {
            fail(path, "invalid or duplicate row or grant", i + 1);
        }
        table.set(path, { path, line: i + 1, grants: new Set(grants), used: new Set(), files: 0 });
    }
    const depth = r => (r.path === "." ? 0 : r.path.length);
    const sorted = [...table.values()].sort((a, b) => depth(b) - depth(a));
    const owner = file => sorted.find(r => under(file, r.path));
    for (const [file, unit] of source.parsed) {
        const row = owner(file);
        if (!row) {
            findings.push(issue(8, file, "<file>", "no folder row"));
            continue;
        }
        row.files++;
        function visit(n) {
            const spec =
                ts.isImportDeclaration(n) || ts.isExportDeclaration(n)
                    ? n.moduleSpecifier
                    : ts.isImportTypeNode(n)
                      ? n.argument.literal
                      : ts.isCallExpression(n) && n.expression.kind === ts.SyntaxKind.ImportKeyword
                        ? n.arguments[0]
                        : null;
            if (spec && ts.isStringLiteralLike(spec)) {
                const path =
                    shared && spec.text.startsWith("@") ? spec.text.slice(1) + ".ts" : modulePath(file, spec.text);
                if (path && path !== format) {
                    const to = owner(path);
                    if (to !== row) {
                        if (!to || !row.grants.has(to.path)) {
                            findings.push(
                                issue(
                                    8,
                                    file,
                                    spec.text,
                                    row.path + " cannot use " + (to?.path ?? posix.dirname(path)),
                                    lineAt(unit, spec.getStart()),
                                ),
                            );
                        } else {
                            row.used.add(to.path);
                        }
                    }
                }
            }
            ts.forEachChild(n, visit);
        }
        visit(unit);
    }
    for (const row of sorted) {
        if (!row.files) {
            fail(row.path, "unused folder row", row.line);
        }
        for (const path of row.grants) {
            if (!row.used.has(path) || !table.has(path)) {
                fail(row.path, "unused or unknown grant " + path, row.line);
            }
        }
    }
    return findings;
}

export function policy(components, moving = false) {
    const all = new Map(components.map(c => [c.name, annotations(c)]));
    for (const component of components) {
        const rules = all.get(component.name);
        for (const { ref, report } of rules.cites) {
            const [owner, id] = ref.includes("#") ? ref.split(/#(.*)/) : [component.name, ref];
            if ((owner !== component.name && owner !== "shared") || !all.get(owner)?.ids.has(id)) {
                rules.findings.push(report(7, "unresolved citation " + ref));
            }
        }
        rules.findings.push(...dependencies(component.source, component.hld, moving, component));
        consumers(component, rules, all);
    }
    return all;
}

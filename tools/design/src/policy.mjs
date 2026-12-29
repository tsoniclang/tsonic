import { posix } from "node:path";
import ts from "typescript";
import { describe, enclosing, issue, lineAt, problem } from "./contract.mjs";
import { modulePath, target } from "./tree.mjs";

const names = text => text.split(",").map(s => s.trim());
const under = (file, folder) => folder === "." || file.startsWith(folder + "/");
const metadata = /^(id|cites|onlyFor):\s*(.*)$/;
const lines = c =>
    c.text
        .split("\n")
        .map(s => s.trim())
        .filter(Boolean);
const documented = entry => entry.notes.some(c => lines(c).some(s => !metadata.test(s)));

function plain(node) {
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

function annotations(component, moving) {
    const { name, design, source } = component;
    const ids = new Set(),
        cites = [],
        restricted = new Map(),
        findings = [],
        counts = new Map();
    for (const [file, unit] of design.parsed) {
        if (file === "design.ts") {
            continue;
        }
        const { entries, marked } = describe(unit);
        const code = source.parsed.get(file);
        let other;
        for (const entry of entries.values()) {
            if (!entry.required || documented(entry)) {
                continue;
            }
            if (
                entry.owner &&
                documented(entry.owner) &&
                (ts.isAccessor(entry.node) || ts.isConstructorDeclaration(entry.node))
            ) {
                other ??= code && describe(code, false).entries;
                if (plain(other?.get(entry.id)?.node ?? entry.node)) {
                    continue;
                }
            }
            if (moving) {
                counts.set(file, (counts.get(file) ?? 0) + 1);
            } else {
                findings.push(problem(6, entry, "public declaration needs [lld] text"));
            }
        }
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
    return { name, ids, cites, restricted, findings, counts };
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

function consumers({ source }, rules, shared) {
    const external = new Map();
    if (shared && shared !== rules) {
        for (const [symbol, rule] of shared.restricted) {
            for (const def of symbol.declarations ?? []) {
                external.set("@shared/" + def.getSourceFile().fileName + ":" + symbol.name, rule);
            }
        }
    }
    if (!rules.restricted.size && !external.size) {
        return;
    }
    for (const [file, unit] of source.parsed) {
        let entries;
        const seen = new Set();
        function walk(n) {
            if (ts.isIdentifier(n) || (ts.isStringLiteral(n) && ts.isElementAccessExpression(n.parent))) {
                const symbol = target(source.checker, n);
                const from = symbol?.declarations?.[0]?.getSourceFile().fileName;
                const rule = rules.restricted.get(symbol) ?? external.get(from + ":" + symbol?.name);
                if (
                    rule &&
                    !seen.has(rule) &&
                    (from !== file || rule.file !== file) &&
                    !(from === rule.file && rule.allowed.some(path => file === path || under(file, path)))
                ) {
                    seen.add(rule);
                    entries ??= describe(unit, false).entries;
                    const name = enclosing(entries, n.getStart())?.label ?? "<import>";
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
            }
            ts.forEachChild(n, walk);
        }
        walk(unit);
    }
}

export function dependencies(source, hld, moving = false) {
    const findings = [],
        table = new Map();
    const fail = (path, message, line = 1) => findings.push(issue(8, "HLD.md", path, message, line));
    const rows = (hld ?? "").split(/\r?\n/).map(s =>
        s
            .trim()
            .replace(/^\||\|$/g, "")
            .split("|")
            .map(c => c.trim().replaceAll(String.fromCharCode(96), "")),
    );
    const headers = rows.flatMap(([a, b], i) => (a === "Folder" && b === "May use" ? [i] : []));
    if (!headers.length && moving) {
        return findings;
    }
    if (headers.length !== 1) {
        fail("<table>", "expected one Folder | May use table");
        return findings;
    }
    const first = headers[0] + 1;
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
    const sorted = [...table.values()].sort((a, b) => b.path.length - a.path.length);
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
            if (spec && ts.isStringLiteral(spec)) {
                const path = modulePath(file, spec.text);
                if (path) {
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
    const all = new Map(components.map(c => [c.name, annotations(c, moving)]));
    for (const component of components) {
        const rules = all.get(component.name);
        for (const { ref, report } of rules.cites) {
            const [owner, id] = ref.includes("#") ? ref.split(/#(.*)/) : [component.name, ref];
            if ((owner !== component.name && owner !== "shared") || !all.get(owner)?.ids.has(id)) {
                rules.findings.push(report(7, "unresolved citation " + ref));
            }
        }
        rules.findings.push(...dependencies(component.source, component.hld, moving));
        consumers(component, rules, all.get("shared"));
    }
    return all;
}

import ts from "typescript";
import { fn, tree, target } from "./tree.mjs";
import { children, describe, issue, lineAt, problem, shape } from "./contract.mjs";
import { stub } from "./generate.mjs";

function placeholder(statement, checker) {
    if (!ts.isExpressionStatement(statement)) {
        return false;
    }
    const call = statement.expression;
    if (
        !ts.isCallExpression(call) ||
        call.questionDotToken ||
        call.typeArguments ||
        call.arguments.length ||
        !ts.isIdentifier(call.expression) ||
        call.expression.text !== "design"
    ) {
        return false;
    }
    const def = target(checker, call.expression)?.declarations?.[0];
    return (
        (!def && !checker.getSymbolAtLocation(call.expression)) ||
        (def?.getSourceFile().fileName === "design.ts" && def.name?.text === "design")
    );
}

const within = (comments, node) => comments.filter(c => c.pos >= node.getStart() && c.end <= node.end);
function missing(need, have) {
    let i = 0;
    for (const comment of need) {
        while (i < have.length && have[i].raw !== comment.raw) {
            i++;
        }
        if (i++ === have.length) {
            return "missing or misplaced comment " + comment.raw.slice(0, 90);
        }
    }
}

// Interleave the direct comments and statements in one block. Nested blocks get their own cursors.
function sequence(block, comments) {
    const steps = children(block);
    const items = [...steps];
    for (const c of within(comments, block)) {
        if (!steps.some(s => s.getStart() <= c.pos && s.end >= c.end)) {
            items.push(c);
        }
    }
    const at = n => (n.raw ? n.pos : n.getStart());
    return items.sort((a, b) => at(a) - at(b));
}

function statement(a, b, context) {
    if (a.raw || b.raw) {
        return a.raw === b.raw ? null : false;
    }
    const left = [],
        right = [];
    if (shape(a, undefined, left) !== shape(b, undefined, right)) {
        return false;
    }
    const direct = (comments, node, blocks) =>
        within(comments, node).filter(c => !blocks.some(n => c.pos >= n.pos && c.end <= n.end));
    const omitted = missing(direct(context.need, a, left), direct(context.have, b, right));
    if (omitted) {
        return omitted;
    }
    for (let i = 0; i < left.length; i++) {
        const error = body(left[i], right[i], context);
        if (error) {
            return error;
        }
    }
    return null;
}

function body(a, b, context) {
    const need = sequence(a, context.need).filter(n => n.raw || !placeholder(n, context.checker));
    if (!need.length) {
        return;
    }
    const have = sequence(b, context.have);
    let i = 0;
    for (const item of need) {
        let reason = item.raw ? "comment " + item.raw : "statement " + item.getText();
        let found = false;
        while (i < have.length) {
            const match = statement(item, have[i++], context);
            if (match === null) {
                found = true;
                break;
            }
            if (match) {
                reason = match;
            }
        }
        if (!found) {
            return "missing, reordered or in another block: " + reason.slice(0, 110);
        }
    }
}

function headerText(node) {
    const end = node.body?.getStart() ?? (ts.isClassDeclaration(node) ? node.members.pos : node.end);
    return node.getSourceFile().text.slice(node.getStart(), end).replace(/\s+/g, " ").trim().slice(0, 110);
}

export function checkEntry(a, b, design, source) {
    if (!a) {
        return b?.required ? problem(3, b, "public declaration missing in design") : undefined;
    }
    if (!b) {
        return problem(3, a, "declaration missing in code");
    }
    if (
        a.attrs.length !== b.attrs.length ||
        a.attrs.some((n, i) => shape(n, design.checker) !== shape(b.attrs[i], source.checker))
    ) {
        return problem(3, b, "attributes differ");
    }
    if (
        shape(a.node, design.checker) !== shape(b.node, source.checker) ||
        (fn(a.node) && !!a.node.body !== !!b.node.body)
    ) {
        const expected = headerText(a.node),
            actual = headerText(b.node);
        return problem(
            3,
            b,
            expected === actual
                ? "resolved declaration differs in " + actual
                : "expected " + expected + ", found " + actual,
        );
    }
    const header = entry => entry.kept.filter(c => !entry.node.body || c.pos < entry.node.body.getStart());
    let error = missing(header(a), header(b));
    if (!error && fn(a.node) && a.node.body) {
        error = body(a.node.body, b.node.body, { need: a.kept, have: b.kept, checker: design.checker });
    }
    if (error) {
        return problem(4, b, error);
    }
}

const expectedStub = shape(ts.createSourceFile("design.ts", stub, ts.ScriptTarget.Latest, true));
export function sourceMarkers(source) {
    const findings = [];
    for (const [file, unit] of source.parsed) {
        if (unit.text.includes("[lld]")) {
            for (const c of describe(unit).marked) {
                findings.push(issue(5, file, c.at?.label ?? "<file>", "[lld] text in code", lineAt(unit, c.pos)));
            }
        }
    }
    return findings;
}

function missingFile(unit, which) {
    const entry = [...describe(unit, false).entries.values()].find(e => e.required);
    const message = "missing " + which + " file";
    return entry ? problem(2, entry, message) : issue(2, unit.fileName, "<file>", message);
}

export function compareTrees(design, source) {
    const findings = sourceMarkers(source);
    for (const [file, unit] of design.parsed) {
        const other = source.parsed.get(file);
        if (file === "design.ts" && !other) {
            if (children(unit).length !== 1 || shape(unit) !== expectedStub) {
                findings.push(issue(3, file, "design", "invalid design stub"));
            }
            continue;
        }
        if (!other) {
            findings.push(missingFile(unit, "source"));
            continue;
        }
        const left = describe(unit),
            right = describe(other, /\/\/|\/\*/.test(unit.text));
        for (const key of new Set([...left.entries.keys(), ...right.entries.keys()])) {
            const error = checkEntry(left.entries.get(key), right.entries.get(key), design, source);
            if (error) {
                findings.push(error);
            }
        }
        const comment = missing(left.trailing, right.trailing);
        if (comment) {
            findings.push(issue(4, file, "<file>", comment));
        }
    }
    for (const file of source.parsed.keys()) {
        if (!design.parsed.has(file)) {
            findings.push(missingFile(source.parsed.get(file), "design"));
        }
    }
    return findings;
}
export function compare(design, source) {
    return compareTrees(tree(design), tree(source));
}

import ts from "typescript";
import { syntax } from "./compiler.mjs";
import { attribute, exposed, fn, nameOf, target, visible } from "./tree.mjs";

export function issue(rule, file, declaration, problem, line = 1) {
    return { rule, file, declaration, problem, line };
}

export function lineAt(unit, pos) {
    return unit.getLineAndCharacterOfPosition(pos).line + 1;
}

export function comments(unit) {
    return syntax(unit).comments.map(({ pos, end, raw }) => {
        const body = (raw.startsWith("//") ? raw.slice(2) : raw.slice(2, -2))
            .split(/\r?\n/)
            .map(s => s.trim().replace(/^\*\s?/, ""))
            .join("\n")
            .trim();
        return { pos, end, raw, marked: body.startsWith("[lld]"), text: body.replace(/^\[lld\]\s*/, "") };
    });
}

function origin(checker, node) {
    const symbol = target(checker, node);
    const def = symbol?.declarations?.[0];
    if (def) {
        return [def.getSourceFile().fileName, symbol.name];
    }
    const alias = checker.getSymbolAtLocation(node)?.declarations?.[0];
    if (alias) {
        const from = ts.findAncestor(alias, ts.isImportDeclaration);
        if (from) {
            return [from.moduleSpecifier.text, alias.propertyName?.text ?? node.text];
        }
    }
    return undefined;
}

// Compare parsed structure. Delimiters, trailing commas, layout and numeric spelling have no semantic weight.
export function shape(root, checker, blocks) {
    const parts = [];
    function walk(n) {
        if (ts.isParenthesizedTypeNode(n)) {
            walk(n.type);
            return;
        }
        parts.push(n.kind);
        if (typeof n.operator === "number") {
            parts.push(n.operator);
        }
        if (blocks && ts.isBlock(n)) {
            blocks.push(n);
            return;
        }
        if (ts.isIdentifier(n)) {
            const ref = checker && origin(checker, n);
            parts.push(ref ?? n.text);
        } else if (!ts.isSourceFile(n) && n.text !== undefined) {
            parts.push(n.text);
        } else if (ts.isVariableDeclarationList(n)) {
            parts.push(n.flags & ts.NodeFlags.BlockScoped);
        } else if (n.isTypeOnly !== undefined) {
            parts.push(n.isTypeOnly);
        }
        ts.forEachChild(n, c => {
            if (
                n === root &&
                ((fn(n) && c === n.body) || (ts.isClassDeclaration(n) && c.parent === n && n.members.includes(c)))
            ) {
                return;
            }
            walk(c);
        });
        parts.push(null);
    }
    walk(root);
    return JSON.stringify(parts);
}

// TypeScript supplies the nodes used for printing, shape and symbol
// identity. Every node must correspond to the compiler's ordered spans.
export function children(parent) {
    const unit = parent.getSourceFile();
    const grammar = syntax(unit);
    const start = parent.getStart(unit);
    const spans =
        parent === unit ? grammar.items : ts.isBlock(parent) ? grammar.blocks.get(start) : grammar.members.get(start);
    const nodes = parent.statements ?? parent.members;
    function mismatch(at) {
        throw Error(unit.fileName + ":" + lineAt(unit, at) + " <file> rule 1 unmatched compiler span at " + at);
    }
    if (!spans) {
        mismatch(start);
    }
    const result = spans.map(({ start, end }, i) => {
        const node = nodes[i];
        if (
            !node ||
            node.getStart(unit) !== start ||
            (end !== node.end && (end > node.end || unit.text.slice(end, node.end).trim() !== ";"))
        ) {
            mismatch(start);
        }
        return node;
    });
    if (nodes.length > spans.length) {
        mismatch(nodes[spans.length].getStart(unit));
    }
    return result;
}

export function records(unit) {
    const entries = new Map();
    function group(nodes, owner) {
        const counts = new Map();
        let attrs = [];
        for (const node of nodes) {
            if (ts.isImportDeclaration(node)) {
                continue;
            }
            if (attribute(node)) {
                attrs.push(node);
                continue;
            }
            const name = nameOf(node);
            const key = node.kind + ":" + name;
            const order = (counts.get(key) ?? 0) + 1;
            counts.set(key, order);
            const id = (owner ? owner.id + "/" : "") + key + "@" + order;
            const label = (owner ? owner.label + "." : "") + name + (order > 1 ? " #" + order : "");
            const required = owner ? owner.required && visible(node) : exposed(node);
            const entry = { id, label, node, owner, required, attrs, notes: [], kept: [] };
            attrs = [];
            entries.set(id, entry);
            if (ts.isClassDeclaration(node)) {
                group(children(node), entry);
            }
        }
    }
    group(children(unit));
    return entries;
}

export function enclosing(entries, pos) {
    let row;
    for (const entry of entries.values()) {
        if (pos >= (entry.attrs[0] ?? entry.node).pos && pos < entry.node.end) {
            row = entry;
        }
    }
    return row;
}

export function describe(unit, scan = true) {
    const entries = records(unit);
    const trailing = [],
        marked = [];
    for (const comment of scan ? comments(unit) : []) {
        const entry = enclosing(entries, comment.pos);
        if (comment.marked) {
            const attached = entry && comment.end <= entry.node.getStart(unit);
            if (attached) {
                entry.notes.push(comment);
            }
            marked.push({ ...comment, entry: attached ? entry : undefined, at: entry });
        } else if (entry) {
            entry.kept.push(comment);
        } else {
            trailing.push(comment);
        }
    }
    return { unit, entries, marked, trailing };
}

export function problem(rule, entry, message) {
    const node = entry.node,
        unit = node.getSourceFile();
    return issue(rule, unit.fileName, entry.label, message, lineAt(unit, node.getStart(unit)));
}

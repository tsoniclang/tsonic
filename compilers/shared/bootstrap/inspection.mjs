// Package binding. The compiler owns all language facts. A client only sees
// immutable projections and identities interned within its revision.
import * as engine from "./engine.js";

const owners = new WeakMap();
const invalid = Object.freeze({ kind: "InvalidQuery" });
const unavailable = stage => Object.freeze({ kind: "Unavailable", stage });
const value = item => Object.freeze({ kind: "Value", value: item });
const position = n => Number.isInteger(n) && n >= 0 && n <= 0xffff_ffff;
const identity = () => Object.freeze(Object.create(null));

function rows(items) {
    Object.defineProperties(items, {
        count: { value: () => items.length },
        at: { value: index => (position(index) && index < items.length ? value(items[index]) : invalid) },
    });
    return Object.freeze(items);
}

function detached(item) {
    if (!item || typeof item !== "object") {
        return item;
    }
    if (Array.isArray(item)) {
        return Object.freeze(item.map(detached));
    }
    return Object.freeze(Object.fromEntries(Object.entries(item).map(([key, entry]) => [key, detached(entry)])));
}

class Revision {
    constructor(raw) {
        this.raw = raw;
        this.ids = new WeakMap();
        this.handles = new Map();
        this.files = engine.inspectionFiles(raw);
        this.findings = rows(
            (raw.check?.diagnostics ?? []).map(diagnostic =>
                Object.freeze({
                    ...detached(diagnostic),
                    site: this.site(diagnostic.site),
                    message: engine.inspectionMessage(diagnostic.code),
                    related: rows(diagnostic.related.map(place => this.site(place))),
                }),
            ),
        );
        const check = raw.check;
        this.result =
            check === null
                ? { kind: "Parsed" }
                : check.issue
                  ? { kind: "InputIssue", issue: detached(check.issue) }
                  : check.limit
                    ? { kind: "Limit", limit: detached(check.limit) }
                    : check.program
                      ? { kind: "Checked" }
                      : { kind: "Rejected" };
        Object.freeze(this.result);
    }
    handle(kind, index) {
        if (index === null) {
            return null;
        }
        let group = this.handles.get(kind);
        if (!group) {
            this.handles.set(kind, (group = new Map()));
        }
        if (!group.has(index)) {
            const id = identity();
            this.ids.set(id, { kind, index });
            group.set(index, id);
        }
        return group.get(index);
    }
    signature(type, declaration = null) {
        if (type == null) {
            return null;
        }
        const handle = this.handle("signature", declaration === null ? type : type + "/" + declaration);
        const entry = this.ids.get(handle);
        entry.type = type;
        entry.declaration = declaration;
        return handle;
    }
    site(site, file) {
        const index = file ?? this.files.findIndex(f => f.instance === site.instance && f.module === site.module);
        return Object.freeze({ ...detached(site), file: index < 0 ? null : this.handle("file", index) });
    }
    names() {
        if (this.bound !== undefined) {
            return this.bound;
        }
        const data = engine.inspectionNames(this.raw);
        if (data === null) {
            return (this.bound = null);
        }
        const declared = engine.inspectionDeclarations(this.raw);
        const byNode = new Map(),
            byName = new Map(),
            uses = new Map();
        for (const d of declared) {
            byName.set(d.name, d);
        }
        for (const use of data) {
            byNode.set(use.node, use);
            const key = use.declaration;
            if (key === null) {
                continue;
            }
            if (!byName.has(key)) {
                byName.set(key, { node: key, name: key, parent: null });
            }
            if (key === use.node) {
                continue;
            }
            if (!uses.has(key)) {
                uses.set(key, []);
            }
            uses.get(key).push(this.handle("name", use.node));
        }
        return (this.bound = { byNode, byName, uses });
    }
}

function wrap(raw) {
    const view = identity();
    owners.set(view, new Revision(raw));
    return view;
}
export function parseFile(path, bytes) {
    return wrap(engine.parseFile(path, bytes));
}
export function inspectProject(project) {
    return wrap(engine.inspectProject(project));
}
export function outcome(view) {
    return owners.get(view)?.result ?? invalid;
}
export function findings(view) {
    return owners.get(view)?.findings ?? invalid;
}
export function files(view) {
    const v = owners.get(view);
    return v ? rows(v.files.map((_, i) => v.handle("file", i))) : invalid;
}

function read(kind, use) {
    return (view, handle, ...args) => {
        const v = owners.get(view);
        const id = v?.ids.get(handle);
        return id?.kind === kind ? use(v, kind === "signature" ? id : id.index, ...args) : invalid;
    };
}

export const fileInfo = read("file", (v, file) => {
    const { root, end, category, ...info } = v.files[file];
    return value(Object.freeze({ ...info, kind: category }));
});
export const sourceText = read("file", (v, file, start, end) => {
    if (!position(start) || !position(end) || start > end || end > v.files[file].length) {
        return invalid;
    }
    return value(engine.inspectionText(v.raw, file).slice(start, end));
});
export const tokens = read("file", (v, file) => {
    const found = engine.inspectionTokens(v.raw, file);
    if (found === null) {
        return unavailable("scan");
    }
    return value(
        rows(found.map(t => Object.freeze({ kind: t.terminal, lineBefore: t.lineBefore, site: v.site(t.site, file) }))),
    );
});
export const rootNode = read("file", (v, file) => value(v.handle("node", v.files[file].root)));

function nodeDetails(v, node) {
    const row = engine.inspectionNode(v.raw, node);
    if (!row) {
        return null;
    }
    return Object.freeze({
        kind: row.grammar.production,
        flags: rows([...row.grammar.flags]),
        site: v.site(row.site, row.file),
        complete: v.files[row.file].complete,
    });
}
export const nodeInfo = read("node", (v, node) => value(nodeDetails(v, node)));
export const children = read("node", (v, node) => {
    const row = engine.inspectionNode(v.raw, node);
    return value(
        rows(
            row.grammar.children
                .toSorted((a, b) => a.node - b.node)
                .map(c =>
                    Object.freeze({
                        role: c.role,
                        ordinal: c.ordinal,
                        node: v.handle("node", c.node),
                    }),
                ),
        ),
    );
});

export const names = read("node", (v, node) => {
    const bound = v.names();
    if (bound === null) {
        return unavailable("binding");
    }
    return value(rows(bound.byNode.has(node) ? [v.handle("name", node)] : []));
});
export const nameInfo = read("name", (v, node) => {
    const { spelling, role, space } = v.names().byNode.get(node);
    return value(
        Object.freeze({ spelling, role, space, node: v.handle("node", node), site: nodeDetails(v, node).site }),
    );
});
export const declaration = read("name", (v, node) =>
    value(v.handle("declaration", v.names().byNode.get(node).declaration)),
);
export const declarationInfo = read("declaration", (v, id) => {
    const bound = v.names();
    const d = bound.byName.get(id);
    if (!d) {
        return unavailable("binding");
    }
    const info = nodeDetails(v, d.node);
    return value(
        Object.freeze({
            kind: info.kind,
            name: bound.byNode.get(d.name)?.spelling ?? null,
            site: info.site,
            node: v.handle("node", d.node),
            parent: v.handle("declaration", d.parent),
            type: v.handle("type", d.type ?? null),
            access: d.restricted ? "private" : "public",
            signatures: rows(d.signature == null ? [] : [v.signature(d.signature, id)]),
        }),
    );
});
export const references = read("declaration", (v, id) => value(rows([...(v.names().uses.get(id) ?? [])])));

export const contexts = read("node", (v, node) => {
    const answers = engine.inspectionContexts(v.raw, node);
    if (answers === null) {
        return unavailable("typing");
    }
    const result = [];
    for (const row of answers) {
        const handle = v.handle("context", row.index);
        const context = v.ids.get(handle);
        if (!context.description) {
            context.description = Object.freeze({
                declaration: v.handle("declaration", row.owner),
                specialized: row.specialized,
                instance: v.handle("instance", row.instance),
                receiver: v.handle("type", row.receiver),
                actuals: rows(row.actuals.map(n => v.handle("type", n))),
            });
        }
        if (!context.nodes) {
            context.nodes = new Map();
        }
        if (!result.includes(handle)) {
            result.push(handle);
        }
        const prior = context.nodes.get(node);
        context.nodes.set(node, { type: row.type, call: row.call ?? prior?.call ?? null });
    }
    return value(rows(result));
});
export const contextInfo = read("context", (v, index) => {
    const info = v.ids.get(v.handle("context", index));
    return value(info.description);
});
function expression(v, node, handle) {
    const context = v.ids.get(handle);
    if (context?.kind !== "context") {
        return null;
    }
    if (!context.nodes.has(node)) {
        const row = engine.inspectionContexts(v.raw, node)?.find(c => c.index === context.index);
        if (row) {
            context.nodes.set(node, row);
        }
    }
    return context.nodes.get(node);
}
export const expressionType = read("node", (v, node, context) => {
    const row = expression(v, node, context);
    return row ? value(v.handle("type", row.type)) : invalid;
});
export const callInfo = read("node", (v, node, context) => {
    const row = expression(v, node, context);
    if (!row) {
        return invalid;
    }
    const call = row.call;
    if (call === null) {
        return value(null);
    }
    return value(
        Object.freeze({
            dispatch: call.dispatch,
            instance: v.handle("instance", call.instance),
            declaration: v.handle("declaration", call.declaration),
            signature: v.signature(call.signature, call.declaration),
            receiver: v.handle("type", call.receiver),
            actuals: rows(call.actuals.map(n => v.handle("type", n))),
        }),
    );
});

export const typeInfo = read("type", (v, id) => {
    const t = engine.inspectionType(v.raw, id);
    if (!t) {
        return unavailable("typing");
    }
    return value(
        Object.freeze({
            kind: t.form,
            head: v.handle("type", t.head),
            declaration: v.handle("declaration", t.declaration),
            parts: rows(t.parts.map(n => v.handle("type", n))),
            signature: t.form === "signature" ? v.signature(id) : null,
        }),
    );
});
export const members = read("type", (v, id) => {
    const t = engine.inspectionType(v.raw, id);
    if (!t) {
        return unavailable("typing");
    }
    return value(
        rows(
            t.members.map(m => {
                const declaration = m.declaration === null ? null : v.names().byName.get(m.declaration);
                return Object.freeze({
                    name: m.name,
                    kind: declaration ? nodeDetails(v, declaration.node).kind : "Field",
                    declaration: v.handle("declaration", m.declaration),
                    access: declaration?.restricted ? "private" : "public",
                    type: v.handle("type", m.type ?? declaration?.type ?? null),
                    signatures: rows(
                        declaration?.signature == null ? [] : [v.signature(declaration.signature, m.declaration)],
                    ),
                });
            }),
        ),
    );
});

function parameter(v, node) {
    const grammar = engine.inspectionNode(v.raw, node).grammar;
    const id = grammar.children.find(child => child.role === "name")?.node;
    const name = v.names().byNode.get(id)?.spelling ?? null;
    return { node: v.handle("node", node), name };
}

export const signatureInfo = read("signature", (v, signature) => {
    const t = engine.inspectionType(v.raw, signature.type);
    if (!t || t.form !== "signature") {
        return unavailable("typing");
    }
    const declaration = signature.declaration === null ? null : v.names().byName.get(signature.declaration);
    const inputs = t.parts.map((n, i) => {
        const node = declaration?.inputs?.[i];
        const written = node == null ? { node: null, name: null } : parameter(v, node);
        return Object.freeze({
            ...written,
            type: v.handle("type", n),
            mode: t.modes[i],
            rest: declaration?.rest === i,
        });
    });
    const parameters = (declaration?.parameters ?? []).map(node => {
        const fields = engine.inspectionNode(v.raw, node).grammar.children;
        const bounds = fields.filter(c => c.role === "bounds").map(c => v.handle("node", c.node));
        return Object.freeze({ ...parameter(v, node), bounds: rows(bounds) });
    });
    const origins = t.origins.map(origin => Object.freeze({ ...origin, path: rows([...origin.path]) }));
    return value(
        Object.freeze({
            declaration: v.handle("declaration", signature.declaration),
            receiver: declaration?.receiver ?? null,
            parameters: rows(parameters),
            inputs: rows(inputs),
            result: v.handle("type", t.result),
            resultAccess: t.resultAccess,
            origins: rows(origins),
        }),
    );
});
function print(v, id) {
    const t = engine.inspectionType(v.raw, id);
    return t ? value(t.text) : unavailable("typing");
}
export const printType = read("type", print);
export const printSignature = read("signature", (v, signature) => print(v, signature.type));

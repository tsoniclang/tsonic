import { execFileSync } from "node:child_process";
import { dirname, join, relative, resolve } from "node:path";
import { checkEntry } from "./compare.mjs";
import { describe, issue, problem, shape } from "./contract.mjs";
import { assertSkeleton, fn, markdown, sourceFiles, sourceTree } from "./tree.mjs";
import { models, snapshot } from "./verify.mjs";
import { newTexts, policy } from "./policy.mjs";

function git(args, input) {
    return execFileSync("git", args, { input, maxBuffer: 128 * 1024 * 1024, timeout: 30000 });
}

// Read blobs by object id. No checkout, working tree fallback, line-ending conversion or per-file processes.
function blobs(ref, paths, cache) {
    const output = git(["ls-tree", "-rz", ref, "--", ...paths]).toString();
    const files = new Map();
    const missing = new Set();
    for (const row of output.split("\0")) {
        if (!row) {
            continue;
        }
        const split = row.indexOf("\t");
        const [, kind, id] = row.slice(0, split).split(" ");
        if (kind !== "blob") {
            continue;
        }
        const file = row.slice(split + 1);
        if (file.endsWith(".ts") || markdown(file)) {
            files.set(file, id);
            if (!cache.has(id)) {
                missing.add(id);
            }
        }
    }
    if (missing.size) {
        const data = git(["cat-file", "--batch"], [...missing].join("\n") + "\n");
        let start = 0;
        for (const id of missing) {
            const end = data.indexOf(10, start);
            const [key, type, size] = data.toString("utf8", start, end).split(" ");
            if (key !== id || type !== "blob" || !Number.isInteger(Number(size))) {
                throw Error("Missing Git blob " + id);
            }
            start = end + 1;
            cache.set(id, data.toString("utf8", start, start + Number(size)));
            start += Number(size) + 1;
        }
    }
    return new Map([...files].map(([name, id]) => [name, cache.get(id)]));
}

function reader(components) {
    const cache = new Map();
    const local = path => {
        const name = relative(process.cwd(), resolve(path));
        if (!name || name.startsWith("..")) {
            throw Error("Commit paths must be under the working directory");
        }
        return name;
    };
    const paths = components.map(c => {
        const { root, folders } = sourceTree(c.source);
        const design = local(c.design);
        const sourceRoot = folders[0] ? dirname(local(join(root, folders[0]))) : local(root);
        return {
            name: c.name,
            dependency: c.dependency,
            repository: c.repository,
            source: { root: sourceRoot, folders },
            design,
            root: dirname(design),
        };
    });
    return (ref, required = false) => {
        const files = blobs(
            ref,
            paths.flatMap(c => [
                c.design,
                ...c.source.folders.map(folder => join(c.source.root, folder)),
                join(c.root, "HLD.md"),
                join(c.root, "hld"),
            ]),
            cache,
        );
        function select(path, accepts = file => file.endsWith(".ts")) {
            const prefix = path === "." ? "" : path + "/";
            return new Map(
                [...files]
                    .filter(([file]) => file.startsWith(prefix) && accepts(file.slice(prefix.length)))
                    .map(([file, text]) => [file.slice(prefix.length), text]),
            );
        }
        function source(path) {
            const found = select(path);
            if (required && !found.size) {
                throw Error(path + " contains no TypeScript files at " + ref);
            }
            return found;
        }
        return paths.map(c => ({
            name: c.name,
            dependency: c.dependency,
            repository: c.repository,
            grouped: c.source.folders[0] !== "",
            design: select(c.design),
            source: sourceFiles(c.source, source),
            hld: select(c.root, name => name === "HLD.md" || (/^hld\/[^/]+$/.test(name) && markdown(name))),
            prose: select(c.design, markdown),
        }));
    };
}

function entries(model, file) {
    const unit = model.parsed.get(file);
    return unit ? describe(unit).entries : new Map();
}
const notes = entry => entry?.notes.map(c => c.text).join("\n");
function fingerprint(entry, model) {
    if (!entry) {
        return undefined;
    }
    return JSON.stringify([
        shape(entry.node, model.checker),
        entry.attrs.map(n => shape(n, model.checker)),
        entry.node.body?.getText(),
        entry.kept.map(c => c.raw),
    ]);
}

function contract(next, parents, file) {
    const out = [],
        current = entries(next.source, file),
        text = entries(next.design, file);
    const previous = parents.map(p => ({ ...p, code: entries(p.source, file), text: entries(p.design, file) }));
    if (
        !previous.some(
            p =>
                p.source.parsed.has(file) === next.source.parsed.has(file) ||
                p.design.parsed.has(file) === next.source.parsed.has(file),
        )
    ) {
        out.push(issue(10, file, "<file>", "file change has no preceding design"));
    }
    const ids = new Set([...current.keys(), ...previous.flatMap(p => [...p.code.keys()])]);
    for (const id of ids) {
        const after = current.get(id);
        const value = fingerprint(after, next.source);
        if (previous.some(p => fingerprint(p.code.get(id), p.source) === value)) {
            continue;
        }
        const errors = previous.map(p => checkEntry(p.text.get(id), after, p.design, next.source));
        if (errors.every(Boolean)) {
            out.push({ ...errors[0], rule: 10, problem: "no preceding design for change: " + errors[0].problem });
        } else if (
            after &&
            fn(after.node) &&
            after.node.body &&
            previous.some(p => {
                const before = p.code.get(id);
                return (
                    before?.node.body &&
                    before.node.body.getText() !== after.node.body.getText() &&
                    shape(before.node, p.source.checker) === shape(after.node, next.source.checker) &&
                    notes(p.text.get(id)) === notes(text.get(id))
                );
            })
        ) {
            out.push({ ...problem(10, after, "body changed with unchanged design text"), hint: true });
        }
    }
    return out;
}

// Check the actual result of a merge per declaration. A result identical to either parent is inherited.
export function changes(next, parents) {
    const findings = [];
    const prior = parents.map(parent =>
        policy(
            next.map((c, i) => ({ ...parent[i], source: c.source })),
            true,
        ),
    );
    for (const [i, component] of next.entries()) {
        if (component.dependency) {
            continue;
        }
        const before = parents.map(p => p[i]);
        for (const f of newTexts(component, before)) {
            findings.push({ ...f, component: component.name });
        }
        const paths = new Set([...component.source.parsed.keys(), ...before.flatMap(p => [...p.source.parsed.keys()])]);
        const changed = new Set();
        for (const file of paths) {
            const value = component.source.parsed.get(file)?.text;
            if (before.some(p => p.source.parsed.get(file)?.text === value)) {
                continue;
            }
            changed.add(file);
            for (const f of contract(component, before, file)) {
                findings.push({ ...f, component: component.name });
            }
        }
        const policies = prior.map(r =>
            r.get(component.name).findings.filter(f => changed.has(f.file) && [8, 9].includes(f.rule)),
        );
        for (const f of policies[0] ?? []) {
            if (policies.every(fs => fs.some(x => x.file === f.file && x.problem === f.problem))) {
                findings.push({
                    ...f,
                    rule: 10,
                    component: component.name,
                    problem: "no preceding permission: " + f.problem,
                });
            }
        }
    }
    return findings;
}

function unchanged(now, old) {
    return now.every(
        (c, i) =>
            c.design.size === old[i].design.size &&
            [...c.design].every(([file, text]) => old[i].design.get(file) === text) &&
            c.source.size === old[i].source.size &&
            [...c.source].every(([file, text]) => old[i].source.get(file) === text),
    );
}

export async function history(components, range, moving) {
    const tokens = range.split("..");
    if (tokens.length !== 2 || tokens.some(t => !t || t.startsWith("."))) {
        throw Error("Expected BASE..HEAD");
    }
    const [base, head] = tokens.map(t =>
        git(["rev-parse", "--verify", "--end-of-options", t + "^{commit}"])
            .toString()
            .trim(),
    );
    const log = git(["rev-list", "--reverse", "--topo-order", "--parents", base + ".." + head])
        .toString()
        .trim();
    const get = reader(components),
        findings = [];
    for (const row of log.split("\n").filter(Boolean)) {
        const [hash, ...parents] = row.split(" ");
        const now = get(hash);
        const previous = parents.length
            ? parents.map(get)
            : [components.map(c => ({ name: c.name, source: new Map(), design: new Map() }))];
        if (previous.some(p => unchanged(now, p))) {
            continue;
        }
        for (const f of changes(models(now), previous.map(models))) {
            findings.push({ ...f, commit: hash.slice(0, 12) });
        }
    }
    const final = get(head, true);
    for (const c of final) {
        assertSkeleton(c.name + "/lld", c.prose.keys());
        if ((!c.design.size && !(c.dependency && c.name === "command")) || !c.source.size) {
            throw Error(c.name + " missing source or design at " + head);
        }
    }
    // An earlier design may lead the implementation at the end of the range.
    const checked = await snapshot(models(final), moving, false);
    return { findings: [...findings, ...checked.findings] };
}

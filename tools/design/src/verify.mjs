import { existsSync, readdirSync, readFileSync } from "node:fs";
import { basename, dirname, join, resolve } from "node:path";
import { checkDesignDirectory, files, markdown, sourceFiles, sourceTree, tree } from "./tree.mjs";
import { compareTrees, sourceMarkers } from "./compare.mjs";
import { interfaceFiles } from "./generate.mjs";
import { compile } from "./compile.mjs";
import { exportHints } from "./exports.mjs";
import { policy } from "./policy.mjs";

// Only the repository's grouped writers have these two sibling components.
// Explicit component paths stay authoritative, including in small test trees.
export function dependencies(components) {
    const roots = new Set();
    for (const c of components) {
        const { root, folders } = sourceTree(c.source);
        if (!folders[0] || !["js", "csharp", "mojo", "rust"].includes(c.name)) {
            continue;
        }
        const folder = resolve(root);
        if (basename(folder) === c.name && basename(dirname(folder)) === "compilers") {
            roots.add(dirname(dirname(folder)));
        }
    }
    if (!roots.size) {
        return components;
    }
    if (roots.size !== 1) {
        throw Error("Check writers from one repository at a time");
    }
    const [repository] = roots;
    const result = components.map(c => ({ ...c, repository }));
    for (const [name, location] of [
        ["shared", "compilers/shared"],
        ["command", "cli/command"],
    ]) {
        if (result.some(c => c.name === name)) {
            continue;
        }
        result.push({
            name,
            repository,
            dependency: true,
            source: join(repository, location, "src"),
            design: join(repository, location, "design/lld"),
        });
    }
    return result;
}

export function read({ name, source, design, dependency, repository }) {
    checkDesignDirectory(design);
    const input = sourceTree(source);
    const root = dirname(design),
        folder = join(root, "hld");
    const hld = new Map();
    if (existsSync(join(root, "HLD.md"))) {
        hld.set("HLD.md", readFileSync(join(root, "HLD.md"), "utf8"));
    }
    if (existsSync(folder)) {
        for (const name of readdirSync(folder).filter(markdown).sort()) {
            hld.set("hld/" + name, readFileSync(join(folder, name), "utf8"));
        }
    }
    return {
        name,
        dependency,
        repository,
        location: input.root,
        grouped: input.folders[0] !== "",
        source: sourceFiles(input),
        design: dependency && name === "command" && !existsSync(design) ? new Map() : files(design),
        hld,
    };
}

export function models(inputs) {
    inputs = inputs.map(c =>
        c.dependency && c.name === "command" && !c.design.size && c.source.size
            ? { ...c, design: interfaceFiles(c.source) }
            : c,
    );
    const shared = inputs.find(c => c.name === "shared");
    const command = inputs.find(c => c.name === "command");
    return inputs.map(c => {
        const model = key =>
            tree(c[key], c === shared ? undefined : shared?.[key], c === command ? undefined : command?.[key], c.name);
        return { ...c, source: model("source"), design: model("design") };
    });
}

export async function snapshot(components, moving, compare = true) {
    const findings = [];
    const policies = policy(components, moving);
    for (const component of components) {
        if (component.dependency) {
            continue;
        }
        const { name, source, design } = component;
        const checks = policies.get(name);
        const errors = [...(compare ? compareTrees(design, source) : sourceMarkers(source)), ...checks.findings];
        if (compare) {
            errors.push(...exportHints(component));
        }
        for (const f of errors) {
            findings.push({ ...f, component: name });
        }
    }
    findings.push(...(await compile(components)));
    return { findings };
}

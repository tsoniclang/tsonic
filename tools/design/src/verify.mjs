import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { checkDesignDirectory, files, markdown, sourceFiles, sourceTree, tree } from "./tree.mjs";
import { compareTrees, sourceMarkers } from "./compare.mjs";
import { compile } from "./compile.mjs";
import { exportHints } from "./exports.mjs";
import { policy } from "./policy.mjs";

export function read({ name, source, design }) {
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
        location: input.root,
        grouped: input.folders[0] !== "",
        source: sourceFiles(input),
        design: files(design),
        hld,
    };
}

export function models(inputs) {
    const shared = inputs.find(c => c.name === "shared");
    const command = inputs.find(c => c.name === "command");
    return inputs.map(c => {
        const model = key =>
            tree(c[key], c === shared ? undefined : shared?.[key], c === command ? undefined : command?.[key]);
        return { ...c, source: model("source"), design: model("design") };
    });
}

export async function snapshot(components, moving, compare = true) {
    const findings = [];
    const policies = policy(components, moving);
    for (const component of components) {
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

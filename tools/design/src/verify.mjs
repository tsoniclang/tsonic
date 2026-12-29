import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { files, tree } from "./tree.mjs";
import { compareTrees } from "./compare.mjs";
import { compile } from "./compile.mjs";
import { policy } from "./policy.mjs";

export function read({ name, source, design }) {
    const path = join(dirname(design), "HLD.md");
    return {
        name,
        source: files(source),
        design: files(design),
        hld: existsSync(path) ? readFileSync(path, "utf8") : undefined,
    };
}

export function models(inputs) {
    const shared = inputs.find(c => c.name === "shared");
    return inputs.map(c => {
        const other = c === shared ? undefined : shared;
        return { ...c, source: tree(c.source, other?.source), design: tree(c.design, other?.design) };
    });
}

export async function snapshot(components, moving, compare = true) {
    const findings = [],
        counts = [];
    const policies = policy(components, moving);
    for (const { name, source, design } of components) {
        const checks = policies.get(name);
        const errors = compare ? [...compareTrees(design, source), ...checks.findings] : checks.findings;
        for (const f of errors) {
            findings.push({ ...f, component: name });
        }
        for (const [file, count] of checks.counts) {
            counts.push({ component: name, file, count });
        }
    }
    findings.push(...(await compile(components)));
    return { findings, counts };
}

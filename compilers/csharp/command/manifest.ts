import { targetFramework, referenceVersion, sdkVersion } from "../reader/packages/sdk";
import { assemblyInstance } from "../src/layout/platform";
import type { References } from "./describe";
import { content } from "../reader/packages/digest";
import { listed, quoted } from "@command/output/json";
import type { CSharpProject } from "../src/project/emission";

export function manifestText(project: CSharpProject, refs: References, program: string): string {
    let paths: string[] = [];
    for (const file of project.files) {
        paths.push(quoted(file.path));
    }
    if (!refs.sources.raw.usings.isEmpty()) {
        paths.push(quoted("generated/RawUsings.cs"));
    }
    for (const name of project.runtime) {
        paths.push(quoted("runtime/" + name));
    }
    let entries: string[] = [];
    for (const row of project.exports) {
        entries.push(
            `{"instance":${quoted(row.instance)},"module":${quoted(row.module)},"name":${quoted(row.name)},"type":${quoted(row.owner)},"method":${quoted(row.method)},"executor":${row.executor.isEmpty() ? "null" : quoted(row.executor)},"waits":${row.waits},"fails":${row.fails}}`,
        );
    }
    let types: string[] = [];
    for (const type of project.types) {
        let aliases: string[] = [];
        let parts: string[] = [];
        for (const alias of type.aliases) {
            aliases.push(
                `{"instance":${quoted(alias.root.instance)},"module":${quoted(alias.root.module)},"name":${quoted(alias.name)}}`,
            );
        }
        for (const part of type.parts) {
            parts.push(quoted(part));
        }
        const source = type.source;
        const origin =
            source === null
                ? "null"
                : `{"instance":${quoted(type.instance)},"source":${quoted(source)},"start":${type.start}}`;
        types.push(
            `{"name":${quoted(type.name)},"type":${quoted(type.qualified)},"kind":${quoted(type.category)},"parts":${listed(parts)},"origin":${origin},"aliases":${listed(aliases)},"collided":${type.collided}}`,
        );
    }
    let packages: string[] = [];
    for (const item of refs.providers.identities) {
        packages.push(`{"id":${quoted(item.key)},"digest":${quoted(item.value)}}`);
    }
    for (const module of refs.modules) {
        const id = assemblyInstance + "/" + module.module;
        const digest = content(module.content.toBytes());
        packages.push(`{"id":${quoted(id)},"digest":${quoted(digest)}}`);
    }
    const sdk = refs.providers.sdk;
    if (sdk === null) {
        throw new Error("Missing SDK evaluation");
    }
    return `{
  "target": "csharp",
  "program": ${quoted(program)},
  "profile": ${quoted(targetFramework)},
  "start": ${entries.len() === 0 ? quoted("generated/Start.cs") : "null"},
  "types": ${listed(types)},
  "exports": ${listed(entries)},
  "framework": { "target": ${quoted(targetFramework)}, "sdk": ${quoted(sdkVersion)}, "referencePack": ${quoted(referenceVersion)} },
  "runtimeId": ${quoted(sdk.runtimeId)},
  "references": ${listed(refs.images)},
  "files": ${listed(paths)},
  "packages": ${listed(packages)}
}
`;
}

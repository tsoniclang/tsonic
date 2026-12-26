import { targetFramework, referenceVersion, sdkVersion } from "../libraries/packages/sdk";
import { assemblyInstance } from "../src/layout/platform";
import type { References } from "./describe";
import { content } from "../libraries/packages/digest";
import { listed, quoted } from "@command/output/json";
import type { CSharpProject } from "../src/project/emission";

export function manifestText(project: CSharpProject, refs: References, program: string): string {
    let paths: string[] = [];
    for (const file of project.files) paths.add(quoted(file.path));
    for (const name of project.runtime) paths.add(quoted("runtime/" + name));
    let entries: string[] = [];
    for (const row of project.exports) {
        entries.add(`{"module":${quoted(row.module)},"name":${quoted(row.name)},"type":${quoted(row.owner)},"method":${quoted(row.method)},"waits":${row.waits},"fails":${row.fails}}`);
    }
    let packages: string[] = [];
    for (const item of refs.providers.identities) {
        packages.add(`{"id":${quoted(item.key)},"digest":${quoted(item.value)}}`);
    }
    for (const module of refs.modules) {
        const id = assemblyInstance + "/" + module.module;
        const digest = content(module.content.toBytes());
        packages.add(`{"id":${quoted(id)},"digest":${quoted(digest)}}`);
    }
    const host = project.host;
    return `{
  "target": "csharp",
  "program": ${quoted(program)},
  "profile": ${quoted(targetFramework)},
  "start": ${entries.count === 0 ? quoted("generated/Start.cs") : "null"},
  "host": ${host === null ? "null" : quoted(host)},
  "exports": ${listed(entries)},
  "framework": { "target": ${quoted(targetFramework)}, "sdk": ${quoted(sdkVersion)}, "referencePack": ${quoted(referenceVersion)} },
  "files": ${listed(paths)},
  "packages": ${listed(packages)}
}
`;
}

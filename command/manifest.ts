import { listed, quoted } from "@command/output/json";
import type { CSharpProject } from "../src/project/emission";

export function manifestText(project: CSharpProject, program: string): string {
    let paths: string[] = [];
    for (const file of project.files) paths.add(quoted(file.path));
    for (const name of project.runtime) paths.add(quoted("runtime/" + name));
    let entries: string[] = [];
    for (const row of project.exports) {
        entries.add(`{"module":${quoted(row.module)},"name":${quoted(row.name)},"type":${quoted(row.owner)},"method":${quoted(row.name)},"waits":${row.waits},"fails":${row.fails}}`);
    }
    const host = project.host;
    return `{
  "target": "csharp",
  "program": ${quoted(program)},
  "profile": "net11.0",
  "start": ${entries.count === 0 ? quoted("generated/Start.cs") : "null"},
  "host": ${host === null ? "null" : quoted(host)},
  "exports": ${listed(entries)},
  "framework": { "target": "net11.0" },
  "files": ${listed(paths)},
  "packages": [],
  "kernels": []
}
`;
}

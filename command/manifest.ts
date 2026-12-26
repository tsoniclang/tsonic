import { listed, quoted } from "@command/output/json";
import type { CSharpProject } from "../src/project/emission";

export function manifestText(project: CSharpProject, program: string): string {
    let paths: string[] = [];
    for (const file of project.files) paths.add(quoted(file.path));
    for (const name of project.runtime) paths.add(quoted("runtime/" + name));
    return `{
  "target": "csharp",
  "program": ${quoted(program)},
  "profile": "net11.0",
  "start": "generated/Start.cs",
  "exports": [],
  "framework": { "target": "net11.0" },
  "assembly": "Tsonic.Program",
  "files": ${listed(paths)},
  "packages": [],
  "kernels": []
}
`;
}

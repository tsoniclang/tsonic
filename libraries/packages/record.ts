import { assets } from "./assets";
import { framework, targetFramework } from "./sdk";
export class Inputs {
    files: string[];
    runtime: string[];
    projects: Set<string>;
    readonly manifest: string;
    readonly trusted: uint32;
    constructor(home: string, project: string) {
        this.files = framework(home);
        this.trusted = this.files.count;
        this.runtime = [];
        this.projects = new Set<string>();
        const rows = assets(project, targetFramework);
        this.manifest = rows[0];
        for (let i: uint32 = 1; i < rows.count; i += 3) {
            const path = rows[i + 2];
            if (rows[i] === "project") { this.projects.add(path); }
            if (rows[i] === "compile") { this.files.add(path); }
            if (rows[i] === "runtime") { this.runtime.add(path); }
        }
    }
    missing(path: string): string {
        if (this.projects.has(path)) { return ""; }
        return "Run dotnet add reference '" + path.replaceAll("'", "'\\''") + "' and dotnet restore";
    }
}

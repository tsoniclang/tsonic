import { holds, within } from "@command/settings/paths";
import { jsonOf } from "@command/package/metadata";
import type { Output } from "@command/output/output";
import { readFileSync, realpathSync } from "node:fs";
import { join } from "node:path";
import { content } from "../libraries/packages/digest";
import { Inputs } from "../libraries/packages/record";
import { Native } from "../libraries/native";
import { projectsAt } from "./setup";

// Installed folders are supplied by the shared package reader. Do not
// resolve npm names a second time or guess the package from its directory.
export class Providers {
    roots: string[];
    private paths: Set<string>;
    private projects: Set<string>;
    private restored: Inputs | null;
    sources: Native;
    identities: Map<string, string>;

    constructor() {
        this.roots = [];
        this.paths = new Set<string>();
        this.projects = new Set<string>();
        this.restored = null;
        this.sources = new Native();
        this.identities = new Map<string, string>();
    }

    record(this: mut<Providers>, inputs: owned<Inputs>): void {
        this.restored = move(inputs);
    }

    private owner(path: string): string {
        let best = "";
        for (const folder of this.roots) {
            if (holds(folder, path) && holds(best, folder)) best = folder;
        }
        if (best.isEmpty) throw new Error("No installed package owns " + path);
        return best;
    }

    private check(this: mut<Providers>, app: string, project: string, output: mut<Output>): void {
        if (this.restored === null) {
            const found = projectsAt(app);
            if (found.count !== 1) throw new Error("Expected one SDK project in " + app);
            this.restored = new Inputs("", found[0], "net11.0");
        }
        const inputs: borrow<Inputs | null> = this.restored;
        if (inputs === null) throw new Error("Missing assets");
        output.uses(inputs.manifest);
        this.sources.provider(inputs, project);
    }

    use(this: mut<Providers>, app: string, path: string, output: mut<Output>): void {
        const file = realpathSync(path);
        if (!this.paths.add(file)) return;
        const folder = this.owner(file);
        const projects = projectsAt(folder);
        if (projects.count !== 1) throw new Error("Expected one provider .csproj in " + folder);
        const project = realpathSync(projects[0]);
        const manifest = join(folder, "package.json");
        const packageInfo = jsonOf(readFileSync(manifest, "utf8"));
        const name = packageInfo.text("name") + "@" + packageInfo.text("version");
        if (this.projects.add(project)) {
            this.check(app, project, output);
            output.uses(manifest);
            output.uses(project);
            this.remember(name + "/" + within(folder, project), project);
        }
        this.remember(name + "/" + within(folder, file), file);
    }

    private remember(this: mut<Providers>, key: string, file: string): void {
        const hash = content(readFileSync(file));
        if (this.identities.has(key) && this.identities[key] !== hash) throw new Error("Conflicting provider inputs for " + key);
        this.identities.set(key, hash);
    }
}

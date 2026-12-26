// The direct npm dependencies of the requesting package on every target.
// Design: part 13 section 6.
import { existsSync, readFileSync, realpathSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { cwd } from "node:process";
import { Installed } from "../target";
import { jsonOf, ObjectValue } from "./metadata";

function installedAt(name: string, folder: string): string | null {
    let at = folder;
    while (true) {
        const path = join(at, "node_modules", name);
        if (existsSync(path)) return realpathSync(path);
        const parent = dirname(at);
        if (parent === at) return null;
        at = parent;
    }
}

function dependencies(found: mut<Map<string, string>>, group: ObjectValue | null, folder: string, application: string): void {
    if (group === null) return;
    for (const name of group.names()) {
        const path = installedAt(name, folder);
        if (path === null) continue;
        const file = jsonOf(readFileSync(join(path, "package.json"), "utf8"));
        const place = relative(application, path).replaceAll("\\", "/");
        const key = file.text("name") + "@" + file.text("version");
        found.set(place.isEmpty ? key : key + ":" + place, path);
    }
}

export function installed(folder: string, own: boolean): Installed[] {
    const application = cwd();
    const path = join(folder, "package.json");
    if (!existsSync(path)) return [];
    const file = jsonOf(readFileSync(path, "utf8"));
    let found = new Map<string, string>();
    dependencies(found, file.object("dependencies"), folder, application);
    dependencies(found, file.object("optionalDependencies"), folder, application);
    dependencies(found, file.object("peerDependencies"), folder, application);
    if (own) dependencies(found, file.object("devDependencies"), folder, application);
    let result: Installed[] = [];
    for (const pair of found) result.add(new Installed(pair.key, pair.value));
    return move(result);
}

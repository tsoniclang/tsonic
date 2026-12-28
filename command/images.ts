import { isFile } from "@command/package/sources";
import { holds } from "@command/settings/paths";
import type { Plan } from "@command/project/plan";
import type { Output } from "@command/output/output";
import type { ForeignLink } from "@source/external";
import { dirname, join } from "node:path";
import { realpathSync } from "node:fs";
import { platform } from "node:process";
import { content } from "../libraries/packages/digest";

function root(plan: Plan, instance: string): string {
    if (instance === "project") return realpathSync(plan.folder);
    let path = plan.nativeFolder(instance);
    while (!isFile(join(path, "package.json"))) {
        const parent = dirname(path);
        if (parent === path) throw new Error("Cannot locate the package of " + instance);
        path = parent;
    }
    return realpathSync(path);
}

function confined(folder: string, relative: string): string {
    const file = join(folder, relative);
    if (!isFile(file)) throw new Error("Missing library " + file);
    const path = realpathSync(file);
    if (!holds(folder, path)) throw new Error("Library outside the declaring package " + file);
    return path;
}

// The producer builds both artifacts. Keep the temporary naming convention here.
export function image(plan: Plan, instance: string, link: ForeignLink, seen: mut<Set<string>>, output: mut<Output>): string {
    const system = platform();
    const archive = system === "linux" ? link.linux : system === "darwin" ? link.macos : null;
    if (archive === null || !archive.endsWith(".a")) throw new Error("Missing archive for " + system);
    const suffix = system === "linux" ? ".so" : ".dylib";
    const end = archive.findLast(".a");
    if (end === null) throw new Error("Missing archive extension");
    const file = archive.slice(archive.start, end) + suffix;
    const name = "libts_" + content((instance + "\n" + archive).toBytes()) + suffix;
    if (seen.add(name)) {
        const folder = root(plan, instance);
        output.uses(confined(folder, archive));
        output.copy("native/" + name, confined(folder, file));
    }
    return name;
}

export function imageTargets(images: Map<uint32, string>, output: mut<Output>): void {
    let seen = new Set<string>();
    let rows: string[] = ["<Project>", "  <ItemGroup>"];
    for (const row of images) {
        const name = row.value;
        if (!seen.add(name)) continue;
        rows.add(`    <Content Include="$(MSBuildThisFileDirectory)native/${name}" Link="${name}" CopyToOutputDirectory="PreserveNewest" CopyToPublishDirectory="PreserveNewest" />`);
    }
    rows.add("  </ItemGroup>");
    rows.add("</Project>");
    output.text("Tsonic.targets", rows.join("\n") + "\n");
}

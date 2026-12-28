import { rawTarget } from "./raw";
import { isFile } from "@command/package/sources";
import type { Output } from "@command/output/output";
import type { ForeignLink } from "@source/external";
import { realpathSync } from "node:fs";
import { arch, platform } from "node:process";
import { content } from "../libraries/packages/digest";

function targetSystem(): string {
    if (platform() === "linux" && arch() === "x64") return "linux";
    if (platform() === "darwin" && arch() === "arm64") return "macos";
    throw new Error("Native images require Linux x64 or macOS arm64");
}

// The producer builds both artifacts. Keep the companion convention here.
export function image(instance: string, link: ForeignLink, seen: mut<Map<string, string>>, output: mut<Output>): string | null {
    const system = targetSystem();
    const archive = output.archive(instance, link.archive, system, link.symbol);
    if (archive === null) return null;
    if (seen.has(archive)) return seen[archive];
    const suffix = system === "linux" ? ".so" : ".dylib";
    const end = archive.findLast(".a");
    if (end === null || !archive.endsWith(".a")) throw new Error("Expected an archive ending in .a");
    const file = archive.slice(archive.start, end) + suffix;
    if (!isFile(file) || realpathSync(file) !== file) throw new Error("Missing regular companion image " + file);
    const name = "libts_" + content((instance + "\n" + link.archive).toBytes()) + suffix;
    output.copy("native/" + name, file);
    seen.set(archive, name);
    return name;
}

export function imageTargets(images: Map<uint32, string>, digest: string | null, output: mut<Output>): void {
    let seen = new Set<string>();
    let rows: string[] = ["<Project>", "  <ItemGroup>"];
    for (const row of images) {
        const name = row.value;
        if (!seen.add(name)) continue;
        rows.add(`    <Content Include="$(MSBuildThisFileDirectory)native/${name}" Link="${name}" CopyToOutputDirectory="PreserveNewest" CopyToPublishDirectory="PreserveNewest" />`);
    }
    rows.add("  </ItemGroup>");
    if (digest !== null) rawTarget(rows, digest);
    rows.add("</Project>");
    output.text("Tsonic.targets", rows.join("\n") + "\n");
}

import type { Sources } from "./source";
import { relative } from "node:path";
import { rawTarget, projectPath } from "./raw";
import { isFile } from "@command/package/sources";
import type { Output } from "@command/output/output";
import type { ForeignLink } from "@source/external";
import { realpathSync } from "node:fs";
import { arch, platform } from "node:process";
import { content } from "../reader/packages/digest";

function targetSystem(): string {
    if (platform() === "linux" && arch() === "x64") {
        return "linux";
    }
    if (platform() === "darwin" && arch() === "arm64") {
        return "macos";
    }
    throw new Error("Native images require Linux x64 or macOS arm64");
}

// The producer builds both artifacts. Keep the companion convention here.
export function image(
    instance: string,
    link: ForeignLink,
    seen: mut<Map<string, string>>,
    output: mut<Output>,
): string | null {
    const system = targetSystem();
    const archive = output.archive(instance, link.archive, system, link.symbol);
    if (archive === null) {
        return null;
    }
    if (seen.containsKey(archive)) {
        return seen[archive];
    }
    const suffix = system === "linux" ? ".so" : ".dylib";
    const end = archive.findLast(".a");
    if (end === null || !archive.endsWith(".a")) {
        throw new Error("Expected an archive ending in .a");
    }
    const file = archive.slice(archive.start(), end) + suffix;
    if (!isFile(file) || realpathSync(file) !== file) {
        throw new Error("Missing regular companion image " + file);
    }
    const name = "libts_" + content((instance + "\n" + link.archive).toBytes()) + suffix;
    output.copy("native/" + name, file);
    seen.set(archive, name);
    return name;
}

export function imageTargets(
    images: Map<uint32, string>,
    digest: string | null,
    sources: Sources,
    folder: string,
    project: string,
): string {
    let seen = new Set<string>();
    const file = projectPath(relative(folder, project));
    const owner = "$([MSBuild]::NormalizePath(\u0060$(MSBuildThisFileDirectory)" + file + "\u0060))";
    const condition = `Condition="'$(MSBuildProjectFullPath)' == '${owner}'"`;
    let rows: string[] = ["<Project>"];
    if (sources.preserveNames) {
        rows.push(`  <PropertyGroup ${condition}>`);
        rows.push("    <NoWarn>$(NoWarn);CS8981</NoWarn>");
        rows.push("  </PropertyGroup>");
    }
    if (images.len() !== 0 || sources.extra.len() !== 0) {
        rows.push(`  <ItemGroup ${condition}>`);
    }
    for (const row of images) {
        const name = row.value;
        if (!seen.insert(name)) {
            continue;
        }
        rows.push(
            `    <Content Include="$(MSBuildThisFileDirectory)native/${name}" Link="${name}" CopyToOutputDirectory="PreserveNewest" CopyToPublishDirectory="PreserveNewest" />`,
        );
    }
    for (const source of sources.extra) {
        const path = projectPath(relative(folder, source));
        rows.push(`    <Compile Include="$(MSBuildThisFileDirectory)${path}" />`);
    }
    if (images.len() !== 0 || sources.extra.len() !== 0) {
        rows.push("  </ItemGroup>");
    }
    if (digest !== null || sources.raw.files.len() !== 0) {
        rawTarget(rows, digest, sources.raw, folder, condition);
    }
    rows.push("</Project>");
    return rows.join("\n") + "\n";
}

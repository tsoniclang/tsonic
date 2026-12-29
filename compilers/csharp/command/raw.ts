import { relative } from "node:path";
import type { CSharpProject } from "../src/project/emission";
import { content } from "../reader/packages/digest";

export function rawDigest(project: CSharpProject): string | null {
    for (const file of project.files) {
        if (file.path === "generated/RawStorage.cs") {
            return content(file.text.toBytes());
        }
    }
    return null;
}

export function projectPath(path: string): string {
    let result = path
        .replaceAll("%", "%25")
        .replaceAll("$", "%24")
        .replaceAll("@", "%40")
        .replaceAll(";", "%3B")
        .replaceAll("?", "%3F")
        .replaceAll("*", "%2A")
        .replaceAll("'", "%27")
        .replaceAll("\u0060", "%60");
    return result.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");
}

export class RawSources {
    files: Map<string, string>;
    references: string[];

    constructor() {
        this.files = new Map<string, string>();
        this.references = [];
    }

    add(this: mut<RawSources>, path: string, digest: string): void {
        if (digest.toBytes().count !== 64 || this.files.has(path)) {
            throw new Error("Invalid raw input receipt");
        }
        for (const c of digest.toBytes()) {
            if (!((c >= 48 && c <= 57) || (c >= 97 && c <= 102))) {
                throw new Error("Invalid raw input digest");
            }
        }
        this.files.set(path, digest);
    }

    identity(): string {
        let hashes: string[] = [];
        for (const file of this.files) {
            hashes.add(file.value);
        }
        return content(hashes.join("\n").toBytes());
    }
}

function input(rows: mut<string[]>, path: string, digest: string): void {
    rows.add(`    <_TsonicUnit Include="$(MSBuildThisFileDirectory)${path}" Expected="${digest}" />`);
}

// Only the imported files classified by the inspector may join the
// generated unit. Validate its inputs again even for an incremental build.
export function rawTarget(rows: mut<string[]>, digest: string | null, raw: RawSources, folder: string): void {
    const native = raw.files.count !== 0;
    const name = "Tsonic.Raw." + (native ? raw.identity() : (digest ?? ""));
    rows.add("  <ItemGroup>");
    if (digest !== null) {
        input(rows, "generated/RawStorage.cs", digest);
    }
    for (const file of raw.files) {
        input(rows, projectPath(relative(folder, file.key)), file.value);
    }
    rows.add('    <Compile Remove="@(_TsonicUnit)" MatchOnMetadata="FullPath" MatchOnMetadataOptions="PathLike" />');
    rows.add("  </ItemGroup>");
    const steps = native ? "ResolveTargetingPackAssets;GenerateGlobalUsings" : "ResolveTargetingPackAssets";
    rows.add(`  <Target Name="_TsonicStorage" BeforeTargets="ResolveAssemblyReferences" DependsOnTargets="${steps}">`);
    rows.add('    <GetFileHash Files="@(_TsonicUnit)" Algorithm="SHA256">');
    rows.add('      <Output TaskParameter="Items" ItemName="_TsonicChecked" />');
    rows.add("    </GetFileHash>");
    rows.add(
        `    <Error Condition="'%(_TsonicChecked.FileHash)' != '%(_TsonicChecked.Expected)'" Text="Changed generated storage operations or raw file %(_TsonicChecked.Identity)" />`,
    );
    rows.add("    <ItemGroup>");
    if (native) {
        rows.add(
            `      <_TsonicUsings Include="$(GeneratedGlobalUsingsFile)" Condition="'@(Using)' != '' and Exists('$(GeneratedGlobalUsingsFile)')" />`,
        );
        for (const path of raw.references) {
            const file = projectPath(relative(folder, path));
            rows.add(`      <_TsonicFramework Include="$(MSBuildThisFileDirectory)${file}" />`);
        }
    } else {
        rows.add(
            `      <_TsonicFramework Include="@(Reference)" Condition="'%(Reference.FrameworkReferenceName)' == 'Microsoft.NETCore.App'" />`,
        );
    }
    rows.add("    </ItemGroup>");
    rows.add(
        '    <Csc Sources="@(_TsonicChecked);@(_TsonicUsings)" References="@(_TsonicFramework)" TargetType="Library"',
    );
    rows.add(
        '         AllowUnsafeBlocks="true" NoConfig="true" NoStandardLib="true" Deterministic="true" Optimize="true"',
    );
    if (native) {
        rows.add('         LangVersion="$(LangVersion)" DefineConstants="$(DefineConstants)" Nullable="$(Nullable)"');
        rows.add('         CheckForOverflowUnderflow="$(CheckForOverflowUnderflow)" Features="$(Features)"');
    }
    rows.add(`         OutputAssembly="$(IntermediateOutputPath)${name}.dll" />`);
    rows.add("    <ItemGroup>");
    rows.add(`      <Reference Include="$(IntermediateOutputPath)${name}.dll" Private="true" />`);
    rows.add("    </ItemGroup>");
    rows.add("  </Target>");
}

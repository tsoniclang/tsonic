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
    usings: string;

    constructor() {
        this.files = new Map<string, string>();
        this.references = [];
        this.usings = "";
    }

    add(this: mut<RawSources>, path: string, digest: string): void {
        if (digest.toBytes().len() !== 64 || this.files.containsKey(path)) {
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
            hashes.push(file.value);
        }
        if (!this.usings.isEmpty()) {
            hashes.push(content(this.usings.toBytes()));
        }
        return content(hashes.join("\n").toBytes());
    }
}

function input(rows: mut<string[]>, path: string, digest: string): void {
    rows.push(`    <_TsonicUnit Include="$(MSBuildThisFileDirectory)${path}" Expected="${digest}" />`);
}

// Only the imported files classified by the inspector may join the
// generated unit. Validate its inputs again even for an incremental build.
export function rawTarget(
    rows: mut<string[]>,
    digest: string | null,
    raw: RawSources,
    folder: string,
    condition: string,
): void {
    const native = raw.files.len() !== 0;
    const name = "Tsonic.Raw." + (native ? raw.identity() : (digest ?? ""));
    rows.push(`  <ItemGroup ${condition}>`);
    if (digest !== null) {
        input(rows, "generated/RawStorage.cs", digest);
    }
    if (!raw.usings.isEmpty()) {
        input(rows, "generated/RawUsings.cs", content(raw.usings.toBytes()));
    }
    for (const file of raw.files) {
        input(rows, projectPath(relative(folder, file.key)), file.value);
    }
    rows.push('    <Compile Remove="@(_TsonicUnit)" MatchOnMetadata="FullPath" MatchOnMetadataOptions="PathLike" />');
    rows.push("  </ItemGroup>");
    rows.push(
        `  <Target Name="_TsonicStorage" ${condition} BeforeTargets="ResolveAssemblyReferences" DependsOnTargets="ResolveTargetingPackAssets">`,
    );
    rows.push('    <GetFileHash Files="@(_TsonicUnit)" Algorithm="SHA256">');
    rows.push('      <Output TaskParameter="Items" ItemName="_TsonicChecked" />');
    rows.push("    </GetFileHash>");
    rows.push(
        `    <Error Condition="'%(_TsonicChecked.FileHash)' != '%(_TsonicChecked.Expected)'" Text="Changed generated storage operations or raw file %(_TsonicChecked.Identity)" />`,
    );
    rows.push("    <ItemGroup>");
    if (native) {
        for (const path of raw.references) {
            const file = projectPath(relative(folder, path));
            rows.push(`      <_TsonicFramework Include="$(MSBuildThisFileDirectory)${file}" />`);
        }
    } else {
        rows.push(
            `      <_TsonicFramework Include="@(Reference)" Condition="'%(Reference.FrameworkReferenceName)' == 'Microsoft.NETCore.App'" />`,
        );
    }
    rows.push("    </ItemGroup>");
    rows.push('    <Csc Sources="@(_TsonicChecked)" References="@(_TsonicFramework)" TargetType="Library"');
    rows.push(
        '         AllowUnsafeBlocks="true" NoConfig="true" NoStandardLib="true" Deterministic="true" Optimize="true"',
    );
    if (native) {
        rows.push('         LangVersion="$(LangVersion)" DefineConstants="$(DefineConstants)" Nullable="$(Nullable)"');
        rows.push('         CheckForOverflowUnderflow="$(CheckForOverflowUnderflow)" Features="$(Features)"');
    }
    rows.push(`         OutputAssembly="$(IntermediateOutputPath)${name}.dll" />`);
    rows.push("    <ItemGroup>");
    rows.push(`      <Reference Include="$(IntermediateOutputPath)${name}.dll" Private="true" />`);
    rows.push("    </ItemGroup>");
    rows.push("  </Target>");
}

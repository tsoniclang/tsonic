import type { CSharpProject } from "../src/project/emission";
import { content } from "../libraries/packages/digest";

export function rawDigest(project: CSharpProject): string | null {
    for (const file of project.files) {
        if (file.path === "generated/RawStorage.cs") return content(file.text.toBytes());
    }
    return null;
}

// The application keeps its own compiler settings. Supply precisely one
// generated input to Csc and check it even on an incremental build.
export function rawTarget(rows: mut<string[]>, digest: string): void {
    const name = "Tsonic.Raw." + digest;
    rows.add('  <ItemGroup>');
    rows.add('    <_TsonicUnit Include="$(MSBuildThisFileDirectory)generated/RawStorage.cs" />');
    rows.add('    <Compile Remove="@(_TsonicUnit)" MatchOnMetadata="FullPath" MatchOnMetadataOptions="PathLike" />');
    rows.add('  </ItemGroup>');
    rows.add('  <Target Name="_TsonicStorage" BeforeTargets="ResolveAssemblyReferences" DependsOnTargets="ResolveTargetingPackAssets">');
    rows.add('    <GetFileHash Files="@(_TsonicUnit)" Algorithm="SHA256">');
    rows.add('      <Output TaskParameter="Hash" PropertyName="_TsonicHash" />');
    rows.add('    </GetFileHash>');
    rows.add(`    <Error Condition="'$(_TsonicHash)' != '${digest}'" Text="Changed generated storage operations" />`);
    rows.add('    <ItemGroup>');
    rows.add(`      <_TsonicFramework Include="@(Reference)" Condition="'%(Reference.FrameworkReferenceName)' == 'Microsoft.NETCore.App'" />`);
    rows.add('    </ItemGroup>');
    rows.add('    <Csc Sources="@(_TsonicUnit)" References="@(_TsonicFramework)" TargetType="Library"');
    rows.add('         AllowUnsafeBlocks="true" NoConfig="true" NoStandardLib="true" Deterministic="true" Optimize="true"');
    rows.add(`         OutputAssembly="$(IntermediateOutputPath)${name}.dll" />`);
    rows.add('    <ItemGroup>');
    rows.add(`      <Reference Include="$(IntermediateOutputPath)${name}.dll" Private="true" />`);
    rows.add('    </ItemGroup>');
    rows.add('  </Target>');
}

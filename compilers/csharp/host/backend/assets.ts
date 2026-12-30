import { backend_libraries_packages_assets as Assets } from "../../reader/packages/assets.cs";
import { List } from "System.Collections.Generic";

export function image(path: string, limit: uint32): uint8[] {
    return Assets.image(path, limit).toList();
}
export function digest(bytes: uint8[]): string {
    const data: uint8[] = [...bytes];
    return Assets.digest(move(data));
}
export function evaluated(project: string, framework: string): string[] {
    return Assets.evaluated(project, framework).toList();
}
export function projectImage(evaluation: string): string {
    return Assets.projectImage(evaluation);
}
export function pack(root: string, version: string, target: string): string[] {
    return Assets.pack(root, version, target).toList();
}
export function assets(project: string, target: string, evaluation: string): string[] {
    return Assets.assets(project, target, evaluation).toList();
}
export function publicToken(hex: string): string {
    return Assets.publicToken(hex);
}
export function inspectFields(
    tools: string,
    reference: string,
    assembly: string,
    paths: string[],
    rows: string[],
): string[] {
    const files = new List<string>(int32(paths.len()));
    const records = new List<string>(int32(rows.len()));
    for (const path of paths) {
        files.Add(path);
    }
    for (const row of rows) {
        records.Add(row);
    }
    return Assets.inspectFields(tools, reference, assembly, files.ToArray(), records.ToArray()).toList();
}

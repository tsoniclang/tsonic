import { exists } from "std.os.path";
import { rename as renamePath } from "host:fs";

export function rename(source: string, target: string): void {
    renamePath(source, target);
}

export function pathExists(path: string): boolean {
    return exists(path);
}

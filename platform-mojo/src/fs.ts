import { rename as renamePath } from "host:fs";

export function rename(source: string, target: string): void {
    renamePath(source, target);
}

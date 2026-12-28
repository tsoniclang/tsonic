import { rename as renamePath } from "std::fs";

export function rename(source: string, target: string): void {
    renamePath(source, target);
}

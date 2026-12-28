import { rename as renamePath } from "platform:fs";

export function rename(source: string, target: string): void {
    renamePath(source, target);
}

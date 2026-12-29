import { contains, isEmpty } from "../text";
export function checkPath(path: string): void {
    if (path.contains("\x00")) {
        throw new Error("ERR_INVALID_ARG_VALUE: NUL in path");
    }
    if (path.isEmpty()) {
        throw new Error("ENOENT: no such file or directory");
    }
}

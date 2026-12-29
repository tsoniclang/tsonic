import { ParsedPath, toNamespacedPath } from "node:path";
import {
    basename as posixBasename,
    delimiter as posixDelimiter,
    dirname as posixDirname,
    extname as posixExtname,
    isAbsolute as posixIsAbsolute,
    matchesGlob as posixMatchesGlob,
    normalize as posixNormalize,
    parse as posixParse,
    relative as posixRelative,
    toNamespacedPath as posixToNamespacedPath
} from "node:path/posix";
import {
    delimiter as windowsDelimiter,
    toNamespacedPath as windowsToNamespacedPath
} from "node:path/win32";
import { stdout } from "node:process";

export function main(): void {
    const created = new ParsedPath("", "/tmp", "report.txt", ".txt", "report");
    if (created.root !== "" || created.dir !== "/tmp" || created.base !== "report.txt" || created.ext !== ".txt" || created.name !== "report") {
        throw new Error("ParsedPath constructor fields");
    }
    const parsed = posixParse("/tmp/report.txt");
    if (parsed.root !== "/" || parsed.dir !== "/tmp") {
        throw new Error("ParsedPath parsed root and dir");
    }

    if (toNamespacedPath("") !== "") throw new Error("path toNamespacedPath empty");
    if (posixToNamespacedPath("/tmp/report.txt") !== "/tmp/report.txt") throw new Error("posix toNamespacedPath");

    if (posixBasename("/tmp/report.txt") !== "report.txt") throw new Error("posix basename");
    if (posixBasename("/tmp/report.txt", ".txt") !== "report") throw new Error("posix basename suffix");
    if (posixDelimiter() !== ":") throw new Error("posix delimiter");
    if (posixDirname("/tmp/a/report.txt") !== "/tmp/a") throw new Error("posix dirname");
    if (posixExtname("/tmp/report.txt") !== ".txt") throw new Error("posix extname");
    if (!posixIsAbsolute("/tmp/report.txt") || posixIsAbsolute("tmp/report.txt")) throw new Error("posix isAbsolute");
    if (!posixMatchesGlob("report.txt", "*.txt") || posixMatchesGlob("a.ts", "*.js")) throw new Error("posix matchesGlob");
    if (posixNormalize("/tmp//a/../b/./c") !== "/tmp/b/c") throw new Error("posix normalize");
    if (posixRelative("/tmp/a", "/tmp/a/b/c") !== "b/c") throw new Error("posix relative");

    if (windowsDelimiter() !== ";") throw new Error("win32 delimiter");
    if (windowsToNamespacedPath("C:\\dir\\file.txt") !== "\\\\?\\C:\\dir\\file.txt") throw new Error("win32 toNamespacedPath");

    stdout().write("path variants covered\n");
}

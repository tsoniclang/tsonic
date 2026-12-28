import { isEmpty } from "common:text";
import { parse, format, matchesGlob, delimiter } from "node:path";
import { parse as windows, format as windowsFormat, sep as windowsSep } from "node:path/win32";
import { parse as unix, extname as unixExt, format as unixFormat, sep as unixSep } from "node:path/posix";
import { stdout } from "node:process";

export function main(): void {
    const parts = parse("/tmp/report.txt");
    if (parts.base !== "report.txt" || parts.ext !== ".txt" || parts.name !== "report") throw new Error("parts");
    if (format(parts) !== "/tmp/report.txt" || delimiter().isEmpty()) throw new Error("format");
    if (!matchesGlob("report.txt", "*.txt") || matchesGlob("a.ts", "*.js")) throw new Error("glob");
    if (windowsSep() !== "\\" || unixSep() !== "/") throw new Error("separators");
    if (windowsFormat(windows("C:\\dir\\a.txt")) !== "C:\\dir\\a.txt") throw new Error("win32");
    if (unixFormat(unix("/a/b/")) !== "/a/b") throw new Error("posix");
    const parent = unix("/..//");
    if (parent.base !== ".." || parent.ext !== "." || parent.name !== ".") throw new Error("absolute parent");
    if (unixExt("/..") !== "" || unix("..").ext !== "" || unix("//..").ext !== "") throw new Error("bare parent");
    const separators = windows("//");
    if (separators.root !== "/" || separators.dir !== "/" || separators.base !== "") throw new Error("separators");
    const server = windows("//a");
    if (server.root !== "/" || server.dir !== "/" || server.base !== "a") throw new Error("partial share");
    if (windows("//a/b").root !== "//a/b" || windows("///a").dir !== "//") throw new Error("share");
    stdout().write("path variants ok\n");
}

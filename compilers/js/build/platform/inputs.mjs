// Everything that the build of this package reads, besides the released compiler and the packages of others. The receipt of
// a build has the content of these files, so a `dist` from other files is refused before it is packed.
import { realpathSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

export const frontend = join(fileURLToPath(import.meta.resolve("@tsonic/host/build")), "../..");
export const nodeLibrary = realpathSync(new URL("../../node_modules/@tsonic/node-js", import.meta.url));
export const common = realpathSync(new URL("../../node_modules/@tsonic/common", import.meta.url));
export const platform = realpathSync(new URL("../../node_modules/@tsonic/platform-js", import.meta.url));
export const inputs = [
    "package.json",
    "src",
    "build",
    "command",
    "reader",
    "runtime",
    ...["src", "bootstrap", "../../cli/command/src", "LICENSE.md"].map(path => join(frontend, path)),
    join(nodeLibrary, "src"),
    join(nodeLibrary, "node-types"),
    join(common, "src"),
    join(platform, "src"),
    join(platform, "node-types"),
];

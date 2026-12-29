import { join } from "common:text";
import { parseEnv } from "node:util";
import { stdout } from "node:process";

export function main(): void {
    const lines: string[] = [
        "# comment NAME=ignored",
        "export NAME=\"Ada Lovelace\"",
        "EMPTY=",
        "SPACE=  spaced value   # trailing comment",
        "SINGLE='single value'",
        "DOUBLE=\"line\\nnext\\tend\"",
        "NAME=\"override\"",
        "COMMENTED=value # ignored",
        "MULTI=first",
        "MULTI=second",
        "QUOTED_HASH=\"hash # kept\"",
        "NO_VALUE"
    ];
    const env = parseEnv(lines.join("\n"));

    const name = env.get("NAME");
    if (name === null || name !== "override") throw new Error("NAME");
    stdout().write("NAME=" + name + "\n");

    const empty = env.get("EMPTY");
    if (empty === null || empty !== "") throw new Error("EMPTY");
    stdout().write("EMPTY=" + empty + "\n");

    const spaced = env.get("SPACE");
    if (spaced === null || spaced !== "spaced value") throw new Error("SPACE");
    stdout().write("SPACE=" + spaced + "\n");

    const single = env.get("SINGLE");
    if (single === null || single !== "single value") throw new Error("SINGLE");
    stdout().write("SINGLE=" + single + "\n");

    const double = env.get("DOUBLE");
    if (double === null || double !== "line\nnext\\tend") throw new Error("DOUBLE");
    stdout().write("DOUBLE=escaped\n");

    const commented = env.get("COMMENTED");
    if (commented === null || commented !== "value") throw new Error("COMMENTED");
    stdout().write("COMMENTED=" + commented + "\n");

    const multi = env.get("MULTI");
    if (multi === null || multi !== "second") throw new Error("MULTI");
    stdout().write("MULTI=" + multi + "\n");

    const hash = env.get("QUOTED_HASH");
    if (hash === null || hash !== "hash # kept") throw new Error("QUOTED_HASH");
    stdout().write("QUOTED_HASH=" + hash + "\n");

    if (env.containsKey("NO_VALUE")) throw new Error("NO_VALUE");
    stdout().write("NO_VALUE=absent\n");

    const fresh = parseEnv("FRESH=yes");
    if (fresh.containsKey("NAME")) throw new Error("fresh map");
    const freshValue = fresh.get("FRESH");
    if (freshValue === null || freshValue !== "yes") throw new Error("FRESH");
    stdout().write("FRESH=" + freshValue + "\n");
}

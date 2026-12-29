import { isEmpty } from "common:text";
import { EOL, availableParallelism, homedir, hostname, tmpdir } from "node:os";
import { arch, platform } from "node:process";
import { stdout } from "node:process";

export function main(): void {
    report("EOL", EOL() === "\n");
    report("arch", arch().isEmpty() === false);
    report("availableParallelism", availableParallelism() > 0);
    report("homedir", homedir().isEmpty() === false);
    report("hostname", hostname().isEmpty() === false);
    report("platform", platform().isEmpty() === false);
    report("tmpdir", tmpdir().isEmpty() === false);
}

function report(name: string, ok: boolean): void {
    if (ok === false) {
        throw new Error("check failed: " + name);
    }
    stdout().write(name + " true\n");
}

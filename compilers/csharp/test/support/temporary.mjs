import { mkdtempDisposableSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after } from "node:test";

export function temporaryDirectory(prefix) {
    const directory = mkdtempDisposableSync(join(tmpdir(), prefix));
    after(() => directory.remove());
    return directory.path;
}

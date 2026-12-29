import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after } from "node:test";

// Node attaches after to the current test, or the file for a shared fixture.
// Only the unique path allocated here is ours to remove.
export function temporaryDirectory(prefix) {
    const folder = mkdtempSync(join(tmpdir(), prefix));
    after(() => rmSync(folder, { recursive: true, force: true }));
    return folder;
}

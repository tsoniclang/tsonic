import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { manifest, version } from "../../libraries/tool.mjs";

function fields(toml) {
    const folder = mkdtempSync(join(tmpdir(), "tsonic-rust-manifest-"));
    writeFileSync(join(folder, "Cargo.toml"), toml);
    return manifest(folder);
}

test("Cargo declarations use actual TOML keys and retain dependency aliases", () => {
    const head = '[package]\nedition = "2024"\nrust-version = "1.98.1"\n[dependencies]\n';
    const required = "=" + version();
    assert.deepEqual(fields(head + 'tsonic_runtime = "' + required + '"'), ["", "2024", "1.98.1", required, ""]);
    const dependency = 'tsonic_runtime = { package = "another", version = "' + required + '" }';
    assert.deepEqual(fields(head + dependency), ["", "2024", "1.98.1", required, "another"]);
    assert.deepEqual(fields(head + "# " + dependency), ["", "2024", "1.98.1", "", ""]);
    assert.notEqual(fields(head + "tsonic_runtime = {")[0], "");
});

import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { stripTypeScriptTypes } from "node:module";
import { join } from "node:path";
import { roots } from "../../../service/build/selection.mjs";

function files(source) {
    const forwarded = source.match(/export\s*\{([^}]+)\}\s*from "\.\/bridge\/files";/);
    assert(forwarded);
    const names = forwarded[1].split(",").map(name => name.trim());
    assert.deepEqual(names.sort(), [...roots["src/fs.ts"]].sort());
    assert.match(source, /export type \{ Entries \} from "\.\/bridge\/files";/);
    assert.match(source, /export function changeMode\(file: string \| Endpoint, mode: uint32\)/);
}

function corruptPadding(fixed) {
    // Run the installed padding loop with a terminal stand-in for platform:diagnostics.damaged.
    const body = stripTypeScriptTypes(fixed).replace(
        'import { stop } from "./failure";',
        'function stop(message) { process.exit(message === "Nonzero padding from shared service" ? 47 : 48); }',
    );
    const probe = [
        body,
        "const reply = new Uint8Array(24);",
        "reply.len = () => reply.length;",
        "reply[0] = 9;",
        "padding(reply, 4);",
        "reply[23] = 1;",
        "padding(reply, 4);",
    ].join("\n");
    const child = spawnSync(process.execPath, ["--input-type=module", "-e", probe], {
        encoding: "utf8",
        timeout: 5000,
    });
    assert.equal(child.status, 47, child.stderr);
}

function network(source) {
    for (const module of ["network/address", "network/socket"]) {
        const functions = text => [...text.matchAll(/^export function (\w+)\(/gm)].map(match => match[1]);
        const publicModule = source(module + ".ts");
        const installed = functions(publicModule);
        const forwarded = publicModule.match(/export\s*\{([^}]+)\}\s*from "\.\.\/bridge\//);
        if (forwarded) {
            installed.push(...forwarded[1].split(",").map(name => name.trim()));
        }
        const path = new URL("../../../platform/rust/src/" + module + ".ts", import.meta.url);
        assert.deepEqual(installed.sort(), functions(readFileSync(path, "utf8")).sort());
    }
    assert.match(source("transfer.ts"), /export \{ channelPair, sendHandles, receiveHandles \}/);
}

export function checkReaders(directory, withNetwork) {
    const source = path => readFileSync(join(directory, "src", path), "utf8");
    files(source("fs.ts"));
    assert.equal(source("wire/failure.ts"), 'export { raise, damaged as stop } from "platform:diagnostics";\n');
    for (const target of ["csharp", "mojo"]) {
        const path = new URL("../../../platform/" + target + "/src/diagnostics.ts", import.meta.url);
        const contract = readFileSync(path, "utf8").replaceAll(/\s+/g, " ");
        const signature = /export declare function damaged\(message: string\): never;/;
        const binding = /attr\(native\(\{ binds: [\w.]+, thread: "any", requires: "nothing", /;
        const contractEnd = /fails: false, reenters: false \}\), /;
        const input = /\{ message: native\(\{ escapes: "no" \}\), \}\); /;
        assert.match(
            contract,
            new RegExp(binding.source + contractEnd.source + input.source + signature.source),
            target,
        );
    }
    if (withNetwork) {
        network(source);
    }
    const transfer = source(withNetwork ? "bridge/transfer.ts" : "transfer.ts");
    assert.match(
        transfer,
        /if \(status !== 0\) unexpected\(status, reply\);\s*padding\(reply, 4\);\s*return int32\(signed\(reply, 0, 4\)\);/,
    );
    corruptPadding(source("wire/fixed.ts"));
}

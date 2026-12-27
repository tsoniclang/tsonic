import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import * as api from "@tsonic/rust";
import { shared } from "../support/adapter.mjs";
import { runClient } from "../support/build.mjs";

const { build } = await shared("current.mjs");
const { limits } = await shared("read.mjs");

function input(module, text) {
    const path = module + ".ts";
    return { instance: "app", module, logical: path, path, text, bytes: Buffer.from(text) };
}

function networkProject() {
    const edge = input("edge", `
        export declare class NetworkRow {}
        export declare function networkSnapshot(): NetworkRow[];
        export declare function inspect(row: NetworkRow): boolean;
        export declare function consume(rows: owned<NetworkRow[]>): uint32;
    `);
    const effect = { fails: false, requires: "nothing", thread: "any" };
    edge.named = [
        { name: "NetworkRow", id: "edge#NetworkRow", facts: { category: "owner", release: "platform" } },
        ...["networkSnapshot", "inspect", "consume"].map(name => ({
            name, id: "edge#" + name, facts: { ...effect, inputs: name === "networkSnapshot" ? [] : [name === "inspect" ? { escapes: "no" } : {}] },
        })),
    ];
    const entry = input("entry", `
        import { networkSnapshot, inspect, consume } from "./edge";
        export function networkInterfaces(pass: boolean): uint32 {
            const rows = networkSnapshot();
            if (inspect(rows[0])) return 0;
            if (pass) return consume(move(rows));
            return 4096;
        }
    `);
    const result = api.checkSource(build(api, { modules: [entry, edge], roots: [["app", "entry"]], library: true, maps: [], limits }));
    assert.ok(result.program, JSON.stringify(result.diagnostics));
    const options = api.createOptions();
    api.selectEntry(options, 0);
    // A non-Clone type in a different crate makes both copying and an
    // implementation of the runtime's Release trait compile errors.
    api.linkClass(options, "edge#NetworkRow", "std::sync::Once");
    for (const [name, values] of [["networkSnapshot", ["direct"]], ["inspect", ["&", "direct"]], ["consume", ["vec(direct)", "direct"]]]) {
        api.linkFunction(options, "edge#" + name, "native::" + name);
        for (const value of values) api.linkValue(options, value);
        api.linkNeeds(options, "none", null, null, "safe");
    }
    const { project, diagnostic } = api.emitRust(result.program, options);
    assert.equal(diagnostic, null, JSON.stringify(diagnostic));
    return project;
}

test("networkInterfaces owns the native rows in the original allocation", () => {
    const project = networkProject();
    project.files.find(file => file.path === "lib.rs").text += `
mod native {
    use std::sync::{Once, atomic::{AtomicUsize, Ordering::Relaxed}};
    static ADDRESS: AtomicUsize = AtomicUsize::new(0);
    pub fn networkSnapshot() -> Vec<Once> {
        let rows: Vec<_> = (0..4096).map(|_| Once::new()).collect();
        ADDRESS.store(rows.as_ptr().addr(), Relaxed);
        rows
    }
    pub fn inspect(row: &Once) -> bool {
        assert_eq!(std::ptr::from_ref(row).addr(), ADDRESS.load(Relaxed));
        row.is_completed()
    }
    pub fn consume(rows: Vec<Once>) -> u32 {
        assert_eq!(rows.as_ptr().addr(), ADDRESS.load(Relaxed));
        rows.len() as u32
    }
}`;
    runClient(project, `
${readFileSync(new URL("../support/heap.rs", import.meta.url), "utf8")}
fn main() {
    tsonic_runtime::start::enter(|| {
        check();
        Ok(())
    }).unwrap();
}
fn check() {
    for pass in [false, true] {
        let before = REQUESTED.load(Relaxed);
        assert_eq!(library::networkInterfaces(pass).unwrap(), 4096);
        assert_eq!(REQUESTED.load(Relaxed) - before, 4096 * size_of::<std::sync::Once>());
    }
}`);
});

import assert from "node:assert/strict";
import { mkdir, mkdtemp, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import test from "node:test";
import { target } from "../../scripts/target.mjs";
import { runClient } from "../support/build.mjs";

const host = import.meta.resolve("@tsonic/host/build");
const { compileClient } = await import(new URL("../test/program/build.mjs", host));

async function ticketWriter() {
    // Give test and writer a single set of shared type identities.
    const fixture = new URL("../test/program/ownership/ticket.tsonic.ts", host);
    const text = await readFile(fixture, "utf8");
    await mkdir(".temp", { recursive: true });
    const root = join(await mkdtemp(".temp/ticket-"), "ticket.tsonic.ts");
    await writeFile(root, text.replaceAll(/from "\.\.\/\.\.\/\.\.\/src\/([^"]+)\.js"/g, 'from "@$1"'));
    return compileClient(root, { roots: [target.target], contracts: target.contracts });
}

function emit(api, program) {
    const options = api.createOptions();
    api.selectEntry(options, 0);
    api.linkClass(options, "Ticket", "crate::provider::Ticket");
    for (const name of ["more", "check", "tick", "record"]) {
        api.linkFunction(options, name, "crate::provider::" + name);
        api.linkValue(options, "direct");
        api.linkNeeds(options, name === "check" ? "failure" : "none", name === "tick" ? "failure" : null, null, "safe");
    }
    const { project, diagnostic } = api.emitRust(program, options);
    assert.equal(diagnostic, null, JSON.stringify(diagnostic));
    assert.deepEqual(project.manifest.exports.map(row => row.name), ["run"]);
    return project;
}

const client = `
use library::provider::{prepare, trace, Ticket};
use tsonic_runtime::{Owned, start, task::Delivery};

fn exercise(limit: u32, mode: &'static str, expected: &[&str]) {
    prepare(limit, mode);
    let result = start::finish(async {
        let ticket = Owned::new(Ticket, |ticket| { drop(ticket); Ok(()) });
        let task = library::run(ticket)?;
        if mode == "close" { return task.close(); }
        match task.wait().await {
            Delivery::Delivered(()) => Ok(()),
            Delivery::Failed(e) => Err(e),
            Delivery::Closed(_) => panic!("unexpected close"),
        }
    });
    if matches!(mode, "check" | "delivery" | "end") {
        assert_eq!(result.unwrap_err().message().as_str(), mode);
    } else { result.unwrap(); }
    assert_eq!(trace(), expected, "{mode}");
}

fn main() {
    exercise(0, "empty", &["more", "record", "end"]);
    exercise(1, "ready", &["more", "check", "tick", "deliver", "more", "record", "end"]);
    exercise(3, "delayed", &[
        "more", "check", "tick", "pause", "deliver",
        "more", "check", "tick", "pause", "deliver",
        "more", "check", "tick", "pause", "deliver", "more", "record", "end"
    ]);
    exercise(1, "check", &["more", "check", "record", "end"]);
    exercise(1, "delivery", &["more", "check", "tick", "pause", "deliver", "record", "end"]);
    exercise(1, "close", &["more", "check", "tick", "pause", "close", "record", "end"]);
}
`;

test("the published Ticket body runs every observable departure on Rust", async () => {
    const api = await ticketWriter();
    const project = emit(api, api.ticketProgram());
    const provider = await readFile(new URL("ticket.rs", import.meta.url), "utf8");
    const files = project.files.map(file => file.path === "lib.rs"
        ? { ...file, text: file.text + "\npub mod provider;\n" } : file);
    files.push({ path: "provider.rs", text: provider });
    runClient({ ...project, files }, client);
});

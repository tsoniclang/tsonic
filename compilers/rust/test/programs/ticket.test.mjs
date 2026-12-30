import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { target } from "../../build/target.mjs";
import { runClient } from "../support/build.mjs";

const host = import.meta.resolve("@tsonic/host/build");
const { compileClient } = await import(new URL("../test/program/build.mjs", host));

function ticketWriter() {
    return compileClient(target.target, {
        contracts: target.contracts,
        hostRoots: ["test/program/ownership/ticket.tsonic.ts", "test/program/ownership/ending.tsonic.ts"],
    });
}

const imports = ["more", "check", "tick", "record", "handles"];

function emit(api, assembly, names) {
    const options = api.createOptions();
    api.selectEntry(options, 0);
    api.linkClass(options, "Ticket", "crate::provider::Ticket");
    api.linkClass(options, "Executor", "crate::case_driver::Executor");
    const sites = api.externals(assembly.program);
    for (const name of names) {
        const site = sites.find(row => row.name === name);
        api.linkFunction(options, site.id, "crate::provider::" + name);
        api.linkValue(options, "direct");
        api.linkNeeds(options, name === "check" ? "failure" : "none", name === "tick" ? "failure" : null, null, "safe");
    }
    const { project, diagnostic } = api.emitRust(assembly, options);
    assert.equal(diagnostic, null, JSON.stringify(diagnostic));
    assert.deepEqual(
        project.manifest.exports.map(row => row.name),
        ["run"],
    );
    return project;
}

const exercise = `
use library::provider::{prepare, trace, ticket};
use tsonic_runtime::task::Delivery;

fn exercise(limit: u32, mode: &'static str, error: Option<&str>, expected: &[&str]) {
    prepare(limit, mode);
    let result = library::case_driver::finish(async {
        let task = library::run(ticket(), &library::case_driver::Executor)?;
        if mode == "close" { return task.close(); }
        match task.wait().await {
            Delivery::Delivered(()) => Ok(()),
            Delivery::Failed(e) => Err(e),
            Delivery::Closed(_) => panic!("unexpected close"),
        }
    });
    if let Some(message) = error {
        assert_eq!(result.unwrap_err().message().as_str(), message);
    } else { result.unwrap(); }
    assert_eq!(trace(), expected, "{mode}");
}

`;
const client =
    exercise +
    `
fn main() {
    exercise(0, "empty", None, &["more", "record", "end"]);
    exercise(1, "ready", None, &["more", "check", "tick", "deliver", "more", "record", "end"]);
    exercise(3, "delayed", None, &[
        "more", "check", "tick", "pause", "deliver",
        "more", "check", "tick", "pause", "deliver",
        "more", "check", "tick", "pause", "deliver", "more", "record", "end"
    ]);
    exercise(1, "check", Some("check"), &["more", "check", "record", "end"]);
    exercise(1, "delivery", Some("delivery"), &["more", "check", "tick", "pause", "deliver", "record", "end"]);
    exercise(1, "close", None, &["more", "check", "tick", "pause", "close", "record", "end"]);
}
`;

const failing =
    exercise +
    `
fn main() {
    exercise(0, "empty", None, &["more", "record", "endTicket", "E", "end"]);
    exercise(0, "end", Some("E_error"), &["more", "record", "endTicket", "E", "end"]);
    exercise(1, "check", Some("E_error"), &["more", "check", "record", "endTicket", "E", "end"]);
    exercise(1, "close", Some("E_error"), &["more", "check", "tick", "pause", "close", "record", "endTicket", "E", "end"]);
}
`;

// The registration of a frame. This client polls the task itself, so both handles do nothing.
function handles(project) {
    const types = project.files.find(file => file.path === "tsonic_types.rs").text;
    const [, record, stop, wake] =
        /pub struct (Record_\w+) \{\s*pub\(crate\) stop: (\S+),\s*pub\(crate\) wake: (\S+),/.exec(types);
    return `
pub fn handles() -> crate::tsonic_types::${record} {
    crate::tsonic_types::${record} { stop: ${stop}::Plain(|_| Ok(())), wake: ${wake}::Plain(|| Ok(())) }
}
`;
}

const plainInput = `
use tsonic_runtime::{Native, Owned, Release};

pub fn ticket() -> Owned<Native<Ticket>> {
    Owned::new(Native(Ticket), |value| { value.release(); Ok(()) })
}
`;

const heldInput = `
use tsonic_runtime::{Native, Owned, TryRelease};
use crate::types::HeldTicket;

pub fn ticket() -> Owned<HeldTicket> {
    Owned::new(HeldTicket { ticket: Native(Ticket) }, TryRelease::try_release)
}
`;

test("the published Ticket body runs every observable departure on Rust", async () => {
    const api = await ticketWriter();
    await run(emit(api, api.ticketAssembly(), imports), client, plainInput);
    await run(emit(api, api.failingTicketAssembly(), [...imports, "endTicket"]), failing, heldInput);
});

async function run(project, client, input) {
    const provider = await readFile(new URL("ticket.rs", import.meta.url), "utf8");
    const files = project.files.map(file =>
        file.path === "lib.rs" ? { ...file, text: file.text + "\npub mod provider;\n" } : file,
    );
    files.push({ path: "provider.rs", text: provider + handles(project) + input });
    runClient({ ...project, files }, client, process.env.TSONIC_RUST_CASE_RELEASE === "1");
}

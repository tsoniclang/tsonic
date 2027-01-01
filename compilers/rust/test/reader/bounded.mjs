import { temporaryDirectory } from "../support/temporary.mjs";
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { runtime } from "../support/build.mjs";

// Only the alias of the resolved runtime Job receives a region. Local lookalikes remain ordinary records.
const source = `
pub struct Mutex { pub n: u32 }
pub struct Guard { pub n: u32 }
use tsonic_runtime::scope::{Group, Job as Work};
use tsonic_runtime::Failure;

pub struct Job { pub number: u32 }
pub fn ordinary(item: &Job) -> u32 { item.number }
pub fn observe(_lock: &Mutex) {}
pub fn update(held: &mut Guard) { held.n = 7; }

pub struct Workers<'s, 'e> { group: &'s Group<'s, 'e> }
impl<'s, 'e> Workers<'s, 'e> {
    pub fn offer(&self, work: Work<'s>) -> Result<(), Failure> {
        self.group.spawn(work)
    }
}
`;

export function boundedFixture() {
    const folder = temporaryDirectory("rust bounded inputs ");
    mkdirSync(join(folder, "src"));
    writeFileSync(join(folder, "src/inputs.rs"), source);
    writeFileSync(
        join(folder, "Cargo.toml"),
        `[package]
name = "outside"
version = "0.1.0"
edition = "2024"
[lib]
path = "src/inputs.rs"
[dependencies]
tsonic_runtime = { path = ${JSON.stringify(runtime)} }
`,
    );
    execFileSync("cargo", ["generate-lockfile", "--offline"], { cwd: folder });
    return folder;
}

export const boundedClient = `import { Set } from "common:collections";

import { Inspections } from "../command/inspection";
import { applicationModules, Reader } from "./describe";
import { Link } from "./links";
export function main(): void {
    let reader = new Reader(new Inspections());
    const files: string[] = ["inputs", "src/inputs.rs"];
    const modules = applicationModules(".", files, reader);
    if (modules.len() !== 1) throw new Error("native inputs");
    if (!modules[0].error.isEmpty()) throw new Error(modules[0].error);
    let sawJob = false;
    let sawGuard = false;
    let sawMutex = false;
    let ordinary = false;
    for (const item of modules[0].items) {
        const link: borrow<Link> = item.link;
        let evidence = new Set<string>();
        for (const fact of item.facts) {
            if (fact.subject === "input" && fact.position === 0) evidence.insert(fact.name + "=" + fact.value);
            if (item.name !== "offer" && item.name !== "update" && item.name !== "observe") continue;
            if (fact.name === "requires" || fact.name === "thread" || fact.name === "reenters" || fact.name === "keeps") {
                throw new Error("unsupported native claim");
            }
        }
        if (item.name === "offer") {
            sawJob = link.receiver && link.inputs[1] === "owned<() => void>" &&
                link.conversions.join(",") === "&,job,direct" && link.error === "failure" && evidence.contains("region=receiver");
        }
        if (item.name === "observe") {
            sawMutex = link.inputs.join(",") === "Mutex" && link.conversions.join(",") === "&,direct" &&
                !evidence.contains("guard=exclusive") && evidence.contains("escapes=no");
        }
        if (item.name === "update") {
            sawGuard = link.inputs.join(",") === "mut<Guard>" && link.conversions.join(",") === "&mut,direct" &&
                !evidence.contains("guard=exclusive") && evidence.contains("escapes=no");
        }
        if (item.name === "ordinary") ordinary = link.inputs[0] === "Job" && link.conversions[0] === "&";
    }
    if (!sawJob || !sawGuard || !sawMutex || !ordinary) throw new Error("missing or misclassified native input");
}
`;

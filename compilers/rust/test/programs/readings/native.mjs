import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { execute, runtime } from "../../support/build.mjs";
import { frameModule } from "../../support/boundary/frame.mjs";
import { temporaryDirectory } from "../../support/temporary.mjs";

const provider = fileURLToPath(new URL("../../support/boundary/native.rs", import.meta.url));
const clients = [
    `assert_eq!(main::sum(&vec![-2, 3, 0, 5]), 8);`,
    `assert_eq!(main::run(1, 4).unwrap(), 5);
    assert!(main::run(-1, 4).is_err());
    assert!(main::run(2, -1).unwrap_err().message() == tsonic_runtime::Text::literal("close"));`,
    `use tsonic_runtime::Text;
    assert!(main::work(&Text::literal("")).is_err());
    assert!(main::work(&Text::literal("ok")).is_err());
    assert!(main::work(&Text::literal("close")).is_ok());`,
    `assert!(main::shutdown().is_ok());`,
    `assert_eq!(main::advance(10), 12);`,
    `assert_eq!(main::classify(2), 1);
    assert_eq!(main::classify(3), 1);
    assert_eq!(main::classify(7), 0);`,
    `assert_eq!(main::score([1, 200, 3, 4]), 8);`,
    `assert_eq!(main::surround(&vec![4, 5]), vec![1, 4, 5, 2]);`,
    `let value = case_driver::finish(async { Ok(main::collect(4, case_driver::Executor).await) }).unwrap();
    assert!(matches!(value, tsonic_runtime::task::Delivery::Delivered(8)));`,
    `use tsonic_runtime::sequence::Advance;
    let mut xs = main::down(4);
    for n in (1..=4).rev() {
        let Advance::Item(rest, value) = xs.next() else { panic!() };
        assert_eq!(value, n);
        xs = rest;
    }
    assert!(matches!(xs.next(), Advance::Exhausted));`,
    `assert_eq!(main::visit(5).unwrap(), 5);
    assert!(main::visit(2).unwrap_err().message() == tsonic_runtime::Text::literal("close"));`,
    `let mut slot = Some(tsonic_types::File::new(2));
    assert!(main::change(&mut slot, -1).is_err());
    assert_eq!(slot.as_ref().unwrap().n, 2);
    assert!(main::change(&mut slot, 3).is_err());
    assert_eq!(slot.as_ref().unwrap().n, 3);
    assert!(main::change(&mut slot, 4).is_ok());
    assert_eq!(slot.unwrap().n, 4);`,
    `assert!(main::readOrZero().unwrap_err().message() == tsonic_runtime::Text::literal("note"));`,
    `let value = case_driver::finish(async { Ok(main::f(case_driver::Executor).await) }).unwrap();
    assert!(matches!(value, tsonic_runtime::task::Delivery::Delivered(4)));`,
];

const suspended = `use std::future::Future;
    let mut job = std::pin::pin!(main::f(case_driver::Executor));
    let mut cx = std::task::Context::from_waker(std::task::Waker::noop());
    assert!(job.as_mut().poll(&mut cx).is_pending());
    let close = tsonic_runtime::task::close_frame(job.as_mut(), |_| Ok(()));
    `;
const alternatives = new Map([
    ["read", "assert_eq!(main::readOrZero().unwrap(), 7);"],
    ["caught", "assert_eq!(main::readOrZero().unwrap(), 0);"],
    ["turn", clients[13]],
    ["closed", suspended + "close.unwrap();"],
    ["closeFails", suspended + 'assert!(close.unwrap_err().message() == tsonic_runtime::Text::literal("close"));'],
]);

// Each crate keeps the writer's original module paths. Append only the client
// and explicitly selected boundary modules, after measuring the original output.
export function runReadings(outputs, supplements) {
    const folder = temporaryDirectory("rust-readings-");
    assert.equal(outputs.length, clients.length);
    const manifest = [
        "[package]",
        'name = "rust_readings"',
        'version = "0.0.0"',
        'edition = "2024"',
        "autotests = false",
        "[dependencies]",
        "tsonic_runtime = { path = " + JSON.stringify(runtime) + " }",
    ];
    assert.deepEqual(
        supplements.map(row => row.variant),
        Array.from(alternatives.keys()),
    );
    for (const { number, project, variant } of [...outputs, ...supplements]) {
        const name = "reading_" + number + (variant ? "_" + variant.toLowerCase() : "");
        manifest.push("[[test]]", 'name = "' + name + '"', 'path = "' + name + '/lib.rs"');
        const client = variant ? alternatives.get(variant) : clients[number - 1];
        assert.ok(client);
        for (const file of project.files) {
            const path = join(folder, name, file.path);
            mkdirSync(dirname(path), { recursive: true });
            let extra = "";
            if (file.path === "lib.rs") {
                if (project.files.some(part => part.text.includes("crate::provider::"))) {
                    extra += "\n#[path = " + JSON.stringify(provider) + "] pub mod provider;\n";
                }
                if (project.files.some(part => part.text.includes("crate::paused::later"))) {
                    // Admission and wait can both poll before f yields to its caller.
                    extra += `
pub mod paused {
    pub async fn later() -> Result<(), tsonic_runtime::Failure> {
        std::future::pending().await
    }
}
`;
                }
                if (client.includes("case_driver::")) {
                    extra += frameModule;
                }
                extra += "\n#[test]\nfn check_delivery() {\n    " + client + "\n}\n";
            }
            writeFileSync(path, file.text + extra);
        }
    }
    writeFileSync(join(folder, "Cargo.toml"), manifest.join("\n") + "\n");
    const result = execute(folder, "cargo", ["test", "--quiet", "--offline", "--no-fail-fast"]);
    assert.equal(result.status, 0, result.stdout + result.stderr);
}

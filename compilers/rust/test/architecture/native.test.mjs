import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import test from "node:test";

const root = fileURLToPath(new URL("../../", import.meta.url));
const shared = new URL("../test/architecture/native-files.mjs", import.meta.resolve("@tsonic/host/build"));
const { checkNativeFiles } = await import(shared.href);
const { constants, parse } = await import(new URL("./declarations.ts", shared));

const approved = [
    [
        "runtime/sharing/atomic.rs",
        143,
        "1c16ee6be5c755ee06a1c02d204a605f3d861eb6b66f4d0c026b5ed8d2f041ad",
        "Ada A-4421 and Claude B-3781 and B-3786, 2 January 2027. Select the native associated atomic cell with explicit orders and pointer provenance.",
    ],
    [
        "runtime/collections/list.rs",
        211,
        "0788ea91844fcf7768dad7f2e4cd73afe298f757ec8c7ad1654d9809feed7d73",
        "Ada A-4427 and Claude B-3786, 2 January 2027. Forward the selected release witness on clear and resize.",
    ],
    [
        "runtime/text/needle.rs",
        73,
        "c02c7e66de41f2d364868e83aee0feb0b4133f365097927e76c5781ebf4d0f67",
        "Jeswin B-3351, Claude B-3354 and B-3355, Ada A-3930, 1 January 2027. Check scalar offsets on the supplied text.",
    ],
    [
        "runtime/text/position.rs",
        179,
        "0d77a8686074d68010e293227065301fe2f0e4246165bb12939ad8122b11d277",
        "Jeswin B-3351, Claude B-3354 and B-3355, Ada A-3930, 1 January 2027. Check scalar offsets on the supplied text.",
    ],
    [
        "runtime/text/split.rs",
        52,
        "91b3a4f85432e0ec43ca14c3e71c08d9b002ca25df3fcf7394308f25c880066c",
        "Claude B-3336 and B-3337, Ada A-3902, 1 January 2027. Use native String owners and str loans at the selected runtime boundary.",
    ],
    [
        "reader/tool.rs",
        966,
        "f70951b2b57738c913aa48a599e4b4f50387952f469e8a9ca29625f0341fbc25",
        "Claude B-3336 and B-3337, Ada A-3902, 1 January 2027. Move owned text into reader rows and borrow inputs.",
    ],
    [
        "reader/probe.rs",
        193,
        "33c051275d2d82377e41b6617e60ba2468a3cee66f8d3b406bd4b3c2239c0cba",
        "Juno and Ada 2026-12-31, Rust HLD 6 and 7 and reader LLD. Inspect the selected Cargo artifacts and their public declarations.",
    ],
    [
        "runtime/async/sequence.rs",
        416,
        "54b6357de8316c30adf3e0867d7a699cb3985e407833cad5ffa7bbd569796954",
        "Claude B-3336 and B-3337, Ada A-3902, 1 January 2027. Use native String owners and str loans at the selected runtime boundary.",
    ],
    [
        "runtime/async/start.rs",
        22,
        "3a8f430167b3eec68333c91cb901e12ae51f0201889d91971a4f65c148894838",
        "Claude 529, Ada A-2909, Rust LLD 8. Forbid unsafe code at the application entry.",
    ],
    [
        "runtime/async/task.rs",
        1016,
        "c57414c92f7b4abc2c7c37f4d22dcd64b8cc059e8d29c4e79d83b80afea65ec3",
        "Claude B-3336 and B-3337, Ada A-3902, 1 January 2027. Use native String owners and str loans at the selected runtime boundary.",
    ],
    [
        "runtime/async/traversal.rs",
        104,
        "f4d1e2f2d410330934600b722ae2837f1c89509e23611b8bd7c60d19c6e9c498",
        "Claude B-3336 and B-3337, Ada A-3902, 1 January 2027. Use native String owners and str loans at the selected runtime boundary.",
    ],
    [
        "runtime/collections/slice.rs",
        151,
        "b2b394c511215b0ff6e32930cf4bf871cae27becefc22a93b44f7c749d4cd5ba",
        "Claude B-3336 and B-3337, Ada A-3902, 1 January 2027. Use native String owners and str loans at the selected runtime boundary.",
    ],
    [
        "runtime/fault.rs",
        199,
        "905f55f64f8579017f25e1f1bfa2f9b00f4b998408bc429d54453c0bb019b3cd",
        "Jeswin B-3351, Claude B-3354 and B-3355, Ada A-3930, 1 January 2027. Check scalar offsets on the supplied text.",
    ],
    [
        "runtime/lib.rs",
        74,
        "262875d466d65264651d8e37a9573dc06a072972ed22f4cc0bfa7ce77d157ee1",
        "Claude B-3336 and B-3337, Ada A-3902, 1 January 2027. Use native String owners and str loans at the selected runtime boundary.",
    ],
    [
        "runtime/numbers/number.rs",
        313,
        "a282d03344f6205ce9473effffb77134dca620ebacd7bcdc59be859f1d131147",
        "Ada A-4427 and Claude B-3786, 2 January 2027. Use native static scalar predicates for shifts, arithmetic, literals and conversions.",
    ],
    [
        "runtime/numbers/number_text.rs",
        340,
        "d48dd74d7db0f89d4aa35b07f756081568f9ce2914ab5f0c8f18e626f33c97c7",
        "Claude B-3336 and B-3337, Ada A-3902, 1 January 2027. Use native String owners and str loans at the selected runtime boundary.",
    ],
    [
        "runtime/numbers/small.rs",
        176,
        "ac84550b11c9ebbced8b25ab722a6c0dfc70de03620e8e13b6b24639f9ebb4ac",
        "LLD 2 §14. Core A-2536 approves one rounding from an exact unsigned magnitude.",
    ],
    [
        "runtime/sharing/block.rs",
        41,
        "fde4f809ca1e76f283e80cd0de03715b643ecda6064ec28ba5e7ee9198d6d27d",
        "Claude 592, Ada A-2962, Rust LLD 3 §15 and 5 §17. Keep recursive payloads in owned boxes.",
    ],
    [
        "runtime/sharing/releases.rs",
        475,
        "6d96695d1dedaa13469bfbca39a1f7fb8910480d7005e892fa397b96d385ed88",
        "Ada A-4427 and Claude B-3786, 2 January 2027. Carry the release witness through container cleanup, preserving order and last failure.",
    ],
    [
        "runtime/sharing/scope.rs",
        158,
        "d40b40377eb4796163694a938755fadfa5f046244616ff624fabc27b23c03d2a",
        "Claude B-3336 and B-3337, Ada A-3902, 1 January 2027. Use native String owners and str loans at the selected runtime boundary.",
    ],
    [
        "runtime/sharing/steps.rs",
        137,
        "89f9684965de42a1da0d5076e1047f46f1181d784ecafc98370b5929d9944901",
        "Claude B-3336 and B-3337, Ada A-3902, 1 January 2027. Use native String owners and str loans at the selected runtime boundary.",
    ],
    [
        "runtime/storage/function.rs",
        112,
        "19e1df2814bd4802594939d7e145d126fcdcec1fec146205f62729c77c6b6ee8",
        "Claude 592, Ada A-2962, Rust LLD 3 §15 and 5 §17. Own a native callback until invocation or explicit release.",
    ],
    [
        "runtime/storage/guard.rs",
        106,
        "5128bb46e584f5c134a1b91f150d050ea25d26642c065539bb63bbebc6ec6f0d",
        "Claude B-3336 and B-3337, Ada A-3902, 1 January 2027. Use native String owners and str loans at the selected runtime boundary.",
    ],
    [
        "runtime/storage/native.rs",
        101,
        "bbda9a5704c1e551cbd3028c906b7daac5f20a6701c46cb07df26dbde7180bd3",
        "Claude B-2885 and 2026-12-31, Ada A-3480 and 2026-12-31, Rust HLD 6A §6 and 8. Lend a list of foreign owners as a slice of the foreign type.",
    ],
    [
        "runtime/storage/machine.rs",
        100,
        "2934417f1b67a6efb2124264d419dc429febe503c6ecb6ac9dba4f38583697ff",
        "Claude 592, Ada A-2962, Rust LLD 3 §15 and 5 §17. Isolate the seven storage and cell primitives of part 10 §5.",
    ],
    [
        "runtime/storage/place.rs",
        34,
        "7d4012370da671299e15fcdc65f1daf1014812d1aecc4f34afb0f962c4001290",
        "Claude 592, Ada A-2962, Rust LLD 3 §15 and 5 §17. Check sibling loans and saved indices on real storage.",
    ],
    [
        "runtime/storage/space.rs",
        98,
        "da318023349441a1bcb5764ce8abb0daada0be6f18fc8378b0e4c026db2aa242",
        "Claude B-3336 and B-3337, Ada A-3902, 1 January 2027. Use native String owners and str loans at the selected runtime boundary.",
    ],
    [
        "runtime/storage/unknown.rs",
        156,
        "a19c69c2db7e758c0f25514f8bfea4dbebe0be344d8e4892d0d178bd2e6cd1b4",
        "Claude B-3336 and B-3337, Ada A-3902, 1 January 2027. Borrow the stored string on inspection.",
    ],
    [
        "runtime/text/text.rs",
        117,
        "bbef6329f9e4ed519e171f9b71a477ce590b3bc7eddada39ba33209112638caf",
        "Claude B-3336 and B-3337, Ada A-3902, 1 January 2027. Use ordinary string owners and join loaned or owned parts.",
    ],
    [
        "runtime/text/words.rs",
        78,
        "1cc61dda7d49fdbd39875a1b9295fb2f5427ff8e8d4c4c0a2b1abcffb398bd26",
        "Claude B-3336 and B-3337, Ada A-3902, 1 January 2027. Use native String owners and str loans at the selected runtime boundary.",
    ],
    [
        "test/cost/lists/hand.rs",
        105,
        "c2dfb3087eb00f707e4ba5a01f1801cf475b42763a10c552dacda94eabd18d87",
        "Claude B-3336 and B-3337, Ada A-3902, 1 January 2027. Exercise the native representation in the client and hand comparisons.",
    ],
    [
        "test/cost/operations/hand.rs",
        154,
        "4e9f1c4c20ed4284e08017bbf1de3335f6c325666ee0de120450971436f1e6fc",
        "Claude B-3336 and B-3337, Ada A-3902, 1 January 2027. Exercise the native representation in the client and hand comparisons.",
    ],
    [
        "test/cost/waits/hand.rs",
        180,
        "23e0c98eecd55a23b10d196b7fc08a60e17e0ddda2841c047c408902b12117c6",
        "Claude 118 and Ada 116. Measure both the returned tree iterator and the callback against the same traversal.",
    ],
    [
        "test/programs/applications/print.rs",
        7,
        "83503b2b8276f186a9e96f9e24d29b21099b8d98c45850eac31367d9b4ec90d6",
        "Claude 511, Ada A-2901 and A-2902, Rust LLD 8. Native output for the shared applications.",
    ],
    [
        "test/support/boundary/frame.rs",
        185,
        "bf1c6cf028ae42786fb56fb28a856f58664f073347419e7b1448d7f7c9f8754e",
        "Claude 103, Rust LLD 227e284215 tests §3. Release empty registries at final retirement.",
    ],
    [
        "test/support/boundary/native.rs",
        146,
        "28f6deb371e485cae275c6605bea0ca544edd8854b51e951d332dc6a0b838040",
        "Claude B-3336 and B-3337, Ada A-3902, 1 January 2027. Exercise the native representation in the client and hand comparisons.",
    ],
    [
        "test/programs/ticket.rs",
        96,
        "ea8bcc71af22aa5cab2df53ddb72c38cafe0ab3306f6d4677e47fd9dd1f9c963",
        "Claude B-3336 and B-3337, Ada A-3902, 1 January 2027. Exercise the native representation in the client and hand comparisons.",
    ],
];

const remaining = [
    ["test/cost/basics/hand.rs", 48, "cb4e98966c1338550bdcfd6716a19bcacedacd4836a58935bc77dd8211f32f96"],
    ["test/cost/growth/hand.rs", 16, "1042a824ce4eaa40a8723e4f4beda633638e034910f4781abe69d062937e60e4"],
    ["test/cost/measure.rs", 58, "707e0124b5527d1f6f31863f84169aa9543c62413d291087e1900e29eb43dc09"],
    ["test/cost/waits/clock.rs", 26, "19fe63402f21e52aa89e4ca4a7c838a06f5f4ecd27b38adcbfdb232254b8e00d"],
    ["test/support/heap.rs", 137, "7c29a6e1c7b9a1647547451bf1653fdab604f80de0b39f640db56929b58d148c"],
];

test("all native sources match the approved or frozen inventory", () => {
    checkNativeFiles(root, approved, remaining);
});

test("the frozen inventory only shrinks", () => {
    for (const ref of ["HEAD", "HEAD^"]) {
        const previous = spawnSync("git", ["show", ref + ":./test/architecture/native.test.mjs"], {
            cwd: root,
            encoding: "utf8",
        });
        if (previous.status !== 0) {
            continue;
        }
        const rows = constants(parse(previous.stdout)).find(row => row.name.getText() === "remaining")?.initializer;
        assert.ok(rows?.elements, "missing prior native inventory " + ref);
        const frozen = new Map(
            rows.elements.map(row => {
                const [old, ...fields] = row.elements.map(field => JSON.parse(field.getText()));
                const path = old.replace(/^(test\/)?libraries\//, "$1reader/");
                return [path, [path, ...fields]];
            }),
        );
        for (const row of remaining) {
            assert.deepEqual(row, frozen.get(row[0]), row[0] + " added or changed since " + ref);
        }
    }
});

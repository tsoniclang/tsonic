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
        "reader/packages/simd/src/vector.rs",
        184,
        "f5695d858a7d31ca3041c421c4252f680d7e9db952837e5db13a269e3523fca1",
        "Claude 511, Ada A-2901 and A-2902, Rust LLD 8. SIMD operations without raw access.",
    ],
    [
        "reader/tool.rs",
        626,
        "8b12d4d04b727cb35a08db64200cf5cc32a6a7d38e0991f9d7900f4e1271d4ca",
        "Claude 560, Ada A-2940, Rust LLD 6. Inspect producer edges and validate registry archives against Cargo.lock.",
    ],
    [
        "runtime/async/sequence.rs",
        416,
        "89c3d57bc632ab2b9032eebc3fb73fad7421967ecbe23a9740acbeed50c8661d",
        "Claude 518, Ada A-2904, Rust LLD 8. Explicit sequence close without a host loop.",
    ],
    [
        "runtime/async/start.rs",
        22,
        "3a8f430167b3eec68333c91cb901e12ae51f0201889d91971a4f65c148894838",
        "Claude 529, Ada A-2909, Rust LLD 8. Forbid unsafe code at the application entry.",
    ],
    [
        "runtime/async/task.rs",
        964,
        "d241ce71852d03db60cbeb34336406d05c208febd7087f70511a2f5824d9d763",
        "Claude 585, Ada A-2961, Rust LLD 10 §2.1. Close installed and pinned tasks under the caller convention.",
    ],
    [
        "runtime/collections/slice.rs",
        105,
        "0f87009ca1184588d2b6844210ab396c077929855ce9ceeed1bf87512605209a",
        "Claude 571, Ada A-2952, Rust LLD 3 §15. Borrow the slice with checked extent and alignment.",
    ],
    [
        "runtime/fault.rs",
        169,
        "3a1c86ca5e4561744c8e3eacf8574e81eacf7a455d4860f2ab2e8920eedcea2a",
        "Claude 511, Ada A-2901 and A-2902, Rust LLD 8. Deliver checked failures through the selected driver.",
    ],
    [
        "runtime/lib.rs",
        71,
        "915b8c131d0847fd6bd801c58d27ff3bf9252960747c52a4add507cbcea88efd",
        "Claude 528, Ada A-2908, Rust LLD 8. Remove the retired Unicode module.",
    ],
    [
        "runtime/numbers/number.rs",
        96,
        "f9fffd7faa10227e79708c6a7b94c4e6733193c151f9223630c2a73894b32254",
        "LLD 2 §14. Core A-2536 approves checked 128-bit arithmetic and float bounds.",
    ],
    [
        "runtime/numbers/number_text.rs",
        340,
        "6163490b7fe2686fef2a244fe5ef587cf331824fbba3d58d584f1d9fefe454d4",
        "LLD 2 §14. Core A-2536 approves direct parsing at full signed and unsigned width.",
    ],
    [
        "runtime/numbers/small.rs",
        176,
        "ac84550b11c9ebbced8b25ab722a6c0dfc70de03620e8e13b6b24639f9ebb4ac",
        "LLD 2 §14. Core A-2536 approves one rounding from an exact unsigned magnitude.",
    ],
    [
        "runtime/sharing/block.rs",
        67,
        "e3dbbe86de00b9ea46131c9f76c53ce73e70d84d11351507efeb275558f60a8f",
        "Claude 511, Ada A-2901 and A-2902, Rust LLD 8. Retain the executor during boxed release.",
    ],
    [
        "runtime/sharing/releases.rs",
        314,
        "b7213a19c7328a1d273b0e4c426e5ddb5296397ed9e1cb919d654a89a59acdde",
        "Claude 571, Ada A-2952, Rust LLD 3 §15. Transfer owned values with their end duty and preserve checked access.",
    ],
    [
        "runtime/sharing/scope.rs",
        126,
        "bdc06506ae9bad33d852683b273b9e9a192b079e21e424717c5291fd1658d22e",
        "LLD 2 §14. Core A-2536 approves bounded job handoff, refusal cleanup and ordered joins.",
    ],
    [
        "runtime/sharing/steps.rs",
        275,
        "6edfd75c6290ad00c66ac2bc8f619a6a93d6875d2919d85f139cc5aa80197ece",
        "Claude 511, Ada A-2901 and A-2902, Rust LLD 8. Pass the executor through pending end steps.",
    ],
    [
        "runtime/storage/function.rs",
        273,
        "e55eadc0a40885d276f3e3110666b76858fca3fdbe2296f3413b9d03d1312256",
        "Claude 511, Ada A-2901 and A-2902, Rust LLD 8. Keep the selected environment and its end together.",
    ],
    [
        "runtime/storage/guard.rs",
        143,
        "460124d66241ceb60d4be1db61835d54be713c464ce2e788be06f23afa0b6574",
        "Claude 528, Ada A-2908, Rust LLD 8. Check conversion of a native failure at delivery.",
    ],
    [
        "runtime/storage/machine.rs",
        94,
        "972bb423f001a51080d1c84f806370bc1a28f979238efc6dca7870c837fc670c",
        "Claude 511, Ada A-2901 and A-2902, Rust LLD 8. Rust storage operations for the checked machine.",
    ],
    [
        "runtime/storage/unknown.rs",
        152,
        "bd432ba265be0ac272d4b11d2964fd85494e43ceeb5a76fa0482f689bc921d7a",
        "LLD 2 §14. Core A-2536 approves full unsigned values and exact numeric recovery.",
    ],
    [
        "runtime/text/text.rs",
        229,
        "9af18a5f5785d0257de1bcf90e7a6146a26d275445786a0d320815f7e8ebe075",
        "Claude 550, Ada A-2927, Rust LLD 8. Render integers in their own signed or unsigned domain.",
    ],
    [
        "runtime/text/words.rs",
        73,
        "55a28d079f4b9dbaf3d7d58a7a1420c1c8a9c8c6e997832c49b03ec582698167",
        "Claude 528, Ada A-2908, Rust LLD 8. Keep case mapping in the common text library.",
    ],
    [
        "test/cost/lists/hand.rs",
        106,
        "0fcf779adf267379008a17ff3f20474a90a5cd7e94ddcf1f316831ba50e63713",
        "Claude 511, Ada A-2901 and A-2902, Rust LLD 8. Handwritten HashMap comparison.",
    ],
    [
        "test/cost/operations/hand.rs",
        155,
        "71f719cbf927df8f6401988456a7c6fc679738a92bc303a9364a739b432e0e4f",
        "Claude 511, Ada A-2901 and A-2902, Rust LLD 8. Handwritten HashMap comparison.",
    ],
    [
        "test/cost/waits/hand.rs",
        141,
        "b105616bcfb98444873ee118fd3cce158772bd1f4f8158bc8c42f505ad72562e",
        "Claude 551, Ada A-2931, Rust LLD 8. Use the borrowed executor of the handwritten waits.",
    ],
    [
        "test/programs/applications/print.rs",
        7,
        "83503b2b8276f186a9e96f9e24d29b21099b8d98c45850eac31367d9b4ec90d6",
        "Claude 511, Ada A-2901 and A-2902, Rust LLD 8. Native output for the shared applications.",
    ],
    [
        "test/support/boundary/frame.rs",
        150,
        "5a6a477aafff8f16541577d4d949ade1da81482014c7f3ad024bbe5460d15242",
        "Claude 529, Ada A-2909, Rust LLD 8. Take the declared caller executor at registration.",
    ],
    [
        "test/support/boundary/native.rs",
        215,
        "c42082dc05c511a6f63e887b63590445930c6d44dfde145f6e625d1f6029d02e",
        "Claude 518, Ada A-2904, Rust LLD 8. Native operations of the shared clients.",
    ],
];

const remaining = [
    ["reader/packages/memory/src/index.rs", 47, "50fe7cd13fb0854dab3f1addb71c29ac096f535a23ebdc2c42a972021bc403c5"],
    ["reader/packages/pointers/src/index.rs", 101, "296e70456884348bce5b4602483bcd2fe1f5c1ec60d14cd8e35d6c3d70ed5ad4"],
    ["reader/workspace.rs", 137, "ca644d00c58f95f09c19b049f14412354beea96b796957987e855a0d5944d2c0"],
    ["runtime/async/traversal.rs", 295, "8da833457f122188c44909ba8b60b80c60475e95ee3d088214bc33accfa3e424"],
    ["runtime/collections/list.rs", 211, "811b7f7840280867e804237aa3e506dacbb604262c22bc2625b2af3b6c214c65"],
    ["runtime/sharing/atomic.rs", 47, "d2793abcb921b2a102536e60be4e95c6babc7a42cb6d1dc1d5a4423256c6e5ec"],
    ["runtime/storage/place.rs", 67, "9d3f444e11b4cda15c74e163a380509e1593d3803beaf748f3379001dd9d9ff0"],
    ["runtime/storage/space.rs", 229, "7076c0e95bb5d9eb47ea3305f1c6a4f72b6286c464a5719f3d98ac6f88b033e6"],
    ["runtime/text/needle.rs", 74, "9d162a04dd340aca1a413d75844c76bc25614132b6650de8c0a7b362625f9388"],
    ["runtime/text/position.rs", 194, "be7359c1cbf08b2542d988bba6ab7087d8149a13ba5ff76db3b434dab805b9d3"],
    ["runtime/text/split.rs", 53, "814c195789bae43bf5fa0e70022186d64ebf2a1e1b29bac779bbc83f1ce3e541"],
    ["test/cost/basics/hand.rs", 48, "cb4e98966c1338550bdcfd6716a19bcacedacd4836a58935bc77dd8211f32f96"],
    ["test/cost/growth/hand.rs", 16, "1042a824ce4eaa40a8723e4f4beda633638e034910f4781abe69d062937e60e4"],
    ["test/cost/measure.rs", 58, "707e0124b5527d1f6f31863f84169aa9543c62413d291087e1900e29eb43dc09"],
    ["test/cost/waits/clock.rs", 26, "19fe63402f21e52aa89e4ca4a7c838a06f5f4ecd27b38adcbfdb232254b8e00d"],
    ["test/programs/ticket.rs", 92, "0c80694754a954d30fbda1ea13f65318f09da6b58969c424d74b1e3f7c1dd1f6"],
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

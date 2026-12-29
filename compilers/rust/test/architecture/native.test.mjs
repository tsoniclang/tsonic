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
        "runtime/async/events.rs",
        373,
        "b4df2bcebfce1b345833b5895679d6295e79e349018fe83cc76c3f022f5137f6",
        "Claude 511, Ada A-2901 and A-2902, Rust LLD 8. Pass the selected executor through event delivery.",
    ],
    [
        "runtime/async/task.rs",
        1038,
        "95da7d92a236695931cdefe8135f946da523e21d0687ee42a1de749901e97cf4",
        "Claude 511, Ada A-2901 and A-2902, Rust LLD 8. Frame roots, ticket handoff and close on the owner.",
    ],
    [
        "runtime/fault.rs",
        169,
        "3a1c86ca5e4561744c8e3eacf8574e81eacf7a455d4860f2ab2e8920eedcea2a",
        "Claude 511, Ada A-2901 and A-2902, Rust LLD 8. Deliver checked failures through the selected driver.",
    ],
    [
        "runtime/lib.rs",
        87,
        "e7cb787bf6e7702f3062dfdaba42ff4bf77e88b2a9259155979aa7517dc8e53c",
        "Claude 511, Ada A-2901 and A-2902, Rust LLD 8. Retire the superseded map, mutex, reference counts and pattern modules.",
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
        323,
        "7f4d0936b9f4007769adc94180a315846a95b80bffeb09a096f107a4ed6557bc",
        "Claude 511, Ada A-2901 and A-2902, Rust LLD 8. Release with the caller and preserve native callback storage.",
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
        228,
        "731371ebd3d144501cb6a001157aaac2341935aa78c1261aace5581a5293e53c",
        "Claude 511, Ada A-2901 and A-2902, Rust LLD 8. Remove the retired pattern fixture.",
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
        "test/programs/applications/print.rs",
        7,
        "83503b2b8276f186a9e96f9e24d29b21099b8d98c45850eac31367d9b4ec90d6",
        "Claude 511, Ada A-2901 and A-2902, Rust LLD 8. Native output for the shared applications.",
    ],
    [
        "test/support/boundary/frame.rs",
        126,
        "56bf1a9bf19967908f363147514441c29f4adf149f1290685bfe13bbc9d146bd",
        "Claude 511, Ada A-2901 and A-2902, Rust LLD 8. Owner polling and cross-thread wake by ticket.",
    ],
    [
        "test/support/boundary/native.rs",
        216,
        "afa2361aa739ee66c6788f37b05e7e3cc58ff68fffd5639b816a72fcb6866a21",
        "Claude 511, Ada A-2901 and A-2902, Rust LLD 8. Native operations of the shared clients.",
    ],
];

const remaining = [
    ["reader/packages/memory/src/index.rs", 47, "50fe7cd13fb0854dab3f1addb71c29ac096f535a23ebdc2c42a972021bc403c5"],
    ["reader/packages/pointers/src/index.rs", 101, "296e70456884348bce5b4602483bcd2fe1f5c1ec60d14cd8e35d6c3d70ed5ad4"],
    ["reader/tool.rs", 599, "54d6f8d633454db023b2bd945402da40adce296cf3d67da64b6e88baf4d0f0e7"],
    ["reader/workspace.rs", 137, "ca644d00c58f95f09c19b049f14412354beea96b796957987e855a0d5944d2c0"],
    ["runtime/async/inbox.rs", 130, "8d98036a283a26112e6e1c4859ef834b7c6ecb55c0779d64ed460f4033fd5cfe"],
    ["runtime/async/poller.rs", 437, "f1b1e6a7cf78528b06425b08cb744d91e1fd504db8cd7eaeb4a9eeca428e819f"],
    ["runtime/async/pool.rs", 242, "1711c35d2e76881929a739fc5a54f30988198a8da7c12a1a75317cd6618f1cc6"],
    ["runtime/async/sequence.rs", 416, "b1699c67dbd81770e5b09189a8b7f7400ea5154c68a4aab28f0581398fe08fb3"],
    ["runtime/async/start.rs", 268, "2648a251164e6a7091fc249347e8e578a81aba3be7304568076450c7d764dcbd"],
    ["runtime/async/times.rs", 248, "0fcf491bd1846b4a9586da31df923113792567895695e5c0342ee29f421f8ba3"],
    ["runtime/async/traversal.rs", 295, "8da833457f122188c44909ba8b60b80c60475e95ee3d088214bc33accfa3e424"],
    ["runtime/async/turns.rs", 384, "1886b5e2d42fad25be8a911aa965cebb983e00493703effd210f7cfd9aa90cae"],
    ["runtime/async/wait.rs", 335, "94cc6f0bc710f7a5fcfac90e3010c51c443652501cda7d8c27b6edb12811a572"],
    ["runtime/collections/list.rs", 211, "811b7f7840280867e804237aa3e506dacbb604262c22bc2625b2af3b6c214c65"],
    ["runtime/collections/slice.rs", 130, "69118889389c981c6f915e391fc9edfa2d583492a0c9974776727eac8927c3a0"],
    ["runtime/sharing/atomic.rs", 47, "d2793abcb921b2a102536e60be4e95c6babc7a42cb6d1dc1d5a4423256c6e5ec"],
    ["runtime/storage/guard.rs", 143, "1fbe311a5d188a76c6a828eb7f1915c892c766e4359af4d1721353e0936a5c73"],
    ["runtime/storage/place.rs", 67, "9d3f444e11b4cda15c74e163a380509e1593d3803beaf748f3379001dd9d9ff0"],
    ["runtime/storage/space.rs", 229, "7076c0e95bb5d9eb47ea3305f1c6a4f72b6286c464a5719f3d98ac6f88b033e6"],
    ["runtime/text/needle.rs", 74, "9d162a04dd340aca1a413d75844c76bc25614132b6650de8c0a7b362625f9388"],
    ["runtime/text/position.rs", 194, "be7359c1cbf08b2542d988bba6ab7087d8149a13ba5ff76db3b434dab805b9d3"],
    ["runtime/text/split.rs", 53, "814c195789bae43bf5fa0e70022186d64ebf2a1e1b29bac779bbc83f1ce3e541"],
    ["runtime/text/unicode.rs", 457, "6e562fb3aec6eadb68bd28950ec5397810ab0abf88583d976e6f1474bf995e0b"],
    ["runtime/text/words.rs", 129, "ab8fd0ee1a50a1dac38a0bd74b9a9e7198bfe99363525308546afad3e47e7c16"],
    ["test/cost/basics/hand.rs", 48, "cb4e98966c1338550bdcfd6716a19bcacedacd4836a58935bc77dd8211f32f96"],
    ["test/cost/growth/hand.rs", 16, "1042a824ce4eaa40a8723e4f4beda633638e034910f4781abe69d062937e60e4"],
    ["test/cost/measure.rs", 58, "707e0124b5527d1f6f31863f84169aa9543c62413d291087e1900e29eb43dc09"],
    ["test/cost/waits/clock.rs", 26, "19fe63402f21e52aa89e4ca4a7c838a06f5f4ecd27b38adcbfdb232254b8e00d"],
    ["test/cost/waits/hand.rs", 142, "1945c1549905e9a81c5ad4611094690922ef5a62c38669287429a16d1df9cb86"],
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

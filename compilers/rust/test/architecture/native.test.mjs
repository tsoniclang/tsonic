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
        "runtime/collections/list.rs",
        211,
        "043ad2b69a2ec22b856e593f0c5fe9a5bd76a7957313739c6e4b3dda5aaebcbe",
        "Claude and Ada, Jeswin B-3276, 2027-01-01. Rust HLD 1 rule 30, site arguments removed, 6d260fb570.",
    ],
    [
        "runtime/text/needle.rs",
        74,
        "a7807c82ef3681d0c759aacee8a2c1932bff790587aadcd85566880e5425fffd",
        "Claude and Ada, Jeswin B-3276, 2027-01-01. Rust HLD 1 rule 30, site arguments removed, 6d260fb570.",
    ],
    [
        "runtime/text/position.rs",
        188,
        "62646ac215d4b4c37cd6ad45759e4350b6f4eb08b1ca4cf65e0126bc984b91e6",
        "Claude and Ada, Jeswin B-3276, 2027-01-01. Rust HLD 1 rule 30, site arguments removed, 6d260fb570.",
    ],
    [
        "runtime/text/split.rs",
        53,
        "dbfe7833688c00b469dfa62c2ee8fc704684b1b9345112da40786c4f4f92ac92",
        "Claude and Ada, Jeswin B-3276, 2027-01-01. Rust HLD 1 rule 30, site arguments removed, 6d260fb570.",
    ],
    [
        "reader/tool.rs",
        968,
        "a67f1c692d49145c67ee2c77021cfc8cdbbc4a9d0099c2c958a816fa80f719b6",
        "Juno and Ada 2026-12-31, Rust HLD 6 and 7 and reader LLD. Select the root library by manifest identity and other packages by active direct edges. Preserve Cargo features and host tools.",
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
        "25e65ff6d22b20443864cceee97ec09d1c6a0533d0bc52fb8372162954ea527c",
        "Claude and Ada 2026-12-30, Rust LLD 5 §17. Explicit sequence close, and an end that receives the executor. Row 30 only, 41b22fa423..6d260fb570. Jeswin 2026-12-31 18:59, Ada A-3703, Claude 199. Omit language locations and preserve native origins.",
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
        "ac9538418a7ce952d4d0a3c9fe63f9fe23517375c755f22886ad7bda3d7c874d",
        "Claude and Ada 2026-12-30, Rust LLD 5 §17. Close the child once. An unclaimed result keeps its executor for its end. Row 30 only, 41b22fa423..6d260fb570. Jeswin 2026-12-31 18:59, Ada A-3703, Claude 199. Omit language locations and preserve native origins.",
    ],
    [
        "runtime/async/traversal.rs",
        104,
        "b297949d232427705ea4c9027d93ba82d09906df7a3cd75b9d441af16cdcd753",
        "Claude 2026-12-30, Ada A-3368, Rust LLD 5 §17. The traversal closes its source once. Row 30 only, 41b22fa423..6d260fb570. Jeswin 2026-12-31 18:59, Ada A-3703, Claude 199. Omit language locations and preserve native origins.",
    ],
    [
        "runtime/collections/slice.rs",
        151,
        "276782436272f056584fde03a524b0463858b8671f70351e686e5bad16f3ebee",
        "Juno and Ada 2026-12-31, Rust LLD 3 §15 and HLD 6B §1. Claude 246, 248 and Ada 176, 179, rule 51. One immediate element read preserves the length limit and bounds failure. Borrow slices with checked extent and alignment. Copy numeric lanes in order and skip address formation for empty lanes. Row 30 only, 41b22fa423..6d260fb570. Jeswin 2026-12-31 18:59, Ada A-3703, Claude 199. Omit language locations and preserve native origins.",
    ],
    [
        "runtime/fault.rs",
        191,
        "384728cd409563e1004ee75deb94689ae2fc86836326c9408f0500e2b4a55a34",
        "Claude 511, Ada A-2901 and A-2902, Rust LLD 8. Deliver checked failures through the selected driver. Row 30 only, 41b22fa423..6d260fb570. Jeswin 2026-12-31 18:59, Ada A-3703, Claude 199. Omit language locations and preserve native origins.",
    ],
    [
        "runtime/lib.rs",
        74,
        "0b4643e48f6df90a9863b6129520382a3ee220b92fcda74e3e4b90b291c5e6bd",
        "Claude 592 and 2026-12-31, Ada A-2962, A-3300 and 2026-12-31, Rust LLD 3 §11 and §15, 5 §17. Export the typed walk and OwnedWith.",
    ],
    [
        "runtime/numbers/number.rs",
        96,
        "92ec876a7a76da0cd738435545336617b0def6454beaf6efd349499f5f79f1c6",
        "LLD 2 §14. Core A-2536 approves checked 128-bit arithmetic and float bounds. Row 30 only, 41b22fa423..6d260fb570. Jeswin 2026-12-31 18:59, Ada A-3703, Claude 199. Omit language locations and preserve native origins.",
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
        41,
        "fde4f809ca1e76f283e80cd0de03715b643ecda6064ec28ba5e7ee9198d6d27d",
        "Claude 592, Ada A-2962, Rust LLD 3 §15 and 5 §17. Keep recursive payloads in owned boxes.",
    ],
    [
        "runtime/sharing/releases.rs",
        374,
        "345ed8d6184cbe78894fcc0e19fb3ec8eec645a66466c749747e928c4a83f230",
        "Claude 571 and 2026-12-30, Ada A-2952 and A-3300, Rust LLD 3 §11 and §15. Transfer owned values with their end duty, also one that needs an executor. Row 30 only, 41b22fa423..6d260fb570. Jeswin 2026-12-31 18:59, Ada A-3703, Claude 199. Omit language locations and preserve native origins.",
    ],
    [
        "runtime/sharing/scope.rs",
        158,
        "fcba476f412c25f1df74e33281d90a479b665976b7add91226db03b988108408",
        "Reviewed 2026-12-31, Ada 071 and Claude 049, Rust LLD 2 §14. One-shot job handoff, refusal cleanup and ordered joins.",
    ],
    [
        "runtime/sharing/steps.rs",
        137,
        "4dfe0e15296a619db78ec8613239f89c036a3434abad2e3b9c665b54a50d6d71",
        "Claude 592, Ada A-2962, Rust LLD 3 §15 and 5 §17. Use typed work items for iterative release after failure. Row 30 only, 41b22fa423..6d260fb570. Jeswin 2026-12-31 18:59, Ada A-3703, Claude 199. Omit language locations and preserve native origins.",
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
        "c8469b9ea426b51f0a40eb313bb2286d11e80d3f965a5c4786f20a9ebc619fe5",
        "Claude 528, Ada A-2908, Rust LLD 8. Check conversion of a native failure at delivery. The storage of foreign owners stands in native.rs. Row 30 only, 41b22fa423..6d260fb570. Jeswin 2026-12-31 18:59, Ada A-3703, Claude 199. Omit language locations and preserve native origins.",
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
        "102ae7cb68b3a00b4270565a684643057dcdc5b569ea35e5b61bfa01a1703eb1",
        "Claude 592, Ada A-2962, Rust LLD 3 §15 and 5 §17. Use borrowed slices and the empty array representation.",
    ],
    [
        "runtime/storage/unknown.rs",
        152,
        "bd432ba265be0ac272d4b11d2964fd85494e43ceeb5a76fa0482f689bc921d7a",
        "LLD 2 §14. Core A-2536 approves full unsigned values and exact numeric recovery.",
    ],
    [
        "runtime/text/text.rs",
        271,
        "c7ac61e3766daf088198478ac4648d88045afecdd3e13d20090d7faeafdf7aff",
        "Ada and Juno 118, 31 December 2026, Claude B-3060 and B-3061. Check a range against its current view once and share its backing text. Row 30 only, 41b22fa423..6d260fb570. Jeswin 2026-12-31 18:59, Ada A-3703, Claude 199. Omit language locations and preserve native origins.",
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
        "1f03e098da78c3cb0ec2a966e0e7a0ca4459296dc33efd0bd8501ac8e0946bf9",
        "Claude 99 and 2026-12-30, Ada via 102, Rust LLD c414e895dc tests §3. Keep turn delivery in the driver.",
    ],
    [
        "test/programs/ticket.rs",
        96,
        "b9fa4cc0426a9154e69cbd5183b64454f3b1ed7d46b037d8c43ce6de966b906f",
        "Claude 2026-12-31, test code without unsafe, Rust LLD 05-tasks-and-threads. A wait polls once more to leave its waker. A poll with the closing context stays an error.",
    ],
];

const remaining = [
    ["runtime/sharing/atomic.rs", 47, "d2793abcb921b2a102536e60be4e95c6babc7a42cb6d1dc1d5a4423256c6e5ec"],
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

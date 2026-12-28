import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import test from "node:test";

const root = fileURLToPath(new URL("../../", import.meta.url));
const shared = new URL("../test/architecture/native-files.mjs", import.meta.resolve("@tsonic/host/build"));
const { checkNativeFiles } = await import(shared.href);

const approved = [];
const remaining = [
    ["libraries/packages/memory/src/index.rs", 47, "50fe7cd13fb0854dab3f1addb71c29ac096f535a23ebdc2c42a972021bc403c5"],
    ["libraries/packages/pointers/src/index.rs", 101, "296e70456884348bce5b4602483bcd2fe1f5c1ec60d14cd8e35d6c3d70ed5ad4"],
    ["libraries/packages/simd/src/vector.rs", 220, "69dc347f068b79ec35bded72a78fbce1732f943aa7638de225093b3937a3bced"],
    ["libraries/tool.rs", 599, "54d6f8d633454db023b2bd945402da40adce296cf3d67da64b6e88baf4d0f0e7"],
    ["libraries/workspace.rs", 137, "ca644d00c58f95f09c19b049f14412354beea96b796957987e855a0d5944d2c0"],
    ["platform/backend/format.rs", 44, "1cf0997f4d76b96827585e3b39796da5aa0393195c8d77224bfa69074f9299b1"],
    ["platform/ieee.rs", 22, "169e51f7b407ad1a08aa5a51b5e8415e32f6b747a845a5a29617e044cdc77d49"],
    ["platform/strings.rs", 47, "e9d080ead4bab82d09bff514ae29e33bc0677655a6f4cc27f20a37dad53a0649"],
    ["platform/wide.rs", 363, "c8dd227238cbe1378f3821cff320756db4dc9a1cd5ca66f7e1e00f00bf2b3308"],
    ["runtime/async/events.rs", 372, "ac85a012991adf49e2cd6056e8e3fdb9aecb2d7b730857e6c6716a662ca8d5e2"],
    ["runtime/async/inbox.rs", 130, "8d98036a283a26112e6e1c4859ef834b7c6ecb55c0779d64ed460f4033fd5cfe"],
    ["runtime/async/poller.rs", 437, "f1b1e6a7cf78528b06425b08cb744d91e1fd504db8cd7eaeb4a9eeca428e819f"],
    ["runtime/async/pool.rs", 242, "478621e731d08c427f5530d736a7cbca1c963fb8933cf8135b0e055b6a1a4bb9"],
    ["runtime/async/sequence.rs", 416, "b1699c67dbd81770e5b09189a8b7f7400ea5154c68a4aab28f0581398fe08fb3"],
    ["runtime/async/start.rs", 268, "2648a251164e6a7091fc249347e8e578a81aba3be7304568076450c7d764dcbd"],
    ["runtime/async/task.rs", 440, "76b364d616ec9eecc7a0dbe66c68f40b229c5deb53b034d1bc959711770a9733"],
    ["runtime/async/times.rs", 248, "0fcf491bd1846b4a9586da31df923113792567895695e5c0342ee29f421f8ba3"],
    ["runtime/async/traversal.rs", 295, "8da833457f122188c44909ba8b60b80c60475e95ee3d088214bc33accfa3e424"],
    ["runtime/async/turns.rs", 384, "1886b5e2d42fad25be8a911aa965cebb983e00493703effd210f7cfd9aa90cae"],
    ["runtime/async/wait.rs", 335, "67ab99798e0d6ae46432b102f1df99368bc953f52692351c082366f379ba49bd"],
    ["runtime/collections/list.rs", 211, "811b7f7840280867e804237aa3e506dacbb604262c22bc2625b2af3b6c214c65"],
    ["runtime/collections/map.rs", 567, "721c0d1436ba59e3b02ea76c13c03aedb64ebd0e4ae05c4574d017a0968c6d11"],
    ["runtime/collections/slice.rs", 130, "69118889389c981c6f915e391fc9edfa2d583492a0c9974776727eac8927c3a0"],
    ["runtime/fault.rs", 138, "a8ab2d7b0e914d131535d528015b6b10367895a3a1db431c4bbcd27742aa1fb3"],
    ["runtime/lib.rs", 102, "f41fbec8f6250a3b27d928dc926726496848b399779f232fcd965a627064afdb"],
    ["runtime/numbers/number.rs", 94, "75793a6f7275581dd7e8dd0ac369b1c2f7baf8243214cdad25ca6c85c4b304fc"],
    ["runtime/numbers/number_text.rs", 340, "5b3be5a44c85071c80b3dd4f898c21f67b95640eac6365228f0d42b4929ca278"],
    ["runtime/numbers/small.rs", 168, "350713701195f76a727a31ec49b1e689c4fffd380f76091557648bd14e8fde46"],
    ["runtime/sharing/atomic.rs", 47, "d2793abcb921b2a102536e60be4e95c6babc7a42cb6d1dc1d5a4423256c6e5ec"],
    ["runtime/sharing/block.rs", 67, "47500ebeaab797a59abf67f5dba5b7fbb4e74dd291e1af560deff0df6e7ff950"],
    ["runtime/sharing/count.rs", 63, "f17a5737b1976d3303892518a5a606d4f3be192a728839b56842711540a944b2"],
    ["runtime/sharing/mutex.rs", 85, "59fa2a5a7c520a8d5e5e4d931cc1f309de939668cfd5b2243c63f72b40cc078f"],
    ["runtime/sharing/releases.rs", 219, "f3bf7282a7307090e06b2b68380e487e6048ea853106c72bd8133427c457b927"],
    ["runtime/sharing/shared.rs", 219, "ffa387c2faa8c6d7b1ddf107671d6e4c88da046576239a5e8f567bf5626025a1"],
    ["runtime/sharing/steps.rs", 227, "98d33e8529b250f98562fa29915852aba0c8652beb87f6f36e19dd503940701b"],
    ["runtime/storage/function.rs", 218, "4274dc0145dbf3d250f92f3455bfe5843e93e00d108a8d92872f4f7c405efca3"],
    ["runtime/storage/guard.rs", 202, "64ab5af576d536540f3d1896a10e97782e2c6ae74ebb5a5d7ec05377db6c4d02"],
    ["runtime/storage/place.rs", 67, "9d3f444e11b4cda15c74e163a380509e1593d3803beaf748f3379001dd9d9ff0"],
    ["runtime/storage/space.rs", 229, "7076c0e95bb5d9eb47ea3305f1c6a4f72b6286c464a5719f3d98ac6f88b033e6"],
    ["runtime/storage/unknown.rs", 140, "490aedb53f0b9a49b224f8ecab7d3bc70141c3d6884b18d10d0f9351f00ba1d6"],
    ["runtime/text/needle.rs", 74, "9d162a04dd340aca1a413d75844c76bc25614132b6650de8c0a7b362625f9388"],
    ["runtime/text/pattern.rs", 267, "6bac89b4adc5ad5a35611b9e7de826bd5cef6475bff1b0e049102508ab48f905"],
    ["runtime/text/pattern_create.rs", 40, "20c145d026e6e67fbab78ca833514d2b596af69ec700c6e28e6700f9ee264603"],
    ["runtime/text/pattern_matches.rs", 41, "2570d88e9be485da2b8fd6d76957f72f688036c5bb320ded2fc5e44f00e784fd"],
    ["runtime/text/pattern_search.rs", 385, "6e9d34567553e1ebe38b048a58b11e1eb0a6b6241566054563f9950b28dc2729"],
    ["runtime/text/pattern_steps.rs", 400, "1de0346c834b47bfe0a2f20b9bed46360264b1089c64c52209501aa53b54a9dd"],
    ["runtime/text/position.rs", 188, "6288500675206ba4fd01059641453b4c7f9f2f1b7d9e2c42bd7439be27b831e3"],
    ["runtime/text/split.rs", 53, "814c195789bae43bf5fa0e70022186d64ebf2a1e1b29bac779bbc83f1ce3e541"],
    ["runtime/text/text.rs", 232, "38114fede0e8d184ba12775c75bc3d324a5e24bbb10f88d22b2c26dce60e6827"],
    ["runtime/text/unicode.rs", 457, "6e562fb3aec6eadb68bd28950ec5397810ab0abf88583d976e6f1474bf995e0b"],
    ["runtime/text/words.rs", 129, "ab8fd0ee1a50a1dac38a0bd74b9a9e7198bfe99363525308546afad3e47e7c16"],
    ["test/cost/basics/hand.rs", 48, "cb4e98966c1338550bdcfd6716a19bcacedacd4836a58935bc77dd8211f32f96"],
    ["test/cost/growth/hand.rs", 16, "1042a824ce4eaa40a8723e4f4beda633638e034910f4781abe69d062937e60e4"],
    ["test/cost/lists/hand.rs", 109, "a6d8b8f5bbc3f579dc97e8091d712c575842140dbc4770cfdcf1657cd65613e0"],
    ["test/cost/measure.rs", 58, "707e0124b5527d1f6f31863f84169aa9543c62413d291087e1900e29eb43dc09"],
    ["test/cost/operations/hand.rs", 157, "41dd9e82b04726dbf4aa3c45bcce1bd4f07f5c2cf5e4274087c3959094142240"],
    ["test/cost/waits/clock.rs", 26, "19fe63402f21e52aa89e4ca4a7c838a06f5f4ecd27b38adcbfdb232254b8e00d"],
    ["test/cost/waits/hand.rs", 142, "1945c1549905e9a81c5ad4611094690922ef5a62c38669287429a16d1df9cb86"],
    ["test/programs/ticket.rs", 92, "0c80694754a954d30fbda1ea13f65318f09da6b58969c424d74b1e3f7c1dd1f6"],
    ["test/support/boundary/native.rs", 217, "83fc53c4883fecc987ebf3a77fbbc26b2a5509c2722977bc181833a8b59130c9"],
    ["test/support/heap.rs", 137, "7c29a6e1c7b9a1647547451bf1653fdab604f80de0b39f640db56929b58d148c"]
];

test("all native sources match the approved or frozen inventory", () => {
    checkNativeFiles(root, approved, remaining);
});

test("the frozen inventory only shrinks", () => {
    for (const ref of ["HEAD", "HEAD^"]) {
        const previous = spawnSync("git", ["show", ref + ":test/architecture/native.test.mjs"], { cwd: root, encoding: "utf8" });
        if (previous.status !== 0) continue;
        const rows = previous.stdout.match(/const remaining = (\[[\s\S]*?\]);/);
        assert.ok(rows, "missing prior native inventory " + ref);
        const frozen = new Map(JSON.parse(rows[1]).map(row => [row[0], row]));
        for (const row of remaining) assert.deepEqual(row, frozen.get(row[0]), row[0] + " added or changed since " + ref);
    }
});

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { pathToFileURL } from "node:url";

const root = resolve(import.meta.dirname, "../..");
const compiler = process.env.TSONIC_ROOT ?? join(root, "../tsonic");
const moduleFile = join(compiler, "test/architecture/native-files.mjs");
const { checkNativeFiles } = await import(pathToFileURL(moduleFile).href);

const approved = [];
// Frozen unapproved source. Retire a row with its file. Never add rows here.
const remaining = [
    ["gpu/src/__init__.mojo", 0, "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855"],
    ["gpu/src/atomics.mojo", 62, "1b112f83863f62e6986eb1fef151a2de1c59688054bb35b145d79026741fb7a4"],
    ["gpu/src/cooperate.mojo", 125, "a2e272069bf0920d38f50bd51a38e4be7a0eae86a94467e429fd5f169c1de94a"],
    ["gpu/src/device.mojo", 318, "572ed64a86851857759505163a368908852e8a6724c75b0d464ffbab0dafb5b8"],
    ["gpu/src/math.mojo", 129, "b4a07037f6663f5b5b317f5099ea1fa99954ff88bcf10d7a2fe0462d53599fef"],
    ["gpu/src/memory.mojo", 484, "8cf309e595a7ad46e3c6d2e7b72c9449ad76bfaa53757868f063d43a0c65150a"],
    ["gpu/src/native.mojo", 136, "ef2f646327b8e68deb637da0293d69e8227b75bc7183b56410e2a0ef60c9a924"],
    ["gpu/src/schedule.mojo", 171, "5ec1f1a586a121c2475b790780b19152af17d5d2eed4ddd321b21fedd2221308"],
    ["gpu/src/shape.mojo", 100, "035f374a1594aeef7ed0d6414545dbaf1f00d5dd9c2c285cad84a8d4b0dcc86e"],
    ["gpu/src/transfer.mojo", 170, "087173cd8355cd36fada1c31dfad304f5f931df51fd3ec144194b9602c2ca636"],
    ["gpu/test/cost/checked.mojo", 407, "495bc045a1d0c32cd622ef9516fa6ba7c0b1eb827040899a7e6fa60a1d8b10c2"],
    ["gpu/test/native/kernel.mojo", 186, "5686b13c4bbb394dcac5e7471b5b54c98c45208f61e54bff2e8da4f45d543811"],
    ["gpu/test/native/waves.mojo", 95, "d30286cf72db9858a1fcb968817fe06437e7aef49fc3b7a1b5e7d83f2fa6970a"],
    ["json/src/__init__.mojo", 0, "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855"],
    ["json/src/native.rs", 4, "2efd2d04185cb2e362ba6675c7f414f33b817215a140cb57531b0b05a7279ecf"],
    ["json/src/units.cs", 34, "7afa32fd5783c9193495af43182b2599fbc9a36db0246154263aa655e1b10111"],
    ["json/src/units.mojo", 48, "f7c360adfe163f8be15d04e00dbce194a4a43ee04b26e087565025c6670b6c53"],
    ["json/src/units.rs", 41, "d262ec28bcb6b97aff22bcf5da17f13334f38d763f858aaed313a4f3fef0362e"],
    ["json/test/cost/json.cs", 51, "7a811fd9e6a4c2f90a2671332a5868d0cb4e7f32f17291f1185aa8147643ebab"],
    ["json/test/cost/json.mojo", 126, "90afa04040fa7afaf52a9371e4fa74dfe2eb143be4317a4e3bf840ba69216ac4"],
    ["json/test/cost/json.rs", 56, "ed0f4fab5fcfbe0f3d4ad49969b6c4e26814e8c0f16b951b3857ff2c042c8011"],
    ["json/test/native/Probe.cs", 62, "03ea7d755bb038d56cef8037c624fefd1aba93f185f8614cf1eb70c80fb46f9f"],
    ["json/test/native/probe.rs", 29, "e32c36208d6b921ee7b382e2b4e5324b6b9d1fd93cdc9857a7ed7391ffdd3814"],
    ["memory/src/__init__.mojo", 0, "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855"],
    ["memory/src/index.cs", 36, "51a378645e30fe2cbba538664ade6fae9e4c639284e6f071de7f912ed79701ca"],
    ["memory/src/index.mojo", 12, "c7c11b225e0e3bf5d89c4f8bbbcd6642f8ab91ca17f57f900b7d5e1467dfb01c"],
    ["memory/src/index.rs", 35, "5ecf706ba0718cf6d303b4994dd822a1cb93db16603fb66bc1db4fac127842d6"],
    ["memory/src/native.rs", 4, "12b9c2fd805c4cb2716b1743158cc37a692bf3c0de48b2e36ac62ac96152ceef"],
    ["memory/test/cost/memory.cs", 33, "879a0a4c2bf1f32e16fe65599ae9a29013bcde083f02ff2f271d74deaab86c5f"],
    ["memory/test/cost/memory.mojo", 40, "1bcf5093e2522a50b09db9f11c4184075514a2c1e80db070d67d420047884b11"],
    ["memory/test/cost/memory.rs", 42, "2bc52f3c1e6abeb1a038b0993292db765c215fbbdb033eb553885caa3b733956"],
    ["memory/test/native/Probe.cs", 83, "ae53a6d01c2f16b37d31a3bf3111b1d1d5b5fbb750d70a15580f108bcb1e1a17"],
    ["memory/test/native/probe.rs", 18, "673350b3c2c111a3043a836d2d621dc556223a3b48f2a5366c10ffe524273485"],
    ["pointers/src/__init__.mojo", 0, "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855"],
    ["pointers/src/index.cs", 89, "d77873c639212b85f3b40c5bdf336f995e31c438f40554c2845c96718d6d8036"],
    ["pointers/src/index.mojo", 60, "97a9f5a9bee7d94d16b8b1d11c6c52e168b1277adb253091d03e15e6a2834e1a"],
    ["pointers/src/index.rs", 91, "5917f07cba186cd08f34c6e47dbe9648d5b6b227c41027192b02254d99b7420c"],
    ["pointers/src/native.rs", 4, "12b9c2fd805c4cb2716b1743158cc37a692bf3c0de48b2e36ac62ac96152ceef"],
    ["pointers/test/cost/pointers.cs", 59, "e944d53eeb1ea025d168ba528435d21fbef06383607862385aa0a891ebe1e4f0"],
    ["pointers/test/cost/pointers.mojo", 77, "cc696f538c06420b0da786d35e58fb073f106e1850efc3eba28de9ea236205c8"],
    ["pointers/test/cost/pointers.rs", 47, "9cdd7d836b21260008cf863f602d683756200afcc50ae83347c8391e3cb3bf8c"],
    ["pointers/test/native/Probe.cs", 138, "f915be23d1f403069fb90426d115b6fa1773ab97e54961779fc9d7f01489368d"],
    ["pointers/test/native/probe.rs", 42, "5b930ca09f8c6d850276bb59d619430675f86f18fa0176557cc2f9c87425e565"],
    ["simd/src/__init__.mojo", 0, "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855"],
    ["simd/src/native.rs", 6, "9a73a6a66e6346e0e17515a4c0094d5217ae902ae92ecd651ac821ced39c6e89"],
    ["simd/src/vector.cs", 533, "1de71a3f6f4ced6c6ce147006ee2efc247f69a5e12ff505a5c0f14e7200c7d6b"],
    ["simd/src/vector.mojo", 235, "cc00a8a632f2c157a98cef59840ae765f3ccf7a530279defeb4c5a63bd598ea5"],
    ["simd/src/vector.rs", 276, "0016cc522c168289ae21faf149ea490e49ad36fd077398bd41cac4ab08d6bce9"],
    ["simd/src/whole.cs", 84, "94367139cb7cb13c153729b827d79ffc22fb003432075d930ee84aa6a9eb9b96"],
    ["simd/src/whole.mojo", 51, "7880e49466c76fceb89fcc3ca0a69b21a1e590baa9a8ac2f2fa854d3769aee50"],
    ["simd/src/whole.rs", 27, "c3a055d172931bde023e67f1ca60105d62e931f894ecb9cdcb9922a472a9a09c"],
    ["simd/test/control.mojo", 71, "4b177dc46caab8bf1c059f2b647f207c4a2f84b6b8cbed96d6c46b84be5794dc"],
    ["simd/test/control.rs", 73, "7001c44332c2b748493c35d8a4faad68919714c4d624c40307847f3e50a6aa30"],
    ["simd/test/native/Probe.cs", 173, "cfcad45eb681da6a3896e527bb26e170cba5a131f169e6941f9eb77d2dd3a3e9"],
    ["simd/test/native/Speed.cs", 152, "0c572981b5af1538b0fa9817fba2d6c86e5de621ab4d79728ab260ed6e3b2d8c"],
    ["simd/test/native/probe.rs", 46, "3206b98782039583ed0296aa08f6de77c72f6d7616208efdea6ff15640b6a54b"],
];

checkNativeFiles(root, approved, remaining);
if (process.argv.includes("--publish")) {
    const folder = process.cwd();
    const prefix = relative(root, folder);
    assert(!prefix.startsWith(".."), "Run from the package being published");
    const { files } = JSON.parse(readFileSync(join(folder, "package.json"), "utf8"));
    assert(Array.isArray(files) && files.length > 0, "Explicit package contents required");
    const published = files.map(file => {
        assert(/^[a-zA-Z0-9_-][a-zA-Z0-9_.-]*(?:\/[a-zA-Z0-9_.-]+)*$/.test(file)
            && !file.split("/").some(part => part === "." || part === ".."), "Expected an exact package path");
        return join(prefix, file);
    });
    for (const [path] of remaining) {
        assert(!published.some(file => path === file || path.startsWith(file + "/")),
            "Unapproved native file in package " + path);
    }
}

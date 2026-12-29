import { toBytes } from "common:text";
// LLD-crypto §5. All expected digests are fixed independently of the program.
import { timingSafeEqual } from "./hash/compare";
import { Engine } from "./hash/engine";
import { digest } from "./hash/digest";
import { Sha256, sha256 } from "./hash/sha256";
import { Mac, mac } from "./hash/mac";
import { hkdf, pbkdf2 } from "./hash/derive";

function bytes(text: string): uint8[] {
    let result: uint8[] = [];
    let high: uint32 = 0;
    let first = true;
    for (const character of text) {
        const c = character.code;
        const nibble = c <= 57 ? c - 48 : c - 87;
        if (first) {
            high = nibble << 4;
        } else {
            result.push(uint8(high | nibble));
        }
        first = !first;
    }
    if (!first) {
        throw new Error("Odd hex length");
    }
    return move(result);
}

function check(label: string, value: Slice<uint8>, hex: string): void {
    const expected = bytes(hex);
    if (value.len() !== expected.len()) {
        throw new Error(label + " length");
    }
    for (let i: uint32 = 0; i < value.len(); i += 1) {
        if (value[i] !== expected[i]) {
            throw new Error(label);
        }
    }
}

function vector(name: string, message: string, answer: string): void {
    const data = bytes(message);
    check(name, digest(name, data), answer);
    const at = data.len() / 2;
    let state = new Engine(name);
    state.update(data.slice(0, at));
    let other = state.copy();
    state.update(data.slice(at, data.len()));
    check(name + " parts", state.digest(), answer);
    check(name + " repeat", state.digest(), answer);
    other.update(data.slice(at, data.len()));
    check(name + " copy", other.digest(), answer);
}

function keyed(name: string, key: string, data: string, answer: string): void {
    const prepared = new Mac(name, bytes(key));
    check("HMAC " + name, prepared.sign(bytes(data)), answer);
    const paddedKey = bytes("ff" + key + "ff");
    const paddedData = bytes("ee" + data + "ee");
    check(
        "complete HMAC " + name,
        mac(name, paddedKey.slice(1, paddedKey.len() - 1), paddedData.slice(1, paddedData.len() - 1)),
        answer,
    );
}

// CAVP shabytetestvectors.zip, SHA*ShortMsg.rsp. Lengths in the files count bits.
function nist(): void {
    vector("sha1", "", "da39a3ee5e6b4b0d3255bfef95601890afd80709");
    vector(
        "sha1",
        "ec6b4a88713df27c0f2d02e738b69db43abda3921317259c864c1c386e9a5a3f533dc05f3beeb2bec2aac8e06db4c6cb3cddcf697e03d5",
        "a7272e2308622ff7a339460adc61efd0ea8dabdc",
    );
    vector("sha256", "", "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855");
    vector(
        "sha256",
        "3ebfb06db8c38d5ba037f1363e118550aad94606e26835a01af05078533cc25f2f39573c04b632f62f68c294ab31f2a3e2a1a0d8c2be51",
        "6595a2ef537a69ba8583dfbf7f5bec0ab1f93ce4c8ee1916eff44a93af5749c4",
    );
    vector(
        "sha256",
        "2d52447d1244d2ebc28650e7b05654bad35b3a68eedc7f8515306b496d75f3e73385dd1b002625024b81a02f2fd6dffb6e6d561cb7d0bd7a",
        "cfb88d6faf2de3a69d36195acec2e255e2af2b7d933997f348e09f6ce5758360",
    );
    vector(
        "sha256",
        "e2f76e97606a872e317439f1a03fcd92e632e5bd4e7cbc4e97f1afc19a16fde92d77cbe546416b51640cddb92af996534dfd81edb17c4424cf1ac4d75aceeb",
        "18041bd4665083001fba8c5411d2d748e8abbfdcdfd9218cb02b68a78e7d4c23",
    );
    vector(
        "sha256",
        "5a86b737eaea8ee976a0a24da63e7ed7eefad18a101c1211e2b3650c5187c2a8a650547208251f6d4237e661c7bf4c77f335390394c37fa1a9f9be836ac28509",
        "42e61e174fbb3897d6dd6cef3dd2802fe67b331953b06114a65c772859dfc1aa",
    );
    vector(
        "sha384",
        "",
        "38b060a751ac96384cd9327eb1b1e36a21fdb71114be07434c0cc7bf63f6e1da274edebfe76f65fbd51ad2f14898b95b",
    );
    vector(
        "sha384",
        "a04f390a9cc2effad05db80d9076a8d4b6cc8bba97b27b423670b290b8e69c2b187230011c1481ac88d090f39154659494db5e410851c6e8b2b8a93717cae76037e0881978124fe7e1a0929d8891491f4e99646cc94062dc82411fa66130eda46560e75b98048236439465125e737b",
        "e7089d72945cef851e689b4409cfb63d135f0b5cdfb0dac6c3a292dd70371ab4b79da1997d7992906ac7213502662920",
    );
    vector(
        "sha384",
        "f419494c3c6d0727b3395a483a2167182a7252f4fd099c2d4b71b053f94bb8b3adf3b51e8460cfec084ce9415c95798fbae4975c208c544645b54c44d2b97f2ecfce5c805be61f5ba1d35dcc07afdd51a87baa990506668cf710e18be9b0ebf943f366fa29c69f7a6616de72a3353b66",
        "aead8688c58c6ba4e9cadb4756b465dce0fb06f1cfaa478197f2ea89414e47e9572034adfed160703c79b82b3fd7ab78",
    );
    vector(
        "sha512",
        "",
        "cf83e1357eefb8bdf1542850d66d8007d620e4050b5715dc83f4a921d36ce9ce47d0d13c5d85f2b0ff8318d2877eec2f63b931bd47417a81a538327af927da3e",
    );
    vector(
        "sha512",
        "324533e685f1852e358eea8ea8b81c288b3f3beb1f2bc2b8d3fdbac318382e3d7120de30c9c237aa0a34831deb1e5e060a7969cd3a9742ec1e64b354f7eb290cba1c681c66cc7ea994fdf5614f604d1a2718aab581c1c94931b1387e4b7dc73635bf3a7301174075fa70a9227d85d3",
        "3b26c5170729d0814153becb95f1b65cd42f9a6d0649d914e4f69d938b5e9dc041cd0f5c8da0b484d7c7bc7b1bdefb08fe8b1bfedc81109345bc9e9a399feedf",
    );
    vector(
        "sha512",
        "518985977ee21d2bf622a20567124fcbf11c72df805365835ab3c041f4a9cd8a0ad63c9dee1018aa21a9fa3720f47dc48006f1aa3dba544950f87e627f369bc2793ede21223274492cceb77be7eea50e5a509059929a16d33a9f54796cde5770c74bd3ecc25318503f1a41976407aff2",
        "c00926a374cde55b8fbd77f50da1363da19744d3f464e07ce31794c5a61b6f9c85689fa1cfe136553527fd876be91673c2cac2dd157b2defea360851b6d92cf4",
    );
    vector(
        "sha512",
        "c13e6ca3abb893aa5f82c4a8ef754460628af6b75af02168f45b72f8f09e45ed127c203bc7bb80ff0c7bd96f8cc6d8110868eb2cfc01037d8058992a6cf2effcbfe498c842e53a2e68a793867968ba18efc4a78b21cdf6a11e5de821dcabab14921ddb33625d48a13baffad6fe8272dbdf4433bd0f7b813c981269c388f001",
        "6e56f77f6883d0bd4face8b8d557f144661989f66d51b1fe4b8fc7124d66d9d20218616fea1bcf86c08d63bf8f2f21845a3e519083b937e70aa7c358310b5a7c",
    );
    vector(
        "sha512",
        "fd2203e467574e834ab07c9097ae164532f24be1eb5d88f1af7748ceff0d2c67a21f4e4097f9d3bb4e9fbf97186e0db6db0100230a52b453d421f8ab9c9a6043aa3295ea20d2f06a2f37470d8a99075f1b8a8336f6228cf08b5942fc1fb4299c7d2480e8e82bce175540bdfad7752bc95b577f229515394f3ae5cec870a4b2f8",
        "a21b1077d52b27ac545af63b32746c6e3c51cb0cb9f281eb9f3580a6d4996d5c9917d2a6e484627a9d5a06fa1b25327a9d710e027387fc3e07d7c4d14c6086cc",
    );
}

// CAVP hmactestvectors.zip, HMAC.rsp. Use complete tags.
function authentication(): void {
    // L=20, Count=285
    keyed(
        "sha1",
        "4ddd00d0ab6aab2100ce9754c3b3987c06f7e58656011d26e3518711e15b9e6d2d96cd8534d077c211c43ad7f5ee753bcc9e07dc1d4c5a12322ba1d17a005d242b3526d62b29a87231cbec6f2867d9a4",
        "28be0d9e62dc89e2a913064c0d3dbfb35a0c7766f756741b0eafcc28ed3ddff6adc825b211112a45b065d6875771f2afa958e80f0803cafeb9b9961542efb99e1761d1497661b721906fbdbfe90b34bd01c7326e34a092ccdf8e3bb2c45aa64cb0b09acb5b753a5d8f5a425c8cb28ec5ac81dced43d5d26fc95943693b27aee8",
        "393238d3afdb7d970b966d374fe097ec8797a870",
    );
    // L=32, Count=210
    keyed(
        "sha256",
        "81574323c973540719d192833ddb51f13a52dcbae294aebea51be5f6aa47f3571f5d97facdcf0c7befbe809f44bdc73963d8514e4fd559774bb96087ef8eda6e7c64275d6d96c42b4e4e",
        "b9e944e0b42d0ff454f7f8aa24f00e9ee039058ce4094111e39731b6dc3ade2a4acec4cf9c5be078e4f10a72d3d685c1e5e4d5abd92cd07b64dff87f266f0853ddf1cd61d9c637a9b07ab0be32ecac119faf827218b17ad4541a27519477f76ed918089f54b63d0e1e5a92982979ac187764b5e989e066a61b1065340e9cd203",
        "514bd18495f6de0e237054b8e3ba1a74c3fada4279ad6b8550f3a14712c528df",
    );
    // L=48, Count=285
    keyed(
        "sha384",
        "f05d561f5ad70403264c5e0a0edc12fd473b19c0b40f8cd85a99ba2a14987705876ab76359755b6c9ec54a3c93f6c4e68f55f3b93642c3c2f0d9f4919ad16e407ba3d4b279ef5b198c1cddbb744029f5a73f9e808e36f8f3f01a6989af9cec25b250d693220fad11d99a3e0e177fea317741419d22b3d27443a54099bbc299bb15b9e48fbc9bf95c6b8496bde67eaea3e8",
        "77d3f3e647e67766e5f4cf1bce5f631bd575ddbd02f29643a0c64dbd92191f2ae68db3dfadc3b62d0920873e87d13340af0ca3c5da99146a4492c8b76267fb477624192960f72e85b7ed9e8318fc1668be46c203539cc1470641d639def1600d4e228c8b098ac9b817e17cb329e8f5dd2aaaa23c160283220f5dde09aec134c2",
        "724e5d2d51d98c15ce2e78f861d7b6f8952882e9d93d40850b78a23e632c4e14a222ab3726b1a0aa7c6b2cd66082ed95",
    );
    // L=64, Count=360
    keyed(
        "sha512",
        "01b95a887927ce31b1242391bbd00965eb77a903d4b8399b72e6cebda9ae721beefa779145160b626b110cc554671da0d8dcf993a9ab073888e02fa9b803ed43b3f6a3aa1d20340df6ccceac13cb0797cf612cb8fe5fd513228cbd4de249d16bb77587dde98f71bbba1a124ee046f0d239ccea7abb1accb5aab021b00dca491c623fcb3191a9ecf31fc680b4a41e",
        "632afa8e79b14b2a3604f5855d2bf182d3c56d6853f21fe46271da5286065f38b31f751306b63c57b679beb14729c78f0040f7e2a0d615224dc5a693cd0cbec8f87117656d6b6029853ed72b85681a63183c3a6dfccd128afb0dd7e81d36f0231c69070b189560a88c9b697b81b0930701026190cf9ebe23559194d6de4d9a51",
        "210ad45ca2fd1f105c0a18f993774f933ece57ace4da619689e1cb8b491a189cc6e4ee1954a32201072e70f934837c0fb6e239b4fdfbd26ebf11b9a919eafd09",
    );
}

function derivations(): void {
    // RFC 5869 A.1 and A.3.
    const key = bytes("0b0b0b0b0b0b0b0b0b0b0b0b0b0b0b0b0b0b0b0b0b0b");
    const salt = bytes("000102030405060708090a0b0c");
    const info = bytes("f0f1f2f3f4f5f6f7f8f9");
    const empty: uint8[] = [];
    check(
        "HKDF",
        hkdf("sha256", key, salt, info, 42),
        "3cb25f25faacd57a90434f64d0362f2a2d2d0a90cf1a5a4c5db02d56ecc4c5bf34007208d5b887185865",
    );
    check(
        "HKDF empty",
        hkdf("sha256", key, empty, empty, 42),
        "8da4e775a563c18f715f802a063c5a31b8a11f5c5ee1879ec3454e5f3c738d2d9d201395faa4b61a96c8",
    );
    // RFC 6070, including embedded zeros. RFC 7914 §11 spans two blocks.
    check(
        "PBKDF2",
        pbkdf2("sha1", "password".toBytes(), "salt".toBytes(), 1, 20),
        "0c60c80f961f0e71f3a9b524af6012062fe037a6",
    );
    check(
        "PBKDF2 zero",
        pbkdf2("sha1", bytes("7061737300776f7264"), bytes("7361006c74"), 4096, 16),
        "56fa6aa75548099dcc37d7f03425e0c3",
    );
    check(
        "PBKDF2 blocks",
        pbkdf2("sha256", "passwd".toBytes(), "salt".toBytes(), 1, 64),
        "55ac046e56e3089fec1691c22544b605f94185216dde0465e68b9d57c20dacbc49ca9cccf179b645991664b39d77ef317c71b845b1e30bd509112041d3a19783",
    );
    let caught: int32 = 0;
    try {
        const value = pbkdf2("sha1", key, salt, 0, 20);
    } catch (e) {
        caught += 1;
    }
    try {
        const value = hkdf("sha256", key, salt, info, 8161);
    } catch (e) {
        caught += 1;
    }
    try {
        const value = digest("unknown", key);
    } catch (e) {
        caught += 1;
    }
    try {
        const value = mac("unknown", key, salt);
    } catch (e) {
        caught += 1;
    }
    try {
        const value = hkdf("unknown", key, salt, info, 0);
    } catch (e) {
        caught += 1;
    }
    try {
        const value = pbkdf2("unknown", key, salt, 1, 0);
    } catch (e) {
        caught += 1;
    }
    if (caught !== 6) {
        throw new Error("invalid input");
    }
    check("HKDF empty", hkdf("sha256", key, salt, info, 0), "");
    check("PBKDF2 empty", pbkdf2("sha256", key, salt, 1, 0), "");
}

function comparison(): void {
    const left: uint8[] = [0, 1, 2, 3];
    const same: uint8[] = [0, 1, 2, 3];
    const first: uint8[] = [255, 1, 2, 3];
    const last: uint8[] = [0, 1, 2, 255];
    const empty: uint8[] = [];
    if (!timingSafeEqual(empty, empty) || !timingSafeEqual(left, same)) {
        throw new Error("equal");
    }
    if (timingSafeEqual(left, first) || timingSafeEqual(left, last)) {
        throw new Error("different");
    }
    try {
        const value = timingSafeEqual(left, empty);
    } catch (e) {
        return;
    }
    throw new Error("different lengths");
}

function branches(name: string, abc: string, abd: string, abcd: string): void {
    let original = new Engine(name);
    const input: uint8[] = [0, 97, 98, 99, 100, 255];
    original.update(input.slice(1, 1));
    original.update(input.slice(1, 3));
    let branch = original.copy();
    original.update(input.slice(3, 4));
    check(name + " branches", original.digest(), abc);
    check(name + " branches", original.digest(), abc);
    branch.update(input.slice(4, 5));
    check(name + " branches", branch.digest(), abd);
    const last: uint8[] = [100];
    original.update(last);
    check(name + " branches", branch.digest(), abd);
    check(name + " branches", original.digest(), abcd);
}

function branchVectors(): void {
    branches(
        "md5",
        "900150983cd24fb0d6963f7d28e17f72",
        "4911e516e5aa21d327512e0c8b197616",
        "e2fc714c4727ee9395f324cd2e7f331f",
    );
    branches(
        "sha1",
        "a9993e364706816aba3e25717850c26c9cd0d89d",
        "cb4cc28df0fdbe0ecf9d9662e294b118092a5735",
        "81fe8bfe87576c3ecb22426f8e57847382917acf",
    );
    branches(
        "sha256",
        "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad",
        "a52d159f262b2c6ddb724a61840befc36eb30c88877a4030b65cbe86298449c9",
        "88d4266fd4e6338d13b845fcf289579d209c897823b9217da3e161936f031589",
    );
    branches(
        "sha384",
        "cb00753f45a35e8bb5a03d699ac65007272c32ab0eded1631a8b605a43ff5bed8086072ba1e7cc2358baeca134c825a7",
        "5d15bcebb965fa77926c23471c96e3a326b363f5f105c3ef17cfd033b9734fa46556f81a26bb3044d2dda50481325ef7",
        "1165b3406ff0b52a3d24721f785462ca2276c9f454a116c2b2ba20171a7905ea5a026682eb659c4d5f115c363aa3c79b",
    );
    branches(
        "sha512",
        "ddaf35a193617abacc417349ae20413112e6fa4e89a97ea20a9eeee64b55d39a2192992a274fc1a836ba3c23a3feebbd454d4423643ce80e2a9ac94fa54ca49f",
        "1a9840c27a5cf22dab060cdd8a83da2b0fbcb1aeb52d4f9d3894b639083e205a5ab3f6afaeeb21b8e99b5e0fe93daafaabeef274da5d6eadcc9db36e5b6f64c4",
        "d8022f2060ad6efd297ab73dcc5355c9b214054b0d1776a136a669d26a7d3b14f73aa0d0ebff19ee333368f0164b6419a96da49e3e481753e7e96b716bdccb6f",
    );
    try {
        new Engine("no-such-hash");
    } catch {
        return;
    }
    throw new Error("algorithm");
}

// Fill a partial block, process a run of complete blocks and retain a new tail.
function windows(): void {
    let input: uint8[] = [];
    for (let i: uint32 = 0; i < 773; i += 1) {
        input.push(uint8((i * 31) & 255));
    }
    for (const name of ["md5", "sha1", "sha256", "sha384", "sha512"]) {
        let state = new Engine(name);
        state.update(input.slice(1, 14));
        state.update(input.slice(14, 772));
        let other = state.copy();
        const expected = digest(name, input.slice(1, 772));
        if (!timingSafeEqual(state.digest(), expected)) {
            throw new Error(name + " window");
        }
        other.update(input.slice(772, 773));
        if (!timingSafeEqual(other.digest(), digest(name, input.slice(1, 773)))) {
            throw new Error(name + " tail");
        }
        if (!timingSafeEqual(state.digest(), expected)) {
            throw new Error(name + " snapshot");
        }
    }
}

export function main(): void {
    windows();
    branchVectors();
    comparison();
    nist();
    authentication();
    derivations();
    // RFC 1321 appendix A.
    vector("md5", "", "d41d8cd98f00b204e9800998ecf8427e");
    vector("md5", "616263", "900150983cd24fb0d6963f7d28e17f72");
    const abc = "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad";
    check("fixed", sha256("abc".toBytes()), abc);
    let value = new Sha256();
    value.update("a".toBytes());
    value.update("bc".toBytes());
    check("fixed parts", value.digest(), abc);
    let million = new Sha256();
    let chunk = new uint8[1000]();
    for (let i: uint32 = 0; i < 1000; i += 1) {
        chunk[i] = 97;
    }
    for (let i: uint32 = 0; i < 1000; i += 1) {
        million.update(chunk);
    }
    check("million", million.digest(), "cdc76e5c9914fb9281a1c7e284d73e67f1809a48a497200e046d39ccc7112cd0");
}

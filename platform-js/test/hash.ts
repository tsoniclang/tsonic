import { Engine } from "platform:hash";

function check(bytes: Slice<uint8>, expected: string): void {
    const digits = "0123456789abcdef".toBytes();
    let text: uint8[] = [];
    for (const b of bytes) {
        text.add(digits[uint32(b) >> 4]);
        text.add(digits[uint32(b) & 15]);
    }
    if ((string.fromBytes(text) ?? "") !== expected) throw new Error("digest");
}

function vector(name: string, abc: string, abd: string): void {
    let original = new Engine(name);
    const input: uint8[] = [0, 97, 98, 99, 100, 255];
    original.update(input.slice(1, 1));
    original.update(input.slice(1, 3));
    let branch = original.copy();
    original.update(input.slice(3, 4));
    check(original.digest(), abc);
    check(original.digest(), abc);
    branch.update(input.slice(4, 5));
    check(branch.digest(), abd);
    const last: uint8[] = [100];
    original.update(last);
    check(branch.digest(), abd);
    if (original.digest().count !== abc.byteCount / 2) throw new Error("update after digest");
}

export function main(): void {
    vector("md5",
        "900150983cd24fb0d6963f7d28e17f72",
        "4911e516e5aa21d327512e0c8b197616");
    vector("sha1",
        "a9993e364706816aba3e25717850c26c9cd0d89d",
        "cb4cc28df0fdbe0ecf9d9662e294b118092a5735");
    vector("sha224",
        "23097d223405d8228642a477bda255b32aadbce4bda0b3f7e36c9da7",
        "9a7b7e67edba75ffa6c9f139c319ca3b5e9cf99cb36979d3c33bf2c8");
    vector("sha256",
        "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad",
        "a52d159f262b2c6ddb724a61840befc36eb30c88877a4030b65cbe86298449c9");
    vector("sha384",
        "cb00753f45a35e8bb5a03d699ac65007272c32ab0eded1631a8b605a43ff5bed8086072ba1e7cc2358baeca134c825a7",
        "5d15bcebb965fa77926c23471c96e3a326b363f5f105c3ef17cfd033b9734fa46556f81a26bb3044d2dda50481325ef7");
    vector("sha512",
        "ddaf35a193617abacc417349ae20413112e6fa4e89a97ea20a9eeee64b55d39a2192992a274fc1a836ba3c23a3feebbd454d4423643ce80e2a9ac94fa54ca49f",
        "1a9840c27a5cf22dab060cdd8a83da2b0fbcb1aeb52d4f9d3894b639083e205a5ab3f6afaeeb21b8e99b5e0fe93daafaabeef274da5d6eadcc9db36e5b6f64c4");
    try { new Engine("no-such-hash"); }
    catch { return; }
    throw new Error("algorithm");
}

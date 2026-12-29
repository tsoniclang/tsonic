// The pinned npm tarball uses short ustar names and regular files only.
// Read it in memory. Never let a tar header choose a filesystem destination.
const block = 512;

function octal(field) {
    const text = field.toString("latin1").replace(/[ \0]+$/, "");
    if (!/^[0-7]+$/.test(text)) {
        throw Error("Invalid tar number");
    }
    return Number.parseInt(text, 8);
}

function member(header) {
    if (
        header[156] !== 48 ||
        header.toString("latin1", 257, 265) !== "ustar\0" + "00" ||
        header.subarray(157, 257).some(Boolean) ||
        header.subarray(345).some(Boolean)
    ) {
        throw Error("Unsupported npm tar member");
    }
    // The checksum field counts as eight spaces in the ustar header sum.
    let sum = 8 * 32;
    for (let i = 0; i < block; ++i) {
        if (i < 148 || i >= 156) {
            sum += header[i];
        }
    }
    if (sum !== octal(header.subarray(148, 156))) {
        throw Error("Invalid tar header checksum");
    }
    const path = header.toString("latin1", 0, 100).replace(/\0+$/, "");
    return { path, size: octal(header.subarray(124, 136)) };
}

export function packageFiles(bytes, modules, providers) {
    const expected = new Set([
        "package/LICENSE",
        "package/README.md",
        "package/package.json",
        "package/examples/tick.ts",
        "package/dist/build.json",
        "package/dist/index.d.ts",
        "package/dist/index.js",
        "package/dist/driver.js",
        "package/dist/manifests.js",
        "package/dist/messages.js",
        "package/dist/publish.js",
        "package/dist/compiler/manifest.json",
    ]);
    const prefix = "package/dist/compiler/";
    for (let i = 0; i < modules; ++i) {
        expected.add(prefix + "module" + i + ".mjs");
    }
    for (const file of providers) {
        expected.add(prefix + file);
    }

    const files = new Map();
    let offset = 0;
    while (offset + block <= bytes.length && bytes[offset] !== 0) {
        const { path, size } = member(bytes.subarray(offset, offset + block));
        if (!expected.delete(path)) {
            throw Error("Unexpected or duplicate npm path " + path);
        }
        offset += block;
        const end = offset + size;
        const next = offset + Math.ceil(size / block) * block;
        if (next > bytes.length || bytes.subarray(end, next).some(Boolean)) {
            throw Error("Invalid tar extent");
        }
        files.set(path, bytes.subarray(offset, end));
        offset = next;
    }
    if (expected.size || bytes.length !== offset + 2 * block || bytes.subarray(offset).some(Boolean)) {
        throw Error("Incomplete or trailing npm package contents");
    }
    return files;
}

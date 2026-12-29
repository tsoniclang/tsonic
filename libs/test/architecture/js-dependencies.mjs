import assert from "node:assert/strict";

export function checkDependencies(info, lock) {
    const direct = { "@tsonic/common": info.version };
    const installed = ["", "../../../common", "node_modules/@tsonic/common"];
    if (info.name === "@tsonic/node-js") {
        direct["@tsonic/globals-js"] = info.version;
        installed.push("../../js/js", "node_modules/@tsonic/globals-js");
        assert.deepEqual(lock.packages["node_modules/@tsonic/globals-js"], { resolved: "../../js/js", link: true });
        assert.deepEqual(lock.packages["../../js/js"], {
            name: "@tsonic/globals-js",
            version: info.version,
            license: "MIT",
            dependencies: { "@tsonic/common": info.version },
        });
    }
    const platforms = Object.fromEntries(
        ["rust", "mojo", "csharp", "js"].map(name => ["@tsonic/platform-" + name, info.version]),
    );
    assert.equal(lock.lockfileVersion, 3);
    assert.equal(lock.name, info.name);
    assert.equal(lock.version, info.version);
    assert.equal(lock.packages[""].name, info.name);
    assert.equal(lock.packages[""].version, info.version);
    assert.deepEqual(Object.keys(lock.packages).sort(), installed.sort());
    assert.deepEqual(lock.packages["node_modules/@tsonic/common"], { resolved: "../../../common", link: true });
    assert.deepEqual(lock.packages["../../../common"], {
        name: "@tsonic/common",
        version: info.version,
        license: "MIT",
        dependencies: platforms,
    });
    for (const entry of [info, lock, lock.packages[""]]) {
        assert.deepEqual(entry.dependencies ?? {}, entry === lock ? {} : direct);
        for (const key of [
            "devDependencies",
            "optionalDependencies",
            "peerDependencies",
            "bundledDependencies",
            "bundleDependencies",
        ]) {
            assert.equal(Object.keys(entry[key] ?? {}).length, 0, "Unexpected " + key);
        }
    }
}

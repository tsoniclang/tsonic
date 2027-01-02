import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { join } from "node:path";
import test from "node:test";
import { temporaryDirectory } from "../support/temporary.mjs";

// Rust design 04, read and owner types. Compile the same declarations in every
// case so a failure in their shared setup cannot count as evidence for a rule.
const program = `
struct Token(u8);
struct Map<K>(K);

impl<K> Map<K> {
    fn read<Q: ?Sized>(&self, key: &Q) -> bool where K: std::borrow::Borrow<Q> {
        std::ptr::eq(self.0.borrow(), key)
    }
    fn forward<Q: ?Sized>(&self, key: &Q) -> bool where K: std::borrow::Borrow<Q> {
        self.read(key)
    }
    fn copy<Q: ?Sized + ToOwned<Owned = K>>(&self, key: &Q) -> K
    where K: std::borrow::Borrow<Q> {
        key.to_owned()
    }
}

fn single<Q: ?Sized>(key: &Q) -> &Q { key }
fn direct<K>(_: &K, _: &K) {}

trait Input { type View: ?Sized; }
impl Input for String { type View = str; }
impl Input for std::path::PathBuf { type View = Self; }
fn local<K: Input>(key: &K::View) -> &K::View { key }

#[cfg(overlap)]
impl<T> Input for T { type View = T; }

fn main() {
    let text = Map(String::from("alpha"));
    let slice = text.0.as_str();
    assert!(text.forward(slice));
    assert_eq!(text.copy(slice), "alpha");
    assert!(std::ptr::eq(single(slice), slice));
    assert!(std::ptr::eq(local::<String>(slice), slice));
    let path = std::path::PathBuf::new();
    assert!(std::ptr::eq(local::<std::path::PathBuf>(&path), &path));
    let token = Map(Token(5));
    assert!(token.forward(&token.0));
    assert_eq!(token.0.0, 5);
    assert_eq!(Map(5i32).copy(&5), 5);

    #[cfg(same_type)]
    direct(&text.0, slice);
    #[cfg(copy_token)]
    token.copy(&token.0);
}
`;

test("a borrowed key can differ from the owner without cloning a read", () => {
    const path = join(temporaryDirectory("tsonic-rust-read-"), process.platform === "win32" ? "read.exe" : "read");
    const compile = flags =>
        spawnSync("rustc", ["--edition=2024", "--crate-name", "read_types", ...flags, "-o", path, "-"], {
            input: program,
            encoding: "utf8",
        });
    const result = compile([]);
    assert.equal(result.status, 0, result.stderr);
    const run = spawnSync(path, [], { encoding: "utf8" });
    assert.equal(run.status, 0, run.stderr);
    for (const [name, code] of [
        ["same_type", "E0308"],
        ["copy_token", "E0277"],
        ["overlap", "E0119"],
    ]) {
        const attempt = compile(["--cfg", name, "--error-format=json", "--emit=metadata"]);
        assert.equal(attempt.status, 1, attempt.stderr);
        const errors = attempt.stderr
            .trim()
            .split("\n")
            .map(line => JSON.parse(line))
            .filter(row => row.level === "error" && row.code !== null)
            .map(row => row.code.code);
        assert.deepEqual(errors, [code], attempt.stderr);
    }
});

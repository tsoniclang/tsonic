import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { join } from "node:path";
import test from "node:test";
import { checkReadParameters } from "./read-parameters.mjs";
import { readFileSync } from "node:fs";
import { temporaryDirectory } from "../support/temporary.mjs";

// Rust design 04, read and owner types. Compile the same declarations in every
// case so a failure in their shared setup cannot count as evidence for a rule.
const program = `
struct Token(u8);
struct Map<K>(K);
struct Listener<Q: ?Sized> { handler: fn(&Q) -> Result<bool, i32> }
struct Bus<K, Q: ?Sized> { items: Vec<K>, listener: Listener<Q> }
impl<K, Q: ?Sized> Bus<K, Q> {
    fn notify(&self, item: &Q) -> Result<bool, i32> { (self.listener.handler)(item) }
    fn first(&self) -> Result<bool, i32> where K: std::borrow::Borrow<Q> {
        self.notify(self.items[0].borrow())
    }
}
fn text_handler(item: &str) -> Result<bool, i32> { Ok(item == "alpha") }
fn positive(item: i32) -> bool { item > 0 }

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

    let words = Bus { items: vec![String::from("alpha")], listener: Listener { handler: text_handler } };
    let handler: fn(&i32) -> Result<bool, i32> = |&item| Ok(positive(item));
    let numbers = Bus { items: vec![7i32], listener: Listener { handler } };
    assert!(words.first().unwrap() && words.notify("alpha").unwrap());
    assert!(numbers.first().unwrap() && !numbers.notify(&0).unwrap());
    let checked: Listener<i32> = Listener { handler: |&item| if item < 0 { Err(item) } else { Ok(positive(item)) } };
    assert_eq!((checked.handler)(&-7), Err(-7));
    let no_conversion = Bus::<Token, str> { items: vec![], listener: Listener { handler: text_handler } };
    assert!(no_conversion.notify("alpha").unwrap());

    #[cfg(wrong_listener)]
    let _: Listener<String> = Listener { handler: text_handler };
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
        ["wrong_listener", "E0308"],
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

// Read the live registration and the reviewed rule headings independently.
function registry(source, design) {
    const declared = [...source.matchAll(/new Parameter\(\s*names\.add\("([^"]+)"\)\s*,?\s*\)/g)].map(row => row[1]);
    const reviewed = [...design.matchAll(/^#### (.+)\n\nLevel 2 agreement by Ada and Claude, .+$/gm)].map(
        row => row[1],
    );
    assert.ok(declared.length > 0, "missing read rule");
    assert.equal(new Set(declared).size, declared.length, "duplicate registration");
    assert.deepEqual(declared.sort(), reviewed.sort(), "rule table differs from the reviewed headings");
    for (const heading of reviewed) {
        const evidence = design.split("#### " + heading + "\n")[1].split("\n#### ")[0];
        assert.match(evidence, /test\/architecture\/read-types\.test\.mjs/);
        assert.match(evidence, /E0308/);
        assert.match(evidence, /E0119/);
    }
    return new Set(declared);
}

test("the Rust read table and the reviewed design name each other", () => {
    const file = path => readFileSync(new URL("../../" + path, import.meta.url), "utf8");
    const source = file("src/layout/definitions.ts");
    const design = file("design/hld/04-functions.md");
    const rules = registry(source, design);
    assert.ok(rules.has("Read and owner types"));
    assert.throws(() => registry(source.replace("names.add", "missing"), design), /missing read rule/);
    assert.throws(() => registry(source.replace("Read and owner types", "Other"), design), /rule table/);
    assert.throws(() => registry(source, design.replace("Level 2 agreement", "Draft")), /rule table/);
    assert.throws(() => registry(source + source, design), /duplicate registration/);
    assert.throws(() => registry(source, design + design), /rule table/);
});

test("read parameters have a single owner and never replace a native projection", () => {
    const record = [["Relay", 1]];
    checkReadParameters("struct Relay<T, U, ReadU: ?Sized> {}", record);
    checkReadParameters("struct Relay<T, U: ReadForm> { item: U::View }", []);
    assert.throws(() => checkReadParameters("struct Relay<T, U> {}", record), /missing read/);
    assert.throws(() => checkReadParameters("struct Relay<T, U, ReadT> {}", record), /unclaimed/);
    assert.throws(() => checkReadParameters("struct Relay<T, U, ReadU, ReadU> {}", record), /duplicate read/);
    assert.throws(() => checkReadParameters("struct Relay<T, U: ReadForm, ReadU> {}", []), /unclaimed/);
    assert.throws(() => checkReadParameters("fn foo<T, ReadU>() {}", []), /without its owner/);
});

test("a method reads the receiver position and cannot duplicate source work in another helper", () => {
    const code = `
        impl<'a, T: Bound<U, fn(i32, u8) -> bool>, U> Store<'a, T, U> {
            fn get<V, ReadU: ?Sized>(&self, item: &ReadU) { let _ = "fn fake<T>()"; }
        }
        // fn get_another() {}
        fn use_store<const N: usize>() {}
    `;
    const check = text => checkReadParameters(text, [["Store::get", 1]], { "Store::get": 1, use_store: 1 });
    check(code);
    assert.throws(() => check(code.replace("V, ReadU", "V, W, ReadU")), /binder counts/);
    assert.throws(() => check(code.replace("fn use_store", "fn helper")), /source bodies/);
    assert.throws(() => check(code.replace("fn use_store<const N: usize>() {}", "")), /source bodies/);
    assert.throws(() => check(code + "fn use_store() {}"), /duplicate body/);
    assert.throws(() => check(code.replace("let _", "fn nested_copy() {} let _")), /source bodies/);
    assert.throws(() => check(code.replace("ReadU", "ReadT")), /unclaimed/);
});

import assert from "node:assert/strict";
import { test } from "node:test";
import { checked, random, run } from "../../../support/source.mjs";

const cat = "type Cat = { name: string, age: int32 };";

test("a record type is an object with its own field names, and a copy is another object", async () => {
    const { api } = await run(
        cat +
            `
        export function copied(p: mut<Cat>): Cat { return p.clone(); }
        export function change(p: mut<Cat>): void { p.age = 9; }`,
    );
    const object = { age: 3, name: "a" },
        copy = api.copied([object], 0);
    api.change([object], 0);
    assert.deepEqual(
        [object, copy],
        [
            { age: 9, name: "a" },
            { age: 3, name: "a" },
        ],
    );
});

test("a record type and a class have a shared field", async () => {
    const source =
        cat +
        `
        class Dog {
            name: string; age: int32;
            constructor(age: int32) { this.name = "n"; this.age = age; }
        }
        type Pet = Cat | Dog;
        class Box { pet: Pet; constructor(pet: owned<Pet>) { this.pet = move(pet); } }
        export function cat(age: int32): Box { const p: Cat = { age, name: "n" }; return new Box(move(p)); }
        export function dog(age: int32): Box { return new Box(new Dog(age)); }
        export function age(box: Box): int32 { return box.pet.age; }
        export function setAge(box: mut<Box>, years: int32): void {
            if (is<Dog>(box.pet)) box.pet.age = years;
            else box.pet.age = years;
        }`;
    await assert.rejects(
        checked(
            source +
                `
        function wrong(box: mut<Box>): void { box.pet.age = 1; }`,
        ),
        /FIELD06/,
    );
    const { api, text } = await run(source);
    assert.match(text, /\.value\.age;/);
    const numbers = random(7),
        tags = new Set();
    for (const create of [api.cat, api.dog, api.cat, api.dog]) {
        const age = numbers.next().value % 100,
            box = create(age);
        tags.add(box.pet.tag);
        assert.equal(api.age(box), age);
        api.setAge([box], 0, 12);
        assert.deepEqual(box.pet.value, { age: 12, name: "n" });
    }
    assert.equal(tags.size, 2);
});

test("two views of one object compare equal even with different interface wrappers", async () => {
    const { api } = await run(`
        interface View { cell(): borrow<Cell, this>; }
        @reference class Cell implements View {
            size: int32;
            constructor() { this.size = 3; }
            cell(): borrow<Cell, this> { return this; }
        }
        function compare(a: View, b: View): boolean { return a.cell() === b.cell(); }
        export function same(a: Cell, b: Cell): boolean { return compare(a, b); }`);
    const object = { size: 3 };
    assert.equal(api.same(object, object), true);
    assert.equal(api.same(object, { size: 3 }), false);
});

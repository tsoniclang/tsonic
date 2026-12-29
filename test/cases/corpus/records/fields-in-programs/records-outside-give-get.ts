class Dog { name: string; age: int32; constructor(age: int32, name: string) { this.name = name; this.age = age; } }
type Cat = { name: string, age: int32 };
type Stone = { weight: int32 };
export function older(cat: Cat, years: int32): Cat { return { name: cat.name.clone(), age: cat.age + years }; }
export function all(cats: Cat[]): { count: uint32, first: Cat | null } {
    return { first: cats.len() === 0 ? null : { age: cats[0].age, name: cats[0].name.clone() }, count: cats.len() };
}
export function grow(cat: mut<Cat>): void { cat.age += 1; }
export function fields(): boolean {
    const first = older({ name: "x", age: 5 }, 2);
    if (first.name !== "x" || first.age !== 7) return false;
    const one = all([{ name: "a", age: 3 }]);
    if (one.count !== 1 || one.first === null || one.first.name !== "a" || one.first.age !== 3) return false;
    const empty = all([]);
    return empty.count === 0 && empty.first === null;
}
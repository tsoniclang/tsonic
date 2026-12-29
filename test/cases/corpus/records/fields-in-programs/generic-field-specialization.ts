class Dog { name: string; age: int32; constructor(age: int32, name: string) { this.name = name; this.age = age; } }
type Cat = { name: string, age: int32 };
type Stone = { weight: int32 };
function label<T extends { name: string }>(value: T): string { return value.name.clone(); }
function years<T>(value: T): int32 { if (has<{ age: int32 }>(value)) return value.age; return -1; }
export function go(n: int32): string {
    const cat: Cat = { name: "c", age: n };
    const stone: Stone = { weight: 2 };
    const dog = new Dog(n + 1, "d");
    return `${label(cat)}${label(dog)} ${years(cat)} ${years(dog)} ${years(stone)}`;
}
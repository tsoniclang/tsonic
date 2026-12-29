class Dog { name: string; age: int32; constructor(age: int32, name: string) { this.name = name; this.age = age; } }
type Cat = { name: string, age: int32 };
type Stone = { weight: int32 };
class Kennel { guest: Cat | Dog | Stone; constructor(guest: owned<Cat | Dog | Stone>) { this.guest = move(guest); } }
export function open(kind: int32): Kennel {
    if (kind === 0) return new Kennel(new Dog(1, "d"));
    return kind === 1 ? new Kennel({ name: "c", age: 20 }) : new Kennel({ weight: 300 });
}
export function look(kennel: Kennel): string {
    if (has<{ age: int32 }>(kennel.guest)) return `${kennel.guest.name} ${kennel.guest.age}`;
    return `${kennel.guest.weight}`;
}
export function choose(kennel: Kennel): int32 {
    switch (kennel.guest) {
        case is<Dog>: return 1;
        case has<{ name: string }>: return 2;
        default: return 3;
    }
}
export function lookKind(kind: int32): string {
    const kennel = open(kind);
    return look(kennel);
}
export function chooseKind(kind: int32): int32 {
    const kennel = open(kind);
    return choose(kennel);
}
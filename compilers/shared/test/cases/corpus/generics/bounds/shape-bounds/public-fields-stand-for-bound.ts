function label<T extends { name: string }>(x: T): string { return x.name; }
class User {
    name: string; age: int32;
    constructor(name: string) { this.name = name; this.age = 1; }
}
class Team {
    size: int32; name: string;
    constructor(size: int32, name: string) { this.size = size; this.name = name; }
}
export function run(kind: boolean, name: string): string {
    if (kind) {
        let u = new User(name);
        return label(u);
    } else {
        let t = new Team(2, name);
        return label(t);
    }
}
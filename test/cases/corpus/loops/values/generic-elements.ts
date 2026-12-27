interface Named { name(): string; }
class Dog implements Named { constructor() {} name(): string { return "dog"; } }
function last<T extends Named>(items: T[]): string { let result = ""; for (const item of items) result = item.name(); return result; }
export function run(): string { return last<Dog>([new Dog()]); }
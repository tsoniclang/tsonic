type Person = { name: string, age: int32 };
function show({ name, age }: Person): int32 { return name === "ann" ? age : 0; }
export function run(): int32 { return show({ name: "ann", age: 7 }); }
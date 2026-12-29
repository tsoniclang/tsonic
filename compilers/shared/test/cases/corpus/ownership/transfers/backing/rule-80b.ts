function worker<T extends Send>(message: owned<T>): T { return move(message); }
export function run(): void { let xs: string[] = ["one"]; worker(() => xs.len()); }
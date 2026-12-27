function worker<T extends Sendable>(message: owned<T>): T { return move(message); }
export function run(): void { let xs: string[] = ["one"]; worker(() => xs.count); }
export function run(): string { const error = new Error("a"); eat(move(error)); return error.message; }
function eat(error: owned<Error>): void {}
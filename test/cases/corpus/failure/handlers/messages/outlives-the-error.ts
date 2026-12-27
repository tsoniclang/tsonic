export function run(): string { const error = new Error("a"); const text = error.message; eat(move(error)); return text; }
function eat(error: owned<Error>): void {}
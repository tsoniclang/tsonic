function change(text: mut<string>): void { text = "b"; }
export function run(error: owned<Error>): void { change(error.message); }
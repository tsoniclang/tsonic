class Error { constructor(text: string) {} }
export function run(): void { throw new Error("a"); }
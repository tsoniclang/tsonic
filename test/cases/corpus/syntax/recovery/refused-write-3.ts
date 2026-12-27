class A { readonly n: int32; constructor() { this.n = 1; } }
export function f(): void { let a = new A(); a.n = true; }
export function main(): void {}
class A { x: boolean; y: boolean; constructor() { this.x = false; this.y = comptime(true || this.x); } }
export function run(): boolean { return new A().y; }
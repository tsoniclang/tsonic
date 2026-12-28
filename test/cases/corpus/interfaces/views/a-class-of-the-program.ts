class Reading { size: uint32; constructor() { this.size = 3; } }
export function run(): uint32 { return new Reading().size; }

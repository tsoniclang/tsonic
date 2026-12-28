class Left { rights: Right[]; constructor() { this.rights = []; } }
class Right { lefts: Left[]; constructor() { this.lefts = []; } }
export function run(): uint32 { let a = new Left(); a.rights.push(new Right()); return a.rights.len(); }
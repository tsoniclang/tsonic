class Left { rights: Right[]; constructor() { this.rights = []; } }
class Right { lefts: Left[]; constructor() { this.lefts = []; } }
export function run(): uint32 { let a = new Left(); a.rights.add(new Right()); return a.rights.count; }
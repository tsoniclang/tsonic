class View { text: borrow<string, text>; constructor(text: string) { this.text = text; } }
@reference class Board { views: View[]; constructor() { this.views = []; } }
export function run(): void { let board = new Board(); const s = "x"; board.views.add(new View(s)); }
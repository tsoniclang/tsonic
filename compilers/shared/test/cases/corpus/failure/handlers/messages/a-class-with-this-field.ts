class Note { message: string; constructor() { this.message = "a"; } }
export function run(): string { let note = new Note(); note.message = "b"; return note.message; }
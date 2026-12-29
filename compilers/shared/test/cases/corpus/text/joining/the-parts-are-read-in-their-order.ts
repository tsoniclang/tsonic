class Log { text: string; constructor() { this.text = ""; } }
function note(log: mut<Log>, part: string): string { log.text += part; return part; }
export function run(): string { let log = new Log(); const all = note(log, "a") + note(log, "b") + note(log, "c"); return all + "/" + log.text; }
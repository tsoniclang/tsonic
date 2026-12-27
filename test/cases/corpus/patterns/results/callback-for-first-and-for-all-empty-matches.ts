export function run(text: string): string {
    return text.replace(/a/, (m) => m.text.upper()) + "|" + text.replaceAll(/(?:)/, (m) => "-");
}
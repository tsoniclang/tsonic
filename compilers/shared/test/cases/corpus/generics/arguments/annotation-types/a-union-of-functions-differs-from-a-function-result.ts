type Read = () => string;
function read(value: Read | boolean): string {
    if (is<Read>(value)) return value();
    return value ? "true" : "false";
}
function flatten(value: string | (boolean | null) | string | never): string {
    if (value === null) return "-";
    if (is<string>(value)) return value.clone();
    return read(value);
}
function apply(f: () => string | boolean): string { return flatten(f()); }
export function run(): string {
    return read(() => "a") + apply(() => false) + flatten(null) + flatten("b");
}
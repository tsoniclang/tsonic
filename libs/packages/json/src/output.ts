// What the escape rules write into: the text of a value, or a short text of code generation.
export interface Output {
    add(this: mut<this>, part: string): void;
}

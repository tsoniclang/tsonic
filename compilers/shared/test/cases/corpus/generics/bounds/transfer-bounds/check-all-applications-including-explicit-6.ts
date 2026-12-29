type Fail=Token<Pixel|Image>;class Pixel implements Copy{}
    class Image implements Clone{}
    class Camera{}
    class Box<T extends Clone> implements Clone{
        field:T;
        constructor(value:T){this.field=value.clone();}
    }
    type Token<T extends Copy>=boolean;export function main(): void {}
class Pixel implements ImplicitlyCopyable{}
    class Image implements Copyable{}
    class Camera{}
    class Box<T extends Copyable> implements Copyable{
        field:T;
        constructor(value:T){this.field=copy(value);}
    }
    type Token<T extends ImplicitlyCopyable>=boolean;type Forward<T>=Box<T>;export function main(): void {}
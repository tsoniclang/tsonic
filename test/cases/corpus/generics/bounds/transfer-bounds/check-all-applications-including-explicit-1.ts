class Pixel implements ImplicitlyCopyable{}
    class Image implements Copyable{}
    class Camera{}
    class Box<T extends Copyable> implements Copyable{
        field:T;
        constructor(value:T){this.field=copy(value);}
    }
    type Token<T extends ImplicitlyCopyable>=boolean;type Good=Token<Pixel|int64>;type Good2=Box<Image>;type Forward<T extends ImplicitlyCopyable>=Box<T>;function make(img:Image):void{new Box<Image>(img);}export function main(): void {}
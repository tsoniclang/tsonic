type Good=Token<Pixel|int64>;type Good2=Box<Image>;type Forward<T extends Copy>=Box<T>;function make(img:Image):void{new Box<Image>(img);}class Pixel implements Copy{}
    class Image implements Clone{}
    class Camera{}
    class Box<T extends Clone> implements Clone{
        field:T;
        constructor(value:T){this.field=value.clone();}
    }
    type Token<T extends Copy>=boolean;export function main(): void {}
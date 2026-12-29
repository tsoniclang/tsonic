class Pixel implements Copy{}
    class Image implements Clone{}
    class Camera{}
    class Box<T extends Clone> implements Clone{
        field:T;
        constructor(value:T){this.field=value.clone();}
    }
    type Token<T extends Copy>=boolean;function fail(cam:Camera):void{new Box<Camera>(cam);}export function main(): void {}
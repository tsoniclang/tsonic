class Box<T>{}
        function make():Box<int32>{return new Box<int32>();}
        export function choose():boolean{if(is<Box<int32|string>>(make()))return false;else return true;}export function main(): void {}
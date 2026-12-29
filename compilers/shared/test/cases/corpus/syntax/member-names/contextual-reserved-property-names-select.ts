class Cell {
        readonly class:int32;
        constructor(){this.class=1;}
        public readonly():int32{return this.cl\u0061ss;}
        static
        default():int32{return 1;}
    }
    interface Required { default():int32; }
    export function main():void{new Cell().readonly(); Cell.def\u0061ult();}
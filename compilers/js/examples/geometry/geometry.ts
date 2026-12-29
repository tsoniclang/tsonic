interface Shape {
    area(): int32;
}

class Square implements Shape {
    side: int32;

    constructor(side: int32) {
        this.side = side;
    }
    area(): int32 {
        return this.side * this.side;
    }
}

class Rectangle implements Shape {
    width: int32;
    height: int32;

    constructor(width: int32, height: int32) {
        this.width = width;
        this.height = height;
    }

    area(): int32 {
        return this.width * this.height;
    }
}

function shape(width: owned<int32>, height: owned<int32>): Shape {
    if (width === height) {
        return new Square(width);
    }
    return new Rectangle(width, height);
}

function measure(value: Shape): int32 {
    return value.area();
}

export function areaOf(width: int32, height: int32): int32 {
    const region = shape(width, height);
    return measure(region);
}

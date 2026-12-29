import { join } from "common:text";
// A list with objects of several classes: methods that change them, a class that contains the others, and a function that makes one by its name.
import { console } from "js:console";
import { Math } from "js:math";

interface Shape {
    area(): float64;
    name(): string;
    scale(this: mut<this>, factor: float64): void;
}

class Circle implements Shape {
    private radius: float64;
    constructor(radius: float64) { this.radius = radius; }
    area(): float64 { return 3.0 * this.radius * this.radius; }
    name(): string { return "circle"; }
    scale(this: mut<Circle>, factor: float64): void { this.radius *= factor; }
}

class Box implements Shape {
    private width: float64;
    private height: float64;
    constructor(width: float64, height: float64) { this.width = width; this.height = height; }
    area(): float64 { return this.width * this.height; }
    name(): string { return this.width === this.height ? "square" : "box"; }
    scale(this: mut<Box>, factor: float64): void { this.width *= factor; this.height *= factor; }
}

class Group implements Shape {
    private parts: Shape[];
    constructor(parts: owned<Shape[]>) { this.parts = move(parts); }
    area(): float64 {
        let sum = 0.0;
        for (const part of this.parts) sum += part.area();
        return sum;
    }
    name(): string {
        let names: string[] = [];
        for (const part of this.parts) names.push(part.name());
        return `(${names.join(" ")})`;
    }
    scale(this: mut<Group>, factor: float64): void {
        for (let i: uint32 = 0; i < this.parts.len(); i += 1) this.parts[i].scale(factor);
    }
}

function largest(shapes: Shape[]): string {
    let best = 0.0;
    let name = "none";
    for (const shape of shapes) {
        if (shape.area() > best) { best = shape.area(); name = shape.name(); }
    }
    return `${name} ${Math.round(best)}`;
}

function make(kind: owned<string>, size: float64): Shape {
    if (kind === "circle") return new Circle(size);
    if (kind === "square") return new Box(size, size);
    throw new Error(`Unknown shape ${kind}`);
}

export function main(): void {
    let shapes: Shape[] = [new Circle(1.0), new Box(2.0, 3.0)];
    shapes.push(make("square", 1.5));
    shapes.push(new Group([make("circle", 2.0), new Box(1.0, 4.0)]));
    console.log(largest(shapes));
    shapes[1].scale(2.0);
    shapes[3].scale(0.5);
    for (const shape of shapes) console.log(`${shape.name()} ${shape.area()}`);
    console.log(largest(shapes));
    try {
        make("star", 1.0);
    } catch (error) {
        console.log(error.message);
    }
}

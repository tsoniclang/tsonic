use std::time::Instant;

fn exact(x: f64) -> bool {
    x >= i32::MIN as f64 && x <= i32::MAX as f64 && x.to_bits() != (-0.0f64).to_bits()
        && (x as i32) as f64 == x
}

fn main() {
    let inputs = [Some(3.0), Some(3.5)];
    let mut state = 0u32;
    let mut total = 0u32;
    let begin = Instant::now();
    for _ in 0..65536 {
        state = (state * 25173 + 13849) & 65535;
        let index = (state >> 15) as usize;
        if inputs[index].is_some_and(exact) {
            total += 1;
        }
    }
    let elapsed = begin.elapsed().as_nanos();
    assert_eq!(total, 32768);
    println!("{elapsed} {total}");
}

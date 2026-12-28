use std::time::Instant;

fn main() {
    let inputs = ["a😀b", "aéb"];
    let mut state = 0u32;
    let mut total = 0u32;
    let begin = Instant::now();
    for _ in 0..65536 {
        state = (state * 25173 + 13849) & 65535;
        let index = (state >> 15) as usize;
        if inputs[index].len() == 6 {
            total += 1;
        }
    }
    let elapsed = begin.elapsed().as_nanos();
    assert_eq!(total, 32768);
    println!("{elapsed} {total}");
}

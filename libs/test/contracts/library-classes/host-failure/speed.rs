use std::time::Instant;

fn main() {
    let errors = [std::io::Error::other("open"), std::io::Error::other("closed")];
    let mut state = 0u32;
    let mut total = 0u32;
    let begin = Instant::now();
    for _ in 0..65536 {
        state = (state * 25173 + 13849) & 65535;
        let index = (state >> 15) as usize;
        if errors[index].raw_os_error().is_none() {
            total += 1;
        }
    }
    let elapsed = begin.elapsed().as_nanos();
    assert_eq!(total, 65536);
    println!("{elapsed} {total}");
}

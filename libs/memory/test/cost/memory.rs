use std::time::Instant;

pub fn bench(name: &str) -> (u128, usize) {
    let mut total = 0u32;
    let start = Instant::now();
    match name {
        "fixed" => {
            for seed in 0..512 {
                let values: [u8; 4096] = std::array::from_fn(|i| (i + seed) as u8);
                for &value in &values {
                    total += u32::from(value);
                }
            }
        }
        "unfilled" => {
            for seed in 0..512 {
                let values: Vec<u8> = (0..4096).map(|i| (i + seed) as u8).collect();
                for value in values {
                    total += u32::from(value);
                }
            }
        }
        "words" | "zeroed" => {
            for seed in 0..256u32 {
                let values = if name == "zeroed" {
                    let mut values = vec![0u32; 4096];
                    for (i, value) in values.iter_mut().enumerate() {
                        *value = i as u32 + seed;
                    }
                    values
                } else {
                    (seed..seed + 4096).collect::<Vec<u32>>()
                };
                for value in values {
                    total += value;
                }
            }
        }
        _ => panic!("unknown memory case"),
    }
    (start.elapsed().as_nanos(), total as usize)
}

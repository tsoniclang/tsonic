use std::time::Instant;

#[derive(Default)]
struct Values {
    start: usize,
    count: usize,
    capacity: usize,
}

impl Values {
    fn add(&mut self, arena: &mut [u32], value: u32) {
        if self.count == self.capacity {
            let capacity = (self.count * 2).max(1);
            let next = arena[0] as usize;
            assert!(capacity <= 4095 - next);
            arena[0] += capacity as u32;
            arena.copy_within(self.start..self.start + self.count, next);
            self.capacity = capacity;
            self.start = next;
        }
        arena[self.start + self.count] = value;
        self.count += 1;
    }

    fn sum(&self, arena: &[u32]) -> u32 {
        arena[self.start..self.start + self.count].iter().sum()
    }
}

fn batch(seed: u32) -> u32 {
    let mut arena = vec![0; 4095];
    arena[0] = 1;
    let mut left = Values::default();
    let mut right = Values::default();
    for i in 0..1024 {
        left.add(&mut arena, seed + i);
        right.add(&mut arena, seed + 1024 - i);
    }
    left.sum(&arena) + right.sum(&arena) + arena[0]
}

pub fn bench(name: &str) -> (u128, usize) {
    assert_eq!(name, "arena");
    let start = Instant::now();
    let total: u32 = (0..256).map(batch).sum();
    (start.elapsed().as_nanos(), total as usize)
}

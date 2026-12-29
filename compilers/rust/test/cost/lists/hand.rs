use tsonic_runtime::map;
use tsonic_runtime::Text;

pub fn sieve(limit: u32) -> Option<u32> {
    let mut marked = Vec::new();
    for _ in 0..limit { marked.push(false); }
    let mut found = 0;
    for i in 2..limit {
        if *marked.get(i as usize)? { continue; }
        found += 1;
        let mut j = i.wrapping_add(i);
        while j < limit {
            *marked.get_mut(j as usize)? = true;
            j = j.wrapping_add(i);
        }
    }
    Some(found)
}

fn square(size: u32, first: f64) -> Vec<Vec<f64>> {
    let mut rows = Vec::new();
    for i in 0..size {
        let mut row = Vec::new();
        for j in 0..size { row.push(first + f64::from(i.wrapping_mul(j) % 7)); }
        rows.push(row);
    }
    rows
}

pub fn matrix(size: u32) -> Option<f64> {
    let left = square(size, 1.0);
    let right = square(size, 2.0);
    let mut sum = 0.0;
    for i in 0..size as usize {
        for j in 0..size as usize {
            let mut cell = 0.0;
            for k in 0..size as usize {
                cell += left.get(i)?.get(k)? * right.get(k)?.get(j)?;
            }
            sum += cell;
        }
    }
    Some(sum)
}

fn sift(rows: &mut [u32], mut at: usize, count: usize) -> Option<()> {
    loop {
        let mut child = at * 2 + 1;
        if child >= count { return Some(()); }
        if child + 1 < count && rows.get(child + 1)? > rows.get(child)? { child += 1; }
        if rows.get(at)? >= rows.get(child)? { return Some(()); }
        rows.swap(at, child);
        at = child;
    }
}

pub fn sorted(count: u32) -> Option<u32> {
    let mut rows = Vec::new();
    for i in 0..count { rows.push(i.wrapping_mul(7919) % 100_003); }
    let count = count as usize;
    for at in (0..count / 2).rev() { sift(&mut rows, at, count)?; }
    for last in (1..count).rev() {
        rows.swap(0, last);
        sift(&mut rows, 0, last)?;
    }
    rows.get(count / 3).copied()
}

struct Point { x: f64, y: f64 }

pub fn points(count: i32) -> Option<f64> {
    let mut rows = Vec::new();
    for i in 0..count { rows.push(Point { x: f64::from(i % 10), y: 0.5 }); }
    for i in 0..rows.len() {
        let point = rows.get_mut(i)?;
        point.y += point.x;
    }
    Some(rows.iter().map(|p| p.x * p.x + p.y * p.y).sum())
}

pub fn words(count: i32, name: &str) -> i32 {
    let mut rows = Vec::new();
    for i in 0..count { rows.push(format!("{name} {i}")); }
    rows.iter().filter(|word| word.as_str() != name).count() as i32
}

pub fn counted(count: i32) -> i32 {
    // Insertion order requires both the entry vector and the lookup table.
    let mut seen = map::new();
    for i in 0..count {
        let key = i % 1009;
        let value = map::get(&seen, key).unwrap_or(0) + 1;
        map::put(&mut seen, key, value);
    }
    map::get(&seen, 5).unwrap_or(0)
}

pub fn spread(source: &[u8]) -> Vec<u8> { source.to_vec() }
pub fn transfer(source: Vec<u8>) -> Vec<u8> { source }
pub fn copy_words(source: &[Text]) -> Vec<Text> { source.to_vec() }

pub fn middle(source: &[u8], first: u32, last: u32) -> Option<Vec<u8>> {
    let slice = source.get(first as usize..last as usize)?;
    let mut result = Vec::with_capacity(slice.len() + 2);
    result.push(1);
    result.extend_from_slice(slice);
    result.push(2);
    Some(result)
}

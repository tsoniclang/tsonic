use std::collections::HashMap;
use std::rc::Rc;
use tsonic_runtime::Text;

trait Change { fn next(&self, n: i32) -> i32; }
struct Mix(i32);
struct Shift(i32);
impl Change for Mix {
    fn next(&self, n: i32) -> i32 { (n.wrapping_mul(33) ^ self.0) & 8191 }
}
impl Change for Shift {
    fn next(&self, n: i32) -> i32 { n.wrapping_mul(17).wrapping_add(self.0) & 8191 }
}

fn repeat(count: i32, change: &dyn Change) -> i32 {
    let mut n = 1;
    for _ in 0..count { n = change.next(n); }
    n
}

pub fn methods(count: i32, seed: i32) -> i32 {
    if seed & 1 != 0 { repeat(count, &Mix(seed)) } else { repeat(count, &Shift(seed)) }
}

fn fold(count: i32, change: &dyn Fn(i32) -> i32) -> i32 {
    let mut n = 1;
    for _ in 0..count { n = change(n); }
    n
}

pub fn captures(count: i32, seed: i32) -> i32 {
    fold(count, &|n| (n.wrapping_mul(33) ^ seed) & 8191)
}

pub fn joined(count: i32, name: &str) -> u32 {
    let mut parts = Vec::new();
    for _ in 0..count { parts.push(name); }
    u32::try_from(parts.join(", ").len()).unwrap()
}

fn cut(text: &str) -> Option<u32> {
    match (text.find('{'), text.find('}')) {
        (Some(a), Some(b)) => Some(text.get(a..b)?.len() as u32),
        _ => Some(0),
    }
}

pub fn cuts(count: u32, name: &str) -> Option<u32> {
    let lines = [format!("{{{name}}}"), format!("title: {{{name} again}}!"), "{}".into(), "empty".into()];
    let mut bytes = 0u32;
    for i in 0..count { bytes = bytes.wrapping_add(cut(&lines[(i & 3) as usize])?); }
    Some(bytes)
}

pub fn large_cut(count: i32, text: &str) -> Option<u32> {
    let mut bytes = 0u32;
    for _ in 0..count { bytes = bytes.wrapping_add(cut(text)?); }
    Some(bytes)
}

pub fn compared(count: u32, name: &str) -> i32 {
    let suffix = format!("{name}.");
    let lines = [name, suffix.as_str(), "a name of great length", "after"];
    let mut sum = 0;
    for i in 0..count { sum += lines[(i & 3) as usize].cmp(name) as i32; }
    sum
}

pub fn spelling(count: i32) -> u32 {
    let mut bytes = 0u32;
    for i in 0..count { bytes = bytes.wrapping_add(i.to_string().len() as u32); }
    bytes
}

struct Row { key: i32, amount: i32 }

pub fn records(count: i32) -> i32 {
    let mut rows = Vec::new();
    for i in 0..count { rows.push(Row { key: i & 31, amount: i & 127 }); }
    rows.iter().filter(|r| r.key < 10).map(|r| r.amount).sum()
}

pub fn counted_words(count: u32, name: &str) -> Option<i32> {
    let mut keys = Vec::new();
    for i in 0..1009 { keys.push(format!("{name} {i}")); }
    let mut seen = HashMap::new();
    for i in 0..count { *seen.entry(keys.get((i % 1009) as usize)?).or_insert(0) += 1; }
    Some(seen.get(keys.get(5)?).copied().unwrap_or(0))
}

pub fn removals(count: i32) -> i32 {
    // Removing an entry must preserve insertion order in the other buffer.
    use tsonic_runtime::map;
    let mut rows = map::new();
    for i in 0..count { map::put(&mut rows, i, i & 127); }
    let mut sum = 0;
    for i in (0..count).step_by(2) { sum += map::take(&mut rows, i).unwrap_or(0); }
    sum + i32::try_from(map::length(&rows)).unwrap()
}

enum Arm { Integer(i32), Truth(bool) }

pub fn choices(count: i32) -> i32 {
    let mut sum = 0;
    for i in 0..count {
        let item = if i & 3 == 0 { Arm::Truth(true) } else { Arm::Integer(i & 15) };
        sum += match item { Arm::Integer(value) => value, Arm::Truth(flag) => i32::from(flag) };
    }
    sum
}

pub fn optional(count: i32) -> i32 {
    let mut sum = 0;
    for i in 0..count { sum += (i & 3 != 0).then_some(i & 15).unwrap_or(1); }
    sum
}

fn checked(i: i32) -> Result<i32, &'static str> {
    if i & 7 == 0 { Err("bad") } else { Ok(i & 3) }
}

pub fn caught(count: i32) -> i32 {
    let mut sum = 0;
    for i in 0..count { sum += checked(i).unwrap_or_else(|error| error.len() as i32); }
    sum
}

fn read(item: Rc<i32>) -> i32 { *item }

pub fn owners(count: i32, seed: i32) -> Option<i32> {
    let items = [Rc::new(seed), Rc::new(seed.wrapping_add(2))];
    let mut sum = 0i32;
    for _ in 0..count {
        sum = sum.wrapping_add(read(items.get(((sum >> 3) & 1) as usize)?.clone()));
    }
    Some(sum)
}

// The timed corpus uses exactly representable non-midpoints in fixed notation.
pub fn float_text(x: f64) -> Text { Text::from(x.to_string().as_str()) }

pub fn labelled_break(count: i32, seed: i32) -> Option<i32> {
    let items = [Rc::new(seed), Rc::new(seed.wrapping_add(2))];
    let mut sum = 0i32;
    for i in 0..count {
        let stop = i.wrapping_add(seed) & 15;
        'rows: for r in 0..3 {
            let part = items.get(((sum >> 3) & 1) as usize)?.clone();
            for c in 0..4 {
                sum = sum.wrapping_add((*part).wrapping_add(c) & 15);
                if r * 4 + c == stop { break 'rows; }
            }
            sum = sum.wrapping_add(r);
        }
    }
    Some(sum)
}

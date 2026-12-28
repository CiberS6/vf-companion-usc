/** Código QR da versão 4, correção L: 33 × 33 quadrados, até 78 bytes. Chega para o endereço da app. */
const SIZE = 33, DATA = 80, CHECK = 20;
export const QR_MAX_BYTES = 78;

const multiply = (a: number, b: number): number => {
  let product = 0;
  for (let i = 7; i >= 0; i--) product = (product << 1) ^ ((product >>> 7) * 0x11d) ^ (((b >>> i) & 1) * a);
  return product;
};
/** Bytes de correção (Reed-Solomon). */
function checkBytes(data: number[]): number[] {
  const divisor: number[] = [...Array<number>(CHECK - 1).fill(0), 1];
  for (let i = 0, root = 1; i < CHECK; i++, root = multiply(root, 2)) {
    for (let j = 0; j < CHECK; j++) divisor[j] = multiply(divisor[j]!, root) ^ (divisor[j + 1] ?? 0);
  }
  const rest = Array<number>(CHECK).fill(0);
  for (const byte of data) {
    const factor = byte ^ rest.shift()!;
    rest.push(0);
    divisor.forEach((d, i) => { rest[i]! ^= multiply(d, factor); });
  }
  return rest;
}

const MASKS: ((x: number, y: number) => boolean)[] = [
  (x, y) => (x + y) % 2 === 0, (_, y) => y % 2 === 0, (x) => x % 3 === 0, (x, y) => (x + y) % 3 === 0,
  (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0, (x, y) => ((x * y) % 2) + ((x * y) % 3) === 0,
  (x, y) => (((x * y) % 2) + ((x * y) % 3)) % 2 === 0, (x, y) => (((x + y) % 2) + ((x * y) % 3)) % 2 === 0,
];

/** Quanto o desenho é difícil de ler: menos é melhor. */
function penalty(grid: boolean[][]): number {
  let total = 0, dark = 0;
  const lines = [...grid, ...grid.map((_, x) => grid.map((row) => row[x]!))];
  for (const line of lines) {
    const text = line.map(Number).join("");
    for (const run of text.match(/0{5,}|1{5,}/g) ?? []) total += run.length - 2;
    for (let i = 0; i + 11 <= SIZE; i++) if (["10111010000", "00001011101"].includes(text.slice(i, i + 11))) total += 40;
  }
  for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) {
    if (grid[y]![x]) dark++;
    if (x && y && grid[y]![x] === grid[y]![x - 1] && grid[y]![x] === grid[y - 1]![x] && grid[y]![x] === grid[y - 1]![x - 1]) total += 3;
  }
  return total + Math.floor(Math.abs(dark * 20 - SIZE * SIZE * 10) / (SIZE * SIZE)) * 10;
}

/** `true` = quadrado escuro. `mask` só serve para os testes: sem ela, escolhe a que se lê melhor. */
export function qrCode(text: string, mask?: number): boolean[][] {
  const bytes = new TextEncoder().encode(text);
  if (bytes.length > QR_MAX_BYTES) throw new Error("Texto grande demais para o QR");
  const bits = ["0100", bytes.length.toString(2).padStart(8, "0"), ...Array.from(bytes, (b) => b.toString(2).padStart(8, "0")), "0000"].join("");
  const data = (bits.match(/.{8}/g) ?? []).map((b) => parseInt(b, 2));
  for (let pad = 0xec; data.length < DATA; pad ^= 0xec ^ 0x11) data.push(pad);
  const all = [...data, ...checkBytes(data)];

  const grid = Array.from({ length: SIZE }, () => Array<boolean>(SIZE).fill(false));
  const fixed = Array.from({ length: SIZE }, () => Array<boolean>(SIZE).fill(false));
  const put = (x: number, y: number, dark: boolean) => { if (grid[y]?.[x] !== undefined) { grid[y]![x] = dark; fixed[y]![x] = true; } };
  for (let i = 0; i < SIZE; i++) { put(6, i, i % 2 === 0); put(i, 6, i % 2 === 0); }
  const square = (cx: number, cy: number, radius: number, light: number[]) => {
    for (let dy = -radius; dy <= radius; dy++) for (let dx = -radius; dx <= radius; dx++) put(cx + dx, cy + dy, !light.includes(Math.max(Math.abs(dx), Math.abs(dy))));
  };
  for (const [x, y] of [[3, 3], [SIZE - 4, 3], [3, SIZE - 4]] as const) square(x, y, 4, [2, 4]);
  square(26, 26, 2, [1]);
  const format = (m: number) => {
    const value = (1 << 3) | m;
    let rest = value;
    for (let i = 0; i < 10; i++) rest = (rest << 1) ^ ((rest >>> 9) * 0x537);
    const code = ((value << 10) | rest) ^ 0x5412;
    const bit = (i: number) => ((code >>> i) & 1) === 1;
    for (let i = 0; i < 6; i++) put(8, i, bit(i));
    put(8, 7, bit(6)); put(8, 8, bit(7)); put(7, 8, bit(8));
    for (let i = 9; i < 15; i++) put(14 - i, 8, bit(i));
    for (let i = 0; i < 8; i++) put(SIZE - 1 - i, 8, bit(i));
    for (let i = 8; i < 15; i++) put(8, SIZE - 15 + i, bit(i));
    put(8, SIZE - 8, true);
  };
  format(0);
  let n = 0;
  for (let right = SIZE - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let step = 0; step < SIZE; step++) for (const x of [right, right - 1]) {
      const y = ((right + 1) & 2) === 0 ? SIZE - 1 - step : step;
      if (fixed[y]![x]) continue;
      grid[y]![x] = n < all.length * 8 && ((all[n >>> 3]! >>> (7 - (n & 7))) & 1) === 1;
      n++;
    }
  }
  const masked = (m: number) => {
    format(m);
    return grid.map((row, y) => row.map((dark, x) => (fixed[y]![x] ? dark : dark !== MASKS[m]!(x, y))));
  };
  if (mask !== undefined) return masked(mask);
  return MASKS.map((_, m) => masked(m)).reduce((best, next) => (penalty(next) < penalty(best) ? next : best));
}

/**
 * Leitor de SQLite pequeno e só de leitura: percorre as tabelas inteiras de um ficheiro já em memória.
 * Não sabe escrever nem usar índices. Formato: https://www.sqlite.org/fileformat.html
 */
export type Value = string | number | null;

/** O ficheiro não é uma base de dados SQLite, ou está incompleto. */
export class SqliteError extends Error {}

const MAGIC = "SQLite format 3\u0000";
const TEXT = ["utf-8", "utf-8", "utf-16le", "utf-16be"];
/** Mais fundo do que isto, só um ficheiro estragado que aponta para si próprio. */
const MAX_DEPTH = 40;

/** Nomes das colunas, pela ordem em que estão guardadas, tirados do CREATE TABLE. */
export function columnNames(sql: string): string[] {
  const body = sql.slice(sql.indexOf("(") + 1, sql.lastIndexOf(")"));
  const parts: string[] = [];
  let depth = 0;
  let quote = "";
  let from = 0;
  for (let i = 0; i <= body.length; i++) {
    const c = body[i];
    if (quote) { if (c === quote) quote = ""; else if (c !== undefined) continue; }
    else if (c === '"' || c === "'" || c === "`") quote = c;
    else if (c === "[") quote = "]";
    else if (c === "(") depth++;
    else if (c === ")") depth--;
    if (c === undefined || (c === "," && !depth && !quote)) { parts.push(body.slice(from, i).trim()); from = i + 1; }
  }
  return parts.filter((p) => p && !/^(foreign|primary|unique|check|constraint)\b/i.test(p))
    .map((p) => (/^(?:"([^"]+)"|'([^']+)'|`([^`]+)`|\[([^\]]+)\]|(\S+))/.exec(p) ?? []).slice(1).find(Boolean) ?? "");
}

export class Sqlite {
  private readonly bytes: Uint8Array;
  private readonly view: DataView;
  private readonly pageSize: number;
  private readonly usable: number;
  private readonly text: TextDecoder;
  private readonly tables = new Map<string, { root: number; columns: string[] }>();

  constructor(buffer: ArrayBuffer) {
    this.bytes = new Uint8Array(buffer);
    this.view = new DataView(buffer);
    if (buffer.byteLength < 512 || new TextDecoder("latin1").decode(this.bytes.subarray(0, 16)) !== MAGIC) throw new SqliteError("not a database");
    const size = this.view.getUint16(16);
    this.pageSize = size === 1 ? 65536 : size;
    this.usable = this.pageSize - this.bytes[20]!;
    if (this.pageSize < 512 || this.usable < 480) throw new SqliteError("bad page size");
    this.text = new TextDecoder(TEXT[this.view.getUint32(56)] ?? "utf-8");
    for (const [type, name, , root, sql] of this.walk(1)) {
      if (type === "table" && typeof name === "string" && typeof root === "number" && typeof sql === "string") this.tables.set(name.toLowerCase(), { root, columns: columnNames(sql) });
    }
  }

  has(table: string): boolean { return this.tables.has(table.toLowerCase()); }
  columns(table: string): readonly string[] { return this.tables.get(table.toLowerCase())?.columns ?? []; }

  /** As linhas de uma tabela, só com as colunas pedidas. Uma linha antiga pode não ter as últimas: vêm a null. */
  rows<K extends string>(table: string, wanted: readonly K[]): Record<K, Value>[] {
    const found = this.tables.get(table.toLowerCase());
    if (!found) throw new SqliteError(`no table ${table}`);
    const at = wanted.map((name) => {
      const i = found.columns.findIndex((c) => c.toLowerCase() === name.toLowerCase());
      if (i < 0) throw new SqliteError(`no column ${table}.${name}`);
      return i;
    });
    const out: Record<K, Value>[] = [];
    for (const row of this.walk(found.root)) out.push(Object.fromEntries(wanted.map((name, k) => [name, row[at[k]!] ?? null])) as Record<K, Value>);
    return out;
  }

  private *walk(page: number, depth = 0): Generator<Value[]> {
    const start = (page - 1) * this.pageSize;
    if (page < 1 || start + this.pageSize > this.bytes.length || depth > MAX_DEPTH) throw new SqliteError("bad page");
    const head = start + (page === 1 ? 100 : 0);
    const kind = this.bytes[head]!;
    const count = this.view.getUint16(head + 3);
    if (kind === 5) {
      for (let i = 0; i < count; i++) yield* this.walk(this.view.getUint32(start + this.view.getUint16(head + 12 + 2 * i)), depth + 1);
      yield* this.walk(this.view.getUint32(head + 8), depth + 1);
    } else if (kind === 13) {
      for (let i = 0; i < count; i++) yield this.record(this.payload(start + this.view.getUint16(head + 8 + 2 * i)));
    } else throw new SqliteError("not a table page");
  }

  /** Inteiro de tamanho variável: [valor, posição a seguir]. */
  private varint(bytes: Uint8Array, at: number): [number, number] {
    let value = 0;
    for (let i = 0; i < 8; i++) {
      const b = bytes[at + i];
      if (b === undefined) throw new SqliteError("cut short");
      value = value * 128 + (b & 127);
      if (b < 128) return [value, at + i + 1];
    }
    return [value * 256 + (bytes[at + 8] ?? 0), at + 9];
  }

  /** O conteúdo de uma linha. O que não cabe na página continua numa lista de outras páginas. */
  private payload(cell: number): Uint8Array {
    const [size, afterSize] = this.varint(this.bytes, cell);
    const [, from] = this.varint(this.bytes, afterSize);
    const most = this.usable - 35;
    if (size <= most) return this.bytes.subarray(from, from + size);
    if (size > this.bytes.length) throw new SqliteError("bad row size");
    const least = Math.floor(((this.usable - 12) * 32) / 255) - 23;
    const wanted = least + ((size - least) % (this.usable - 4));
    const local = wanted <= most ? wanted : least;
    const out = new Uint8Array(size);
    out.set(this.bytes.subarray(from, from + local));
    let done = local;
    let next = this.view.getUint32(from + local);
    while (done < size) {
      const start = (next - 1) * this.pageSize;
      if (next < 1 || start + this.pageSize > this.bytes.length) throw new SqliteError("bad overflow page");
      const part = this.bytes.subarray(start + 4, start + 4 + Math.min(this.usable - 4, size - done));
      out.set(part, done);
      done += part.length;
      next = this.view.getUint32(start);
    }
    return out;
  }

  private record(data: Uint8Array): Value[] {
    const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
    const [headSize, first] = this.varint(data, 0);
    let head = first;
    let at = headSize;
    const out: Value[] = [];
    while (head < headSize) {
      const [type, next] = this.varint(data, head);
      head = next;
      const size = type >= 12 ? (type - 12 - (type % 2)) / 2 : [0, 1, 2, 3, 4, 6, 8, 8, 0, 0, 0, 0][type]!;
      if (at + size > data.length) throw new SqliteError("cut short");
      if (type >= 13 && type % 2) out.push(this.text.decode(data.subarray(at, at + size)));
      else if (type === 7) out.push(view.getFloat64(at));
      else if (type === 8 || type === 9) out.push(type - 8);
      else if (type >= 1 && type <= 6) out.push(readInt(view, at, size));
      // Vazio, ou binário, que esta app não usa.
      else out.push(null);
      at += size;
    }
    return out;
  }
}

function readInt(view: DataView, at: number, size: number): number {
  let value = view.getInt8(at);
  for (let i = 1; i < size; i++) value = value * 256 + view.getUint8(at + i);
  return value;
}

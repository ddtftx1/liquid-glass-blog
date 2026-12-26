/** 只声明本项目用到的 D1 形状，省得为几个类型装 @cloudflare/workers-types */
interface D1ResultMeta {
  last_row_id?: number;
  changes?: number;
}

interface D1Result<T = unknown> {
  success: boolean;
  results?: T[];
  meta?: D1ResultMeta;
}

interface D1PreparedStatement {
  bind(...values: unknown[]): D1PreparedStatement;
  first<T = unknown>(col?: string): Promise<T | null>;
  all<T = unknown>(): Promise<D1Result<T>>;
  run<T = unknown>(): Promise<D1Result<T>>;
}

interface D1Database {
  prepare(sql: string): D1PreparedStatement;
  execute?(sql: string): Promise<unknown>;
}

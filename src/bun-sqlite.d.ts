declare module "bun:sqlite" {
  export class Database {
    constructor(
      filename: string,
      options?: {
        create?: boolean;
        readonly?: boolean;
        readwrite?: boolean;
      },
    );

    close(): void;
    exec(sql: string): void;
    prepare(sql: string): {
      all(...params: readonly unknown[]): Array<Record<string, unknown>>;
      get(...params: readonly unknown[]): Record<string, unknown> | undefined;
      run(...params: readonly unknown[]): unknown;
    };
  }
}

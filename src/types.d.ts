declare module 'sql.js' {
  interface Database {
    run(sql: string, params?: any[]): void;
    exec(sql: string, params?: any[]): { columns: string[]; values: any[][] }[];
    export(): Uint8Array;
    close(): void;
  }

  interface SqlJsStatic {
    Database: new (data?: ArrayLike<number>) => Database;
  }

  export type Database = Database;
  function initSqlJs(): Promise<SqlJsStatic>;
  export default initSqlJs;
}

// Allow dynamic import of optional peer dependencies
declare module 'puppeteer' {
  interface PDFOptions {
    format?: string;
    margin?: Record<string, string>;
  }

  interface Page {
    setContent(html: string, options?: { waitUntil?: string }): Promise<void>;
    pdf(options?: PDFOptions): Promise<Uint8Array>;
  }

  interface Browser {
    newPage(): Promise<Page>;
    close(): Promise<void>;
  }

  interface Puppeteer {
    launch(options?: { headless?: boolean | string; args?: string[] }): Promise<Browser>;
  }

  const puppeteer: Puppeteer;
  export default puppeteer;
}

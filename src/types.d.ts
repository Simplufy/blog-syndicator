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

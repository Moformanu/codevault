/// <reference types="vite/client" />

declare module 'mammoth' {
  interface MammothResult {
    value: string;
    messages: Array<{ type: string; message: string }>;
  }
  export function extractRawText(input: { arrayBuffer: ArrayBuffer }): Promise<MammothResult>;
  const mammoth: { extractRawText: typeof extractRawText };
  export default mammoth;
}

declare module 'sql.js' {
  interface SqlJsExecResult {
    columns: string[];
    values: Array<Array<unknown>>;
  }
  interface SqlJsDatabase {
    exec: (sql: string) => SqlJsExecResult[];
    close: () => void;
  }
  interface SqlJsStatic {
    Database: new (data?: Uint8Array) => SqlJsDatabase;
  }
  const initSqlJs: (config?: { locateFile?: (file: string) => string }) => Promise<SqlJsStatic>;
  export default initSqlJs;
}

interface CodeVaultDesktopBridge {
  selectFolders: () => Promise<Array<{ name: string; path: string }>>;
  readFolder: (folderPath: string) => Promise<Array<{
    name: string;
    relativePath: string;
    fullPath: string;
    size: number;
    lastModified: number;
  }>>;
  readFile: (fullPath: string) => Promise<{ base64: string }>;
  platform: string;
}

interface Window {
  codevaultDesktop?: CodeVaultDesktopBridge;
}

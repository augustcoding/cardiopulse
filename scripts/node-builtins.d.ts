declare module 'node:fs' {
  export function existsSync(p: string): boolean;
  export function readdirSync(p: string): string[];
  export function readFileSync(p: string, encoding: 'utf8'): string;
  export function statSync(p: string): { isFile(): boolean; isDirectory(): boolean };
}

declare module 'node:path' {
  export function resolve(...paths: string[]): string;
  export function join(...paths: string[]): string;
  export function relative(from: string, to: string): string;
}

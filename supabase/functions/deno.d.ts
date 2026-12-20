// Ambient types so the editor's TypeScript server understands Supabase Deno Edge Functions.
declare const Deno: {
  env: {
    get(key: string): string | undefined
  }
  serve(handler: (req: Request) => Response | Promise<Response>): void
}

declare module 'https://esm.sh/@supabase/supabase-js@2' {
  // deno-lint-ignore no-explicit-any
  export function createClient(url: string, key: string): any
}

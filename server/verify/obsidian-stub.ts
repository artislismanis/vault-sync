// Stands in for the 'obsidian' runtime, which exists only inside the app.
// Only the one call that rest.ts makes at runtime.
export async function requestUrl(options: {
  url: string;
  method?: string;
  headers?: Record<string, string>;
  contentType?: string;
  body?: string | ArrayBuffer;
}): Promise<{ status: number; json: unknown; arrayBuffer: ArrayBuffer }> {
  const headers = { ...options.headers };
  if (options.contentType) headers['content-type'] = options.contentType;
  const res = await fetch(options.url, { method: options.method, headers, body: options.body });
  const arrayBuffer = await res.arrayBuffer();
  let json: unknown;
  try {
    json = JSON.parse(new TextDecoder().decode(arrayBuffer));
  } catch {
    json = undefined;
  }
  return { status: res.status, json, arrayBuffer };
}

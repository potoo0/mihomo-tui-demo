function parseRange(value, total) {
  const match = /^bytes=(\d*)-(\d*)$/.exec(value);
  if (!match || (!match[1] && !match[2])) return null;

  if (!match[1]) {
    const suffixLength = Number(match[2]);
    if (!Number.isSafeInteger(suffixLength) || suffixLength <= 0) return null;
    return { start: Math.max(0, total - suffixLength), end: total - 1 };
  }

  const start = Number(match[1]);
  const end = match[2] ? Math.min(Number(match[2]), total - 1) : total - 1;
  if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start > end || start >= total) {
    return null;
  }
  return { start, end };
}

export default {
  async fetch(request, env) {
    const response = await env.ASSETS.fetch(request);
    const rangeHeader = request.headers.get("range");

    if (!rangeHeader || response.status !== 200) {
      const headers = new Headers(response.headers);
      headers.set("accept-ranges", "bytes");
      return new Response(response.body, {
        status: response.status,
        statusText: response.statusText,
        headers,
      });
    }

    const bytes = new Uint8Array(await response.arrayBuffer());
    const range = parseRange(rangeHeader, bytes.byteLength);
    if (!range) {
      return new Response(null, {
        status: 416,
        headers: {
          "accept-ranges": "bytes",
          "content-range": `bytes */${bytes.byteLength}`,
        },
      });
    }

    const headers = new Headers(response.headers);
    headers.set("accept-ranges", "bytes");
    headers.set("content-range", `bytes ${range.start}-${range.end}/${bytes.byteLength}`);
    headers.set("content-length", String(range.end - range.start + 1));
    headers.delete("content-encoding");

    return new Response(bytes.slice(range.start, range.end + 1), {
      status: 206,
      statusText: "Partial Content",
      headers,
    });
  },
};

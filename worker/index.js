import releaseVersions from "../versions.json";

const MIHOMO_RELEASE = releaseVersions.mihomo;
const MIHOMO_RELEASE_PATH = `/api/releases/mihomo/${MIHOMO_RELEASE.version}`;
const MIHOMO_RELEASE_URL =
  `https://github.com/MetaCubeX/mihomo/releases/download/` +
  `${MIHOMO_RELEASE.version}/mihomo-linux-arm64-${MIHOMO_RELEASE.version}.gz`;

function releaseHeaders(upstream) {
  const headers = new Headers();
  headers.set("content-type", "application/octet-stream");
  headers.set("cache-control", "public, max-age=31536000, immutable");
  headers.set("content-disposition", 'attachment; filename="mihomo.gz"');
  headers.set("etag", `"${MIHOMO_RELEASE.sha256}"`);
  headers.set("x-release-sha256", MIHOMO_RELEASE.sha256);

  const encoding = upstream.headers.get("content-encoding");
  const length = upstream.headers.get("content-length");
  if (!encoding && length) headers.set("content-length", length);

  return headers;
}

async function serveMihomoRelease(request, ctx) {
  if (request.method !== "GET" && request.method !== "HEAD") {
    return new Response("Method Not Allowed", {
      status: 405,
      headers: { allow: "GET, HEAD" },
    });
  }

  const cache = caches.default;
  const cacheKey = new Request(
    new URL(MIHOMO_RELEASE_PATH, request.url).toString(),
    { method: "GET" },
  );
  const cached = await cache.match(cacheKey);
  if (cached) {
    if (request.method === "HEAD") {
      return new Response(null, {
        status: cached.status,
        headers: cached.headers,
      });
    }
    return cached;
  }

  let upstream;
  try {
    upstream = await fetch(MIHOMO_RELEASE_URL, {
      method: request.method,
      redirect: "follow",
      headers: {
        accept: "application/octet-stream",
        "user-agent": "mihomo-tui-demo/1.0",
      },
    });
  } catch {
    return new Response("Release unavailable", {
      status: 502,
      headers: { "cache-control": "no-store" },
    });
  }

  if (!upstream.ok) {
    upstream.body?.cancel().catch(() => {});
    return new Response("Release unavailable", {
      status: 502,
      headers: { "cache-control": "no-store" },
    });
  }

  if (request.method === "HEAD") {
    return new Response(null, {
      status: 200,
      headers: releaseHeaders(upstream),
    });
  }

  if (!upstream.body) {
    return new Response("Release unavailable", {
      status: 502,
      headers: { "cache-control": "no-store" },
    });
  }

  const response = new Response(upstream.body, {
    status: 200,
    headers: releaseHeaders(upstream),
  });

  ctx.waitUntil(
    cache.put(cacheKey, response.clone()).catch(() => {}),
  );

  return response;
}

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
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (url.pathname === MIHOMO_RELEASE_PATH) {
      return serveMihomoRelease(request, ctx);
    }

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

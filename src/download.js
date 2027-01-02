// Count decoded bytes. Content-Length describes the wire size when compressed.
export async function readDownload(response, onProgress) {
  const length = Number(response.headers.get("content-length"));
  const encoded = response.headers.get("content-encoding");
  const total = (!encoded || encoded === "identity") && length > 0 ? length : 0;
  let loaded = 0;
  const stream = response.body.pipeThrough(new TransformStream({
    transform(chunk, controller) {
      loaded += chunk.byteLength;
      onProgress(loaded, total);
      controller.enqueue(chunk);
    },
  }));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

export async function sha256Hex(bytes) {
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return [...new Uint8Array(digest)]
    .map(byte => byte.toString(16).padStart(2, "0"))
    .join("");
}

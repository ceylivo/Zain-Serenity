export class RequestBodyTooLargeError extends Error {
  constructor() {
    super("Request body exceeds the configured upload limit.");
    this.name = "RequestBodyTooLargeError";
  }
}

/**
 * Enforce the multipart request limit while reading the stream, before parsing
 * or buffering the full form body. Content-Length is only an early rejection;
 * the streamed byte count is authoritative.
 */
export async function readLimitedFormData(request: Request, maxBytes: number): Promise<FormData> {
  if (!Number.isSafeInteger(maxBytes) || maxBytes < 1) throw new RangeError("maxBytes must be a positive safe integer");
  const contentLength = request.headers.get("content-length");
  if (contentLength !== null) {
    const declared = Number(contentLength);
    if (!Number.isSafeInteger(declared) || declared < 0) throw new Error("Invalid Content-Length header.");
    if (declared > maxBytes) throw new RequestBodyTooLargeError();
  }
  const contentType = request.headers.get("content-type");
  if (!contentType?.toLowerCase().startsWith("multipart/form-data;")) {
    throw new Error("A multipart/form-data request is required.");
  }
  if (!request.body) throw new Error("Upload request body is missing.");

  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel();
        throw new RequestBodyTooLargeError();
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }

  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return new Response(bytes, { headers: { "Content-Type": contentType } }).formData();
}

import { NextResponse } from 'next/server'
import { z, type ZodType } from 'zod'

export const MAX_JSON_BODY_BYTES = 64 * 1024

export async function readJson<T>(request: Request, schema: ZodType<T>) {
  const length = Number(request.headers.get('content-length') ?? 0)
  if (Number.isFinite(length) && length > MAX_JSON_BODY_BYTES) {
    return { ok: false as const, response: NextResponse.json({ error: 'Request body too large' }, { status: 413 }) }
  }

  try {
    const reader = request.body?.getReader()
    if (!reader) return { ok: false as const, response: NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 }) }
    const chunks: Uint8Array[] = []
    let total = 0
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      total += value.byteLength
      if (total > MAX_JSON_BODY_BYTES) {
        await reader.cancel()
        return { ok: false as const, response: NextResponse.json({ error: 'Request body too large' }, { status: 413 }) }
      }
      chunks.push(value)
    }
    const bytes = new Uint8Array(total)
    let offset = 0
    for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength }
    const parsed = schema.safeParse(JSON.parse(new TextDecoder().decode(bytes)))
    if (!parsed.success) return { ok: false as const, response: NextResponse.json({ error: 'Invalid request body' }, { status: 400 }) }
    return { ok: true as const, data: parsed.data }
  } catch {
    return { ok: false as const, response: NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 }) }
  }
}

export const boundedString = (max: number) => z.string().trim().max(max)

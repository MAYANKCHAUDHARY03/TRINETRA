import { NextResponse } from 'next/server'
import { z } from 'zod'
import { callLLM, SYSTEM_PROMPTS } from '@/lib/llm'
import { boundedString, readJson } from '@/lib/api-security'

const schema = z.object({
  messages: z.array(z.object({ role: z.enum(['user', 'assistant']), content: boundedString(8000).min(1) }).strict()).min(1).max(20),
}).strict()

export async function POST(request: Request) {
  const parsed = await readJson(request, schema)
  if (!parsed.ok) return parsed.response
  try {
    return NextResponse.json(await callLLM(parsed.data.messages, SYSTEM_PROMPTS.MENTOR))
  } catch {
    return NextResponse.json({ error: 'Mentor service is temporarily unavailable' }, { status: 502 })
  }
}

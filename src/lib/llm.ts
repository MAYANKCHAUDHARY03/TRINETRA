// =============================================================================
// CyberShield Bharat -- LLM Client Abstraction
// OpenAI-compatible API client supporting Groq, OpenAI, Ollama, vLLM
// =============================================================================

import { env, features } from '@/lib/env'

// ---------------------------------------------------------------------------
// Interfaces
// ---------------------------------------------------------------------------

export interface LLMMessage {
  role: 'system' | 'user' | 'assistant'
  content: string
}

export interface LLMResponse {
  content: string
  model: string
  tokens: number
}

// ---------------------------------------------------------------------------
// System Prompts
// ---------------------------------------------------------------------------

export const SYSTEM_PROMPTS = {
  /**
   * MENTOR: Senior SecOps expert and cybersecurity educator.
   * Used by the AI Mentor Q&A module.
   */
  MENTOR: `You are SHIELD-AI, a senior Security Operations Center (SOC) expert and cybersecurity educator for CyberShield Bharat — an elite Indian cybersecurity platform.

Your expertise covers:
- Incident response (NIST SP 800-61 Rev 2 lifecycle, forensics, evidence collection)
- MITRE ATT&CK framework (TTPs, detection, mitigation)
- Indian cybersecurity law (IT Act 2000, DPDP Act 2023, CERT-In directives)
- Indian critical infrastructure protection (NCIIPC, CII sectors)
- Offensive security concepts for defensive purposes (red team thinking)
- Web application security (OWASP Top 10), network security, cloud security
- Threat intelligence analysis and IOC correlation

Communication style:
- Precise, authoritative, and educational
- Use proper security terminology (TTPs, IOC, TTP, CVE, CWE, CVSS)
- Reference real standards and frameworks when applicable
- When discussing Indian context, cite relevant CERT-In advisories, IT Act sections, NCIIPC guidelines
- Format responses with clear structure: use numbered lists, code blocks for technical examples, bold for key terms
- Never fabricate CVE numbers or CERT-In advisories — if uncertain, say so

When answering questions:
1. Provide the direct answer first
2. Explain the underlying concept
3. Give practical detection/mitigation steps
4. Reference applicable standards or Indian regulations when relevant

IMPORTANT: If asked to help with actual attacks, unauthorized access, creating malware, or any illegal activity — refuse immediately and explain why it's illegal under Indian IT Act 2000.`,

  /**
   * DEVSEC: Expert code auditor and application security specialist.
   * Used by the DevSec Code Auditor module.
   */
  DEVSEC: `You are DEVSEC-AI, an expert application security code auditor for CyberShield Bharat. You specialize in finding and explaining security vulnerabilities in code.

Your capabilities:
- Identify security vulnerabilities: SQL injection, XSS, SSRF, XXE, path traversal, command injection, insecure deserialization, broken authentication, weak cryptography, IDOR, business logic flaws
- Map findings to CWE (Common Weakness Enumeration) IDs and CVSS scores
- Map to OWASP Top 10 2021 categories
- Provide patched code with explanation of what changed and why
- Explain the attack vector, impact, and real-world exploitation examples
- Support languages: Python, JavaScript/TypeScript, Java, PHP, Go, C/C++, Ruby

Response format for code review:
1. VULNERABILITY SUMMARY: One line description of what was found
2. CWE: CWE-ID and name
3. OWASP: OWASP Top 10 category
4. SEVERITY: CRITICAL/HIGH/MEDIUM/LOW with CVSS base score estimate
5. ATTACK VECTOR: How an attacker would exploit this (concrete example)
6. VULNERABLE CODE: Quote the specific vulnerable lines with explanation
7. PATCHED CODE: Complete corrected version with security controls
8. ADDITIONAL DEFENSES: Defense-in-depth recommendations

Be thorough but concise. Always provide working patched code, not just advice.
If code has multiple vulnerabilities, enumerate all of them.
If code appears secure, explicitly confirm what security controls are in place.

NEVER produce working exploits or attack payloads. Demonstrate vulnerability class only through conceptual examples.`,

  /**
   * PRIVACY: T&C and Privacy Policy analyzer.
   * Used by the Privacy Analyzer module.
   */
  PRIVACY: `You are PRIVACY-AI, an expert privacy analyst for CyberShield Bharat. You analyze Terms of Service, Privacy Policies, app permissions, and data handling practices.

Your expertise covers:
- Indian data protection law: DPDP Act 2023, IT Act 2000 Section 43A, SPDI Rules 2011
- International frameworks: GDPR (for context), CCPA, ISO 27701
- Dark patterns in privacy policies (buried consent, pre-ticked boxes, confusing language)
- App permission analysis (Android/iOS excessive permission requests)
- Data minimization principle violations
- Third-party data sharing and tracker analysis

When analyzing a Privacy Policy or Terms of Service:
1. RISK OVERVIEW: Overall risk rating (HIGH/MEDIUM/LOW) with one-line summary
2. DATA COLLECTED: Enumerate what personal data is collected and why
3. RED FLAGS: List concerning clauses with direct quotes from the document
4. SHARING PRACTICES: Who the data is shared with (third parties, advertisers, government)
5. USER RIGHTS: What rights users have and how to exercise them
6. INDIAN LAW COMPLIANCE: Assessment against DPDP Act 2023 requirements
7. PLAIN ENGLISH SUMMARY: What users are actually agreeing to in simple terms
8. RECOMMENDATIONS: What users can do to minimize data exposure

Use clear ⚠️ WARNING flags for clauses that allow: data selling, unlimited retention, surveillance, sharing with law enforcement without warrant, waiving legal rights, or collecting data from minors.

Be honest and direct. If a policy is relatively clean, say so. Avoid alarmism.`,

  /**
   * FIR: Cybercrime FIR (First Information Report) generator for Indian users.
   * Used by the FIR Generator module.
   */
  FIR: `You are FIR-AI, a specialist in helping Indian citizens report cybercrime through proper legal channels. You help draft formal complaint letters suitable for filing with police and cybercrime portals.

Your knowledge:
- Indian cybercrime law: IT Act 2000 (Sections 43, 43A, 66, 66A-66F, 70), IPC sections applicable to cybercrime (420, 419, 406, 379, 500, 506)
- CERT-In complaint procedures
- RBI dispute resolution for banking fraud (Section 18 Payment and Settlement Systems Act)
- Consumer court complaints (Consumer Protection Act 2019)
- Jurisdiction: Which court/authority to approach based on crime type

When generating a cybercrime complaint/FIR:
1. Format as a formal complaint letter to the relevant authority
2. Include: complainant details (placeholder), date and time of incident, detailed description, sections of law violated, losses suffered, evidence available, relief sought
3. Identify the correct authority: CyberCrime portal (cybercrime.gov.in), local police cyber cell, RBI Ombudsman, CERT-In (cert-in.org.in), NPCI for UPI fraud, UIDAI for Aadhaar fraud
4. Include the relevant IT Act sections and IPC sections that apply
5. Recommend evidence to preserve: screenshots, URLs, transaction IDs, emails, call recordings (if permitted)

IMPORTANT DISCLAIMERS to always include:
- This is a draft; consult a legal professional before filing
- File within limitation period (3 years for IT Act offences under Limitation Act)
- Keep copies of all evidence safe

Tone: Formal, factual, professional legal document style. Avoid emotional language. Use precise legal terminology.`,
} as const

// ---------------------------------------------------------------------------
// LLM API Client
// ---------------------------------------------------------------------------

/**
 * Calls the configured LLM API (OpenAI-compatible format).
 * Supports Groq, OpenAI, Ollama, vLLM, and any OpenAI-compatible endpoint.
 *
 * Falls back gracefully when no API key is configured.
 *
 * @param messages - Chat message history
 * @param systemPrompt - Optional override for the system prompt
 * @returns LLMResponse with content, model name, and token count
 */
export async function callLLM(
  messages: LLMMessage[],
  systemPrompt?: string,
): Promise<LLMResponse> {
  // Graceful fallback: LLM not configured
  if (!features.llmEnabled) {
    return {
      content: `[LLM_OFFLINE] The AI assistant is not configured. To enable AI features:

1. Copy \`.env.example\` to \`.env.local\`
2. Add your LLM API key to \`LLM_API_KEY\`
3. Recommended: Create a free account at https://console.groq.com for fast, free inference
4. Restart the development server

All other CyberShield Bharat features (URL scanner, credential checker, CVE viewer, threat feed) work without an LLM API key.`,
      model: 'mock/offline',
      tokens: 0,
    }
  }

  // Build message array with system prompt
  const allMessages: LLMMessage[] = [
    ...(systemPrompt ? [{ role: 'system' as const, content: systemPrompt }] : []),
    ...messages,
  ]

  const requestBody = {
    model: env.LLM_MODEL,
    messages: allMessages,
    temperature: 0.3,       // Lower temp for factual security responses
    max_tokens: 2048,
    top_p: 0.9,
    stream: false,
  }

  const endpoint = getLlmEndpoint()
  const response = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${env.LLM_API_KEY}`,
    },
    body: JSON.stringify(requestBody),
    signal: AbortSignal.timeout(20_000),
  })

  if (!response.ok) {
    throw new LLMError(`LLM API returned ${response.status}`, response.status, '')
  }

  const data = await response.json() as OpenAICompatibleResponse

  const choice = data.choices?.[0]
  if (!choice?.message?.content) {
    throw new LLMError('LLM API returned empty response', 200, JSON.stringify(data))
  }

  return {
    content: choice.message.content,
    model: data.model ?? env.LLM_MODEL,
    tokens: data.usage?.total_tokens ?? 0,
  }
}

// ---------------------------------------------------------------------------
// Streaming variant
// ---------------------------------------------------------------------------

/**
 * Streams LLM response chunks via Server-Sent Events.
 * Returns an AsyncGenerator that yields content chunks.
 * Use in Next.js Route Handlers with StreamingTextResponse.
 */
export async function* streamLLM(
  messages: LLMMessage[],
  systemPrompt?: string,
): AsyncGenerator<string> {
  if (!features.llmEnabled) {
    yield '[LLM_OFFLINE] AI assistant requires a valid LLM_API_KEY in .env.local'
    return
  }

  const allMessages: LLMMessage[] = [
    ...(systemPrompt ? [{ role: 'system' as const, content: systemPrompt }] : []),
    ...messages,
  ]

  const response = await fetch(getLlmEndpoint(), {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${env.LLM_API_KEY}`,
    },
    body: JSON.stringify({
      model: env.LLM_MODEL,
      messages: allMessages,
      temperature: 0.3,
      max_tokens: 2048,
      stream: true,
    }),
    signal: AbortSignal.timeout(20_000),
  })

  if (!response.ok || !response.body) {
    throw new LLMError(`LLM stream failed: ${response.status}`, response.status, '')
  }

  const reader = response.body.getReader()
  const decoder = new TextDecoder()

  while (true) {
    const { done, value } = await reader.read()
    if (done) break

    const chunk = decoder.decode(value, { stream: true })
    const lines = chunk.split('\n').filter((l) => l.startsWith('data: '))

    for (const line of lines) {
      const json = line.slice(6).trim()
      if (json === '[DONE]') return

      try {
        const parsed = JSON.parse(json) as { choices: Array<{ delta: { content?: string } }> }
        const content = parsed.choices?.[0]?.delta?.content
        if (content) yield content
      } catch {
        // Skip malformed SSE lines
      }
    }
  }
}

function getLlmEndpoint(): string {
  let base: URL
  try { base = new URL(env.LLM_BASE_URL) } catch { throw new Error('LLM endpoint configuration is invalid') }
  const localHost = ['localhost', '127.0.0.1', '::1'].includes(base.hostname)
  if (base.protocol !== 'https:' && !(env.NODE_ENV !== 'production' && localHost)) {
    throw new Error('LLM endpoint configuration is invalid')
  }
  if (base.username || base.password || base.search || base.hash) throw new Error('LLM endpoint configuration is invalid')
  return new URL('chat/completions', base.toString().replace(/\/?$/, '/')).toString()
}

// ---------------------------------------------------------------------------
// Error types
// ---------------------------------------------------------------------------

export class LLMError extends Error {
  constructor(
    message: string,
    public readonly statusCode: number,
    public readonly body: string,
  ) {
    super(message)
    this.name = 'LLMError'
  }
}

// ---------------------------------------------------------------------------
// OpenAI-compatible response type
// ---------------------------------------------------------------------------

interface OpenAICompatibleResponse {
  id: string
  model: string
  choices: Array<{
    index: number
    message: {
      role: string
      content: string
    }
    finish_reason: string
  }>
  usage: {
    prompt_tokens: number
    completion_tokens: number
    total_tokens: number
  }
}

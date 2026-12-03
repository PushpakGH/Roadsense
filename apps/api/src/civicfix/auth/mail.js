// Optional real mail transport. Never logs addresses, tokens or provider errors.
export function createMailer(config = {}, fetchImpl = globalThis.fetch) {
  return {
    available: config.provider === 'resend',
    publicUrl: config.publicUrl,
    async send({ email, subject, text, key }) {
      if (config.provider !== 'resend') throw new Error('Mail unavailable');
      const response = await fetchImpl('https://api.resend.com/emails', {
        method: 'POST', signal: AbortSignal.timeout(1500),
        headers: { authorization: `Bearer ${config.apiKey}`, 'content-type': 'application/json', 'idempotency-key': key },
        body: JSON.stringify({ from: config.from, to: [email], subject, text })
      });
      if (!response.ok) throw new Error('Mail delivery unavailable');
      const result = await response.json();
      if (typeof result.id !== 'string' || !result.id) throw new Error('Mail delivery unavailable');
    }
  };
}

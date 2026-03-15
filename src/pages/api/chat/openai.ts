import type { NextApiRequest, NextApiResponse } from 'next';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const { message } = req.body;
  if (!message) {
    return res.status(400).json({ error: 'Message is required' });
  }

  // Charger la clé API et le Prompt ID
  const apiKey = process.env.OPENAI_API_KEY || process.env.API_KEY;
  const promptId = process.env.OPENAI_PROMPT_ID || 'pmpt_69b6f6470dec8195bf55c5fedbc1f90507d1373b195cf65f';

  if (!apiKey) {
    return res.status(500).json({ error: 'API key missing' });
  }

  try {
    // Log de debug
    console.log('OpenAI API call:', {
      apiKey: apiKey ? 'present' : 'missing',
      promptId,
      model: process.env.OPENAI_MODEL || 'gpt-4',
      message
    });

    const response = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: process.env.OPENAI_MODEL || 'gpt-4',
        messages: [
          // On ne garde que le Prompt ID comme message système
          { role: 'system', content: promptId },
          { role: 'user', content: message },
        ],
      }),
    });

    const data = await response.json();
    if (data.error) {
      console.error('OpenAI API error:', data.error);
      return res.status(500).json({ error: data.error.message });
    }
    const reply = data.choices?.[0]?.message?.content || '';
    return res.status(200).json({ reply });
  } catch (error) {
    console.error('OpenAI request failed:', error);
    return res.status(500).json({ error: 'OpenAI request failed' });
  }
}

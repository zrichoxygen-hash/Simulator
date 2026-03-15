import type { NextApiRequest, NextApiResponse } from 'next';

type SignupRequestBody = {
  email?: unknown;
  password?: unknown;
  metadata?: Record<string, unknown>;
};

function readEnv(...keys: string[]): string {
  for (const key of keys) {
    const value = process.env[key];
    if (typeof value === 'string' && value.trim()) {
      return value.trim();
    }
  }

  return '';
}

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse<{ userId?: string; email?: string; error?: string }>
) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const body = (req.body ?? {}) as SignupRequestBody;
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  const password = typeof body.password === 'string' ? body.password : '';

  if (!email || !password || password.length < 6) {
    return res.status(400).json({ error: 'Email and password are required (password min 6 chars).' });
  }

  const supabaseUrl = readEnv('SUPABASE_URL', 'NEXT_PUBLIC_SUPABASE_URL', 'EXT_PUBLIC_SUPABASE_URL');
  const serviceRoleKey = readEnv('SUPABASE_SERVICE_ROLE_KEY', 'SUPABASE_SECRET_KEY');

  if (!supabaseUrl || !serviceRoleKey) {
    return res.status(500).json({ error: 'Supabase server environment variables are missing.' });
  }

  const endpoint = `${supabaseUrl.replace(/\/$/, '')}/auth/v1/admin/users`;

  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        apikey: serviceRoleKey,
        Authorization: `Bearer ${serviceRoleKey}`
      },
      body: JSON.stringify({
        email,
        password,
        email_confirm: true,
        user_metadata: {
          ...(body.metadata ?? {}),
          role: 'student'
        }
      })
    });

    const data = (await response.json().catch(() => ({}))) as {
      id?: string;
      email?: string;
      msg?: string;
      message?: string;
      error_description?: string;
      error?: string;
    };

    if (!response.ok) {
      const message = data.msg || data.message || data.error_description || data.error || 'Failed to create user';
      return res.status(response.status).json({ error: message });
    }

    return res.status(201).json({
      userId: typeof data.id === 'string' ? data.id : undefined,
      email: typeof data.email === 'string' ? data.email : email
    });
  } catch {
    return res.status(500).json({ error: 'Unexpected server error while creating user.' });
  }
}

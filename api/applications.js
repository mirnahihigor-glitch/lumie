import { createClient } from '@supabase/supabase-js';

const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false }
});
const allowedStatuses = new Set(['new', 'replied', 'saved', 'trash']);
const json = (res, status, data) => res.status(status).json(data);
function isAdmin(req) {
  const expected = process.env.ADMIN_TOKEN;
  const supplied = req.headers.authorization?.startsWith('Bearer ')
    ? req.headers.authorization.slice(7) : '';
  return Boolean(expected && supplied && supplied === expected);
}
function validBody(body) {
  const fields = ['name', 'email', 'phone', 'description'];
  if (!body || fields.some(k => typeof body[k] !== 'string' || !body[k].trim())) return 'Заполните все поля';
  if (body.name.trim().length > 120 || body.email.trim().length > 254 || body.phone.trim().length > 48 || body.description.trim().length > 10000) return 'Превышена допустимая длина поля';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(body.email.trim())) return 'Некорректный Email';
  return null;
}
export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method === 'OPTIONS') return res.status(204).end();
  try {
    if (req.method === 'POST') {
      const error = validBody(req.body);
      if (error) return json(res, 400, { error });
      const { data, error: dbError } = await supabase.from('applications').insert({
        name: req.body.name.trim(), email: req.body.email.trim(),
        phone: req.body.phone.trim(), description: req.body.description.trim()
      }).select('id,created_at').single();
      if (dbError) throw dbError;
      return json(res, 201, { ok: true, id: data.id, created_at: data.created_at });
    }
    if (req.method === 'GET') {
      if (!isAdmin(req)) return json(res, 401, { error: 'Требуется авторизация администратора' });
      const status = typeof req.query.status === 'string' ? req.query.status : null;
      if (status && !allowedStatuses.has(status)) return json(res, 400, { error: 'Недопустимый статус' });
      let query = supabase.from('applications').select('id,created_at,name,email,phone,description,status').order('created_at', { ascending: false }).limit(500);
      if (status) query = query.eq('status', status);
      const { data, error } = await query;
      if (error) throw error;
      return json(res, 200, data);
    }
    return res.setHeader('Allow', 'GET, POST, OPTIONS').status(405).json({ error: 'Метод не поддерживается' });
  } catch (error) {
    console.error('applications API:', error);
    return json(res, 500, { error: 'Внутренняя ошибка сервера' });
  }
}

import { createClient } from '@supabase/supabase-js';

const STATUSES = new Set(['new', 'replied', 'saved', 'trash']);
const COLUMNS = 'id,created_at,name,email,phone,description,status';

function json(res, status, data) {
  return res.status(status).json(data);
}
function getSupabase() {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) {
    const error = new Error('На сервере не настроены SUPABASE_URL и SUPABASE_SERVICE_ROLE_KEY');
    error.statusCode = 503;
    throw error;
  }
  try {
    new URL(url);
  } catch {
    const error = new Error('SUPABASE_URL имеет неверный формат');
    error.statusCode = 503;
    throw error;
  }
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false }
  });
}
function isAdmin(req) {
  const expected = process.env.ADMIN_TOKEN;
  const authorization = req.headers.authorization || '';
  return Boolean(expected && authorization === `Bearer ${expected}`);
}
function validate(body) {
  if (!body || typeof body !== 'object') return 'Переданы некорректные данные';
  for (const key of ['name', 'email', 'phone', 'description']) {
    if (typeof body[key] !== 'string' || !body[key].trim()) return 'Заполните все поля';
  }
  if (body.name.trim().length > 120 || body.email.trim().length > 254 || body.phone.trim().length > 48 || body.description.trim().length > 10000) {
    return 'Превышена допустимая длина поля';
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(body.email.trim())) return 'Некорректный Email';
  return null;
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method === 'OPTIONS') return res.status(204).end();
  if (!['GET', 'POST'].includes(req.method)) {
    res.setHeader('Allow', 'GET, POST, OPTIONS');
    return json(res, 405, { error: 'Метод не поддерживается' });
  }
  if (req.method === 'GET' && !isAdmin(req)) {
    return json(res, 401, { error: 'Требуется авторизация администратора' });
  }
  if (req.method === 'POST') {
    const error = validate(req.body);
    if (error) return json(res, 400, { error });
  }

  try {
    const supabase = getSupabase();
    if (req.method === 'POST') {
      const { data, error } = await supabase.from('applications').insert({
        name: req.body.name.trim(),
        email: req.body.email.trim(),
        phone: req.body.phone.trim(),
        description: req.body.description.trim()
      }).select('id,created_at').single();
      if (error) throw error;
      return json(res, 201, { ok: true, id: data.id, created_at: data.created_at });
    }

    const status = typeof req.query.status === 'string' ? req.query.status : null;
    if (status && !STATUSES.has(status)) return json(res, 400, { error: 'Недопустимый статус' });
    let query = supabase.from('applications').select(COLUMNS).order('created_at', { ascending: false }).limit(500);
    if (status) query = query.eq('status', status);
    const { data, error } = await query;
    if (error) throw error;
    return json(res, 200, data);
  } catch (error) {
    console.error('GET/POST /api/applications:', error);
    const status = error.statusCode || 500;
    return json(res, status, { error: status === 503 ? error.message : 'Ошибка сервера при работе с базой данных' });
  }
}

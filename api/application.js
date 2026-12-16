import { createClient } from '@supabase/supabase-js';

const STATUSES = new Set(['new', 'replied', 'saved', 'trash']);
const COLUMNS = 'id,created_at,name,email,phone,description,status';
function json(res, status, data) { return res.status(status).json(data); }
function getSupabase() {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) {
    const error = new Error('На сервере не настроены SUPABASE_URL и SUPABASE_SERVICE_ROLE_KEY');
    error.statusCode = 503;
    throw error;
  }
  try { new URL(url); } catch {
    const error = new Error('SUPABASE_URL имеет неверный формат');
    error.statusCode = 503;
    throw error;
  }
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}
function isAdmin(req) {
  const token = process.env.ADMIN_TOKEN;
  return Boolean(token && req.headers.authorization === `Bearer ${token}`);
}
export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method === 'OPTIONS') return res.status(204).end();
  if (!['GET', 'PATCH'].includes(req.method)) {
    res.setHeader('Allow', 'GET, PATCH, OPTIONS');
    return json(res, 405, { error: 'Метод не поддерживается' });
  }
  if (!isAdmin(req)) return json(res, 401, { error: 'Требуется авторизация администратора' });
  const id = typeof req.query.id === 'string' ? req.query.id : '';
  if (!id || id.length > 100) return json(res, 400, { error: 'Не указан корректный ID заявки' });
  if (req.method === 'PATCH' && !STATUSES.has(req.body?.status)) {
    return json(res, 400, { error: 'Недопустимый статус' });
  }
  try {
    const supabase = getSupabase();
    if (req.method === 'GET') {
      const { data, error } = await supabase.from('applications').select(COLUMNS).eq('id', id).maybeSingle();
      if (error) throw error;
      return data ? json(res, 200, data) : json(res, 404, { error: 'Заявка не найдена' });
    }
    const { data, error } = await supabase.from('applications').update({ status: req.body.status }).eq('id', id).select('id,status').maybeSingle();
    if (error) throw error;
    return data ? json(res, 200, { ok: true, ...data }) : json(res, 404, { error: 'Заявка не найдена' });
  } catch (error) {
    console.error('GET/PATCH /api/application:', error);
    const status = error.statusCode || 500;
    return json(res, status, { error: status === 503 ? error.message : 'Ошибка сервера при работе с базой данных' });
  }
}

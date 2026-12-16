import { createClient } from '@supabase/supabase-js';
const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
const allowed = new Set(['replied', 'saved', 'trash', 'new']);
const admin = req => { const t = process.env.ADMIN_TOKEN; return Boolean(t && req.headers.authorization === `Bearer ${t}`); };
export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (!admin(req)) return res.status(401).json({ error: 'Требуется авторизация администратора' });
  const id = req.query.id;
  if (!id || typeof id !== 'string') return res.status(400).json({ error: 'Не указан ID заявки' });
  try {
    if (req.method === 'GET') {
      const { data, error } = await supabase.from('applications').select('id,created_at,name,email,phone,description,status').eq('id', id).maybeSingle();
      if (error) throw error;
      return data ? res.status(200).json(data) : res.status(404).json({ error: 'Заявка не найдена' });
    }
    if (req.method === 'PATCH') {
      const status = req.body?.status;
      if (!allowed.has(status)) return res.status(400).json({ error: 'Недопустимый статус' });
      const { data, error } = await supabase.from('applications').update({ status }).eq('id', id).select('id,status').maybeSingle();
      if (error) throw error;
      return data ? res.status(200).json({ ok: true, ...data }) : res.status(404).json({ error: 'Заявка не найдена' });
    }
    return res.setHeader('Allow', 'GET, PATCH').status(405).json({ error: 'Метод не поддерживается' });
  } catch (error) {
    console.error('application API:', error);
    return res.status(500).json({ error: 'Внутренняя ошибка сервера' });
  }
}

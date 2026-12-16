const express = require('express');
const ExcelJS = require('exceljs');
const path = require('path');
const fs = require('fs');

const app = express();
const PORT = process.env.PORT || 3000;
const DATA_DIR = path.join(__dirname, 'data');
const FILE = path.join(DATA_DIR, 'applications.xlsx');
const PUBLIC = path.join(__dirname, 'public');
let queue = Promise.resolve();

app.use(express.json({ limit: '100kb' }));
app.use(express.static(PUBLIC));

async function getWorkbook() {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const book = new ExcelJS.Workbook();
  if (fs.existsSync(FILE)) await book.xlsx.readFile(FILE);
  else {
    const sheet = book.addWorksheet('Заявки');
    sheet.columns = [
      { header: 'ID', key: 'id', width: 15 },
      { header: 'Дата', key: 'date', width: 24 },
      { header: 'Имя', key: 'name', width: 24 },
      { header: 'Email', key: 'email', width: 32 },
      { header: 'Телефон', key: 'phone', width: 24 },
      { header: 'Описание', key: 'description', width: 60 },
      { header: 'Статус', key: 'status', width: 18 }
    ];
    sheet.getRow(1).font = { bold: true };
    await book.xlsx.writeFile(FILE);
  }
  return book;
}

function rows(sheet) {
  const result = [];
  sheet.eachRow((row, number) => {
    if (number === 1 || !row.getCell(1).value) return;
    result.push({
      id: String(row.getCell(1).value),
      date: row.getCell(2).value,
      name: row.getCell(3).value || '',
      email: row.getCell(4).value || '',
      phone: row.getCell(5).value || '',
      description: row.getCell(6).value || '',
      status: row.getCell(7).value || 'new'
    });
  });
  return result;
}

async function readApplications() {
  const book = await getWorkbook();
  return rows(book.getWorksheet('Заявки'));
}

function write(task) { queue = queue.then(task, task); return queue; }

app.get('/api/applications', async (req, res) => {
  try { res.json(await readApplications()); }
  catch (e) { res.status(500).json({ error: 'Не удалось прочитать Excel-файл' }); }
});

app.get('/api/applications/:id', async (req, res) => {
  try {
    const item = (await readApplications()).find(x => x.id === req.params.id);
    item ? res.json(item) : res.status(404).json({ error: 'Заявка не найдена' });
  } catch (e) { res.status(500).json({ error: 'Ошибка чтения' }); }
});

app.post('/api/applications', (req, res) => write(async () => {
  const { name, email, phone, description } = req.body || {};
  if (!name || !email || !phone || !description) return res.status(400).json({ error: 'Заполните все поля' });
  const book = await getWorkbook();
  const sheet = book.getWorksheet('Заявки');
  const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const item = { id, date: new Date().toISOString(), name, email, phone, description, status: 'new' };
  sheet.addRow(item);
  await book.xlsx.writeFile(FILE);
  res.status(201).json({ ok: true, item });
}));

app.patch('/api/applications/:id/status', (req, res) => write(async () => {
  const allowed = ['new', 'replied', 'saved', 'trash'];
  const { status } = req.body || {};
  if (!allowed.includes(status)) return res.status(400).json({ error: 'Недопустимый статус' });
  const book = await getWorkbook();
  const sheet = book.getWorksheet('Заявки');
  let found = false;
  sheet.eachRow((row, number) => {
    if (number > 1 && String(row.getCell(1).value) === req.params.id) {
      row.getCell(7).value = status; found = true;
    }
  });
  if (!found) return res.status(404).json({ error: 'Заявка не найдена' });
  await book.xlsx.writeFile(FILE);
  res.json({ ok: true, id: req.params.id, status });
}));

app.listen(PORT, () => console.log(`Люмъе: http://localhost:${PORT}`));
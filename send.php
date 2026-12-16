<?php
declare(strict_types=1);

// PHP endpoint for InfinityFree. Set a real mailbox on YOUR hosted domain as FROM_EMAIL.
const RECIPIENT = 'mirnahihigor@gmail.com';
const FROM_EMAIL = 'forms@YOUR-DOMAIN.example'; // Change this to a mailbox/address on your hosted domain.
const FROM_NAME = 'Lumie Studio';

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store, no-cache, must-revalidate, max-age=0');
header('X-Content-Type-Options: nosniff');

function respond(int $status, array $payload): never {
    http_response_code($status);
    echo json_encode($payload, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}
function clean_field(mixed $value, int $max): string {
    if (!is_string($value)) return '';
    $value = trim(str_replace("\0", '', $value));
    return mb_substr($value, 0, $max, 'UTF-8');
}

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
    header('Allow: POST');
    respond(405, ['ok' => false, 'error' => 'Разрешён только POST-запрос']);
}

// JSON and regular form submissions are accepted.
$raw = file_get_contents('php://input');
$contentType = strtolower($_SERVER['CONTENT_TYPE'] ?? '');
$input = str_contains($contentType, 'application/json')
    ? json_decode($raw ?: '', true)
    : $_POST;
if (!is_array($input)) respond(400, ['ok' => false, 'error' => 'Некорректные данные формы']);

// Hidden honeypot: keep an empty input[name="website"] in the form.
if (!empty($input['website'])) respond(200, ['ok' => true]);

$name = clean_field($input['name'] ?? '', 120);
$email = clean_field($input['email'] ?? '', 254);
$phone = clean_field($input['phone'] ?? '', 48);
$description = clean_field($input['description'] ?? ($input['project'] ?? ''), 10000);
if ($name === '' || $email === '' || $phone === '' || $description === '') {
    respond(422, ['ok' => false, 'error' => 'Заполните имя, Email, телефон и описание проекта']);
}
if (!filter_var($email, FILTER_VALIDATE_EMAIL)) respond(422, ['ok' => false, 'error' => 'Укажите корректный Email']);

// Prevent header injection even if caller sends crafted content.
foreach ([$name, $email, $phone] as $value) {
    if (preg_match('/[\r\n]/', $value)) respond(422, ['ok' => false, 'error' => 'Недопустимые символы в данных']);
}

// Basic per-IP rate limit stored outside the public document root if possible.
// On InfinityFree this directory may be read-only; if so, continue without rate limiting.
$ip = $_SERVER['REMOTE_ADDR'] ?? 'unknown';
$rateDir = rtrim(sys_get_temp_dir(), DIRECTORY_SEPARATOR) . DIRECTORY_SEPARATOR . 'lumie-form-rate';
if (@is_dir($rateDir) || @mkdir($rateDir, 0700, true)) {
    $rateFile = $rateDir . DIRECTORY_SEPARATOR . hash('sha256', $ip) . '.json';
    $now = time();
    $times = [];
    if (is_file($rateFile)) {
        $stored = json_decode((string)@file_get_contents($rateFile), true);
        if (is_array($stored)) $times = array_filter($stored, fn($t) => is_int($t) && $t > $now - 600);
    }
    if (count($times) >= 5) respond(429, ['ok' => false, 'error' => 'Слишком много отправок. Попробуйте позже.']);
    $times[] = $now;
    @file_put_contents($rateFile, json_encode(array_values($times)), LOCK_EX);
}

if (!filter_var(FROM_EMAIL, FILTER_VALIDATE_EMAIL) || str_contains(FROM_EMAIL, 'YOUR-DOMAIN.example')) {
    error_log('Lumie form: configure FROM_EMAIL in send.php with a valid address on the hosted domain.');
    respond(503, ['ok' => false, 'error' => 'Форма пока не настроена. Пожалуйста, попробуйте позже.']);
}

$subjectText = 'Новая заявка с сайта Люмъе';
$subject = '=?UTF-8?B?' . base64_encode($subjectText) . '?=';
$submittedAt = date('Y-m-d H:i:s T');
$body = "Новая заявка с сайта Люмъе\n\n"
    . "Дата: {$submittedAt}\n"
    . "Имя: {$name}\n"
    . "Email: {$email}\n"
    . "Телефон: {$phone}\n\n"
    . "Описание проекта:\n{$description}\n";
$headers = [
    'MIME-Version: 1.0',
    'Content-Type: text/plain; charset=UTF-8',
    'From: ' . mb_encode_mimeheader(FROM_NAME, 'UTF-8') . ' <' . FROM_EMAIL . '>',
    'Reply-To: ' . $email,
    'X-Mailer: PHP/' . PHP_VERSION,
];

try {
    $sent = mail(RECIPIENT, $subject, $body, implode("\r\n", $headers));
} catch (Throwable $e) {
    error_log('Lumie form mail exception: ' . $e->getMessage());
    $sent = false;
}
if (!$sent) {
    error_log('Lumie form: PHP mail() returned false. Verify InfinityFree mail() support and sender/domain settings.');
    respond(502, ['ok' => false, 'error' => 'Не удалось отправить заявку. Попробуйте позже или свяжитесь с нами по Email.']);
}
respond(200, ['ok' => true, 'message' => 'Заявка отправлена']);

<?php
// Link do cliente com o nome no endereço: auria.2ldigitalhub.com/p/miguel-veiculos#<token>
// Entrega a mesma página do link (index.html), só trocando o título e a capa da prévia (WhatsApp, Instagram etc.)
// pelo nome do cliente. O planejamento em si continua precisando do token (depois do #), que nunca chega ao servidor.
require __DIR__ . '/capa/cliente.php';

$slug = strtolower((string)($_GET['c'] ?? ''));
$nome = preg_match('/^[a-z0-9-]{1,80}$/', $slug) ? capa_nome($slug) : null;
$html = file_get_contents(__DIR__ . '/index.html');
$e = fn($s) => htmlspecialchars($s, ENT_QUOTES, 'UTF-8');

// a página está em /p/; com /p/<nome> os caminhos relativos (../config.js) precisam desta base
$html = preg_replace('/<head>/', "<head>\n<base href=\"/p/\">", $html, 1);
if ($nome) {
  $t = 'Planejamento · ' . $nome;
  $html = preg_replace('#<title>.*?</title>#', '<title>' . $e($t) . '</title>', $html, 1);
  $html = preg_replace('#(<meta property="og:title" content=")[^"]*#', '${1}' . $e($t), $html, 1);
  $html = preg_replace('#(<meta property="og:description" content=")[^"]*#', '${1}' . $e('O planejamento de ' . $nome . ': datas de gravação, artes e leads do tráfego.'), $html, 1);
  $html = preg_replace('#(<meta property="og:image" content=")[^"]*#', '${1}https://auria.2ldigitalhub.com/p/capa/' . $slug . '.png', $html, 1);
}
header('Content-Type: text/html; charset=utf-8');
header('Cache-Control: no-cache');
echo $html;

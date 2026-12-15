<?php
// Capa da prévia do link do cliente (1200 x 630): fundo da 2L + "PLANEJAMENTO DO MÊS" + nome do cliente.
// Endereço: /p/capa/<nome-do-cliente>.png (o .htaccess manda para cá). Sem nome conhecido, ou sem a biblioteca de
// imagens no servidor, entrega a capa genérica (capa.png).
require __DIR__ . '/cliente.php';

$slug = strtolower((string)($_GET['c'] ?? ''));
$nome = preg_match('/^[a-z0-9-]{1,80}$/', $slug) ? capa_nome($slug) : null;
$generica = function () { header('Content-Type: image/png'); header('Cache-Control: public, max-age=3600'); readfile(__DIR__ . '/capa.png'); exit; };
if (!$nome || !function_exists('imagettftext')) $generica();

$im = @imagecreatefrompng(__DIR__ . '/fundo.png');
if (!$im) $generica();
$bold = __DIR__ . '/Poppins-Bold.ttf'; $med = __DIR__ . '/Poppins-Medium.ttf';
$branco = imagecolorallocate($im, 243, 243, 241); $laranja = imagecolorallocate($im, 255, 107, 26); $cinza = imagecolorallocate($im, 190, 190, 184);
$largura = function ($txt, $tam, $fonte) { $b = imagettfbbox($tam, 0, $fonte, $txt); return abs($b[2] - $b[0]); };

// nome em até 2 linhas, o maior tamanho que couber em 1000 px
$palavras = preg_split('/\s+/', trim($nome)); $linhas = [$nome]; $tam = 40;
foreach ([88, 80, 72, 64, 58, 52, 46, 40] as $t) {
  if ($largura($nome, $t, $bold) <= 1000) { $linhas = [$nome]; $tam = $t; break; }
  $ok = false;
  for ($i = 1; $i < count($palavras); $i++) {
    $a = implode(' ', array_slice($palavras, 0, $i)); $b = implode(' ', array_slice($palavras, $i));
    if ($largura($a, $t, $bold) <= 1000 && $largura($b, $t, $bold) <= 1000) { $linhas = [$a, $b]; $tam = $t; $ok = true; break; }
  }
  if ($ok) break;
}
imagettftext($im, 22, 0, 112, 238, $laranja, $med, 'PLANEJAMENTO DO MÊS');
$y = count($linhas) === 1 ? 300 + (int)($tam * 0.55) : 290 + (int)($tam * 0.75);
foreach ($linhas as $l) { imagettftext($im, $tam, 0, 106, $y, $branco, $bold, $l); $y += (int)($tam * 1.28); }
imagettftext($im, 22, 0, 112, 560, $cinza, $med, 'Datas de gravação, artes e leads do tráfego');

header('Content-Type: image/png');
header('Cache-Control: public, max-age=3600');
imagepng($im);

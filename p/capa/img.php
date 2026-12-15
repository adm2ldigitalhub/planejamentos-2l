<?php
// Capa da prévia do link do cliente (1200 x 630): fundo da 2L + "PLANEJAMENTO DO MÊS" + nome do cliente e, se tiver,
// a logo dele num selo à direita (o selo tem a cor gravada em clients.logo_fundo). Endereço: /p/capa/<nome-do-cliente>.png
// (o .htaccess manda para cá). Sem nome conhecido, ou sem a biblioteca de imagens no servidor, entrega a capa genérica.
require __DIR__ . '/cliente.php';

$slug = strtolower((string)($_GET['c'] ?? ''));
$info = preg_match('/^[a-z0-9-]{1,80}$/', $slug) ? capa_info($slug) : null;
$generica = function () { header('Content-Type: image/png'); header('Cache-Control: public, max-age=3600'); readfile(__DIR__ . '/capa.png'); exit; };
if (!$info || !function_exists('imagettftext')) $generica();
$nome = $info['nome'];

$im = @imagecreatefrompng(__DIR__ . '/fundo.png');
if (!$im) $generica();
imagealphablending($im, true); imagesavealpha($im, false);
$bold = __DIR__ . '/Poppins-Bold.ttf'; $med = __DIR__ . '/Poppins-Medium.ttf';
$branco = imagecolorallocate($im, 243, 243, 241); $laranja = imagecolorallocate($im, 255, 107, 26); $cinza = imagecolorallocate($im, 190, 190, 184);
$largura = function ($txt, $tam, $fonte) { $b = imagettfbbox($tam, 0, $fonte, $txt); return abs($b[2] - $b[0]); };

// logo do cliente (se tiver): selo arredondado de 300 x 300 à direita
$logo = null;
if (capa_logo_ok($info['logo'] ?? null)) {
  $ctx = stream_context_create(['http' => ['timeout' => 5, 'header' => "User-Agent: Mozilla/5.0\r\n"]]);
  $bin = @file_get_contents($info['logo'], false, $ctx, 0, 6 * 1024 * 1024);
  if ($bin) $logo = @imagecreatefromstring($bin);
}
$max = 1000;
if ($logo) {
  $max = 640;
  $x0 = 820; $y0 = 165; $s = 300; $r = 34;
  $hex = preg_match('/^#[0-9a-f]{6}$/i', $info['logo_fundo'] ?? '') ? $info['logo_fundo'] : '#ffffff';
  $cor = imagecolorallocate($im, hexdec(substr($hex, 1, 2)), hexdec(substr($hex, 3, 2)), hexdec(substr($hex, 5, 2)));
  imagefilledrectangle($im, $x0 + $r, $y0, $x0 + $s - $r, $y0 + $s, $cor);
  imagefilledrectangle($im, $x0, $y0 + $r, $x0 + $s, $y0 + $s - $r, $cor);
  foreach ([[$x0 + $r, $y0 + $r], [$x0 + $s - $r, $y0 + $r], [$x0 + $r, $y0 + $s - $r], [$x0 + $s - $r, $y0 + $s - $r]] as $p)
    imagefilledellipse($im, $p[0], $p[1], 2 * $r, 2 * $r, $cor);
  $lw = imagesx($logo); $lh = imagesy($logo); $area = $s - 60;
  $k = min($area / $lw, $area / $lh); $w = (int)round($lw * $k); $h = (int)round($lh * $k);
  imagecopyresampled($im, $logo, $x0 + (int)(($s - $w) / 2), $y0 + (int)(($s - $h) / 2), 0, 0, $w, $h, $lw, $lh);
}

// nome em até 2 linhas, o maior tamanho que couber
$palavras = preg_split('/\s+/', trim($nome)); $linhas = [$nome]; $tam = 34;
foreach ([88, 80, 72, 64, 58, 52, 46, 40, 34] as $t) {
  if ($largura($nome, $t, $bold) <= $max) { $linhas = [$nome]; $tam = $t; break; }
  $ok = false;
  for ($i = 1; $i < count($palavras); $i++) {
    $a = implode(' ', array_slice($palavras, 0, $i)); $b = implode(' ', array_slice($palavras, $i));
    if ($largura($a, $t, $bold) <= $max && $largura($b, $t, $bold) <= $max) { $linhas = [$a, $b]; $tam = $t; $ok = true; break; }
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

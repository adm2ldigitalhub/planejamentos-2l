<?php
// Acha o cliente pelo pedaço do endereço (miguel-veiculos → MIGUEL VEÍCULOS) na função cliente_capa_info do Supabase.
// Usa a mesma chave pública do site (config.js). Só devolve nome, logo e cor do selo da logo de cliente ativo; nada mais.
function capa_cfg(): ?array {
  $cfg = @file_get_contents(dirname(__DIR__, 2) . '/config.js');
  if (!$cfg || !preg_match('/SUPABASE_URL:\s*"([^"]+)"/', $cfg, $u) || !preg_match('/SUPABASE_ANON_KEY:\s*"([^"]+)"/', $cfg, $k)) return null;
  return [$u[1], $k[1]];
}
function capa_info(string $slug): ?array {
  $c = capa_cfg(); if (!$c) return null;
  $ctx = stream_context_create(['http' => [
    'method' => 'POST', 'timeout' => 4, 'ignore_errors' => true,
    'header' => "Content-Type: application/json\r\napikey: {$c[1]}\r\nAuthorization: Bearer {$c[1]}\r\n",
    'content' => json_encode(['s' => $slug]),
  ]]);
  $r = @file_get_contents($c[0] . '/rest/v1/rpc/cliente_capa_info', false, $ctx);
  $d = $r ? json_decode($r, true) : null;
  return is_array($d) && !empty($d['nome']) ? $d : null;
}
function capa_nome(string $slug): ?string { $d = capa_info($slug); return $d ? $d['nome'] : null; }
// a logo só é buscada no Drive (arquivo aberto) ou no bucket público "logos" do Supabase
function capa_logo_ok(?string $url): bool {
  if (!$url) return false;
  $c = capa_cfg(); $sup = $c ? preg_quote(parse_url($c[0], PHP_URL_HOST), '#') : 'x';
  return (bool)preg_match('#^https://(lh3\.googleusercontent\.com/d/[A-Za-z0-9_-]+(=[a-z0-9-]+)?|' . $sup . '/storage/v1/object/public/logos/[A-Za-z0-9_./-]+(\?v=\d+)?)$#', $url);
}

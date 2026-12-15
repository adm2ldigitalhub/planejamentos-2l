<?php
// Acha o nome do cliente pelo pedaço do endereço (miguel-veiculos → MIGUEL VEÍCULOS) na função cliente_capa do Supabase.
// Usa a mesma chave pública do site (config.js). Só devolve o nome de cliente ativo; nada mais.
function capa_nome(string $slug): ?string {
  $cfg = @file_get_contents(dirname(__DIR__, 2) . '/config.js');
  if (!$cfg || !preg_match('/SUPABASE_URL:\s*"([^"]+)"/', $cfg, $u) || !preg_match('/SUPABASE_ANON_KEY:\s*"([^"]+)"/', $cfg, $k)) return null;
  $ctx = stream_context_create(['http' => [
    'method' => 'POST', 'timeout' => 4, 'ignore_errors' => true,
    'header' => "Content-Type: application/json\r\napikey: {$k[1]}\r\nAuthorization: Bearer {$k[1]}\r\n",
    'content' => json_encode(['s' => $slug]),
  ]]);
  $r = @file_get_contents($u[1] . '/rest/v1/rpc/cliente_capa', false, $ctx);
  $n = $r ? json_decode($r, true) : null;
  return is_string($n) && $n !== '' ? $n : null;
}

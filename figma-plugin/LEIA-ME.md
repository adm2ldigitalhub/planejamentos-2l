# Plugin "Mandar para a Esteira" (Figma)

Manda a arte selecionada no Figma direto para a Esteira, virando template. Funciona no Figma gratuito.

## Instalar (uma vez por designer)
1. Baixe esta pasta (`manifest.json`, `code.js`, `ui.html`) para o computador.
2. Abra o **Figma de computador** (o aplicativo, não o site).
3. Menu **Plugins → Desenvolvimento → Importar plugin do manifesto…** e escolha o `manifest.json` desta pasta.

Quando houver versão nova, é só substituir os arquivos na mesma pasta (o Figma lê de novo ao abrir o plugin).

## Usar
1. Na Esteira: **Modelos → + Template → Pelo Figma → Gerar código** (vale 15 minutos, uso único).
2. No Figma: selecione a arte (o frame), abra **Plugins → Desenvolvimento → Mandar para a Esteira (2L)**, digite o código e clique em **Mandar**.
3. Volte para a Esteira: a prévia aparece sozinha. Confira e clique em **Criar template**.

## Como montar a arte no Figma
- Textos que mudam a cada post, com chaves: `{marca} {modelo}`, `{versao}`, `{ano} | {km} km`, `R$ {valor}`.
- Versão De/Por: `De R$ {valor_de}` com tachado (riscado) e `Por R$ {valor}`. Na Esteira, use a versão **de-por**.
- A camada da foto do carro se chama **FOTO**. O que fica abaixo dela vai por trás da foto; o que fica acima vai por cima.

## Por dentro
- `code.js` lê o frame (textos, FOTO, pedaços em PNG) e a tela `ui.html` envia.
- O envio usa o código: função `esteira-figma-plugin` (Supabase) devolve um link de envio de uso único; a Esteira busca pela função `esteira-figma` (com login).
- Nenhuma senha ou chave fica no plugin.

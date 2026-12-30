# Plugin "Mandar para a Esteira" (Figma)

Manda a arte selecionada no Figma direto para a Esteira, virando template. Funciona no Figma gratuito.

## Instalar (uma vez por designer)
1. Baixe esta pasta (`manifest.json`, `code.js`, `ui.html`) para o computador.
2. Abra o **Figma de computador** (o aplicativo, não o site).
3. Menu **Plugins → Desenvolvimento → Importar plugin do manifesto…** e escolha o `manifest.json` desta pasta.

Quando houver versão nova, é só substituir os arquivos na mesma pasta (o Figma lê de novo ao abrir o plugin).

## Usar
1. Na Esteira: **Esteira → Templates → Gerenciar modelos → + Template → Pelo Figma → Gerar código** (vale 15 minutos, uso único).
2. No Figma: selecione a arte (o frame), abra **Plugins → Desenvolvimento → Mandar para a Esteira V2 (2L)**, digite o código e clique em **Mandar para a Esteira**.
3. Volte para a Esteira: a IA diz o que é preço, modelo, texto fixo e foto. Confira, troque o que estiver errado e clique em **Criar template**.

## Como montar a arte no Figma
- Faça a arte normal, com um carro de exemplo. Não precisa renomear camada nem escrever chaves.
- Marca e modelo na mesma linha: deixe num texto só (pode ter cores diferentes), para nomes maiores não encostarem.
- Texto que virou imagem não é lido: deixe como texto o que muda a cada post.
- Se quiser marcar à mão, continua valendo: textos como `{marca} {modelo}` e `R$ {valor}`, e a camada da foto com o nome **FOTO**.
- Versão De/Por: preço antigo riscado. Na Esteira, use a versão **de-por**.

## Por dentro (versão 2)
- `code.js` manda cada texto, imagem e forma na ordem das camadas; a tela `ui.html` envia.
- A Esteira pergunta para a IA (função `esteira-ia`, ação `classificar_arte`) o que é cada item, e a pessoa confirma.
- O envio usa o código: função `esteira-figma-plugin` (Supabase) devolve um link de envio de uso único; a Esteira busca pela função `esteira-figma` (com login).
- Nenhuma senha ou chave fica no plugin.

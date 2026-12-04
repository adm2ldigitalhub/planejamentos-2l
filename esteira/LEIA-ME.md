# Esteira de posts: como ligar

A esteira é uma área do 2L Core (aba **Esteira**, ou `/esteira/`). Ela usa o mesmo login e o mesmo
Supabase. Só aparece para quem tem **Esteira de posts** marcado em **Ajustes > Gerenciar acessos**. Configurar
lojas e templates é só para quem tem **Administrador**. A montagem das artes acontece no navegador, sem custo.
Só a leitura das mensagens e as legendas usam a IA, que é paga à parte e não sai do plano do Claude.

## 1. Banco (uma vez)
No Supabase, abra **SQL Editor > New query**, cole o conteúdo de `esteira/esteira.sql` e clique em **Run**.
Rode depois do `supabase.sql`, porque ele usa as permissões de lá. O script cria as tabelas da esteira e o
bucket privado `esteira`. Ele não mexe nas tabelas do planejamento.

## 2. Templates (uma vez, e de novo quando mudar alguma camada)
1. O pacote dos templates já foi gerado em 19/11 (pasta `esteira-2l/build`). Só precisa gerar de novo
   quando mudar alguma camada ou fonte. Para isso, rode dentro da pasta `esteira-2l` (precisa do Python instalado):

   ```
   python build/montar_templates.py
   python build/montar_fontes.py
   ```
2. Abra a esteira, vá em **Templates > Importar pacote de templates do computador** e escolha a pasta **esteira-2l**.
3. Clique em **Ligar pelo nome** e abra as lojas que ficaram "sem cliente" para escolher à mão.
4. Abra cada loja e preencha os campos abaixo:
   - **ID da pasta do Drive**: o código no fim do link da pasta da loja.
   - **Subpastas**: por exemplo `04.CARROS/{MES_NUM}.{MES_NOME}/CARROS/{CARRO}`.
   - **Modelo de legenda**: cole uma legenda real da loja.
   - **Endereço, WhatsApp e site**.

Os ajustes de posição feitos na tela **Ajustar** ficam salvos: reimportar não apaga.

## 3. IA (Anthropic)
1. Entre em https://console.anthropic.com, coloque créditos (US$ 10 duram bastante) e crie uma **API key**.
2. Publique a função `esteira-ia`. Há dois jeitos:
   - **Pelo site do Supabase:** abra **Edge Functions > Deploy a new function > Via Editor**, use o nome
     `esteira-ia` e cole o conteúdo de `supabase/functions/esteira-ia/index.ts`.
   - **Pelo terminal:** `supabase functions deploy esteira-ia`.
3. Em **Edge Functions > Secrets**, crie o segredo `ANTHROPIC_API_KEY` com a chave.
4. Opcional: crie o segredo `ESTEIRA_MODELO` para trocar o modelo.
   - O padrão é `claude-opus-5-5`, que é o melhor e custa uns US$ 0,02 por carro.
   - `claude-haiku-5-5` sai bem mais barato, mas o texto fica mais simples.

## 4. Google Drive
Quem salva no Drive é o script do Google **Drive 2L** (o mesmo que organiza as pastas dos clientes), rodando na conta dona das pastas. A função `esteira-drive` já está publicada e só repassa o pedido para ele.
1. No projeto do script (script.google.com, conta criativo): **Implantar > Nova implantação**, tipo **App da Web**:
   - Executar como: **Eu**.
   - Quem pode acessar: **Qualquer pessoa**. O script confere no Supabase se quem pediu tem acesso à Esteira e só mexe dentro da pasta CLIENTES.
   - Copie o **URL do app da Web**.
2. O URL fica em `esteira_config.data.drive_script_url` (o Claude grava direto no banco).

Cada loja já aponta para a pasta do cliente. As artes vão para `06.CARROS/ANO/MM.MÊS/CARROS/<carro>`, os vendidos para `.../VENDIDOS/<carro>` e os comunicados para `02.ARTES/ANO/MM.MÊS/COMUNICADOS/`.
Se mudar o código do script depois, use **Implantar > Gerenciar implantações > editar > Nova versão**, para o link continuar o mesmo.

## Como usar
- **Abas**: **Posts** (com as sub-abas **Anúncios e vendidos** e **Comunicados**) e **Templates** (cadastro das lojas e das artes).
- **Posts > Anúncios e vendidos > + Novo lote**: arraste os ZIPs do WhatsApp, um por carro.
  - Confira a loja e o tipo de cada carro. A mensagem já vem do `_chat.txt` quando o ZIP tem o arquivo.
  - Escolha as fotos: a esteira já marca a capa e mais 8 fotos. Clique para marcar ou desmarcar e use "capa" para trocar a foto da arte. Só as marcadas são enviadas. A CTA entra sozinha no fim do carrossel.
  - Clique em **Criar lote**. As fotos sobem comprimidas e a IA lê as mensagens.
- **Posts**: clique no carro para revisar. Os status são Novo, Revisado, Salvo no Drive e Concluído. Os concluídos ficam escondidos (escolha "Todos, com concluídos" para ver). Clique no nome da coluna para ordenar.
  - Arraste e dê zoom na foto, troque a capa, confira os textos e a legenda. Tudo é salvo sozinho.
  - Em "Dados" aparecem só os campos que a arte da loja usa. Os outros ficam em "Outros dados" e só ajudam a legenda.
  - Só uma pessoa edita cada carro por vez. Os outros veem quem está editando.
  - Na barra de baixo: **Revisado ✓ e próximo** marca e já abre o próximo da lista; **← Anterior** e **Próximo →** só navegam.
  - A foto da capa já abre enquadrada: o veículo inteiro, com folga dos lados.
  - Marque vários posts (ou todos) para **mudar o status**, **Baixar (.zip)**, **Salvar no Drive** ou **Concluir ✓** de uma vez.
- **Posts > Comunicados > + Novo comunicado**: escreva o assunto, busque e marque as lojas. Os comunicados ficam numa lista só deles.
- **Templates**: busque a loja e clique para abrir a janela com o Drive, os contatos, o modelo de legenda e as artes.
- **Cliente novo (+ Template)**: escolha o cliente e a arte e suba três coisas: o PNG do Canva sem os textos e sem a foto (fundo transparente), o print da arte pronta e as fontes. Depois abre o **Ajustar textos**:
  - O print aparece por cima. Arraste cada texto até coincidir.
  - Use **+ Texto** para incluir marca e modelo, ano, KM, valor etc. e escolha fonte, peso, cor e alinhamento.
  - Em "Área da foto do carro", diga onde a foto entra.
  - Clique em **Salvar ajustes**.
- **Fonte ao subir template**: escolha na lista uma fonte já cadastrada (com prévia). Só suba arquivo de fonte quando ela não estiver na lista.
- **Trocar PNG** (na janela da loja, em cada arte): sobe uma arte de fundo nova e mantém textos, posições e fontes. Dá para trocar a fonte de todos os textos ali mesmo.
  - Se a área da foto do PNG não estiver transparente (por exemplo, um quadro branco), a esteira acha o quadro e coloca a foto por cima dele, recortada nos cantos.
  - Reimportar o pacote do computador não desfaz um PNG trocado pelo site.

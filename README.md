# Planejamentos 2L

Plataforma para montar o planejamento mensal dos clientes: pacote, datas de gravação (puxadas da Google Agenda) e artes por semana. Gera um arquivo pronto para mandar ao cliente pelo WhatsApp.

Tudo é gratuito: o site fica no **GitHub Pages**, os dados e as artes ficam no **Supabase** (plano free) e a agenda é lida pela **API do Google Calendar**.

Arquivos:

| Arquivo | Para que serve |
|---|---|
| `index.html` | A plataforma |
| `config.js` | Onde você cola as chaves do Supabase e do Google |
| `supabase.sql` | Cria as tabelas e a pasta das artes no Supabase |

Sem preencher o `config.js`, a página abre em **modo demonstração** (salva só no navegador). Bom para testar antes de configurar.

---

## 1. Supabase (dados e artes)

1. Crie uma conta em https://supabase.com e clique em **New project**. Região: *South America (São Paulo)*. Anote a senha do banco.
2. No menu lateral, abra **SQL Editor > New query**, cole todo o conteúdo de `supabase.sql` e clique em **Run**.
3. **Feche o cadastro público** (importante, senão qualquer pessoa cria conta):
   **Authentication > Sign In / Providers** e desligue **Allow new users to sign up**.
4. **Crie só o login do administrador** (`adm@2ldigitalhub.com`): **Authentication > Users > Add user > Create new user**, com uma senha e **Auto Confirm User** marcado. Os outros logins você cria depois pelo próprio site.
5. Copie as chaves em **Project Settings > API** (ou **Data API**):
   - **Project URL** → `SUPABASE_URL`
   - **anon public** → `SUPABASE_ANON_KEY`

   Cole no `config.js`. A chave *anon* pode ficar pública, quem protege os dados é o login.
6. **Publique a função de acessos** (uma vez), para criar logins pelo site:
   **Edge Functions > Deploy a new function > Via Editor**, nome `usuarios`, apague o exemplo, cole todo o conteúdo de `supabase/functions/usuarios/index.ts` e clique em **Deploy**. Não precisa criar nenhum segredo: a função já usa a chave interna do projeto, que nunca vai para o site.

> O plano grátis tem 1 GB para imagens. As artes são comprimidas (cerca de 200 KB cada), o que dá uns 5 mil artes. Quando estiver enchendo, use **Ajustes > Apagar imagens antigas**. Os textos continuam salvos e os arquivos já enviados aos clientes não são afetados.

> Projetos grátis do Supabase **pausam depois de 7 dias sem acesso**. Como vocês usam a plataforma só 1 ou 2 vezes por mês, isso aconteceria. Para evitar, o repositório já vem com uma tarefa automática do GitHub que acessa o Supabase a cada 3 dias. Ela é ligada no passo 2.5.

## 2. GitHub Pages (hospedagem)

1. Crie um repositório no GitHub (pode ser privado só se a conta for paga; no grátis, deixe **público**. Não tem problema: o código não tem dados de clientes).
2. Envie os arquivos `index.html`, `config.js`, `supabase.sql`, `README.md` e a pasta `.github` (**Add file > Upload files**; se a pasta oculta não aparecer, crie o arquivo `.github/workflows/manter-ativo.yml` em **Add file > Create new file** e cole o conteúdo). Pelo Claude Code isso vai junto sozinho.
3. Vá em **Settings > Pages**, em *Source* escolha **Deploy from a branch**, branch **main**, pasta **/ (root)**, e salve.
4. Em 1 ou 2 minutos o endereço aparece no topo da página, algo como
   `https://seu-usuario.github.io/planejamentos/`

5. **Ligue a tarefa que mantém o Supabase ativo:** no repositório, vá em **Settings > Secrets and variables > Actions > New repository secret** e crie dois segredos com os mesmos valores do `config.js`:
   - `SUPABASE_URL`
   - `SUPABASE_ANON_KEY`

   Depois abra a aba **Actions**, clique em **Manter Supabase ativo > Run workflow** para testar. Se ficar verde, está funcionando e passa a rodar sozinho.

   Se um dia o Supabase pausar mesmo assim, entre no painel e clique em **Restore project**. Os dados não se perdem. Faça isso em até 90 dias: depois disso o Supabase só libera o backup para baixar.

**Endereço atual: https://auria.2ldigitalhub.com** (hospedado na Hostinger, que publica sozinha cada envio para a branch `main` pela integração com o GitHub; o domínio e o DNS também estão na Hostinger). O endereço antigo core.2ldigitalhub.com leva sozinho para o novo.

O arquivo `.htaccess` na raiz força https e esconde da internet o que é interno (`.git`, `supabase/`, `drive/`, arquivos `.sql`, `.md` e outros).

## 3. Primeiro acesso

Abra o endereço, entre com o e-mail e senha criados no passo 1.4 e cadastre os clientes (só uma vez). Os dados ficam salvos no Supabase: pode fechar, trocar de computador ou celular, tudo continua lá. Em **Ajustes > Baixar backup** você baixa uma cópia de tudo em um arquivo.

## 4. Google Agenda (puxar as gravações sozinho)

A plataforma lê **todas as agendas que a sua conta Google enxerga**, procura no mês os eventos com o nome do cliente no título e preenche as datas de gravação.

1. Entre em https://console.cloud.google.com com o e-mail que tem acesso às agendas e crie um projeto (ex.: *Planejamentos 2L*).
2. **APIs e serviços > Biblioteca**, busque **Google Calendar API** e clique em **Ativar**.
3. **APIs e serviços > Tela de consentimento OAuth** (ou *Google Auth Platform*):
   - Tipo de usuário: **Externo** (ou **Interno**, se vocês usam Google Workspace com domínio próprio).
   - Nome do app: *Planejamentos 2L*, e-mail de suporte: o seu.
   - Em **Escopos/Acesso a dados**, adicione `.../auth/calendar.readonly`.
   - Em **Usuários de teste/Público**, adicione os e-mails da equipe que vão puxar a agenda.
4. **APIs e serviços > Credenciais > Criar credenciais > ID do cliente OAuth**:
   - Tipo: **Aplicativo da Web**
   - **Origens JavaScript autorizadas**: o endereço do site **sem a barra no final e sem a pasta**, por exemplo `https://seu-usuario.github.io` (e o domínio próprio, se tiver).
   - Crie e copie o **ID do cliente** para `GOOGLE_CLIENT_ID` no `config.js`.
5. Suba o `config.js` atualizado no GitHub.

Na primeira vez que clicar em **Puxar da Google Agenda**, o Google abre uma janela pedindo permissão. Como o app fica em modo de teste, ele avisa que “o Google não verificou este app”: clique em **Avançado > Acessar** (é o app de vocês mesmo). O acesso dura cerca de 1 hora, depois ele pede de novo com um clique.

**Como a agenda é lida**
- Nada entra no planejamento sozinho. O que vem da agenda aparece como **sugestão** e você escolhe: **Confirmar**, **A definir** ou **Não é desse cliente**. Dá para corrigir dia e horário antes.
- O nome não precisa estar completo. *Black Car Multimarcas* acha eventos com *Black Car*; *Manella Veículos* acha *Manella*. Palavras como multimarcas, veículos, automóveis e motors são ignoradas. Esses casos aparecem com a etiqueta “nome parecido”.
- Gravações em conjunto funcionam: *Gravação Manella e StartSeg* entra para os dois clientes. E *Gravação WR Consórcios* não entra para a *WR Veículos*, só para a WR Consórcios.
- Feriados nacionais (incluindo Carnaval e Corpus Christi) são marcados sozinhos e a sugestão já vem como **A definir**. O mesmo vale para eventos com “a definir” no título. Feriados de Londrina ou de outra cidade você coloca em **Ajustes**.
- No arquivo do cliente, a data a definir aparece tracejada com a etiqueta “A definir”.
- Se você mudar uma gravação na agenda depois de confirmar, ao puxar de novo aparece “A agenda agora diz…” com um botão para atualizar.
- Se o nome na agenda for bem diferente do cadastro, coloque em **Editar pacote > Outros nomes na agenda**.

## Início (cada pessoa vê do seu jeito)

- **Todos têm Início.** No topo: saudação com o nome, números que contam ao entrar, gráficos com animação curta (rosca da carteira, anel dos planejamentos do mês, entradas por mês, segmentos). Na primeira entrada da sessão a abertura tem um brilho a mais.
- **Administrador:** carteira, contratos (assinados / em andamento / sem, com acesso), CS, carga da equipe e segmentos.
- **Coordenação:** o mesmo, mas contrato aparece só como situação (função `contratos_resumo` no banco). Não abre o contrato nem vê valores.
- **Equipe (social media e outros):** os clientes dela (achados pela pessoa do ClickUp na equipe de cada cliente; o nome do login precisa bater com o nome no ClickUp, sem o "2L"), com a situação do planejamento do mês, e um resumo geral da casa.
- **Pendências** ficam na lateral, recolhidas, separadas por grupo.
- **Notificações:** sino no topo e "Novidades" no Início. O banco grava sozinho (tabela `notificacoes`, gatilhos): cliente novo e troca de situação (todos), formulário respondido (administrador), contrato assinado (administrador e coordenação). O "lido" fica no navegador, por login.
- Nomes do ClickUp aparecem sem o "2L" do fim ("Matheus Editor 2L" vira "Matheus Editor").

## Mensagem de boas-vindas

- Ao **cadastrar um cliente**, preencha o **responsável e o WhatsApp** dele (ficam no contato do CS). Abre a **mensagem para o grupo interno de onboarding**: cole no grupo da equipe e marque a social media.
- A social media cria o grupo do cliente e, na ficha, clica em **Boas-vindas do grupo**: a mensagem já vem com o nome do cliente e o link do formulário **daquele cliente** (a resposta chega ligada a ele).
- Em **Contratos > Formulários**, o link geral de cliente tem **Copiar com mensagem**: a mesma mensagem com o link geral, só escrever o nome.
- A apresentação ("Sou a Camila, Social Media") é editável e fica salva para as próximas. A marcação fica só **@**: depois de colar no WhatsApp, clique logo depois do @ e escolha o contato (texto colado não vira marcação).

## Briefing de atualização (reunião de onboarding)

- A apresentação de onboarding aberta pela ficha (com login) tem, depois dos combinados, as **6 etapas do briefing de atualização**: empresa (já preenchida), quanto mudar, logo, cores e fontes, o que manter e os templates. Cada etapa tem **Pular esta etapa**. Tudo salva sozinho (tabela `cliente_atualizacao`).
- Na etapa dos templates aparecem artes reais da Esteira (anúncio, vendido, chamada final e comunicado). A primeira leva **muda todo mês**. Clique para marcar as que o cliente gostou.
- **Gerar briefing**:
  - cria (ou atualiza) a tarefa do cliente na lista **IMPLEMENTAÇÃO** do ClickUp, com status "briefing ok" e prazo de 10 dias;
  - põe na tarefa o designer da vez (**roleta Eduardo → Jéssica**), a Camila e o Tráfego Pago (se o cliente tem);
  - salva o **PDF** em `01.INSTITUCIONAL` no Drive do cliente;
  - comenta na tarefa os links do briefing e do PDF.
- Depois do briefing vem a **Coleta dos acessos** (gestor de tráfego). Por último, os próximos passos.
- Os designers abrem `atualizacao.html?c=<cliente>` (botão **Briefing de atualização** na ficha). Ali estão as cores com HEX para copiar, o que entregar (obrigatório e opcional) e as **regras para os templates entrarem na Esteira**.

Templates na reunião: a galeria (`esteira/modelos.html`) guarda as artes prontas do mês em `esteira/modelos-cache/AAAA-MM/<tipo>.json` (Storage). Quem abre primeiro no mês desenha e guarda; o resto do mês abre na hora. Vira o mês, troca sozinho. "Outros exemplos" sempre desenha ao vivo.

## Apresentação da atualização (ClickUp → AURIA → cliente)

- O designer gera a apresentação (HTML de arquivo único + PDF) e salva os dois na pasta `01.INSTITUCIONAL` do cliente no Drive. Depois cola **o link de cada arquivo** num comentário da tarefa do cliente na lista **IMPLEMENTAÇÃO** e muda o status.
- **pronto para aprovação**: a AURIA copia o HTML (função `apresentacao`, tabela `cliente_apresentacao`). Só a equipe vê, na ficha: passo "Apresentação da atualização" e botão **Ver apresentação**.
- **aprovação cliente**: aparece para o cliente no link dele (chip "Sua nova identidade"). Continua aparecendo em alteração, aguardando pagamento, para aplicação e concluída.
- Em **aprovação cliente** com a apresentação no ar, a coordenação (Camila) recebe o aviso **Apresentação** no sino. Na ficha, **💬 Mensagem da apresentação** traz o texto pronto com o link da área do cliente.
- No fim da apresentação de onboarding (slide "Próximos passos", aberta pela ficha), o card **Área do cliente** tem o link fixo do cliente e a mensagem de boas-vindas para copiar ou abrir no WhatsApp.
- Se a tarefa entra em **aprovação cliente** sem a etiqueta **pago**, o administrador recebe um aviso **Cobrança** no sino (uma vez por tarefa), para passar ao financeiro.
- **Na hora:** o ClickUp avisa a AURIA (webhook) quando muda o status, a etiqueta ou entra um comentário. Um robô confere a lista a cada 30 minutos e religa o webhook se o ClickUp tiver suspendido. Na ficha, **↻ Puxar do ClickUp** confere na hora.
- A apresentação abre numa janela isolada (sandbox): o arquivo não tem acesso ao login nem aos dados da AURIA. Limite de 25 MB.

## Intro, 2L, mapa, agenda e equipe do ClickUp

- **Intro:** quando abre a AURIA numa aba nova (atualizar a página não repete), quando a pessoa volta depois de 2 horas sem usar, ou quando muda o período do dia, o símbolo da 2L se desenha (borda e as duas peças encaixando), aparece "Bom dia / Boa tarde / Boa noite, fulano" e o Início surge por baixo. Clique ou Esc pula.
- **Versão nova:** ao abrir, a AURIA confere se já saiu versão mais nova que a guardada pelo navegador e, se saiu, recarrega sozinho uma vez.
- **2L Digital Hub (conteúdo próprio):** a 2L é um cliente marcado como interno (`clients.interno`). Aparece num cartão fixo em cima da lista de Clientes, com ficha (metas no pacote), planejamento e postagens. Fica fora das contagens, dos contratos, do CS e do Início.
- **Dados da agência:** botão *Dados da agência* no cartão da 2L (ou em Ajustes). Todos veem e copiam; só o administrador edita. O endereço vira o ponto da 2L no mapa.
- **Mapa:** *Clientes > Mapa* (administrador e coordenação). Usa o endereço dos Dados da empresa de cada cliente; o ponto é achado no OpenStreetMap (um por segundo) e guardado em `clients.geo`. Lista ao lado em ordem de distância da 2L.
- **Agenda de gravações:** cartão no Início de administrador e coordenação, próximos 3 dias, com quantas gravações cada filmmaker tem nesses dias; quem grava no mesmo horário aparece lado a lado. Os endereços secretos iCal ficam em *Ajustes > Agendas de gravação* (tabela `agenda_fontes`, só administrador) e quem lê é a função `agenda` no Supabase.
- **Conferir equipe com o ClickUp:** botão no cartão *Carga da equipe* do Início. A função `clickup-equipe` lê quem está nas tarefas em RAIZ de cada lista e mostra: (1) o que está diferente da equipe salva no sistema, com botão para atualizar; (2) só administrador: prévia de quem sai e quem entra nas tarefas (fica a pessoa fixa, a Camila, + a equipe do cliente; sai quem não é da equipe) e botão para aplicar no ClickUp.

## Agenda de gravações (agenda.js)

- **Esteira > Agenda** (menu Esteira: Postagens, Templates e Agenda): semana ou mês, um filtro por filmmaker (cor de cada um), botão Atualizar (lê o Google Agenda na hora). Clicar no evento mostra o cliente, o combinado e abre a ficha. Embaixo, *Para agendar*: clientes com vídeo em iniciação que ainda não têm gravação marcada.
- **Ficha > Gravações:** o *combinado* (data fixa ou esporádico, frequência, dia/horário, dia que o cliente prefere, observação, quem coloca na agenda: Guilherme na reunião de onboarding ou Jhow, e o filmmaker) e o que a *agenda* mostra: frequência descoberta na agenda desde 1º/12/2026 (antes disso tem clientes antigos) (ex.: "a cada 15 dias, terça às 9h") e as próximas gravações. O cliente é reconhecido pelo nome no título do evento; se o título usar outro nome, preencha "nome na agenda".
- **Iniciação:** passo *Agenda de gravação*, feito quando o cliente já tem gravação marcada na agenda (ou quando marca "já está na agenda").
- **Semana no estilo Google Agenda:** eixo de horas, cada gravação na altura do horário e com a altura da duração (igual está no Google); o que acontece ao mesmo tempo fica lado a lado. Domingo só aparece se tiver algo. O número em cada filmmaker é quantas gravações ele tem na semana (ou no mês) que está na tela.
- **Janelas livres e marcar pela AURIA:** as janelas de gravação ficam em *Horários* (administrador; padrão 9h-12h, 14h-16h e 16h-18h, segunda a sexta). Janela sem nada marcado aparece como **+ Livre**, com bolinhas de quem está livre. Clicar abre a janela de marcar já com o horário e a duração da janela; ao escolher o cliente, a duração vira a de sempre dele (a mais comum nas gravações dele na agenda). Dá para repetir (semana, 15 em 15 dias, mês) e ela confere cada data.
- O evento vai direto para o Google Agenda do filmmaker pelo login do Google do criativo (o mesmo dos lembretes do CS; na primeira vez o Google pede para entrar). Cada filmmaker compartilha a agenda com criativo.2ldigitalhub@gmail.com como *Fazer alterações nos eventos*. Se ainda não estiver pronto, a janela oferece abrir o Google Agenda já preenchido.
- Ao trocar de tela aparece na hora uma barrinha no topo e "Carregando…"; a agenda é lida por trás logo depois de entrar.
- A função `agenda` lê de 120 dias atrás até 62 dias à frente e guarda 3 minutos. Os endereços iCal ficam em *Ajustes > Agendas de gravação*.

## Endereço automático, inadimplente e situação da equipe

- **Endereço com sugestão:** nos formulários (cliente, colaborador) e na ficha, ao digitar "rua quênia 304" aparecem as ruas dos Correios (ViaCEP) na cidade do formulário (padrão Londrina - PR; outra cidade: "rua tal 100, Cambé"). Escolheu: preenche rua, número, bairro, cidade, estado e CEP. Digitou o CEP primeiro: preenche cidade, estado, rua e bairro.
- **Mapa:** monocromático. O ponto é buscado no OpenStreetMap dentro da cidade do cliente (não aceita resultado de outra cidade); sem achar a rua, usa a rua do CEP e, por último, o centro da cidade ("aproximado").
- **Inadimplente:** opção na situação do cliente. Ele vai para *Em pausa* (conta como pausa em tudo) com a marca "Inadimplente", que só administrador e coordenação veem (`clients.inadimplente`).
- **Em aviso prévio** aparece sempre nos números do Início e nos filtros de Clientes.
- **Equipe:** situação Em experiência, Ativo, Em aviso prévio ou Desligado, com filtros. No Início, clicar no nome na *Carga da equipe* abre o resumo da pessoa (clientes por papel).

## Postagens: resumo da semana

Na visão Semana, **Copiar resumo da semana** copia em texto para o WhatsApp o que está filtrado na tela (responsável, situação, busca): atrasados, o que falta postar na semana, o que falta produzir no pacote e o que já está pronto. Serve para cobrar o time criativo.

## Visual e navegação

- **Abas juntas:** *Clientes* tem as sub-abas **Clientes | CS**. *Postagens* tem **Postagens | Esteira**, e a Esteira abre dentro da AURIA, com o mesmo login. Quem só tem acesso ao CS ou à Esteira continua vendo a aba própria.
- **Visual glass** (`glass.css`), claro e escuro. Os cartões são translúcidos. Topo, janelas, avisos e calendário têm desfoque. As animações são curtas e somem para quem pede menos movimento no sistema.
- **Cor de destaque por pessoa:** *Ajustes > Sua cor de destaque* (laranja, rosa, roxo, azul, verde ou turquesa). Fica no navegador, separada por login. O link do cliente continua com as cores da 2L.
- **Progresso:** toda leitura ou gravação que passa de 0,2 s mostra uma barra com a porcentagem no topo. Botões que estão trabalhando ("Gerando…") mostram um indicador girando.
- **Datas:** todo campo de data tem um mini calendário (ícone à direita). Com a data completa, o número digitado troca o que está no cursor (07/12 → 08/12) e o resto não sai do lugar. O Backspace só volta o cursor.
- **Campos lado a lado** ficam sempre na mesma altura, mesmo quando um rótulo é maior.

## Clientes (ficha e contrato)

A aba **Clientes** substitui o controle no ClickUp. Cada cliente tem uma ficha com:

- **Pacote e entregáveis**, situação (em iniciação, ativo, em pausa, inativo), dia de vencimento e início. **Em pausa** é quem parou a operação mas ainda não recebeu os acessos e os materiais. **Toda a equipe vê.**
- **Próximos passos** (administrador e coordenação): o checklist do onboarding no topo da ficha. Pacote → valores e condições → dados da empresa → contrato → ClickUp e equipe. Cada linha tem o botão do que fazer agora. Quando tudo fica pronto, aparece *Mudar para Ativo*. Cliente ativo e completo não mostra o quadro.
- **Contrato** (só administrador): situação do contrato, o que falta para gerar ou o botão *Gerar contrato*, e *Anexar contrato feito fora*.
- **Valores e condições** (só administrador) e **Dados da empresa** (administrador e coordenação) ficam fechados, com o que falta no título; clique para abrir. A coordenação vê e corrige só os dados da empresa (razão social, CNPJ, endereço, representante, financeiro), nunca os valores. Isso é bloqueado no próprio banco (funções `empresa_listar` e `empresa_salvar`), não só escondido na tela.

**Acessos:** o administrador (`adm@2ldigitalhub.com`) gerencia tudo em **Ajustes > Gerenciar acessos**: cria o login de cada pessoa com nome, e-mail e senha, e marca o que ela pode usar.
- **Planejamentos**: monta e publica o planejamento do mês (a aba Planejamentos saiu; tudo fica em **Clientes > Gerar planejamentos**). Quem tem essa permissão também vê a aba Clientes, sem valores.
- **Clientes**: aba Clientes, sem valores.
- **Valores e contratos**: valores, dados do contrato e formulário do cliente.
- **Coordenação**: página Início, próximos passos, dados da empresa e ClickUp e equipe de cada cliente (sem valores). Marque junto com **Clientes**.
- **Esteira de posts**.
- **Administrador**: cria logins e define os acessos.

Ali também dá para trocar a senha de alguém ou excluir o acesso. Cada pessoa troca a própria senha em **Ajustes > Minha senha**. Quem não está na lista não vê nada. O `adm@2ldigitalhub.com` sempre tem tudo, mesmo que alguém mude: rodar o `supabase.sql` de novo devolve.

**Cliente novo (onboarding):**
1. **Novo cliente** (no Início ou em Clientes): nome, segmento, plano e entregáveis. O administrador pode marcar **Adicionar dados do contrato agora** e já colocar valor, vencimento, pagamento e fidelidade. Ele entra *em iniciação*.
2. Mande para o cliente o **link geral do formulário** (botão *Copiar link do formulário* nos próximos passos). Não precisa gerar link por cliente.
3. Quando ele responder, a resposta aparece no **Início** e em **Contratos > A fazer**. Clique, confira o cliente sugerido e **ligue**. Os dados vão para a ficha e já aparece **Gerar contrato** (ou o que ainda falta).
4. Assinaturas, nesta ordem: **testemunha → enviado ao cliente → cliente → 2L** (a 2L fecha o contrato).
5. A coordenação (ou o administrador) define a equipe e cria a lista em **ClickUp e equipe**.
6. Com tudo pronto, os próximos passos mostram **Mudar para Ativo**.

**Lista de clientes:**
- **Ordenar** por nome, há mais tempo, mais recentes ou dia de vencimento (fica guardado no navegador).
- Embaixo de cada cliente aparece um **resumo**: o passo do onboarding em que está, o primeiro vencimento, o aviso prévio e a implementação.
- **Clique no cliente** para abrir o painel rápido: trocar a situação, o vencimento, o início e o primeiro vencimento sem entrar na ficha. Ali também ficam os passos do onboarding e a implementação.

**Quantidades ilimitadas:** na ficha, as caixas *Vídeos ilimitados* e *Artes ilimitadas*. O número continua como média para planejar. Em Postagens o cliente ilimitado só conta, sem meta.

**Primeiro vencimento:** é sempre o dia de vencimento seguinte a pelo menos 30 dias da entrada (entrou 07/12, vence dia 20 → 20/01). Vem calculado e pode ser mudado na ficha. Em Postagens, o cliente só passa a ter meta no pacote que fecha no primeiro vencimento. Antes disso aparece como semanas de preparo.

**Aviso prévio:** situação *Em aviso prévio*. Ao escolher, informe a data em que o cliente avisou. O sistema calcula até quando ele é atendido: o primeiro vencimento depois de 30 dias (vence dia 20, avisou 09/12 → até 20/01). Ele continua nas metas até essa data. Depois o resumo pede para mudar para Inativo.

**Implementação (ClickUp):** o sistema lê a lista **IMPLEMENTAÇÃO** da pasta PROJETOS a cada 1 hora e liga cada tarefa ao cliente pelo nome. Se não achar, dá para escolher a tarefa no painel rápido. O status aparece no resumo. Quem não tem tarefa conta como concluída; só os clientes em iniciação sem tarefa aparecem como *Sem tarefa no ClickUp*. O administrador marca **Pago** no painel, e isso põe ou tira a etiqueta `pago` na tarefa do ClickUp.

**Link do cliente (planejamento sem login):** cada cliente tem um link fixo, `auria.2ldigitalhub.com/p/#código`. Ele fica no painel rápido (*Copiar link do cliente*) e no planejamento (*Copiar link*).
- O cliente abre sem login e só vê. Ali ficam os planejamentos publicados, a partir de janeiro de 2027. Um mês ainda não publicado aparece **a definir**.
- O botão **Pedir correções** abre o WhatsApp da social media (Camila, +55 43 9128-2063) com o mês e o cliente já escritos. Para trocar o número, use `settings.data.wa_correcoes`.
- **Publicar no link** (no rodapé do planejamento) guarda a página pronta. Depois de publicado, cada alteração salva já atualiza o link. Clique em *Publicado ✓* para tirar o mês do link.
- **Gerar planejamentos** (aba Clientes, para quem tem Planejamentos) abre um cliente por vez: puxar as artes, conferir as datas de gravação e **Publicar e próximo**. Cliente sem data de gravação mostra "a definir".
- **Puxar artes do ClickUp** traz as tarefas de arte do mês da lista do cliente (pela etiqueta do mês ou pelo prazo). O nome da tarefa é o nome da arte, e a imagem é o link do Drive que fica nos comentários (o mais recente). Mais de um link vira carrossel. A semana sai do prazo da tarefa. Tarefas sem link do Drive aparecem no aviso, para corrigir no ClickUp.

**Início:** primeira tela de administrador e coordenação. Números rápidos (ativos, em iniciação, em pausa, planejamentos enviados, CS da rodada), **pendências** que pedem ação (próximo passo de cada cliente em iniciação, respostas para ligar, contratos prontos para gerar ou parados há 5 dias, clientes sem contrato, retornos de CS atrasados, clientes insatisfeitos, planejamentos para enviar) e um balanço da **carga da equipe**, dos **segmentos** e da **saúde no CS**. Cada linha abre o lugar certo.

## Contratos (assinatura pelo gov.br)

A aba **Contratos** (só para quem tem "Valores e contratos") substitui o D4Sign. No topo fica a lista de documentos: cada um mostra o nome no contrato e, em negrito, o cliente ou a pessoa da equipe a que está ligado (quando o nome é diferente, ex.: razão social ou contrato no CPF). A busca procura pelo nome, pela empresa ligada e pelo tipo, e dá para **ordenar** por mais recentes, mais antigos, criados por último, nome ou etapa da assinatura (a escolha fica guardada). Embaixo, **A fazer**: respostas do formulário para ligar e clientes sem contrato, com *Gerar contrato* ou o que falta.
- **Modelos:** suba uma vez o .docx de cada documento (contrato de cliente, de colaborador, termo de encerramento e comodato), com os campos no formato `${"nome do campo"}`. Para mudar o texto, edite o Word e suba de novo; os documentos antigos ficam com a versão em que foram gerados.
- **Novo documento:** escolha o tipo e o cliente (ou preencha os dados do colaborador). A AURIA gera o Word já preenchido e, com o script do Google configurado, o PDF.
- **Assinatura:** mande o arquivo com a mensagem pronta (botão *Copiar mensagem do WhatsApp*). A pessoa assina em assinador.iti.br com a conta gov.br (prata ou ouro) e devolve o PDF. Suba cada PDF assinado no documento, na ordem: testemunha → (marcar como enviado) → cliente ou prestador → 2L. Quando a 2L assina, o documento fica concluído. A situação muda sozinha e os parados há 5 dias ou mais ficam marcados.
- Os arquivos ficam no bucket privado `contratos` do Supabase. Quando o contrato é concluído, o PDF final também vai para o Drive da conta **adm** (pasta `2L - CONTRATOS / 01 - CLIENTES` ou `02 - COLABORADORES`). Para conferir as assinaturas, use validar.iti.gov.br.
- O PDF, o arquivo no Drive do adm e o e-mail dos formulários saem do script **Contratos 2L** ([drive/contratos-adm.gs](drive/contratos-adm.gs)), que roda na conta adm. O script **Drive 2L** (conta criativo) só cuida das pastas dos clientes e da Esteira. Nada de contrato passa pela conta criativo.

**Contrato feito fora do sistema** (D4Sign, papel, outro modelo): use *Anexar contrato feito fora* na ficha do cliente, no cadastro do prestador ou na aba Contratos. Escolha em que etapa ele está (ex.: assinado pela testemunha e pelo cliente, falta a 2L; ou *assinado só pelo cliente*, quando faltam a testemunha e a 2L: aí o próximo passo é subir o PDF com todas as assinaturas) e ele continua daqui como os gerados na AURIA. Com *Ler o contrato*, a função `contrato-ia` lê o PDF e mostra o que veio (razão social, CNPJ, endereço, representante, valores, vencimento…) ao lado do que está na ficha; você marca o que atualizar. Em qualquer documento dá para **corrigir a etapa** e **excluir**.

## Formulários (cliente, colaborador e link geral)

- **Cliente:** use sempre o link geral. A resposta chega sem vínculo e você liga ao cliente (Início, Contratos > A fazer ou Clientes > Respostas recebidas).
- **Link pessoal de colaborador:** na ficha do colaborador (*Formulário do colaborador*). Vale uma vez e as respostas entram direto no cadastro.
- **Link geral:** em *Clientes > Respostas recebidas*, um para clientes e outro para colaboradores. Vale para várias pessoas; cada resposta chega "sem vínculo" e você liga ao cliente/colaborador existente ou cria o cadastro com os dados.
- **Aviso:** as abas Clientes e Equipe mostram quantas respostas novas chegaram. Com o script do Google implantado, chega também um e-mail para o adm@ a cada resposta.

## Equipe (colaboradores)

A aba **Equipe** (mesmo acesso de contratos, porque tem dados pessoais) guarda o cadastro de cada colaborador: CPF, CNPJ, endereço, telefone, nascimento, contato de emergência e valor mensal. Na ficha de cada pessoa dá para gerar o contrato de prestador, o termo de comodato e o termo de encerramento (os dados já vêm preenchidos) e **anexar o contrato já assinado** de quem foi contratado antes do sistema.

**Clientes de cada pessoa:** a ficha mostra a conta da pessoa no ClickUp e os clientes (ativos e em iniciação) em que ela está na equipe, com o papel (social media, designer, filmmaker, editor); clicar abre a ficha do cliente. A conta é achada pelo primeiro nome e pelo cargo (ex.: Eduardo designer, e não o Eduardo do tráfego); se não achar ou achar errado, use *Ligar conta do ClickUp* (dá para ligar mais de uma, ex.: quem tem duas contas). Na lista da Equipe aparece o resumo ("Social media de 18 clientes") e a busca acha a pessoa pelo nome do cliente. A equipe de cada cliente continua sendo definida na ficha do cliente, em ClickUp e equipe.

**MEI ou ME:** no cadastro escolha o *Tipo de empresa*. Em MEI no próprio nome, razão social e representante ficam em branco. Em ME (ou empresa com outro nome), preencha a razão social e o representante (quem assina); o CPF do cadastro é o do representante. Os modelos de prestador, encerramento e comodato usam os campos `${"enquadramento"}`, `${"nome do responsável"}` e `${"CPF do responsável"}`.

**Inventário** (botão na aba Equipe): os itens da empresa. Dá para cadastrar um a um ou **importar a planilha** (.xlsx ou .csv) com as colunas ID, Descrição, Categoria, Localização / Responsável, Quantidade, Status, Valor e Observações; reimportar atualiza pelo ID e não apaga nada. No **termo de comodato** você escolhe os equipamentos do inventário (os que estão em nome da pessoa já vêm marcados) ou digita um item fora dele. O modelo tem uma linha de tabela com `${"equipamento"}`, `${"modelo ou série"}` e `${"valor"}`, que a AURIA repete para cada item. A lista mostra com quem cada item está. Em **Conferência** os itens aparecem agrupados por local: dá para mudar quantidade, local e valor direto na lista, marcar cada item como conferido (com a barra de progresso), selecionar vários e mover de uma vez, e começar uma nova conferência quando quiser.

Clientes pausados ou encerrados saem da lista de planejamentos, mas a ficha continua guardada.

> Depois de atualizar o site, **rode de novo o `supabase.sql` inteiro** (SQL Editor > New query > Run). Ele só acrescenta o que falta, não apaga nada.

## CS (Customer Success)

A aba **CS** (permissão "CS" em Acessos) organiza as ligações de feedback com os clientes que não estão encerrados. Cada **rodada** (ex.: "Rodada de dezembro de 2026") começa com todo mundo em **A ligar**; quem não atende ou pede retorno vai para **Retornar** (com dia e hora, e os atrasados em vermelho); quem deu feedback vai para **Feito**, com a saúde do cliente (Ótimo, Bom, Regular, Ruim, Crítico). Ao abrir o cliente aparece um resumo (plano, o que recebe, tempo de casa, pendências da última conversa), o contato do WhatsApp, o roteiro de perguntas igual para todos, NPS, resumo, pendências, observações e o histórico.

Ao salvar um *Retornar*, a AURIA cria um lembrete "📞 Ligar para …" na **Google Agenda** do criativo (criativo.2ldigitalhub@gmail.com), com a observação e o link do WhatsApp; na primeira vez o Google pede para liberar o acesso de criar eventos. Excluir a ligação no histórico apaga o lembrete.

**Gravação:** o botão *Gravar ligação* grava pelo microfone (e, se marcar, também o som do computador, para ligações pelo WhatsApp no computador) e escreve a transcrição enquanto vocês falam (Chrome). *Preencher respostas com IA* lê a transcrição e preenche o roteiro (função `cs-ia`, usa a mesma chave da Anthropic da esteira); confira antes de salvar. O áudio fica no bucket privado `cs`. Avise o cliente que a ligação está sendo gravada.

## Postagens (controle semanal)

Aba **Postagens**, para quem usa Planejamentos. Um cartão por cliente ativo ou em iniciação, agrupados em Atrasados, Falta postar e Em dia, com uma barrinha de artes e outra de vídeos (verde postado, listrado programado, vermelho atrasado, cinza falta).

- **Cliente ligado ao ClickUp conta sozinho** (ninguém precisa ticar): tarefa em *concluído* ou *programado* = postada na data de entrega da tarefa (data futura = programada); *pronto para postar* = pronta. A tag `• arte` / `• vídeo` diz o tipo e a tag do mês (ex.: `dezembro`) diz o pacote. Clicar em Artes, Vídeos ou ClickUp no cartão mostra as tarefas (programadas, postadas na semana, prontas, em produção).
- **Leitura do ClickUp**: a última leitura fica guardada no navegador, então a aba abre na hora. Enquanto ela está aberta, a AURIA lê o ClickUp de novo a cada 10 minutos; o botão **Atualizar** lê na hora. No topo aparece "Última atualização HH:MM". **Listas** liga cada cliente a uma lista.
- Cliente sem lista no ClickUp: clicar em Artes ou Vídeos abre **Postado hoje** ou **Programar** (uma data por post), e **+ pronto** marca o estoque.
- **Semana / Mês**: a visão do mês mostra cada cliente por semana; o botão **Copiar resumo de (mês)** copia o texto para o WhatsApp.
- **Produção do pacote** e **Por responsável** ficam recolhidos no fim da página (clique para abrir).
- O controle começou em 07/12/2026: antes disso nada conta como atrasado, mas a semana mostra quantas saíram.
- Pacote pelo vencimento do cliente: vence dia 30 (ou sem vencimento) = mês cheio, posta tudo até o fim do mês; vence dia 10 = mês cheio com até 10 dias de folga no mês seguinte; vence dia 20 = ciclo de 21 do mês anterior a 20, com até 7 dias de folga. Post que sai na folga conta para o pacote anterior enquanto ele não estiver completo. Ao marcar, dá para escolher o pacote à mão (ex.: arte de Natal postada 25/12 contando no pacote que fecha 20/12).
- **Atrasado**: o ritmo da semana ficou para trás, ou sobrou postagem do período anterior (a sobra vira caixinha a mais).
- Clique no nome do cliente (ou na engrenagem) para ajustar quantidade (por semana, a cada 15 dias ou por mês), total do mês, responsável e observação, ou para tirá-lo do controle.
- Acesso: marque **Postagens** em Ajustes > Acessos.
- **Onboarding no ClickUp** (administrador e coordenação), na ficha do cliente, seção "ClickUp e equipe":
  - **Quem usa**: administrador, ou quem tem **Clientes** + **Coordenação** marcados em Ajustes > Acessos. Coordenação define a equipe e cria a lista; apagar lista e configurar padrões ficam só com o administrador. Membro comum não vê a seção.
  - **Configurar padrões do ClickUp** (link pequeno, só administrador, uma vez): lista modelo, modelo de lista salvo no ClickUp, status RAIZ, tags (`• arte`, `• vídeo`) e quem pode fazer cada papel: em todas as tarefas (Camila), social media, designer, filmmaker e editor. Ao salvar, oferece puxar a equipe atual de cada cliente pelas tarefas do ClickUp (você confere antes).
  - **Equipe do cliente**: cada opção mostra nome, papel e quantos clientes a pessoa já tem (ex.: "Bruna · Social media · 37 clientes"); dá para escolher "Ninguém". Para cliente novo já vem marcado quem está com menos clientes. Artes = Camila + designer + social media; vídeos = Camila + filmmaker + editor + social media.
  - **Modelo de lista salvo no ClickUp** (recomendado): monte uma lista sem tarefas com Lista, Quadro, Calendário, Artes e Vídeos (na ordem certa) e salve como modelo no ClickUp; escolha esse modelo nos padrões. Assim a lista nova nasce igual, com ordem e ícones (pela API o ClickUp não deixa editar visualizações nem ícones).
  - **Cliente sem lista**: "Salvar equipe e criar no ClickUp" cria a lista na pasta do modelo e as tarefas ARTE 01… / VIDEO 01… em RAIZ, com tag e responsáveis. "Só salvar equipe" guarda sem mexer no ClickUp. A lista nova entra no fim da pasta: o ClickUp não deixa ordenar por nome pela API, arraste à mão.
  - **Cliente com lista**: mostra "Lista conectada" com o nome. **Salvar equipe** já troca os responsáveis nas tarefas em RAIZ (as em andamento ficam como estão). **Desvincular lista** só solta o cliente da lista (não apaga nada no ClickUp). **Apagar lista no ClickUp** (só administrador) mostra quantas tarefas tem e só apaga se digitar APAGAR. Se a lista sumiu do ClickUp, a AURIA avisa.
- Respostas do link geral de cliente sugerem o cliente cadastrado pelo nome da loja; é só conferir e ligar.
- **ClickUp** (só leitura): o botão **Listas** liga cada cliente a uma lista (sugere pelo nome). Cliente sem ajuste usa o pacote da AURIA (artes e vídeos por mês divididos por 4,3).
  - Uma vez: no ClickUp, foto > Settings > Apps > API Token > Generate. No Supabase, Edge Functions > Secrets, crie `CLICKUP_TOKEN` com esse token. A função `clickup` já está publicada.

## Rotina do mês

1. Escolha o mês no topo.
2. Abra cada cliente e clique em **Puxar da Google Agenda**. Confira as gravações sugeridas e arraste as artes **na ordem**. Elas são divididas sozinhas pelas semanas conforme o pacote (4 artes = uma por semana, 8 artes = duas por semana). Dá para trocar a semana de cada uma.
   **Carrossel:** suba só a capa como arte e, no cartão dela, clique em **+ Adicionar cards** (ou arraste as imagens em cima dela). O carrossel conta como uma arte do pacote e o cliente vê a capa e desliza para os outros cards. A seta ← no card 2 transforma ele em capa.
3. **Visualizar** para conferir, **Baixar arquivo** ou **Compartilhar** (no celular abre direto o WhatsApp; no computador, **Enviar no WhatsApp Web** baixa o arquivo e abre o WhatsApp Web para você anexar na conversa). Os dois botões também copiam uma mensagem pronta com o nome da loja, o mês e as datas de gravação: cole no grupo, envie o arquivo e fixe a mensagem por 30 dias.
4. Marque **Enviado ao cliente**. A lista mostra quem falta.

## Conferência ficha x ClickUp (raiz)

- Todo dia útil às 8h (cron `clickup-conferencia`), a função `clickup-equipe` (acao "conferir") compara vídeos e artes da ficha com as tarefas em **RAIZ** da lista do cliente e guarda em `conferencia_clickup`.
- Diferença nova vira aviso **ClickUp** no sino da coordenação ("ClickUp fora do pacote: CLIENTE"). A mesma diferença não avisa de novo.
- Cliente com `clients.conf_clickup = false` fica de fora (serviço pontual). Cliente sem vídeo e sem arte na ficha não precisa de lista.
- Para corrigir a raiz sem mexer à mão: acao "repor" (cria VIDEO NN / ARTE NN copiando etiqueta e equipe de outra tarefa da raiz) e "duplicada" (tira a cópia mais nova de um nome repetido). Só robô ou administrador.

# Etapa 5 — Administração e notificações

## Implementado no repositório

- A rota `#/admin` exige login e uma Firebase Custom Claim real `admin: true`. As Cloud Functions repetem a verificação antes de retornar dados ou executar ações.
- Resumo administrativo consulta Authentication e Firestore por Cloud Functions. Vídeos e playlists aparecem como indisponíveis porque o catálogo existente está compilado no frontend.
- Consulta paginada de usuários/perfis não retorna senhas nem credenciais.
- Análise de denúncias aceita/rejeita e cria notificações privadas nos perfis do denunciante que permitam esse tipo de aviso. A identidade do denunciante não aparece na interface.
- Revisão de solicitações de Lives atualiza o estado e Custom Claim `liveManager` somente em função administrativa. As regras também verificam a autorização persistida, então uma revogação bloqueia imediatamente as operações protegidas, inclusive para tokens antigos. Após aprovação, a conta autorizada deve renovar o ID token; na revogação, os tokens de atualização são revogados se havia acesso de gerente ativo.
- Comentários de vídeos, clipes e Stories podem ser ocultados/restaurados no backend.
- Clipes e Stories publicados podem ser despublicados e republicados pelo backend. Conteúdo `pending_validation` não pode ser publicado sem pipeline de validação de mídia.
- Comunicados administrativos geram notificações internas por perfil e respeitam a preferência do perfil.
- A publicação de Clipe/Story para o estado `published` gera notificação interna por perfil uma vez por documento e transição de publicação. Preferências iniciam habilitadas quando ainda não existe documento.
- A central de notificações permite filtrar, marcar como lida, excluir individualmente/em lote, limpar histórico após confirmação e carregar páginas anteriores.
- Preferências de notificações são persistidas em `users/{uid}/profiles/{profileId}/notificationPreferences/settings`.
- O ícone do cabeçalho conta notificações não lidas no perfil ativo.

## Implantação necessária

1. Configure um projeto Firebase e confirme que Authentication, Firestore, Cloud Functions e o plano de faturamento requerido pelas Functions estão habilitados.
2. Use Node.js 22, instale Firebase CLI e dependências do backend em ambiente de implantação:

   ```powershell
   npm install --prefix functions
   firebase login
   firebase use <firebase-project-id>
   firebase deploy --only firestore:rules,firestore:indexes,functions
   ```

3. Configure `VITE_FIREBASE_*` no ambiente de build do frontend. Esses valores identificam o projeto Firebase; não coloque credenciais de serviço, Client Secret da Twitch ou chaves privadas nesse frontend.
4. Configure o parâmetro obrigatório `MASTER_ADMIN_UID` das Cloud Functions com o UID exato da única conta principal. O Firebase CLI solicitará esse parâmetro no primeiro deploy; informe-o em ambiente operacional seguro e não inclua arquivos locais de parâmetro no controle de versão. Todas as callables administrativas exigem simultaneamente esse UID e a claim `admin: true`.
5. Configure a claim inicial fora do navegador, em ambiente operacional confiável com acesso ao Firebase Admin SDK. Use um processo controlado para definir `admin: true` somente para o mesmo UID de `MASTER_ADMIN_UID`. Preserve claims legítimas existentes. Nunca aceite UID/email vindo de uma página pública como autorização por si só, nunca crie uma callable de autopromoção e nunca inclua chave de service account no repositório.
6. Para revogar o administrador, remova a claim por processo de operador confiável, chame `revokeRefreshTokens(uid)` e audite a conta. Não há conta principal predefinida neste código; sem UID configurado e claim verificada, operações administrativas falham.
7. As Cloud Functions de administração usam a região `us-central1`. O frontend chama essa mesma região.

## Modelo de segurança e limites

- O React verifica a claim para UX, mas as operações privilegiadas são callable Functions que validam `request.auth.token.admin === true` e `request.auth.uid === MASTER_ADMIN_UID`. Usuários e gerentes de Lives não podem atribuir claims via Firestore ou frontend.
- Dados de notificações e preferências vivem abaixo do perfil do usuário. Regras permitem leitura e exclusão somente ao dono da conta; conteúdo de notificação só pode ser criado pelo backend. Clientes só podem mudar estado de leitura.
- Denúncias permanecem privadas em Firestore. O callable não devolve `reporterId`; a decisão gera aviso privado sem revelar identidade ao usuário denunciado.
- Um gerente de Lives precisa da claim e de autorização `approved` persistida. Canais só podem ser escritos por admin ou pelo proprietário do canal associado à autorização ativa. O documento de autorização é a revogação efetiva consultada pelas regras.
- Regras/índices não são implantados por esta alteração. Faça deploy após revisão do projeto e teste em Firebase Emulator.
- Os catálogos de vídeos, playlists e categorias ainda são constantes TypeScript. CRUD administrativo completo desses catálogos exigiria migração de dados, integração de leitura das páginas e política de compatibilidade; o painel declara a limitação e não simula gravações.
- Upload/validação de vídeo, imagem, duração e proporção não foi criado. Clipes/Stories pendentes continuam pendentes; não há promoção automática.
- A consulta de transmissão Twitch, OAuth, alertas de lives, novos vídeos/episódios e push externo não está configurada. Não são gerados estados de transmissão ou notificações push fictícios.
- O resumo de estatísticas não calcula curtidas/comentários de modo global (esquema fragmentado) e não consulta status Twitch. Valores não suportados são exibidos como indisponíveis.
- Comunicados são publicados imediatamente. O editor de rascunhos/edição anterior à publicação e o histórico de comunicados ainda não têm interface.
- A revisão de autorizações administrativa registra o ID informado do canal, mas não confirma propriedade Twitch sem OAuth/API configurada.

## Índices

`firestore.indexes.json` inclui índices para short content (feed e administração), reports por status/data, autorizações por estado/canal ou data e comentários por data. Firestore pode solicitar outros índices para dados legados; trate a mensagem do Firebase como orientação, revise e adicione índices antes de produção.

## Não configurado nesta etapa

- Firebase App Check, Cloud Messaging/Web Push e service worker para push.
- API oficial Twitch e armazenamento privado de Client Secret/token.
- Storage e processamento seguro de mídia.
- Migração do catálogo estático para Firestore.
- Exclusão/cascata de contas e edição de perfis por admin.
- Testes automatizados de regras/emulador e testes de integração com projeto Firebase.

# Etapa 6 — Catálogo no Firestore

## Situação da migração

O catálogo TypeScript foi auditado e há um migrador preparado, mas **nenhum registro foi gravado no Firestore**. O dry-run foi executado localmente; o resultado é apenas uma previsão. Este workspace não tem Firebase CLI, `.firebaserc`, variáveis `VITE_FIREBASE_*` nem `FIREBASE_PROJECT_ID`/`GCLOUD_PROJECT`.

| Coleção | Registros encontrados | Publicados no dry-run | Rascunhos no dry-run |
|---|---:|---:|---:|
| `videos` | 13 | 1 | 12 |
| `categories` | 10 | — | — |
| `subcategories` | 7 | — | — |
| `games` | 3 | — | — |
| `playlists` | 13 | 1 | 12 |
| `seasons` | 0 | — | — |
| `episodes` | 0 | — | — |

O resultado não contém IDs duplicados, categorias ausentes nem referências a vídeos ausentes. O dry-run encontrou 12 vídeos sem ID YouTube válido e 12 playlists que incluem esses vídeos; todos ficam como `draft`. HTTPS nas miniaturas não foi tratado como prova de reprodução.

## Inventário auditado

### Vídeos

Os IDs originais foram preservados. O endereço abaixo é derivado do `youtubeId` legado, não de uma miniatura.

| ID | Título | Categoria / subcategoria | Playlist | Reprodução prevista | Miniatura original |
|---|---|---|---|---|---|
| `13` | Minecraft Sobrevivência: #1 Sobreviver sozinho no meio do nada | Games / Minecraft | `pl-games-minecraft` | `https://www.youtube.com/embed/zDLGiBsD2W4` — publicado | `https://img.youtube.com/vi/zDLGiBsD2W4/sddefault.jpg` |
| `1` | Tutorial React Avançado - Hooks e Context API | Programação | `pl-prog-frontend` | — rascunho | `https://images.unsplash.com/photo-1633356122544-f134324a6cee?w=400&h=225&fit=crop` |
| `2` | Design de Interfaces Modernas com Figma | Design | `pl-design-ui-ux` | — rascunho | `https://images.unsplash.com/photo-1561070791-2526d30994b5?w=400&h=225&fit=crop` |
| `3` | Machine Learning Básico - Introdução à IA | IA | `pl-ia-basics` | — rascunho | `https://images.unsplash.com/photo-1555949963-aa79dcee981c?w=400&h=225&fit=crop` |
| `4` | Fotografia Profissional - Técnicas Avançadas | Fotografia | `pl-photo-advanced` | — rascunho | `https://images.unsplash.com/photo-1452587925148-ce544e77e70d?w=400&h=225&fit=crop` |
| `5` | Produção de Música Eletrônica 2024 | Música | `pl-music-electronic` | — rascunho | `https://images.unsplash.com/photo-1493225457124-a3eb161ffa5f?w=400&h=225&fit=crop` |
| `6` | Viagem pelo Mundo - Destinos Incríveis | Viagem | `pl-travel-world` | — rascunho | `https://images.unsplash.com/photo-1488646953014-85cb44e25828?w=400&h=225&fit=crop` |
| `7` | Jogos Indie - Descobertas 2024 | Games / Jogos indie | `pl-games-indie` | — rascunho | `https://images.unsplash.com/photo-1556438064-2d7646166914?w=400&h=225&fit=crop` |
| `8` | Culinária Gourmet - Receitas Premium | Culinária | `pl-culinary-gourmet` | — rascunho | `https://images.unsplash.com/photo-1556909114-f6e7ad7d3136?w=400&h=225&fit=crop` |
| `9` | Fitness e Saúde - Rotina Completa | Fitness | `pl-fitness-complete` | — rascunho | `https://images.unsplash.com/photo-1571019613454-1cb2f99b2d8b?w=400&h=225&fit=crop` |
| `10` | Desenvolvimento Mobile com React Native | Programação | `pl-prog-mobile` | — rascunho | `https://images.unsplash.com/photo-1512941937669-90a1b58e7e9c?w=400&h=225&fit=crop` |
| `11` | Ilustração Digital - Do Básico ao Avançado | Design | `pl-design-illustration` | — rascunho | `https://images.unsplash.com/photo-1541961017774-22349e4a1262?w=400&h=225&fit=crop` |
| `12` | Deep Learning com TensorFlow | IA | `pl-ia-deep-learning` | — rascunho | `https://images.unsplash.com/photo-1558494949-ef010cbdcc31?w=400&h=225&fit=crop` |

Os 13 documentos de playlist também têm miniaturas HTTPS; cada uma corresponde à miniatura do vídeo listado na mesma relação. Os textos, descrições, duração, visualizações, datas, criador, tags e flags legados presentes no código são mantidos pelo planejador de migração. Não existe `durationSeconds` legado.

### Categorias, subcategorias e jogos

Categorias originais: `Gameplay` (categoria legada `Games`), `Vlogs`, `Programação`, `Design`, `Inteligência Artificial`, `Fotografia`, `Música`, `Viagem`, `Culinária` e `Fitness`.

Subcategorias identificadas:

| ID estável planejado | Nome | Categoria |
|---|---|---|
| `gameplay-minecraft` | Minecraft | Gameplay |
| `gameplay-gta` | GTA | Gameplay |
| `gameplay-fortnite` | Fortnite | Gameplay |
| `gameplay-jogos-indie` | Jogos indie | Gameplay |
| `vlogs-rotina` | Rotina | Vlogs |
| `vlogs-bastidores` | Bastidores | Vlogs |
| `vlogs-viagens` | Viagens | Vlogs |

Jogos catalogados: Minecraft, GTA e Fortnite. `Jogos indie` aparece como subcategoria legada, não como um jogo individual. Não há temporada nem episódio no catálogo TypeScript original; as playlists atuais associam vídeos diretamente.

O comando dry-run imprime um inventário JSON completo com IDs, títulos, URLs de miniatura e reprodução, referências, estados, avisos e contagens, sem gravar dados.

## Modelo Firestore

| Coleção | Documento e campos principais |
|---|---|
| `videos/{id}` | `id`, `title`, `description`, `thumbnailUrl`, `playbackUrl`, `youtubeId`, `playbackValidated`, `categoryId`, `subcategoryId?`, `gameId?`, `playlistIds[]`, `status`, `duration`, `createdAt`, `updatedAt`, `publishedAt?`, `createdBy`, `order`; os campos legados existentes também são mantidos. |
| `categories/{id}` | `id`, `name`, `description`, `slug`, `thumbnailUrl?`, `legacyCategory?`, `active`, `order`, `createdAt`, `updatedAt`. |
| `subcategories/{id}` | `id`, `name`, `categoryId`, `slug`, `description`, `active`, `order`, `createdAt`, `updatedAt`. |
| `games/{id}` | `id`, `name`, `slug`, `categoryId`, `description`, `thumbnailUrl?`, `active`, `order`, `createdAt`, `updatedAt`. |
| `playlists/{id}` | `id`, `title`, `description`, `thumbnailUrl`, `categoryId`, `subcategoryId?`, `gameId?`, `status`, `playlistValidated`, `videoIds[]`, `seasonIds[]`, `order`, timestamps e `publishedAt?`. |
| `seasons/{id}` | `id`, `playlistId`, `title`, `description`, `seasonNumber`, `order`, timestamps. |
| `episodes/{id}` | `id`, `playlistId`, `seasonId`, `videoId`, `episodeNumber`, `title`, `description`, `order`, timestamps. |

Estados de vídeo e playlist: `draft`, `published`, `unpublished`, `archived`. Um episódio aponta para um vídeo existente; não cria cópia. Os IDs gerados pelo painel são UUIDs, enquanto o migrador preserva os IDs legados.

## Serviços e compatibilidade

- `catalogService.ts` centraliza as leituras públicas, normaliza documentos para os tipos existentes, valida publicação, limita a página inicial a 100 vídeos e oferece busca por ID e carregamento incremental.
- `videoService.ts`, `categoryService.ts`, `subcategoryService.ts`, `gameService.ts`, `playlistService.ts`, `seasonService.ts` e `episodeService.ts` expõem operações administrativas específicas sobre as Cloud Functions protegidas.
- `CatalogContext` assina `catalogMeta/current`. Mudanças de revisão feitas pelo backend recarregam o catálogo. As páginas Home, Vídeos, detalhes de vídeo e playlist, biblioteca pessoal, favoritos, histórico e progresso usam o catálogo do contexto.
- O catálogo não usa os exports TypeScript legados como substituto de dados do Firestore. Sem configuração Firebase ou antes de `catalogMeta/current.status == "ready"`, a interface apresenta o erro correspondente; não exibe dados de demonstração como conteúdo publicado.
- O site ainda não carrega tudo de uma vez. A pesquisa de vídeos cobre os registros já carregados; em catálogos acima de 100, use “Carregar mais vídeos”. As listagens administrativas oferecem paginação.

## Painel e backend administrativo

`#/admin` agora contém gerenciamento de vídeos, categorias, subcategorias, jogos, playlists, temporadas e episódios. Inclui formulários, pesquisa, filtros de vídeo por categoria/jogo/playlist, alteração de status e confirmação de exclusão. O backend verifica autenticação, claim `admin: true` e UID igual a `MASTER_ADMIN_UID`; usuários comuns e gerentes de Lives não recebem permissão de catálogo.

Cloud Functions adicionadas:

- `listAdminCatalog`: listagem e paginação administrativas.
- `saveAdminCatalogItem`: valida campos, URLs YouTube, estados e referências; atualiza a revisão do catálogo atomicamente.
- `deleteAdminCatalogItem`: bloqueia exclusões com dependências, incluindo favoritos, histórico, coleções e comentários ao remover vídeos.

`getAdminSummary` passou a contar vídeos e playlists publicados. A publicação de playlist requer vídeos ou episódios existentes e reproduzíveis. Publicação de vídeo exige URL HTTPS de YouTube reconhecida e ID de 11 caracteres; o backend normaliza para o player YouTube. Isso valida o formato/provedor, mas não consulta a disponibilidade externa do vídeo, se ele é privado ou se foi removido.

## Regras e índices

`firestore.rules` permite leitura pública somente de vídeos publicados e validados, playlists publicadas e validadas, categorias e itens ativos, temporadas e episódios ligados a playlists públicas. Escritas de catálogo pelo cliente são negadas; as alterações passam pelas Cloud Functions. Regras existentes de perfis, comentários, Lives e moderação foram preservadas; comentários de vídeo visíveis também exigem vídeo publicado.

`firestore.indexes.json` inclui índices para publicação e ordem, listagens ativas, temporadas e episódios por playlist, além de vínculos por número/ordem. A sintaxe das regras e a criação dos índices **não foram testadas no Emulator nem implantadas**, pois Firebase CLI/projeto não estão configurados neste ambiente.

## Dry-run, execução e validação

Dry-run local, sem credenciais ou escrita:

```powershell
npm --prefix functions run catalog:dry-run
npm --prefix functions test
```

Para executar posteriormente, configure credenciais de Application Default Credentials e informe o projeto Firebase explicitamente:

```powershell
npm --prefix functions run catalog:migrate -- --project=SEU_PROJECT_ID
```

O migrador usa Admin SDK e `create` apenas para documentos ausentes; não substitui registros existentes. Uma segunda execução com o mesmo hash de origem valida e ignora os documentos já existentes. Se encontrar uma migração incompleta ou um hash de origem diferente, interrompe sem sobrescrever o catálogo. `catalogMeta/current` só é criado como `ready` depois da leitura de volta e validação dos documentos e relacionamentos.

O dry-run executado neste workspace previa 13 vídeos, 10 categorias, 7 subcategorias, 3 jogos, 13 playlists, 0 temporadas e 0 episódios; 1 vídeo e 1 playlist seriam publicados e os outros 24 registros de vídeo/playlist ficariam como rascunho. **Nenhum dado foi migrado ou validado no Firestore.**

Rollback antes de ativar o catálogo: não executar `--apply`. Depois de uma aplicação, manter o catálogo TypeScript; remova `catalogMeta/current` somente por procedimento administrativo planejado para reativar a compatibilidade legada. Não apagar coleções nem documentos manualmente: alterações administrativas posteriores são preservadas, e a remoção indiscriminada pode destruir conteúdo já gerenciado.

## Testes, limitações e próxima etapa

Executados localmente: `npm run lint`, `npm run build`, `npm --prefix functions run lint`, `npm --prefix functions test` e o dry-run. Os testes Node cobrem IDs estáveis, relacionamentos, repetição determinística, validação de reprodução/publicação e autorização pelo UID/claim. Não foram executados testes de Firebase Emulator, regras, índices, chamadas autenticadas ou gravação real.

Limitações/pendências:

- Configurar as variáveis públicas `VITE_FIREBASE_*`, projeto e credenciais ADC; não incluir chaves privadas no frontend.
- Definir e configurar `MASTER_ADMIN_UID`, implantar Functions, regras e índices em projeto aprovado e testar no Emulator antes da produção.
- Executar e revisar o dry-run com a configuração real; depois aprovar explicitamente a migração e validar a leitura dos documentos gravados.
- Os 12 itens sem URL de reprodução permanecem como rascunho até que um endereço compatível seja fornecido e validado.
- Um ID YouTube sintaticamente válido não garante que o vídeo esteja público/disponível.

## Auditoria de carregamento e catálogo

O carregamento público inicia a consulta Firestore sem aguardar o primeiro evento do listener de `catalogMeta/current`. Leituras públicas têm limite de 15 segundos, encerram o estado de carregamento em falha e são classificadas como configuração, permissão, conexão, timeout ou consulta. A interface oferece nova tentativa; uma consulta concluída sem documentos publicados é exibida como catálogo vazio, não como erro nem como conteúdo de fallback. O SDK Web não expõe cancelamento para `getDocs`; resultados de tentativas antigas são ignorados pelo identificador de geração do contexto.

A confirmação de existência/publicação dos documentos no projeto Firebase de produção depende de acesso ao projeto e não foi possível neste ambiente. O inventário e as contagens acima continuam sendo apenas evidência do código e do dry-run documentado, não uma leitura do banco de produção.

As capturas de tela fornecidas durante a auditoria mostram o erro do Firestore `Failed to get document because the client is offline.`. O aplicativo agora classifica essa mensagem como falha de conexão, em vez de erro genérico de consulta; ela indica que o cliente não conseguiu obter o documento, mas não permite distinguir, sozinha, indisponibilidade de rede, configuração ou estado do serviço Firebase.

Próxima etapa recomendada: configurar um projeto Firebase de desenvolvimento, rodar Emulator com testes de Rules e Functions e validar a gravação idempotente antes de ativar o catálogo Firestore no site publicado.

## Validação da integração no clone isolado

Em 2026-12-29, no clone de integração:

- `npm ci`, `npm run lint` e `npm run build` concluíram com sucesso. O build foi executado com `GITHUB_ACTIONS=true` e confirmou o prefixo `/Site-MasterPllays/`.
- O build reportou que o bundle JavaScript ultrapassa 500 kB.
- `npm ci --prefix functions` e `npm --prefix functions run lint` concluíram; a instalação alertou que o Node local é 26 enquanto o runtime declarado é Node 22.
- Os 7 testes Node das Functions passaram sob Node 22. O dry-run do catálogo também passou sob Node 22 e não realizou gravações.
- O `npm audit` reportou 8 findings: 1 crítico, 5 altos e 2 moderados. As versões, faixas vulneráveis e correções indicadas estão em `DEPENDENCY_SECURITY_AUDIT.md`; não foram aplicadas atualizações major.
- Firebase CLI e configuração de Emulators não estão disponíveis neste clone. Regras, índices, autenticação integrada e chamadas Functions não foram validados no Emulator nem em produção.
- O bundle em `docs/assets/` foi gerado novamente do código-fonte, sem credenciais locais. A publicação em `main` injeta configuração por GitHub Secrets no workflow existente; nenhum deploy foi realizado nesta integração.

Nenhuma migração real foi executada. A contagem e os estados acima continuam sendo apenas o resultado de dry-run.

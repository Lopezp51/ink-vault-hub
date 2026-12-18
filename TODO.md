# Ink Vault Hub — Roadmap & Progresso

> Plugin Markdown-first em React 18 + TypeScript + esbuild para **HQs, Mangás e Livros** no Obsidian.
> Decisões travadas: avaliação `0–5` estrelas (`0.5`), 4 abas (`Vitrine | Biblioteca | Séries | Listas`), Dock 2 níveis (`Tipo de Obra → Editora/Selo`), pastas estáveis (`Acervo/HQs`, `Acervo/Mangás`, `Acervo/Livros`), i18n (`PT-BR` / `English`) e multi-moeda desde o dia 1.

## Fases de Entrega

- [x] **Bootstrap & Integrações (`0.1.0`):** scaffold TypeScript/React/esbuild, motor i18n, workflow GitHub Release (BRAT), aba *Configurações → Integrações* com testes ao vivo (Google Books, Comic Vine, Metron, BrasilAPI ISBN, AniList, Jikan, Open Library).
- [x] **Fase 1 — Núcleo de Dados, Biblioteca Funcional, Modal Studio & Migração Piloto (~30 obras):**
  - Schema YAML canônico `type: obra` + aliases bilíngues e retrocompatibilidade `Acervo de Leitura`
  - Tema Dinâmico por Tipo/Editora/Selo com contraste WCAG
  - Biblioteca full-width com 3 modos (`Pôsteres 2:3` full-bleed, `Cards Horizontais`, `Lista Compacta`), Dock 2 níveis ocultando vazios, filtros avançados e ocultação automática do selo redundante `Não Iniciado` em `Wishlist` / `Pré-Venda` / `Em Trânsito`
  - Modal Studio amplo (altura fixa padronizada, Hero Banner configurável com enquadramento por obra, pôster limpo, avaliação interativa `0.5–5.0` no KPI, **Diário & Log de Leitura inline** ordenado por Data↓/Página↓ com confirmação em 2 cliques e fade de scroll, Modo Edição em cartões)
  - Histórico interno **Voltar / Avançar** (botões laterais do mouse, `Alt+←`/`Alt+→` e `←` `→`)
  - Script `scripts/migrate_acervo.mjs` (somente-leitura na origem, modo `--pilot 30` + `--all`)
- [x] **Fase 2 — Vitrine Central Completa (Painel de Leitura + Logística + Assinaturas) & Aba `Séries` (Detector de Buracos):**
  - `ShowcaseView.tsx` integrando os fluxos da vault antiga sem DataviewJS:
    - **Progresso & Metas (`Painel de Progresso de Leitura`):** metas mensais/anuais de páginas e títulos, gráfico mensal (Mês Atual + Recorde), **Mapa de Calor Diário (Heatmap)** e **Maior Sequência (Streak)**
    - **Lendo Agora (`16:9`) + Fila de Leitura (`Fila de Leitura.base`):** obras na estante ainda não lidas + sorteador TBR
    - **Rastreio (`Rastreio.base`) & Data de Publicação (`Data de Publicação.base`):** Pré-Vendas / Em Trânsito com `Dias aguardando`, botão 1 clique *Chegou!* e radar de lançamentos
    - **Wishlist Inteligente (`Wishlist.base`):** recortes rápidos (*Já Lançaram*, *Planejamento*, *Em Promoção*, *Assinaturas*)
    - **Histórico de Compras (`Histórico de Compra.base`):** compras/entregas recentes e resumo de gastos
    - **Painel de Assinaturas (`Painel de Assinaturas.md`):** leitura de `Assinaturas/*.md` com gasto mensal ativo, parcelas (`X/Yx` / *Quitado*) e progresso de volumes recebidos (`atual/total`)
    - **Pódio Top 5 + Hall da Fama `4×3`**
  - `SeriesView.tsx` (`[Séries | Sagas & Universos]`, grade `1..N` destacando buracos faltantes, suporte a Omnibus `1-3`, barra dupla Posse + Leitura)
- [x] **Fase 3 — Cadastro & Busca Inteligente nas 5 APIs Opcionais + ISBN:**
  - `AddWorkModal.tsx` (ISBN BrasilAPI→Google Books→Open Library, Livros, Mangás AniList/Jikan, HQs Comic Vine/Metron, Manual + download automático de capa em `assets/covers/<nome-da-nota>` sobrescrevendo existente + seletor de arquivo/arrastar/`Ctrl+V` + `revisado: false`)
  - Busca inline **"✨ Buscar capa / metadados"** também no Modo Edição do `WorkDetailModal.tsx` (*Só capa* ou *Preencher vazios + capa*)
- [x] **Fase 4 — Caderno Vivo Editorial (Diário, Citações & Resenha), Banners por Série & Galeria / Leitor:**
  - `WorkNotebookPanel.tsx` (`📖 Sessão pág. X`, `💬 Citação pág. X`, `📝 Resenha` em Markdown)
  - **Banners Compartilhados por Série (HQs, Mangás e Livros):** definir um banner padrão por série que se aplica automaticamente a todos os volumes/edições dela (com override opcional por volume); ao trocar o banner da série, todas as obras atualizam automaticamente **sem apagar/sobrescrever arquivos de banner antigos** (preservando o histórico local em `assets/` fora do Git para reaproveitar ou alternar)
  - `GalleryLightbox.tsx` + upload/`Ctrl+V` + abertura nativa de PDF/CBZ/EPUB
- [x] **Fase 5 — Listas Curadas, Ordens de Leitura & Triagem Rápida:**
  - `CuratedListsView.tsx` (*Ranking*, *Prateleira Livre* e *Ordem de Leitura / Cronologia* com divisores de arco `###`, Drag & Drop, progresso `X/Y lidos`, destaque *Próxima da ordem* e popover rápido `📚 Listas` no Modal Studio)
  - `QuickTriageModal.tsx` (Flashcard com alternador `Status 1–6` / `Nota 1–5` / `Posse 1–5` + Tabela em lote com `Shift+Clique` + pilha de Desfazer `Ctrl+Z` + comando `Ctrl+P`)
- [x] **Fase 5B — Personagens, Variantes & Motor de Conexões/Cores do Graph View:**
  - Notas de `Personagens/*.md` (`type: personagem`) no modelo **Personagem Base (continuidade principal) + Variantes Marcantes** (`Mulher-Maravilha` ← `Mulher-Maravilha (Absolute)`), auto-criação inteligente Base+Variante via `[[wikilinks]]`, 3º modo `[Personagens]` na aba Séries, chips clicáveis no Modal Studio e adição em lote na Triagem
  - 2 presets 1-clique para `.obsidian/graph.json` (**Por Editora/Selo** e **Por Tipo de Obra**) via aba Personagens, Configurações e `Ctrl+P`
- [x] **Fase 6 — Analytics v2, DNA de Criadores & Reading Wrapped:**
  - `StatsPanel.tsx` (4 abas clicáveis filtrando a Biblioteca: Visão Geral, Financeiro/Economia/Custo por página/Pilha da Vergonha, Saúde da Fila TBR em 3 faixas de páginas + Vitórias Rápidas + Curva de Notas, Criadores & DNA)
  - `AnnualWrappedModal.tsx` (*Reading Wrapped* anual/geral estilo Steam Replay com seletor `< Ano >` + `Todos`, pódio Top 5, timeline mensal, criadores, recordes e exportação `.md` em `Retrospectivas/`)
- [x] **Fase 6B — Capas Variantes (*Variant Covers*):**
  - Seção/gerenciador de **Capas Variantes** por obra (`VariantCoversPanel.tsx` com upload, arrastar, `Ctrl+V` ou download por URL salvo de forma não-destrutiva fora do Git em `assets/covers/variants/`, com rótulo, artista da capa e tipo/ratio ex.: *Capa B — Peach Momoko*, *1:25 Incentive*, *Capa Exclusiva CCXP*)
  - Alternância 1-clique da capa ativa (`capa_ativa`) no pôster da Biblioteca/Modal Studio (mini-switcher no pôster + aba `🎨 Capas` + carrossel/Lightbox com miniaturas), sinalização `capa_variante` nos cards e filtro avançado `✦ Capas Variantes` + busca por artista/rótulo da capa
- [x] **Fase 7 — Configurações 6 Abas (Preview ao Vivo + Backup), Migração Completa (833 obras) & Release `1.0.0` (BRAT):**
  - Configurações completas (`Geral`, `Cards & Grid` com preview ao vivo, `Biblioteca` com banners/séries ocultas/Graph presets, `Integrações`, `Dados & Backup` JSON/CSV, `Sobre`)
  - Migração completa (`--all`, 833 obras + 30 assinaturas + 845 capas) + normalização de séries (`scripts/normalize_series.mjs`), prateleira multi-colunas `Lendo Agora` e refinamentos de Rastreio/Wrapped
  - README bilíngue (`README.md` / `README.pt-BR.md`) + Release `1.0.0` compatível com BRAT
- [ ] **Fase 8 — Curadoria, Enriquecimento & Ligações do Acervo Migrado (~833 obras):**
  - Rodar revisão sistemática das notas migradas (`revisado: false`) para completar metadados ausentes (roteiristas, artistas/desenhistas, coloristas, tradutores, páginas, datas, ISBN, capas)
  - Criar os **Personagens Base** e **Variantes Marcantes** em `Personagens/*.md` e vincular `personagens: ["[[...]]"]` nas obras correspondentes
  - Construir e conectar as principais **Listas & Ordens de Leitura** em `Listas/*.md`, aplicar o preset de cores do **Graph View** e marcar as notas concluídas como `revisado: true`
- [ ] **Entrega Final — Skill Antigravity `ink-vault-curator` (Enriquecimento Contínuo via `revisado: false`):**
  - Skill dedicada criada após todo o schema final (Obras, Personagens/Variantes, Sagas e Graph View) estar 100% fechado
  - Varre `Acervo/**/*.md` com `revisado: false`, pesquisa edições brasileiras exatas (Panini, JBC, Pipoca & Nanquim, Guia dos Quadrinhos, Amazon BR, Comic Vine), preenche equipe criativa/páginas/datas/sinopse, baixa capa oficial em `assets/covers/<nome-da-nota>`, vincula Personagens/Variantes e marca `revisado: true`
  - Funciona sob demanda no chat e pronta para agendamento opcional (`/schedule` / `/automation`)

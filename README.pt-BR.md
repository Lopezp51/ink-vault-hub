# Ink Vault Hub

**Hub visual Markdown-first para HQs, Mangás e Livros no Obsidian** — com Vitrine Editorial, Detector de Buracos em Séries, Metas de Leitura, Listas Curadas & Ordens de Leitura, Personagens/Variantes + Presets do Graph View, Analytics v2, Reading Wrapped, Capas Variantes e APIs opcionais de metadados.

> 🇺🇸 **Prefer English?** See [README.md](./README.md).

---

## Filosofia

- **100% Markdown-first e posse local:** cada obra é uma nota `.md` limpa com frontmatter YAML canônico (`type: obra`), compatível com Propriedades do Obsidian, Dataview e ferramentas de texto puro. Sem banco de dados proprietário.
- **Pastas estáveis:** organize por tipo (`Acervo/HQs`, `Acervo/Mangás`, `Acervo/Livros`), por série ou em pasta plana — posse e status de leitura ficam no YAML, sem precisar ficar movendo arquivos.
- **Offline-first e sem chaves obrigatórias:** funciona 100% manual/offline. APIs gratuitas opcionais (Google Books, BrasilAPI ISBN, AniList, Jikan, Open Library, Metron, Comic Vine) aceleram cadastro e capas, e suas chaves ficam exclusivamente no `data.json` local (fora do Git e omitidas de backups por padrão).
- **Bilíngue (`PT-BR` / `English`) e multi-moeda (`BRL`, `USD`, `EUR`):** acompanha automaticamente o idioma do Obsidian ou permite escolha manual nas Configurações.

---

## Principais Recursos

### 1. Vitrine Editorial (`Vitrine`)
- **Hero / Spotlight interativo** com banner por obra ou compartilhado por série e cards de KPI.
- **Painel de Progresso & Metas:** metas mensais e anuais de páginas/títulos, gráfico mensal com recorde, **Mapa de Calor Diário (Heatmap)** e **Maior Sequência (Streak)**.
- **Prateleira Lendo Agora multi-colunas:** separa visualmente o que já está em andamento (`paginaAtual > 0`) da sua pilha ativa de leitura (`0%`).
- **Fila de Leitura (TBR) & Sorteador:** obras na estante ainda não lidas com sorteador 1-clique.
- **Radar de Logística:** **Rastreio** (*Em Trânsito* e *Pré-Venda* com data prevista e botão 1-clique *Chegou!*), **Data de Publicação**, **Histórico de Compras**, **Wishlist Inteligente** (*Já Lançaram*, *Planejamento*, *Em Promoção*, *Assinaturas*) e **Painel de Assinaturas** (`Assinaturas/*.md` com parcelas e volumes recebidos).
- **Pódio Top 5 e Hall da Fama `4×3`.**

### 2. Biblioteca Full-Width (`Biblioteca`)
- **3 modos de visualização:** Pôsteres `2:3` full-bleed, Cards Horizontais e Lista Compacta.
- **Dock Dinâmico em 2 níveis:** Tipo de Obra (`HQs`, `Mangás`, `Livros`, `Light Novel`, `Graphic Novel`, `Artbook`) → Editora / Selo (`DC`, `Marvel`, `Panini`, `JBC`, `Pipoca & Nanquim`, `Image`, etc.), ocultando vazios automaticamente (`+N` para revelar).
- **Tema Dinâmico Atmosférico:** adapta sutilmente a cor de destaque (com contraste WCAG automático) à editora ou categoria filtrada (desativável nas Configurações).
- **Filtros Avançados & Histórico Interno:** filtre por posse, leitura, formato, mídia, criador, personagem, série, favoritos, não revisados, capas variantes, sem capa ou nota mínima; navegue Voltar/Avançar com `Alt+←` / `Alt+→` ou botões laterais do mouse.

### 3. Modal Studio, Caderno Vivo & Capas Variantes
- **Modo Visualização Trancado por padrão** (ficha editorial limpa exibindo só campos preenchidos) vs. **Modo Edição** destrancado sob demanda.
- **Avaliação `0–5` estrelas (`0.5`)** interativa direto no topo da ficha.
- **Diário de Leitura & Caderno Vivo inline:** registre sessões (`📖`), citações marcantes (`💬`) e resenha em Markdown (`📝`) direto na nota.
- **Gerenciador de Capas Variantes (`🎨 Capas`):** envie, arraste, cole (`Ctrl+V`) ou baixe por URL em `assets/covers/variants/` sem sobrescrever capas existentes (com rótulo, artista da capa e tipo/ratio), alterne o pôster ativo em 1 clique e navegue em carrossel/Lightbox fullscreen (`← →`, `Esc`).
- **Banners Compartilhados por Série:** defina 1 banner para todos os volumes da mesma série (com override opcional por volume), preservando banners antigos localmente.
- **Leitor Digital & Galeria:** abertura nativa de PDF/CBZ/EPUB + galeria de fotos da estante/extras em Lightbox.

### 4. Séries, Sagas & Personagens (`Séries`)
- **Detector de Buracos (`1..N`):** slots visuais diferenciando Lido, Lendo, Na Estante, Em Trânsito, Pré-Venda, Wishlist e Buraco faltando — com suporte a Omnibus (`1-3`), normalização de travessões/pontuação, filtro padrão de séries com `2+ obras` (com toggle `+N de 1 vol.`) e botão **`🙈 Ocultar série`** reversível em 1 clique para edições soltas/importadas.
- **Sagas & Universos:** agrupa coleções transversais (`colecoes`).
- **Personagens, Variantes & Presets do Graph View:** modelo Personagem Base + Variantes (`Mulher-Maravilha` ← `Mulher-Maravilha (Absolute)`) conectados por `[[wikilinks]]`, com 2 presets 1-clique de cores para `.obsidian/graph.json` (**Por Editora / Selo** e **Por Tipo de Obra**).

### 5. Listas Curadas, Triagem Rápida, Analytics v2 & Reading Wrapped
- **Listas Curadas (`Listas/*.md`):** Rankings (`#1/#2/#3`), Prateleiras Livres e **Ordens de Leitura** com divisores de arco `###`, Drag & Drop, progresso `X/Y lidos` e destaque *Próxima da ordem*.
- **Triagem Rápida (`Ctrl+P`):** modo Flashcard (atalhos `1–6`) + Tabela em lote (`Shift+Clique`) com pilha de **Desfazer (`Ctrl+Z`)**.
- **Analytics v2:** 4 abas clicáveis (Visão Geral, Financeiro/Economia/Custo por página/Pilha da Vergonha, Saúde da Fila TBR & Curva de Notas, DNA de Criadores) filtrando a Biblioteca.
- **Reading Wrapped Anual:** retrospectiva estilo Steam Replay com seletor `< Ano >` + `Todos`, pódio Top 5, linha do tempo mensal, criadores, recordes e exportação `.md`.

### 6. Configurações em 6 Abas com Preview ao Vivo & Backup
- **Geral**, **Cards & Grid** (com **Preview ao Vivo** usando uma obra real do seu vault), **Biblioteca** (pastas, banners de série, séries ocultas, presets do Graph View), **Integrações** (testes ao vivo), **Dados & Backup** (backup/restauração JSON sem vazar API keys + exportação do acervo em CSV/JSON) e **Sobre**.

---

## Instalação (BRAT — Recomendado)

1. Instale o plugin comunitário **BRAT** no Obsidian.
2. Abra **Configurações → BRAT → Add Beta plugin**.
3. Cole a URL do repositório: `https://github.com/Lopezp51/ink-vault-hub`
4. Clique em **Add Plugin** e ative **Ink Vault Hub** em **Configurações → Plugins da comunidade**.

### Instalação Manual

1. Baixe `main.js`, `manifest.json` e `styles.css` na última [GitHub Release](https://github.com/Lopezp51/ink-vault-hub/releases).
2. Copie os 3 arquivos para `<sua-vault>/.obsidian/plugins/ink-vault-hub/`.
3. Recarregue o Obsidian e ative **Ink Vault Hub**.

---

## Desenvolvimento

```bash
npm ci
npm run typecheck
npm test
npm run build
```

- **Stack:** TypeScript 5, React 18, esbuild e test runner nativo do Node (`node --test`).
- **Camada de Dados Pura (`src/data/`):** zero imports de runtime do Obsidian na lógica de domínio, validado automaticamente por `tests/hygiene.test.mjs` e `tests/i18n.test.mjs`.

## Licença

MIT

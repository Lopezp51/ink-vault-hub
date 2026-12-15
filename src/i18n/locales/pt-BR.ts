export const ptBR = {
	"plugin.name": "Ink Vault Hub",
	"plugin.ribbonTooltip": "Abrir Ink Vault Hub",
	"plugin.openCommand": "Abrir Ink Vault Hub",
	"plugin.openSettingsCommand": "Abrir Configurações do Ink Vault Hub",

	"settings.title": "Ink Vault Hub",
	"settings.subtitle": "Hub visual Markdown-first para HQs, Mangás e Livros",
	"settings.layout.tabs": "Abas",
	"settings.layout.list": "Lista",

	"settings.tab.general": "Geral",
	"settings.tab.integrations": "Integrações",
	"settings.tab.about": "Sobre",

	"settings.general.section.locale": "Idioma & Moeda",
	"settings.general.language.label": "Idioma da interface",
	"settings.general.language.desc": "Define o idioma das telas, filtros e relatórios. Em Auto, acompanha o idioma do Obsidian ({detected}).",
	"settings.general.language.auto": "Auto (Obsidian)",
	"settings.general.currency.label": "Moeda",
	"settings.general.currency.desc": "Moeda exibida para valor de capa, valor pago, descontos e assinaturas.",
	"settings.general.currency.auto": "Auto (pelo idioma)",

	"settings.general.section.folders": "Pastas & Estrutura do Vault",
	"settings.general.worksFolder.label": "Pasta principal do acervo",
	"settings.general.worksFolder.desc": "Pasta raiz estável onde as notas das obras são salvas (status de posse e leitura ficam no frontmatter YAML, sem precisar mover arquivos).",
	"settings.general.subfolderRule.label": "Organização em subpastas",
	"settings.general.subfolderRule.desc": "Como organizar novas notas dentro da pasta principal do acervo.",
	"settings.general.subfolderRule.type": "Por tipo (HQs / Mangás / Livros)",
	"settings.general.subfolderRule.series": "Por série / coleção",
	"settings.general.subfolderRule.flat": "Plana (tudo na pasta raiz)",
	"settings.general.subscriptionsFolder.label": "Pasta de assinaturas",
	"settings.general.subscriptionsFolder.desc": "Pasta dedicada às notas de contratos de assinatura (parcelamento, envio e volumes contratados).",
	"settings.general.listsFolder.label": "Pasta de listas e ordens de leitura",
	"settings.general.listsFolder.desc": "Pasta onde ficam as listas curadas, rankings, prateleiras e cronologias de sagas.",
	"settings.general.coversFolder.label": "Pasta de capas",
	"settings.general.coversFolder.desc": "Onde as capas baixadas ou enviadas são salvas localmente (recomendado deixar no .gitignore).",

	"settings.general.section.appearance": "Aparência",
	"settings.general.accent.label": "Cor de destaque padrão",
	"settings.general.accent.desc": "Cor principal usada na vitrine, botões ativos e modo Todos/Listas.",
	"settings.general.dynamicTheme.label": "Tema dinâmico por categoria/editora",
	"settings.general.dynamicTheme.desc": "Adapta sutilmente o destaque visual conforme a editora ou tipo de obra selecionado (DC, Marvel, Mangá, Livros, etc.).",

	"settings.integrations.banner": "Todas as integrações são 100% opcionais e gratuitas. Suas chaves ficam salvas apenas no arquivo local data.json (fora do Git) e nunca são incluídas em backups públicos por padrão.",
	"settings.integrations.zeroConfigTitle": "Provedores Zero-Config (prontos para uso, sem chave)",
	"settings.integrations.zeroConfigDesc": "Já funcionam automaticamente assim que o plugin é instalado — clique em Testar para validar a conectividade.",
	"settings.integrations.keysTitle": "Chaves & Contas Gratuitas (opcionais)",
	"settings.integrations.keysDesc": "Cole seus tokens abaixo; eles são salvos automaticamente no data.json local do Obsidian.",

	"settings.integrations.googleBooks.title": "Google Books API",
	"settings.integrations.googleBooks.desc": "Busca livros, mangás e encadernados por título, autor ou ISBN (excelente cobertura em PT-BR). Chave gratuita (sem cartão) no Google Cloud → Credenciais → Dados públicos.",
	"settings.integrations.googleBooks.keyLabel": "Google Books API Key",
	"settings.integrations.googleBooks.keyPlaceholder": "AIzaSy...",

	"settings.integrations.metron.title": "Metron (HQs Americanas)",
	"settings.integrations.metron.desc": "Base moderna para DC, Marvel, Image, Skybound e indies (separa Roteiro, Arte, Cores, arcos e issues). Conta gratuita em metron.cloud (5.000 req/dia).",
	"settings.integrations.metron.userLabel": "Usuário Metron (opcional — só para login com senha)",
	"settings.integrations.metron.userPlaceholder": "Deixe vazio se estiver usando API Token",
	"settings.integrations.metron.passLabel": "Metron API Token (Bearer) ou Senha",
	"settings.integrations.metron.passPlaceholder": "Cole o API Token gerado em metron.cloud",

	"settings.integrations.comicVine.title": "Comic Vine (HQs Clássicas & Encadernados)",
	"settings.integrations.comicVine.desc": "Maior acervo histórico de HQs, volumes e arcos antigos (complemento ideal ao Metron). Chave gratuita em comicvine.gamespot.com/api/ (200 req/hora).",
	"settings.integrations.comicVine.keyLabel": "Comic Vine API Key",
	"settings.integrations.comicVine.keyPlaceholder": "40 caracteres hexadecimais...",

	"settings.integrations.brasilApi.desc": "ISBN-13 brasileiro (CBL + Mercado Editorial + Google Books + Open Library).",
	"settings.integrations.anilist.desc": "Mangás & Light Novels em GraphQL (capas HD, volumes, staff e gêneros).",
	"settings.integrations.jikan.desc": "Fallback MyAnimeList para mangás e light novels.",
	"settings.integrations.openLibrary.desc": "Catálogo aberto do Internet Archive para livros e ISBNs.",

	"settings.integrations.badgeReady": "Pronto · Sem chave",
	"settings.integrations.badgeConfigured": "Configurado",
	"settings.integrations.badgeOptional": "Opcional",
	"settings.integrations.testBtn": "Testar conexão",
	"settings.integrations.testing": "Testando...",
	"settings.integrations.show": "Mostrar",
	"settings.integrations.hide": "Ocultar",
	"settings.integrations.clear": "Limpar",
	"settings.integrations.saved": "Salvo automaticamente em data.json",

	"settings.about.version": "Versão",
	"settings.about.repo": "Repositório",
	"settings.about.philosophy": "100% Markdown-first, bilíngue (PT-BR / English), offline-first e compatível com BRAT.",
	"settings.about.status": "Fase inicial (Bootstrap & Integrações) — preparado para receber a Vitrine, Biblioteca, Séries (Detector de Buracos), Listas & Ordens de Leitura, Metas, Analytics v2, Wrapped e Assinaturas.",

	"shell.title": "Ink Vault Hub",
	"shell.subtitle": "Base pronta para o seu acervo de HQs, Mangás e Livros",
	"shell.body": "O plugin já está ativo! Você pode configurar e testar suas chaves de API agora mesmo em Configurações → Ink Vault Hub → Integrações. Em seguida vamos construir as 4 abas principais: Vitrine, Biblioteca, Séries e Listas.",
	"shell.openSettings": "Abrir Configurações → Integrações",
	"shell.configuredCount": "{count} de 3 integrações com chave configuradas (+ 4 provedores zero-config prontos)",

	"provider.googleBooks.ok": "Conectado à Google Books API com sucesso! (Exemplo: {sample})",
	"provider.googleBooks.okPublic": "Conectado em modo público (sem chave). Exemplo: {sample}",
	"provider.googleBooks.invalidKey": "Google Books API Key inválida ou Books API não ativada no projeto (HTTP {status}).",
	"provider.googleBooks.error": "Erro ao conectar à Google Books API (HTTP {status}).",

	"provider.metron.missing": "Informe seu usuário e senha (ou API Token) do Metron antes de testar.",
	"provider.metron.ok": "Conectado à Metron API com sucesso! (Exemplo: {sample})",
	"provider.metron.invalid": "Credenciais do Metron inválidas (HTTP {status}). Verifique usuário e senha/token.",
	"provider.metron.error": "Erro ao conectar à Metron API (HTTP {status}).",

	"provider.comicVine.missing": "Informe sua Comic Vine API Key antes de testar.",
	"provider.comicVine.ok": "Conectado à Comic Vine API com sucesso! (Exemplo: {sample})",
	"provider.comicVine.invalid": "Comic Vine API Key inválida (HTTP {status} / status_code {code}).",
	"provider.comicVine.error": "Erro ao conectar à Comic Vine API (HTTP {status}).",

	"provider.brasilApi.ok": "BrasilAPI ISBN online! (Teste Akira Vol. 1: {sample})",
	"provider.brasilApi.error": "Erro ao consultar BrasilAPI ISBN (HTTP {status}).",

	"provider.anilist.ok": "AniList GraphQL online! (Teste: {sample})",
	"provider.anilist.error": "Erro ao consultar AniList GraphQL (HTTP {status}).",

	"provider.jikan.ok": "Jikan (MAL) online! (Teste: {sample})",
	"provider.jikan.error": "Erro ao consultar Jikan API (HTTP {status}).",

	"provider.openLibrary.ok": "Open Library online! (Teste: {sample})",
	"provider.openLibrary.error": "Erro ao consultar Open Library (HTTP {status}).",

	"provider.networkError": "Falha de rede: {message}",
} as const;

export type TranslationKey = keyof typeof ptBR;

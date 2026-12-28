/** Constantes ajustáveis do projeto. */

// --- USC ---

/** Janelas de tempo normais do USC, em ms. Uma play com alguma mais larga não conta. */
export const WINDOWS = [["window_perfect", 46], ["window_good", 150], ["window_hold", 150], ["window_miss", 300], ["window_slam", 84]] as const;
/** Sem jogar durante este tempo, começa outra sessão. É a regra do Kamaitachi. */
export const SESSION_GAP_MS = 2 * 60 * 60 * 1000;
/**
 * Os converts têm menos notas do que os mapas da arcada, e um near custa mais. Mediana de 684 mapas; nos que o jogador
 * já jogou usa-se o número certo.
 */
export const USC_NOTES_RATIO = 0.927;
/** De quanto em quanto tempo se vê se o maps.db mudou, com a página à vista e se o browser já o deixar ler. */
export const FILE_POLL_MS = 5_000;
/** O mesmo com o programa do zip, que só responde com a data do ficheiro. Continua com a página atrás do jogo. */
export const SERVER_POLL_MS = 2_000;
/** De quanto em quanto tempo o ecrã de ligar o telemóvel vê como vai a ligação. */
export const PHONE_POLL_MS = 1_500;

/** Depois disto, avisa que os scores podem estar desatualizados. */
export const STALE_SCORES_MS = 30 * 24 * 60 * 60 * 1000;

export const SEEDS_BASE = "https://raw.githubusercontent.com/zkldi/Tachi/main/db/seeds";

export const CHART_INDEX_SITE = "https://sdvxindex.com";
/** Fração mínima de charts face à geração anterior. */
export const MIN_CHART_RATIO = 0.95;
/** As versões da app com o USC modificado, e de quanto em quanto tempo se pergunta por uma nova. */
export const RELEASES_URL = "https://github.com/CiberS6/vf-companion-usc/releases";
export const RELEASE_API_URL = "https://api.github.com/repos/CiberS6/vf-companion-usc/releases/latest";
export const UPDATE_CHECK_MS = 6 * 60 * 60 * 1000;
/** A lista do site online, que muda todos os dias. É feita pelo projeto da arcada com os dados do Tachi e do site das charts. */
export const ONLINE_CHARTS_URL = "https://cibers6.github.io/vf-companion/charts.json";
/** De quanto em quanto tempo se pergunta por uma lista nova, e quanto se espera por ela ao abrir a app. */
export const CHARTS_CHECK_MS = 6 * 3600_000;
export const CHARTS_WAIT_MS = 5000;

// --- Modelo de score ---
// Todos estes valores foram medidos com jogadores da arcada. Ver no CLAUDE.md o que já se conferiu no USC.

/** Erro mínimo (10M - score), para o logaritmo não disparar perto do PUC. */
export const MIN_ERROR = 1000;
/** Scores abaixo disto são quase sempre plays abandonadas: não entram no modelo. */
export const MIN_FIT_SCORE = 8_000_000;
/** Usa PBs até esta distância abaixo do chart mais difícil do B50. */
export const FIT_WINDOW = 2.5;
export const SLOPE_PRIOR = 1.0;
export const SLOPE_PRIOR_WEIGHT = 5;
export const MIN_SLOPE = 0.2;
export const SIGMA_MIN = 0.25;
export const SIGMA_MAX = 1.0;
/** Abaixo disto, as recomendações são pouco fiáveis. */
export const MIN_FIT_PBS = 30;
/** Dificuldade assumida acima do nível quando não há sTier. */
export const DEFAULT_TIER_OFFSET = 0.25;

/**
 * Fora da experiência do jogador (acima do d do seu EXPERIENCE_RANK.º chart mais difícil) o modelo
 * era otimista: previa ~40% e cumpria-se 22%. Aí o erro sobe pelo menos com este declive...
 */
export const EXPERIENCE_RANK = 10;
export const EXTRAPOLATION_SLOPE = 0.75;
/** ...e não se recomenda nada mais do que isto acima. */
export const MAX_REACH = 1.0;

/** Limite dos valores normalizados do radar, para charts invulgares não dominarem a previsão. */
export const MAX_SKILL_Z = 2;

/** Skills: PBs mínimos, peso do ridge e largura do grupo de níveis usado na normalização. */
export const MIN_SKILL_PBS = 100;
export const SKILL_RIDGE = 20;
export const SKILL_LEVEL_WINDOW = 0.5;
/** Diferença típica entre as skills de um jogador (medida em 115 jogadores). Vale 10 pontos na escala de 0 a 100. */
export const SKILL_SPREAD = 0.08;

/**
 * Mapas já jogados, conferidos com 1 233 repetições em sessões antigas de três jogadores
 * (scripts/calibrate.ts). Peso do PB na previsão; o resto vem do modelo.
 */
export const PB_WEIGHT = 0.5;
/** Quem já tem o score e não o clear melhora o clear metade das vezes que os PBs fariam supor. */
export const REPLAY_LAMP_FACTOR = 0.5;
/**
 * Fazer só o EXCESSIVE que falta, sem subir o score. Logaritmo da razão p / (1 - p):
 * base + near · (o mesmo para os PBs parecidos) - errors · ln(1 + ERROR do recorde) - tries · ln(1 + tentativas falhadas)
 * + chart · (o que os outros jogadores conseguiram no mesmo mapa, em ClearTraits).
 * Medido na arcada em 5 600 repetições de 12 jogadores.
 */
export const LAMP_ONLY = { base: -0.42, near: 0.6, errors: 0.27, tries: 0.93, chart: 0.7 };
/**
 * O mesmo para o CLEAR num mapa ainda por passar. over: quanto o mapa está acima da experiência do jogador, até
 * CLEAR_ONLY_REACH. Medido na arcada em 602 casos de 27 jogadores; os ERROR do recorde não ajudaram a prever.
 */
export const CLEAR_ONLY = { base: -1.09, near: 0.83, tries: 0.78, over: 0.77 };
export const CLEAR_ONLY_REACH = 1.5;
/**
 * MAXXIVE que falta num mapa difícil já jogado: os PBs parecidos são quase todos mais fáceis e faziam prever demais.
 * Tira ao logaritmo de p / (1 - p): level · (nível - 19), de 0 a 1.5, e errors · (os ERROR a mais que o mapa costuma
 * dar, ClearTraits), a partir do 18.5. Medido na arcada em 6 400 casos de 34 jogadores; no USC ainda não há com que medir.
 */
export const LAMP_ONLY_HIGH = { from: 19, span: 1.5, level: 0.8, errorsFrom: 18.5, errors: 0.6 };
/**
 * Clears em mapas novos, face aos PBs parecidos, que juntam muitas tentativas. Logaritmo de p / (1 - p):
 * near · (o dos PBs parecidos) + high · (nível - 19), se for acima do 19. O desvio pessoal soma-se a isto.
 * Pontos de partida iguais para todos, medidos na arcada com 27 jogadores.
 */
export const NEW_LAMP = {
  "CLEAR": { near: 0.8, high: 0 },
  "EXCESSIVE CLEAR": { near: 0.8, high: -1 },
} as const;
/** Variância do desvio pessoal (menor = corrige menos) e score mínimo para uma play contar. */
export const NEW_LAMP_VARIANCE = 0.25;
export const NEW_LAMP_MIN_SCORE = 9_000_000;
/** Nível a partir do qual conta `high`, e até onde. */
export const NEW_LAMP_HIGH = { from: 19, to: 20.5 };
/** Uma play conta como tentativa falhada se o erro (10M - score) não passou disto vezes o do recorde. */
export const TRY_REACH = 1.5;

/** Confirmado no teste da Fase 3 (scripts/evaluate.ts): reduzem o erro. */
export const USE_SKILLS_IN_PREDICTIONS = true;

// --- Recomendações ---

/** Os mais baixos servem jogadores com menos VF; nos outros não dão ganho e desaparecem sozinhos. */
export const TARGET_SCORES = [9_000_000, 9_300_000, 9_500_000, 9_700_000, 9_800_000, 9_900_000, 9_930_000, 9_950_000];
/** PBs de dificuldade mais próxima usados para estimar a hipótese de um lamp. */
export const LAMP_NEIGHBOURS = 30;
/** Com menos PBs do que isto a chegar ao score, não há base para estimar o lamp. */
export const MIN_LAMP_EVIDENCE = 10;
/** Passo usado para comparar um objetivo com os mais difíceis do que ele. */
export const SCORE_STEP = 10_000;
export const MIN_GAIN = 0.001;
export const MIN_PROBABILITY = 0.15;
/** Mapas nunca jogados aparecem com menos hipótese: quem tem VF alto já tem poucos por onde escolher. */
export const MIN_PROBABILITY_NEW = 0.05;
/** Correção pessoal dos mapas nunca jogados: últimas sessões contadas, casos fictícios sem desvio e corte dos extremos. */
export const FRESH_SESSIONS = 8;
export const FRESH_PRIOR = 20;
export const FRESH_CLIP = 3;
/** O desvio médio tem um corte mais apertado e menos casos fictícios: um mapa muito fácil não diz como ele joga os outros. */
export const FRESH_SHIFT_PRIOR = 10;
export const FRESH_SHIFT_CLIP = 1;
/** Desistências nos mapas novos: contam à parte, e não como scores maus. Começa em 1 por cada 20. */
export const QUIT_PRIOR = { quits: 1, plays: 20 };
/** Quem tem poucos PBs ainda está a subir e faz melhor do que eles dizem. Em desvios padrão; desaparece aos RISING_PBS. */
export const RISING_SHIFT = 0.6;
export const RISING_PBS = 150;
/** O mesmo para os mapas já jogados, nas mesmas sessões. O corte é menor porque aí há muitas desistências. */
export const REPLAY_PRIOR = 20;
export const REPLAY_CLIP = 1.5;
/** UC e PUC feitos face aos previstos nas mesmas sessões: casos fictícios em que a previsão acertou. */
export const COMBO_PRIOR = 2;
/** Dificuldade para o jogador, de 1.0 a 10.0: o número com 50% de hipótese e quanto sobe por cada desvio padrão. */
export const DIFFICULTY_EVEN = 5;
export const DIFFICULTY_SPREAD = 2;
/** Até onde vão os níveis com nome 1 a 4 (80%, 60%, 40% e 25% de hipótese). O 5 é o resto. */
export const METER_LIMITS = [3.3, 4.5, 5.5, 6.3];
/** Hipótese de UC com k nears a menos do que o perfeito: 1 / (1 + (k / UC_NEARS) ^ UC_STEEPNESS). */
export const UC_NEARS = 6;
export const UC_STEEPNESS = 3;
/** O mesmo para o PUC. */
export const PUC_NEARS = 1.5;
export const PUC_STEEPNESS = 2;
/** Repetições perto do topo do jogador: rendem um pouco menos (em desvios padrão) e variam menos. Vale por inteiro a partir da experiência e desaparece 1.0 abaixo. */
export const TOP_SHIFT = 0.2;
export const TOP_SIGMA = 0.8;
/**
 * O mesmo nos níveis mais altos, para qualquer jogador: sem isto previa o dobro ou o triplo do que se cumpria.
 * Começa no 19 e vale por inteiro a partir do 19.5. Medido em 11 612 repetições de 20 jogadores.
 */
export const HIGH_LEVEL = { from: 19, full: 19.5, shift: 0.4, sigma: 0.8 };
/** O mesmo nos mapas nunca jogados, medido em 1 049 mapas novos de 19 ou mais. */
export const HIGH_LEVEL_NEW = { shift: 0.3, sigma: 0.8 };
/** Notas de um mapa quando o site das charts não as diz. */
export const USUAL_CHAIN = 1500;
/** As listas de S do Tachi acabam aqui: do 20.2 ao 20.9 dão quase o mesmo valor, e aí conta o nível do mapa. */
export const TIER_CAP = 20;
export const UC_MIN_SCORE = 9_900_000;

// --- Quase lá, sessão, treino e radar ---

/** "Quase lá": pontos que podem faltar para a grade seguinte. */
export const NEAR_GAP = 20_000;
/**
 * Aquecimento da sessão: distância abaixo do mapa do meio do B50, do primeiro mapa ao último.
 * Em 935 sessões de 27 jogadores, as três primeiras plays ficaram 1.55, 1.40 e 1.20 abaixo.
 */
export const WARMUP_RANGE = { from: 2, to: 1 };
/** O mesmo para cada dificuldade de uma parte sem objetivo. Negativo = acima do mapa do meio do B50. */
export const PLAIN_RANGE = { easy: WARMUP_RANGE, medium: { from: 1, to: 0 }, hard: { from: 0, to: -0.5 }, any: { from: 2, to: 0 } };
/** Até que distância da dificuldade pedida se aceita um mapa sem objetivo. */
export const PLAIN_REACH = 0.5;
/** De onde vêm as imagens das charts. `null` tira a chart do site e deixa só o link. */
export const CHART_IMAGES_URL = "https://sdvxindexasset.com/img" as string | null;
/** O mesmo, por dentro deste site: é o que deixa ler o tempo de cada coluna. Só existe com `npm run dev` ou `npm run preview`. */
export const CHART_IMAGES_LOCAL = "/chart-img";
/** Tamanho mínimo da chart face à imagem original, para se conseguir ler, e os aumentos do botão "+". */
export const CHART_MIN_SCALE = 0.45;
export const CHART_ZOOMS = [1, 1.4, 2, 2.8, 4];
/** De onde o browser mostra as capas. Não são copiadas para o site. `null` desliga-as em todo o lado. */
export const JACKETS_URL = `${CHART_INDEX_SITE}/img` as string | null;
/** Até que distância da dificuldade pedida se procuram, para aquecer, mapas que corram bem ao jogador. */
export const WARMUP_NEAR = 0.3;
/** Diferença de dificuldade entre os mapas novos sorteados para o mesmo lugar do aquecimento. */
export const WARMUP_SPREAD = 0.1;
/** Mapas em cada parte da sessão, se o jogador não mudar. */
export const SESSION_SIZES = { warmup: 3, safe: 3, farm: 5, risk: 2 };
/** Máximo de partes numa sessão. */
export const SESSION_BLOCKS_MAX = 8;
/** Máximo que se pode pedir em cada parte. */
export const SESSION_SIZE_MAX = 15;
/** Para não sair sempre a mesma lista, sorteia entre as melhores (tantas vezes o número pedido). */
export const SESSION_POOL = 3;
/** Mapas sem volforce calculados para uma parte, repartidos pelos níveis: calculá-los todos demorava segundos. */
export const SESSION_SAMPLE = 120;
/** Scores pedidos também nos mapas que não dão volforce: ali o jogador já costuma ter mais de 9.95M. */
export const FINE_TARGETS = [9_970_000, 9_980_000, 9_990_000];
/** Treino: distância à experiência do jogador e quanto o atributo tem de se destacar no mapa (z). */
export const TRAINING_RANGE = [-1.5, 0.5] as const;
export const TRAINING_STEPS = 8;
export const TRAINING_MIN_Z = 0.8;
/** Objetivo usado para subir o radar: um pouco acima do esperado, com cerca de 40% de hipótese. */
export const RADAR_GOAL_SIGMAS = 0.25;
/** Até onde vai "Ao teu nível" na lista do radar, acima do mapa do meio do B50. */
export const RADAR_LEVEL_REACH = 1;
/** Dias guardados na evolução do volforce. */
export const HISTORY_DAYS = 1000;
/** Sessões mostradas de cada vez no Histórico. */
export const SESSIONS_PER_LOAD = 4;
/** Scores mostrados de cada vez em "Todos os scores". */
export const SCORES_PAGE = 50;

/** Mapas mostrados de cada vez na Pesquisa. */
export const CHARTS_PAGE = 50;
/** Sessões guardadas por jogador. */
export const SAVED_SESSIONS_MAX = 30;

// --- Esquecidos e progresso ---

/** Idade do recorde a partir da qual um mapa conta como esquecido. */
export const FORGOTTEN_DAYS = 60;
/** Níveis mostrados no progresso, a contar do mais alto que o jogador já jogou. */
export const PROGRESS_LEVELS = 6;

/** Uma sessão acabada há mais tempo do que isto não é a de hoje. */
export const SESSION_RECENT_MS = 12 * 60 * 60 * 1000;

// --- Página Hoje ---

/** Entre um grau e o seguinte há metas de tanto em tanto. De Cyan a Crimson os próprios graus já são assim. */
export const MILESTONE_STEP = 0.25;
/** Maior total que se pode pedir. */
export const MILESTONE_MAX = 25;
/** Scores lidos com menos tempo do que isto entre si contam como a mesma visita. */
export const VISIT_GAP_MS = 6 * 60 * 60 * 1000;
/** Jogadores de quem se guarda o estado da última visita. */
export const VISIT_PLAYERS = 1;
/** Objetivos cumpridos guardados por jogador. */
export const MET_MAX = 200;
/** O resumo da última sessão fica à espera do jogador este tempo, se ele não o fechar antes. */
export const RECAP_WAIT_MS = 7 * 24 * 3600_000;
/** Uma música conta como nova durante estes dias, a contar da data em que saiu no jogo. */
export const NEW_CHARTS_DAYS = 60;

// --- Porquê este mapa ---

/** Quanto um atributo tem de se destacar no mapa, em desvios padrão, para ser um motivo. */
export const WHY_SKILL_Z = 0.8;
/** Quanto o S tem de ser mais fácil do que o normal no mesmo nível, na escala dos níveis. */
export const WHY_EASY_S = 0.15;

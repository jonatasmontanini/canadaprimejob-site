// Qual lembrete cada pessoa recebe hoje (no máximo 1, com 2 dias de intervalo; o banco garante isso).
// Nada de valores em dinheiro nos textos: a notificação aparece na tela bloqueada.
export type Lang = "pt" | "en" | "es";
export type Candidato = {
  user_id: string; lang: Lang; dia: string; desde: string;
  prefs: { dinheiro: boolean; estudo: boolean; leitura: boolean };
  // deno-lint-ignore no-explicit-any
  estado: Record<string, { v: any; t: string }>;
  regras: Record<string, { n: number; t: string }>;
};
export type Escolha = { regra: keyof typeof T; destino: string; livro?: string };

// id: [capítulos, título PT, EN, ES] — igual ao app/data.js
export const LIVROS: Record<string, [number, string, string, string]> = {
  "visto": [10, "Seu visto de trabalho para o Canadá", "Canada work permit", "Permiso de trabajo en Canadá"],
  "provincias": [7, "Express Entry e os programas provinciais", "Express Entry and the provincial programs", "Express Entry y los programas provinciales"],
  "nova-area": [5, "Recomeçar em outra área no Canadá", "Starting over in a new field in Canada", "Empezar de nuevo en otra área en Canadá"],
  "curriculo": [6, "Currículo e entrevista no padrão canadense", "Resume and interview the Canadian way", "Currículum y entrevista al estilo canadiense"],
  "profissoes": [4, "As profissões que o Canadá está escolhendo", "The occupations Canada is choosing", "Las profesiones que Canadá está eligiendo"],
  "custos": [5, "Quanto custa mudar para o Canadá", "What it costs to move to Canada", "Cuánto cuesta mudarse a Canadá"],
  "90dias": [5, "Os primeiros 90 dias no Canadá", "Your first 90 days in Canada", "Los primeros 90 días en Canadá"],
  "atlantico": [4, "Atlântico: Halifax, Moncton e o programa AIP", "Atlantic Canada: Halifax, Moncton and the AIP", "Atlántico: Halifax, Moncton y el programa AIP"],
  "rural": [5, "Imigração rural: as 14 cidades do programa", "Rural immigration: the program's 14 communities", "Inmigración rural: las 14 ciudades del programa"],
  "frances": [4, "Francês: o atalho para a residência", "French: the shortcut to permanent residence", "Francés: el atajo a la residencia"],
  "quebec": [3, "Imigrar para o Québec", "Immigrating to Quebec", "Inmigrar a Quebec"],
  "van": [6, "Morar e trabalhar em Vancouver", "Living and working in Vancouver", "Vivir y trabajar en Vancouver"],
  "cal": [6, "Morar e trabalhar em Calgary", "Living and working in Calgary", "Vivir y trabajar en Calgary"],
  "sas": [6, "Morar e trabalhar em Saskatoon", "Living and working in Saskatoon", "Vivir y trabajar en Saskatoon"],
  "wpg": [6, "Morar e trabalhar em Winnipeg", "Living and working in Winnipeg", "Vivir y trabajar en Winnipeg"],
  "sud": [6, "Morar e trabalhar em Sudbury", "Living and working in Sudbury", "Vivir y trabajar en Sudbury"],
  "tor": [6, "Morar e trabalhar em Toronto", "Living and working in Toronto", "Vivir y trabajar en Toronto"],
  "mon": [6, "Morar e trabalhar em Moncton", "Living and working in Moncton", "Vivir y trabajar en Moncton"],
  "hal": [6, "Morar e trabalhar em Halifax", "Living and working in Halifax", "Vivir y trabajar en Halifax"],
};

const T = {
  dinheiro: {
    pt: ["Dia de guardar para o Canadá", "Separe a parte deste mês e atualize o seu plano financeiro."],
    en: ["Savings day for Canada", "Set aside this month's share and update your financial plan."],
    es: ["Día de ahorrar para Canadá", "Aparta lo de este mes y actualiza tu plan financiero."],
  },
  diagnostico: {
    pt: ["Seu plano está esperando", "Responda o diagnóstico de 3 minutos e veja o seu próximo passo."],
    en: ["Your plan is waiting", "Take the 3-minute diagnostic and see your next step."],
    es: ["Tu plan te espera", "Responde el diagnóstico de 3 minutos y mira tu próximo paso."],
  },
  continuar: {
    pt: ["Continue de onde parou", "{}: um capítulo hoje já conta."],
    en: ["Pick up where you left off", "{}: one chapter today counts."],
    es: ["Sigue donde lo dejaste", "{}: un capítulo hoy ya cuenta."],
  },
  proximo: {
    pt: ["O próximo passo do seu plano", "Abra o app e veja o que ler ou fazer nesta semana."],
    en: ["The next step in your plan", "Open the app and see what to read or do this week."],
    es: ["El próximo paso de tu plan", "Abre la app y mira qué leer o hacer esta semana."],
  },
  aula: {
    pt: ["30 minutos para o seu curso", "Reserve um horário hoje e avance mais uma aula."],
    en: ["30 minutes for your course", "Set aside some time today and finish one more lesson."],
    es: ["30 minutos para tu curso", "Reserva un rato hoy y avanza una clase más."],
  },
  curso: {
    pt: ["Hora de estudar para o Canadá", "Veja o curso indicado para o seu ponto de atenção."],
    en: ["Time to study for Canada", "See the course suggested for the area you need to improve."],
    es: ["Hora de estudiar para Canadá", "Mira el curso indicado para tu punto a mejorar."],
  },
} satisfies Record<string, Record<Lang, [string, string]>>;

const DIA = 864e5;
const obj = (x: unknown): Record<string, unknown> => (x && typeof x === "object" && !Array.isArray(x) ? x as Record<string, unknown> : {});

export function escolher(c: Candidato, agora: Date): Escolha | null {
  const ha = (iso?: string) => (iso ? (agora.getTime() - Date.parse(iso)) / DIA : Infinity); // dias desde
  const ult = (r: string) => ha(c.regras[r]?.t);
  const v = (k: string) => c.estado[k]?.v;
  const dm = Number(c.dia.slice(8, 10));
  const quiz = Array.isArray(v("cpj-quiz")) && v("cpj-quiz").length > 0;

  // 1x por mês, entre os dias 5 e 12 (depois do salário), para quem já tem plano financeiro
  if (c.prefs.dinheiro && c.estado["cpj-calc"] && dm >= 5 && dm <= 12 && ult("dinheiro") > 20) return { regra: "dinheiro", destino: "#financas" };

  // sem diagnóstico não há plano: até 3 convites
  if (c.prefs.leitura && !quiz && (c.regras.diagnostico?.n ?? 0) < 3 && ult("diagnostico") > 6) return { regra: "diagnostico", destino: "#diagnostico" };

  // curso comprado: 1x por semana. Sem curso, uma sugestão a cada 3 semanas, só para quem tem diagnóstico
  if (c.prefs.estudo) {
    const temCurso = Object.values(obj(v("cpj-buy"))).some((x) => obj(x).st === "ok");
    if (temCurso) { if (ult("aula") > 6.5) return { regra: "aula", destino: "#cursos" }; }
    else if (quiz && ult("curso") > 20 && ha(c.desde) > 5) return { regra: "curso", destino: "#plano" };
  }

  // leitura: 1x por semana, e só para quem não leu nada nos últimos 2 dias
  if (c.prefs.leitura && Math.min(ult("continuar"), ult("proximo")) > 6.5 && ha(c.estado["cpj-rd2"]?.t) > 2) {
    const rd = obj(v("cpj-rd2")), fit = obj(v("cpj-fit"));
    const meio = Object.keys(rd).map((id) => ({ id, n: Object.values(obj(rd[id])).filter(Boolean).length }))
      .filter((x) => Object.hasOwn(LIVROS, x.id) && x.n > 0 && x.n < LIVROS[x.id][0] && fit[x.id] !== 0)
      .sort((a, b) => b.n / LIVROS[b.id][0] - a.n / LIVROS[a.id][0])[0];
    if (meio) return { regra: "continuar", destino: "#ebook/" + meio.id, livro: meio.id };
    if (quiz) return { regra: "proximo", destino: "#plano" };
  }
  return null;
}

export function texto(e: Escolha, lang: Lang): { titulo: string; corpo: string } {
  const [titulo, corpo] = T[e.regra][lang] ?? T[e.regra].pt;
  const l = e.livro ? LIVROS[e.livro][({ pt: 1, en: 2, es: 3 } as const)[lang] ?? 1] as string : "";
  return { titulo, corpo: corpo.replace("{}", l) };
}

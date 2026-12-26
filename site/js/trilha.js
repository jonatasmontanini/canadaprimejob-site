/* Canada Prime Job: diagnóstico e trilha, usados pela página inicial e pelo app.
   Tudo aqui é estimativa educativa. Para atualizar:
   - notas de corte dos últimos sorteios: CORTES
   - tabela de pontos do Express Entry (IRCC, versão de 3/nov/2026): AGE, EDU, LP, CAN
   - pesos das cidades (são nossos, a partir dos guias): CT */
window.CPJ_TRILHA = (function () {
  'use strict';

  /* As 8 perguntas. A resposta é guardada pela posição: r = [onde, idade, formação, área, experiência, inglês, francês, destino] */
  const Q = [
    ['Onde você está hoje?', ['Fora do Canadá', 'No Canadá, sem 1 ano de trabalho', 'No Canadá, com 1 ano de trabalho', 'No Canadá, com 2 anos ou mais']],
    ['Qual é a sua idade?', ['Até 29 anos', '30 a 34', '35 a 39', '40 a 44', '45 ou mais']],
    ['Qual é a sua formação?', ['Ensino médio', 'Curso técnico', 'Graduação', 'Graduação e outra formação', 'Mestrado', 'Doutorado']],
    ['Em que área você trabalha?', ['Saúde', 'Ofícios e construção', 'Tecnologia ou engenharia', 'Transporte e logística', 'Negócios e escritório', 'Outra área', 'Quero mudar de área']],
    ['Quanta experiência você tem?', ['Menos de 1 ano', '1 a 2 anos', '3 anos ou mais']],
    ['Como está o seu inglês?', ['Básico', 'Intermediário, travo para falar', 'Avançado, trabalho em inglês', 'Fluente']],
    ['Você fala francês?', ['Não, ou só o básico', 'Sim, converso e escrevo bem']],
    ['Para onde você quer ir?', ['Ainda não sei, me indique', 'Vancouver', 'Calgary, Winnipeg ou região', 'Toronto ou região', 'Halifax, Moncton ou região']]
  ];
  const OUTRA = 5, MUDAR = 6;
  const valid = r => Array.isArray(r) && r.length === Q.length && r.every((x, i) => Number.isInteger(x) && x >= 0 && x < Q[i][1].length);
  const perfil = r => ({ onde: r[0], idade: r[1], form: r[2], area: Math.min(r[3], OUTRA), muda: r[3] === MUDAR, exp: r[4], ing: r[5], fr: r[6] === 1, dest: r[7] });

  /* ---------- nota (CRS sem cônjuge) ---------- */
  /* cada faixa de resposta cobre um intervalo: [pior caso, melhor caso] */
  const AGE = [[99, 110], [83, 105], [55, 77], [6, 50], [0, 0]];
  const EDU = [[30, 30], [90, 98], [120, 120], [128, 128], [135, 135], [150, 150]];
  const EDU_NIVEL = [0, 1, 1, 2, 2, 2];
  const CLB = [[3, 4], [5, 6], [7, 8], [9, 10]];
  const LP = { 3: 0, 4: 6, 5: 6, 6: 9, 7: 17, 8: 23, 9: 31, 10: 34 };
  const CAN = [[0, 0], [0, 0], [40, 40], [53, 80]];
  const par = (p, q) => p && q ? [[13, 25], [25, 50]][p - 1][q - 1] : 0;
  function crs(p, x) {
    const clb = CLB[p.ing][x], et = EDU_NIVEL[p.form], can = Math.max(0, p.onde - 1), L = clb >= 9 ? 2 : clb >= 7 ? 1 : 0;
    let t = AGE[p.idade][x] + EDU[p.form][x] + LP[clb] * 4 + CAN[p.onde][x];
    if (p.fr) t += 12 + (clb >= 5 ? 50 : 25);
    return t + Math.min(50, par(L, et) + par(can, et)) + Math.min(50, par(L, p.exp) + par(can, p.exp));
  }
  const nota = p => [crs(p, 0), crs(p, 1)];
  const meio = p => (crs(p, 0) + crs(p, 1)) / 2;

  /* última nota de corte de cada tipo de sorteio (dezembro de 2026) */
  const CORTES = { fr: [424, 'francês'], 0: [475, 'saúde'], 1: [476, 'ofícios'], 2: [547, 'tecnologia'], can: [550, 'experiência no Canadá'] };
  function corte(p) {
    const o = [];
    if (p.fr) o.push(CORTES.fr);
    if ((p.exp > 0 || p.onde > 1) && !p.muda && CORTES[p.area]) o.push(CORTES[p.area]);
    if (p.onde > 1) o.push(CORTES.can);
    return o.sort((a, b) => a[0] - b[0])[0];
  }
  const entra = p => (p.exp > 0 && (p.ing > 1 || p.fr)) || (p.onde > 1 && p.ing > 0);
  function situacao(p) {
    const [l, h] = nota(p), c = corte(p);
    if (!entra(p)) {
      const semExp = p.exp < 1 && p.onde < 2, semIng = p.ing < 2 && !p.fr && p.onde < 2;
      return ['Você ainda não entra no sorteio', semExp && semIng ? 'Para entrar, falta 1 ano de experiência qualificada e inglês avançado (nível CLB 7).'
        : semExp ? 'Para entrar, falta 1 ano de experiência qualificada.'
        : semIng ? 'Para entrar, falta inglês avançado (nível CLB 7).'
        : 'Para entrar, falta inglês intermediário a avançado.'];
    }
    if (!c) return ['Seu caminho passa por uma província', 'Sua área não tem sorteio próprio. Uma nomeação provincial soma 600 pontos.'];
    const s = `O último sorteio de ${c[1]} convidou a partir de ${c[0]} pontos.`;
    if (l >= c[0]) return ['Você está acima da última nota de corte', s];
    if (h >= c[0]) return ['Você está perto da nota de corte', s];
    return [`Faltam cerca de ${Math.max(5, Math.round((c[0] - meio(p)) / 5) * 5)} pontos`, s];
  }
  function alavancas(p) {
    const o = [], m = meio(p), com = k => Math.round(meio(Object.assign({}, p, k)) - m);
    if (p.ing < 3) o.push([com({ ing: 3 }), 'Chegar ao inglês fluente (CLB 9 ou mais)']);
    if (!p.fr) o.push([com({ fr: true }), 'Aprender francês até o nível 7. Abre o sorteio com a nota de corte mais baixa']);
    if (p.exp < 2) o.push([com({ exp: 2 }), 'Completar 3 anos de experiência na área']);
    return o.filter(x => x[0] > 0).sort((a, b) => b[0] - a[0]).slice(0, 2).concat([[600, 'Receber a nomeação de uma província']]);
  }

  /* ---------- cidade ---------- */
  /* nome, província, peso por área [saúde, ofícios, tecnologia, transporte, negócios], região da pergunta 8, porte (0 grande, 1 média, 2 menor), foto */
  const CT = {
    van: ['Vancouver', 'Colúmbia Britânica', [1, 0, 2, 2, 0], 1, 0, 'vancouver'],
    cal: ['Calgary', 'Alberta', [1, 2, 2, 0, 1], 2, 0, 'calgary'],
    sas: ['Saskatoon', 'Saskatchewan', [2, 2, 1, 0, 0], 2, 1],
    wpg: ['Winnipeg', 'Manitoba', [1, 2, 1, 0, 1], 2, 1, 'winnipeg'],
    sud: ['Sudbury', 'Ontário', [2, 2, 1, 0, 0], 3, 2],
    tor: ['Toronto', 'Ontário', [2, 0, 2, 0, 2], 3, 0],
    mon: ['Moncton', 'Nova Brunswick', [1, 0, 0, 2, 1], 4, 2],
    hal: ['Halifax', 'Nova Escócia', [2, 2, 0, 1, 0], 4, 1]
  };
  const VAGAS = ['Tem vagas em saúde', 'Tem vagas em ofícios e construção', 'Tem vagas em tecnologia e engenharia', 'Tem vagas em transporte e logística', 'Tem vagas em negócios e escritório'];
  const PORTE = ['Cidade grande, com mercado de trabalho amplo', 'Cidade média, com aluguel menor que Toronto e Vancouver', 'Cidade menor, com programa de imigração ligado a oferta de emprego'];
  function cidades(p) {
    return Object.entries(CT).map(([k, [n, pv, peso, reg, porte, img]]) => {
      let s = [0, 1, .6][porte]; const w = [], v = p.muda ? 0 : peso[p.area] || 0;
      if (v) { s += v * 1.5; w.push(VAGAS[p.area]); }
      if (p.dest && p.dest === reg) { s += k === 'sud' ? 6.5 : 9; w.push('Fica na região que você escolheu'); }
      if (porte) w.push(PORTE[porte]);
      if (p.fr && (k === 'mon' || k === 'sud')) { s += 2.5; w.push('Seu francês vale mais lá'); }
      if (p.ing < 2 && (k === 'hal' || k === 'mon' || k === 'sud')) { s += 1.5; w.push('Tem programa que aceita inglês intermediário, com oferta de emprego'); }
      if (!w.length) w.push(PORTE[porte]);
      return { k, s, n, pv, img, w: w.slice(0, 3) };
    }).sort((a, b) => b.s - a.s);
  }

  /* ---------- trilha: um passo por vez ---------- */
  /* os cursos indicados são dados em português: quem usa o site em inglês ou espanhol recebe só os e-books */
  const semCursos = () => /^(en|es)$/.test(window.CPJ_LANG || '');
  function trilha(p, soEbooks) {
    const c = cidades(p)[0], T = [], eb = (id, t, why) => T.push({ k: 'eb', id, t, why }), cr = (id, t, why) => { if (!soEbooks) T.push({ k: 'cr', id, t, why }); };
    if (p.muda) eb('nova-area', 'Recomeçar em outra área no Canadá', 'Para escolher uma profissão com demanda.');
    else if (p.fr) eb('frances', 'Francês: o atalho para a residência', 'Porque o francês é a sua maior vantagem.');
    else if (c.k === 'sud') eb('rural', 'Imigração rural: as 14 cidades do programa', 'O caminho com oferta de emprego e nota menor de idioma.');
    else if (c.k === 'mon' || c.k === 'hal') eb('atlantico', 'Atlântico: Halifax, Moncton e o programa AIP', 'O caminho direto com oferta de emprego.');
    else eb('provincias', 'Express Entry e os programas provinciais', 'Para entender a sua nota e como subir.');
    eb(c.k, 'Morar e trabalhar em ' + c.n, 'A cidade indicada para o seu perfil.');
    if (p.ing === 0) cr('2247905', 'Escola da Gringa', 'Inglês é o que mais trava a sua nota hoje.');
    else if (p.ing < 3) cr('3253651', 'IELTS 7+ em português', 'Para subir a sua nota de inglês.');
    else cr('2441860', 'Inglês para Entrevistas', 'Para transformar o seu inglês em emprego.');
    if (soEbooks) eb('profissoes', 'As profissões que o Canadá está escolhendo', 'Para saber se a sua profissão tem sorteio próprio.');
    eb('visto', 'Seu visto de trabalho para o Canadá', 'O passo a passo do pedido.');
    eb('custos', 'Quanto custa mudar para o Canadá', 'Para definir a sua meta.');
    const area = p.muda ? OUTRA : p.area;
    if (area === 0) cr('4523001', 'Cuidador de Idoso', 'Para começar na área de cuidados.');
    else if (area === 1) cr('4523078', 'Eletricista Industrial', 'Para reforçar a sua base técnica.');
    else if (area === 2) cr('192202', 'Pacote Full-Stack', 'Para ampliar as vagas que você pode buscar.');
    else cr('2344573', 'Curso de Excel - Excel Revolution', 'Útil em vagas de escritório e logística.');
    eb('curriculo', 'Currículo e entrevista no padrão canadense', 'Para começar a se candidatar.');
    if (soEbooks) eb('90dias', 'Os primeiros 90 dias no Canadá', 'Para chegar com tudo organizado.');
    T.push({ k: 'aula', id: 'prime-job', t: 'Aula especial do Prime Job Canadá', why: 'Ao vivo e grátis para quem entra na lista de espera.' });
    return T;
  }

  /* ---------- ligação com o app ---------- */
  /* respostas das 9 perguntas de pilares (cpj-quiz); currículo e contatos (6 e 7) ficam como estavam */
  function paraQuiz(r, antes) {
    const p = perfil(r), a = antes || [];
    return [[0, 2, 2, 3][p.onde], p.ing, p.fr ? 2 : 0, [0, 1, 2, 2, 3, 3][p.form], p.area, p.exp, a[6] || 0, a[7] || 0, p.muda ? 2 : 0];
  }
  const ler = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch (e) { return d; } };
  const gravar = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };
  function atual() { const t = ler('cpj-trilha', null); return t && valid(t.r) ? t : null; }
  /* grava o resultado; f = passos que a pessoa pulou */
  function salvar(r) {
    if (!valid(r)) return null;
    const p = perfil(r), t = { v: 1, r: r.slice(), t: Date.now(), f: {} }, d = ler('cpj-done', {}), pf = ler('cpj-perfil', {}) || {};
    gravar('cpj-trilha', t);
    gravar('cpj-quiz', paraQuiz(r, ler('cpj-quiz', [])));
    pf.destino = cidades(p)[0].n;
    pf.ingles = ['Básico', 'Intermediário', 'Avançado', 'Fluente'][p.ing];
    pf.frances = p.fr ? 'Intermediário ou mais' : 'Nenhum';
    if (!p.muda && p.area < OUTRA) pf.profissao = Q[3][1][p.area];
    gravar('cpj-perfil', pf);
    if (!d.quiz) { d.quiz = 1; gravar('cpj-done', d); }
    return t;
  }
  const resumo = r => { const p = perfil(r), n = nota(p); return `Diagnóstico: ${n[0] === n[1] ? n[0] : n[0] + ' a ' + n[1]} pontos · ${cidades(p)[0].n}`; };

  return { Q, valid, perfil, nota, corte, situacao, alavancas, cidades, trilha: p => trilha(p, semCursos()), paraQuiz, atual, salvar, resumo };
})();

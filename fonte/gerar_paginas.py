#!/usr/bin/env python3
"""Gera as páginas de conteúdo do site a partir de fonte/guia.html.

Rodar da raiz do repositório:  python3 -I fonte/gerar_paginas.py
Saída: site/ebooks.html, cidades.html, cursos.html, escolas.html, salarios.html,
       site/css/guia.css e site/js/guia.js.
Mudou curso, e-book, cidade, escola ou salário? Edite fonte/guia.html e rode de novo.
Cada página mostra só as suas seções; as outras ficam ocultas porque o script comum usa os elementos delas.
A página inicial (site/index.html) não sai daqui: ela é editada direto.
"""
import hashlib, html, re
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent
SITE = RAIZ / 'site'
B = 'https://canadaprimejob.com'

# arquivo: (título, descrição, seções visíveis na ordem em que aparecem)
PAGINAS = {
    'ebooks': ('E-books grátis para trabalhar no Canadá', 'E-books grátis por profissão, programa e etapa da mudança para o Canadá, para ler no site ou no app.', ['ebooks']),
    'cidades': ('Cidades do Canadá para morar e trabalhar', 'Compare 8 cidades do Canadá por custo de vida, profissões em falta e programa de imigração, com um e-book grátis de cada uma.', ['destinos']),
    'cursos': ('Cursos recomendados para trabalhar no Canadá', 'Cursos de idioma, tecnologia, ofícios, saúde e carreira escolhidos para quem quer trabalhar no Canadá.', ['cursos', 'curso-prime']),
    'escolas': ('Escolas no Canadá por cidade', '50 universidades e colleges em 10 cidades do Canadá. Escolha a cidade e peça as informações da escola.', ['escolas']),
    'salarios': ('Salários e profissões em falta no Canadá', 'Quanto ganha cada profissão, com dados oficiais do Canadá, e caminhos para recomeçar em outra área.', ['profissoes', 'nova-area']),
}
# link interno da página única antiga -> endereço novo
DESTINO = {'topo': './', 'diagnostico': './#diagnostico', 'plano': 'app/#financas', 'app': 'app/', 'ebook-destaque': 'ebooks.html'}
for _p, (_t, _d, _s) in PAGINAS.items():
    for _i in _s:
        DESTINO[_i] = f'{_p}.html' if _i == _s[0] else f'{_p}.html#{_i}'

MENU = [('ebooks', 'E-books'), ('cidades', 'Cidades'), ('cursos', 'Cursos'), ('escolas', 'Escolas'), ('salarios', 'Salários')]
FOLHA = re.search(r'<path fill="#fff" d="[^"]+"/>', (SITE / 'index.html').read_text(encoding='utf-8'))[0]
LOGO = f'<a class="logo" href="./"><i><svg viewBox="0 0 32 32" aria-hidden="true">{FOLHA}</svg></i>Canada Prime Job</a>'

CSS_EXTRA = '''
/* páginas de conteúdo */
[hidden]{display:none!important}
.g-nav .btn.b-red{white-space:nowrap}
.g-nav [data-cpj-lang]{margin-left:auto}
.g-sec h1{font-size:clamp(32px,4.4vw,56px);font-weight:800}
.g-cta{background:var(--red);color:#fff;text-align:center}
.g-cta p{font-size:18px;margin:0 auto 26px;max-width:46ch}
.g-cta .btn{background:#fff;color:#151112}
.g-foot .wrap{display:grid;grid-template-columns:minmax(0,1fr);gap:14px}
.g-foot .fl{display:flex;flex-wrap:wrap;gap:0 22px}
.g-foot .fl a{display:inline-flex;align-items:center;min-height:44px;padding:0;color:#f7f1f1;font-weight:600;font-size:15px}
.g-foot .fl a[aria-current]{color:#ff8fa1}
.g-foot .fl+.fl a{color:#c4b9bb;font-weight:400}
@media(max-width:760px){.g-nav .wrap{gap:8px}.g-nav .login span{display:none}.g-nav .login{width:44px;padding:0}.g-nav .btn.b-red{padding:0 14px;font-size:14px}}
@media(max-width:480px){.g-nav .logo{font-size:0;gap:0}.g-nav .logo i{font-size:16px}}
'''


def troca(s, a, b, n=1):
    if s.count(a) < 1:
        raise SystemExit('não achei no guia.html: ' + a[:80])
    return s.replace(a, b, n)


def main():
    src = (RAIZ / 'fonte' / 'guia.html').read_text(encoding='utf-8')
    css = re.search(r'<style>(.*?)</style>', src, re.S)[1].strip() + '\n' + CSS_EXTRA
    js = re.search(r'</dialog>\s*<script>\n(.*?)</script>', src, re.S)[1]
    corpo = src[src.index('<body>') + 6:src.index('<script>\n{\nconst $')]

    # sem janela automática de e-book nem barra fixa: o único convite é o diagnóstico
    js = troca(js, 'setTimeout(popup,10000);\n', '')
    js = re.sub(r'function popup\(\)\{.*?\n(?=\n?function openLead|//|\n)', '', js, count=1, flags=re.S)
    js = troca(js, "sticky.classList.toggle('on',y>innerHeight*.9&&!(fr.top<innerHeight&&fr.bottom>0)&&!dlg.open);", '')
    js = re.sub(r"const fr=feat\.getBoundingClientRect\(\);", '', js, count=1)
    js = re.sub(r"[^\n;]*\$\('proto-x'\)[^\n]*\n", '\n', js, count=1)
    js = '/* gerado por fonte/gerar_paginas.py a partir de fonte/guia.html: não editar à mão */\n' + js
    (SITE / 'css').mkdir(exist_ok=True)
    (SITE / 'css' / 'guia.css').write_text(css, encoding='utf-8')
    (SITE / 'js' / 'guia.js').write_text(js, encoding='utf-8')
    vc, vj = (hashlib.sha1(x.encode()).hexdigest()[:8] for x in (css, js))

    # tira faixa, menu, rodapé e barra fixa antigos; a barra fica oculta porque o script a consulta
    corpo = re.sub(r'<a class="ann".*?</a>\s*', '', corpo, count=1, flags=re.S)
    corpo = re.sub(r'<nav id="nav">.*?</nav>\s*', '', corpo, count=1, flags=re.S)
    corpo = re.sub(r'<footer class="band".*?</footer>\s*', '@@FIM@@', corpo, count=1, flags=re.S)
    corpo = re.sub(r'<div class="proto".*?</div>\s*', '', corpo, count=1, flags=re.S)
    corpo = troca(corpo, '<div class="sticky" id="sticky">', '<div class="sticky" id="sticky" hidden>')
    corpo = troca(corpo, 'E tem mais: 8 guias de cidade na seção Destinos.', 'E tem mais: <a href="cidades.html">8 guias de cidade</a>.')
    # a faixa do curso próprio ganha um id para aparecer na página de cursos
    corpo = re.sub(r'<section class="band"( style="[^"]*">\s*<div class="wrap">\s*<div class="banner b-course)', r'<section class="band" id="curso-prime"\1', corpo, count=1)

    # letreiro de profissões some; salários vêm antes de "recomeçar em outra área"
    corpo = re.sub(r'<div class="mq"', '<div hidden class="mq"', corpo, count=1)
    na = re.search(r'<section class="band" id="nova-area">.*?</section>\s*', corpo, re.S)[0]
    corpo = corpo.replace(na, '')
    corpo = corpo.replace('<section class="band" id="profissao-foto">', na + '<section class="band" id="profissao-foto">', 1)

    for nome, (titulo, desc, secoes) in PAGINAS.items():
        def secao(m):
            tag, resto = m[1], m[2]
            i = re.search(r'\bid="([^"]+)"', tag)
            if i and i[1] in secoes:
                tag = tag.replace('class="band', 'class="band g-sec', 1)
                if i[1] == secoes[0]:
                    resto = re.sub(r'<h2\b(.*?)</h2>', r'<h1\1</h1>', resto, count=1, flags=re.S)
                return tag + '>' + resto
            resto = re.sub(r'<img (?![^>]*loading=)', '<img loading="lazy" ', resto)
            return tag + ' hidden>' + resto
        c = re.sub(r'(<(?:section|header) class="[^>]*)>(.*?</(?:section|header)>)', secao, corpo, flags=re.S)
        faltam = [x for x in secoes if f'id="{x}"' not in c]
        if faltam:
            raise SystemExit(f'{nome}: seção sem id {faltam}')
        c = re.sub(r'href="#([\w-]+)"', lambda m: m[0] if m[1] in secoes else f'href="{DESTINO.get(m[1], "./")}"', c)

        nav = f'''<nav id="nav" class="g-nav" aria-label="Principal">
 <div class="wrap">{LOGO}<span data-cpj-lang="compact"></span><a class="btn b-red" href="./#diagnostico">Fazer o diagnóstico</a><button class="btn b-glass login" id="loginbtn" type="button" aria-label="Entrar"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 4-6 8-6s8 2 8 6"/></svg><span id="loginlbl">Entrar</span></button></div>
 <div class="prog" id="prog"></div>
</nav>
'''
        links = ''.join(f'<a href="{k}.html"{" aria-current=\"page\"" if k == nome else ""}>{v}</a>' for k, v in MENU)
        fim = f'''<section class="band g-cta"><div class="wrap"><h2>Não sabe por onde começar?</h2><p>Responda 8 perguntas e veja a sua nota, a sua cidade e o primeiro passo. É grátis.</p><a class="btn" href="./#diagnostico">Fazer o diagnóstico grátis</a></div></section>
<footer class="band g-foot" style="padding-block:34px">
 <div class="wrap">
  <div class="fl">{links}<a href="app/">App</a></div>
  <div class="fl"><a href="https://www.instagram.com/canadaprimejob/" target="_blank" rel="noopener">Instagram</a><a href="https://www.youtube.com/@canadaprimejob" target="_blank" rel="noopener">YouTube</a><a href="https://www.tiktok.com/@canadaprimejob.br" target="_blank" rel="noopener">TikTok</a><a href="https://www.facebook.com/canadaprimejob" target="_blank" rel="noopener">Facebook</a></div>
  <span data-cpj-lang="up"></span>
  <p class="legal">Conteúdo informativo, não é aconselhamento jurídico nem de imigração. Links de afiliado e parcerias pagas são sempre sinalizados. Seus dados são usados só para enviar os materiais, conforme a LGPD e a CASL. Fotos ilustrativas.</p>
 </div>
</footer>

'''
        t, d = html.escape(titulo), html.escape(desc)
        pagina = f'''<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<script src="js/i18n.js?v=2"></script>
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{t}</title>
<!--og-->
<meta name="description" content="{d}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="Canada Prime Job">
<meta property="og:title" content="{t}">
<meta property="og:description" content="{d}">
<meta property="og:url" content="{B}/{nome}">
<meta property="og:image" content="{B}/img/og-pt.jpg">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:locale" content="pt_BR">
<meta name="twitter:card" content="summary_large_image">
<meta name="theme-color" content="#d0102f">
<link rel="icon" type="image/png" sizes="48x48" href="{B}/img/favicon-48.png">
<link rel="icon" type="image/png" sizes="192x192" href="{B}/img/icon-192.png">
<link rel="apple-touch-icon" href="{B}/apple-touch-icon.png">
<!--/og-->
<link rel="canonical" href="{B}/{nome}">
@@FONTES@@
<link rel="stylesheet" href="css/guia.css?v={vc}">
<script src="js/config.js"></script>
<script src="js/cpj-backend.js?v=13"></script>
<script src="js/cursos.js"></script>
</head>
<body>
{nav}{c.strip().replace('@@FIM@@', fim)}
<script src="js/guia.js?v={vj}"></script>
</body>
</html>
'''
        fontes = '\n'.join(re.findall(r'<link[^>]+fonts\.g[^>]+>', src))
        (SITE / f'{nome}.html').write_text(pagina.replace('@@FONTES@@', fontes), encoding='utf-8')
        print(f'{nome}.html', len(pagina) // 1024, 'KB')


main()

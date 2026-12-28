#!/usr/bin/env python3
"""Render a Jekyll page of this site without Jekyll, for a local preview.

usage: python3 tests/preview.py residencies.html   -> writes _preview-residencies.html
then:  python3 -m http.server 8765  and open http://localhost:8765/_preview-residencies.html

Handles only the Liquid this site's layout and includes use (page/site variables,
includes, if/else on page.title and custom_css/custom_js, the nav_links loop).
The real build on GitHub Pages is still the reference.
"""
import re, sys, pathlib

ROOT = pathlib.Path(__file__).resolve().parent.parent

def parse_front_matter(text):
    m = re.match(r'---\n(.*?)\n---\n', text, re.S)
    if not m:
        return {}, text
    import yaml
    return yaml.safe_load(m.group(1)) or {}, text[m.end():]

def load_site():
    import yaml
    return yaml.safe_load((ROOT / '_config.yml').read_text())

def lookup(expr, ctx):
    cur = ctx
    for part in expr.strip().split('.'):
        if isinstance(cur, dict) and part in cur:
            cur = cur[part]
        else:
            return ''
    return cur

def render(tpl, ctx):
    # includes
    tpl = re.sub(r'{%\s*include\s+(\S+)\s*%}', lambda m: render((ROOT / '_includes' / m.group(1)).read_text(), ctx), tpl)
    # for loops over a list
    def do_for(m):
        var, coll, body = m.group(1), m.group(2), m.group(3)
        return ''.join(render(body, dict(ctx, **{var: item})) for item in (lookup(coll, ctx) or []))
    tpl = re.sub(r'{%\s*for\s+(\w+)\s+in\s+([\w.]+)\s*%}(.*?){%\s*endfor\s*%}', do_for, tpl, flags=re.S)
    # if / else
    def do_if(m):
        cond, yes, no = m.group(1), m.group(2), m.group(4) or ''
        return render(yes if lookup(cond, ctx) else no, ctx)
    tpl = re.sub(r'{%\s*if\s+([\w.]+)\s*%}(.*?)({%\s*else\s*%}(.*?))?{%\s*endif\s*%}', do_if, tpl, flags=re.S)
    # variables (content is inserted raw, as Jekyll does for HTML pages)
    tpl = re.sub(r'{{\s*([\w.]+)\s*}}', lambda m: str(lookup(m.group(1), ctx)), tpl)
    return tpl

def main(page):
    src = (ROOT / page).read_text()
    fm, content = parse_front_matter(src)
    site = load_site()
    layout = (ROOT / '_layouts' / (fm.get('layout', 'default') + '.html')).read_text()
    html = render(layout, {'page': fm, 'site': site, 'content': content})
    out = ROOT / ('_preview-' + pathlib.Path(page).name)
    out.write_text(html)
    print('wrote', out.name)

if __name__ == '__main__':
    main(sys.argv[1] if len(sys.argv) > 1 else 'residencies.html')

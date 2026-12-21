from pathlib import Path
import json
from xml.etree import ElementTree
ROOT = Path(__file__).resolve().parent
VERSION = '0.4.2.2'
modules = ['i18n','session','detector','adapter','client','diagnostics','controller','panel']
header = (ROOT/'bridge.legacy.user.js').read_text().split('// ==/UserScript==')[0]+'// ==/UserScript==\n'
header = header.replace('WebAgent Bridge','WebCode').replace('0.3.0-dev.3.3', VERSION)
header = header.replace('// @run-at', '''// @license      MIT
// @match        https://gemini.google.com/app*
// @match        https://gemini.google.com/u/*/app*
// @run-at''')

# Build the bundled SVG with DOM nodes on sites enforcing Trusted Types.
def svg_node(el):
    return [el.tag.split('}')[-1], el.attrib, [svg_node(child) for child in el]]

logo = svg_node(ElementTree.parse(ROOT / 'assets/logo.svg').getroot())
# Preserve namespace for existing token storage; replace old script rather than running both.
license_text = (ROOT/'LICENSE').read_text(encoding='utf-8').strip()
parts = [header, '/*\n' + license_text + '\n*/', '(() => {\n"use strict";\n']
parts.append('const WEBCODE_VERSION = ' + json.dumps(VERSION) + ';')
parts += [(ROOT/'browser'/f'{m}.js').read_text() for m in modules]
parts += ['const WEBCODE_CSS = '+json.dumps((ROOT/'browser/ui/styles.css').read_text())+';', 'const WEBCODE_LOGO = '+json.dumps(logo)+';', (ROOT/'browser/ui/layout.js').read_text(), (ROOT/'browser/ui/app.js').read_text(), 'mountWebCode();\n})();\n']
(ROOT/'webcode.user.js').write_text('\n'.join(parts))
print('Built webcode.user.js')

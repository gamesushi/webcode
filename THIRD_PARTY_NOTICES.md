# Third-party software

The current WebCode userscript is assembled from this repository's browser sources and SVG logo. The supported Bridge uses the Python standard library. The source archive excludes installed dependencies. Chrome, Tampermonkey, ChatGPT and Gemini are separate products and are not distributed with WebCode.

## Archived terminal experiment

The inactive experiment references these packages. Neither its browser entry point nor these libraries are bundled in the current userscript.

| Package | Pinned version | Reference |
| --- | --- | --- |
| @xterm/xterm | 5.5.0 | [xterm.js](https://github.com/xtermjs/xterm.js), MIT per package lock |
| @xterm/addon-fit | 0.10.0 | [xterm.js](https://github.com/xtermjs/xterm.js), MIT per package lock |
| websockets | 16.0 | [Upstream license](https://github.com/python-websockets/websockets/blob/16.0/LICENSE) |

If distributing a future build containing any of these libraries, review the exact package artifacts and include their required license texts and attribution. The WebCode MIT license covers WebCode code only.

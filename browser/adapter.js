class BrowserAdapter {
    constructor({
        doc = document,
        panel = null
    } = {}) {
        this.doc = doc;
        this.panel = panel;
        this.baseline = new Set();
    }

    visible(el) {
        if (!el) return false;

        if (this.panel?.contains(el)) {
            return false;
        }

        return el.getBoundingClientRect().height > 0;
    }

    unique(selector, scope = this.doc) {
        const matches = Array.from(
            scope.querySelectorAll(selector)
        ).filter(el => this.visible(el));

        return matches.length === 1
            ? matches[0]
            : null;
    }

    composerText() {
        const editor = this.composer();

        if (!editor) return null;

        return typeof editor.value === 'string'
            ? editor.value
            : editor.innerText;
    }

    normalize(text) {
        return String(text)
            .replace(/\r\n/g, '\n')
            .trim();
    }

    matchesText(actual, expected) {
        if (typeof actual !== 'string' ||
            typeof expected !== 'string') {
            return false;
        }

        const left = this.normalize(actual);
        const right = this.normalize(expected);

        if (left === right) return true;

        const prefixes = typeof resultPrefixes === 'undefined' ? require('./i18n.js').resultPrefixes : resultPrefixes;
        const prefix = Object.values(prefixes).find(p => right.startsWith(p));
        if (!prefix || !left.startsWith(prefix)) return false;

        try {
            const actualData = JSON.parse(
                left.slice(prefix.length).trim()
            );

            const expectedData = JSON.parse(
                right.slice(prefix.length).trim()
            );

            // Preserve every field and string value.
            return JSON.stringify(actualData) ===
                JSON.stringify(expectedData);
        } catch {
            return false;
        }
    }

    fill(text) {
        const editor = this.composer();

        if (!editor) {
            throw new Error('Composer unavailable');
        }

        if (this.normalize(this.composerText())) {
            throw new Error('Composer already contains text');
        }

        if (this.generating()) {
            throw new Error('Response is generating');
        }

        editor.focus({preventScroll: true});

        const focused = () => !('activeElement' in this.doc) || this.doc.activeElement === editor;
        if (!focused() ||
            this.composer() !== editor || this.normalize(this.composerText()) || this.generating()) {
            throw new Error('Composer changed during focus');
        }

        if (editor.tagName === 'TEXTAREA') {
            const win = this.doc.defaultView;

            const setter = Object.getOwnPropertyDescriptor(
                win.HTMLTextAreaElement.prototype,
                'value'
            ).set;

            setter.call(editor, text);

            editor.dispatchEvent(
                new win.Event('input', {bubbles: true})
            );
        } else {
            const win = this.doc.defaultView;

            let pasteHandled = false;

            if (win &&
                typeof win.DataTransfer === 'function' &&
                typeof win.ClipboardEvent === 'function') {

                const clipboard = new win.DataTransfer();

                clipboard.setData('text/plain', text);

                const event = new win.ClipboardEvent('paste', {
                    clipboardData: clipboard,
                    bubbles: true,
                    cancelable: true,
                    composed: true
                });

                editor.dispatchEvent(event);

                pasteHandled = event.defaultPrevented;
            }

            // Never insert twice if paste was handled
            // or any content is already present.
            const current = this.composerText();

            if (!pasteHandled &&
                current !== null &&
                !this.normalize(current) &&
                this.composer() === editor &&
                focused() &&
                !this.generating()) {

                this.doc.execCommand(
                    'insertText',
                    false,
                    text
                );
            }
        }

        return this.matchesText(
            this.composerText(), text
        );
    }

    send(expectedText) {
        if (this.generating()) {
            throw new Error('Response is generating');
        }

        const current = this.composerText();

        if (current === null ||
            !this.normalize(current) ||
            !this.matchesText(current, expectedText)) {
            throw new Error('Composer content mismatch');
        }

        const button = this.sendButton();

        if (!button) {
            throw new Error('Send button unavailable');
        }

        button.click();

        return true;
    }

    diagnostics() {
        return {
            turns: this.turns().length,
            composer: Boolean(this.composer()),
            sendButton: Boolean(this.sendButton()),
            generating: this.generating(),
            codeBlocks: this.rawBlocks().length,
            baseline: this.baseline.size
        };
    }
}

class ChatGPTAdapter extends BrowserAdapter {
    bindingKey(path) {
        const id = path.match(/\/c\/([a-zA-Z0-9-]+)(?:\/|$)/)?.[1];
        return id ? 'wc.project.chat.' + id : null;
    }

    composer() {
        const selectors = [
            '#prompt-textarea',
            '.ProseMirror[contenteditable="true"][role="textbox"]',
            '[role="textbox"][contenteditable="true"]'
        ];

        for (const selector of selectors) {
            const matches = Array.from(
                this.doc.querySelectorAll(selector)
            ).filter(el =>
                this.visible(el) &&
                !el.disabled &&
                !el.readOnly
            );

            if (matches.length > 1) return null;
            if (matches.length === 1) return matches[0];
        }

        return null;
    }

    sendButton() {
        const selector = [
            'button[data-testid="send-button"]',
            'button[aria-label="发送"][type="submit"]',
            'button[aria-label="Send"][type="submit"]',
            'button[aria-label="Send message"][type="submit"]',
            'button[aria-label="送信"][type="submit"]'
        ].join(',');

        const button = this.unique(selector);

        if (!button ||
            button.disabled ||
            button.getAttribute('aria-disabled') === 'true') {
            return null;
        }

        return button;
    }

    generating() {
        const selector = [
            'button[data-testid="stop-button"]',
            'button[aria-label="停止生成"]',
            'button[aria-label="Stop generating"]',
            'button[aria-label="Stop streaming"]',
            'button[aria-label="生成を停止"]'
        ].join(',');

        return Array.from(
            this.doc.querySelectorAll(selector)
        ).some(el => this.visible(el));
    }

    turns() {
        return Array.from(
            this.doc.querySelectorAll('[data-turn-key]')
        );
    }

    snapshot() {
        this.baseline = new Set(
            this.turns()
                .map(el => el.getAttribute('data-turn-key'))
                .filter(Boolean)
        );
        for (const attr of ['data-message-id', 'data-response-body']) {
            for (const el of this.doc.querySelectorAll('[' + attr + ']')) {
                const id = el.getAttribute(attr);
                if (id) this.baseline.add(id);
            }
        }

        return this.baseline.size;
    }

    rawBlocks() {
        const idle = !this.generating();
        return Array.from(
            this.doc.querySelectorAll('pre code')
        ).filter(el =>
            !this.panel?.contains(el)
        ).map(el => {
            const turn = el.closest('[data-turn-key]');

            const message = el.closest('[data-message-author-role]');
            const role = message?.getAttribute('data-message-author-role');
            let source = ['assistant', 'user'].includes(role) ? role : 'unknown';
            const turnId = turn?.getAttribute('data-turn-key');
            let messageId = message?.getAttribute('data-message-id') || turnId || '';

            // New ChatGPT markup omits the legacy role. Require the complete
            // final-answer chain within this turn. Never override an explicit role.
            if (!message && turnId) {
                const body = el.closest('[data-response-body]');
                const id = body?.getAttribute('data-response-body');
                const final = el.closest('[data-chatgpt-assistant-response][data-final-response]');
                const answer = el.closest('[data-turn-response="answer"]');
                if (id && final && answer &&
                    body.closest('[data-chatgpt-assistant-response][data-final-response]') === final &&
                    final.closest('[data-turn-response="answer"]') === answer &&
                    answer.closest('[data-turn-key]') === turn) {
                    source = 'assistant';
                    messageId = id;
                }
            }

            return {
                text: el.textContent,
                messageId,
                source,
                complete: source === 'assistant' && idle && this.visible(el),
                fresh: Boolean(
                    messageId &&
                    !this.baseline.has(turnId) &&
                    !this.baseline.has(messageId)
                )
            };
        });
    }
}

class GeminiAdapter extends BrowserAdapter {
    bindingKey(path) {
        const match = path.match(/^\/(?:u\/(\d+)\/)?app\/([a-f0-9]{16})\/?$/i);
        return match ? 'wc.project.gemini.' + (match[1] || 'default') + '.' + match[2] : null;
    }

    visible(el) {
        return super.visible(el) && !el.closest('[hidden], [inert], [aria-hidden="true"]') &&
            el.checkVisibility?.({visibilityProperty: true, opacityProperty: true}) !== false;
    }

    composer() {
        const editor = this.unique('input-area-v2 rich-textarea .ql-editor[contenteditable="true"][role="textbox"]');
        if (!editor || editor.closest('[aria-disabled="true"], [aria-readonly="true"], fieldset:disabled')) {
            return null;
        }
        // An attachment or embedded chip can be present even with empty innerText.
        const area = editor.closest('input-area-v2');
        if (!area || area.querySelector('.file-preview-container, .new-file-preview-container, .ql-editor [contenteditable="false"], .ql-editor img')) {
            return null;
        }
        return editor;
    }

    sendButton() {
        const area = this.composer()?.closest('input-area-v2');
        if (!area) return null;
        const button = this.unique('[data-test-id="send-button-container"] button, button.send-button', area);
        if (!button || button.disabled || button.closest('[aria-disabled="true"]')) return null;
        // Gemini reuses the send control to stop generation.
        const label = button.getAttribute('aria-label')?.trim();
        return /^(Send( message| prompt)?|发送(消息)?|傳送(訊息)?|送信|メッセージを送信)$/i.test(label)
            ? button : null;
    }

    generating() {
        const selector = [
            'input-area-v2 .send-button.stop', 'input-area-v2 button.stop',
            'input-area-v2 button[aria-label^="Stop" i]', 'input-area-v2 button[aria-label*="停止"]',
            'input-area-v2 button[aria-label*="中止"]', 'model-response[aria-busy="true"]',
            'model-response .result-streaming'
        ].join(',');
        return Array.from(this.doc.querySelectorAll(selector)).some(el => this.visible(el));
    }

    turns() {
        return Array.from(this.doc.querySelectorAll('.conversation-container'));
    }

    snapshot() {
        this.baseline = new Set(this.turns().map(turn => turn.id).filter(Boolean));
        return this.baseline.size;
    }

    rawBlocks() {
        const idle = !this.generating();
        const turns = new Map();
        for (const turn of this.turns()) {
            if (turn.id) turns.set(turn.id, turns.has(turn.id) ? null : turn);
        }
        return Array.from(this.doc.querySelectorAll('pre code, code-block code'))
            .filter(el => !this.panel?.contains(el))
            .map(el => {
                const turn = el.closest('.conversation-container');
                const messageId = turn?.id || '';
                const model = el.closest('model-response');
                const body = el.closest('.presented-response-container message-content .markdown');
                const user = el.closest('user-query, .user-query-container');
                const excluded = el.closest('model-thoughts, thinking-overlay, [contenteditable="true"]');
                const verified = !user && !excluded && model && body && turn &&
                    turns.get(messageId) === turn &&
                    body.closest('model-response') === model &&
                    model.closest('.conversation-container') === turn;
                return {
                    text: el.textContent,
                    messageId,
                    source: user ? 'user' : verified ? 'assistant' : 'unknown',
                    complete: Boolean(verified && idle && this.visible(el)),
                    fresh: Boolean(messageId && !this.baseline.has(messageId))
                };
            });
    }
}

function createChatAdapter({hostname, pathname}, options) {
    if (hostname === 'chatgpt.com') return new ChatGPTAdapter(options);
    if (hostname === 'gemini.google.com' && /^\/(?:u\/\d+\/)?app(?:\/|$)/.test(pathname)) {
        return new GeminiAdapter(options);
    }
    return null;
}

if (typeof module !== 'undefined' && module.exports) {
    module.exports = { ChatGPTAdapter, GeminiAdapter, createChatAdapter };
}

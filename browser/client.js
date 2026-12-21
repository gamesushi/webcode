class BridgeError extends Error {
    constructor(message, code, details = null) {
        super(message);
        this.name = 'BridgeError';
        this.code = code;
        this.details = details;
    }
}

class BridgeClient {
    constructor({
        transport,
        getToken,
        getProjectId = () => null,
        getLanguage = () => 'zh',
        baseURL = 'http://127.0.0.1:8765',
        timeout = 30000
    } = {}) {
        if (typeof transport !== 'function') {
            throw new Error('Transport is required');
        }

        if (typeof getToken !== 'function') {
            throw new Error('Token provider is required');
        }

        const url = new URL(baseURL);

        if (url.protocol !== 'http:' ||
            url.hostname !== '127.0.0.1' ||
            url.username ||
            url.password ||
            url.search ||
            url.hash ||
            url.pathname !== '/') {
            throw new Error('Only loopback HTTP is allowed');
        }

        this.transport = transport;
        this.getToken = getToken;
        this.getProjectId = getProjectId;
        this.getLanguage = getLanguage;
        this.baseURL = url.origin;
        this.timeout = timeout;
        this.busy = false;
    }

    projectId() {
        const pid = this.getProjectId();
        if (pid !== null && pid !== undefined &&
            (typeof pid !== 'string' || !/^p_[a-f0-9]{32}$/.test(pid))) {
            throw new BridgeError('Invalid project binding', 'PROJECT');
        }
        return pid || null;
    }

    async request(method, path, data, timeout = this.timeout) {
        const allowed = [
            'GET /health',
            'GET /projects',
            'POST /projects/add',
            'POST /projects/remove',
            'POST /projects/rename',
            'POST /execute',
            'POST /turbo/stop',
            'POST /turbo/grant'
        ];

        if (!allowed.includes(method + ' ' + path) &&
            !(method === 'GET' && /^\/health\?project_id=p_[a-f0-9]{32}$/.test(path))) {
            throw new BridgeError(
                'Unsupported endpoint',
                'ENDPOINT'
            );
        }

        const token = this.getToken();

        if (typeof token !== 'string' || !token.trim()) {
            throw new BridgeError(
                'Token is missing',
                'TOKEN'
            );
        }

        const body = data === undefined
            ? undefined
            : JSON.stringify(data);

        if (body &&
            new TextEncoder().encode(body).length > 65536) {
            throw new BridgeError(
                'Request is too large',
                'REQUEST_SIZE'
            );
        }

        let response;

        try {
            response = await this.transport({
                method,
                url: this.baseURL + path,
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': 'Bearer ' + token
                },
                data: body,
                timeout
            });
        } catch {
            throw new BridgeError(
                method === 'GET' ? 'Cannot reach local Bridge' :
                    path === '/execute' ? 'Transport failed; execution state may be unknown' :
                    'Transport failed; change may be unconfirmed',
                'TRANSPORT'
            );
        }

        if (!response ||
            !Number.isInteger(response.status)) {
            throw new BridgeError(
                'Invalid HTTP response',
                'PROTOCOL'
            );
        }

        const status = response.status;

        // Bridge 0.4.1.0 uses 403 for both authentication and approval.
        let reason;
        if (status === 403) {
            try {
                reason = JSON.parse(response.responseText)?.error;
            } catch {
                // Fall back to a generic denial without displaying response data.
            }
        }
        if (status === 401 || reason === 'Unauthorized') {
            throw new BridgeError(
                'Invalid or expired token',
                'AUTH'
            );
        }

        if (status === 403) {
            if (reason === 'Local approval denied') {
                throw new BridgeError('Local approval denied', 'APPROVAL_DENIED');
            }
            throw new BridgeError(
                'Operation requires approval',
                'APPROVAL_REQUIRED'
            );
        }

        if (status < 200 || status >= 300) {
            throw new BridgeError(
                'HTTP error: ' + status,
                'HTTP'
            );
        }

        let result;

        try {
            result = JSON.parse(response.responseText);
        } catch {
            throw new BridgeError(
                'Invalid JSON response',
                'PROTOCOL'
            );
        }

        if (!result ||
            typeof result !== 'object' ||
            Array.isArray(result)) {
            throw new BridgeError(
                'Invalid response object',
                'PROTOCOL'
            );
        }

        return result;
    }

    async health() {
        const pid = this.projectId();
        const result = await this.request(
            'GET',
            pid ? '/health?project_id=' + pid : '/health'
        );
        if (pid && result.project_id !== pid) {
            throw new BridgeError('Project binding mismatch', 'PROJECT');
        }

        if (result.status !== 'ready' ||
            typeof result.project !== 'string' ||
            typeof result.version !== 'string') {
            throw new BridgeError(
                'Backend is not ready',
                'HEALTH'
            );
        }

        return result;
    }

    async projects() {
        const data = await this.request('GET', '/projects');
        if (!Array.isArray(data.projects) || !data.projects.every(p =>
            p && /^p_[a-f0-9]{32}$/.test(p.id) &&
            typeof p.name === 'string' && typeof p.root === 'string')) {
            throw new BridgeError('Invalid project registry', 'PROTOCOL');
        }
        return data.projects;
    }

    async addProject(name, root) {
        return this.request('POST', '/projects/add', {name, root}, 180000);
    }

    async removeProject(projectId) {
        return this.request('POST', '/projects/remove', {project_id: projectId}, 180000);
    }

    async renameProject(projectId, name) {
        return this.request('POST', '/projects/rename', {project_id: projectId, name}, 180000);
    }

    async requestReadOnlyGrant(health) {
        const pid = this.projectId();
        if (!pid || pid !== health.project_id) {
            throw new BridgeError('Grant binding changed', 'PROJECT');
        }
        const previous = health.turbo?.grant_id ?? null;
        const result = await this.request('POST', '/turbo/grant', {
            project_id: pid, instance_id: health.instance_id, grant_id: previous
        }, 120000);
        const grant = result.turbo;
        if (result.project_id !== pid || result.instance_id !== health.instance_id ||
            grant?.active !== true || grant.readme_only !== true ||
            typeof grant.grant_id !== 'string' || !/^[a-f0-9]{32}$/.test(grant.grant_id) ||
            grant.grant_id === previous || grant.used !== 0 || grant.remaining !== 20 ||
            grant.max_steps !== 20 || !Number.isInteger(grant.expires_in) ||
            grant.expires_in < 1 || grant.expires_in > 1800) {
            throw new BridgeError('Unconfirmed read-only grant', 'PROTOCOL');
        }
        return grant;
    }

    validateCommand(command) {
        if (!command ||
            command.type !== 'webagent.command' ||
            typeof command.id !== 'string' ||
            !/^[A-Za-z0-9_-]{1,80}$/.test(command.id) ||
            !Array.isArray(command.argv) ||
            command.argv.length < 1 ||
            command.argv.length > 64 ||
            !command.argv[0] ||
            !command.argv.every(x =>
                typeof x === 'string' &&
                x.length <= 16000 &&
                !x.includes('\0')
            )) {
            throw new BridgeError(
                'Invalid command',
                'COMMAND'
            );
        }
    }

    async execute(command, automatic = false, expectedProject = null, grantId = null) {
        this.validateCommand(command);

        if (typeof automatic !== 'boolean') {
            throw new BridgeError(
                'Invalid execution mode',
                'COMMAND'
            );
        }

        if (this.busy) {
            throw new BridgeError(
                'Another execution is in progress',
                'BUSY'
            );
        }

        this.busy = true;

        try {
            const pid = this.projectId();
            if (expectedProject && pid !== expectedProject) {
                throw new BridgeError('Execution binding changed', 'PROJECT');
            }
            const payload = {
                ...(pid ? {project_id: pid} : {}),
                ...(automatic && grantId ? {grant_id: grantId} : {}),
                type: 'webagent.command',
                id: command.id,
                argv: [...command.argv],
                automatic
            };

            const result = await this.request(
                'POST',
                '/execute',
                payload,
                automatic ? this.timeout : 180000
            );

            if (pid && result.project_id !== pid) {
                throw new BridgeError('Execution project mismatch', 'PROJECT');
            }
            if (result.id !== command.id) {
                throw new BridgeError(
                    'Response ID mismatch',
                    'PROTOCOL'
                );
            }

            if (result.error) {
                throw new BridgeError(
                    'Backend rejected or failed the command',
                    'EXECUTION',
                    result
                );
            }

            if (!Number.isInteger(result.exit_code) ||
                typeof result.stdout !== 'string' ||
                typeof result.stderr !== 'string') {
                throw new BridgeError(
                    'Invalid execution result',
                    'PROTOCOL'
                );
            }

            if (result.truncated) {
                throw new BridgeError(
                    'Execution output was truncated',
                    'TRUNCATED',
                    result
                );
            }

            return result;

        } finally {
            this.busy = false;
        }
    }

    async executeAutomatic(command, expectedProject = null, grantId = null) {
        return this.execute(command, true, expectedProject, grantId);
    }

    async stopTurbo(expectedProject = null, grantId = null) {
        const pid = this.projectId();
        if (expectedProject && pid !== expectedProject) {
            throw new BridgeError('Stop binding changed', 'PROJECT');
        }
        const result = await this.request(
            'POST',
            '/turbo/stop',
            pid ? {project_id: pid, ...(grantId ? {grant_id: grantId} : {})} : {}
        );
        if (pid && result.project_id !== pid) {
            throw new BridgeError('Stop project mismatch', 'PROJECT');
        }
        return result;
    }

    formatResult(result) {
        const prefixes = typeof resultPrefixes === 'undefined' ? require('./i18n.js').resultPrefixes : resultPrefixes;
        return [
            prefixes[this.getLanguage()] || prefixes.en,
            JSON.stringify(result, null, 2)
        ].join('\n');
    }
}

function createGMTransport(requestFunction) {
    if (typeof requestFunction !== 'function') {
        throw new Error('GM_xmlhttpRequest is required');
    }

    return options => new Promise((resolve, reject) => {
        requestFunction({
            ...options,
            onload: response => resolve(response),
            onerror: () => reject(new Error('Network error')),
            ontimeout: () => reject(new Error('Timeout')),
            onabort: () => reject(new Error('Aborted'))
        });
    });
}

if (typeof module !== 'undefined' && module.exports) {
    module.exports = {
        BridgeClient,
        BridgeError,
        createGMTransport
    };
}

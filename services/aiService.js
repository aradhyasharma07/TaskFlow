// ==============================================================================
// Phase 8: Express -> FastAPI AI Microservice Client
// File: services/aiService.js
//
// SECURITY & RELIABILITY:
//   - Uses AI_SERVICE_URL and AI_SERVICE_API_KEY from environment variables.
//   - Enforces request timeouts via AbortController.
//   - Validates AI microservice responses; throws clean 502/503 on failure.
//   - Never sends JWTs, passwords, OTPs, or personal user info to AI service.
// ==============================================================================

function getAiServiceConfig() {
    const baseUrl = (process.env.AI_SERVICE_URL || 'http://127.0.0.1:8000').trim().replace(/\/$/, '');
    const apiKey = (process.env.AI_SERVICE_API_KEY || '').trim();
    const timeoutMs = Number(process.env.AI_SERVICE_TIMEOUT_MS) || 5000;
    return { baseUrl, apiKey, timeoutMs };
}

async function callAiEndpoint(path, method = 'GET', body = null) {
    const { baseUrl, apiKey, timeoutMs } = getAiServiceConfig();
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
        const headers = {};
        if (apiKey) headers['X-API-Key'] = apiKey;
        if (body !== null) headers['Content-Type'] = 'application/json';

        const response = await fetch(`${baseUrl}${path}`, {
            method,
            headers,
            ...(body !== null ? { body: JSON.stringify(body) } : {}),
            signal: controller.signal
        });

        let data = null;
        try {
            data = await response.json();
        } catch {
            const err = new Error('AI service returned an invalid non-JSON response.');
            err.statusCode = 502;
            throw err;
        }

        if (!response.ok) {
            const err = new Error(
                (data && data.detail) || `AI service error (${response.status})`
            );
            err.statusCode = response.status >= 500 ? 502 : response.status;
            throw err;
        }

        return data;
    } catch (error) {
        if (error.name === 'AbortError') {
            const err = new Error('AI study planner request timed out. Please try again.');
            err.statusCode = 504;
            throw err;
        }
        if (error.statusCode) {
            throw error;
        }
        const err = new Error('AI study planner service is currently unavailable.');
        err.statusCode = 503;
        throw err;
    } finally {
        clearTimeout(timer);
    }
}

async function fetchAiModelInfo() {
    const info = await callAiEndpoint('/model-info', 'GET');
    if (!info || !info.model_version) {
        const err = new Error('AI service returned invalid model metadata.');
        err.statusCode = 502;
        throw err;
    }
    return info;
}

async function requestAiStudyPlan(payload) {
    const data = await callAiEndpoint('/generate-plan', 'POST', payload);
    if (
        !data ||
        typeof data.model_version !== 'string' ||
        !['heuristic', 'ml-assisted'].includes(data.mode) ||
        !Array.isArray(data.schedule) ||
        !Array.isArray(data.ranked_tasks)
    ) {
        const err = new Error('AI service returned a malformed study plan response.');
        err.statusCode = 502;
        throw err;
    }
    return data;
}

module.exports = {
    getAiServiceConfig,
    fetchAiModelInfo,
    requestAiStudyPlan
};

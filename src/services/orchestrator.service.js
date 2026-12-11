'use strict';

const crypto = require('crypto');

const REQUEST_TIMEOUT_MS = 15000;

async function postJson(url, body, serviceName) {
    let response;

    try {
        response = await fetch(url, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify(body),
            signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS)
        });
    } catch (error) {
        if (error.name === 'TimeoutError' || error.name === 'AbortError') {
            const timeoutError = new Error(`Tiempo de espera agotado al llamar a ${serviceName}`);
            timeoutError.statusCode = 504;
            throw timeoutError;
        }

        const gatewayError = new Error(`No se pudo conectar con ${serviceName}: ${error.message}`);
        gatewayError.statusCode = 502;
        throw gatewayError;
    }

    if (!response.ok) {
        const errorText = await response.text();
        const gatewayError = new Error(`Error desde ${serviceName} (${response.status}): ${errorText}`);
        gatewayError.statusCode = 502;
        throw gatewayError;
    }

    return await response.json();
}

async function executeFlow() {
    const acquisitionUrl = process.env.ACQUISITION_URL;
    const predictionUrl = process.env.PREDICTION_URL;

    if (!acquisitionUrl || !predictionUrl) {
        throw new Error('Faltan las variables de entorno ACQUISITION_URL o PREDICTION_URL');
    }

    const correlationId = crypto.randomUUID();

    // 1. Llamar a acquisition-service para obtener y guardar las 7 features
    const acquisitionData = await postJson(acquisitionUrl, {}, 'acquisition-service');

    if (!acquisitionData.dataId || !Array.isArray(acquisitionData.features)) {
        const invalidError = new Error('Respuesta inválida de acquisition-service');
        invalidError.statusCode = 502;
        throw invalidError;
    }

    // 2. Enviar las features y metadatos a prediction-service
    const predictionPayload = {
        features: acquisitionData.features,
        meta: {
            dataId: acquisitionData.dataId,
            source: 'orchestrator',
            correlationId: correlationId
        }
    };

    const predictionData = await postJson(predictionUrl, predictionPayload, 'prediction-service');

    if (!predictionData.predictionId || predictionData.prediction === undefined) {
        const invalidError = new Error('Respuesta inválida de prediction-service');
        invalidError.statusCode = 502;
        throw invalidError;
    }

    // 3. Devolver la respuesta compacta definida en el contrato
    return {
        dataId: acquisitionData.dataId,
        predictionId: predictionData.predictionId,
        prediction: predictionData.prediction,
        timestamp: predictionData.timestamp || new Date().toISOString()
    };
}

module.exports = {
    executeFlow
};
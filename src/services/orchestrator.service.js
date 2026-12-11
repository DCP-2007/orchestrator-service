'use strict';

async function executeFlow() {
    const error = new Error('Orquestador pendiente de implementar');
    error.code = 'NOT_IMPLEMENTED';
    throw error;
}

module.exports = {
    executeFlow
};
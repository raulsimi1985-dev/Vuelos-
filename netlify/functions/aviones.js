// Netlify: reutiliza el mismo servidor de api/aviones.js
const handler = require('../../api/aviones.js');
exports.handler = async (event) => {
  let status = 200, headers = {}, body = '';
  const res = {
    setHeader: (k, v) => { headers[k] = v; },
    status(c) { status = c; return this; },
    json(o) { headers['Content-Type'] = 'application/json'; body = JSON.stringify(o); return this; }
  };
  await handler({ query: event.queryStringParameters || {} }, res);
  return { statusCode: status, headers, body };
};

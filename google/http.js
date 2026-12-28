/**
 * A small replacement for the parts of the deprecated `request` module that
 * these nodes use, built on fetch. The callback is (err, response, body).
 */
/* jshint node: true, strict: global */
/* global fetch */
"use strict";

// Encode like `request` did: undefined is left out, arrays and objects use [] keys
function encode(params) {
    const escape = value => encodeURIComponent(value)
        .replace(/[!'()*]/g, c => "%" + c.charCodeAt(0).toString(16).toUpperCase());
    const pairs = [];
    const add = (key, value) => {
        if (value === undefined) { return; }
        if (value instanceof Date) { value = value.toISOString(); }
        if (value !== null && typeof value === "object") {
            Object.keys(value).forEach(k => add(key + "[" + k + "]", value[k]));
            return;
        }
        pairs.push(escape(key) + "=" + escape(value === null ? "" : value));
    };
    Object.keys(params || {}).forEach(key => add(key, params[key]));
    return pairs.join("&");
}

function request(options, callback) {
    let url = options.url;
    const query = encode(options.qs);
    if (query) { url += (url.includes("?") ? "&" : "?") + query; }

    const init = { method: options.method || "GET", headers: {} };
    if (options.json) { init.headers.accept = "application/json"; }
    if (options.auth && options.auth.bearer) {
        init.headers.authorization = "Bearer " + options.auth.bearer;
    }
    if (options.form) {
        init.headers["content-type"] = "application/x-www-form-urlencoded";
        init.body = encode(options.form);
    } else if (options.body !== undefined) {
        init.headers["content-type"] = "application/json";
        init.body = JSON.stringify(options.body);
    }

    // the callback runs outside the promise chain, so that an error thrown in it is not swallowed
    fetch(url, init)
        .then(response => response.text().then(text => {
            let body = text;
            if (options.json) {
                try { body = text ? JSON.parse(text) : undefined; }
                catch (e) { body = text; }
            }
            process.nextTick(callback, null, { statusCode: response.status, body: body }, body);
        }))
        // fetch puts the network error, with its code, in err.cause
        .catch(err => process.nextTick(callback, err.cause || err));
}

request.get = (options, callback) => request(Object.assign({}, options, { method: "GET" }), callback);
request.post = (options, callback) => request(Object.assign({}, options, { method: "POST" }), callback);

module.exports = request;

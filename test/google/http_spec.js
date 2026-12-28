var assert = require("assert");
var nock = require("nock");
var request = require("../../google/http.js");

describe('google http helper', function() {
    var api = "https://www.googleapis.com";

    afterEach(function() { nock.cleanAll(); });

    it('encodes a query the way the nodes expect', function(done) {
        var scope = nock(api)
            .get("/x?z=1&q=a%20b%26c%27&n=0&nl=&arr%5B0%5D=a&arr%5B1%5D=b&when=2026-01-02T03%3A04%3A05.000Z")
            .reply(200, "ok");
        var qs = {q:"a b&c'", n:0, nl:null, skipped:undefined, arr:["a", "b"], when:new Date("2026-01-02T03:04:05Z")};
        request.get({url:api + "/x?z=1", qs:qs}, function(err, response, body) {
            assert.ifError(err);
            assert.strictEqual(body, "ok");
            assert.ok(scope.isDone());
            done();
        });
    });

    it('sends a bearer token and a JSON body, and parses the reply', function(done) {
        nock(api, {reqheaders:{authorization:"Bearer T"}})
            .post("/x", {summary:"s"})
            .reply(404, {error:"missing"});
        request({url:api + "/x", method:"POST", json:true, auth:{bearer:"T"}, body:{summary:"s"}}, function(err, response, body) {
            assert.ifError(err);
            assert.strictEqual(response.statusCode, 404);
            assert.deepStrictEqual(body, {error:"missing"});
            done();
        });
    });

    it('sends a form', function(done) {
        nock(api).post("/token", "grant_type=refresh_token&code=a%2Fb").reply(200, {});
        request.post({url:api + "/token", json:true, form:{grant_type:"refresh_token", code:"a/b"}}, function(err) {
            done(err);
        });
    });

    it('passes on a network error with its code', function(done) {
        nock(api).get("/x").replyWithError(Object.assign(new Error("refused"), {code:"ECONNREFUSED"}));
        request.get({url:api + "/x"}, function(err) {
            assert.strictEqual(err.code, "ECONNREFUSED");
            done();
        });
    });
});

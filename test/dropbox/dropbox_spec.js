/**
 * Copyright 2014 IBM Corp.
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 * http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 **/

var assert = require("assert");
var path = require("path");
var sinon = require("sinon");
var dropboxNode = require("../../dropbox/dropbox.js");
var helper = require("node-red-node-test-helper");

// The real Dropbox SDK is used, with fetch faked so that nothing is sent to Dropbox
describe('dropbox nodes', function() {
    var requests, replies, clock;
    var config = {id:"conf", type:"dropbox-config"};
    var credentials = {conf:{clientid:"FADE", refreshtoken:"BEEF"}};
    var never = new Promise(function() {});

    function json(body, status) {
        return new Response(JSON.stringify(body), {status: status || 200});
    }
    function file(name) { return {".tag":"file", name:name, path_display:"/" + name, server_modified:"2026-01-01T00:00:00Z"}; }
    function deleted(name) { return {".tag":"deleted", name:name, path_display:"/" + name}; }
    function listing(entries, cursor, more) { return json({entries:entries, cursor:cursor, has_more:!!more}); }

    // Queue the replies for an endpoint, such as "files/list_folder"
    function reply(endpoint) {
        replies[endpoint] = [].slice.call(arguments, 1);
    }

    beforeEach(function(done) {
        requests = [];
        replies = {};
        sinon.stub(global, "fetch").callsFake(function(url, options) {
            var endpoint = new URL(url).pathname.replace(/^\/(2\/)?/, "");
            if (endpoint === "oauth2/token") {
                return Promise.resolve(json({access_token:"token", expires_in:14400}));
            }
            requests.push({endpoint:endpoint, headers:options.headers, body:options.body});
            var queue = replies[endpoint] || [];
            // with nothing queued, leave the request open, as a long poll would be
            return queue.length ? Promise.resolve(queue.shift()) : never;
        });
        helper.startServer(done);
    });

    afterEach(async function() {
        await helper.unload();
        if (clock) { clock.restore(); clock = undefined; }
        sinon.restore();
        await new Promise(function(resolve) { helper.stopServer(resolve); });
    });

    async function settle() {
        for (var i = 0; i < 50; i++) { await new Promise(function(resolve) { setImmediate(resolve); }); }
    }

    async function load(type, props, creds) {
        await helper.load(dropboxNode, [
            config,
            Object.assign({id:"n", type:type, dropbox:"conf", wires:[["out"]]}, props),
            {id:"out", type:"helper"}
        ], creds || credentials);
        var node = helper.getNode("n");
        var received = [];
        var errors = [];
        helper.getNode("out").on("input", function(msg) { received.push(msg); });
        node.on("call:error", function(call) { errors.push({text:String(call.firstArg), msg:call.args[1]}); });
        await settle();
        return {
            node: node,
            received: received,
            errors: errors,
            send: async function(msg) { node.receive(msg); await settle(); }
        };
    }

    function sent(endpoint) {
        return requests.filter(function(r) { return r.endpoint === endpoint; });
    }

    ["dropbox in", "dropbox", "dropbox out"].forEach(function(type) {
        it(type + " does nothing without a refresh token", async function() {
            var run = await load(type, {}, {conf:{}});
            assert.ok(run.node.warn.called);
            assert.strictEqual(requests.length, 0);
        });
    });

    describe("watch node", function() {
        // The node lists the folder, reads on to the end, then long polls until something changes
        function changes(entries, existing) {
            reply("files/list_folder", listing(existing || [], "A"));
            reply("files/list_folder/continue", listing([], "B"), listing(entries, "C"));
            reply("files/list_folder/longpoll", json({changes:true}));
        }

        async function watch(entries, props) {
            changes(entries);
            return (await load("dropbox in", props)).received;
        }

        it("reports a new file", async function() {
            var received = await watch([file("foo.txt")]);
            assert.strictEqual(received.length, 1);
            assert.strictEqual(received[0].payload, "/foo.txt");
            assert.strictEqual(received[0].file, "foo.txt");
            assert.strictEqual(received[0].event, "add");
        });

        it("reports a deleted file", async function() {
            var received = await watch([deleted("foo.txt")]);
            assert.strictEqual(received[0].event, "delete");
        });

        it("reports a change to a file it has already seen", async function() {
            reply("files/list_folder", listing([], "A"));
            reply("files/list_folder/continue", listing([file("foo.txt")], "B"), listing([file("foo.txt")], "C"));
            reply("files/list_folder/longpoll", json({changes:true}));
            var received = (await load("dropbox in")).received;
            assert.deepStrictEqual(received.map(function(m) { return m.event; }), ["change"]);
        });

        it("reads every page of changes", async function() {
            reply("files/list_folder", listing([], "A"));
            reply("files/list_folder/continue", listing([], "B"),
                listing([file("one")], "C", true), listing([file("two")], "D"));
            reply("files/list_folder/longpoll", json({changes:true}));
            var received = (await load("dropbox in")).received;
            assert.deepStrictEqual(received.map(function(m) { return m.file; }), ["one", "two"]);
            assert.strictEqual(sent("files/list_folder/longpoll")[1].body, '{"cursor":"D"}');
        });

        it("does not report existing files, however many pages they fill", async function() {
            reply("files/list_folder", listing([file("one")], "A", true));
            reply("files/list_folder/continue", listing([file("two")], "B", true), listing([file("three")], "C"),
                listing([file("one"), file("two"), file("three")], "D"));
            reply("files/list_folder/longpoll", json({changes:true}));
            var received = (await load("dropbox in")).received;
            assert.deepStrictEqual(received.map(function(m) { return m.event; }), ["change", "change", "change"]);
        });

        it("only reports files that match the pattern", async function() {
            var received = await watch([file("foo.bak"), file("foo.txt")], {filepattern:"**/*.txt"});
            assert.deepStrictEqual(received.map(function(m) { return m.file; }), ["foo.txt"]);
        });

        it("reports nothing when there are no changes", async function() {
            reply("files/list_folder", listing([], "A"));
            reply("files/list_folder/continue", listing([], "B"));
            reply("files/list_folder/longpoll", json({changes:false}));
            var received = (await load("dropbox in")).received;
            assert.strictEqual(received.length, 0);
            assert.strictEqual(sent("files/list_folder/longpoll").length, 2);
        });

        it("tries again 15 seconds after failing to start", async function() {
            clock = sinon.useFakeTimers({toFake:["setTimeout", "clearTimeout"]});
            reply("files/list_folder", json({error:{".tag":"other"}}, 409));
            await load("dropbox in");
            clock.tick(14999);
            await settle();
            assert.strictEqual(sent("files/list_folder").length, 1);
            clock.tick(1);
            await settle();
            assert.strictEqual(sent("files/list_folder").length, 2);
        });

        it("lists the folder again if Dropbox resets the cursor", async function() {
            reply("files/list_folder", listing([], "A"));
            reply("files/list_folder/continue", listing([], "B"));
            reply("files/list_folder/longpoll", json({error_summary:"reset/", error:{".tag":"reset"}}, 409));
            await load("dropbox in");
            assert.strictEqual(sent("files/list_folder").length, 2);
        });

        // how a poll or the read that follows it can fail
        [["a network error while polling", "files/list_folder/longpoll"],
            ["a network error while reading changes", "files/list_folder/continue"]
        ].forEach(function(test) {
            it("carries on after " + test[0], async function() {
                clock = sinon.useFakeTimers({toFake:["setTimeout", "clearTimeout"]});
                reply("files/list_folder", listing([], "A"));
                reply("files/list_folder/continue", listing([], "B"));
                reply("files/list_folder/longpoll", json({changes:true}));
                var failure = Promise.reject(new TypeError("fetch failed"));
                failure.catch(function() {});
                if (test[1] === "files/list_folder/continue") {
                    replies[test[1]].push(failure);
                } else {
                    reply(test[1], failure);
                }
                await load("dropbox in");
                var before = sent("files/list_folder/longpoll").length;
                clock.tick(15000);
                await settle();
                assert.strictEqual(sent("files/list_folder/longpoll").length, before + 1);
            });
        });

        it("reports a change to a file that was there at startup", async function() {
            changes([file("foo.txt")], [file("foo.txt")]);
            var received = (await load("dropbox in")).received;
            assert.strictEqual(received[0].event, "change");
        });

        it("waits as long as Dropbox asks before polling again", async function() {
            clock = sinon.useFakeTimers({toFake:["setTimeout", "clearTimeout"]});
            reply("files/list_folder", listing([], "A"));
            reply("files/list_folder/continue", listing([], "B"));
            reply("files/list_folder/longpoll", json({changes:false, backoff:60}));
            await load("dropbox in");
            clock.tick(59999);
            await settle();
            assert.strictEqual(sent("files/list_folder/longpoll").length, 1);
            clock.tick(1);
            await settle();
            assert.strictEqual(sent("files/list_folder/longpoll").length, 2);
        });
    });

    describe("query node", function() {
        function download(content) {
            reply("files/download", new Response(content, {headers:{"dropbox-api-result":'{"name":"foo.txt"}'}}));
        }

        it("downloads the file named in the msg", async function() {
            download("ABCD\n");
            var run = await load("dropbox");
            await run.send({filename:"foo.txt"});
            assert.strictEqual(run.received[0].filename, "/foo.txt");
            assert.deepStrictEqual(JSON.parse(sent("files/download")[0].headers["Dropbox-API-Arg"]), {path:"/foo.txt"});
        });

        it("sends a text file as a string", async function() {
            download("ABCD\n");
            var run = await load("dropbox", {filename:"foo.txt"});
            await run.send({});
            assert.strictEqual(run.received[0].payload, "ABCD\n");
        });

        it("sends a binary file as a Buffer", async function() {
            download(Buffer.from([0xff, 0xd8, 0xff, 0x00]));
            var run = await load("dropbox", {filename:"foo.jpg"});
            await run.send({});
            assert.deepStrictEqual(run.received[0].payload, Buffer.from([0xff, 0xd8, 0xff, 0x00]));
        });

        it("reports a failed download with the msg", async function() {
            reply("files/download", json({error_summary:"path/not_found"}, 409));
            var run = await load("dropbox");
            var msg = {filename:"foo.txt"};
            await run.send(msg);
            assert.strictEqual(run.errors.length, 1);
            assert.strictEqual(run.errors[0].msg, msg);
            assert.strictEqual(run.received.length, 0);
        });

        it("reports an empty filename", async function() {
            var run = await load("dropbox");
            await run.send({filename:""});
            assert.match(run.errors[0].text, /no-filename/);
            assert.strictEqual(requests.length, 0);
        });

        it("reports a missing filename", async function() {
            var run = await load("dropbox");
            await run.send({});
            assert.match(run.errors[0].text, /no-filename/);
        });
    });

    describe("out node", function() {
        function uploaded() {
            var request = sent("files/upload")[0];
            return {arg:JSON.parse(request.headers["Dropbox-API-Arg"]), content:Buffer.from(request.body)};
        }

        it("uploads msg.payload, replacing any existing file", async function() {
            reply("files/upload", json({name:"foo.txt"}));
            var run = await load("dropbox out");
            await run.send({filename:"foo.txt", payload:"ABCD\n"});
            assert.strictEqual(uploaded().arg.path, "/foo.txt");
            assert.strictEqual(uploaded().arg.mode[".tag"], "overwrite");
            assert.strictEqual(uploaded().content.toString(), "ABCD\n");
            assert.strictEqual(run.errors.length, 0);
        });

        it("uploads a local file under its own name", async function() {
            reply("files/upload", json({name:path.basename(__filename)}));
            var run = await load("dropbox out");
            await run.send({localFilename:__filename});
            await new Promise(function(resolve) { setTimeout(resolve, 50); });
            assert.strictEqual(uploaded().arg.path, "/dropbox_spec.js");
            assert.ok(uploaded().content.includes("QUIRK"));
        });

        it("reports a local file that cannot be read", async function() {
            var run = await load("dropbox out");
            await run.send({localFilename:path.join(__dirname, "missing")});
            await new Promise(function(resolve) { setTimeout(resolve, 50); });
            assert.match(run.errors[0].text, /ENOENT/);
            assert.strictEqual(requests.length, 0);
        });

        it("reports a failed upload with the msg", async function() {
            reply("files/upload", json({error_summary:"path/conflict"}, 409));
            var run = await load("dropbox out");
            var msg = {filename:"foo.txt", payload:"x"};
            await run.send(msg);
            assert.strictEqual(run.errors[0].msg, msg);
        });

        it("reports a missing filename", async function() {
            var run = await load("dropbox out");
            await run.send({payload:"x"});
            assert.match(run.errors[0].text, /no-filename/);
            assert.strictEqual(requests.length, 0);
        });
    });
});

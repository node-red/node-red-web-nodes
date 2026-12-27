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

var should = require("should");
var weatherNode = require("../../openweathermap/weather.js");
var helper = require("node-red-node-test-helper");
var sinon = require("sinon");
var http = require("http");
var realFetch = global.fetch;

describe('weather nodes', function() {

    var weatherDataTest = function(weatherdata, locationdata, timedata) {
        timedata.toUTCString().should.be.exactly("Wed, 08 Oct 2014 14:00:48 GMT");
        weatherdata.should.have.property("detail", "scattered clouds");
        weatherdata.should.have.property("tempk", 290.12);
        weatherdata.should.have.property("humidity", 63);
        weatherdata.should.have.property("maxtemp", 291.15);
        weatherdata.should.have.property("mintemp", 289.15);
        weatherdata.should.have.property("windspeed", 8.7);
        weatherdata.should.have.property("winddirection", 220);
        weatherdata.should.have.property("location", "London");
        weatherdata.should.have.property("sunrise", 1412748812);
        weatherdata.should.have.property("sunset", 1412788938);
        weatherdata.should.have.property("clouds", 40);
        locationdata.should.have.property("lon", -0.13);
        locationdata.should.have.property("lat", 51.51);
        locationdata.should.have.property("city", "London");
        locationdata.should.have.property("country", "GB");
    };

    beforeEach(function(done) {
        var weather = {"coord":{"lon":-0.13,"lat":51.51},"sys":{"type":1,"id":5091,"message":0.0434,"country":"GB","sunrise":1412748812,"sunset":1412788938},"weather":[{"id":802,"main":"Clouds","description":"scattered clouds","icon":"03d"}],"base":"cmc stations","main":{"temp":290.12,"pressure":994,"humidity":63,"temp_min":289.15,"temp_max":291.15},"wind":{"speed":8.7,"deg":220,"var_beg":190,"var_end":250},"clouds":{"all":40},"dt":1412776848,"id":2643743,"name":"London","cod":200};
        var responses = {
            "https://api.openweathermap.org/data/2.5/weather?lang=en&q=london,england&APPID=12345": weather,
            "https://api.openweathermap.org/data/2.5/weather?lang=en&lat=51.51&lon=-0.13&APPID=12345": weather,
            "https://api.openweathermap.org/data/2.5/weather?lang=en&q=fail,fail&APPID=12345": {message:"Error: Not found city"}
        };
        sinon.stub(global, "fetch").callsFake(function(url) {
            if (!Object.prototype.hasOwnProperty.call(responses, url)) {
                return Promise.reject(new Error("Unexpected URL: " + url));
            }
            return Promise.resolve(new Response(JSON.stringify(responses[url])));
        });
        helper.startServer(done);
    });

    afterEach(function(done) {
        global.fetch.restore();
        try {
            // TODO @Raminios => Ensure that each test is completely standalone and doesn't rely on execution order so that nock reset could be enabled
            helper.unload();
            helper.stopServer(done);
        } catch (e) {
            var errorMessage = "" + e;
            errorMessage.should.be.exactly("Error: Not running");
            done();
        }
    });

    describe('input node', function() {
        {
            var scope;
            it('should fetch weather on input', function(done) {
                helper.load(weatherNode,
                    [{id:"weather", type:"openweathermap in", city:"london", country:"england", wires:[["output"]]},
                        {id:"output", type:"helper"}],
                    function() {
                        var node = helper.getNode("weather");
                        node.credentials = {apikey:"12345"};
                        helper.getNode("output").on("input", function(msg) {
                            weatherDataTest(msg.payload, msg.location, msg.time);
                            done();
                        });
                        node.receive({});
                    });
            });
            // TO BE FIXED
            // it('should output the new data when a change is detected in its received data', function(done) {
            //     helper.load(weatherNode,
            //                 [{id:"weatherNode1", type:"openweathermap in", wires:[["n3"]]},
            //                 {id:"n1", type:"helper", wires:[["weatherNode1"]]},
            //                 {id:"n3", type:"helper"}],
            //                 function() {
            //         //the easiest way to trigger the input node was to use a second helper node
            //         //with an input into it. This allows new data to be triggered without having to
            //         //wait for the ping timer.
            //         var n1 = helper.getNode("n1");
            //         var weatherNode1 = helper.getNode("weatherNode1");
            //         var n3 = helper.getNode("n3");
            //         var changeTime = false;
            //         weatherNode1.should.have.property('id', 'weatherNode1');
            //         //This code forces the node to receive different weather info. In reality this will only happen when a different weather is returned from the same URL in the API.
            //         n3.on('input', function(msg) {
            //             var weatherdata = msg.payload;
            //             var locationdata = msg.location;
            //             var timedata = msg.time;
            //             //Ensuring that two different outputs are received in N3 before finishing.
            //             if (changeTime === false){
            //                 weatherdata.should.have.property("weather", "Clouds");
            //                 changeTime = true;
            //             } else if (changeTime === true){
            //                 weatherdata.should.have.property("weather", "Different");
            //                 done();
            //             }
            //             weatherDataTest(weatherdata, locationdata, timedata);
            //         });
            //         n1.send({location:{city:"london", country:"england"}});
            //         n1.send({location:{city:"test", country:"test"}});
            //     });
            // });

            // it('should refuse to output data when no change is detected', function(done) {
            //     helper.load(weatherNode,
            //                 [{id:"weatherNode1", type:"openweathermap in", city:"london", country:"england", wires:[["n3"]]},
            //                 {id:"n1", type:"helper", wires:[["weatherNode1"]]},
            //                 {id:"n3", type:"helper"}],
            //                 function() {
            //         var n1 = helper.getNode("n1");
            //         var weatherNode1 = helper.getNode("weatherNode1");
            //         var n3 = helper.getNode("n3");
            //         var calledAlready = false;
            //         weatherNode1.should.have.property('id', 'weatherNode1');
            //         n3.on('input', function(msg) {
            //             //this input function will only be run once. If it is run more than once it means the node has output when it shouldn't and will error.
            //             try {
            //                 calledAlready.should.be.false;
            //             } catch (err) {
            //                 done(new Error("The weather input node is outputting unchanged weather data."));
            //             }
            //             //this ensures that the input function is only called once
            //             calledAlready = true;
            //             var weatherdata = msg.payload;
            //             var locationdata = msg.location;
            //             var timedata = msg.time;
            //             weatherDataTest(weatherdata, locationdata, timedata);
            //             done();
            //         });
            //         //the node autotriggers for the first send, these triggers should all be ignored.
            //         n1.send({});
            //         n1.send({});
            //         n1.send({});
            //         n1.send({});
            //         n1.send({});
            //     });
            // });
        }
    });

    describe('query node and polling function', function() {
        var scope;
        //all local fails, no nock required.
        it('should refuse and node.error when the input payload has an invalid lat value', function(done) {
            helper.load(weatherNode,
                [{id:"n1", type:"helper", wires:[["weatherNode1"]]},
                    {id:"weatherNode1", type:"openweathermap", wires:[["n3"]]},
                    {id:"n3", type:"helper"}],
                function() {
                    var n1 = helper.getNode("n1");
                    var weatherNode1 = helper.getNode("weatherNode1");
                    var n3 = helper.getNode("n3");
                    weatherNode1.error.restore();
                    var stub = sinon.stub(weatherNode1, 'error').callsFake(function(msg) {
                        msg.should.equal("weather.error.invalid-lat");
                        stub.restore();
                        done();
                    });
                    weatherNode1.should.have.property('id', 'weatherNode1');
                    n1.send({location:{lat: "fail", lon: "55"}});
                });
        });

        it('should refuse and node.error when the input payload has an invalid lon value', function(done) {
            helper.load(weatherNode,
                [{id:"n1", type:"helper", wires:[["weatherNode1"]]},
                    {id:"weatherNode1", type:"openweathermap", wires:[["n3"]]},
                    {id:"n3", type:"helper"}],
                function() {
                    var n1 = helper.getNode("n1");
                    var weatherNode1 = helper.getNode("weatherNode1");
                    var n3 = helper.getNode("n3");
                    weatherNode1.error.restore();
                    var stub = sinon.stub(weatherNode1, 'error').callsFake(function(msg) {
                        msg.should.equal("weather.error.invalid-lon");
                        stub.restore();
                        done();
                    });
                    weatherNode1.should.have.property('id', 'weatherNode1');
                    n1.send({location:{lat: "55", lon: "fail"}});
                });
        });

        {

            it('should fail if no APPID is supplied', function(done) {
                helper.load(weatherNode,
                    [{id:"n1", type:"helper", wires:[["weatherNode1"]]},
                        {id:"weatherNode1", type:"openweathermap", city: "london", country: "england", wires:[["n3"]]},
                        {id:"n3", type:"helper"}],
                    function() {
                        var n1 = helper.getNode("n1");
                        var weatherNode1 = helper.getNode("weatherNode1");
                        //weatherNode1.credentials = {apikey:"12345"}; <- this is the test
                        var n3 = helper.getNode("n3");
                        weatherNode1.error.restore();
                        var stub = sinon.stub(weatherNode1, 'error').callsFake(function(msg) {
                            msg.should.equal("weather.error.no-api-key");
                            stub.restore();
                            done();
                        });
                        weatherNode1.should.have.property('id', 'weatherNode1');
                        n1.send({});
                    });

            });

            it('should fetch city/country data based on node properties', function(done) {
                helper.load(weatherNode,
                    [{id:"n1", type:"helper", wires:[["weatherNode1"]]},
                        {id:"weatherNode1", type:"openweathermap", city: "london", country: "england", wires:[["n3"]]},
                        {id:"n3", type:"helper"}],
                    function() {
                        var n1 = helper.getNode("n1");
                        var weatherNode1 = helper.getNode("weatherNode1");
                        weatherNode1.credentials = {apikey:"12345"};
                        var n3 = helper.getNode("n3");
                        weatherNode1.should.have.property('id', 'weatherNode1');
                        n3.on('input', function(msg) {
                            var weatherdata = msg.payload;
                            var locationdata = msg.location;
                            var timedata = msg.time;
                            weatherDataTest(weatherdata, locationdata, timedata);
                            done();
                        });
                        n1.send({});
                    });

            });

            it('should fetch coordinate data based on node properties', function(done) {
                helper.load(weatherNode,
                    [{id:"n1", type:"helper", wires:[["weatherNode1"]]},
                        {id:"weatherNode1", type:"openweathermap", lon:"-0.13", lat:"51.51", city:"", country:"", wires:[["n3"]]},
                        {id:"n3", type:"helper"}],
                    function() {
                        var n1 = helper.getNode("n1");
                        var weatherNode1 = helper.getNode("weatherNode1");
                        var n3 = helper.getNode("n3");
                        weatherNode1.credentials = {apikey:"12345"};
                        weatherNode1.should.have.property('id', 'weatherNode1');
                        n3.on('input', function(msg) {
                            var weatherdata = msg.payload;
                            var locationdata = msg.location;
                            var timedata = msg.time;
                            weatherDataTest(weatherdata, locationdata, timedata);
                            done();
                        });
                        n1.send({});
                    });
            });

            it('should fetch coordinate data based on payload lat/lon', function(done) {
                helper.load(weatherNode,
                    [{id:"n1", type:"helper", wires:[["weatherNode1"]]},
                        {id:"weatherNode1", type:"openweathermap", wires:[["n3"]]},
                        {id:"n3", type:"helper"}],
                    function() {
                        var n1 = helper.getNode("n1");
                        var weatherNode1 = helper.getNode("weatherNode1");
                        var n3 = helper.getNode("n3");
                        weatherNode1.credentials = {apikey:"12345"};
                        weatherNode1.should.have.property('id', 'weatherNode1');
                        n3.on('input', function(msg) {
                            var weatherdata = msg.payload;
                            var locationdata = msg.location;
                            var timedata = msg.time;
                            weatherDataTest(weatherdata, locationdata, timedata);
                            done();
                        });
                        n1.send({location:{lon:"-0.13", lat:"51.51"}});
                    });
            });

            it('should fetch coordinate data based on payload city/country', function(done) {
                helper.load(weatherNode,
                    [{id:"n1", type:"helper", wires:[["weatherNode1"]]},
                        {id:"weatherNode1", type:"openweathermap", wires:[["n3"]]},
                        {id:"n3", type:"helper"}],
                    function() {

                        var n1 = helper.getNode("n1");
                        var weatherNode1 = helper.getNode("weatherNode1");
                        var n3 = helper.getNode("n3");
                        weatherNode1.credentials = {apikey:"12345"};
                        weatherNode1.should.have.property('id', 'weatherNode1');
                        n3.on('input', function(msg) {
                            var weatherdata = msg.payload;
                            var locationdata = msg.location;
                            var timedata = msg.time;
                            weatherDataTest(weatherdata, locationdata, timedata);
                            done();
                        });

                        n1.send({location:{city:"london", country:"england"}});
                    });
            });

            it('should prioritise node city/country when input msg.location data is present', function(done) {
                helper.load(weatherNode,
                    [{id:"n1", type:"helper", wires:[["weatherNode1"]]},
                        {id:"weatherNode1", type:"openweathermap", city:"london", country:"england", wires:[["n3"]]},
                        {id:"n3", type:"helper"}],
                    function() {
                        var n1 = helper.getNode("n1");
                        var weatherNode1 = helper.getNode("weatherNode1");
                        var n3 = helper.getNode("n3");
                        weatherNode1.credentials = {apikey:"12345"};
                        weatherNode1.should.have.property('id', 'weatherNode1');
                        n3.on('input', function(msg) {
                            var weatherdata = msg.payload;
                            var locationdata = msg.location;
                            var timedata = msg.time;
                            weatherDataTest(weatherdata, locationdata, timedata);
                            done();
                        });

                        n1.send({location:{lat: "fail", lon: "fail"}});
                    });
            });

            it('should error when payload city/country is incorrect', function(done) {
                helper.load(weatherNode,
                    [{id:"n1", type:"helper", wires:[["weatherNode1"]]},
                        {id:"weatherNode1", type:"openweathermap", wires:[["n3"]]},
                        {id:"n3", type:"helper"}],
                    function() {
                        var n1 = helper.getNode("n1");
                        var weatherNode1 = helper.getNode("weatherNode1");
                        var n3 = helper.getNode("n3");
                        weatherNode1.credentials = {apikey:"12345"};
                        weatherNode1.error.restore();
                        var stub = sinon.stub(weatherNode1, 'error').callsFake(function(msg) {
                            msg.should.equal("weather.error.invalid-city_country");
                            stub.restore();
                            done();
                        });
                        weatherNode1.should.have.property('id', 'weatherNode1');

                        n1.send({location:{city:"fail", country:"fail"}});
                    });
            });

            it('should error when node city/country is incorrect', function(done) {
                helper.load(weatherNode,
                    [{id:"n1", type:"helper", wires:[["weatherNode1"]]},
                        {id:"weatherNode1", type:"openweathermap", city:"fail", country:"fail", wires:[["n3"]]},
                        {id:"n3", type:"helper"}],
                    function() {
                        var n1 = helper.getNode("n1");
                        var weatherNode1 = helper.getNode("weatherNode1");
                        var n3 = helper.getNode("n3");
                        weatherNode1.credentials = {apikey:"12345"};
                        weatherNode1.error.restore();
                        var stub = sinon.stub(weatherNode1, 'error').callsFake(function(msg) {
                            msg.should.equal("weather.error.invalid-city_country");
                            stub.restore();
                            done();
                        });
                        weatherNode1.should.have.property('id', 'weatherNode1');

                        n1.send({});
                    });
            });

            it('should return forecast data', function(done) {
                var forecast = {list:[{dt:123}], city:{name:"London", country:"GB", coord:{lat:51.51, lon:-0.13}}};
                global.fetch.resolves(new Response(JSON.stringify(forecast)));
                helper.load(weatherNode,
                    [{id:"weather", type:"openweathermap", wtype:"forecast", city:"london", country:"england", wires:[["output"]]},
                        {id:"output", type:"helper"}],
                    function() {
                        var node = helper.getNode("weather");
                        node.credentials = {apikey:"12345"};
                        helper.getNode("output").on("input", function(msg) {
                            msg.payload.should.deepEqual(forecast.list);
                            msg.location.should.deepEqual({city:"London", country:"GB", lat:51.51, lon:-0.13});
                            global.fetch.firstCall.args[0].should.equal("https://api.openweathermap.org/data/2.5/forecast?lang=en&cnt=40&units=metric&q=london,england&APPID=12345");
                            done();
                        });
                        node.receive({});
                    });
            });

            it('should return One Call data', function(done) {
                var forecast = {lat:51.51, lon:-0.13, current:{temp:12}, hourly:[], daily:[], minutely:[]};
                global.fetch.resolves(new Response(JSON.stringify(forecast)));
                helper.load(weatherNode,
                    [{id:"weather", type:"openweathermap", wtype:"onecall", lat:"51.51", lon:"-0.13", wires:[["output"]]},
                        {id:"output", type:"helper"}],
                    function() {
                        var node = helper.getNode("weather");
                        node.credentials = {apikey:"12345"};
                        helper.getNode("output").on("input", function(msg) {
                            msg.payload.should.deepEqual({current:forecast.current, hourly:[], daily:[], minutely:[]});
                            msg.location.should.deepEqual({lat:51.51, lon:-0.13});
                            global.fetch.firstCall.args[0].should.equal("https://api.openweathermap.org/data/3.0/onecall?lang=en&lat=51.51&lon=-0.13&units=metric&APPID=12345");
                            done();
                        });
                        node.receive({});
                    });
            });

            it('should request forecasts by coordinates over HTTPS', function(done) {
                global.fetch.resolves(new Response('{"list":[]}'));
                helper.load(weatherNode,
                    [{id:"weather", type:"openweathermap", wtype:"forecast", lat:"51.51", lon:"-0.13", wires:[["output"]]},
                        {id:"output", type:"helper"}],
                    function() {
                        var node = helper.getNode("weather");
                        node.credentials = {apikey:"12345"};
                        helper.getNode("output").on("input", function(msg) {
                            msg.payload.should.deepEqual([]);
                            global.fetch.firstCall.args[0].should.equal("https://api.openweathermap.org/data/2.5/forecast?lang=en&cnt=40&units=metric&lat=51.51&lon=-0.13&APPID=12345");
                            done();
                        });
                        node.receive({});
                    });
            });

            it('should process a response from the built-in fetch API', function(done) {
                var server = http.createServer(function(req, res) {
                    res.writeHead(200, {"Content-Type":"application/json"});
                    res.end(JSON.stringify({list:[{dt:123}]}));
                });
                server.listen(0, "127.0.0.1", function() {
                    global.fetch.callsFake(function(url) {
                        url.should.equal("https://api.openweathermap.org/data/2.5/forecast?lang=en&cnt=40&units=metric&q=london,england&APPID=12345");
                        return realFetch("http://127.0.0.1:" + server.address().port);
                    });
                    helper.load(weatherNode,
                        [{id:"weather", type:"openweathermap", wtype:"forecast", city:"london", country:"england", wires:[["output"]]},
                            {id:"output", type:"helper"}],
                        function() {
                            var node = helper.getNode("weather");
                            node.credentials = {apikey:"12345"};
                            helper.getNode("output").on("input", function(msg) {
                                msg.payload.should.deepEqual([{dt:123}]);
                                server.close(done);
                            });
                            node.receive({});
                        });
                });
            });

            [
                {name:"invalid API keys", response:new Response('{"cod":401,"message":"Invalid API key"}', {status:401}), error:"weather.error.invalid-key"},
                {name:"API errors", response:new Response('{"cod":"429","message":"Too many requests"}', {status:429}), error:"429 Too many requests"},
                {name:"unsuccessful HTTP responses with weather data", response:new Response('{"list":[]}', {status:500, statusText:"Server Error"}), error:"500 Server Error"},
                {name:"invalid JSON", response:new Response("not JSON"), error:"weather.error.invalid-json"},
                {name:"null JSON", response:new Response("null"), error:"weather.error.invalid-json"},
                {name:"network failures", failure:new Error("network unavailable"), error:"network unavailable"},
                {name:"response read failures", readFailure:true, error:"response unavailable"}
            ].forEach(function(test) {
                it('should report ' + test.name, function(done) {
                    if (test.failure) {
                        global.fetch.rejects(test.failure);
                    } else if (test.readFailure) {
                        global.fetch.resolves({text:function() { return Promise.reject(new Error("response unavailable")); }});
                    } else {
                        global.fetch.resolves(test.response);
                    }
                    helper.load(weatherNode,
                        [{id:"weather", type:"openweathermap", city:"london", country:"england"}],
                        function() {
                            var node = helper.getNode("weather");
                            node.credentials = {apikey:"12345"};
                            node.error.restore();
                            sinon.stub(node, "error").callsFake(function(err, msg) {
                                (err.message || err).should.equal(test.error);
                                msg.should.have.property("_msgid");
                                done();
                            });
                            node.receive({});
                        });
                });
            });
        }
    });
});
